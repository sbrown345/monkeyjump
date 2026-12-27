import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { analyzeBytecode } from "../lint/bytecode.ts";
import { enrichPrg } from "../prg/debugxml.ts";
import { parsePrg } from "../prg/reader.ts";
import { splitSteps } from "../session.ts";
import { loadProfile } from "../sim/profile.ts";
import type { SimOptions } from "../sim/sim.ts";
import { inputDevice, searchActions } from "./verify-inputs.ts";
import { signature, type Failure, type FailureKind, type Path, type Peak, type Save } from "./verify-run.ts";
import { higher, loadSpec, type Found, type Job, type JobResult, type Reached, type Siblings, type WorkerInit } from "./verify-worker.ts";

export const SPEC_FILE = "invariants.ts";

export interface VerifyOptions {
  prg: string;
  sim: SimOptions;
  device: string;
  specFile?: string;
  actions?: string[];
  depth?: number;
  walkLength?: number;
  maxWalks?: number;
  secs?: number;
  jobs?: number;
  seed?: number;
  saves?: string[];
  fullPool?: boolean;
}

export interface VerifyFinding extends Failure {
  steps: string[];
  save: string | undefined;
  times: number;
  shrunkFrom: number;
  reproduced: boolean;
}

export interface VerifyReport {
  ok: boolean;
  search: { depth: number; states: number; paths: number; complete: boolean };
  walks: { count: number; steps: number };
  fullPool: { places: number; tried: number } | undefined;
  coverage: { functions: number; reached: number; missed: string[] };
  peak: Peak | undefined;
  replays: { steps: number; unsaved: { why: string; states: number }[] };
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
const POOL_WORTH_FILLING = 0.25;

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

  async run(next: (worker: number) => Job | undefined, take: (r: JobResult, job: Job, worker: number) => void): Promise<void> {
    await Promise.all(this.workers.map(async (w, i) => {
      for (let job = next(i); job; job = next(i)) take(await this.ask<JobResult>(w, { job }), job, i);
    }));
  }

  get size() { return this.workers.length; }

  coverage(): Promise<(JobResult & { kind: "coverage" })[]> {
    return Promise.all(this.workers.map((w) => this.ask<JobResult & { kind: "coverage" }>(w, { job: { kind: "coverage" } })));
  }

  stop() {
    for (const w of this.workers) w.terminate();
  }
}

interface Group extends Siblings {
  heldBy: number | undefined;
}

function toTheWorkerThatHoldsIt(level: Group[], workers: number): (worker: number) => Group | undefined {
  const unheld: Group[] = [], held = Array.from({ length: workers }, (): Group[] => []);
  for (const group of level) (group.heldBy === undefined ? unheld : held[group.heldBy]!).push(group);
  const stolen = () => held.reduce((a, b) => (b.length > a.length ? b : a)).pop();
  return (worker) => held[worker]!.shift() ?? unheld.shift() ?? stolen();
}

