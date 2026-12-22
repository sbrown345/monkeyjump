import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { z } from "zod";
import { chooseDevice } from "../app/project.ts";
import { checkRatchet, readProfile, writeRatchet, type ProfileReport } from "./prof.ts";
import { findingCounts, RATCHETED_FINDINGS } from "../sim/findings.ts";
import { assertSuiteSafeSteps, parseAssumptions } from "../session.ts";

const assumeSchema = z.record(z.string(), z.string()).transform((spec, ctx) => {
  try {
    return parseAssumptions(spec);
  } catch (e) {
    ctx.addIssue({ code: "custom", message: (e as Error).message });
    return z.NEVER;
  }
});

const scenarioSchema = z.object({
  name: z.string().regex(/^[\w.-]+$/, "a scenario name is letters, digits, '_', '.' and '-' (it names the baseline file)"),
  script: z.string(),
  frames: z.number().int().positive().optional(),
  measure: z.string().optional(),
  watchMs: z.boolean().optional(),
  assume: assumeSchema.optional(),
}).refine((s) => s.frames === undefined || s.measure === undefined, "give frames or measure, not both");
const suiteSchema = z.object({
  prg: z.string(),
  baselines: z.string(),
  device: z.string().optional(),
  watchdog: z.number().int().positive().optional(),
  tolerancePct: z.number().nonnegative().default(5),
  toleranceMs: z.number().nonnegative().default(0.2),
  newThresholdMs: z.number().nonnegative().default(0.2),
  watchTolerancePct: z.number().nonnegative().default(5),
  scenarios: z.array(scenarioSchema).min(1),
});

export type Scenario = z.infer<typeof scenarioSchema>;
export type SuiteJob = { prg: string; device: string; watchdog?: number; scenario: Scenario };
export type SuiteJobResult = { name: string; profile?: ProfileReport; error?: string; wallMs: number };
export type Regression = { key: string; baseline?: number; current: number; limit: number; unit: "ms/frame" | "watch ms" | "findings" };
export type ScenarioResult = SuiteJobResult & {
  status: "ok" | "regressed" | "error" | "written" | "no baseline" | "assumed";
  regressions: Regression[];
  baselineMs?: number;
};

