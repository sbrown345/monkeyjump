// mj test: build a project with --unit-test, then run every (:test) function
// in its own fresh simulator, spread over worker threads (one per core).
//
// As in Garmin's runner (monkeydo -t): returning false is a FAIL; a failed
// assert (Test.AssertException) or any other crash is an ERROR.

import { mkdtempSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { buildAsync, type BuildResult } from "../build/build.ts";
import { Session } from "../session.ts";
import { DEFAULT_DEVICE } from "../sim/profile.ts";
import { runTest, type TestResult, testNames } from "./unit-tests.ts";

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

const freshSim = (prg: string, device: string, logFile = true) => new Session(prg, { deviceId: device, logFile }).sim;

export const listTests = (prg: string, device: string) => testNames(freshSim(prg, device));

export const runOne = (prg: string, device: string, index: number, name: string, logFile = true) => runTest(freshSim(prg, device, logFile), index, name);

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
