import type { Canvas } from "../gfx/canvas.ts";
import type { GpuStall } from "./gpu.ts";
import type { FrameRec } from "./sim.ts";

export type FrameBound = "floor" | "work";

export type UpdateCause =
  | { by: "requestUpdate"; where: string }
  | { by: "view shown" }
  | { by: "menu" }
  | { by: "minute tick" }
  | { by: "second tick" }
  | { by: "sleep" }
  | { by: "wake" }
  | { by: "datafield tick" }
  | { by: "timer" }
  | { by: "animate" };

export interface FrameSplit {
  workUs: number;
  presentUs: number;
  gpuUs: number;
  floorWaitUs: number;
}

export interface FrameStat extends FrameSplit {
  run: number;
  n: number;
  startUs: number;
  bound: FrameBound;
  hash: number;
  changed: boolean;
  cause: UpdateCause | null;
  merged: number;
}

export interface CallbackStat {
  run: number;
  label: string;
  startUs: number;
  durUs: number;
  ops: number;
}

export interface UpdateRequest {
  run: number;
  atUs: number;
  cause: UpdateCause;
  merged: number;
  frame: number | null;
}

export interface InputMark {
  run: number;
  label: string;
  pressedUs: number;
  deliveredUs: number;
}

export interface DroppedTicks {
  run: number;
  atUs: number;
  timer: string;
  missed: number;
}

export interface BufferRedraw {
  run: number;
  frame: number;
  atUs: number;
  buffer: string;
  us: number;
  same: boolean;
  where: string;
}

export interface TextDraw {
  run: number;
  frame: number;
  atUs: number;
  key: string;
  text: string;
  us: number;
  blitUs: number;
  where: string;
}

// What one line drew on the screen in one frame. The savings are the most each change could take off.
export interface ScreenDraws {
  run: number;
  frame: number;
  atUs: number;
  call: string;
  where: string;
  gpuUs: number;
  smoothed: { count: number; savedUs: number };
  uncopied: { count: number; savedUs: number };
  offScreen: { count: number; savedUs: number };
}

export interface ScreenDraw {
  call: string;
  gpuUs: number;
  smoothedUs: number;
  uncopiedUs: number;
  offScreenUs: number;
}

export interface Stall {
  run: number;
  frame: number;
  atUs: number;
  us: number;
  why: GpuStall;
  where: string;
}

export interface TraceView {
  frames: FrameStat[];
  callbacks: CallbackStat[];
  updates: UpdateRequest[];
  inputs: InputMark[];
  drops: DroppedTicks[];
  buffers: BufferRedraw[];
  texts: TextDraw[];
  draws: ScreenDraws[];
  stalls: Stall[];
}

export interface TraceWindow {
  run?: number;
  fromRun?: number;
  fromUs?: number;
}

type InFrame<T> = Omit<T, "run" | "frame" | "atUs">;

// A web page has no Bun.
export function hashPixels(px: Uint32Array): number {
  if (typeof Bun !== "undefined") return Number(Bun.hash.wyhash(px) >> 11n);
  let hash = 0x811c9dc5;
  for (let i = 0; i < px.length; i++) hash = Math.imul(hash ^ px[i]!, 0x01000193);
  return hash >>> 0;
}

export function causeText(c: UpdateCause | null): string {
  if (!c) return "unknown";
  return c.by === "requestUpdate" ? `requestUpdate at ${c.where}` : c.by;
}

export class PerfTrace implements TraceView {
  run = 0;
  readonly frames: FrameStat[] = [];
  readonly callbacks: CallbackStat[] = [];
  readonly updates: UpdateRequest[] = [];
  readonly inputs: InputMark[] = [];
  readonly drops: DroppedTicks[] = [];
  readonly buffers: BufferRedraw[] = [];
  readonly texts: TextDraw[] = [];
  readonly draws: ScreenDraws[] = [];
  readonly stalls: Stall[] = [];
  private pending: UpdateRequest | null = null;
  private drawn = new Map<Canvas, { us: number; where: string; drew: boolean }>();
  private bufferState = new WeakMap<Canvas, { label: string; hash: number | null }>();
  private bufferCount = 0;
  private frameTexts: InFrame<TextDraw>[] = [];
  private frameDraws = new Map<string, InFrame<ScreenDraws>>();
  private frameStalls: InFrame<Stall>[] = [];

  private lastDraw: { line: InFrame<ScreenDraws>; offScreen: boolean } | null = null;

  constructor(private framesKept = Infinity) {}

  // An app whose timers run without drawing ends no frames, and those are what forget() counts.
  private keep<T>(all: T[], one: T) {
    if (all.push(one) >= this.framesKept * 20) all.splice(0, all.length >> 1);
  }

  launch(): number {
    this.pending = null;
    this.drawn.clear();
    this.frameTexts = [];
    this.frameDraws.clear();
    this.frameStalls = [];
    return ++this.run;
  }

  callback(run: number, label: string, startUs: number, durUs: number, ops: number) {
    this.keep(this.callbacks, { run, label, startUs, durUs, ops });
  }

  request(run: number, atUs: number, cause: UpdateCause, alreadyPending: boolean) {
    if (alreadyPending) {
      if (this.pending) this.pending.merged++;
      return;
    }
    this.pending = { run, atUs, cause, merged: 0, frame: null };
    this.updates.push(this.pending);
  }

  takeRequest(): UpdateRequest | null {
    const r = this.pending;
    this.pending = null;
    return r;
  }

  input(run: number, label: string, pressedUs: number, deliveredUs: number) {
    this.keep(this.inputs, { run, label, pressedUs, deliveredUs });
  }

  dropped(run: number, atUs: number, timer: string, missed: number) {
    this.keep(this.drops, { run, atUs, timer, missed });
  }

