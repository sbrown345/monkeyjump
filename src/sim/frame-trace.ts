import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Canvas } from "../gfx/canvas.ts";
import type { FrameRec } from "./sim.ts";
import type { Fn } from "../vm/values.ts";
import { assumedText, type AssumedFn } from "./assume.ts";
import { costMeasured, type Profile } from "./profile.ts";
import { causeText, firstChangedFrame, frameSplit, PerfTrace, type TraceView } from "./perf-trace.ts";

const LANES = ["Frames", "Monkey C", "Draw calls", "Native calls", "Callbacks", "Input"] as const;
type Lane = number;
const FRAMES = 0, MONKEY_C = 1, DRAWS = 2, NATIVES = 3, CALLBACKS = 4, INPUT = 5;
const SCREENSHOT_CATEGORY = "disabled-by-default-devtools.screenshot";

interface Span {
  name: string;
  ts: number;
  dur: number;
  lane: Lane;
  args?: object;
  keys?: string[];
}

interface Capture {
  run: number;
  frame: FrameRec;
  spans: Span[];
  screen: Canvas | null;
}

interface OpenNative {
  ts: number;
  keys: string[];
  draws: Span[];
}

export interface DrawDetails {
  pixels: number;
  target: "screen" | "buffer";
  clip: { x0: number; y0: number; xEnd: number; yEnd: number };
  vertices?: number;
  destination?: { x: number; y: number };
  sourceRect?: { x: number; y: number; width: number; height: number };
  transform?: readonly number[];
  source?: { width: number; height: number; kind: "resource" | "buffered" };
}

export interface TraceFiles {
  path: string;
  frames: number;
  kept: number;
  screenshots: number;
  pngs: string[];
  split: ReturnType<typeof frameSplit>;
  assumed?: readonly AssumedFn[];
}

type Call = { name: string; ts: number };

interface TraceEvent {
  ph: "X" | "i" | "s" | "t" | "f" | "O";
  name: string;
  pid: number;
  tid: Lane;
  ts: number;
  dur?: number;
  cat?: string;
  s?: "t";
  id?: number | string;
  bp?: "e";
  args?: object;
}

const keptOrder = (a: Capture, b: Capture) => b.frame.us - a.frame.us || a.run - b.run || a.frame.n - b.frame.n;

export class FrameTrace {
  private capture: { run: number; stack: Call[]; natives: OpenNative[]; spans: Span[] } | null = null;
  private paused: FrameTrace["capture"] = null;
  private frames: Capture[] = [];
  private readonly firstRun: number;

  constructor(private limit: number, private fromUs = 0, readonly perf = new PerfTrace()) {
    this.firstRun = perf.run;
  }

  get active(): boolean {
    return this.capture !== null;
  }

  begin(run: number, startUs: number): boolean {
    if (startUs < this.fromUs) return false;
    this.capture = { run, stack: [], natives: [], spans: [] };
    return true;
  }

  pause() {
    this.paused = this.capture;
    this.capture = null;
  }

  resume() {
    this.capture = this.paused;
    this.paused = null;
  }

  enter(fn: Fn, ts: number) {
    this.capture?.stack.push({ name: fn.owner ? `${fn.owner.name}.${fn.name}` : fn.name, ts });
  }

  leave(end: number) {
    const call = this.capture?.stack.pop();
    if (call && end > call.ts) this.capture?.spans.push({ ...call, dur: end - call.ts, lane: MONKEY_C });
  }

  nativeEnter(ts: number) {
    this.capture?.natives.push({ ts, keys: [], draws: [] });
  }

  priced(key: string) {
    const open = this.capture?.natives[this.capture.natives.length - 1];
    if (open && !open.keys.includes(key)) open.keys.push(key);
  }

  draw(name: string, ts: number, end: number, args: DrawDetails) {
    const c = this.capture;
    if (!c) return;
    const span = { name, ts, dur: end - ts, lane: DRAWS, args, keys: [name] };
    (c.natives[c.natives.length - 1]?.draws ?? c.spans).push(span);
  }

