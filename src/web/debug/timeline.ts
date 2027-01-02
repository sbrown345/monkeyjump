import type { Debugger } from "../../sim/debug.ts";
import type { FrameRec, Simulator } from "../../sim/sim.ts";

export interface Run { label: string; startUs: number; us: number }
export interface Past { frames: FrameRec[]; runs: Run[] }

// One stretch of work with no rest in it. It ends when a frame reaches the screen, or when the watch goes idle.
export interface Turn { fromUs: number; toUs: number; runsUs: number; us: number; runs: Run[]; frame: FrameRec | null }

export interface Usual { us: number; costs: Map<string, number> }
export interface Cost { what: string; us: number; usualUs: number }

const MOST_RUNS = 20_000;
const REST_US = 1000;
const WAITS: Record<string, string> = { "Gpu.afterUpdate": "waiting for the GPU", "Gpu.wait": "stopped for the GPU mid-draw", framePresent: "showing the frame" };
const IDLE = "idle, at the watch's fastest";
export const CODE = "onUpdate's own code";

export class Track {
  private runs = new WeakMap<Simulator, Run[]>();
  private later: Past | null = null;

  hear(sim: Simulator, ended: (label: string) => void) {
    const runs: Run[] = [], nothing = () => {};
    this.runs.set(sim, runs);
    sim.debug = {
      callback: (label: string, startUs: number, us: number) => {
        if (label !== "onUpdate") runs.push(Object.freeze({ label, startUs, us }));
        if (runs.length > MOST_RUNS) runs.splice(0, MOST_RUNS / 4);
        ended(label);
      },
      frame: nothing, view: nothing, web: nothing, log: nothing, crash: nothing, runs,
    } as unknown as Debugger;
  }

  // After going back, what came later stays in view until the app plays on from there.
  of(sim: Simulator, withLater: boolean): Past {
    const { frames } = sim, runs = this.runs.get(sim) ?? [], later = withLater ? this.later : null;
    if (!later) return { frames, runs };
    return { frames: frames.concat(later.frames.filter((f) => f.n > sim.frameCount)), runs: runs.concat(later.runs.filter((r) => r.startUs >= sim.clock)) };
  }

  keep(sim: Simulator) { const { frames, runs } = this.of(sim, true); this.later = { frames: frames.slice(), runs: runs.slice() }; }
  forget() { this.later = null; }
}

export function turns({ frames, runs }: Past): Turn[] {
  const out: Turn[] = [];
  let open: Turn | null = null;
  const work = (startUs: number, endUs: number): Turn => {
    if (open && startUs - open.toUs <= REST_US) open.toUs = endUs;
    else out.push(open = { fromUs: startUs, toUs: endUs, runsUs: 0, us: 0, runs: [], frame: null });
    return open;
  };
  let r = 0;
  const run = (before: number) => {
    for (; r < runs.length && runs[r]!.startUs < before; r++) {
      const now = runs[r]!, turn = work(now.startUs, now.startUs + now.us);
      turn.runs.push(now);
      turn.runsUs += now.us;
      turn.us += now.us;
    }
  };
  for (const frame of frames) {
    run(frame.startUs);
    const turn = work(frame.startUs, frame.end);
    turn.frame = frame;
    turn.us += frame.us;
    open = null;
  }
  run(Infinity);
  return out;
}

export function costsOf({ runs, frame }: Turn): Map<string, number> {
  const out = new Map<string, number>(), add = (what: string, us: number) => out.set(what, (out.get(what) ?? 0) + us);
  for (const { label, us } of runs) add(label === "timer" ? "timer callback" : label, us);
  if (frame) add(CODE, frame.bytecodeUs);
  for (const [name, us] of Object.entries(frame?.nativeUs ?? {})) add(WAITS[name] ?? name, name === "framePresent" ? us - frame!.floorWaitUs : us);
  if (frame?.floorWaitUs) add(IDLE, frame.floorWaitUs);
  return out;
}

const middle = (sorted: number[]) => sorted[sorted.length >> 1] ?? 0;

export function usual(all: Turn[]): Usual {
  const drawn = all.filter((t) => t.frame), byWhat = new Map<string, number[]>();
  for (const turn of drawn) for (const [what, us] of costsOf(turn)) {
    const seen = byWhat.get(what);
    if (seen) seen.push(us);
    else byWhat.set(what, [us]);
  }
  const costs = new Map([...byWhat].map(([what, seen]) => {
    const zeros = drawn.length - seen.length, at = (drawn.length >> 1) - zeros;
    return [what, at < 0 ? 0 : seen.sort((a, b) => a - b)[at]!] as const;
  }));
  return { us: middle(drawn.map((t) => t.us).sort((a, b) => a - b)), costs };
}

// The frames each side of one, as a menu or another level says little about whether it was slow for where it was.
export function around(all: Turn[], turn: Turn, each = 30): Usual {
  const drawn = all.filter((t) => t.frame), at = drawn.findIndex((t) => t.toUs >= turn.toUs);
  return usual(drawn.slice(Math.max(0, (at < 0 ? drawn.length : at) - each), (at < 0 ? drawn.length : at) + each + 1));
}

// What frames took in each one's own stretch of the run.
export function levels(all: Turn[], stretch = 60): Map<Turn, number> {
  const drawn = all.filter((t) => t.frame), out = new Map<Turn, number>();
  for (let i = 0; i < drawn.length; i += stretch) {
    const some = drawn.slice(i, i + stretch), us = middle(some.map((t) => t.us).sort((a, b) => a - b));
    for (const turn of some) out.set(turn, us);
  }
  return out;
}

export function costsAgainst(turn: Turn, { costs }: Usual): Cost[] {
  return [...costsOf(turn)].map(([what, us]) => ({ what, us, usualUs: costs.get(what) ?? 0 })).sort((a, b) => b.us - b.usualUs - (a.us - a.usualUs));
}

export const slowest = (all: Turn[], count: number): Turn[] => [...all].sort((a, b) => b.us - a.us).slice(0, count);