export async function verify(o: VerifyOptions): Promise<VerifyReport> {
  const t0 = performance.now();
  const spec = await loadSpec(o.specFile, o.actions);
  const setup = splitSteps(spec.setup ?? "wait 500ms").join("; ");
  const prg = parsePrg(new Uint8Array(readFileSync(o.prg)));
  enrichPrg(prg, o.prg, o.device);
  const inputs = inputDevice(loadProfile(o.device));
  const actions = spec.actions ?? searchActions(inputs);
  const budgetMs = (o.secs ?? 30) * 1000;
  const seed = o.seed ?? 1;
  const saves: Save[] = o.saves?.length ? o.saves.map(readSave) : [{ file: "", storage: {} }];
  const pool = await Pool.start(o.jobs ?? Math.max(1, availableParallelism() >> 1), {
    prg: o.prg, opts: o.sim, specFile: o.specFile, actions: o.actions, saves, inputs, codeSize: prg.code.length, boost: process.env.MJ_BOOST,
  });

  const bySignature = new Map<string, Found & { times: number }>();
  const note = (all: Found[]) => {
    for (const f of all) {
      const key = signature(f.failure);
      const known = bySignature.get(key);
      if (!known) bySignature.set(key, { ...f, times: 1 });
      else {
        known.times++;
        if (f.steps.length < known.steps.length) Object.assign(known, f);
      }
    }
  };
  const buffers = new Map<string, Path>();
  const noteBuffers = (at: string[], { save, steps }: Path) => {
    for (const site of at) if (steps.length < (buffers.get(site)?.steps.length ?? Infinity)) buffers.set(site, { save, steps });
  };

  try {
    const search = { depth: 0, states: 0, paths: 0, complete: false };
    const searchUntil = t0 + budgetMs * (o.walkLength === 0 ? 1 : 0.5);
    const seen = new Set<string>();
    let level: Group[] = saves.map((_, save) => ({ save, from: [], then: [[]], heldBy: undefined }));
    while (level.length && search.depth <= (o.depth ?? Infinity)) {
      const results = new Map<string[][], { reached: Reached[]; worker: number }>();
      const next = toTheWorkerThatHoldsIt(level, pool.size);
      await pool.run(
        (worker) => {
          const forMs = searchUntil - performance.now(), group = forMs > 0 ? next(worker) : undefined;
          return group && { kind: "siblings", save: group.save, from: group.from, then: group.then, forMs };
        },
        (r, job, worker) => void (r.kind === "siblings" && job.kind === "siblings" && results.set(job.then, { reached: r.reached, worker })),
      );
      const deeper: Group[] = [];
      let whole = true;
      for (const { save, from, then } of level) {
        const { reached = [], worker } = results.get(then) ?? {};
        whole &&= reached.length === then.length;
        for (const [i, r] of reached.entries()) {
          const steps = [...from, ...then[i]!];
          search.paths++;
          noteBuffers(r.buffers, { save, steps });
          note(r.found);
          if (!r.key || seen.has(r.key)) continue;
          seen.add(r.key);
          const enabled = !r.exited ? actions : spec.peers ? [] : actions.filter((a) => a.startsWith("relaunch"));
          if (enabled.length) deeper.push({ save, from: steps, then: enabled.map((a) => [a]), heldBy: worker });
        }
      }
      if (!whole) break;
      search.depth++;
      level = deeper;
      search.complete = deeper.length === 0;
    }
    search.states = seen.size;
    search.depth = Math.max(0, search.depth - 1);

    const walks = { count: 0, steps: 0 };
    const length = o.walkLength ?? 40;
    if (length > 0) {
      await pool.run(
        () => (walks.count < (o.maxWalks ?? Infinity) && performance.now() < t0 + budgetMs ? { kind: "walk", seed: seed * 1_000_003 + walks.count++, length } : undefined),
        (r) => {
          if (r.kind !== "walk") return;
          walks.steps += r.steps.length;
          noteBuffers(r.buffers, r);
          note(r.found);
        },
      );
    }

    const reached = await pool.coverage();
    const fullPool = o.fullPool ? { places: buffers.size, tried: 0 } : undefined;
    if (fullPool) {
      const places = eachCallbackInTurn([...buffers].sort(([, a], [, b]) => a.steps.length - b.steps.length));
      const until = performance.now() + budgetMs;
      await pool.run(
        () => {
          const next = performance.now() < until ? places.shift() : undefined;
          return next && { kind: "full-pool", at: next[0], ...next[1] };
        },
        (r) => {
          if (r.kind !== "full-pool") return;
          fullPool.tried++;
          note(r.found);
        },
      );
    }
    const findings: VerifyFinding[] = [];
    const queue = [...bySignature];
    await pool.run(
      () => {
        const next = queue.shift();
        return next && { kind: "shrink", save: next[1].save, steps: next[1].steps, at: next[1].at, signature: next[0], deadlineMs: SHRINK_MS };
      },
      (r, job) => {
        if (r.kind !== "shrink" || job.kind !== "shrink") return;
        const f = bySignature.get(job.signature)!;
        findings.push({ ...f.failure, ...r.failure, steps: r.steps, save: saves[f.save]!.file || undefined, times: f.times, shrunkFrom: f.steps.length, reproduced: r.reproduced });
      },
    );
    findings.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.times - a.times || a.title.localeCompare(b.title));

    const unsaved = new Map<string, number>();
    for (const r of reached) for (const [why, states] of r.unsaved) unsaved.set(why, (unsaved.get(why) ?? 0) + states);

    const functions = analyzeBytecode(prg);
    const missed = functions.filter((f) => !reached.some((r) => r.covered[f.pc])).map((f) => f.qualified);
    return {
      ok: !findings.some((f) => FAILS.has(f.kind)),
      search, walks, findings, seed, fullPool,
      coverage: { functions: functions.length, reached: functions.length - missed.length, missed },
      peak: reached.reduce<Peak | undefined>((most, r) => higher(most, r.peak), undefined),
      replays: { steps: reached.reduce((sum, r) => sum + r.replayed, 0), unsaved: [...unsaved].map(([why, states]) => ({ why, states })) },
      setup,
      peers: spec.peers ?? 0,
      boost: process.env.MJ_BOOST,
      wallMs: performance.now() - t0,
    };
  } finally {
    pool.stop();
  }
}

