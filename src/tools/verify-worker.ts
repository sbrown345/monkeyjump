import { pathToFileURL } from "node:url";
import { splitSteps } from "../session.ts";
import { mulberry32, randomStep, type InputDevice } from "./verify-inputs.ts";
import { Run, signature, type Failure, type Path, type Peak, type Save, type Target, type VerifySpec } from "./verify-run.ts";
import { stateKey } from "./verify-state.ts";
import { States } from "./verify-states.ts";
import type { SimOptions } from "../sim/sim.ts";

export interface WorkerInit {
  prg: string;
  opts: SimOptions;
  specFile?: string;
  actions?: string[];
  saves: Save[];
  inputs: InputDevice;
  codeSize: number;
  boost: string | undefined;
}

export interface Siblings {
  save: number;
  from: string[];
  then: string[][];
}

export type Job =
  | ({ kind: "siblings"; forMs: number } & Siblings)
  | { kind: "walk"; seed: number; length: number }
  | ({ kind: "full-pool"; at: string } & Path)
  | ({ kind: "shrink"; signature: string; at?: string; deadlineMs: number } & Path)
  | { kind: "coverage" };

export interface Found extends Path {
  failure: Failure;
  at?: string;
}

export interface Reached {
  key: string;
  exited: boolean;
  found: Found[];
  buffers: string[];
}

export type JobResult =
  | { kind: "siblings"; reached: Reached[] }
  | ({ kind: "walk"; found: Found[]; buffers: string[] } & Path)
  | { kind: "full-pool"; found: Found[] }
  | { kind: "shrink"; steps: string[]; reproduced: boolean; failure?: Failure }
  | { kind: "coverage"; covered: Uint8Array; peak: Peak | undefined; unsaved: Map<string, number>; replayed: number };

declare const self: Worker;

const CORPUS_SHARE = 0.6;
const LOOKS_AT_THE_SCREEN = /^(\d+:\s*)?(shot|burnin)\b/;
const FOUND_AT_THE_END = /^(trapped|frozen|warning\|\[nan\])/;

let init: WorkerInit;
let target: Target;
let covered: Uint8Array;
let states: States;
let peak: Peak | undefined;
const corpus: Path[] = [];

export async function loadSpec(file: string | undefined, actions: string[] | undefined): Promise<VerifySpec> {
  const spec: VerifySpec = file ? ((await import(pathToFileURL(file).href)) as { default: VerifySpec }).default : {};
  return { ...spec, ...(actions && { actions }) };
}

export function higher(a: Peak | undefined, b: Peak | undefined): Peak | undefined {
  if (!a || !b) return a || b ? { ...(a ?? b)! } : undefined;
  return { ...(a.ops >= b.ops ? a : b), bytes: Math.max(a.bytes, b.bytes), pool: Math.max(a.pool, b.pool) };
}

function found(run: Run): Found[] {
  peak = higher(peak, run.peak);
  const { save } = run, at = run.pool.refused?.at;
  const out: Found[] = [...run.warnings.values()].map((w) => ({ ...w, save }));
  if (run.failure) out.push({ failure: run.failure, steps: run.steps.slice(), save, at });
  return out;
}

function siblings({ save, from, then }: Siblings, forMs: number): JobResult {
  const deadline = performance.now() + forMs, reached: Reached[] = [];
  if (then.length > 1) states.hold(states.at({ save, steps: from }));
  for (const steps of then) {
    if (performance.now() >= deadline) break;
    const run = states.at({ save, steps: [...from, ...steps] });
    reached.push({ key: run.over ? "" : stateKey(run.session), exited: run.exited, found: found(run), buffers: [...run.pool.sites.keys()] });
  }
  return { kind: "siblings", reached };
}

function walk(seed: number, length: number): JobResult {
  const random = mulberry32(seed);
  const from: Path = corpus.length && random() < CORPUS_SHARE ? corpus[Math.floor(random() * corpus.length)]! : { save: Math.floor(random() * target.saves.length), steps: [] };
  const run = states.at(from);
  states.hold(run);
  while (!run.over && run.steps.length < from.steps.length + length) {
    const actions = target.spec.actions;
    const step = run.exited ? "relaunch 500ms" : actions ? actions[Math.floor(random() * actions.length)]! : randomStep(random, init.inputs);
    if (run.exited && run.session.peers.length) break;
    if (run.step(step)) {
      corpus.push({ save: from.save, steps: run.steps.slice() });
      states.hold(run);
    }
  }
  const steps = run.steps.slice();
  run.finish(init.inputs);
  return { kind: "walk", save: run.save, steps, found: found(run), buffers: [...run.pool.sites.keys()] };
}

function crashOnlyWhenFull({ save, steps }: Path, at: string, target: Target): Found[] {
  const crashes = found(new Run(target, save, undefined, at).replay(steps)).filter((f) => f.failure.fullPoolAt);
  const crashesAnyway = crashes.length > 0 && new Run(target, save).replay(steps).failure?.kind === "crash";
  return crashesAnyway ? [] : crashes;
}

function fails({ save, steps }: Path, want: string, at: string | undefined, target: Target): Failure | undefined {
  if (at) return crashOnlyWhenFull({ save, steps }, at, target).find((f) => signature(f.failure) === want)?.failure;
  const run = new Run(target, save).replay(steps);
  if (FOUND_AT_THE_END.test(want)) run.finish(init.inputs);
  return found(run).find((f) => signature(f.failure) === want)?.failure;
}

function shrink({ save, steps, signature: want, at: fullAt, deadlineMs }: Job & { kind: "shrink" }): JobResult {
  const deadline = performance.now() + deadlineMs;
  let failure = fails({ save, steps }, want, fullAt, { ...target, opts: { ...target.opts, screenUnseen: false } });
  if (!failure) return { kind: "shrink", steps, reproduced: false };
  for (let size = Math.ceil(steps.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2)) {
    for (let at = 0; at < steps.length && performance.now() < deadline; ) {
      const shorter = [...steps.slice(0, at), ...steps.slice(at + size)];
      const still = fails({ save, steps: shorter }, want, fullAt, target);
      if (still) [steps, failure] = [shorter, still];
      else at += size;
    }
  }
  return { kind: "shrink", steps, reproduced: true, failure };
}

function perform(job: Job): JobResult {
  switch (job.kind) {
    case "siblings": return siblings(job, job.forMs);
    case "walk": return walk(job.seed, job.length);
    case "full-pool": return { kind: "full-pool", found: crashOnlyWhenFull(job, job.at, target) };
    case "shrink": return shrink(job);
    case "coverage": return { kind: "coverage", covered, peak, unsaved: states.unsaved, replayed: states.replayed };
  }
}

if (!Bun.isMainThread) {
  self.onmessage = async (ev: MessageEvent<{ init: WorkerInit } | { job: Job }>) => {
    if ("init" in ev.data) {
      init = ev.data.init;
      if (init.boost) process.env.MJ_BOOST = init.boost;
      const spec = await loadSpec(init.specFile, init.actions);
      const setup = splitSteps(spec.setup ?? "wait 500ms");
      const screenUnseen = ![...setup, ...(spec.actions ?? [])].some((step) => LOOKS_AT_THE_SCREEN.test(step));
      target = { prg: init.prg, opts: { ...init.opts, screenUnseen }, spec, setup, saves: init.saves };
      covered = new Uint8Array(init.codeSize);
      states = new States(target, covered);
      self.postMessage("ready");
      return;
    }
    self.postMessage(perform(ev.data.job));
  };
}
