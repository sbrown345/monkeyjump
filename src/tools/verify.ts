import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { analyzeBytecode } from "../lint/bytecode.ts";
import { enrichPrg } from "../prg/debugxml.ts";
import { parsePrg } from "../prg/reader.ts";
import { splitSteps } from "../session.ts";
import { loadProfile } from "../sim/profile.ts";
import type { SimOptions } from "../sim/sim.ts";
import { inputDevice, searchActions } from "./verify-inputs.ts";
import { signature, type Failure, type FailureKind, type Peak } from "./verify-run.ts";
import { higher, loadSpec, type Found, type Job, type JobResult, type WorkerInit } from "./verify-worker.ts";

export const SPEC_FILE = "invariants.ts";

export interface VerifyOptions {
  prg: string;
  sim: SimOptions;
  device: string;
  specFile?: string;
  actions?: string[];
  depth?: number;
  walkLength?: number;
  secs?: number;
  jobs?: number;
  seed?: number;
}

export interface VerifyFinding extends Failure {
  steps: string[];
  times: number;
  shrunkFrom: number;
  reproduced: boolean;
}

export interface VerifyReport {
  ok: boolean;
  search: { depth: number; states: number; paths: number; complete: boolean };
  walks: { count: number; steps: number };
  coverage: { functions: number; reached: number; missed: string[] };
  peak: Peak | undefined;
  findings: VerifyFinding[];
  setup: string;
  peers: number;
  boost: string | undefined;
  seed: number;
  wallMs: number;
}

const FAILS: ReadonlySet<FailureKind> = new Set(["crash", "invariant", "leak"]);
const ORDER: FailureKind[] = ["crash", "invariant", "leak", "frozen", "simulator", "trapped", "warning"];
const SHRINK_MS = 10_000;

class Pool {
  private readonly workers: Worker[];
  private constructor(workers: Worker[]) {
    this.workers = workers;
  }

  static async start(size: number, init: WorkerInit): Promise<Pool> {
    const workers = Array.from({ length: size }, () => new Worker(new URL("./verify-worker.ts", import.meta.url).href));
    const pool = new Pool(workers);
    await Promise.all(workers.map((w) => pool.ask(w, { init })));
    return pool;
  }

  private ask<T>(w: Worker, message: { init: WorkerInit } | { job: Job }): Promise<T> {
    return new Promise((done, fail) => {
      w.onmessage = (ev) => done(ev.data as T);
      w.onerror = (ev) => fail(new Error(`verify worker failed: ${ev.message}`));
      w.postMessage(message);
    });
  }

  async run(next: () => Job | undefined, take: (r: JobResult, job: Job) => void): Promise<void> {
    await Promise.all(this.workers.map(async (w) => {
      for (let job = next(); job; job = next()) take(await this.ask<JobResult>(w, { job }), job);
    }));
  }

  coverage(): Promise<(JobResult & { kind: "coverage" })[]> {
    return Promise.all(this.workers.map((w) => this.ask<JobResult & { kind: "coverage" }>(w, { job: { kind: "coverage" } })));
  }

  stop() {
    for (const w of this.workers) w.terminate();
  }
}

