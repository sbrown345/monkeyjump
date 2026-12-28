import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCallsApp, type CallsApp, fitCalls, mjCallsRun, readCalls, TIMED_CALLS } from "../src/probe/calls.ts";
import { untimedCalls } from "../src/probe/untimed.ts";
import { Session } from "../src/session.ts";
import { type Cost, DEFAULT_DEVICE, loadProfile } from "../src/sim/profile.ts";
import { otherMeasuredWatches } from "./other-watches.ts";
import { buildRunner } from "./runner-app.ts";
import { MDict, newBytes, type Value } from "../src/vm/values.ts";

const SMALLEST_LOG_BYTES = 10_000;
const tmp = mkdtempSync(join(tmpdir(), "mj-calls-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
let app: CallsApp, prg = "", log = "";
const FIXED_PART_SHARED = ["ByteArray.addAll", "ByteArray.addAll.held", "String.substring", "String.substring.start"], SMALL_BESIDE_WHAT_IT_DRAWS = ["Text.draw", "Bitmap.initialize"];
const FIXED_PART_UNSURE = new Set([...FIXED_PART_SHARED, ...SMALL_BESIDE_WHAT_IT_DRAWS]);
const pretend: Record<string, Cost> = Object.fromEntries(TIMED_CALLS.filter((c) => c.op && !c.checkOnly).map(({ key, sizes }, i) => [key, { us: 20 + (i % 7) * 40, ...(sizes ? { [key.startsWith("Cryptography.") ? "perByte" : "perItem"]: 0.05 + (i % 5) * 0.3 } : {}), source: "watch" }]));
const perSize = (c: Cost) => c.perItem ?? c.perByte ?? 0;

beforeAll(async () => {
  app = await buildCallsApp();
  prg = app.prg;
  log = mjCallsRun(prg, DEFAULT_DEVICE, pretend);
}, 120_000);

test("MJ Calls' reader finds the costs a watch had, fixed part and by size", () => {
  const watch = readCalls(log);
  expect(watch.ended).toBe("it finished and closed itself");
  expect(watch.whole).toBe(true);
  expect(watch.build).toBe(app.build);
  expect(app.lacking).toEqual([]);
  expect(watch.batches).toHaveLength(31);
  expect(log.length).toBeLessThan(SMALLEST_LOG_BYTES);
  const { costs, report } = fitCalls(prg, DEFAULT_DEVICE, watch, "a pretend watch");
  const wrong = Object.entries(pretend).filter(([key, was]) => {
    const found = costs[key]!;
    return Math.abs(perSize(found) - perSize(was)) > 0.1 * perSize(was) + 0.01 || (!FIXED_PART_UNSURE.has(key) && Math.abs(found.us - was.us) > 0.1 * was.us + 3);
  });
  expect(wrong).toEqual([]);
  expect(report.join("\n")).not.toContain("apart");
}, 120_000);

test("one log says how the run ended, and what the watch refused", () => {
  const half = `${log.slice(0, log.indexOf("#K 0 40 "))}#K 0 40 threw no`.replace(/ at=\d+/, " at=1000000000");
  const crash = { time: "2001-09-09T01:47:40Z", error: "Out Of Memory Error", app: "MJ Calls", file: "MJCALLS", at: "", firmware: "" };
  expect(readCalls("").ended).toContain("hasn't been opened");
  expect(readCalls(half).ended).toBe("the log stops after 41 rows, with no crash in the watch's crash log");
  expect(readCalls(half, [crash]).ended).toContain("it crashed after 41 rows: Out Of Memory Error");
  expect(readCalls(half, [{ ...crash, time: "2001-09-08T00:00:00Z" }]).ended).toContain("with no crash");
  expect(readCalls(`${half}\n#K onStop`).ended).toContain("closed early after 41 rows");
  expect(readCalls(half).threw.get(40)).toBe("no");
  expect(readCalls(`${log}\n${half}`).usPerCall(50)).toBeNaN();
  const gone = readCalls(log.slice(log.indexOf("#K 0 40 ")));
  expect(gone.ended).toContain("the log's start is gone");
  expect(gone.whole).toBe(false);
  const onePass = log.split("\n").filter((l) => !l.startsWith("#K 1 ")).join("\n");
  expect(readCalls(onePass).whole).toBe(false);
});

test("every Toybox function mj has is timed on a watch, in MJ Calls, or listed with why not", () => {
  const { sim } = new Session(prg, { logFile: false });
  const untimed = untimedCalls(sim.vm, sim.profile.costs);
  expect(untimed.length).toBeGreaterThan(100);
  expect(untimed.filter(({ why }) => why === null).map(({ call }) => call)).toEqual([]);
});

test("a function no watch has timed says so once it works through a lot, unless its time can't grow", () => {
  const warned = (name: string, items: number) => {
    const { sim } = new Session(prg, { logFile: false }).start(), { [`Array.${name}`]: _, ...costs } = sim.profile.costs, list = new Array(items).fill(1);
    sim.profile = { ...sim.profile, costs };
    for (let i = 0; i < 2; i++) sim.callback("test", () => sim.invoke(list, name, name === "size" ? [] : [2]));
    return sim.warnings.filter((w) => w.text.includes(`Array.${name}`)).length;
  };
  expect([warned("removeAll", 999), warned("removeAll", 1000), warned("equals", 1000)]).toEqual([0, 1, 0]);
});

test("a list turned into text costs the same however it's done, and warns past the longest one timed", () => {
  const { sim } = new Session(prg, { logFile: false }).start();
  const textUs = (list: Value, work: () => Value) => {
    const key = list instanceof MDict ? "Dictionary.toString" : "Array.toString", before = sim.profNative.get(key)?.us ?? 0;
    sim.callback("test", work);
    return Math.round(sim.profNative.get(key)!.us - before);
  };
  const list = new Array(500).fill(1), dict = new MDict(0), lang = sim.vm.nativeModule("Toybox.Lang"), system = sim.vm.nativeModule("Toybox.System");
  for (let i = 0; i < 500; i++) dict.put(i, i);
  for (const v of [list, dict]) {
    const asked = textUs(v, () => sim.invoke(v, "toString", []));
    expect(asked).toBeGreaterThan(400_000);
    expect([textUs(v, () => sim.vm.add("", v)), textUs(v, () => sim.invoke(system, "println", [v])), textUs(v, () => sim.invoke(lang, "format", ["$1$", [v]]))]).toEqual([asked, asked, asked]);
  }
  expect(sim.warnings.filter((w) => w.text.includes("only timed"))).toEqual([]);
  textUs(list, () => sim.invoke(new Array(1001).fill(1), "toString", []));
  expect(sim.warnings.filter((w) => w.text.includes("only timed on a watch up to 1000"))).toHaveLength(1);
});

test("a hidden Text and a Bitmap given its picture don't pay for drawing or loading", async () => {
  const { sim } = new Session((await buildRunner(tmp, "hidden", { typecheck: 0, onUpdate: `var ref = Graphics.createBufferedBitmap({:width => 9, :height => 9}); var b = new WatchUi.Bitmap({:bitmap => ref}); var t = new WatchUi.Text({:text => "a", :font => 2}); t.setVisible(false); t.draw(dc); var area = new WatchUi.TextArea({:text => "a", :font => 2, :width => 99, :height => 99}); area.setVisible(false); area.draw(dc);` }))!, { logFile: false }).start();
  sim.runFor(200);
  expect(sim.profNative.get("Text.initialize")).toBeDefined();
  for (const key of ["Bitmap.initialize", "Text.draw", "TextArea.draw"]) expect(sim.profNative.get(key)).toBeUndefined();
}, 60_000);

test("changing or measuring with a big buffer's Dc costs more than with the screen's", async () => {
  const us = async (dc: string) => {
    const { sim } = new Session((await buildRunner(tmp, dc.length > 3 ? "buffer" : "screen", { typecheck: 0, onUpdate: `var buffer = Graphics.createBufferedBitmap({:width => 200, :height => 200}).get(); var d = ${dc}; d.clearClip(); d.setClip(0, 0, 9, 9); d.setAntiAlias(true); d.getTextWidthInPixels("ten", 2); d.getTextDimensions("ten", 2);` }))!, { logFile: false }).start();
    sim.runFor(200);
    return ["clearClip", "setClip", "setAntiAlias", "getTextWidthInPixels", "getTextDimensions"].map((f) => sim.profNative.get(`Dc.${f}`)!).map((c) => c.us / c.calls);
  };
  const [screen, buffer] = [await us("dc"), await us("buffer.getDc()")];
  for (const [i, onScreen] of screen!.entries()) expect(buffer![i]! - onScreen).toBeGreaterThan(200);
}, 60_000);

test("a call is charged for what it held before it ran, and for itself when it calls another", () => {
  const s = new Session(prg, { logFile: false }), { sim } = s;
  s.start();
  const each = (keys: string[]) => Object.fromEntries(keys.map((key) => [key, { us: 10, perItem: 1, source: "watch" } satisfies Cost]));
  sim.profile = { ...sim.profile, costs: { ...sim.profile.costs, ...each(["Array.removeAll", "Dictionary.put", "Array.indexOf", "ByteArray.equals"]) } };
  const charged = (self: Value, name: string, args: Value[]) => {
    const before = sim.profNative.get(`Array.${name}`)?.us ?? sim.profNative.get(`Dictionary.${name}`)?.us ?? 0;
    sim.callback("test", () => sim.invoke(self, name, args));
    return (sim.profNative.get(`Array.${name}`)?.us ?? sim.profNative.get(`Dictionary.${name}`)?.us ?? 0) - before;
  };
  expect(charged(new Array(1000).fill(1), "removeAll", [1])).toBe(1010);
  expect(charged(new MDict(0), "put", [1, newBytes(40_000)])).toBeLessThan(20);
  expect(charged([newBytes(1)], "indexOf", [newBytes(1)])).toBe(11);
});

test.each(otherMeasuredWatches())("MJ Calls times what the %s has, leaves out the rest, and its log fits there", async (device) => {
  const kept = readFileSync(prg);
  const other = await buildCallsApp(device), theirs = mjCallsRun(other.prg, device, pretend), run = readCalls(theirs);
  expect(run.whole).toBe(true);
  expect(run.build).toBe(other.build);
  expect(theirs.length).toBeLessThan(2 * loadProfile(device).logFileKb * 1024);
  const { costs } = fitCalls(other.prg, device, run, "a pretend watch");
  const left = new Set(other.lacking);
  expect(Object.keys(costs).sort()).toEqual(Object.keys(pretend).filter((key) => !left.has(key)).sort());
  for (const key of ["Dc.getTextWidthInPixels", "Array.toString", "Storage.setValue"]) expect(Math.abs(costs[key]!.us - pretend[key]!.us)).toBeLessThan(0.15 * pretend[key]!.us + 5);
  writeFileSync(prg, kept);
}, 120_000);
