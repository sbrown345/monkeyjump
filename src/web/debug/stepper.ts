import type { Simulator } from "../../sim/sim.ts";
import type { Fn, Value } from "../../vm/values.ts";
import { isTrue, reading, type Reading, type Scope } from "./values.ts";

export interface Breakpoint {
  when: string;
  holds: Reading | null;
  reached: number;
  wrong: string;
}

export interface Pin {
  source: string;
  read: Reading;
}

export type Pinned = { value: Value } | { wrong: string };

export interface Step {
  pc: number;
  fn: Fn;
  stack: { pc: number; fn: Fn }[];
  locals: Value[];
  drawn: number;
  pinned: Map<Pin, Pinned>;
  stops: Breakpoint | null;
}

const MOST_STEPS = 60_000;
const NO_PINS = new Map<Pin, Pinned>();

export const pinOf = (source: string): Pin => ({ source, read: reading(source) });

export function readPin(sim: Simulator, { read }: Pin, scope: Scope): Pinned {
  try {
    return { value: read(sim, scope) };
  } catch (e) {
    return { wrong: e instanceof Error ? e.message : String(e) };
  }
}

// The page can't stop the app halfway through a callback, so this records every line the callback runs and
// walks through the recording. That's also why it can go backwards.
export class Stepper {
  readonly breakpoints = new Map<string, Breakpoint>();
  pins: Pin[] = [];
  steps: Step[] = [];
  at = 0;
  label = "";
  paused = false;
  private recording: Step[] = [];
  private hitAt = -1;
  private wantFrame = false;
  private starts = new Map<number, string>();
  private named = new Map<number, [slot: number, name: string][]>();
  private sim: Simulator | null = null;

  constructor(private drawnSoFar: () => number, private onPause: () => void) {}

  attach(sim: Simulator) {
    this.sim = sim;
    this.starts.clear();
    this.named.clear();
    let last = "";
    for (const { pc, file, line } of sim.prg.lines) {
      const place = `${file}:${line}`;
      if (place !== last) this.starts.set(pc, place);
      last = place;
    }
    this.arm();
  }

  detach() {
    if (!this.sim) return;
    this.sim.vm.breaks = null;
    this.sim = null;
    this.resume();
  }

  get armed() { return this.wantFrame || this.breakpoints.size > 0; }

  private arm() {
    if (this.sim) this.sim.vm.breaks = this.armed ? { pcs: new Set(this.starts.keys()), hit: (pc) => this.hit(pc) } : null;
  }

  firstCodeAt(file: string, line: number): string | undefined {
    const lines = [...new Set(this.starts.values())].filter((p) => p.startsWith(`${file}:`)).map((p) => Number(p.slice(file.length + 1)));
    const near = lines.filter((l) => l >= line).sort((a, b) => a - b)[0];
    return near === undefined ? undefined : `${file}:${near}`;
  }

  stopAt(place: string, when = "") {
    this.breakpoints.set(place, { when, holds: when ? reading(when) : null, reached: 0, wrong: "" });
    this.arm();
  }

  remove(place: string) {
    this.breakpoints.delete(place);
    this.arm();
  }

  pauseInNextFrame() {
    this.wantFrame = true;
    this.arm();
  }

  private hit(pc: number) {
    const sim = this.sim!, { frames } = sim.vm, top = frames.at(-1)!, locals = top.locals.slice();
    if (this.recording.length >= MOST_STEPS && this.hitAt < 0) this.recording = [];
    const breakpoint = this.breakpoints.get(this.starts.get(pc)!), scope = breakpoint?.holds || this.pins.length ? this.scopeOf(pc, locals) : new Map<string, Value>();
    const stops = breakpoint && this.stopsHere(breakpoint, scope) ? breakpoint : null;
    if (this.recording.length < MOST_STEPS) this.recording.push({ pc, fn: top.fn, stack: frames.map((f) => ({ pc: f.pc, fn: f.fn })), locals, drawn: this.drawnSoFar(), pinned: this.readPins(scope), stops });
    if (this.hitAt < 0 && stops) this.hitAt = this.recording.length - 1;
  }

  private readPins(scope: Scope): Map<Pin, Pinned> {
    return this.pins.length ? new Map(this.pins.map((pin) => [pin, readPin(this.sim!, pin, scope)])) : NO_PINS;
  }

  private stopsHere(breakpoint: Breakpoint, scope: Scope): boolean {
    breakpoint.reached++;
    if (!breakpoint.holds) return true;
    const found = readPin(this.sim!, { source: breakpoint.when, read: breakpoint.holds }, scope);
    breakpoint.wrong = "wrong" in found ? found.wrong : "";
    return "value" in found && isTrue(found.value);
  }

  ended(sim: Simulator, label: string) {
    if (sim !== this.sim) return;
    const steps = this.recording, at = this.hitAt >= 0 ? this.hitAt : this.wantFrame && label === "onUpdate" && steps.length ? 0 : -1;
    this.recording = [];
    this.hitAt = -1;
    if (at < 0 || this.paused) return;
    this.wantFrame = false;
    this.arm();
    Object.assign(this, { steps, at, label, paused: true });
    this.onPause();
  }

  resume() {
    this.paused = false;
    this.steps = [];
    this.at = 0;
  }

  get step(): Step | undefined { return this.steps[this.at]; }
  place(step: Step): string { return this.starts.get(step.pc) ?? ""; }

  private seek(from: number, by: 1 | -1, ok: (s: Step) => boolean): boolean {
    for (let i = from + by; i >= 0 && i < this.steps.length; i += by) if (ok(this.steps[i]!)) { this.at = i; return true; }
    return false;
  }

  over() { const d = this.step!.stack.length; return this.seek(this.at, 1, (s) => s.stack.length <= d); }
  into() { return this.seek(this.at, 1, () => true); }
  out() { const d = this.step!.stack.length; return this.seek(this.at, 1, (s) => s.stack.length < d); }
  back() { const d = this.step!.stack.length; return this.seek(this.at, -1, (s) => s.stack.length <= d); }
  // A condition was read as the line ran, so one that was typed since then has no answer for these steps.
  toBreakpoint() {
    return this.seek(this.at, 1, (s) => {
      const here = this.breakpoints.get(this.place(s));
      return !!here && (!here.holds || s.stops === here);
    });
  }

  // The variables of one open call. A caller's are as they were when it reached the line it's on.
  scope(depth: number): Scope {
    let i = this.at;
    while (i > 0 && this.steps[i]!.stack.length !== depth + 1) i--;
    const step = this.steps[i], here = this.step?.stack[depth];
    if (!step || step.fn !== here?.fn) return new Map();
    return this.scopeOf(step.pc, step.locals);
  }

  private scopeOf(pc: number, locals: Value[]): Scope {
    let named = this.named.get(pc);
    if (!named) this.named.set(pc, named = this.sim!.prg.locals.filter((l) => l.start <= pc && pc <= l.end).map((l) => [l.slot, l.name]));
    const names = new Map(named), out: Scope = new Map();
    locals.forEach((v, slot) => { const name = slot === 0 ? "self" : names.get(slot); if (name) out.set(name, v ?? null); });
    return out;
  }
}