export async function verify(o: VerifyOptions): Promise<VerifyReport> {
  const t0 = performance.now();
  const spec = await loadSpec(o.specFile, o.actions);
  const prg = parsePrg(new Uint8Array(readFileSync(o.prg)));
  enrichPrg(prg, o.prg, o.device);
  const inputs = inputDevice(loadProfile(o.device));
  const actions = spec.actions ?? searchActions(inputs);
  const budgetMs = (o.secs ?? 30) * 1000;
  const seed = o.seed ?? 1;
  const pool = await Pool.start(o.jobs ?? Math.max(1, availableParallelism() >> 1), {
    prg: o.prg, opts: o.sim, specFile: o.specFile, actions: o.actions, inputs, codeSize: prg.code.length, boost: process.env.MJ_BOOST,
  });

  const bySignature = new Map<string, Found & { times: number }>();
  const note = (all: Found[]) => {
    for (const f of all) {
      const key = signature(f.failure);
      const known = bySignature.get(key);
      if (!known) bySignature.set(key, { ...f, times: 1 });
      else {
        known.times++;
        if (f.steps.length < known.steps.length) known.steps = f.steps;
      }
    }
  };

  try {
    const search = { depth: 0, states: 0, paths: 0, complete: false };
    const searchUntil = t0 + budgetMs * (o.walkLength === 0 ? 1 : 0.5);
    const seen = new Set<string>();
    let level: string[][] = [[]];
    while (level.length && search.depth <= (o.depth ?? Infinity)) {
      const results = new Map<string[], JobResult & { kind: "path" }>();
      let at = 0;
      await pool.run(
        () => (at < level.length && performance.now() < searchUntil ? { kind: "path", steps: level[at++]! } : undefined),
        (r, job) => void (r.kind === "path" && job.kind === "path" && results.set(job.steps, r)),
      );
      const next: string[][] = [];
      for (const steps of level) {
        const r = results.get(steps);
        if (!r) continue;
        search.paths++;
        note(r.found);
        if (!r.key || seen.has(r.key)) continue;
        seen.add(r.key);
        const enabled = !r.exited ? actions : spec.peers ? [] : actions.filter((a) => a.startsWith("relaunch"));
        for (const a of enabled) next.push([...steps, a]);
      }
      if (results.size < level.length) break;
      search.depth++;
      level = next;
      search.complete = next.length === 0;
    }
    search.states = seen.size;
    search.depth = Math.max(0, search.depth - 1);

    const walks = { count: 0, steps: 0 };
    const length = o.walkLength ?? 40;
    if (length > 0) {
      await pool.run(
        () => (performance.now() < t0 + budgetMs ? { kind: "walk", seed: seed * 1_000_003 + walks.count++, length } : undefined),
        (r) => {
          if (r.kind !== "walk") return;
          walks.steps += r.steps;
          note(r.found);
        },
      );
    }

    const reached = await pool.coverage();
    const findings: VerifyFinding[] = [];
    const queue = [...bySignature];
    await pool.run(
      () => {
        const next = queue.shift();
        return next && { kind: "shrink", steps: next[1].steps, signature: next[0], deadlineMs: SHRINK_MS };
      },
      (r, job) => {
        if (r.kind !== "shrink" || job.kind !== "shrink") return;
        const f = bySignature.get(job.signature)!;
        findings.push({ ...f.failure, ...r.failure, steps: r.steps, times: f.times, shrunkFrom: f.steps.length, reproduced: r.reproduced });
      },
    );
    findings.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.times - a.times || a.title.localeCompare(b.title));

    const functions = analyzeBytecode(prg);
    const missed = functions.filter((f) => !reached.some((r) => r.covered[f.pc])).map((f) => f.qualified);
    return {
      ok: !findings.some((f) => FAILS.has(f.kind)),
      search, walks, findings, seed,
      coverage: { functions: functions.length, reached: functions.length - missed.length, missed },
      peak: reached.reduce<Peak | undefined>((most, r) => higher(most, r.peak), undefined),
      setup: splitSteps(spec.setup ?? "wait 500ms").join("; "),
      peers: spec.peers ?? 0,
      boost: process.env.MJ_BOOST,
      wallMs: performance.now() - t0,
    };
  } finally {
    pool.stop();
  }
}

export function specFor(target: string, flag: string | undefined): string | undefined {
  if (flag) {
    if (!existsSync(flag)) throw new Error(`--spec: no file ${flag}`);
    return resolve(flag);
  }
  const beside = join(resolve(target), SPEC_FILE);
  if (existsSync(beside)) {
    throw new Error(`found ${beside}: invariants.ts runs as TypeScript on this machine, so mj verify doesn't load it automatically. Inspect it and pass --spec ${beside}, or pass the .prg path to verify without it`);
  }
  return undefined;
}

export function printVerify(r: VerifyReport, prg: string, out: string) {
  const app = relative(process.cwd(), prg) || prg;
  const { search, walks, coverage } = r;
  console.log(`search: ${search.states} states over ${search.paths} paths, every input order up to ${search.depth} steps${search.complete && search.states ? "; no new states are left" : ""}`);
  console.log(`walks:  ${walks.count} random walks, ${walks.steps} steps (seed ${r.seed})`);
  console.log(`code:   ${coverage.reached} of ${coverage.functions} functions ran${coverage.missed.length ? `; not reached: ${coverage.missed.slice(0, 8).join(", ")}${coverage.missed.length > 8 ? ` and ${coverage.missed.length - 8} more` : ""}` : ""}`);
  if (r.peak) console.log(`peak:   ${r.peak.ops} of ${r.peak.watchdog} watchdog bytecodes in one ${r.peak.callback}, ~${Math.round(r.peak.bytes / 1024)} of ${Math.round(r.peak.memory / 1024)} KB${r.peak.pool ? `, ${(r.peak.pool / 1048576).toFixed(1)} of ${(r.peak.poolLimit / 1048576).toFixed(1)} MB of graphics memory` : ""}`);
  for (const f of r.findings) {
    console.log(`\n${f.kind}  ${f.title}${f.where ? `\n  at ${f.where}` : ""}`);
    console.log(`  seen ${f.times}x, ${f.steps.length} steps (shrunk from ${f.shrunkFrom})${f.reproduced ? "" : ", NOT reproduced on replay"}`);
    console.log(`  mj run ${app} --no-log-file${r.boost ? ` --boost ${r.boost}` : ""}${` --peer ${app}`.repeat(r.peers)} "${[r.setup, ...f.steps].join("; ")}"`);
  }
  const count = (k: FailureKind) => r.findings.filter((f) => f.kind === k).length;
  console.log(`\n${r.ok ? "no crash, broken invariant or leak found" : "FAILED"}: ${ORDER.map((k) => `${count(k)} ${k}`).join(", ")} in ${(r.wallMs / 1000).toFixed(1)} s; ${out}`);
}

export function saveVerify(r: VerifyReport, prg: string, out: string | undefined): string {
  const file = resolve(out ?? join("out", "verify", `${basename(prg, ".prg")}.json`));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(r, null, 2));
  return relative(process.cwd(), file);
}