  bufferDraw(cv: Canvas, us: number, drew: boolean, where: () => string) {
    let w = this.drawn.get(cv);
    if (!w) {
      if (!this.bufferState.has(cv)) this.bufferState.set(cv, { label: `${cv.w}x${cv.h} buffer #${++this.bufferCount}`, hash: null });
      this.drawn.set(cv, (w = { us: 0, where: where(), drew: false }));
    }
    w.us += us;
    w.drew ||= drew;
  }

  text(t: InFrame<TextDraw>) {
    this.frameTexts.push(t);
  }

  screenDraw(pc: number, where: () => string, d: ScreenDraw) {
    const key = `${pc} ${d.call}`;
    let line = this.frameDraws.get(key);
    if (!line) this.frameDraws.set(key, (line = { call: d.call, where: where(), gpuUs: 0, smoothed: { count: 0, savedUs: 0 }, uncopied: { count: 0, savedUs: 0 }, offScreen: { count: 0, savedUs: 0 } }));
    line.gpuUs += d.gpuUs;
    for (const [saving, us] of [[line.smoothed, d.smoothedUs], [line.uncopied, d.uncopiedUs], [line.offScreen, d.offScreenUs]] as const) {
      if (us <= 0) continue;
      saving.count++;
      saving.savedUs += us;
    }
    this.lastDraw = { line, offScreen: d.offScreenUs > 0 };
  }

  screenDrawAlsoCost(us: number) {
    if (this.lastDraw?.offScreen) this.lastDraw.line.offScreen.savedUs += us;
  }

  stall(us: number, why: GpuStall, where: () => string) {
    this.frameStalls.push({ us, why, where: where() });
  }

  frame(run: number, rec: FrameRec, split: FrameSplit, screen: Uint32Array, request: UpdateRequest | null) {
    const hash = hashPixels(screen);
    const prev = this.frames[this.frames.length - 1];
    if (request) request.frame = rec.n;
    this.frames.push({
      run, n: rec.n, startUs: rec.startUs, ...split,
      bound: split.floorWaitUs > 0 ? "floor" : "work",
      hash, changed: !prev || prev.run !== run || prev.hash !== hash,
      cause: request?.cause ?? null, merged: request?.merged ?? 0,
    });
    for (const [cv, w] of this.drawn) {
      if (!w.drew) continue;
      const state = this.bufferState.get(cv)!;
      const after = hashPixels(cv.px);
      this.buffers.push({ run, frame: rec.n, atUs: rec.startUs, buffer: state.label, us: w.us, same: state.hash === after, where: w.where });
      state.hash = after;
    }
    this.drawn.clear();
    for (const t of this.frameTexts) this.texts.push({ ...t, run, frame: rec.n, atUs: rec.startUs });
    this.frameTexts = [];
    for (const d of this.frameDraws.values()) this.draws.push({ ...d, run, frame: rec.n, atUs: rec.startUs });
    this.frameDraws.clear();
    for (const s of this.frameStalls) this.stalls.push({ ...s, run, frame: rec.n, atUs: rec.startUs });
    this.frameStalls = [];
    if (this.frames.length >= this.framesKept * 2) this.forget();
  }

  private forget() {
    const { startUs } = this.frames.at(-this.framesKept)!, kept = this.view({ run: this.run, fromUs: startUs });
    for (const key of Object.keys(kept) as (keyof TraceView)[]) {
      const all: unknown[] = this[key];
      all.length = 0;
      for (const one of kept[key]) all.push(one);
    }
  }

  view(w: TraceWindow = {}): TraceView {
    const keep = (run: number, atUs: number) => (w.run === undefined || run === w.run) && run >= (w.fromRun ?? 0) && atUs >= (w.fromUs ?? 0);
    return {
      frames: this.frames.filter((f) => keep(f.run, f.startUs)),
      callbacks: this.callbacks.filter((c) => keep(c.run, c.startUs)),
      updates: this.updates.filter((u) => keep(u.run, u.atUs)),
      inputs: this.inputs.filter((i) => keep(i.run, i.pressedUs)),
      drops: this.drops.filter((d) => keep(d.run, d.atUs)),
      buffers: this.buffers.filter((b) => keep(b.run, b.atUs)),
      texts: this.texts.filter((t) => keep(t.run, t.atUs)),
      draws: this.draws.filter((d) => keep(d.run, d.atUs)),
      stalls: this.stalls.filter((s) => keep(s.run, s.atUs)),
    };
  }
}

export function frameTimesMs(intervalsUs: number[]) {
  intervalsUs.sort((a, b) => a - b);
  const percentile = (p: number) => {
    const index = Math.min(intervalsUs.length - 1, Math.floor(p * intervalsUs.length));
    return Math.round((intervalsUs[index] ?? 0) / 10) / 100;
  };
  return { p50: percentile(0.5), p95: percentile(0.95), max: percentile(1) };
}

export function frameSplit(frames: FrameStat[]) {
  const n = frames.length || 1;
  const mean = (k: keyof FrameSplit) => Math.round(frames.reduce((s, f) => s + f[k], 0) / n / 10) / 100;
  return {
    frames: frames.length,
    workMs: mean("workUs"),
    presentMs: mean("presentUs"),
    floorWaitMs: mean("floorWaitUs"),
    workBound: frames.filter((f) => f.bound === "work").length,
    floorBound: frames.filter((f) => f.bound === "floor").length,
  };
}

export function firstChangedFrame(view: TraceView, input: InputMark, next: InputMark | undefined): FrameStat | null {
  return view.frames.find((f) => f.run === input.run && f.changed && f.startUs >= input.deliveredUs
    && !(next && next.run === input.run && f.startUs >= next.deliveredUs)) ?? null;
}
