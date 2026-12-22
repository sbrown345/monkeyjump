import { expect, test } from "bun:test";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { parseErrLog } from "../src/device/mtp.ts";
import { Canvas } from "../src/gfx/canvas.ts";
import { blit, Raster } from "../src/gfx/raster.ts";
import { parseDuration, Session } from "../src/session.ts";
import { carriedOver, filmCosts, leastHeap } from "../src/tools/probe.ts";
import { storageKey } from "../src/toybox/ui.ts";
import { MLong, newStr } from "../src/vm/values.ts";

test("storage keys of different types, and property-like strings, never share a slot", () => {
  const keys = [1, "#1", "prop:x", "\\prop:x", "l:1", new MLong(1n), true, "b:true"].map((k) => storageKey(k as never));
  expect(new Set(keys).size).toBe(keys.length);
  expect(storageKey(newStr("score"))).toBe("score");
  expect(storageKey(null)).toBeUndefined();
});

test("a malformed duration is refused, not turned into NaN", () => {
  expect(parseDuration("1.5s")).toBe(1500);
  expect(parseDuration(".5s")).toBe(500);
  for (const bad of ["1..2s", ".", "-", "1.2.3ms"]) expect(() => parseDuration(bad)).toThrow(/bad duration/);
});

test("a firmware refit lists the numbers it didn't re-measure under the firmware they came from, and a later run clears them", () => {
  const prev = { measuredOn: { firmware: "6.74", ciq: "5.2.0" }, fontPx: { 0: 10 }, memSizes: { slot: 5 }, limits: { minTimerMs: 50 } };
  const fresh = { fontPx: {}, memSizes: { slot: 5 }, limits: { minTimerMs: 50 } };
  const olderFirmware = carriedOver(prev, fresh, true);
  expect(olderFirmware).toEqual({ "6.74": { fontPx: ["0"] } });
  const next = { ...prev, measuredOn: { firmware: "7.22", ciq: "6.0.3" }, olderFirmware };
  expect(carriedOver(next, { ...fresh, limits: {} }, true)).toEqual({ "6.74": { fontPx: ["0"] }, "7.22": { limits: ["minTimerMs"] } });
  expect(carriedOver(next, { ...fresh, fontPx: { 0: 11 } }, false)).toBeUndefined();
  expect(carriedOver(prev, fresh, false)).toBeUndefined();
});

test("a heap test's size is the least any run on this firmware used", () => {
  const run = (obj200: number, strShort: number) => ({ memory: ["start total=9 used=1", `array200=1024 obj200=${obj200}`], memSizes: [`strShort=${strShort} strLong=6944`] });
  expect(leastHeap(run(22928, 2936), run(20800, 5064))).toEqual({ array200: 1024, obj200: 20800, strShort: 2936, strLong: 6944 });
  expect(leastHeap(run(22928, 2936))).toMatchObject({ obj200: 22928 });
  expect(leastHeap({ memory: [], memSizes: [] }, run(1, 1))).toEqual({});
});

test("a probe refit keeps MJ Film's decode costs on the firmware they were measured on", () => {
  const cost = { us: 1, source: "watch" as const };
  const prev = { costs: { "Resource.decodePng": cost, "Resource.redecode": cost, "Resource.load": cost }, facts: { decodeFirmware: "7.22" } };
  expect(filmCosts(prev, "7.22")).toEqual({ "Resource.decodePng": cost, "Resource.redecode": cost });
  expect(filmCosts(prev, "7.30")).toEqual({});
  expect(filmCosts({ costs: prev.costs }, "7.22")).toEqual({});
});

test("a null record in a firmware crash log is skipped", () => {
  const crashes = parseErrLog(JSON.stringify([null, 3, { ms_since_epoch: 5, error_cause: "RTL" }]), "err_log.txt");
  expect(crashes.map((c) => c.cause)).toEqual(["RTL"]);
});

test("a source rectangle wider than the bitmap draws nothing past its edge", () => {
  const src = new Canvas(2, 2);
  src.px.set([0xff000001, 0xff000002, 0xff000003, 0xff000004]);
  const dst = new Canvas(4, 4);
  blit(new Raster(dst), src, 0, 0, { sx: 0, sy: 0, sw: 3, sh: 1 });
  expect([...dst.px.subarray(0, 4)]).toEqual([0xff000001, 0xff000002, 0xff000000, 0xff000000]);
});

test("a texture's offset is the point of the bitmap that lands on the shape's corner", () => {
  const bmp = new Canvas(4, 2);
  bmp.px.set([0xff000001, 0xff000002, 0xff000003, 0xff000004, 0xff000005, 0xff000006, 0xff000007, 0xff000008]);
  const dst = new Canvas(4, 1);
  new Raster(dst).fill([[1, 0, 3, 0, 3, 1, 1, 1]], { color: 0xffffffff, tex: { bmp, ox: 1, oy: 1 } });
  expect([...dst.px]).toEqual([0xff000000, 0xff000006, 0xff000007, 0xff000000]);
});

test("smoothing leaves no dark rim round a cut-out", () => {
  const src = new Canvas(2, 1, true);
  src.px.set([0xffffffff, 0x00000000]);
  for (const turn of [0, 0.25]) {
    const dst = new Canvas(16, 8);
    dst.px.fill(0xffffffff);
    blit(new Raster(dst), src, 0, 0, { m: [8, turn, turn, 8, 0, 0], bilinear: true });
    expect(new Set(dst.px)).toEqual(new Set([0xffffffff]));
  }
});

test("--wall-clock keeps an app that redraws continuously to real time", () => {
  const dir = join(import.meta.dir, "..", "demos", "raycrawl");
  const prg = join(dir, "bin", "Ray.prg");
  const newest = Math.max(...readdirSync(join(dir, "source")).map((p) => statSync(join(dir, "source", p)).mtimeMs));
  if (!existsSync(prg) || statSync(prg).mtimeMs < newest) {
    const r = buildCold(dir, { out: prg });
    if (!r.ok) throw new Error(r.raw);
  }
  const s = new Session(prg, { wallClock: true });
  s.start();
  const t0 = performance.now(), c0 = s.sim.clock;
  s.step("wait 600ms");
  expect(s.sim.frameCount).toBeGreaterThan(3);
  expect(performance.now() - t0).toBeGreaterThanOrEqual((s.sim.clock - c0) / 1000 - 5);
}, 60_000);