function assertInsideDir(root: string, target: string, label: string): void {
  const within = (p: string) => p === root || p.startsWith(root + sep);
  if (!within(target)) throw new Error(`${label} is outside ${root}`);
  let cur = target;
  while (!existsSync(cur)) {
    const parent = dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  if (existsSync(cur) && !within(realpathSync(cur))) throw new Error(`${label} escapes ${root}`);
  if (existsSync(target) && lstatSync(target).isSymbolicLink()) throw new Error(`${label} cannot be a symlink`);
}

export function readSuite(path: string) {
  const parsed = suiteSchema.safeParse(JSON.parse(readFileSync(path, "utf8")));
  if (!parsed.success) throw new Error(`${path}: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  const names = parsed.data.scenarios.map((s) => s.name);
  const dup = names.find((n, i) => names.indexOf(n) !== i);
  if (dup) throw new Error(`${path}: two scenarios are named ${dup}`);
  const base = realpathSync(dirname(resolve(path)));
  const baselines = resolve(base, parsed.data.baselines);
  assertInsideDir(base, baselines, `${path}: baselines folder ${parsed.data.baselines}`);
  for (const s of parsed.data.scenarios) {
    assertSuiteSafeSteps(s.script, `${path} (${s.name}.script)`);
    if (s.measure !== undefined) assertSuiteSafeSteps(s.measure, `${path} (${s.name}.measure)`);
  }
  return { ...parsed.data, base, prg: resolve(base, parsed.data.prg), baselines };
}

// Hands the next scenario to whichever worker is free, so a slow scenario doesn't hold up a share of others.
async function runJobs(jobs: SuiteJob[], workers: number): Promise<SuiteJobResult[]> {
  const results: SuiteJobResult[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: workers }, () => new Promise<void>((done, fail) => {
    const w = new Worker(new URL("./perf-suite-worker.ts", import.meta.url).href);
    const feed = () => {
      const job = jobs[next++];
      if (!job) {
        w.terminate();
        done();
        return;
      }
      w.postMessage(job);
    };
    w.onmessage = (ev) => {
      results.push(ev.data as SuiteJobResult);
      feed();
    };
    w.onerror = (ev) => {
      w.terminate();
      fail(new Error(`perf-suite worker failed: ${ev.message}`));
    };
    feed();
  })));
  return results;
}

export async function runSuite(path: string, o: { jobs?: number; only?: string; write?: boolean; device?: string } = {}) {
  const suite = readSuite(path);
  const only = o.only ? new RegExp(o.only) : null;
  const picked = suite.scenarios.filter((s) => !only || only.test(s.name));
  if (!picked.length) throw new Error(`no scenario matches ${o.only}`);
  const assumed = picked.find((s) => s.assume);
  if (o.write && assumed) throw new Error(`scenario ${assumed.name} assumes function costs, so it is hypothetical: --write won't make a baseline from it (leave it out with --only)`);
  if (o.jobs !== undefined && !(Number.isInteger(o.jobs) && o.jobs >= 1)) throw new Error(`--jobs takes a whole number of at least 1 (got ${o.jobs})`);
  const device = o.device ?? suite.device ?? chooseDevice(suite.prg, undefined, { prg: suite.prg }).device;
  const workers = Math.max(1, Math.min(o.jobs ?? availableParallelism(), picked.length));
  const t0 = performance.now();
  const raw = await runJobs(picked.map((scenario) => ({ prg: suite.prg, device, watchdog: suite.watchdog, scenario })), workers);
  const byName = new Map(raw.map((r) => [r.name, r]));
  if (o.write) {
    assertInsideDir(suite.base, suite.baselines, `${path}: baselines folder`);
    mkdirSync(suite.baselines, { recursive: true });
  }
  const results = picked.map((scenario): ScenarioResult => {
    const r = byName.get(scenario.name)!;
    if (!r.profile) return { ...r, status: "error", regressions: [] };
    if (scenario.assume) return { ...r, status: "assumed", regressions: [] };
    const file = join(suite.baselines, `${scenario.name}.json`);
    assertInsideDir(suite.base, file, `${path}: baseline ${scenario.name}.json`);
    if (o.write) {
      writeRatchet(file, r.profile);
      return { ...r, status: "written", regressions: [] };
    }
    let base: ProfileReport;
    try {
      base = readProfile(file, "fn");
    } catch {
      return { ...r, status: "no baseline", regressions: [] };
    }
    const check = checkRatchet(r.profile, base, { percent: suite.tolerancePct, ms: suite.toleranceMs, newMs: suite.newThresholdMs });
    const regressions: Regression[] = check.regressions.map((g) => ({ key: g.key, baseline: g.baselineMs, current: g.totalMs, limit: g.limitMs, unit: "ms/frame" }));
    if (base.frameP95Ms !== undefined && r.profile.frameP95Ms !== undefined) {
      const limit = base.frameP95Ms + Math.max(suite.toleranceMs, base.frameP95Ms * suite.tolerancePct / 100);
      if (r.profile.frameP95Ms > limit) regressions.push({ key: "frame p95", baseline: base.frameP95Ms, current: r.profile.frameP95Ms, limit, unit: "ms/frame" });
    }
    if (scenario.watchMs) {
      const limit = base.watchMs * (1 + suite.watchTolerancePct / 100);
      if (r.profile.watchMs > limit) regressions.push({ key: "watch time", baseline: base.watchMs, current: r.profile.watchMs, limit, unit: "watch ms" });
    }
    if (base.findings && r.profile.findings) {
      const was = findingCounts(base.findings), now = findingCounts(r.profile.findings);
      for (const kind of RATCHETED_FINDINGS) {
        const limit = was[kind] ?? 0;
        if ((now[kind] ?? 0) > limit) regressions.push({ key: kind, baseline: limit, current: now[kind]!, limit, unit: "findings" });
      }
    }
    return { ...r, status: regressions.length ? "regressed" : "ok", regressions, baselineMs: base.totals.totalMs };
  });
  const ok = results.every((r) => r.status === "ok" || r.status === "written" || r.status === "assumed");
  return { ok, results, workers, wallMs: performance.now() - t0, baselines: suite.baselines };
}
