import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { callPath, Debugger, pathCondition, render, resolvePath, setPath, type TimelineEntry } from "./sim/debug.ts";
import { Canvas } from "./gfx/canvas.ts";
import { blit, Raster } from "./gfx/raster.ts";
import { fontFor } from "./toybox/graphics.ts";
import { NOTIFICATION_TYPES } from "./toybox/background.ts";
import { readable, runBackground, runGlance, type BackgroundRun } from "./sim/processes.ts";
import { jsonToValue, Simulator, valueToJson, type SimOptions } from "./sim/sim.ts";
import { MDict } from "./vm/values.ts";
import type { FrameTrace } from "./sim/frame-trace.ts";
import { setWatch, watchJson } from "./sim/watch.ts";
import { detectFindings, type Finding } from "./sim/findings.ts";
import { Overdraw } from "./sim/overdraw.ts";
import type { Value } from "./vm/values.ts";
import type { Assumption } from "./sim/assume.ts";

export interface StepResult {
  step: string;
  output?: unknown;
}

// A run, as the launch state plus the steps run since launch or the last
// relaunch. The simulator is deterministic, so replaying the steps on a fresh
// launch with the same storage gives the same run.
export interface Checkpoint {
  app: string;
  device: string;
  ciq?: string;
  logFile?: boolean;
  storageAtLaunch: Record<string, unknown>;
  steps: string[];
  epochS?: number;
  settings?: RunSettings;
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
const JOURNALED = new Set(["wait", "suspend", "press", "type", "phone", "hold", "tap", "swipe", "drag", "tilt", "heading", "state", "replay", "frames", "until", "select", "call", "set", "background", "close", "notification", "sleep", "wake", "timer"]);
const RESTORABLE = new Set([...JOURNALED, "storage"]);
const AFTER_CRASH = new Set(["relaunch", "open", "restore", "checkpoint", "inspect", "timeline", "expect", "sheet", "notifications"]);

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
const crashText = (c: Simulator["crash"]) => (c ? `${c.kind}: ${c.detail}` : null);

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
// string argument can hold a ';'. Lines starting with # are comments.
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
    if (c === '"') quoted = !quoted;
    if (!quoted && (c === ";" || c === "\n")) {
      steps.push(cur);
      cur = "";
    } else cur += c;
  }
  steps.push(cur);
  return steps.map((s) => s.trim()).filter((s) => s && !s.startsWith("#"));
}

