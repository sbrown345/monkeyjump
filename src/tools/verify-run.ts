import type { InputDevice } from "./verify-inputs.ts";
import { Session } from "../session.ts";
import { resolvePath } from "../sim/debug.ts";
import { readable } from "../sim/processes.ts";
import { nanPath } from "./verify-state.ts";
import { isHoldWarning } from "../sim/hold-shortcuts.ts";
import { FullPool } from "../sim/pool.ts";
import { valueToJson, type CrashInfo, type SimOptions, type Simulator } from "../sim/sim.ts";
import { MObj } from "../vm/values.ts";

export type Read = (path: string) => unknown;

export interface VerifySpec {
  setup?: string;
  actions?: string[];
  peers?: number;
  invariants?: Record<string, (read: Read) => boolean>;
}

export interface Target {
  prg: string;
  opts: SimOptions;
  spec: VerifySpec;
  setup: string[];
  saves: Save[];
}

export interface Save {
  file: string;
  storage: Record<string, unknown>;
}

export interface Path {
  save: number;
  steps: string[];
}

export type FailureKind = "crash" | "invariant" | "leak" | "frozen" | "trapped" | "simulator" | "warning";

export interface Failure {
  kind: FailureKind;
  title: string;
  where: string;
  stack?: string[];
  fullPoolAt?: number;
}

export const signature = (f: Failure) => `${f.kind}|${f.title.replace(/\d+(\.\d+)?/g, "N")}|${f.where}`;

const MJ_GAPS = new Set(["Simulator Error", "Not Implemented in mj"]);
const REPORTED_WARNINGS = new Set(["audio", "background", "data", "hazard", "input", "memory", "resource", "screen", "sensor", "timer", "touch"]);
const BACKS_TO_LEAVE = 12;

export interface Peak {
  ops: number;
  callback: string;
  watchdog: number;
  bytes: number;
  memory: number;
  pool: number;
  poolLimit: number;
}

export class Run {
  readonly session: Session;
  readonly steps: string[] = [];
  failure: Failure | undefined;
  readonly warnings = new Map<string, { failure: Failure; steps: string[] }>();

  readonly peak: Peak;
  readonly pool: FullPool;
  private readonly probed: string[] = [];
  private readonly appHoldsButtons: boolean;

  constructor(private readonly target: Target, readonly save: number, private readonly covered?: Uint8Array, fullAt?: string) {
    this.pool = new FullPool(fullAt);
    this.appHoldsButtons = [...target.setup, ...(target.spec.actions ?? [])].some((step) => /^(\d+:\s*)?hold\b/.test(step));
    this.session = new Session(target.prg, { ...target.opts, storage: target.saves[save]?.storage, fullPool: this.pool, logFile: false, profileCode: covered !== undefined });
    for (let i = 0; i < (target.spec.peers ?? 0); i++) this.session.addPeer(target.prg);
    this.session.start();
    const { vm, profile } = this.session.sim;
    this.peak = { ops: 0, callback: "", watchdog: vm.watchdogOpsPerCallback, bytes: 0, memory: this.session.sim.memoryLimit(), pool: 0, poolLimit: profile.graphicsPool ?? 0 };
    for (const step of target.setup) this.apply(step);
    this.check();
    this.cover();
  }

  get over(): boolean {
    return this.failure !== undefined;
  }

  get exited(): boolean {
    return this.session.sim.exited;
  }
  step(step: string): boolean {
    this.steps.push(step);
    this.apply(step);
    this.check();
    return this.cover();
  }

  replay(steps: readonly string[]): this {
    for (const s of steps) {
      if (this.over) break;
      this.step(s);
    }
    return this;
  }
  finish(device: InputDevice) {
    if (this.over || this.exited || this.session.peers.length) return;
    const nan = nanPath(this.session.sim);
    if (nan) this.warn(`[nan] ${nan.replace(/\[\d+\]/g, "[N]")}`);
    const top = this.session.sim.views.at(-1)?.view;
    if (top && this.session.sim.isWatchFace(top)) return;
    const frames = this.session.sim.frameCount;
    const wakes = ["wait 1s", ...device.keys.filter((k) => k !== "back").map((k) => `press ${k}`), ...(device.touch ? [`tap ${device.width >> 1} ${device.height >> 1}`] : [])];
    const drew = wakes.some((step) => {
      this.probe(step);
      return this.over || this.exited || this.session.sim.frameCount > frames;
    });
    if (!drew) {
      this.failure = { kind: "frozen", title: "no button or tap draws a new frame", where: this.topView() };
      return;
    }
    const ways = [...Array(BACKS_TO_LEAVE).fill("press back"), "hold up 1s", "press back", "press back"];
    for (const step of ways) {
      if (this.over || this.exited) return;
      this.probe(step);
    }
    if (!this.over && !this.exited) this.failure = { kind: "trapped", title: "neither BACK nor MENU then BACK leaves the app", where: this.topView() };
  }

