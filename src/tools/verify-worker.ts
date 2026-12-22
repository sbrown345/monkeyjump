import { pathToFileURL } from "node:url";
import { splitSteps } from "../session.ts";
import { mulberry32, randomStep, type InputDevice } from "./verify-inputs.ts";
import { Run, signature, type Failure, type Peak, type Target, type VerifySpec } from "./verify-run.ts";
import { stateKey } from "./verify-state.ts";
import type { SimOptions } from "../sim/sim.ts";

export interface WorkerInit {
  prg: string;
  opts: SimOptions;
  specFile?: string;
  actions?: string[];
  inputs: InputDevice;
  codeSize: number;
  boost: string | undefined;
}

export type Job =
  | { kind: "path"; steps: string[] }
  | { kind: "walk"; seed: number; length: number }
  | { kind: "shrink"; steps: string[]; signature: string; deadlineMs: number }
  | { kind: "coverage" };

export interface Found {
  failure: Failure;
  steps: string[];
}

export type JobResult =
  | { kind: "path"; key: string; exited: boolean; found: Found[] }
  | { kind: "walk"; steps: number; found: Found[] }
  | { kind: "shrink"; steps: string[]; reproduced: boolean; failure?: Failure }
  | { kind: "coverage"; covered: Uint8Array; peak: Peak | undefined };

declare const self: Worker;

const CORPUS_SHARE = 0.6;
const FOUND_AT_THE_END = /^(trapped|frozen|warning\|\[nan\])/;

let init: WorkerInit;
let target: Target;
let covered: Uint8Array;
let peak: Peak | undefined;
const corpus: string[][] = [];

export async function loadSpec(file: string | undefined, actions: string[] | undefined): Promise<VerifySpec> {
  const spec: VerifySpec = file ? ((await import(pathToFileURL(file).href)) as { default: VerifySpec }).default : {};
  return { ...spec, ...(actions && { actions }) };
}

export function higher(a: Peak | undefined, b: Peak | undefined): Peak | undefined {
  if (!a || !b) return a ?? b;
  return { ...(a.ops >= b.ops ? a : b), bytes: Math.max(a.bytes, b.bytes), pool: Math.max(a.pool, b.pool) };
}

function found(run: Run): Found[] {
  peak = higher(peak, run.peak);
  const out: Found[] = [...run.warnings.values()];
  if (run.failure) out.push({ failure: run.failure, steps: run.steps.slice() });
  return out;
}

function walk(seed: number, length: number): JobResult {
  const random = mulberry32(seed);
  const run = new Run(target, covered);
  const from = corpus.length && random() < CORPUS_SHARE ? corpus[Math.floor(random() * corpus.length)]! : [];
  run.replay(from);
  while (!run.over && run.steps.length < from.length + length) {
    const actions = target.spec.actions;
    const step = run.exited ? "relaunch 500ms" : actions ? actions[Math.floor(random() * actions.length)]! : randomStep(random, init.inputs);
    if (run.exited && run.session.peers.length) break;
    if (run.step(step)) corpus.push(run.steps.slice());
  }
  run.finish(init.inputs);
  return { kind: "walk", steps: run.steps.length, found: found(run) };
}

function fails(steps: string[], want: string): Failure | undefined {
  const run = new Run(target).replay(steps);
  if (FOUND_AT_THE_END.test(want)) run.finish(init.inputs);
  return found(run).find((f) => signature(f.failure) === want)?.failure;
}

function shrink(steps: string[], want: string, deadlineMs: number): JobResult {
  const deadline = performance.now() + deadlineMs;
  let failure = fails(steps, want);
  if (!failure) return { kind: "shrink", steps, reproduced: false };
  for (let size = Math.ceil(steps.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2)) {
    for (let at = 0; at < steps.length && performance.now() < deadline; ) {
      const shorter = [...steps.slice(0, at), ...steps.slice(at + size)];
      const still = fails(shorter, want);
      if (still) [steps, failure] = [shorter, still];
      else at += size;
    }
  }
  return { kind: "shrink", steps, reproduced: true, failure };
}

function perform(job: Job): JobResult {
  switch (job.kind) {
    case "path": {
      const run = new Run(target, covered).replay(job.steps);
      return { kind: "path", key: run.over ? "" : stateKey(run.session), exited: run.exited, found: found(run) };
    }
    case "walk": return walk(job.seed, job.length);
    case "shrink": return shrink(job.steps, job.signature, job.deadlineMs);
    case "coverage": return { kind: "coverage", covered, peak };
  }
}

if (!Bun.isMainThread) {
  self.onmessage = async (ev: MessageEvent<{ init: WorkerInit } | { job: Job }>) => {
    if ("init" in ev.data) {
      init = ev.data.init;
      if (init.boost) process.env.MJ_BOOST = init.boost;
      const spec = await loadSpec(init.specFile, init.actions);
      target = { prg: init.prg, opts: init.opts, spec, setup: splitSteps(spec.setup ?? "wait 500ms") };
      covered = new Uint8Array(init.codeSize);
      self.postMessage("ready");
      return;
    }
    self.postMessage(perform(ev.data.job));
  };
}