export function parseDuration(s: string): number {
  const m = /^(-?(?:\d+\.?\d*|\.\d+))\s*(ms|s|m|h)?$/.exec(s.trim());
  if (!m) throw new Error(`bad duration "${s}"`);
  const v = Number(m[1]);
  return m[2] === "h" ? v * 3_600_000 : m[2] === "m" ? v * 60_000 : m[2] === "s" ? v * 1000 : v;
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
  private priorWatchMs = 0;
  launches = 1;
  debug: Debugger | null = null;
  onEntry?: (e: TimelineEntry) => void; // passed to the debugger when it is made
  journal: string[] = []; // state-changing steps since launch or relaunch
  private launchStorage: Record<string, unknown>;
  private checkpoints = new Map<string, Checkpoint>();
  private replayAs: string | null = null; // what step() journals for the step running
  peers: Session[] = [];
  private soloShot = false;
  constructor(
    public prgPath: string,
    private opts: SimOptions = {},
  ) {
    this.sim = this.newSim();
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
    const old = this.sim;
    if (!old.crash && !old.exited) old.stopApp();
    this.priorWatchMs += old.clock / 1000;
    this.sim = this.newSim();
    // The watch's clock goes on while the app is closed; under --wall-clock the new launch reads the real time itself.
    if (!this.opts.wallClock) this.sim.epochS = this.launchEpochS = old.epochS + old.clock / 1e6;
    this.sim.storage = new Map(old.storage);
    this.sim.watch = old.watch;
    this.sim.reportedWarnings = old.reportedWarnings.slice();
    this.sim.onPrint = old.onPrint;
    this.debug?.attach(this.sim);
    this.launchStorage = storageJson(this.sim.storage);
    this.journal = [];
    this.logCursor = 0;
    this.launches++;
    if (fromNotification) {
      const state = new MDict();
      const id = this.sim.vm.idOf("launchedFromNotification");
      if (id >= 0) state.put(this.sim.vm.sym(id), jsonToValue(fromNotification.data));
      this.sim.launchState = state;
    }
    this.sim.start();
  }

  checkpoint(): Checkpoint {
    return { app: this.prgPath, device: this.sim.profile.id, ciq: this.opts.ciq, logFile: this.opts.logFile, storageAtLaunch: this.launchStorage, steps: this.journal.slice(), ...(this.launchEpochS !== undefined && { epochS: this.launchEpochS }), settings: runSettings(this.opts) };
  }

  restore(cp: Checkpoint) {
    if (basename(cp.app) !== basename(this.prgPath)) throw new Error(`restore: the checkpoint is for ${basename(cp.app)}, this session runs ${basename(this.prgPath)}`);
    const bad = cp.steps.find((st) => typeof st !== "string" || !RESTORABLE.has(st.split(/\s+/)[0]!));
    if (bad !== undefined) throw new Error(`restore: the checkpoint has a step a checkpoint never records: ${JSON.stringify(bad)}`);
    if (cp.settings) {
      const now = runSettings(this.opts);
      const differ = [...new Set([...Object.keys(cp.settings), ...Object.keys(now)])].filter((k) => cp.settings![k] !== now[k]);
      if (differ.length) throw new Error(`restore: the checkpoint ran with other ${differ.join(", ")} (checkpoint ${JSON.stringify(cp.settings)}, this session ${JSON.stringify(now)}): start a session with the same options`);
    }
    const onPrint = this.sim.onPrint;
    const onEvent = this.sim.sys.onEvent;
    this.opts = { ...this.opts, deviceId: cp.device, ciq: cp.ciq, logFile: cp.logFile, system: undefined };
    this.sim = this.newSim();
    this.sim.sys.onEvent = onEvent;
    this.opts = { ...this.opts, system: this.sim.sys };
    this.launchEpochS = cp.epochS;
    if (cp.epochS !== undefined) this.sim.epochS = cp.epochS;
    this.sim.storage = new Map(Object.entries(cp.storageAtLaunch).map(([k, v]) => [k, jsonToValue(v)]));
    this.launchStorage = cp.storageAtLaunch;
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
    try {
      this.sim.start();
      for (const s of cp.steps) this.step(s);
    } finally {
      this.sim.onPrint = onPrint;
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
    if (typeof cp.app !== "string" || typeof cp.device !== "string" || !Array.isArray(cp.steps) || typeof cp.storageAtLaunch !== "object") throw new Error(`restore: ${ref} is not a checkpoint file`);
    return cp;
  }

  static resolvePrg(target: string): string {
    const p = resolve(target);
    if (existsSync(p) && statSync(p).isFile()) return p;
    // A project directory: newest .prg in bin/.
    const bin = join(p, "bin");
    if (existsSync(bin)) {
      const prgs = require("node:fs")
        .readdirSync(bin)
        .filter((f: string) => f.endsWith(".prg"))
        .map((f: string) => join(bin, f))
        .sort((a: string, b: string) => statSync(b).mtimeMs - statSync(a).mtimeMs);
      if (prgs.length) return prgs[0];
    }
    throw new Error(`no .prg at ${target} (build it first: mj build ${target})`);
  }

  start() {
    this.sim.start();
    for (const p of this.peers) p.start();
    return this;
  }

  // Another watch in this run, sharing its ANT radio and running in lockstep
  // with it. Steps reach it as "2: press enter"; add peers before start().
  addPeer(prgPath: string): Session {
    const { system: _system, frameTrace: _trace, perfTrace: _perf, ...opts } = this.opts;
    const peer = new Session(prgPath, opts);
    const group = this.sim.group ?? [this.sim];
    group.push(peer.sim);
    for (const sim of group) sim.group = group;
    peer.sim.air = this.sim.air;
    this.peers.push(peer);
    return peer;
  }

  groupScreenshot(): Canvas {
    const shots = [this.sim.screenshot(), ...this.peers.map((p) => p.sim.screenshot())];
    const gap = 16;
    const out = new Canvas(gap + shots.reduce((w, c) => w + c.w + gap, 0), gap * 2 + Math.max(...shots.map((c) => c.h)), false);
    out.px.fill(0xff202020);
    const r = new Raster(out);
    let x = gap;
    for (const c of shots) {
      blit(r, c, x, gap);
      x += c.w + gap;
    }
    return out;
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
    const m = /^(no\s+)?(?:(log|storage|notification|warning)\s+)?\/(.*)\/$/.exec(rest);
    if (m) {
      const re = new RegExp(m[3]!);
      const what = m[2] ?? "log";
      const lines =
        what === "log" ? sim.log.map((l) => l.text)
        : what === "storage" ? [...sim.storage].map(([k, v]) => `${k}=${sim.vm.str(v)}`)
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
    if (!cond || !path) throw new Error(`expected PATH OP VALUE (view.mScore == 3), /regex/ for a log line, or [no] log|storage|notification|warning /regex/; got "${rest}"`);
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
    if (this.replayAs) this.journal.push(this.replayAs);
    this.replayAs = null;
    return out;
  }

  private exec(step: string): unknown {
    const sim = this.sim;
    const [cmd, ...a] = step.split(/\s+/);
    const rest = step.slice(cmd!.length).trim();
    switch (cmd) {
      case "wait":
        sim.runFor(stepDuration(a[0] ?? "1s"));
        return null;
      case "suspend": {
        const ms = stepDuration(a[0] ?? "5s");
        sim.suspendApp();
        sim.runFor(ms);
        sim.resumeApp();
        sim.runFor(100);
        return { hiddenMs: ms };
      }
      case "phone": {
        if (a[0] !== "on" && a[0] !== "off") throw new Error("phone: expected on or off");
        return { phone: sim.setPhone(a[0] === "on") };
      }
      case "type":
        sim.typeText(a.join(" ").replace(/^"(.*)"$/, "$1"));
        sim.runFor(150);
        return null;
      case "press": {
        sim.pressKey(a[0]!, a[1] ? stepDuration(a[1]) : 100);
        sim.runFor((a[1] ? stepDuration(a[1]) : 100) + 50);
        return null;
      }
      case "hold": {
        const ms = stepDuration(a[1] ?? "1s");
        sim.pressKey(a[0]!, ms);
        sim.runFor(ms + 50);
        return null;
      }
      case "tap":
        sim.tap(stepNumber(a[0], "tap x"), stepNumber(a[1], "tap y"));
        sim.runFor(50);
        return null;
      case "swipe":
        sim.swipe(a[0] as "up");
        sim.runFor(100);
        return null;
      case "drag": {
        const ms = a.length % 2 === 1 ? stepDuration(a.at(-1)!) : 300;
        const points: [number, number][] = [];
        for (let i = 0; i + 1 < a.length; i += 2) points.push([stepNumber(a[i], "drag x"), stepNumber(a[i + 1], "drag y")]);
        if (points.length < 2) throw new Error(`drag needs at least two x y points: drag ${a.join(" ")}`);
        sim.dragPath(points, ms);
        sim.runFor(ms + 50);
        return null;
      }
      case "tilt":
        sim.sensor.accel = [stepNumber(a[0], "tilt x"), stepNumber(a[1], "tilt y"), stepNumber(a[2] ?? "-1000", "tilt z")];
        sim.sensor.replay = null;
        return null;
      case "heading":
        sim.sensor.heading = stepNumber(a[0], "heading");
        return null;
      case "state": {
        if (!a[0]) return watchJson(sim);
        const value = rest.slice(a[0].length).trim();
        if (!value) throw new Error(`state ${a[0]}: expected a value (README.md "Watch state" lists the keys)`);
        return setWatch(sim, a[0], value);
      }
      case "replay":
        if (!rest) throw new Error("replay: expected <file.csv|file.json>");
        sim.sensor.replay = loadReplay(rest);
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
        sim.enterSleep();
        sim.runFor(50);
        return { sleeping: true };
      case "wake":
        sim.exitSleep();
        sim.runFor(50);
        return { sleeping: false };
      case "timer": {
        const act = a[0] as "start" | "pause" | "resume" | "stop" | "lap" | "reset" | undefined;
        if (!act || !["start", "pause", "resume", "stop", "lap", "reset"].includes(act)) {
          throw new Error(`timer: expected start, pause, resume, stop, lap or reset (got ${a[0] ?? "nothing"})`);
        }
        sim.activityTimer(act);
        sim.runFor(50);
        return { state: sim.activity.state, timerMs: Math.round(sim.activity.timerMs), distanceM: Math.round(sim.activity.distanceM * 10) / 10 };
      }
      case "burnin": {
        const ms = stepDuration(a[0] ?? "10m");
        const minutes = Math.max(1, Math.round(ms / 60_000));
        const { width: w, height: h, round } = sim.profile;
        const cx = (w - 1) / 2, cy = (h - 1) / 2, r2 = (Math.min(w, h) / 2) ** 2;
        const mask = new Uint8Array(w * h);
        let visible = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (!round || (x - cx) ** 2 + (y - cy) ** 2 <= r2) {
              mask[y * w + x] = 1;
              visible++;
            }
          }
        }
        const streak = new Uint16Array(w * h);
        let maxStreak = 0, maxLit = 0, sumLit = 0;
        const sampleScreen = () => {
          const px = sim.screenshot().px;
          let lit = 0;
          for (let i = 0; i < px.length; i++) {
            if (!mask[i]) continue;
            if ((px[i]! & 0x00ffffff) !== 0) {
              lit++;
              const s = ++streak[i]!;
              if (s > maxStreak) maxStreak = s;
            } else {
              streak[i] = 0;
            }
          }
          const pct = (lit / Math.max(1, visible)) * 100;
          if (pct > maxLit) maxLit = pct;
          sumLit += pct;
        };
        sampleScreen();
        for (let m = 1; m < minutes && !sim.crash && !sim.exited; m++) {
          sim.runFor(60_000);
          sampleScreen();
        }
        const samples = Math.max(1, minutes);
        return {
          minutes: samples,
          maxLitPct: Math.round(maxLit * 100) / 100,
          avgLitPct: Math.round((sumLit / samples) * 100) / 100,
          maxConsecutiveMinutes: maxStreak,
          ok: maxLit <= 10 && maxStreak <= 3,
        };
      }
      case "expect":
        return this.expect(rest);
      case "background": {
        if (sim.process !== "app") throw new Error("background: this run is the app's background or glance process already");
        const before = sim.sys.notifications.length;
        sim.sys.lastTemporalS = sim.timeS();
        const run = runBackground(sim);
        sim.runFor(0);
        return backgroundReport(run, sim.sys.notifications.length - before);
      }
      case "glance": {
        if (sim.process !== "app") throw new Error("glance: this run is the app's background or glance process already");
        const file = a.find((x) => /\.png$/i.test(x)) ?? "out/glance.png";
        const time = a.find((x) => !/\.png$/i.test(x));
        const g = runGlance(sim, parseDuration(time ?? "1s"));
        return { path: this.shot(file, g.screen), size: `${g.screen.w}x${g.screen.h}`, frames: g.frames, memory: `${kb(g.peakBytes)} of ${kb(g.limitBytes)}`, ...(g.crash && { crash: crashText(g.crash), stack: g.crash.stack }) };
      }
      case "close":
        if (sim.exited) throw new Error("close: the app is closed already");
        sim.stopApp();
        return { closed: true };
      case "open": {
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
        if (a[0] === "dismiss") {
          n.open = false;
          // showNotification's docs: no actions and no data, no message when it is dismissed.
          if (n.actions.length || n.hasData) sim.sys.messages.push({ type: NOTIFICATION_TYPES.dismissed, action: null, data: n.data });
        } else if (a[0] === "select" || a[0] === "open") {
          // The Notifications guide: every notification has a launch action, and :data goes with it;
          // a chosen action's data reaches AppBase.onStart as :launchedFromNotification.
          const want = a.slice(1).join(" ").toLowerCase();
          const action = a[0] === "open" ? null : n.actions.find((x) => x.label.toLowerCase().includes(want));
          if (a[0] === "select" && !action) throw new Error(`notification select: no action matching "${want}" in [${n.actions.map((x) => x.label).join(", ")}] (notification open takes its default launch action)`);
          n.open = false;
          const data = action ? action.data : n.data;
          sim.sys.messages.push({ type: NOTIFICATION_TYPES.selected, action: action ? action.data : null, data: n.data });
          // Not in the SDK docs: whether an app already on screen is started again. mj only launches a closed one.
          if (sim.exited || sim.crash) {
            this.relaunch({ data });
            this.sim.runFor(1000);
            this.replayAs = "wait 1000ms";
            return { launched: this.launches, with: readable(data), title: n.title, crashed: crashText(this.sim.crash) };
          }
        } else throw new Error("notification: expected dismiss, open, or select <action label>");
        sim.deliverNotificationMessages();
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
        const top = sim.views[sim.views.length - 1]!;
        top.view.nat.focus = i;
        sim.pressKey("enter");
        sim.runFor(150);
        return { selected: m.items[i] };
      }
      case "menu":
        return sim.menuState();
      case "relaunch": {
        if (this.peers.length) throw new Error("relaunch: not yet for a run with --peer watches");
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
        return { set: setPath(sim, m[1]!, m[2]!) };
      }
      case "call": {
        const m = /^(\S+)\s*(.*)$/.exec(rest);
        if (!m) throw new Error("call: expected <path> [args...]");
        return callPath(sim, m[1]!, m[2]!);
      }
      case "checkpoint": {
        if (this.peers.length) throw new Error("checkpoint: not yet for a run with --peer watches");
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
        if (this.peers.length) throw new Error("restore: not yet for a run with --peer watches");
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

// Sensor replay files: CSV "t_ms,ax,ay,az[,heading]" or JSON
// [{t, ax, ay, az, heading}].
export function loadReplay(path: string) {
  const text = readFileSync(path, "utf8");
  if (text.trim().startsWith("[")) return JSON.parse(text);
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^[a-z#]/i.test(l))
    .map((l) => {
      const [t, ax, ay, az, h] = l.split(/[,\s]+/).map(Number);
      return { t: t!, ax: ax!, ay: ay!, az: az!, heading: h };
    });
}

// Garmin's crash report format, so it reads the same as the real simulator.
export function formatCrash(c: NonNullable<Simulator["crash"]>): string {
  return [`Error: ${c.kind}`, `Details: ${c.detail}`, `Time: ${Math.round(c.atMs)} ms (watch), during ${c.during}`, "Stack:", ...c.stack.map((s) => `  - ${s}`)].join("\n");
}