  nativeLeave(name: string, end: number) {
    const c = this.capture;
    const open = c?.natives.pop();
    if (!c || !open) return;
    const [only, ...more] = open.draws;
    if (only && !more.length) c.spans.push({ ...only, ts: open.ts, dur: end - open.ts, keys: open.keys });
    else {
      if (end > open.ts) c.spans.push({ name, ts: open.ts, dur: end - open.ts, lane: NATIVES, keys: open.keys });
      c.spans.push(...open.draws);
    }
  }

  end(frame: FrameRec, screenshot: () => Canvas) {
    const capture = this.capture;
    this.capture = null;
    if (!capture) return;
    const entry: Capture = { run: capture.run, frame, spans: capture.spans, screen: null };
    const at = this.frames.findIndex((f) => keptOrder(entry, f) < 0);
    if (at < 0 && this.frames.length >= this.limit) return;
    this.frames.splice(at < 0 ? this.frames.length : at, 0, entry);
    if (this.frames.length > this.limit) this.frames.pop();
    entry.screen = screenshot();
  }

  view(): TraceView {
    return this.perf.view({ fromRun: this.firstRun, fromUs: this.fromUs });
  }

  write(path: string, profile: Profile, assumed?: readonly AssumedFn[]): TraceFiles {
    const view = this.view();
    const kept = [...this.frames].sort((a, b) => a.run - b.run || a.frame.startUs - b.frame.startUs);
    const keptAt = new Map(kept.map((k) => [`${k.run}:${k.frame.n}`, k]));
    const cat = (keys: string[]) => (keys.length && keys.every((k) => costMeasured(profile, k)) ? "measured" : "estimate");
    const meta: object[] = [];
    const events: TraceEvent[] = [];
    let flowId = 0;
    const flow = (name: string, steps: [number, Lane, number][]) => {
      if (steps.length < 2) return;
      const id = ++flowId;
      steps.forEach(([pid, tid, ts], i) => events.push({ ph: i === 0 ? "s" : i === steps.length - 1 ? "f" : "t", ...(i ? { bp: "e" as const } : {}), id, name, cat: "flow", pid, tid, ts }));
    };

    for (const pid of new Set([...view.frames, ...view.callbacks].map((x) => x.run))) {
      meta.push({ ph: "M", name: "process_name", pid, tid: 0, args: { name: `Monkeyjump run ${pid}${assumed ? ` (hypothetical: ${assumedText(assumed)})` : ""}` } });
      LANES.forEach((name, tid) => meta.push({ ph: "M", name: "thread_name", pid, tid, args: { name } }));
    }

    for (const f of view.frames) {
      const pid = f.run, dur = f.workUs + f.presentUs + f.floorWaitUs;
      const k = keptAt.get(`${f.run}:${f.n}`);
      const draws: Record<string, number> = {};
      for (const s of k?.spans ?? []) if (s.lane === DRAWS) draws[s.name] = (draws[s.name] ?? 0) + 1;
      events.push({
        ph: "X", pid, tid: FRAMES, name: `Frame ${f.n}`, cat: f.bound, ts: f.startUs, dur,
        args: {
          workUs: f.workUs, presentUs: f.presentUs, floorWaitUs: f.floorWaitUs, bound: f.bound, changed: f.changed,
          cause: causeText(f.cause), mergedRequests: f.merged, hash: f.hash.toString(16),
          ...(k ? { bytecodeUs: k.frame.bytecodeUs, ops: k.frame.ops, nativeUs: k.frame.nativeUs, draws } : {}),
        },
      });
      events.push({ ph: "X", pid, tid: FRAMES, name: "work", ts: f.startUs, dur: f.workUs });
      events.push({ ph: "X", pid, tid: FRAMES, name: "present", ts: f.startUs + f.workUs, dur: f.presentUs });
      if (f.floorWaitUs > 0) events.push({ ph: "X", pid, tid: FRAMES, name: "floor wait", ts: f.startUs + f.workUs + f.presentUs, dur: f.floorWaitUs });
    }

    for (const k of kept) {
      for (const { lane, keys, ...span } of k.spans) {
        events.push({ ph: "X", pid: k.run, tid: lane, ...span, ...(keys ? { cat: cat(keys), args: { ...span.args, costKeys: keys } } : {}) });
      }
    }

    for (const c of view.callbacks) events.push({ ph: "X", pid: c.run, tid: CALLBACKS, name: c.label, ts: c.startUs, dur: c.durUs, args: { ops: c.ops } });

    for (const d of view.drops) {
      events.push({ ph: "i", s: "t", pid: d.run, tid: CALLBACKS, name: `dropped ${d.missed} tick${d.missed === 1 ? "" : "s"}: ${d.timer}`, ts: d.atUs, args: { timer: d.timer, missed: d.missed } });
    }

    view.inputs.forEach((input, i) => {
      const pid = input.run;
      const shown = firstChangedFrame(view, input, view.inputs[i + 1]);
      events.push({ ph: "X", pid, tid: INPUT, name: input.label, ts: input.pressedUs, dur: input.deliveredUs - input.pressedUs,
        args: { waitedUs: input.deliveredUs - input.pressedUs, firstChangedFrame: shown?.n ?? null } });
      events.push({ ph: "i", s: "t", pid, tid: INPUT, name: `pressed: ${input.label}`, ts: input.pressedUs });
      events.push({ ph: "i", s: "t", pid, tid: INPUT, name: `delivered: ${input.label}`, ts: input.deliveredUs });
      flow("input", [[pid, INPUT, input.pressedUs], [pid, CALLBACKS, input.deliveredUs], ...(shown ? [[pid, FRAMES, shown.startUs] as [number, Lane, number]] : [])]);
    });

    const frameAt = new Map(view.frames.map((f) => [`${f.run}:${f.n}`, f]));
    for (const u of view.updates) {
      const f = u.frame === null ? undefined : frameAt.get(`${u.run}:${u.frame}`);
      if (f && u.cause.by === "requestUpdate") flow("requestUpdate", [[u.run, CALLBACKS, u.atUs], [u.run, FRAMES, f.startUs]]);
    }

    const pngDir = `${path}.frames`;
    rmSync(pngDir, { recursive: true, force: true });
    const pngs: string[] = [];
    const runs = new Set(kept.map((k) => k.run));
    let lastHash: number | null = null;
    let screenshots = 0;
    for (const k of kept) {
      if (!k.screen) continue;
      const file = join(pngDir, `${runs.size > 1 ? `${k.run}-` : ""}${k.frame.n}.png`);
      mkdirSync(pngDir, { recursive: true });
      writeFileSync(file, k.screen.toPNG());
      pngs.push(file);
      const hash = frameAt.get(`${k.run}:${k.frame.n}`)?.hash ?? null;
      if (hash !== null && hash === lastHash) continue;
      lastHash = hash;
      screenshots++;
      events.push({ ph: "O", name: "Screenshot", cat: SCREENSHOT_CATEGORY, id: `0x${screenshots.toString(16)}`, pid: k.run, tid: FRAMES, ts: k.frame.end,
        args: { snapshot: Buffer.from(halved(k.screen).toPNG()).toString("base64") } });
    }

    events.sort((a, b) => a.pid - b.pid || a.tid - b.tid || a.ts - b.ts || (b.dur ?? 0) - (a.dur ?? 0));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify({ traceEvents: [...meta, ...events], displayTimeUnit: "ms", ...(assumed ? { metadata: { assumed } } : {}) }));
    return { path, frames: view.frames.length, kept: kept.length, screenshots, pngs, split: frameSplit(view.frames), ...(assumed ? { assumed } : {}) };
  }
}

function halved(c: Canvas): Canvas {
  const out = new Canvas(c.w >> 1, c.h >> 1);
  for (let y = 0; y < out.h; y++)
    for (let x = 0; x < out.w; x++) {
      let r = 0, g = 0, b = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const v = c.px[(2 * y + dy) * c.w + 2 * x + dx]!;
        r += (v >>> 16) & 255;
        g += (v >>> 8) & 255;
        b += v & 255;
      }
      out.px[y * out.w + x] = 0xff000000 | ((r >> 2) << 16) | ((g >> 2) << 8) | (b >> 2);
    }
  return out;
}