  private probe(step: string) {
    this.probed.push(step, "wait 400ms");
    this.apply(step);
    this.apply("wait 400ms");
    this.check();
    if (this.over) this.steps.push(...this.probed);
  }

  private warn(title: string, kind: FailureKind = "warning") {
    const failure: Failure = { kind, title, where: "" };
    const key = signature(failure);
    if (!this.warnings.has(key)) this.warnings.set(key, { failure, steps: [...this.steps, ...this.probed] });
  }

  private topView(): string {
    return this.session.sim.views.at(-1)?.view.cls.name ?? "no view";
  }

  private apply(step: string) {
    if (this.over) return;
    try {
      this.session.step(step);
    } catch (e) {
      this.failure = { kind: "simulator", title: (e as Error).message, where: step.split(/\s/)[0]! };
    }
  }

  private check() {
    if (this.over) return;
    for (const [i, s] of [this.session, ...this.session.peers].entries()) {
      const { maxCb } = s.sim;
      if (maxCb.ops > this.peak.ops) Object.assign(this.peak, { ops: maxCb.ops, callback: maxCb.label });
      this.peak.bytes = Math.max(this.peak.bytes, s.sim.memoryUsed(), s.sim.peakHeap);
      this.peak.pool = Math.max(this.peak.pool, s.sim.graphicsPoolPeak);
      const crash = s.sim.crash ?? s.sim.sys.crashes[0]?.crash;
      if (crash) {
        this.failure = this.pool.refused ? fullPoolFailure(crash, this.pool.refused.n) : crashFailure(crash, i);
        return;
      }
      for (const w of s.sim.reportedWarnings) {
        if (!this.appHoldsButtons && isHoldWarning(w.text)) continue;
        if (w.kind === "leak") this.warn(w.text, "leak");
        else if (REPORTED_WARNINGS.has(w.kind)) this.warn(`[${w.kind}] ${w.text}`);
      }
    }
    if (this.exited) return;
    for (const [name, holds] of Object.entries(this.target.spec.invariants ?? {})) {
      try {
        if (!holds((path) => this.read(path))) this.failure = { kind: "invariant", title: name, where: this.topView() };
      } catch (e) {
        this.failure = { kind: "invariant", title: `${name}: ${(e as Error).message}`, where: this.topView() };
      }
      if (this.over) return;
    }
  }

  private read(path: string): unknown {
    const to = /^(\d+):\s*(.*)$/.exec(path);
    const session = to ? [this.session, ...this.session.peers][Number(to[1]) - 1] : this.session;
    if (!session) throw new Error(`no watch ${to![1]} in this run`);
    const value = resolvePath(session.sim, to ? to[2]! : path);
    return value instanceof MObj ? { $class: value.cls.name } : readable(valueToJson(value));
  }

  forgetCodeRanInOtherStates() {
    for (const s of [this.session, ...this.session.peers]) s.sim.vm.codeProfile?.bytecodeUs.fill(0);
  }

  private cover(): boolean {
    if (!this.covered) return false;
    let reachedNew = false;
    for (const s of [this.session, ...this.session.peers]) reachedNew = markCovered(s.sim, this.covered) || reachedNew;
    return reachedNew;
  }
}

function markCovered(sim: Simulator, covered: Uint8Array): boolean {
  const us = sim.vm.codeProfile?.bytecodeUs;
  if (!us) return false;
  let reachedNew = false;
  for (let pc = 0; pc < covered.length; pc++) {
    if (us[pc]! > 0 && covered[pc] === 0) {
      covered[pc] = 1;
      reachedNew = true;
    }
  }
  return reachedNew;
}

// Every place that makes a buffer in one callback needs the same catch, so they count as one finding.
function fullPoolFailure(c: CrashInfo, n: number): Failure {
  const { kind, title, stack } = crashFailure(c, 0);
  return { kind, title: `with graphics memory full: ${title}`, where: c.stack.at(-1) ?? c.during, stack, fullPoolAt: n };
}

function crashFailure(c: CrashInfo, watch: number): Failure {
  return {
    kind: MJ_GAPS.has(c.kind) ? "simulator" : "crash",
    title: `${c.kind}: ${c.detail}${watch ? ` (watch ${watch + 1})` : ""}`,
    where: c.stack[0] ?? c.during,
    stack: c.stack,
  };
}
