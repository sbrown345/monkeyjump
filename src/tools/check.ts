import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { hasAppReport } from "../api/lookup.ts";
import { buildAsync, type Diag } from "../build/build.ts";
import { builtForFile } from "../app/project.ts";
import { findingLine, lintRelease, lintReport } from "../lint/lint.ts";
import { enrichPrg } from "../prg/debugxml.ts";
import { parsePrg } from "../prg/reader.ts";
import { formatCrash, Session } from "../session.ts";
import { loadProfile } from "../sim/profile.ts";
import { readSuite, runSuite } from "./perf-suite.ts";
import { runUnitTests } from "./test.ts";
import { saveVerify, specFor, verify } from "./verify.ts";

export interface CheckStep {
  name: "build" | "lint" | "run" | "tests" | "release" | "verify" | "perf";
  status: "ok" | "FAIL" | "none";
  summary: string;
  details: string[];
}

export interface CheckReport {
  ok: boolean;
  steps: CheckStep[];
  wallMs: number;
}

export interface CheckOptions {
  device: string;
  secs?: number;
  full?: boolean;
  jobs?: number;
  spec?: string;
}

const RUN_SECS = 5, PERF_SUITE = "perf.json";
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const step = (name: CheckStep["name"], ok: boolean, summary: string, details: string[] = []): CheckStep => ({ name, status: ok ? "ok" : "FAIL", summary, details });
const nothing = (name: CheckStep["name"], summary: string): CheckStep => ({ name, status: "none", summary, details: [] });
export const diagLine = (d: Diag) => `${d.file ? `${d.file}:${d.line}: ` : ""}${d.message}${d.hint ? `\n  ${d.hint}` : ""}`;

function readPrg(path: string, device: string) {
  const prg = parsePrg(new Uint8Array(readFileSync(path)));
  enrichPrg(prg, path, device);
  return prg;
}

async function buildStep(name: "build" | "release", dir: string, device: string): Promise<{ step: CheckStep; prg?: string }> {
  const built = await buildAsync(dir, { device, release: name === "release" });
  if (!built.ok) return { step: step(name, false, count(built.errors.length, "error"), built.errors.length ? built.errors.map(diagLine) : [built.raw]) };
  const printed = name === "release" ? lintRelease(readPrg(built.prg, device)).map(findingLine) : [];
  return { step: step(name, true, built.warnings.length ? count(built.warnings.length, "warning") : "no warnings", [...built.warnings.map(diagLine), ...printed]), prg: built.prg };
}

function lintStep(prg: string, device: string): CheckStep {
  const profile = loadProfile(device);
  const findings = lintReport(readPrg(prg, device), { ciq: profile.ciqVersion, profile }).findings;
  const errors = findings.filter((f) => f.severity === "error"), warnings = findings.filter((f) => f.severity === "warn");
  const missing = hasAppReport(prg, { device }).missingInMj.map((m) => `mj doesn't simulate ${m.api}: ${m.detail}`);
  const notes = findings.length - errors.length - warnings.length;
  return step("lint", !errors.length, `${count(errors.length, "error")}, ${count(warnings.length, "warning")}${notes ? `, ${count(notes, "note")} (mj lint shows them)` : ""}`, [...[...errors, ...warnings].map(findingLine), ...missing]);
}

function runStep(prg: string, device: string, secs: number): CheckStep {
  const { sim } = new Session(prg, { deviceId: device, logFile: false }).start();
  if (!sim.crash) sim.runFor(secs * 1000);
  const warnings = sim.warnings.map((w) => `[${w.kind}] ${w.text}`), crashes = [sim.crash, ...sim.sys.crashes.map((c) => c.crash)].filter((c) => !!c);
  if (crashes.length) return step("run", false, `crashed after ${(sim.nowMs() / 1000).toFixed(1)} s`, [...crashes.map(formatCrash), ...warnings]);
  const perf = sim.perf();
  return step("run", true, `${secs} s without input, ${count(perf.frames, "frame")}${perf.frames ? `, p95 ${perf.frameMs.p95.toFixed(1)} ms` : ""}${sim.exited ? ", and the app closed itself" : ""}`, warnings);
}

async function testStep(dir: string, device: string, jobs?: number): Promise<CheckStep> {
  const run = await runUnitTests(dir, { device, jobs, logFile: false });
  if (run.noTests || (!run.setupError && !run.results.length)) return nothing("tests", "no (:test) functions");
  if (run.setupError) return step("tests", false, "didn't start", [run.setupError]);
  const bad = run.results.filter((t) => t.status !== "PASS").map((t) => `${t.status} ${t.name}: ${t.detail ?? ""}${t.where ? ` at ${t.where}` : ""}`);
  return step("tests", run.ok, `${run.passed} of ${run.results.length} passed`, bad);
}

