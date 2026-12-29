import type { Canvas } from "../gfx/canvas.ts";
import type { MObj } from "../vm/values.ts";
import type { SignInMessage, SignInRequest } from "./sign-in.ts";
import type { CrashInfo, Simulator } from "./sim.ts";
import { zoneOffsetS } from "./watch.ts";

// An app runs as up to three processes on the watch, each its own VM with its
// own memory limit: the app on screen, its background service and its glance.
export type Process = "app" | "background" | "glance";

// What starts the background service: the ServiceDelegate method it calls, and the end of the Background functions' names.
export const SERVICE_EVENTS = {
  temporal: { calls: "onTemporalEvent", named: "TemporalEvent" },
  steps: { calls: "onSteps", named: "StepsEvent" },
  sleep: { calls: "onSleepTime", named: "SleepEvent" },
  wake: { calls: "onWakeTime", named: "WakeEvent" },
  activity: { calls: "onActivityCompleted", named: "ActivityCompletedEvent" },
  message: { calls: "onPhoneAppMessage", named: "PhoneAppMessageEvent" },
  goal: { calls: "onGoalReached", named: "GoalEvent" },
  signin: { calls: "onOAuthResponse", named: "OAuthResponseEvent" },
} as const;
// Application.GOAL_TYPE_*.
export const GOALS = { steps: 0, floors: 1, minutes: 2 } as const;
export type Goal = keyof typeof GOALS;
export type ServiceEventName = keyof typeof SERVICE_EVENTS;
export type ServiceEvent =
  | { name: "temporal" }
  | { name: "steps" | "sleep" | "wake" | "signin" }
  | { name: "activity"; sport: number; subSport: number }
  | { name: "message"; json: string }
  | { name: "goal"; goal: Goal };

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
  event: ServiceEventName;
  atMs: number;
  ranMs: number;
  ended: "exit" | "timeout" | "crash";
  data: unknown;
  crash: CrashInfo | null;
  peakBytes: number;
  limitBytes: number;
}

export interface SyncRun {
  atMs: number;
  ranMs: number;
  message: string | null;
  progress: number[];
  ended: "complete" | "failed" | "stopped" | "not needed" | "unfinished" | "crash";
  error: string | null;
}

// The app in sync mode, from getSyncDelegate() until notifySyncComplete().
export interface SyncState { delegate: MObj | null; progress: number[]; complete: { error: string | null } | null; needed: boolean; stopped: boolean }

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
  // Registered events besides the temporal one.
  registered: Exclude<ServiceEventName, "temporal" | "goal">[];
  goals: Goal[];
  // Events that have happened and whose service hasn't run yet.
  due: ServiceEvent[];
  // Messages from the phone app, as JSON, that nothing in the app has asked for yet.
  phoneMessages: string[];
  pendingData: { data: unknown } | null;
  // The sign-in the phone would be showing, and answers that nothing in the app has asked for yet.
  signIn: SignInRequest | null;
  signedIn: SignInMessage[];
  notifications: NotificationRec[];
  messages: NotificationMessage[];
  wakeRequests: { ms: number; text: string }[];
  published: Map<number, PublishedComplication>;
  runs: BackgroundRun[];
  syncs: SyncRun[];
  // How long into the next sync its user cancels it.
  stopSyncAfterMs: number | null;
  crashes: { process: Process | "sync"; crash: CrashInfo }[];
  onEvent?: (e: { ms: number; text: string }) => void;
  // True from an app start until the next temporal event runs.
  momentFreeSinceStart: boolean;
}

export function newAppSystem(): AppSystem {
  return { logBytes: 0, temporal: null, nextTemporalS: null, lastTemporalS: null, registration: 0, registered: [], goals: [], due: [], phoneMessages: [], pendingData: null, signIn: null, signedIn: [], notifications: [], messages: [], wakeRequests: [], published: new Map(), runs: [], syncs: [], stopSyncAfterMs: null, crashes: [], momentFreeSinceStart: false };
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

function forward(parent: Simulator, child: Simulator, process: Process | "sync" = child.process) {
  if (child.crash) parent.sys.crashes.push({ process, crash: child.crash });
  for (const w of child.warnings) if (w.kind !== "device") parent.warn(w.kind, `[${process}] ${w.text}`);
}

export function runBackground(parent: Simulator, event: ServiceEvent = { name: "temporal" }): BackgroundRun {
  const sys = parent.sys;
  const child = parent.spawn("background", event);
  const t0 = child.clock;
  const writes0 = child.storageWrites;
  child.start();
  child.runUntil(t0 + SERVICE_LIMIT_US, () => child.exited);
  overLimit(child);
  const ended = child.crash ? "crash" : child.backgroundExit ? "exit" : "timeout";
  if (ended === "timeout") parent.warn("background", "the service ran 30 s without calling Background.exit() and was stopped: the watch ends a service that long");
  forward(parent, child);
  const data = child.backgroundExit?.data ?? null;
  const handed = data === null ? null : { data };
  if (handed) sys.pendingData = handed;
  const ranUs = child.clock - t0;
  const changed = child.storageWrites > writes0;
  parent.storageWrites += child.storageWrites - writes0;
  if (!parent.exited && !parent.crash && parent.process === "app") {
    parent.schedule(parent.clock + ranUs, "background ended", () => parent.afterBackground(changed, handed));
  }
  const run: BackgroundRun = { event: event.name, atMs: Math.round(t0 / 100) / 10, ranMs: Math.round(ranUs / 100) / 10, ended, data, crash: child.crash, peakBytes: Math.max(child.peakHeap, child.memoryUsed()), limitBytes: child.memoryLimit() };
  sys.runs.push(run);
  return run;
}

function askedFor({ sys }: Simulator, event: Exclude<ServiceEvent, { name: "temporal" }>): boolean {
  return event.name === "goal" ? sys.goals.includes(event.goal) : sys.registered.includes(event.name);
}

// Something a script or the player makes happen, whether the app asked for it or not.
export function startService(sim: Simulator, event: ServiceEvent): BackgroundRun {
  if (event.name === "temporal") sim.sys.lastTemporalS = sim.timeS();
  else if (!askedFor(sim, event)) sim.warn("background", `the app hasn't called Background.registerFor${SERVICE_EVENTS[event.name].named}(${event.name === "goal" ? `Application.GOAL_TYPE_…) for ${event.goal}` : ")"}, so a watch wouldn't start its service for this`);
  return runBackground(sim, event);
}

