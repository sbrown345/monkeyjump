import { Canvas } from "../../gfx/canvas.ts";
import { BLEND } from "../../gfx/raster.ts";
import { lineFor } from "../../prg/reader.ts";
import { plain } from "../../sim/debug.ts";
import type { FrameTrace } from "../../sim/frame-trace.ts";
import type { Overdraw } from "../../sim/overdraw.ts";
import type { FrameRec, Simulator } from "../../sim/sim.ts";
import { bitmapOf, type BitmapNat, type DcState } from "../../toybox/graphics.ts";
import { isStr, MClass, MDict, MObj, type Fn, type NativeImpl, type Value } from "../../vm/values.ts";
import type { DrawCall, FramePlan, GpuStep } from "./what-if.ts";

export interface Patch {
  x: number;
  y: number;
  w: number;
  h: number;
  px: Uint32Array;
}

export interface Draw extends Patch {
  fn: string;
  caller: string;
  file: string;
  line: number;
  site: number;
  call: string;
  facts: string[];
  source: BitmapNat | null;
  cpuUs: number;
  gpuUs: number;
  waitUs: number;
  touched: number;
  past?: Patch;
  args: Value[];
  style: Style;
  off: boolean;
  on: Canvas;
}

interface Style {
  colour: number | null;
  pen: number | null;
  blend: string | null;
  clip: string | null;
  smooth: boolean;
}

export interface Edit {
  off?: boolean;
  colour?: number;
  args: Map<number, Value>;
}

export interface Pass {
  canvas: Canvas;
  draws: Draw[];
}

export interface Span {
  name: string;
  kind: "code" | "native" | "draw";
  depth: number;
  from: number;
  to: number;
  pc: number;
  self: Value;
  children: Span[];
  draws: Draw[];
}

export interface Shot {
  frame: number;
  from: number;
  to: number;
  screen: Pass;
  buffers: Pass[];
  spans: Span[];
  roots: Span[];
  base: Uint32Array;
  repainted: Set<Canvas>;
  plan: FramePlan;
}

const CAPTURE_EVERY_MS = 70;
const MAX_BUFFER_PASSES = 48;

// The least opaque colour that turns `was` into `now`, so a glow or a shadow is kept as light or dark, not as a copy of what's under it.
function veil(was: number, now: number): number {
  if (was >>> 24 !== 255) return now;
  let alpha = 0;
  for (let shift = 0; shift < 24; shift += 8) {
    const a = (was >>> shift) & 255, b = (now >>> shift) & 255;
    if (b > a) alpha = Math.max(alpha, (b - a) / (255 - a));
    else if (b < a) alpha = Math.max(alpha, (a - b) / a);
  }
  if (alpha === 0) return 0;
  let out = Math.round(alpha * 255) << 24;
  for (let shift = 0; shift < 24; shift += 8) {
    const a = (was >>> shift) & 255, b = (now >>> shift) & 255;
    out |= Math.max(0, Math.min(255, Math.round((b - a * (1 - alpha)) / alpha))) << shift;
  }
  return out >>> 0;
}

export function stamp(out: Uint32Array, width: number, d: Patch) {
  for (let y = 0; y < d.h; y++) for (let x = 0, s = y * d.w, t = (y + d.y) * width + d.x; x < d.w; x++, s++, t++) {
    const c = d.px[s]!, a = c >>> 24;
    if (!a) continue;
    const under = out[t]!;
    if (a === 255 || !under) { out[t] = c; continue; }
    const sa = a / 255, ua = ((under >>> 24) / 255) * (1 - sa), oa = sa + ua;
    const mix = (shift: number) => Math.round((((c >>> shift) & 255) * sa + ((under >>> shift) & 255) * ua) / oa) << shift;
    out[t] = ((Math.round(oa * 255) << 24) | mix(16) | mix(8) | mix(0)) >>> 0;
  }
}

export function screenAfter(shot: Shot, draws: number): Uint32Array {
  const out = shot.base.slice();
  for (let i = 0; i < out.length; i++) out[i] = (out[i]! | 0xff000000) >>> 0;
  for (const d of shot.screen.draws.slice(0, draws)) stamp(out, shot.screen.canvas.w, d);
  return out;
}