// An app tends to catch a full pool in all of one callback or in none of it.
function eachCallbackInTurn<T>(places: [at: string, T][]): [at: string, T][] {
  const turns = new Map<string, number>();
  return places
    .map((place) => {
      const callback = place[0].slice(place[0].lastIndexOf(" < ") + 1).replace(/:\d+\)$/, "");
      const turn = turns.get(callback) ?? 0;
      turns.set(callback, turn + 1);
      return { place, turn };
    })
    .sort((a, b) => a.turn - b.turn)
    .map(({ place }) => place);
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

function readSave(file: string): Save {
  let storage: unknown;
  try {
    storage = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(`--saves: ${file} isn't JSON: ${(e as Error).message}`);
  }
  if (typeof storage !== "object" || !storage || Array.isArray(storage)) throw new Error(`--saves: ${file} should hold one object, with a value for each Application.Storage key`);
  return { file, storage: storage as Record<string, unknown> };
}

export function saveFiles(at: string): string[] {
  for (const p of at.split(",")) if (!existsSync(p)) throw new Error(`--saves: no file or folder ${p}`);
  const files = at.split(",").flatMap((p) => (statSync(p).isDirectory() ? readdirSync(p).filter((f) => f.endsWith(".json")).sort().map((f) => join(p, f)) : [p]));
  if (!files.length) throw new Error(`--saves: no .json files in ${at}`);
  return files.map((f) => relative(process.cwd(), resolve(f)));
}

export function printVerify(r: VerifyReport, prg: string, out: string) {
  const app = relative(process.cwd(), prg) || prg;
  const { search, walks, coverage } = r;
  console.log(`search: ${search.states} states over ${search.paths} paths, every input order up to ${search.depth} steps${search.complete && search.states ? "; no new states are left" : ""}`);
  console.log(`walks:  ${walks.count} random walks, ${walks.steps} steps (seed ${r.seed})`);
  console.log(`code:   ${coverage.reached} of ${coverage.functions} functions ran${coverage.missed.length ? `; not reached: ${coverage.missed.slice(0, 8).join(", ")}${coverage.missed.length > 8 ? ` and ${coverage.missed.length - 8} more` : ""}` : ""}`);
  for (const { why, states } of r.replays.unsaved) console.log(`slower: mj couldn't save ${states} states, so it played them again from an earlier one: ${why}`);
  if (r.peak) console.log(`peak:   ${r.peak.ops} of ${r.peak.watchdog} watchdog bytecodes in one ${r.peak.callback}, ~${Math.round(r.peak.bytes / 1024)} of ${Math.round(r.peak.memory / 1024)} KB${r.peak.pool ? `, ${(r.peak.pool / 1048576).toFixed(1)} of ${(r.peak.poolLimit / 1048576).toFixed(1)} MB of graphics memory` : ""}`);
  if (r.fullPool) console.log(`full:   graphics memory ran out at ${r.fullPool.tried} of the ${r.fullPool.places} places that make a BufferedBitmap${r.fullPool.tried < r.fullPool.places ? "; raise --secs for the rest" : ""}`);
  else if (r.peak && r.peak.pool > r.peak.poolLimit * POOL_WORTH_FILLING) console.log("        --full-pool tries each BufferedBitmap with no room for it");
  for (const f of r.findings) {
    console.log(`\n${f.reproduced ? "" : "NOT CONFIRMED  "}${f.kind}  ${f.title}${f.where ? `\n  at ${f.where}` : ""}`);
    console.log(`  seen ${f.times}x, ${f.steps.length} steps (shrunk from ${f.shrunkFrom})`);
    if (!f.reproduced) console.log("  mj saw this in the search, but playing the steps from launch doesn't show it. That is a fault in mj or in the rule, not a finding about the app.");
    console.log(`  mj run ${app} --no-log-file${f.save ? ` --seed ${f.save}` : ""}${f.fullPoolAt ? ` --full-pool-at ${f.fullPoolAt}` : ""}${r.boost ? ` --boost ${r.boost}` : ""}${` --peer ${app}`.repeat(r.peers)} "${[r.setup, ...f.steps].join("; ")}"`);
  }
  const count = (k: FailureKind) => r.findings.filter((f) => f.reproduced && f.kind === k).length;
  const unconfirmed = r.findings.filter((f) => !f.reproduced).length;
  console.log(`\n${r.ok ? "no crash, broken invariant or leak found" : "FAILED"}: ${ORDER.map((k) => `${count(k)} ${k}`).join(", ")}${unconfirmed ? `, ${unconfirmed} not confirmed` : ""} in ${(r.wallMs / 1000).toFixed(1)} s; ${out}`);
}

export function saveVerify(r: VerifyReport, prg: string, out: string | undefined): string {
  const file = resolve(out ?? join("out", "verify", `${basename(prg, ".prg")}.json`));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(r, null, 2));
  return relative(process.cwd(), file);
}
