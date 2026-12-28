// mj test: build a project with --unit-test, then run every (:test) function
// in its own fresh simulator, spread over worker threads (one per core).
//
// As in Garmin's runner (monkeydo -t): returning false is a FAIL; a failed
// assert (Test.AssertException) or any other crash is an ERROR.

import { mkdtempSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { manifestPath, readManifest } from "../app/project.ts";
import { buildAsync, type BuildResult, findJungle } from "../build/build.ts";
import { Session } from "../session.ts";
import { WATCHDOG_WARN_SHARE } from "../sim/findings.ts";
import { DEFAULT_DEVICE, loadProfile } from "../sim/profile.ts";
import { NoTestsError, runTest, type TestResult, testNames } from "./unit-tests.ts";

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
  noTests?: boolean;
}

const freshSim = (prg: string, device: string, logFile = true) => new Session(prg, { deviceId: device, logFile }).sim;

export const listTests = (prg: string, device: string) => testNames(freshSim(prg, device));

export const runOne = (prg: string, device: string, index: number, name: string, logFile = true) => runTest(freshSim(prg, device, logFile), index, name);

export function nearWatchdog(device: string, ops: number): string | undefined {
  const share = ops / loadProfile(device).watchdogCount;
  return share > WATCHDOG_WARN_SHARE ? `${ops} bytecodes: ${Math.round(share * 100)}% of the watchdog` : undefined;
}

interface TestOptions {
  filter?: string;
  jobs?: number;
  logFile?: boolean;
  typecheck?: number;
}

function checkJobs(jobs: number | undefined) {
  if (jobs !== undefined && !(Number.isInteger(jobs) && jobs >= 1)) throw new Error(`--jobs takes a whole number of at least 1 (got ${jobs})`);
}

const notRun = (t0: number, setupError: string, build?: TestRun["build"], prg?: string): TestRun =>
  ({ ok: false, build, prg, results: [], passed: 0, failed: 0, errors: 0, jobs: 0, ms: performance.now() - t0, setupError });

async function buildTests(dir: string, device: string, out: string, typecheck?: number): Promise<{ build: TestRun["build"]; error?: string }> {
  const b = await buildAsync(dir, { device, out, extraArgs: ["--unit-test"], typecheck });
  const build = { ok: b.ok, ms: b.ms, errors: b.errors, warm: b.warm };
  return b.ok ? { build } : { build, error: b.errors.map((e) => `${e.file ? `${e.file}:${e.line ?? ""} ` : ""}${e.message}`).join("\n") || b.raw.slice(-2000) };
}

export async function runUnitTests(dir: string, o: TestOptions & { device?: string; prg?: string } = {}): Promise<TestRun> {
  const t0 = performance.now();
  const device = o.device ?? DEFAULT_DEVICE;
  let prg = o.prg;
  let build: TestRun["build"];
  checkJobs(o.jobs);
  let tmp: string | null = null;
  if (!prg) {
    const d = resolve(dir);
    tmp = mkdtempSync(join(tmpdir(), "mj-test-"));
    prg = join(tmp, `${basename(d)}-test.prg`);
    const built = await buildTests(d, device, prg, o.typecheck);
    build = built.build;
    if (built.error) {
      rmSync(tmp, { recursive: true, force: true });
      return notRun(t0, built.error, build);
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
    return { ...notRun(t0, (e as Error).message, build, prg), noTests: e instanceof NoTestsError };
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

export type WatchRun = TestRun & { device: string };

/** The watches `--device` names: ids split by commas, or `all` for every watch in the app's manifest. */
export function testWatches(dir: string, flag: string): string[] {
  if (flag !== "all") return [...new Set(flag.split(",").map((d) => d.trim()).filter(Boolean))];
  const path = manifestPath(dir, findJungle(dir));
  const products = readManifest(path)?.products ?? [];
  if (!products.length) throw new Error(`--device all: ${path} lists no watches`);
  return [...new Set(products)];
}

/** Runs the tests on each watch. The warm compiler builds one app at a time, so a watch's tests run while the next watch builds. */
export async function runOnWatches(dir: string, devices: string[], o: TestOptions = {}): Promise<{ ok: boolean; watches: WatchRun[]; ms: number }> {
  checkJobs(o.jobs);
  const t0 = performance.now(), app = resolve(dir), tmp = mkdtempSync(join(tmpdir(), "mj-test-"));
  const jobs = o.jobs ?? availableParallelism();
  const atOnce = Math.min(jobs, devices.length);
  const running = new Set<Promise<void>>();
  const runs = new Map<string, TestRun>();
  try {
    for (const device of devices) {
      const started = performance.now(), prg = join(tmp, device, `${basename(app)}-test.prg`);
      let built: Awaited<ReturnType<typeof buildTests>>;
      try {
        built = await buildTests(app, device, prg, o.typecheck);
      } catch (e) {
        built = { build: undefined, error: (e as Error).message };
      }
      if (built.error) {
        runs.set(device, notRun(started, built.error, built.build));
        continue;
      }
      while (running.size >= atOnce) await Promise.race(running);
      const run = runAll(prg, device, built.build, { ...o, jobs: Math.floor(jobs / atOnce) }, started)
        .catch((e: Error) => notRun(started, e.message, built.build))
        .then((r) => {
          runs.set(device, { ...r, prg: undefined });
          running.delete(run);
        });
      running.add(run);
    }
    await Promise.all(running);
  } finally {
    await Promise.all(running);
    rmSync(tmp, { recursive: true, force: true });
  }
  const watches = devices.map((device) => ({ device, ...runs.get(device)! }));
  return { ok: watches.every((w) => w.ok), watches, ms: performance.now() - t0 };
}

export function printWatches({ ok, watches, ms }: Awaited<ReturnType<typeof runOnWatches>>) {
  const w = Math.max(...watches.map((r) => r.device.length));
  for (const r of watches) console.log(`${r.setupError ? "NOT RUN" : r.ok ? "PASSED " : "FAILED "}  ${r.device.padEnd(w)}  ${r.setupError ?? `passed=${r.passed}, failed=${r.failed}, errors=${r.errors}`}`);
  const ran = watches.filter((r) => !r.setupError).length;
  const same = new Map<string, { t: TestResult; devices: string[] }>();
  for (const r of watches) {
    for (const t of r.results) {
      if (t.status === "PASS") continue;
      const key = JSON.stringify([t.name, t.status, t.detail, t.where]);
      const seen = same.get(key);
      if (seen) seen.devices.push(r.device);
      else same.set(key, { t, devices: [r.device] });
    }
  }
  if (same.size) console.log("");
  for (const { t, devices } of same.values()) {
    console.log(`${t.status.padEnd(5)} ${t.name} on ${ran > 1 && devices.length === ran ? `all ${ran} watches that ran` : devices.join(", ")}`);
    console.log(`      ${t.assertion ? "assert: " : ""}${t.detail ?? ""}${t.where ? ` at ${t.where}` : ""}`);
    for (const l of t.log.slice(-5)) console.log(`      | ${l}`);
  }
  for (const r of watches) for (const t of r.results) {
    const near = nearWatchdog(r.device, t.ops);
    if (near) console.log(`${t.name} on ${r.device}: ${near}`);
  }
  const count = (f: (r: WatchRun) => boolean) => watches.filter(f).length;
  const bad = count((r) => !r.ok && !r.setupError), skipped = count((r) => !!r.setupError);
  console.log(`\n${ok ? "PASSED" : "FAILED"} on ${watches.length} watches (passed=${count((r) => r.ok)}, failed=${bad}, not run=${skipped}) in ${(ms / 1000).toFixed(1)} s`);
}
