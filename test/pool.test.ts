import { expect, test } from "bun:test";
import { Canvas } from "../src/gfx/canvas.ts";
import { Session } from "../src/session.ts";
import { DecodedImages, POOL_FULL, surfaceBytes } from "../src/sim/pool.ts";
import { costOf, DECODE_COST, loadProfile } from "../src/sim/profile.ts";
import type { Packing } from "../src/sim/resources.ts";
import { sharedPrg } from "./fixtures.ts";

const packing = () => new Session(sharedPrg("fixtures/packing")).start();
const said = (s: Session, kind: string) => s.sim.warnings.filter((w) => w.kind === kind).map((w) => w.text);
const DRAW: Packing[] = ["raw", "zip", "pal", "png", "yuv"];
const NOISE = 5;

test("decoded bitmaps leave the pool least recently drawn first, but never the one being drawn", () => {
  const pool = new DecodedImages();
  const [a, b, c] = [new Canvas(1, 1), new Canvas(1, 1), new Canvas(1, 1)];
  expect([a, b, c].map((x) => pool.draw(x, 100))).toEqual(["new", "new", "new"]);
  expect(pool.draw(a, 100)).toBe("cached");
  pool.shrinkTo(200, new Map());
  expect(pool.bytes).toBe(200);
  expect(pool.draw(a, 100)).toBe("cached");
  expect(pool.draw(b, 100)).toBe("evicted");
  pool.shrinkTo(0, new Map(), b);
  expect(pool.bytes).toBe(100);
  expect(pool.draw(b, 100)).toBe("cached");
});

test("the measured watch's pool holds what it held there: 16-bit, default-depth and 8-bit surfaces", () => {
  const pool = loadProfile().graphicsPool;
  const fits = (w: number, h: number, bits: number, palette = 0) => Math.floor(pool / surfaceBytes(w, h, bits, palette));
  expect([fits(256, 128, 16), fits(256, 128, 32), fits(233, 233, 16), fits(233, 233, 8, 1024), fits(466, 233, 8, 1024)]).toEqual([127, 63, 70, 137, 69]);
});

test("a first draw costs its packing's pixels and stored bytes, and one still in the pool next to nothing", () => {
  const s = packing();
  s.run("wait 200ms");
  const { costs } = s.sim.profile;
  for (const [i, id] of DRAW.entries()) {
    const key = DECODE_COST[id];
    const spent = () => s.sim.profNative.get(key)?.us ?? 0;
    const before = spent();
    s.run(`call app.draw ${i}`);
    const format = [...s.sim.res.byTable.get("Drawables")!].map((e) => s.sim.res.bitmap(e.sym)).map((c) => c && s.sim.res.format.get(c)).filter((f) => f?.packing === id);
    const small = id === "raw" || id === "pal" ? costOf(costs["Resource.decodeSmall"]!, { pixels: 64 * 48 }) : Infinity;
    const prices = format.map((f) => Math.min(small, costOf(costs[key]!, { pixels: 64 * 48, bytes: f!.storedBytes })));
    // The fixture's first frame already drew the YUV photo and the compressed one.
    if (id === "yuv" || id === "zip") expect(spent()).toBe(before);
    else expect(prices.some((p) => Math.abs(spent() - before - p) < 1)).toBe(true);
    const once = spent(), again = s.sim.profNative.get("Resource.redecode")?.calls ?? 0;
    s.run(`call app.draw ${i}`);
    expect(spent()).toBe(once);
    expect(s.sim.profNative.get("Resource.redecode")!.calls).toBe(again + 1);
  }
  expect(costs[DECODE_COST.zip]!.perByte).toBeGreaterThan(costs[DECODE_COST.pal]!.perByte ?? 0);
});

test("while a clip plays, a cost with its own measured factor uses it instead of the general slowdown", () => {
  const profile = loadProfile();
  profile.costs["Resource.decodeZip"] = { us: 1000, playingFactor: 1.5, source: "estimate" };
  const { sim } = new Session(sharedPrg("fixtures/packing"), { profile }).start();
  const spend = (name: string) => {
    const before = sim.profNative.get(name)?.us ?? 0;
    sim.charge(name, 1000);
    return sim.profNative.get(name)!.us - before;
  };
  expect([spend("Resource.decodeZip"), spend("Resource.load")]).toEqual([1000, 1000]);
  sim.audio.playing = { startedAt: sim.clock, lenUs: 1e9, fromMs: 0 } as never;
  expect(spend("Resource.decodeZip")).toBe(1500);
  expect(spend("Resource.load")).toBeCloseTo(1000 * sim.slowdown("native"), 6);
});