export const hex = (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, "0")}${c >>> 24 === 255 ? "" : ` at ${Math.round((c >>> 24) / 2.55)}%`}`;

function factsOf(sim: Simulator, st: DcState, name: string, args: Value[], source: BitmapNat | null, repainted: Set<Canvas>): string[] {
  const out: string[] = [];
  const text = name === "drawText" ? args.find(isStr) : undefined;
  if (text !== undefined) out.push(`text "${String(text)}"`);
  if (source) {
    out.push(`copies a ${source.canvas.w}×${source.canvas.h} ${source.kind === "buffered" ? "buffer" : "picture"}${source.paletted ? ", with a palette" : ""}`);
    if (repainted.has(source.canvas)) out.push("its palette was swapped this frame");
    if (st.r.bitmapBlend === BLEND.ADDITIVE) out.push("adds its light to what's behind (additive blend)");
    if (st.r.bitmapBlend === BLEND.MULTIPLY) out.push("darkens what's behind (multiply blend)");
    const options = args.find((a) => a instanceof MDict);
    if (options instanceof MDict) for (const [k, v] of options.entries()) {
      const key = String((k as { name?: string })?.name ?? "");
      const m = v instanceof MObj ? (v.nat?.m as number[] | undefined) : undefined;
      if (key === "transform" && m) {
        const sx = Math.hypot(m[0]!, m[3]!), sy = Math.hypot(m[1]!, m[4]!), turn = Math.round((Math.atan2(m[3]!, m[0]!) * 180) / Math.PI);
        if (Math.abs(sx - 1) > 0.01 || Math.abs(sy - 1) > 0.01) out.push(`scaled ×${sx.toFixed(2)}${Math.abs(sx - sy) > 0.01 ? ` across, ×${sy.toFixed(2)} down` : ""}`);
        if (turn) out.push(`turned ${turn}°`);
      } else if (key === "tintColor" && typeof v === "number") out.push(`tinted ${hex((0xff000000 | v) >>> 0)}`);
      else if (key === "filterMode") out.push(v === 1 ? "smoothed (bilinear)" : "sharp pixels (point sampling)");
      else if (key === "bitmapWidth") out.push("only a slice of the picture");
    }
  } else if (name.startsWith("fill")) out.push(st.fill.tex ? "filled with a texture" : `colour ${hex(st.fill.color)}`);
  else if (name !== "clear" && name !== "drawText") out.push(`line ${hex(st.stroke.color)}, ${st.pen} px`);
  const { clip } = st.r;
  if (clip.x0 > 0 || clip.y0 > 0 || clip.xEnd < st.cv.w || clip.yEnd < st.cv.h) out.push(`clipped to ${clip.xEnd - clip.x0}×${clip.yEnd - clip.y0} at ${clip.x0},${clip.y0}`);
  return out;
}

function styleOf(st: DcState, name: string, source: BitmapNat | null): Style {
  const { clip } = st.r, line = /^draw(?!Text|Bitmap|Scaled|Offset|Radial|Angled)/.test(name);
  return {
    colour: source || name === "clear" ? null : name.startsWith("fill") ? (st.fill.tex ? null : st.fill.color) : line ? st.stroke.color : st.fg,
    pen: line ? st.pen : null,
    blend: source ? (st.r.bitmapBlend === BLEND.ADDITIVE ? "additive" : st.r.bitmapBlend === BLEND.MULTIPLY ? "multiply" : null) : null,
    clip: clip.x0 > 0 || clip.y0 > 0 || clip.xEnd < st.cv.w || clip.yEnd < st.cv.h ? `${clip.x0}, ${clip.y0}, ${clip.xEnd - clip.x0}, ${clip.yEnd - clip.y0}` : null,
    smooth: st.r.aa,
  };
}

interface OpenPass extends Pass {
  before: Uint32Array;
}

const NOTHING: Pick<Draw, "facts" | "source" | "args" | "style"> = { facts: [], source: null, args: [], style: { colour: null, pen: null, blend: null, clip: null, smooth: false } };
const isDraw = (name: string) => /^(draw|fill|clear$)/.test(name);

export class Recorder {
  latest: Shot | null = null;
  serial = 0;
  wanted = false;
  private shot: Shot | null = null;
  private open = new Map<Canvas, OpenPass>();
  private about: Pick<Draw, "facts" | "source" | "args" | "style"> = NOTHING;
  private call: DrawCall | null = null;
  private lastAt = 0;
  private calls: Span[] = [];
  private undo: (() => void)[] = [];

  constructor(private sim: Simulator, private edits: Map<number, Edit>, private every: () => boolean, margin = 0) {
    const { screen } = sim;
    if (margin) {
      screen.overscan = { canvas: new Canvas(screen.w + 2 * margin, screen.h + 2 * margin), margin };
      this.undo.push(() => { screen.overscan = undefined; });
    }
    sim.overdraw = { begin: (cv: Canvas) => this.begin(cv), draw: (cv: Canvas, name: string, _px: number, us: number) => this.draw(cv, name, us), finish: () => {} } as unknown as Overdraw;
    this.listenToGpu();
    this.listen("Toybox.Graphics.Dc", (fn, self, args) => this.beforeDraw(fn, (self as MObj).nat as DcState, args));
    this.listen("Toybox.Graphics.BufferedBitmap", (fn, self) => { if (fn.name === "setPalette") this.shot?.repainted.add(bitmapOf(self).canvas); });
    const trace = this.trace();
    sim.setTrace(trace as unknown as FrameTrace, sim.perfTrace);
  }

  detach() {
    this.sim.overdraw = undefined;
    this.sim.setTrace(undefined, this.sim.perfTrace);
    for (const undo of this.undo) undo();
    for (const cv of this.open.keys()) cv.owner = cv.paints = undefined;
    this.open.clear();
    this.shot = null;
  }

  private listenToGpu() {
    const { sim } = this, { queueOnGpu, gpuReads, waitToChange } = sim;
    const timed = (work: () => void) => { const atUs = sim.unheldNow(); work(); return { atUs, waitedUs: sim.unheldNow() - atUs }; };
    sim.queueOnGpu = (draw) => {
      if (sim.assuming) return;
      const work = sim.gpuWork(draw), last = this.call?.draws.at(-1);
      if (last) last.gpuUs += work.us;
      this.step({ kind: "record", work, ...timed(() => queueOnGpu.call(sim, draw)) });
    };
    sim.gpuReads = (picture) => {
      if (sim.assuming) return;
      gpuReads.call(sim, picture);
      this.step({ kind: "read", picture, atUs: sim.unheldNow(), waitedUs: 0 });
    };
    sim.waitToChange = (picture) => {
      if (sim.assuming) return;
      this.step({ kind: "change", picture, firstUs: sim.cost("Gpu.firstChange"), ...timed(() => waitToChange.call(sim, picture)) });
    };
    this.undo.push(() => Object.assign(sim, { queueOnGpu, gpuReads, waitToChange }));
  }

  // The watch draws some things outside any call of the app's.
  private step(step: GpuStep) {
    if (this.call) this.call.steps.push(step);
    else this.shot?.plan.calls.push({ fromUs: step.atUs, toUs: step.atUs + step.waitedUs, draws: [], steps: [step] });
  }

  private timeCall(work: () => Value): Value {
    if (this.sim.assuming) return work();
    const { sim, shot } = this, fromUs = sim.unheldNow(), call: DrawCall = { fromUs, toUs: fromUs, draws: [], steps: [] };
    this.call = call;
    shot!.plan.calls.push(call);
    try { return work(); } finally {
      this.call = null;
      call.toUs = sim.unheldNow();
      const last = call.draws.at(-1);
      if (last) {
        last.waitUs = call.steps.reduce((t, s) => t + s.waitedUs, 0);
        last.cpuUs = call.toUs - fromUs - last.waitUs - call.draws.slice(0, -1).reduce((t, d) => t + d.cpuUs, 0);
      }
    }
  }

  private listen(path: string, before: (fn: Fn, self: Value, args: Value[]) => void) {
    const cls = this.sim.vm.native.get(path);
    if (!(cls instanceof MClass)) return;
    for (const member of cls.members.values()) {
      const fn = member as Fn, native: NativeImpl | undefined = fn?.native;
      if (!native) continue;
      const editable = path.endsWith(".Dc") && isDraw(fn.name);
      fn.native = (vm, self, args) => {
        const edit = editable ? this.edits.get(vm.frames.at(-1)?.pc ?? -1) : undefined;
        if (edit) for (const [i, v] of edit.args) args[i] = v;
        if (this.shot) before(fn, self, args);
        if (edit?.off) { this.sim.nativeCharged = true; this.skipped(fn.name, (self as MObj).nat as DcState); return null; }
        const run = () => (editable && this.shot ? this.timeCall(() => native(vm, self, args)) : native(vm, self, args));
        if (edit?.colour === undefined) return run();
        const st = (self as MObj).nat as DcState, { fg, fill, stroke } = st;
        Object.assign(st, { fg: edit.colour, fill: { color: edit.colour }, stroke: { color: edit.colour } });
        try { return run(); } finally { Object.assign(st, { fg, fill, stroke }); }
      };
      this.undo.push(() => { fn.native = native; });
    }
  }

  private trace() {
    const recorder = this, { sim } = this;
    const close = (to: number, name?: string) => {
      const span = this.calls.pop();
      if (!span) return;
      span.to = to;
      if (name) span.name = name;
      this.shot?.spans.push(span);
    };
    const begin = (name: string, kind: Span["kind"], from: number, pc = 0, self: Value = null) => {
      const span: Span = { name, kind, depth: this.calls.length, from, to: from, pc, self, children: [], draws: [] };
      (this.calls.at(-1)?.children ?? this.shot?.roots)?.push(span);
      this.calls.push(span);
    };
    const closeThrown = () => { while (this.calls.length && this.calls.at(-1)!.kind !== "code") close(sim.now(), "a call that threw"); };
    sim.vm.hooks.caught = closeThrown;
    this.undo.push(() => { delete sim.vm.hooks.caught; });
    return {
      get active() { return recorder.shot !== null; },
      begin: () => this.shot !== null,
      pause() {}, resume() {}, priced() {},
      enter: (fn: Fn, ts: number) => begin(plain(fn.owner ? `${fn.owner.name}.${fn.name}` : fn.name), "code", ts, fn.pc, sim.vm.frames.at(-1)?.locals[0] ?? null),
      leave: (ts: number) => { closeThrown(); close(ts); },
      nativeEnter: (ts: number) => { if (this.shot) begin("", "native", ts); },
      nativeLeave: (name: string, ts: number) => { if (this.shot) close(ts, name); },
      draw: () => { const span = this.calls.at(-1); if (span?.kind === "native") span.kind = "draw"; },
      end: (frame: FrameRec) => {
        const { shot } = this;
        if (!shot) return;
        shot.frame = frame.n;
        shot.to = sim.now();
        shot.plan.workedToUs = frame.end - (frame.nativeUs.framePresent ?? 0) - (frame.nativeUs["Gpu.afterUpdate"] ?? 0);
        for (const pass of this.open.values()) pass.canvas.owner = pass.canvas.paints = undefined;
        this.open.clear();
        this.calls = [];
        this.shot = null;
        this.latest = shot;
        this.serial++;
        this.lastAt = performance.now();
      },
    };
  }

  private begin(cv: Canvas) {
    if (cv !== this.sim.screen || (!this.wanted && !this.every() && performance.now() - this.lastAt < CAPTURE_EVERY_MS)) return;
    this.wanted = false;
    this.calls = [];
    const screen = this.watch(cv);
    if (cv.overscan) {
      cv.overscan.canvas.px.fill(0xff000000);
      this.watch(cv.overscan.canvas);
    }
    this.shot = { frame: 0, from: this.sim.now(), to: 0, screen, buffers: [], spans: [], roots: [], base: cv.px.slice(), repainted: new Set(), plan: { startUs: this.sim.clock, workedToUs: 0, frameStartUs: this.sim.cost("Gpu.frameStart"), costs: this.sim.profile.costs, calls: [] } };
  }

  private watch(cv: Canvas): OpenPass {
    cv.owner = new Uint32Array(cv.w * cv.h);
    cv.paints = new Uint16Array(cv.w * cv.h + (cv.w * cv.h) % 2);
    cv.drawNo = 1;
    const pass = { canvas: cv, draws: [], before: cv.px.slice() };
    this.open.set(cv, pass);
    return pass;
  }

  private beforeDraw(fn: Fn, st: DcState, args: Value[]) {
    if (!isDraw(fn.name)) return;
    if (!this.open.has(st.cv) && this.shot!.buffers.length < MAX_BUFFER_PASSES) this.shot!.buffers.push(this.watch(st.cv));
    const picture = args.find((a) => a instanceof MObj && (a.nat?.canvas || a.nat?.ref));
    const source = picture ? bitmapOf(picture) : null;
    this.about = { source, args: args.slice(), style: styleOf(st, fn.name, source), facts: factsOf(this.sim, st, fn.name, args, source, this.shot!.repainted) };
  }

  private draw(cv: Canvas, name: string, us: number) {
    const pass = this.open.get(cv);
    if (!pass || !this.shot) return;
    const past = cv.overscan && this.past(cv.overscan);
    const drawn = this.note(name.replace(/^Dc\./, "").replace(/\.\w+$/, ""), { cpuUs: us, ...this.changed(pass), ...(past && { past }), on: cv, off: false });
    pass.draws.push(drawn);
    this.call?.draws.push(drawn);
  }

  private past({ canvas, margin }: NonNullable<Canvas["overscan"]>): Patch | undefined {
    const { touched, ...patch } = this.changed(this.open.get(canvas)!), { w, h, px } = patch, x = patch.x - margin, y = patch.y - margin, { screen } = this.sim;
    for (let j = Math.max(0, -y); j < Math.min(h, screen.h - y); j++) px.fill(0, j * w + Math.min(w, Math.max(0, -x)), j * w + Math.min(w, Math.max(0, screen.w - x)));
    return px.some((c) => c >>> 24) ? { ...patch, x, y } : undefined;
  }

  private changed({ canvas: cv, before }: OpenPass): Patch & { touched: number } {
    const { w, h, px } = cv, paints = cv.paints!, owner = cv.owner!, pairs = new Uint32Array(paints.buffer);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let p = 0; p < pairs.length; p++) {
      if (pairs[p] === 0) continue;
      for (let i = p * 2; i < p * 2 + 2; i++) {
        if (!paints[i]) continue;
        const x = i % w, y = (i - x) / w;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
    const cw = Math.max(0, x1 - x0 + 1), ch = Math.max(0, y1 - y0 + 1), out = new Uint32Array(cw * ch);
    let touched = 0;
    for (let y = 0; y < ch; y++) {
      for (let x = 0, i = (y + y0) * w + x0; x < cw; x++, i++) {
        if (!paints[i]) continue;
        paints[i] = 0;
        touched++;
        out[y * cw + x] = owner[i] === cv.drawNo ? (cv.hasAlpha ? px[i]! : (px[i]! | 0xff000000) >>> 0) : veil(before[i]!, px[i]!);
        before[i] = px[i]!;
      }
    }
    cv.drawNo++;
    return { touched, x: x0, y: y0, w: cw, h: ch, px: out };
  }

  private skipped(name: string, st: DcState) {
    if (this.shot) this.note(name, { cpuUs: 0, touched: 0, x: 0, y: 0, w: 0, h: 0, px: new Uint32Array(0), on: st.cv, off: true });
  }

  private note(call: string, what: Pick<Draw, "cpuUs" | "touched" | "past" | "x" | "y" | "w" | "h" | "px" | "on" | "off">): Draw {
    const { frames } = this.sim.vm;
    const label = (at: number) => {
      const fn = frames[at]?.fn;
      return fn ? plain(fn.owner ? `${fn.owner.name}.${fn.name}` : fn.name) : "";
    };
    const site = frames.at(-1)?.pc ?? 0, at = lineFor(this.sim.prg, site);
    const draw: Draw = { fn: label(frames.length - 1), caller: label(frames.length - 2), site, file: at?.file ?? "", line: at?.line ?? 0, call, gpuUs: 0, waitUs: 0, ...this.about, ...what };
    this.about = NOTHING;
    this.calls.at(-1)?.draws.push(draw);
    return draw;
  }

  get drawnSoFar() { return this.shot?.screen.draws.length ?? 0; }
}
