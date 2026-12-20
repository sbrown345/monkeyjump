// mj test: build a project with --unit-test, then run every (:test) function
// in its own fresh simulator, spread over worker threads (one per core).
//
// The compiler generates a harness (UnitTests.mcgen): getTestObject()
// returns a RunNoEvil with getNumberOfTests(), getTestName(i) and runTest(i).
// As in Garmin's runner (monkeydo -t): returning false is a FAIL; a failed
// assert (Test.AssertException) or any other crash is an ERROR.

import { mkdtempSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { buildAsync, type BuildResult } from "../build/build.ts";
import { Session } from "../session.ts";
import { DEFAULT_DEVICE } from "../sim/profile.ts";
import type { Value } from "../vm/values.ts";

export interface TestResult {
  index: number;
  name: string;
  status: "PASS" | "FAIL" | "ERROR";
  assertion?: boolean; // an ERROR from a failed assert
  detail?: string;
  where?: string;
  watchMs: number; // watch time the test took
  ops: number; // bytecodes in its callback (watchdog: 240000)
  log: string[];
}

export interface TestRun {
  ok: boolean;
  build?: Pick<BuildResult, "ok" | "ms" | "errors" | "warm">;
  prg?: string;
  results: TestResult[];
  passed: number;
  failed: number;
  errors: number;
  jobs: number;
  ms: number;
  setupError?: string;
}

function harness(s: Session): Value {
  const vm = s.sim.vm;
  if (!s.sim.startForTests()) return null;
  const id = vm.idOf("getTestObject");
  const fn = id >= 0 ? vm.globals.members.get(id) : undefined;
  if (!fn || typeof fn !== "object" || !("pc" in fn)) throw new Error("no getTestObject(): build the project with --unit-test (mj test does) and add (:test) functions");
  return s.sim.callback("getTestObject", () => vm.call(fn as any, vm.globals, []));
}

export function listTests(prg: string, device: string): string[] {
  const s = new Session(prg, { deviceId: device });
  const obj = harness(s);
  if (s.sim.crash) throw new Error(`the app crashed before its tests could run: ${s.sim.crash.kind}: ${s.sim.crash.detail}`);
  const n = Number(s.sim.callback("count", () => s.sim.invoke(obj, "getNumberOfTests", [])) ?? 0);
  const names: string[] = [];
  for (let i = 0; i < n; i++) names.push(String(s.sim.callback("name", () => s.sim.invoke(obj, "getTestName", [i]))));
  return names;
}

// Read after a callback (TypeScript keeps the earlier null check).
const crashOf = (s: Session) => s.sim.crash as Session["sim"]["crash"];

export function runOne(prg: string, device: string, index: number, name: string, logFile = true): TestResult {
  const s = new Session(prg, { deviceId: device, logFile });
  const obj = harness(s);
  const base: TestResult = { index, name, status: "ERROR", watchMs: 0, ops: 0, log: [] };
  if (s.sim.crash) return { ...base, detail: `before the test: ${s.sim.crash.kind}: ${s.sim.crash.detail}`, where: s.sim.crash.stack[0] };
  const logFrom = s.sim.log.length;
  const t0 = s.sim.clock;
  const r = s.sim.callback(`test ${name}`, () => s.sim.invoke(obj, "runTest", [index]));
  const out: TestResult = { ...base, watchMs: (s.sim.clock - t0) / 1000, ops: s.sim.lastCb?.ops ?? 0, log: s.sim.log.slice(logFrom).map((l) => l.text) };
  const c = crashOf(s);
  if (c) {
    // The crash report's own lines aren't test output.
    out.log = out.log.filter((l) => !l.startsWith(`${c.kind}: `) && !l.startsWith("  at "));
    const assert = c.kind === "Unhandled Exception" && /^AssertException\b/.test(c.detail);
    return { ...out, status: "ERROR", assertion: assert, detail: assert ? c.detail.replace(/^AssertException:?\s*/, "") : `${c.kind}: ${c.detail}`, where: c.stack.find((f) => !/RunNoEvil|UnitTests\.mcgen/.test(f)) ?? c.stack[0] };
  }
  if (s.sim.exited) return { ...out, status: "ERROR", detail: "the test exited the app (System.exit) before returning" };
  if (r === true) return { ...out, status: "PASS" };
  if (r === false) return { ...out, status: "FAIL", detail: "returned false" };
  return { ...out, status: "ERROR", detail: `the test returned no result (${s.sim.vm.str(r)})` };
}

export async function runUnitTests(dir: string, o: { device?: string; filter?: string; jobs?: number; logFile?: boolean; prg?: string; typecheck?: number } = {}): Promise<TestRun> {
  const t0 = performance.now();
  const device = o.device ?? DEFAULT_DEVICE;
  let prg = o.prg;
  let build: TestRun["build"];
  if (o.jobs !== undefined && !(Number.isInteger(o.jobs) && o.jobs >= 1)) throw new Error(`--jobs takes a whole number of at least 1 (got ${o.jobs})`);
  let tmp: string | null = null;
  if (!prg) {
    const d = resolve(dir);
    tmp = mkdtempSync(join(tmpdir(), "mj-test-"));
    prg = join(tmp, `${basename(d)}-test.prg`);
    const b = await buildAsync(d, { device, out: prg, extraArgs: ["--unit-test"], typecheck: o.typecheck });
    build = { ok: b.ok, ms: b.ms, errors: b.errors, warm: b.warm };
    if (!b.ok) {
      rmSync(tmp, { recursive: true, force: true });
      return { ok: false, build, results: [], passed: 0, failed: 0, errors: 0, jobs: 0, ms: performance.now() - t0, setupError: b.errors.map((e) => `${e.file ?? ""}:${e.line ?? ""} ${e.message}`).join("\n") || b.raw.slice(-2000) };
    }
  }
  try {
    return await runAll(prg, device, build, o, t0);
  } finally {
    // The PRG and its debug info stay until every worker is done.
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
}

async function runAll(prg: string, device: string, build: TestRun["build"], o: { filter?: string; jobs?: number; logFile?: boolean; prg?: string }, t0: number): Promise<TestRun> {
  let names: string[];
  try {
    names = listTests(prg, device);
  } catch (e) {
    return { ok: false, build, prg, results: [], passed: 0, failed: 0, errors: 0, jobs: 0, ms: performance.now() - t0, setupError: (e as Error).message };
  }
  const re = o.filter ? new RegExp(o.filter) : null;
  const todo = names.map((name, index) => ({ name, index })).filter((t) => !re || re.test(t.name));
  const jobs = Math.max(1, Math.min(o.jobs ?? availableParallelism(), todo.length));
  const results: TestResult[] = [];
  if (jobs === 1) for (const t of todo) results.push(runOne(prg, device, t.index, t.name, o.logFile ?? true));
  else {
    const shares: (typeof todo)[] = Array.from({ length: jobs }, () => []);
    todo.forEach((t, i) => shares[i % jobs]!.push(t));
    await Promise.all(
      shares.map(
        (share) =>
          new Promise<void>((done, fail) => {
            const w = new Worker(new URL("./test-worker.ts", import.meta.url).href);
            w.onmessage = (ev) => {
              results.push(...(ev.data as TestResult[]));
              w.terminate();
              done();
            };
            w.onerror = (ev) => {
              w.terminate();
              fail(new Error(`test worker failed: ${ev.message}`));
            };
            w.postMessage({ prg, device, tests: share, logFile: o.logFile ?? true });
          }),
      ),
    );
  }
  results.sort((a, b) => a.index - b.index);
  const count = (s: TestResult["status"]) => results.filter((r) => r.status === s).length;
  const passed = count("PASS"), failed = count("FAIL"), errors = count("ERROR");
  return { ok: failed === 0 && errors === 0, build, prg: o.prg ?? undefined, results, passed, failed, errors, jobs, ms: performance.now() - t0 };
}