test("locked buffers fill the pool, evict a bitmap that then decodes again, and the one too many throws the watch's exception", () => {
  const s = packing();
  s.run("call app.draw 0; call app.fillPool 100 64; call app.draw 0");
  const decodes = () => s.sim.profNative.get(DECODE_COST.raw)!.calls;
  expect(decodes()).toBe(1);
  expect(said(s, "perf").filter((t) => t.includes("decoded again"))).toEqual([]);
  s.run("call app.fillPool 2000 64; call app.draw 0");
  expect(decodes()).toBe(2);
  expect(said(s, "perf").join("\n")).toContain("a 64x48 bitmap drawn at");
  const most = Math.floor((s.sim.profile.graphicsPool - surfaceBytes(16, 16, 32)) / surfaceBytes(64, 64, 16));
  expect(s.sim.log.map((l) => l.text).filter((t) => t.startsWith("held"))).toEqual(["held 100 none", `held ${most} ${POOL_FULL}`]);
  expect(s.sim.crash).toBeNull();
});

test("a bitmap decoded while locked buffers fill most of the pool warns that it restarted the watch", () => {
  const s = packing();
  const side = 512, most = Math.floor(s.sim.profile.graphicsPool / surfaceBytes(side, side, 16));
  s.run(`call app.lockThenDraw ${Math.floor(most * 0.7)} ${side} 0`);
  expect(said(s, "hazard")).toEqual([]);
  s.run(`call app.lockThenDraw ${most - 1} ${side} 0`);
  expect(said(s, "hazard").filter((t) => t.includes("decodes into"))).toEqual([]);
  s.run(`call app.lockThenDraw ${most - 1} ${side} 2`);
  expect(said(s, "hazard").join("\n")).toMatch(/a 64x48 bitmap drawn at .* decodes into a graphics pool where locked BufferedBitmaps hold \d+ of \d+ bytes: .* restarted/);
});

test("layers that only their view holds fill the pool until the view lets them go", () => {
  const s = new Session(sharedPrg("fixtures/cases"), { storage: { case: "layers" } }).start();
  s.run("wait 500ms");
  expect(s.sim.log.map((l) => l.text)).toContain("no room for another layer");
  expect(s.sim.graphicsPoolPeak).toBeGreaterThan(s.sim.profile.graphicsPool * 0.9);
  expect(s.sim.graphicsPoolLive()).toBe(0);
});

test("a file's picture with no room to decode ends the app when it is drawn, but get() and getWidth() throw, and one that get() gave stays decoded", () => {
  const launch = (way: number) => {
    const s = new Session(sharedPrg("fixtures/pooldraw"), { storage: { way } }).start();
    s.run("wait 1s");
    return s;
  };
  const printed = (way: number) => launch(way).sim.log.map((l) => l.text);
  expect([0, 1, 8].map(printed)).toEqual([["way 0: OutOfGraphicsMemoryException"], ["way 1: OutOfGraphicsMemoryException"], ["way 8: drew"]]);
  for (const way of [2, 3, 4, 5, 6, 7]) {
    const s = launch(way);
    expect([way, s.sim.crash?.kind, s.sim.crash?.detail]).toEqual([way, "Unhandled Exception", `Exception: ${POOL_FULL}`]);
    expect(said(s, "hazard").join("\n")).toContain("no catch stops it");
  }
});

test("bitmaps only a reference reaches never fill the pool", () => {
  const s = packing();
  s.run("call app.references 24; call app.draw 0");
  expect(s.sim.log.map((l) => l.text)).toContain("references 24");
  expect(said(s, "hazard")).toEqual([]);
  expect(s.sim.crash).toBeNull();
});

test("a compress=\"true\" bitmap that didn't get smaller warns of the watch's crash, one that did doesn't", () => {
  const s = packing();
  s.run("wait 200ms; call app.draw 1");
  expect(said(s, "hazard")).toEqual([]);
  s.run("press enter");
  expect(said(s, "hazard").join(" ")).toContain("MJ Film");
  s.run(`call app.draw ${NOISE}`);
  expect(said(s, "hazard")).toHaveLength(1);
  expect(said(s, "hazard").join("\n")).toMatch(/64x48 compress="true" bitmap .* is stored in \d+ bytes, no smaller than its 6144 raw/);
});

test("a JSON resource keeps the arrays and dictionaries nested inside it", () => {
  const s = packing();
  s.run("call app.nested");
  expect(s.sim.log.at(-1)!.text).toBe("nested [[1, 2], {a=>[3, {b=>c}]}, 5, [[6], true], []]");
});

test("mj knows which lines made the BufferedBitmaps held at the peak", () => {
  const s = new Session(sharedPrg("fixtures/fullpool")).start();
  s.run("wait 500ms; press enter; wait 100ms");
  const { bytes, by } = s.sim.buffersAtPeak();
  expect(by.map((b) => [b.count, b.at.replace(/\d+/g, "N")])).toEqual([[1, "source/Full.mc:N from source/Full.mc:N"], [1, "source/Full.mc:N from source/Full.mc:N"]]);
  expect(new Set(by.map((b) => b.at)).size).toBe(2);
  expect(by[0]!.bytes + by[1]!.bytes).toBe(bytes);
});

test("a fill without alpha is a hazard, and the end of a fade isn't", () => {
  const s = new Session(sharedPrg("fixtures/fullpool")).start();
  s.run("wait 500ms; press down; wait 100ms; press down; wait 100ms");
  expect(said(s, "hazard").filter((w) => w.includes("top byte is alpha"))).toHaveLength(1);
});
