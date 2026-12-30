import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { Debugger, pathCondition, render, resolvePath, type TimelineEntry } from "./sim/debug.ts";
import { Canvas } from "./gfx/canvas.ts";
import { blit, Raster, sideBySide } from "./gfx/raster.ts";
import { fontFor } from "./toybox/graphics.ts";
import { answerNotification, launchFromNotification } from "./toybox/background.ts";
import { actOn, type SimAction } from "./sim/act.ts";
import { type AppSystem, type Goal, GOALS, type PublishedComplication, readable, runGlance, SERVICE_EVENTS, type BackgroundRun, type ServiceEvent } from "./sim/processes.ts";
import { valuesIn } from "./sim/sign-in.ts";
import { jsonToValue, Simulator, valueToJson, type SimOptions } from "./sim/sim.ts";
import { savesFieldsOf, Snapshots, type Snapshot } from "./sim/snapshot.ts";
import { parseMotion } from "./sim/motion-file.ts";
import type { FrameTrace } from "./sim/frame-trace.ts";
import { watchJson, type WatchState } from "./sim/watch.ts";
import { detectFindings, type Finding } from "./sim/findings.ts";
import { burnIn } from "./sim/burnin.ts";
import { Overdraw } from "./sim/overdraw.ts";
import { isReleaseBuild, parsePrg } from "./prg/reader.ts";
import type { Value } from "./vm/values.ts";
import type { Assumption } from "./sim/assume.ts";

export interface StepResult {
  step: string;
  output?: unknown;
}

declare const SESSION_SNAPSHOT: unique symbol;

export interface SessionSnapshot {
  readonly [SESSION_SNAPSHOT]: true;
}

export interface SnapshotOptions {
  compress?: boolean;
}

interface SnapshotEntry {
  owner: Session;
  snapshot: Snapshot | null;
  opts: Map<Session, Pick<SimOptions, "deviceId" | "ciq" | "logFile">>;
}

const sessionSnapshots = new WeakMap<SessionSnapshot, SnapshotEntry>();

// A run, as the launch state plus the steps run since launch or the last
// relaunch. The simulator is deterministic, so replaying the steps on a fresh
// launch with the same storage gives the same run.
export interface Checkpoint {
  app: string;
  build?: string;
  device: string;
  ciq?: string;
  logFile?: boolean;
  storageAtLaunch: Record<string, unknown>;
  steps: string[];
  epochS?: number;
  phoneOff?: true;
  settings?: RunSettings;
  carried?: CarriedOverRelaunch;
}

interface CarriedOverRelaunch {
  watch: Omit<WatchState, "complications" | "scheduledTimes"> & { complications: [number, string][]; scheduledTimes?: WatchState["scheduledTimes"] };
  system: Omit<AppSystem, "published" | "onEvent"> & { published: [number, PublishedComplication][] };
  notification?: { data: unknown };
  motion?: { gyro: Xyz; mag: Xyz };
}
type Xyz = [number, number, number];

function carriedBy({ watch, sensor, sys: { onEvent: _, ...system } }: Simulator, notification?: { data: unknown }): CarriedOverRelaunch {
  return structuredClone({ watch: { ...watch, complications: [...watch.complications] }, system: { ...system, published: [...system.published] }, motion: { gyro: sensor.gyro.at(-1)!.xyz, mag: sensor.mag.at(-1)!.xyz }, ...(notification && { notification: { data: notification.data } }) });
}

function carryInto(sim: Simulator, carried: CarriedOverRelaunch) {
  const { watch, system, notification, motion } = structuredClone(carried);
  const scheduledTimes = watch.scheduledTimes ?? { upcomingSleepTime: watch.profile.sleepTime!, upcomingWakeTime: watch.profile.wakeTime! };
  sim.watch = { ...watch, scheduledTimes, complications: new Map(watch.complications) };
  Object.assign(sim.sys, system, { published: new Map(system.published) });
  if (motion) for (const name of ["gyro", "mag"] as const) sim.setReading(name, motion[name]);
  if (notification) launchFromNotification(sim, notification.data);
}

type RunSettings = Record<string, string | boolean>;

// The options a replay depends on besides device, firmware and storage. A phone
// link's routes come from a file, so the checkpoint keeps a hash, not the routes.
function runSettings(o: SimOptions): RunSettings {
  const link = (p: SimOptions["phone"]) => p && createHash("sha256").update(JSON.stringify({ routes: p.routes, live: p.live, allowHttp: p.allowHttp, oauth: p.oauth })).digest("hex").slice(0, 12);
  const phone = link(o.phone), lte = link(o.lte), boost = process.env.MJ_BOOST?.trim();
  return {
    ...(o.wallClock && { wallClock: true }),
    ...(o.watch?.length && { state: o.watch.map(([k, v]) => `${k}=${v}`).join(";") }),
    ...(phone && { phone }),
    ...(lte && { lte }),
    ...(o.mic && { mic: resolve(o.mic) }),
    ...(o.activityFile && { activity: resolve(o.activityFile) }),
    ...(o.bleFile && { ble: resolve(o.bleFile) }),
    ...(o.assume?.length && { assume: o.assume.map((a) => `${a.fn}=${a.us}us`).join(",") }),
    ...(boost && { boost }),
  };
}

// Steps that change the simulation and so go in the journal. The rest only
// look (shot, perf, inspect...) or set up debugging.
const JOURNALED = new Set(["wait", "suspend", "press", "type", "phone", "message", "hold", "tap", "swipe", "drag", "tilt", "heading", "gyro", "mag", "state", "replay", "frames", "until", "select", "call", "set", "background", "close", "notification", "sleep", "wake", "timer", "burnin", "glance", "sync", "signin"]);
const RESTORABLE = new Set([...JOURNALED].filter((s) => s !== "replay").concat("storage"));
const SUITE_SAFE = new Set([...RESTORABLE].filter((s) => s !== "glance").concat("relaunch", "open", "expect", "menu", "log", "perf", "inspect", "watch", "notifications", "settings"));
const MOST_WORDS: Record<string, number> = {
  wait: 1, suspend: 1, phone: 1, press: 2, hold: 2, tap: 2, swipe: 1, tilt: 3, heading: 1, gyro: 3, mag: 3, frames: 2, sheet: 2, overdraw: 2, sleep: 0, wake: 0,
  timer: 1, burnin: 1, sync: 2, glance: 2, close: 0, open: 1, notifications: 0, menu: 0, relaunch: 1, perf: 1, log: 0,
};
const AFTER_CRASH = new Set(["relaunch", "open", "restore", "checkpoint", "inspect", "timeline", "expect", "sheet", "notifications"]);