// Something that happened on the watch. Only an app that registered for it hears.
export function serviceEvent(sim: Simulator, event: Exclude<ServiceEvent, { name: "temporal" }>) {
  if (sim.process !== "app" || !askedFor(sim, event)) return;
  sim.sys.due.push(event);
  if (sim.exited) runDue(sim);
  else sim.scheduleKind("service event", sim.now(), "service event", {});
}

export function runDue(sim: Simulator) {
  for (let event = sim.sys.due.shift(); event; event = sim.sys.due.shift()) runBackground(sim, event);
}

const LONGEST_SYNC_US = 600_000_000;

// The closed app's next launch, in sync mode. It runs to its end before anything else happens, as a service does.
export function runSync(parent: Simulator, message: string | null): SyncRun {
  const { sys } = parent, child = parent.spawn("sync"), t0 = child.clock, sync = child.sync!, stopAfterMs = sys.stopSyncAfterMs;
  sys.stopSyncAfterMs = null;
  parent.systemEvent(`sync started${message === null ? "" : `: "${message}"`}`);
  child.start();
  if (sync.needed && stopAfterMs !== null) child.scheduleKind("sync stopped", t0 + stopAfterMs * 1000, "sync stopped", {});
  if (sync.needed) child.runUntil(t0 + LONGEST_SYNC_US, () => child.exited || sync.complete !== null);
  if (!child.crash) child.stopApp();
  overLimit(child);
  forward(parent, child, "sync");
  parent.storageWrites += child.storageWrites;
  parent.propertyWrites += child.propertyWrites;
  parent.clock = child.clock;
  const error = sync.complete?.error ?? null;
  const ended = child.crash ? "crash" : !sync.needed ? "not needed" : !sync.complete ? "unfinished" : sync.stopped ? "stopped" : error === null ? "complete" : "failed";
  if (ended === "unfinished") parent.warn("sync", "the app never called Communications.notifySyncComplete(), so the watch wouldn't leave its sync screen. mj stops a sync after 10 minutes");
  const run: SyncRun = { atMs: Math.round(t0 / 100) / 10, ranMs: Math.round((child.clock - t0) / 100) / 10, message, progress: sync.progress, ended, error };
  sys.syncs.push(run);
  parent.systemEvent(syncText(run));
  return run;
}

export const syncText = ({ ended, error }: SyncRun): string => `sync ${ended}${error === null ? "" : `: ${error}`}`;

const DAY_S = 86_400;
const BEDTIMES = { sleep: "sleepTime", wake: "wakeTime" } as const;
type Bedtime = keyof typeof BEDTIMES;

// The next time the service is due by the clock: its temporal event, or the bedtime or wake time in the user's profile.
export function nextByClock(sim: Simulator): { name: "temporal" | Bedtime; atS: number } | null {
  const { sys, watch } = sim, nowS = sim.timeS(), localS = nowS + zoneOffsetS(watch.timezone, nowS);
  const due: { name: "temporal" | Bedtime; atS: number }[] = sys.nextTemporalS === null ? [] : [{ name: "temporal", atS: sys.nextTemporalS }];
  for (const name of ["sleep", "wake"] as const) {
    if (!sys.registered.includes(name)) continue;
    const untilS = (((watch.profile[BEDTIMES[name]]! - localS) % DAY_S) + DAY_S) % DAY_S;
    due.push({ name, atS: nowS + (untilS || DAY_S) });
  }
  return due.reduce<(typeof due)[number] | null>((first, next) => (first && first.atS <= next.atS ? first : next), null);
}

export function fireByClock(sim: Simulator, name: "temporal" | Bedtime) {
  if (name === "temporal") return void fireTemporal(sim);
  runBackground(sim, { name });
  sim.armClockEvents();
}

function fireTemporal(sim: Simulator): BackgroundRun {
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
  sim.armClockEvents();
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
