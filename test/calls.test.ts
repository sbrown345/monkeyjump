import { beforeAll, expect, test } from "bun:test";
import { buildAsync } from "../src/build/build.ts";
import { CALLS_BUILD, fitCalls, mjCallsRun, readCalls, TIMED_CALLS, writeCallsApp } from "../src/probe/calls.ts";
import { untimedCalls } from "../src/probe/untimed.ts";
import { Session } from "../src/session.ts";
import { type Cost, DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { MDict, newBytes, type Value } from "../src/vm/values.ts";

const SMALLEST_LOG_BYTES = 10_000;
let prg = "", log = "";
const FIXED_APART = new Set(["ByteArray.addAll", "ByteArray.addAll.held"]);
const pretend: Record<string, Cost> = Object.fromEntries(TIMED_CALLS.filter((c) => c.op && !c.checkOnly).map(({ key, sizes }, i) => [key, { us: 20 + (i % 7) * 40, ...(sizes ? { [key.startsWith("Cryptography.") ? "perByte" : "perItem"]: 0.05 + (i % 5) * 0.3 } : {}), source: "watch" }]));
const perSize = (c: Cost) => c.perItem ?? c.perByte ?? 0;

beforeAll(async () => {
  const built = await buildAsync(writeCallsApp(), { release: true });
  if (!built.ok) throw new Error(built.raw);
  prg = built.prg;
  log = mjCallsRun(prg, DEFAULT_DEVICE, pretend);
}, 120_000);

test("MJ Calls' reader finds the costs a watch had, fixed part and by size", () => {
  const watch = readCalls(log);
  expect(watch.ended).toBe("it finished and closed itself");
  expect(watch.whole).toBe(true);
  expect(watch.build).toBe(CALLS_BUILD);
  expect(watch.batches).toHaveLength(30);
  expect(log.length).toBeLessThan(SMALLEST_LOG_BYTES);
  const { costs, report } = fitCalls(prg, DEFAULT_DEVICE, watch, "a pretend watch");
  const wrong = Object.entries(pretend).filter(([key, was]) => {
    const found = costs[key]!;
    return Math.abs(perSize(found) - perSize(was)) > 0.1 * perSize(was) + 0.01 || (!FIXED_APART.has(key) && Math.abs(found.us - was.us) > 0.1 * was.us + 3);
  });
  expect(wrong).toEqual([]);
  expect(report.join("\n")).not.toContain("apart");
}, 60_000);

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