async function verifyStep(dir: string, prg: string, { device, jobs, spec }: CheckOptions): Promise<CheckStep> {
  let specFile: string | undefined;
  try {
    specFile = specFor(dir, spec);
  } catch (e) {
    return step("verify", false, "not run", [(e as Error).message]);
  }
  const report = await verify({ prg, device, sim: { deviceId: device }, specFile, jobs });
  const saved = saveVerify(report, prg, join(dir, "out", "verify", `${basename(prg, ".prg")}.json`)), found = report.findings.filter((f) => f.reproduced);
  return step("verify", report.ok, `${count(report.search.states, "state")}, ${count(found.length, "finding")}; ${saved}`, found.map((f) => `${f.kind} ${f.title}${f.where ? ` at ${f.where}` : ""}\n  after: ${f.steps.join("; ")}`));
}

async function perfStep(dir: string, device: string, jobs?: number): Promise<CheckStep> {
  const file = join(dir, PERF_SUITE);
  if (!existsSync(file)) return nothing("perf", `no ${PERF_SUITE}`);
  readSuite(file);
  const suite = await runSuite(file, { device, jobs });
  const written = (name: string) => existsSync(join(suite.baselines, `${name}.json`));
  const unwritten = suite.results.filter((r) => r.status === "no baseline" && !written(r.name));
  const bad = suite.results.filter((r) => r.status === "regressed" || r.status === "error" || (r.status === "no baseline" && written(r.name)));
  const summary = `${count(suite.results.length, "scenario")}, ${bad.length} slower or broken${unwritten.length ? `, ${unwritten.length} with no baseline to compare with` : ""}`;
  const result = step("perf", !bad.length, summary, [
    ...bad.flatMap((r) => [`${r.name}: ${r.error ?? (r.status === "no baseline" ? "its baseline can't be read" : r.status)}`, ...r.regressions.map((g) => `  ${g.key}: ${g.baseline ?? "new"} -> ${g.current.toFixed(2)} ${g.unit}`)]),
    ...unwritten.map((r) => `${r.name}: no baseline yet: mj perf-suite ${relative(process.cwd(), file)} --write`),
  ]);
  return unwritten.length && !bad.length ? { ...result, status: "none" } : result;
}

function keeping(files: string[]): () => void {
  const kept = files.filter(existsSync).map((file) => [file, readFileSync(file)] as const);
  return () => kept.forEach(([file, bytes]) => writeFileSync(file, bytes));
}

export async function check(target: string, o: CheckOptions): Promise<CheckReport> {
  const t0 = performance.now(), dir = resolve(target);
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`mj check builds an app, so it takes the app's folder: ${target} isn't one`);
  const report = (steps: CheckStep[]): CheckReport => ({ ok: steps.every((s) => s.status !== "FAIL"), steps, wallMs: performance.now() - t0 });
  const debug = await buildStep("build", dir, o.device);
  if (!debug.prg) return report([debug.step]);
  const testing = testStep(dir, o.device, o.jobs);
  const steps = [debug.step, lintStep(debug.prg, o.device), runStep(debug.prg, o.device, o.secs ?? RUN_SECS), await testing];
  if (!o.full) return report(steps);
  steps.push(await verifyStep(dir, debug.prg, o));
  const putDebugBack = keeping([debug.prg, `${debug.prg}.debug.xml`, builtForFile(debug.prg)]);
  try {
    const release = await buildStep("release", dir, o.device);
    steps.push(release.step);
    if (release.prg) steps.push(await perfStep(dir, o.device, o.jobs).catch((e: Error) => step("perf", false, "not run", [e.message])));
  } finally {
    putDebugBack();
  }
  return report(steps);
}

const DETAILS_SHOWN = 8;

export function formatCheck(r: CheckReport, everything: boolean): string {
  const lines = r.steps.flatMap((s) => {
    const shown = everything ? s.details : s.details.slice(0, DETAILS_SHOWN), left = s.details.length - shown.length;
    return [`${s.status.padEnd(4)}  ${s.name.padEnd(7)}  ${s.summary}`, ...shown.flatMap((d) => d.split("\n").map((line) => `        ${line}`)), ...(left ? [`        ${left} more: --json lists them all`] : [])];
  });
  return [...lines, `${r.ok ? "PASSED" : "FAILED"} in ${(r.wallMs / 1000).toFixed(1)} s`].join("\n");
}
