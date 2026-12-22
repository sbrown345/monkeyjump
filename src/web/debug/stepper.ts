import type { Debugger } from "../../sim/debug.ts";
import type { Simulator } from "../../sim/sim.ts";
import type { Fn, Value } from "../../vm/values.ts";

export interface Step {
  pc: number;
  fn: Fn;
  stack: { pc: number; fn: Fn }[];
  locals: Value[];
  drawn: number;
}

const MOST_STEPS = 60_000;

// The page can't stop the app halfway through a callback, so this records every line the callback runs and
// walks through the recording. That's also why it can go backwards.
export class Stepper {
  readonly breakpoints = new Set<string>();
  steps: Step[] = [];
  at = 0;
  label = "";
  paused = false;
  private recording: Step[] = [];
  private hitAt = -1;
  private wantFrame = false;
  private starts = new Map<number, string>();
  private sim: Simulator | null = null;

  constructor(private drawnSoFar: () => number, private onPause: () => void) {}

  attach(sim: Simulator) {
    this.sim = sim;
    this.starts.clear();
    let last = "";
    for (const { pc, file, line } of sim.prg.lines) {
      const place = `${file}:${line}`;
      if (place !== last) this.starts.set(pc, place);
      last = place;
    }
    const nothing = () => {};
    sim.debug = { callback: (label: string) => this.ended(label), frame: nothing, view: nothing, web: nothing, log: nothing, crash: nothing } as unknown as Debugger;
    this.arm();
  }

  detach() {
    if (!this.sim) return;
    this.sim.vm.breaks = null;
    this.sim.debug = null;
    this.sim = null;
    this.resume();
  }

  get armed() { return this.wantFrame || this.breakpoints.size > 0; }

  private arm() {
    if (this.sim) this.sim.vm.breaks = this.armed ? { pcs: new Set(this.starts.keys()), hit: (pc) => this.hit(pc) } : null;
  }

  toggle(file: string, line: number) {
    const lines = [...new Set(this.starts.values())].filter((p) => p.startsWith(`${file}:`)).map((p) => Number(p.slice(file.length + 1)));
    const near = lines.filter((l) => l >= line).sort((a, b) => a - b)[0];
    if (near === undefined) return;
    const place = `${file}:${near}`;
    if (!this.breakpoints.delete(place)) this.breakpoints.add(place);
    this.arm();
  }

  pauseInNextFrame() {
    this.wantFrame = true;
    this.arm();
  }

  private hit(pc: number) {
    const { frames } = this.sim!.vm, top = frames.at(-1)!;
    if (this.recording.length >= MOST_STEPS && this.hitAt < 0) this.recording = [];
    if (this.recording.length < MOST_STEPS) this.recording.push({ pc, fn: top.fn, stack: frames.map((f) => ({ pc: f.pc, fn: f.fn })), locals: top.locals.slice(), drawn: this.drawnSoFar() });
    if (this.hitAt < 0 && this.breakpoints.has(this.starts.get(pc)!)) this.hitAt = this.recording.length - 1;
  }

  private ended(label: string) {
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
  toBreakpoint() { return this.seek(this.at, 1, (s) => this.breakpoints.has(this.place(s))); }

  // The variables of one open call. A caller's are as they were when it reached the line it's on.
  scope(depth: number): Map<string, Value> {
    const out = new Map<string, Value>();
    let i = this.at;
    while (i > 0 && this.steps[i]!.stack.length !== depth + 1) i--;
    const step = this.steps[i], here = this.step?.stack[depth];
    if (!step || step.fn !== here?.fn) return out;
    const names = new Map(this.sim!.prg.locals.filter((l) => l.start <= step.pc && step.pc <= l.end).map((l) => [l.slot, l.name]));
    step.locals.forEach((v, slot) => { const name = slot === 0 ? "self" : names.get(slot); if (name) out.set(name, v ?? null); });
    return out;
  }
}