const isJsonFile = (text: string) => /^[^{["]\S*\.json$/i.test(text);
const readsAFile = (cmd: string, rest: string[]) =>
  (cmd === "state" && rest[0]?.startsWith("history.") && /\.(csv|txt)$/i.test(rest.slice(1).join(" ").trim())) || (cmd === "message" && isJsonFile(rest.join(" ")));

export function assertSuiteSafeSteps(script: string, where: string): void {
  for (const raw of splitSteps(script)) {
    const trimmed = raw.replace(/^\d+:\s*/, "");
    const [cmd = "", ...rest] = trimmed.split(/\s+/);
    if (!SUITE_SAFE.has(cmd)) throw new Error(`${where}: step "${cmd}" isn't allowed in a suite script (no file I/O)`);
    if (readsAFile(cmd, rest)) {
      throw new Error(`${where}: reading a file isn't allowed in a suite script`);
    }
  }
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
const crashText = (c: Simulator["crash"]) => (c ? `${c.kind}: ${c.detail}` : null);

// What a `background` step names: steps, sleep, wake, activity [sport [subSport]] or message JSON.
function serviceEventOf(step: string): ServiceEvent {
  const [name, ...rest] = step.split(/\s+/);
  if (name === "message") {
    const json = step.slice(name.length).trim();
    try { JSON.parse(json); } catch { throw new Error('background message: expected JSON, such as background message {"do":"list"}'); }
    return { name, json };
  }
  if (name === "activity") {
    const [sport = 0, subSport = 0, ...extra] = rest.map(Number);
    if (extra.length || ![sport, subSport].every((n) => Number.isInteger(n) && n >= 0)) throw new Error("background activity: expected at most two numbers, the Activity.SPORT_* and SUB_SPORT_* values");
    return { name, sport, subSport };
  }
  if (name === "goal") {
    const goal = (Object.keys(GOALS) as Goal[]).find((g) => g === rest[0]);
    if (!goal || rest.length > 1) throw new Error(`background goal: expected ${Object.keys(GOALS).join(", ")}, such as background goal steps`);
    return { name, goal };
  }
  if ((name !== "temporal" && name !== "steps" && name !== "sleep" && name !== "wake" && name !== "signin") || rest.length) throw new Error(`background: expected one of ${Object.keys(SERVICE_EVENTS).join(", ")}, got "${step}"`);
  return { name };
}

function backgroundReport(run: BackgroundRun, notifications: number) {
  return {
    ended: run.ended === "exit" ? "Background.exit" : run.ended === "timeout" ? "stopped at the 30 s limit" : "crashed",
    ranMs: run.ranMs,
    data: readable(run.data),
    memory: `${kb(run.peakBytes)} of ${kb(run.limitBytes)}`,
    notifications,
    ...(run.crash && { crash: crashText(run.crash), stack: run.crash.stack }),
  };
}

const storageJson = (m: Map<string, Value>) => Object.fromEntries([...m].map(([k, v]) => [k, valueToJson(v)]));

export function writeTimeline(path: string, entries: TimelineEntry[]) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, entries.map((e) => JSON.stringify(e) + "\n").join(""));
}

export class StepError extends Error {
  constructor(
    public step: string,
    public override cause: unknown,
    public results: StepResult[],
  ) {
    super(`step "${step}" failed: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
}

// Steps are separated by newlines and by ';' outside "double quotes", so a
// string argument can hold a ';'. A step starting with # is a comment.
export function splitSteps(script: string): string[] {
  const steps: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < script.length; i++) {
    const c = script[i]!;
    if (quoted && c === "\\") {
      cur += c + (script[++i] ?? "");
      continue;
    }
    if (c === '"' && script[i - 1] !== "\\" && !cur.trimStart().startsWith("#")) quoted = !quoted;
    if (!quoted && (c === ";" || c === "\n")) {
      steps.push(cur);
      cur = "";
    } else cur += c;
  }
  if (quoted) throw new Error(`a " is never closed in the script, in the step that starts: ${cur.trim().split("\n")[0]} (write \\" for a quote mark on its own)`);
  steps.push(cur);
  return steps.map((s) => s.trim()).filter((s) => s && !s.startsWith("#"));
}

export function parseDuration(s: string): number {
  const m = /^(-?(?:\d+\.?\d*|\.\d+))\s*(ms|s|m|h)?$/.exec(s.trim());
  if (!m) throw new Error(`bad duration "${s}"`);
  const v = Number(m[1]);
  return m[2] === "h" ? v * 3_600_000 : m[2] === "m" ? v * 60_000 : m[2] === "s" ? v * 1000 : v;
}

export function parseClock(s: string): number {
  const m = /^(\d+):([0-5]\d(?:\.\d+)?)$/.exec(s.trim());
  return m ? (Number(m[1]) * 60 + Number(m[2])) * 1000 : stepDuration(s);
}

function stepDuration(s: string): number {
  const ms = parseDuration(s);
  if (ms < 0) throw new Error(`bad duration "${s}": watch time only runs forward`);
  return ms;
}

function stepNumber(s: string | undefined, what: string): number {
  const v = s === undefined || s.trim() === "" ? NaN : Number(s);
  if (!Number.isFinite(v)) throw new Error(`expected a number for ${what}, got ${s === undefined ? "nothing" : `"${s}"`}`);
  return v;
}

export function parseAssumptions(spec: string | Record<string, string>): Assumption[] {
  const pairs = typeof spec === "string"
    ? spec.split(",").map((p) => p.trim()).filter(Boolean).map((p) => {
      const eq = p.lastIndexOf("=");
      if (eq <= 0) throw new Error(`--assume takes Fn=TIME, such as RayView.cast=1ms (got "${p}")`);
      return [p.slice(0, eq).trim(), p.slice(eq + 1).trim()] as const;
    })
    : Object.entries(spec);
  if (!pairs.length) throw new Error("--assume takes Fn=TIME, such as RayView.cast=1ms");
  const seen = new Set<string>();
  return pairs.map(([fn, time]) => {
    if (seen.has(fn)) throw new Error(`--assume names ${fn} twice`);
    seen.add(fn);
    const ms = parseDuration(time);
    if (!(ms >= 0) || !Number.isFinite(ms)) throw new Error(`--assume ${fn}: a call takes a watch duration of 0 or more, such as 1ms (got "${time}")`);
    return { fn, us: ms * 1000 };
  });
}

export class Session {
  sim: Simulator;
  logCursor = 0;
  shots: string[] = [];
  private shotImages: { name: string; image: Canvas }[] = [];
  private launchEpochS?: number;
  private launchedPhoneOff = false;
  private carried?: CarriedOverRelaunch;
  private priorWatchMs = 0;
  clockSetTo?: string;
  launches = 1;
  whyNoRelaunch?: string;
  debug: Debugger | null = null;
  onEntry?: (e: TimelineEntry) => void; // passed to the debugger when it is made
  journal: string[] = []; // state-changing steps since launch or relaunch
  private launchStorage: Record<string, unknown>;
  private checkpoints = new Map<string, Checkpoint>();
  private snapshots?: Snapshots;
  private liveSnapshots = 0;
  private replayAs: string | null = null; // what step() journals for the step running
  peers: Session[] = [];
  private soloShot = false;
  constructor(
    public prgPath: string,
    private opts: SimOptions = {},
    running?: Simulator,
  ) {
    this.sim = running ?? this.newSim();
    this.opts = { ...this.opts, system: this.sim.sys };
    this.launchStorage = storageJson(this.sim.storage);
  }

  private newSim(): Simulator {
    return new Simulator(new Uint8Array(readFileSync(this.prgPath)), { prgPath: this.prgPath, ...this.opts });
  }

  // The timeline, watches and breakpoints, made on first use.
  debugger(): Debugger {
    if (!this.debug) {
      this.debug = new Debugger();
      this.debug.onEntry = this.onEntry;
      this.debug.attach(this.sim);
    }
    return this.debug;
  }

  findings(): { frames: number; found: Finding[] } | undefined {
    const ledger = this.sim.perfTrace;
    if (!ledger) return undefined;
    const view = ledger.view({ run: this.sim.traceRun });
    return { frames: view.frames.length, found: detectFindings(view, this.sim.profile) };
  }

  trace(frame: FrameTrace | undefined) {
    this.opts = { ...this.opts, frameTrace: frame };
    this.sim.setTrace(frame);
  }

  totalWatchMs(): number {
    return this.priorWatchMs + this.sim.clock / 1000;
  }

  // Quit (or after a crash) and open the app again, keeping
  // Application.Storage, like reopening it on the watch.
  relaunch(fromNotification?: { data: unknown }) {
    if (this.whyNoRelaunch) throw new Error(this.whyNoRelaunch);
    const old = this.sim;
    if (!old.crash && !old.exited) old.stopApp();
    this.priorWatchMs += old.clock / 1000;
    this.sim = this.newSim();
    // The watch's clock goes on while the app is closed; under --wall-clock the new launch reads the real time itself.
    if (!this.opts.wallClock) this.sim.epochS = this.launchEpochS = old.epochS + old.clock / 1e6;
    this.launchedPhoneOff = this.sim.phone !== null && old.phone === null;
    if (this.launchedPhoneOff) this.sim.setPhone(false);
    this.sim.storage = new Map(old.storage);
    this.sim.watch = old.watch;
    for (const name of ["gyro", "mag"] as const) this.sim.setReading(name, old.sensor[name].at(-1)!.xyz);
    this.sim.reportedWarnings = old.reportedWarnings.slice();
    this.sim.onPrint = old.onPrint;
    this.sim.onTransmit = old.onTransmit;
    this.sim.onWeb = old.onWeb;
    this.sim.onActivitySaved = old.onActivitySaved;
    this.debug?.attach(this.sim);
    this.launchStorage = storageJson(this.sim.storage);
    this.journal = [];
    this.logCursor = 0;
    this.launches++;
    if (fromNotification) launchFromNotification(this.sim, fromNotification.data);
    this.carried = carriedBy(this.sim, fromNotification);
    this.sim.start();
  }

  private mustRunAlone(what: string) {
    if (this.sim.group) throw new Error(`${what} doesn't work in a run with --peer watches`);
  }

  private restoring = false;
  record?: (action: SimAction) => unknown;

  private act(...action: SimAction): unknown {
    return this.record ? this.record(action) : actOn(this.sim, action, !this.restoring);
  }

  private get build() { return createHash("sha256").update(this.sim.prg.bytes).digest("hex").slice(0, 16); }

  snapshot(options?: SnapshotOptions): SessionSnapshot {
    if (this.sim.group && this.sim.group[0] !== this.sim) throw new Error("snapshot: take it on watch 1");
    const sessions = [this, ...this.peers];
    if (sessions.some((s) => s.debug || s.sim.debug)) throw new Error("snapshot: cannot snapshot a session with a debugger attached (breakpoints, watches, or timeline)");
    this.snapshots ??= new Snapshots(false);
    const snapshot = this.snapshots.take([this], options?.compress ?? false);
    const opts = new Map(sessions.map((s) => [s, { deviceId: s.opts.deviceId, ciq: s.opts.ciq, logFile: s.opts.logFile }]));
    const handle = Object.freeze({}) as SessionSnapshot;
    sessionSnapshots.set(handle, { owner: this, snapshot, opts });
    this.liveSnapshots++;
    return handle;
  }

  restoreSnapshot(snapshot: SessionSnapshot): void {
    const entry = sessionSnapshots.get(snapshot);
    if (!entry) throw new Error("restoreSnapshot: not a snapshot from Session.snapshot()");
    if (entry.owner !== this) throw new Error("restoreSnapshot: this snapshot belongs to another Session");
    if (!entry.snapshot) throw new Error("restoreSnapshot: this snapshot was already dropped");
    if ([this, ...this.peers].some((s) => s.debug || s.sim.debug)) throw new Error("restoreSnapshot: cannot restore a snapshot while a debugger is attached (breakpoints, watches, or timeline)");
    this.snapshots!.restore(entry.snapshot);
    for (const s of [this, ...this.peers]) {
      const saved = entry.opts.get(s);
      if (saved) s.opts = { ...s.opts, ...saved, system: s.sim.sys };
      else if (s.opts.system !== s.sim.sys) s.opts = { ...s.opts, system: s.sim.sys };
    }
  }

  dropSnapshot(snapshot: SessionSnapshot): void {
    const entry = sessionSnapshots.get(snapshot);
    if (!entry) throw new Error("dropSnapshot: not a snapshot from Session.snapshot()");
    if (entry.owner !== this) throw new Error("dropSnapshot: this snapshot belongs to another Session");
    if (!entry.snapshot) return;
    const held = entry.snapshot;
    entry.snapshot = null;
    this.snapshots!.drop(held);
    if (--this.liveSnapshots === 0) this.snapshots = undefined;
  }

  get snapshotBytes(): number {
    return this.snapshots?.bytes ?? 0;
  }

  checkpoint(): Checkpoint {
    const bad = this.journal.find((st) => {
      const [cmd = "", ...rest] = st.split(/\s+/);
      return !RESTORABLE.has(cmd) || readsAFile(cmd, rest);
    });
    if (bad !== undefined) throw new Error(`checkpoint: cannot checkpoint a run containing file-backed step ${JSON.stringify(bad)}`);
    return { app: this.prgPath, build: this.build, device: this.sim.profile.id, ciq: this.opts.ciq, logFile: this.opts.logFile, storageAtLaunch: this.launchStorage, steps: this.journal.slice(), ...(this.launchEpochS !== undefined && { epochS: this.launchEpochS }), ...(this.launchedPhoneOff && { phoneOff: true as const }), settings: runSettings(this.opts), ...(this.carried && { carried: this.carried }) };
  }

  restore(cp: Checkpoint) {
    if (this.whyNoRelaunch) throw new Error(this.whyNoRelaunch);
    if (basename(cp.app) !== basename(this.prgPath)) throw new Error(`restore: the checkpoint is for ${basename(cp.app)}, this session runs ${basename(this.prgPath)}`);
    const bad = cp.steps.find((st) => {
      if (typeof st !== "string") return true;
      const [cmd = "", ...rest] = st.split(/\s+/);
      return !RESTORABLE.has(cmd) || readsAFile(cmd, rest);
    });
    if (bad !== undefined) throw new Error(`restore: the checkpoint has a step a checkpoint never records: ${JSON.stringify(bad)}`);
    if (cp.settings) {
      const now = runSettings(this.opts);
      const differ = [...new Set([...Object.keys(cp.settings), ...Object.keys(now)])].filter((k) => cp.settings![k] !== now[k]);
      if (differ.length) throw new Error(`restore: the checkpoint ran with other ${differ.join(", ")} (checkpoint ${JSON.stringify(cp.settings)}, this session ${JSON.stringify(now)}): start a session with the same options`);
    }
    const { onPrint, onTransmit, onWeb, onActivitySaved } = this.sim;
    const onEvent = this.sim.sys.onEvent;
    this.opts = { ...this.opts, deviceId: cp.device, ciq: cp.ciq, logFile: cp.logFile, system: undefined };
    this.sim = this.newSim();
    this.sim.sys.onEvent = onEvent;
    this.opts = { ...this.opts, system: this.sim.sys };
    this.launchEpochS = cp.epochS;
    if (cp.epochS !== undefined) this.sim.epochS = cp.epochS;
    this.launchedPhoneOff = cp.phoneOff === true;
    if (this.launchedPhoneOff) this.sim.setPhone(false);
    this.sim.storage = new Map(Object.entries(cp.storageAtLaunch).map(([k, v]) => [k, jsonToValue(v)]));
    this.launchStorage = cp.storageAtLaunch;
    this.carried = cp.carried;
    if (cp.carried) carryInto(this.sim, cp.carried);
    else if (cp.epochS !== undefined) this.sim.warn("checkpoint", "this checkpoint is from an older mj, which left out the watch state set before its relaunch (battery, notifications, background events): the restored run can differ. Make the checkpoint again to fix it");
    if (cp.build === undefined) this.sim.warn("checkpoint", "this checkpoint doesn't say which build made it, so mj can't tell whether the app has changed since");
    else if (cp.build !== this.build) this.sim.warn("checkpoint", "the app has changed since this checkpoint: its steps were played again on this build and can lead somewhere else");
    this.journal = [];
    // The timeline starts over and records the replay, so afterwards it
    // shows the restored run (not the one before restore) and breakpoint
    // hits count from launch. Nothing is echoed while it replays.
    const d = this.debug;
    const echo = d?.onEntry;
    if (d) {
      d.reset();
      d.onEntry = undefined;
      d.attach(this.sim);
    }
    this.restoring = true;
    try {
      this.sim.start();
      for (const s of cp.steps) this.step(s);
    } finally {
      this.restoring = false;
      this.sim.onPrint = onPrint;
      this.sim.onTransmit = onTransmit;
      this.sim.onWeb = onWeb;
      this.sim.onActivitySaved = onActivitySaved;
      if (d) d.onEntry = echo;
    }
    this.logCursor = this.sim.log.length;
    this.launches++;
  }

  private findCheckpoint(ref: string): Checkpoint {
    const saved = this.checkpoints.get(ref);
    if (saved) return saved;
    if (!existsSync(ref)) throw new Error(`restore: no checkpoint "${ref}" (names: ${[...this.checkpoints.keys()].join(", ") || "none"}) and no such file`);
    const cp = JSON.parse(readFileSync(ref, "utf8")) as Checkpoint;
    if (typeof cp.app !== "string" || typeof cp.device !== "string" || !Array.isArray(cp.steps) || typeof cp.storageAtLaunch !== "object" || (cp.carried && !(Array.isArray(cp.carried.watch?.complications) && Array.isArray(cp.carried.system?.published)))) throw new Error(`restore: ${ref} is not a checkpoint file`);
    return cp;
  }

  static resolvePrg(target: string, release = false): string {
    const p = resolve(target);
    if (existsSync(p) && statSync(p).isFile()) return p;
    const prgs = [join(p, "bin"), ...(release ? [join(p, "bin", "release")] : [])]
      .filter((dir) => existsSync(dir))
      .flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith(".prg")).map((f) => join(dir, f)))
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    const newest = release ? prgs.find((prg) => isReleaseBuild(parsePrg(readFileSync(prg)))) : prgs[0];
    if (newest) return newest;
    throw new Error(`no ${release ? "release " : ""}.prg at ${target} (build it first: mj build ${target}${release ? " --release" : ""})`);
  }

  start() {
    this.act("start");
    this.sim.finishExit();
    for (const p of this.peers) p.start();
    return this;
  }

  // Another watch in this run, sharing its ANT radio and running in lockstep
  // with it. Steps reach it as "2: press enter"; add peers before start().
  addPeer(prgPath: string): Session {
    const { system: _system, frameTrace: _trace, perfTrace: _perf, ...opts } = this.opts;
    const peer = new Session(prgPath, { ...opts, storageFile: undefined, ...(opts.storageFile && { storage: storageJson(this.sim.storage) }) });
    const group = this.sim.group ?? [this.sim];
    group.push(peer.sim);
    for (const sim of group) sim.group = group;
    peer.sim.air = this.sim.air;
    this.peers.push(peer);
    return peer;
  }

  groupScreenshot(): Canvas {
    const shots = [this.sim.screenshot(), ...this.peers.map((p) => p.sim.screenshot())];
    return sideBySide(shots);
  }

  newLog() {
    const l = this.sim.log.slice(this.logCursor);
    this.logCursor = this.sim.log.length;
    return l;
  }

  status() {
    const s = this.sim;
    return {
      watchMs: Math.round(s.clock / 100) / 10,
      frames: s.frameCount,
      crashed: s.crash,
      exited: s.exited,
      views: s.views.map((v) => v.view.cls.name),
      menu: s.menuState(),
      timers: s.timers.length,
    };
  }

  shot(path: string, image = this.sim.screenshot()) {
    mkdirSync(dirname(resolve(path)), { recursive: true });
    writeFileSync(path, image.toPNG());
    this.shots.push(resolve(path));
    this.shotImages.push({ name: basename(path).replace(/\.png$/i, ""), image });
    return resolve(path);
  }

  sheet(path: string, columns?: number) {
    const shots = this.shotImages;
    if (!shots.length) throw new Error("sheet: no screenshots yet (take some with shot)");
    const font = fontFor(this.sim, 0);
    const gap = 12, caption = font.height + 8;
    const cols = Math.max(1, Math.min(columns ?? 4, shots.length));
    const tileW = Math.max(...shots.map((s) => s.image.w)), tileH = Math.max(...shots.map((s) => s.image.h));
    const out = new Canvas(gap + cols * (tileW + gap), gap + Math.ceil(shots.length / cols) * (tileH + caption + gap), false);
    out.px.fill(0xff202020);
    const r = new Raster(out);
    shots.forEach((s, i) => {
      const x = gap + (i % cols) * (tileW + gap), y = gap + Math.floor(i / cols) * (tileH + caption + gap);
      r.fillRect(x, y, tileW, tileH, { color: 0xff000000 });
      blit(r, s.image, x + Math.round((tileW - s.image.w) / 2), y + Math.round((tileH - s.image.h) / 2));
      let name = s.name;
      while (name.length > 1 && font.width(name) > tileW) name = name.slice(0, -1);
      font.draw(r, x + Math.round((tileW - font.width(name)) / 2), y + tileH + 4, name, 0xffd0d0d0);
    });
    mkdirSync(dirname(resolve(path)), { recursive: true });
    writeFileSync(path, out.toPNG());
    return { path: resolve(path), shots: shots.length };
  }

  private expect(rest: string): unknown {
    const sim = this.sim;
    const m = /^(no\s+)?(?:(log|storage|notification|complication|warning)\s+)?\/(.*)\/$/.exec(rest);
    if (m) {
      const re = new RegExp(m[3]!);
      const what = m[2] ?? "log";
      const lines =
        what === "log" ? sim.log.map((l) => l.text)
        : what === "storage" ? [...sim.storage].map(([k, v]) => `${k}=${sim.vm.str(v)}`)
        : what === "complication" ? [...sim.sys.published].map(([id, { value }]) => `${id}: ${readable(value)}`)
        : what === "warning" ? sim.warnings.map((w) => `[${w.kind}] ${w.text}`)
        : sim.sys.notifications.map((n) => `${n.title}: ${n.subTitle}${n.body ? ` / ${n.body}` : ""}`);
      const hit = lines.find((l) => re.test(l));
      if (m[1] ? hit !== undefined : hit === undefined) {
        const shown = lines.slice(-8).map((l) => `\n    ${l}`).join("");
        throw new Error(m[1] ? `a ${what} line matches /${m[3]}/: ${hit}` : `no ${what} line matches /${m[3]}/${lines.length ? `; the last ${Math.min(8, lines.length)} of ${lines.length}:${shown}` : ` (there are none)`}`);
      }
      return { ok: true, ...(hit !== undefined && { line: hit }) };
    }
    const cond = pathCondition(sim, rest);
    const path = /^(\S+?)\s*(==|!=|<=|>=|<|>)/.exec(rest)?.[1];
    if (!cond || !path) throw new Error(`expected PATH OP VALUE (view.mScore == 3), /regex/ for a log line, or [no] log|storage|notification|complication|warning /regex/; got "${rest}"`);
    if (!cond()) {
      let actual: string;
      try {
        actual = render(sim.vm, resolvePath(sim, path), 1);
      } catch (e) {
        actual = `unreadable (${(e as Error).message})`;
      }
      throw new Error(`${rest} is false: ${path} is ${actual}`);
    }
    return { ok: true };
  }

  run(script: string): StepResult[] {
    const out: StepResult[] = [];
    for (const step of splitSteps(script)) {
      if (this.sim.crash && !AFTER_CRASH.has(step.split(/\s+/)[0]!)) continue;
      try {
        out.push({ step, output: this.step(step) });
      } catch (e) {
        throw new StepError(step, e, out);
      }
    }
    return out;
  }

  step(step: string): unknown {
    const to = /^(\d+):\s*(.*)$/s.exec(step);
    if (to) {
      const n = Number(to[1]);
      if (n === 1) {
        this.soloShot = true;
        try {
          return this.step(to[2]!);
        } finally {
          this.soloShot = false;
        }
      }
      const peer = this.peers[n - 2];
      if (!peer) throw new Error(`${step}: this run has no watch ${n} (it has ${1 + this.peers.length}; add one with --peer)`);
      return peer.step(to[2]!);
    }
    const [cmd, duration] = step.split(/\s+/) as [string, string?];
    this.replayAs = JOURNALED.has(cmd) ? step : cmd === "overdraw" ? `wait ${duration ?? "1s"}` : null;
    const out = this.exec(step);
    this.sim.finishExit();
    if (this.replayAs) this.journal.push(this.replayAs);
    this.replayAs = null;
    return out;
  }

  private exec(step: string): unknown {
    const sim = this.sim;
    const [cmd, ...a] = step.split(/\s+/);
    const rest = step.slice(cmd!.length).trim();
    const most = cmd === "storage" ? (a[0] === "set" ? undefined : a[0] === "delete" ? 2 : 1) : MOST_WORDS[cmd!];
    const extra = a.slice(most ?? a.length);
    if (extra.length) throw new Error(`${cmd}: doesn't take "${extra.join(" ")}" (in the step "${step}")`);
    switch (cmd) {
      case "wait":
        sim.runFor(stepDuration(a[0] ?? "1s"));
        return null;
      case "suspend": {
        const ms = stepDuration(a[0] ?? "5s");
        this.act("cover");
        sim.runFor(ms);
        this.act("uncover");
        sim.runFor(100);
        return { hiddenMs: ms };
      }
      case "phone": {
        if (a[0] !== "on" && a[0] !== "off") throw new Error("phone: expected on or off");
        return { phone: sim.setPhone(a[0] === "on") };
      }
      case "message": {
        if (!rest) throw new Error("message: expected a .json file, or JSON such as message {\"do\":\"list\"}");
        const text = isJsonFile(rest) ? readFileSync(rest, "utf8") : rest;
        const before = sim.sys.notifications.length, run = this.act("message", text) as BackgroundRun | null;
        return { bytes: text.length, ...(run ? { service: backgroundReport(run, sim.sys.notifications.length - before) } : sim.exited && { waiting: sim.sys.phoneMessages.length }) };
      }
      case "signin": {
        const { signIn } = sim.sys;
        if (!signIn) throw new Error("signin: the app hasn't asked for a sign-in (makeOAuthRequest)");
        if (!rest) return { open: signIn.url, endsOn: signIn.resultUrl, needs: signIn.keys.map(([name]) => name) };
        const values = valuesIn(rest, signIn);
        this.act("signin", values);
        return { gave: Object.keys(values), ...(sim.sys.signedIn.length && { waiting: sim.sys.signedIn.length }) };
      }
      case "type":
        this.act("type", a.join(" ").replace(/^"(.*)"$/, "$1"));
        sim.runFor(150);
        return null;
      case "press": {
        this.act("hold", a[0]!, a[1] ? stepDuration(a[1]) : 100);
        sim.runFor((a[1] ? stepDuration(a[1]) : 100) + 50);
        return null;
      }
      case "hold": {
        const ms = stepDuration(a[1] ?? "1s");
        this.act("hold", a[0]!, ms);
        sim.runFor(ms + 50);
        return null;
      }
      case "tap":
        this.act("tap", stepNumber(a[0], "tap x"), stepNumber(a[1], "tap y"));
        sim.runFor(50);
        return null;
      case "swipe":
        this.act("swipe", a[0] as "up");
        sim.runFor(100);
        return null;
      case "drag": {
        const ms = a.length % 2 === 1 ? stepDuration(a.at(-1)!) : 300;
        const points: [number, number][] = [];
        for (let i = 0; i + 1 < a.length; i += 2) points.push([stepNumber(a[i], "drag x"), stepNumber(a[i + 1], "drag y")]);
        if (points.length < 2) throw new Error(`drag needs at least two x y points: drag ${a.join(" ")}`);
        this.act("drag", points, ms);
        sim.runFor(ms + 50);
        return null;
      }
      case "tilt":
        this.act("tilt", stepNumber(a[0], "tilt x"), stepNumber(a[1], "tilt y"), stepNumber(a[2] ?? "-1000", "tilt z"));
        return null;
      case "heading":
        this.act("heading", stepNumber(a[0], "heading"));
        return null;
      case "gyro":
      case "mag":
        this.act(cmd, stepNumber(a[0], `${cmd} x`), stepNumber(a[1], `${cmd} y`), stepNumber(a[2], `${cmd} z`));
        return null;
      case "state": {
        if (!a[0]) return watchJson(sim);
        const value = rest.slice(a[0].length).trim();
        if (!value) throw new Error(`state ${a[0]}: expected a value (docs/scripting.md "Watch state" lists the keys)`);
        const changed = this.act("state", a[0], value);
        if (a[0] === "time") this.clockSetTo = value;
        return changed;
      }
      case "replay":
        if (!rest) throw new Error("replay: expected <file.csv|file.json>");
        sim.sensor.replay = parseMotion(readFileSync(rest, "utf8"));
        return { samples: sim.sensor.replay?.length ?? 0 };
      case "frames": {
        const target = sim.frameCount + stepNumber(a[0] ?? "1", "frames");
        sim.runUntil(sim.clock + stepDuration(a[1] ?? "10s") * 1000, () => sim.frameCount >= target);
        return { frames: sim.frameCount };
      }
      case "until": {
        if (a[0] === "break") {
          const d = this.debugger();
          if (!d.hasBreaks()) throw new Error("until break: no breakpoints (set one with break File.mc:42)");
          const ms = stepDuration(a[1] ?? "10s");
          const n0 = d.hits;
          d.firstHit = null;
          sim.runUntil(sim.clock + ms * 1000, () => d.hits > n0);
          const e = d.firstHit as TimelineEntry | null; // set by the run above
          // A replay runs without breakpoints: stop it at the same event.
          this.replayAs = e ? `until tick ${sim.ticks} ${ms}ms` : `wait ${ms}ms`;
          return e ?? { hit: false };
        }
        if (a[0] === "tick") {
          const n = stepNumber(a[1], "until tick");
          sim.runUntil(sim.clock + stepDuration(a[2] ?? "10s") * 1000, () => sim.ticks >= n);
          return null;
        }
        const cond = !rest.startsWith("/") && /^\S+\s*(==|!=|<=|>=|<|>)/.test(rest) ? pathCondition(sim, rest.replace(/\s+\d+(?:\.\d+)?(?:ms|s)$/, "")) : null;
        if (cond) {
          const timeout = /\s(\d+(?:\.\d+)?(?:ms|s))$/.exec(rest)?.[1] ?? "10s";
          const t0 = sim.clock;
          sim.runUntil(sim.clock + stepDuration(timeout) * 1000, cond);
          return { matched: cond(), watchMs: Math.round((sim.clock - t0) / 100) / 10 };
        }
        const m = /^\/(.*)\/(?:\s+(\S+))?$/.exec(rest);
        if (!m && !a[0]) throw new Error("until: expected /regex/ [timeout], <path> <op> <value> [timeout], tick <n> or break");
        const re = new RegExp(m ? m[1]! : a[0]!);
        const start = sim.log.length;
        sim.runUntil(sim.clock + stepDuration((m ? m[2] : a[1]) ?? "10s") * 1000, () => sim.log.slice(start).some((l) => re.test(l.text)));
        const hit = sim.log.slice(start).find((l) => re.test(l.text));
        return { matched: !!hit, line: hit?.text };
      }
      case "shot":
        return { path: this.shot(rest || "out/shot.png", this.peers.length && !this.soloShot ? this.groupScreenshot() : undefined) };
      case "sheet":
        return this.sheet(a[0] ?? "out/sheet.png", a[1] ? Number(a[1]) : undefined);
      case "overdraw": {
        const tracker = sim.overdraw = new Overdraw(sim.screen, sim.profile.round);
        try {
          sim.runFor(parseDuration(a[0] ?? "1s"));
        } finally {
          sim.overdraw = undefined;
        }
        const { report, heat } = tracker.stop();
        return { targets: report, ...(a[1] && heat ? { heat: this.shot(a[1], heat) } : {}) };
      }
      case "sleep":
        this.act("sleep");
        sim.runFor(50);
        return { sleeping: true };
      case "wake":
        this.act("wake");
        sim.runFor(50);
        return { sleeping: false };
      case "timer": {
        const act = a[0] as "start" | "pause" | "resume" | "stop" | "lap" | "reset" | undefined;
        if (!act || !["start", "pause", "resume", "stop", "lap", "reset"].includes(act)) {
          throw new Error(`timer: expected start, pause, resume, stop, lap or reset (got ${a[0] ?? "nothing"})`);
        }
        this.act("timer", act);
        sim.runFor(50);
        return { state: sim.activity.state, timerMs: Math.round(sim.activity.timerMs), distanceM: Math.round(sim.activity.distanceM * 10) / 10 };
      }
      case "burnin":
        return burnIn(sim, Math.max(1, Math.round(stepDuration(a[0] ?? "10m") / 60_000)));
      case "expect":
        return this.expect(rest);
      case "background": {
        if (sim.process !== "app") throw new Error("background: this run is the app's background or glance process already");
        const before = sim.sys.notifications.length;
        const run = (rest ? this.act("service", serviceEventOf(rest)) : this.act("service")) as BackgroundRun;
        sim.runFor(0);
        return backgroundReport(run, sim.sys.notifications.length - before);
      }
      case "glance": {
        if (sim.process !== "app") throw new Error("glance: this run is the app's background or glance process already");
        const file = a.find((x) => /\.png$/i.test(x)) ?? "out/glance.png";
        const time = a.find((x) => !/\.png$/i.test(x));
        const g = runGlance(sim, parseDuration(time ?? "1s"));
        return { ...(!this.restoring && { path: this.shot(file, g.screen) }), size: `${g.screen.w}x${g.screen.h}`, frames: g.frames, memory: `${kb(g.peakBytes)} of ${kb(g.limitBytes)}`, ...(g.crash && { crash: crashText(g.crash), stack: g.crash.stack }) };
      }
      case "sync": {
        if (a[0] !== "stop") throw new Error("sync: expected stop [time], such as sync stop 2s before the app starts a sync");
        const afterMs = stepDuration(a[1] ?? "1s");
        this.act("stop sync", afterMs);
        return { nextSyncStopsAfterMs: afterMs };
      }
      case "close":
        if (sim.exited) throw new Error("close: the app is closed already");
        this.act("quit");
        return { closed: true };
      case "open": {
        this.mustRunAlone("open:");
        if (!sim.exited && !sim.crash) throw new Error("open: the app is open (close it first, or use relaunch)");
        this.relaunch();
        const ms = parseDuration(a[0] ?? "1s");
        this.sim.runFor(ms);
        this.replayAs = `wait ${ms}ms`;
        return { launch: this.launches, crashed: crashText(this.sim.crash) };
      }
      case "notifications":
        return { notifications: readable(sim.sys.notifications), wakeRequests: sim.sys.wakeRequests };
      case "notification": {
        const n = sim.sys.notifications.findLast((x) => x.open);
        if (!n) throw new Error("notification: none is showing");
        const want = a.slice(1).join(" ").toLowerCase();
        const action = a[0] === "select" ? n.actions.find((x) => x.label.toLowerCase().includes(want)) : a[0] === "open" || a[0] === "dismiss" ? a[0] : null;
        if (action === null) throw new Error("notification: expected dismiss, open, or select <action label>");
        if (!action) throw new Error(`notification select: no action matching "${want}" in [${n.actions.map((x) => x.label).join(", ")}] (notification open takes its default launch action)`);
        if (action !== "dismiss" && (sim.exited || sim.crash)) this.mustRunAlone("notification: answering it opens the app again, which");
        const launch = answerNotification(sim, n, action);
        if (launch) {
          this.relaunch(launch);
          this.sim.runFor(1000);
          this.replayAs = "wait 1000ms";
          return { launched: this.launches, with: readable(launch.data), title: n.title, crashed: crashText(this.sim.crash) };
        }
        sim.runFor(50);
        return { queued: sim.sys.messages.length, title: n.title };
      }
      case "select": {
        // Pick a menu item by (part of) its label: moves focus, presses START.
        const want = a.join(" ").toLowerCase();
        const m = sim.menuState();
        if (!m) throw new Error("select: no menu is open");
        const i = m.items.findIndex((it) => it.label.toLowerCase().includes(want));
        if (i < 0) throw new Error(`select: no item matching "${want}" in [${m.items.map((it) => it.label).join(", ")}]`);
        this.act("choose", i);
        sim.runFor(150);
        return { selected: m.items[i] };
      }
      case "menu":
        return sim.menuState();
      case "relaunch": {
        this.mustRunAlone("relaunch:");
        const crashed = sim.crash;
        this.relaunch();
        const ms = stepDuration(a[0] ?? "1s");
        this.sim.runFor(ms);
        this.replayAs = `wait ${ms}ms`;
        return { launch: this.launches, previousCrash: crashed ? `${crashed.kind}: ${crashed.detail}` : null, crashedAgain: this.sim.crash ? `${this.sim.crash.kind}: ${this.sim.crash.detail}` : null };
      }
      case "perf":
        return { ...sim.perf(a[0] ? Number(a[0]) : 60), hotspots: sim.hotspots(8), findings: this.findings() };
      case "log":
        return this.newLog();
      case "storage": {
        const m = /^(set|delete)\s+(\S+)\s*(.*)$/.exec(rest);
        if (m?.[1] === "set") {
          let value: unknown;
          try {
            value = JSON.parse(m[3]!);
          } catch {
            throw new Error(`storage set: the value is JSON, such as 3, "text" or {"a": [1, 2]} (got ${m[3] || "nothing"})`);
          }
          sim.storage.set(m[2]!, jsonToValue(value));
        } else if (m) sim.storage.delete(m[2]!);
        if (m) {
          sim.saveStorage();
          this.replayAs = step;
          return { [m[1]!]: m[2] };
        }
        if (a[0]) return sim.storage.has(a[0]) ? sim.vm.str(sim.storage.get(a[0]) ?? null) : null;
        return Object.fromEntries([...sim.storage].map(([k, v]) => [k, sim.vm.str(v)]));
      }
      case "timeline": {
        const d = this.debugger();
        if (a[0] === "on" || a[0] === "off") {
          d.recording = a[0] === "on";
          if (d.recording) d.mem = a[1] === "mem";
          return { on: d.recording, mem: d.mem, entries: d.entries.length };
        }
        if (a[0] === "dump") {
          const path = resolve(rest.slice("dump".length).trim() || "out/timeline.jsonl");
          writeTimeline(path, d.entries);
          return { path, entries: d.entries.length };
        }
        if (a[0]) throw new Error(`timeline: expected on [mem], off or dump <file.jsonl>, got "${rest}"`);
        return { on: d.recording, mem: d.mem, entries: d.entries.length, watching: d.watching(), breakpoints: d.listBreaks() };
      }
      case "watch":
        return { path: rest, value: this.debugger().watch(rest) };
      case "unwatch":
        return { path: rest, removed: this.debugger().unwatch(rest) };
      case "inspect": {
        const m = /^(\S+)(?:\s+(\d+))?$/.exec(rest);
        if (!m) throw new Error(`inspect: expected <path> [depth], got "${rest}"`);
        return render(sim.vm, resolvePath(sim, m[1]!), m[2] ? Number(m[2]) : 1);
      }
      case "set": {
        const m = /^(\S+)\s+(.+)$/.exec(rest);
        if (!m) throw new Error("set: expected <path> <value>");
        return { set: this.act("assign", m[1]!, m[2]!) };
      }
      case "call": {
        const m = /^(\S+)\s*(.*)$/.exec(rest);
        if (!m) throw new Error("call: expected <path> [args...]");
        return this.act("call", m[1]!, m[2]!);
      }
      case "checkpoint": {
        this.mustRunAlone("checkpoint:");
        if (this.opts.fullPool) throw new Error("checkpoint: doesn't work with --full-pool-at");
        if (!a[0]) throw new Error("checkpoint: expected <name> [file.json]");
        const cp = this.checkpoint();
        this.checkpoints.set(a[0], cp);
        const fileArg = rest.slice(a[0].length).trim();
        const file = fileArg ? resolve(fileArg) : undefined;
        if (file) {
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, JSON.stringify(cp, null, 1));
        }
        return { checkpoint: a[0], steps: cp.steps.length, watchMs: Math.round(sim.clock / 100) / 10, ...(file ? { file } : {}) };
      }
      case "restore": {
        this.mustRunAlone("restore:");
        if (!rest) throw new Error("restore: expected <name> or <file.json>");
        const cp = this.findCheckpoint(rest);
        this.restore(cp);
        return { restored: rest, steps: cp.steps.length, watchMs: Math.round(this.sim.clock / 100) / 10, crashed: this.sim.crash ? `${this.sim.crash.kind}: ${this.sim.crash.detail}` : null };
      }
      case "break":
        return rest ? this.debugger().setBreak(rest) : this.debugger().listBreaks();
      case "unbreak":
        return { cleared: this.debugger().clearBreak(rest) };
      default:
        throw new Error(`unknown step "${step}"`);
    }
  }
}

savesFieldsOf(Session, ["opts", "snapshots", "liveSnapshots"]);

// Sensor replay files: CSV "t_ms,ax,ay,az[,heading]" or JSON
// [{t, ax, ay, az, heading}].
// Garmin's crash report format, so it reads the same as the real simulator.
export function formatCrash(c: NonNullable<Simulator["crash"]>): string {
  return [`Error: ${c.kind}`, `Details: ${c.detail}`, `Time: ${Math.round(c.atMs)} ms (watch), during ${c.during}`, "Stack:", ...c.stack.map((s) => `  - ${s}`)].join("\n");
}
