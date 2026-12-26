import type { Canvas } from "../gfx/canvas.ts";
import type { CrashInfo, Simulator } from "./sim.ts";

// An app runs as up to three processes on the watch, each its own VM with its
// own memory limit: the app on screen, its background service and its glance.
export type Process = "app" | "background" | "glance";

export interface NotificationRec {
  ms: number;
  from: Process;
  title: string;
  subTitle: string;
  body?: string;
  actions: { label: string; data: unknown }[];
  data: unknown;
  hasData: boolean;
  open: boolean;
}

export interface BackgroundRun {
  atMs: number;
  ranMs: number;
  ended: "exit" | "timeout" | "crash";
  data: unknown;
  crash: CrashInfo | null;
  peakBytes: number;
  limitBytes: number;
}

export interface GlanceRun {
  screen: Canvas;
  frames: number;
  crash: CrashInfo | null;
  peakBytes: number;
  limitBytes: number;
}

export interface NotificationMessage {
  type: 1 | 2;
  action: unknown;
  data: unknown;
}

export interface PublishedComplication { value: unknown; shortLabel?: unknown; unit?: unknown; ranges?: unknown }

export interface AppSystem {
  logBytes: number;
  temporal: { everyS: number } | { atS: number } | null;
  nextTemporalS: number | null;
  lastTemporalS: number | null;
  registration: number;
  pendingData: { data: unknown } | null;
  notifications: NotificationRec[];
  messages: NotificationMessage[];
  wakeRequests: { ms: number; text: string }[];
  published: Map<number, PublishedComplication>;
  runs: BackgroundRun[];
  crashes: { process: Process; crash: CrashInfo }[];
  onEvent?: (e: { ms: number; text: string }) => void;
  // True from an app start until the next temporal event runs.
  momentFreeSinceStart: boolean;
}

export function newAppSystem(): AppSystem {
  return { logBytes: 0, temporal: null, nextTemporalS: null, lastTemporalS: null, registration: 0, pendingData: null, notifications: [], messages: [], wakeRequests: [], published: new Map(), runs: [], crashes: [], momentFreeSinceStart: false };
}

// valueToJson's dictionaries as plain objects, for a report.
export function readable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(readable);
  if (v === null || typeof v !== "object") return v;
  const pairs = (v as { $dict?: [unknown, unknown][] }).$dict;
  if (Array.isArray(pairs)) return Object.fromEntries(pairs.map(([k, x]) => [typeof k === "string" ? k : JSON.stringify(readable(k)), readable(x)]));
  const boxed = v as { $f?: number; $d?: number; $l?: string; $c?: number };
  for (const n of [boxed.$f, boxed.$d, boxed.$l, boxed.$c]) if (n !== undefined) return n;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, readable(x)]));
}

export const MIN_TEMPORAL_S = 5 * 60;
// ServiceDelegate's time allowance in the SDK's Background guide.
export const SERVICE_LIMIT_US = 30_000_000;

// The running checks sample memory (sim.ts, onAlloc and checkMemory), so a short process can pass
// its limit between two of them: its peak is checked once more when it ends.
export function overLimit(sim: Simulator) {
  const peak = Math.max(sim.peakHeap, sim.memoryUsed());
  if (peak > sim.memoryLimit() && !sim.crash) sim.crash = { kind: "Out Of Memory Error", detail: `~${peak} bytes used at its peak, limit ${sim.memoryLimit()}`, stack: [], atMs: sim.nowMs(), during: "" };
}

// A glance or service run as the session's own process (--glance, --background): how it went.
export function processReport(sim: Simulator): { process: string; ended?: string; ranMs?: number; memory: string } | null {
  if (sim.process === "app") return null;
  overLimit(sim);
  const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
  const memory = `${kb(Math.max(sim.peakHeap, sim.memoryUsed()))} of ${kb(sim.memoryLimit())}`;
  if (sim.process === "glance") return { process: "glance", memory };
  const ended = sim.crash ? "crashed" : sim.backgroundExit ? "Background.exit" : sim.serviceTimedOut ? "stopped at the 30 s limit" : "still running when the script ended (the watch stops a service at 30 s)";
  return { process: "background", ended, ...(sim.serviceEndedUs !== null && { ranMs: Math.round(sim.serviceEndedUs / 100) / 10 }), memory };
}

function forward(parent: Simulator, child: Simulator) {
  if (child.crash) parent.sys.crashes.push({ process: child.process, crash: child.crash });
  for (const w of child.warnings) if (w.kind !== "device") parent.warn(w.kind, `[${child.process}] ${w.text}`);
}

export function runBackground(parent: Simulator): BackgroundRun {
  const sys = parent.sys;
  const child = parent.spawn("background");
  const t0 = child.clock;
  const writes0 = child.storageWrites;
  child.start();
  child.runUntil(t0 + SERVICE_LIMIT_US, () => child.exited);
  overLimit(child);
  const ended = child.crash ? "crash" : child.backgroundExit ? "exit" : "timeout";
  if (ended === "timeout") parent.warn("background", "the service ran 30 s without calling Background.exit() and was stopped: the watch ends a service that long");
  forward(parent, child);
  const data = child.backgroundExit?.data ?? null;
  if (data !== null) sys.pendingData = { data };
  const ranUs = child.clock - t0;
  const changed = child.storageWrites > writes0;
  parent.storageWrites += child.storageWrites - writes0;
  if (!parent.exited && !parent.crash && parent.process === "app") {
    parent.schedule(parent.clock + ranUs, "background ended", () => parent.afterBackground(changed));
  }
  const run: BackgroundRun = { atMs: Math.round(t0 / 100) / 10, ranMs: Math.round(ranUs / 100) / 10, ended, data, crash: child.crash, peakBytes: Math.max(child.peakHeap, child.memoryUsed()), limitBytes: child.memoryLimit() };
  sys.runs.push(run);
  return run;
}

export function fireTemporal(sim: Simulator): BackgroundRun {
  const sys = sim.sys;
  const now = sim.timeS();
  sys.lastTemporalS = now;
  sys.momentFreeSinceStart = false;
  if (sys.temporal && "everyS" in sys.temporal) sys.nextTemporalS = now + sys.temporal.everyS;
  else {
    sys.temporal = null;
    sys.nextTemporalS = null;
  }
  const run = runBackground(sim);
  sim.armTemporal();
  return run;
}

export function runGlance(parent: Simulator, ms: number): GlanceRun {
  const child = parent.spawn("glance");
  child.start();
  child.runFor(ms);
  const screen = child.screenshot();
  if (!child.crash) child.stopApp();
  overLimit(child);
  forward(parent, child);
  return { screen, frames: child.frameCount, crash: child.crash, peakBytes: Math.max(child.peakHeap, child.memoryUsed()), limitBytes: child.memoryLimit() };
}
