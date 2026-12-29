import type { ActivitySample } from "../sim/activity.ts";
import type { MotionSample } from "../sim/motion-file.ts";
import { type HttpRequest, type HttpResult, Phone, type PhoneOptions } from "../sim/phone.ts";
import { actOn, type SimAction } from "../sim/act.ts";
import { SERVICE_EVENTS, type ServiceEvent } from "../sim/processes.ts";
import { Anchors, type Blobs, restoreState, type SavedState, saveState } from "../sim/saved-state.ts";
import { type Finger, jsonToValue, type Simulator } from "../sim/sim.ts";
import { answerNotification } from "../toybox/background.ts";
import { type Checkpoint, Checkpoints } from "./checkpoints.ts";
import { evaluate, putByHand } from "./debug/values.ts";
import { travel, turnKnob } from "./knobs.ts";
import { isWatchDate } from "../sim/watch.ts";
import type { Launch, Visitor } from "./launch.ts";
import { type BuildCode, CannotSwap, type CodeImage, imageOf, planSwap, wearImage } from "../sim/swap.ts";
import { FramePacer, type HeldTimes, packFrames, unpackFrames } from "../sim/frame-pacer.ts";

const SLICE_MS = 40;
const AFTER_THE_END = new Set<string>(["open", "glance", "leave", "close", "mark", "notification", "service", "message", "signin", "state", "storage", "setting"]);
const MAX_TAPE_ENTRIES = 2_000_000;
const MAX_REPLAY_US = 24 * 3600 * 1e6;
const BUILD_ID = /^[0-9a-f]{1,40}(-[0-9a-f]{1,40})?$/;

export const tooLong = (tape: Entry[], end: Moment) => tape.length > MAX_TAPE_ENTRIES || end.clockUs > MAX_REPLAY_US;

export function validateTape(tape: unknown, end: unknown, where = "report", mostUs = MAX_REPLAY_US): void {
  if (!Array.isArray(tape) || tape.length === 0 || tape.length > MAX_TAPE_ENTRIES) throw new Error(`${where} can't be trusted: its recording is malformed or too long`);
  const validTime = (us: unknown) => typeof us === "number" && Number.isFinite(us) && us >= 0 && us <= mostUs;
  const endObj = end as Partial<Moment> | null | undefined;
  if (!endObj || !validTime(endObj.clockUs) || typeof endObj.ticks !== "number" || !Number.isFinite(endObj.ticks) || endObj.ticks < 0) {
    throw new Error(`${where} can't be trusted: its recording end time is invalid`);
  }
  let hasPrimaryOpen = false;
  for (const entry of tape) {
    if (!Array.isArray(entry) || (entry[0] !== 0 && entry[0] !== 1) || typeof entry[1] !== "number" || !Number.isFinite(entry[1]) || entry[1] < 0 || !validTime(entry[2])) {
      throw new Error(`${where} can't be trusted: its recording contains an invalid entry`);
    }
    if (entry[0] === 0 && entry[3] === "open") hasPrimaryOpen = true;
    if ((entry[3] === "ran" || entry[3] === "elapse closed") && !validTime(entry[4])) throw new Error(`${where} can't be trusted: its recording contains an invalid time`);
    if ((entry[3] === "hold" || entry[3] === "drag") && !validTime(Number(entry[5] ?? NaN) * 1000)) throw new Error(`${where} can't be trusted: its recording contains an invalid time`);
    if ((entry[3] === "epoch" && !isWatchDate(entry[4])) || (entry[3] === "open" && !isWatchDate((entry[4] as Visitor | undefined)?.epochS))) throw new Error(`${where} can't be trusted: its recording contains an invalid date`);
    const build = entry[3] === "swap" ? entry[4] : entry[3] === "open" ? (entry[4] as Visitor).build ?? "0" : "0";
    if (typeof build !== "string" || !BUILD_ID.test(build)) throw new Error(`${where} can't be trusted: its recording names a build that can't be one`);
    if (entry[3] === "frames" && !(Array.isArray(entry[4]) && entry[4].length % 3 === 0 && entry[4].every(validTime))) throw new Error(`${where} can't be trusted: its recording contains invalid frame times`);
    if (entry[3] === "phone") {
      const phone = entry[4] as PhoneOptions | null | undefined;
      if (phone?.routesDir !== undefined || phone?.routes?.some((r) => r.file !== undefined)) {
        throw new Error(`${where} can't be trusted: it answers a web request with a file from your disk`);
      }
    }
    if (entry[3] === "set" && String(entry[4] ?? "").startsWith("history.") && /\.(csv|txt)$/i.test(String(entry[5] ?? "").trim())) {
      throw new Error(`${where} can't be trusted: it reads a history file from your disk`);
    }
  }
  if (!hasPrimaryOpen) throw new Error(`${where} can't be trusted: its recording has no primary watch`);
}

export function buildsIn(tape: Entry[]): string[] {
  return [...new Set(tape.flatMap(([, , , ...action]) => (action[0] === "swap" ? [action[1]] : action[0] === "open" && action[1].build ? [action[1].build] : [])))];
}

export function lastBuildIn(tape: Entry[]): string | undefined {
  const last = tape.findLast((e) => e[0] === 0 && (e[3] === "swap" || e[3] === "open"));
  return last && (last[3] === "swap" ? last[4] : (last[4] as Visitor).build);
}

export const onOneBuild = (tape: Entry[], build?: string): Entry[] => tape.filter((e) => e[3] !== "swap").map((e) => (e[3] === "open" ? [e[0], e[1], e[2], "open", { ...e[4], build }] : e));

export function frameTimesIn(tape: Entry[]): HeldTimes | null {
  const times: HeldTimes["times"] = [];
  let stoppedUs: number | null = null;
  for (const [, , clockUs, ...action] of tape) {
    if (action[0] !== "frames") continue;
    times.push(...unpackFrames(action[1], times.length));
    stoppedUs = clockUs;
  }
  return stoppedUs === null ? null : { times, stoppedUs };
}

type Answered = Extract<HttpResult, { ok: true }>;
type SavedReply = Exclude<HttpResult, Answered> | (Omit<Answered, "body"> & { base64: string });

function saved(res: HttpResult): SavedReply {
  if (!res.ok) return res;
  const { body, ...rest } = res;
  return { ...rest, base64: Buffer.from(body).toString("base64") };
}

export type Action =
  | SimAction
  | ["open", Visitor] | ["glance"] | ["leave"] | ["close"]
  | ["press", key: string] | ["release", key: string, atUs?: number]
  | ["touch", x: number, y: number] | ["move", x: number, y: number] | ["lift"]
  | ["travel", seconds: number] | ["motion", MotionSample[]] | ["activity", ActivitySample[]]
  | ["notification", index: number, choice: "dismiss" | "open" | number] | ["setting", name: string, value?: unknown]
  | ["set", key: string, value: string] | ["epoch", seconds: number]
  | ["phone", PhoneOptions | null] | ["reply", id: number, SavedReply]
  | ["storage", Record<string, unknown>] | ["eval", source: string] | ["put", owner: number | string, path: string[], typed: string] | ["redraw"]
  | ["swap", build: string]
  | ["ran", untilUs: number] | ["mark", frame: number, screen: number] | ["frames", packed: number[]] | ["by hand", what: string];

// Where the first watch was when it happened: loop turns done and watch time. A slow browser stops a run half-way, so
// the time alone doesn't say which of the things due then had already run.
export type Entry = [seat: number, ticks: number, clockUs: number, ...Action];

export interface Moment { entries: number; ticks: number; clockUs: number; frame: number }

// Another build of the app. `around` is everything besides its code and resources that a launch gives it.
export interface AppBuild extends BuildCode { around: string }

export interface DeckHooks {
  opened?(sim: Simulator, seat: number): void;
  // The builds a tape can name, and the one that `launch` opens when a tape names none.
  builds?: { own: string; get(id: string): AppBuild };
  swapped?(sim: Simulator): void;
  fetch?(req: HttpRequest): Promise<HttpResult>;
  // Notes when each frame was drawn, so another build can play the same recording.
  keepFrameTimes?: boolean;
  // With this the deck keeps checkpoints. restored() hears each watch that one brought back, and `also` goes back with them.
  back?: { restored(sim: Simulator, seat: number): void; also: object[] };
}

// The whole state of one watch after `entries` of its tape. The first `opening` of them launch it.
export interface SavedRun { opening: number; entries: number; asks: number; clockUs: number; screen: number; state: SavedState; blobs: Blobs }

interface Asked { req: HttpRequest; reply(res: HttpResult): void }
interface Extra { watches: Watch[]; asked: [number, Asked][]; asks: number; worn: Worn }
interface Worn { build: string | undefined; image: CodeImage | null }

interface Watch { sim: Simulator; held: Map<string, (atUs?: number) => void>; finger: Finger | null }

export function screenHash({ screen: { px } }: Simulator): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < px.length; i++) hash = Math.imul(hash ^ (px[i]! & 0xffffff), 0x01000193);
  return hash >>> 0;
}

// The watches being played. Everything that reaches one goes through act(), so the tape it keeps plays back to the same
// state, in a page or in mj.
export class Deck {
  tape: Entry[] = [];
  marks: { clockUs: number; same: boolean }[] = [];
  replaying = false;
  before: { tape: Entry[]; end: Moment } | null = null;
  private watches: Watch[] = [];
  private asked = new Map<number, Asked>();
  private asks = 0;
  private held: HeldTimes | null = null;
  private worn: Worn = { build: undefined, image: null };
  private opened: { sim: Simulator; opening: number; anchors: Anchors } | null = null;

  readonly checkpoints: Checkpoints<Extra> | null;

  constructor(private launch: Launch, private hooks: DeckHooks = {}, private keep = true) {
    this.checkpoints = hooks.back ? new Checkpoints() : null;
  }

  sim(seat: number): Simulator | undefined { return this.watches[seat]?.sim; }
  get sims(): Simulator[] { return this.watches.map((w) => w.sim); }

  get build(): string | undefined { return this.worn.build; }

  get now(): Moment {
    const sim = this.watches[0]?.sim;
    return { entries: this.tape.length, ticks: sim?.ticks ?? 0, clockUs: sim?.clock ?? 0, frame: sim?.frameCount ?? 0 };
  }

  act(seat: number, ...action: Action): unknown {
    if (action[0] === "open" && seat === 0 && this.watches.length <= 1) {
      this.flush();
      if (this.tape.length) this.before = { tape: this.tape, end: this.now };
      this.rewound();
    }
    this.note(seat, action);
    return this.perform(seat, action);
  }

  // Puts another build into the running app, or throws CannotSwap with nothing changed.
  swap(build: string) {
    const put = this.planSwap(build);
    this.note(0, ["swap", build]);
    put();
  }

  private planSwap(build: string, blank = false): () => void {
    const { builds } = this.hooks, sim = this.watches[0]?.sim, from = this.worn;
    if (!builds) throw new Error("this recording changes to another build, and none came with it");
    if (this.watches.length !== 1 || !sim) throw new CannotSwap("two watches are open");
    const next = builds.get(build);
    if (from.build && builds.get(from.build).around !== next.around) throw new CannotSwap("what the page opens the app with changed: the watch, its fonts, the page's settings or the saved data it starts with");
    const put = planSwap(sim, next, blank);
    return () => {
      if (!blank) from.image ??= imageOf(sim);
      const { opened } = this;
      put(opened?.sim === sim ? opened.anchors : null);
      this.worn = { build, image: imageOf(sim) };
      this.hooks.swapped?.(sim);
    };
  }

  run(seat: number, untilUs: number, stop?: () => boolean) {
    const { sim } = this.watches[seat]!;
    if (untilUs < sim.clock) return;
    sim.runUntil(untilUs, stop);
    if (this.keep && this.watches.length > 1) this.tape.push([seat, sim.ticks, sim.clock, "ran", untilUs]);
  }

  mark() {
    for (const [seat, { sim }] of this.watches.entries()) this.note(seat, ["mark", sim.frameCount, screenHash(sim)]);
    this.checkpoints?.keepOnly([this.tape, ...(this.before ? [this.before.tape] : [])]);
    this.checkpoint(this.tape);
  }

  // Frames that aren't on the tape yet.
  flush() {
    const frames = this.watches[0]?.sim.pacer?.frames;
    if (this.hooks.keepFrameTimes && this.keep && frames?.length) this.tape.push([0, this.now.ticks, this.now.clockUs, "frames", packFrames(frames.splice(0))]);
  }

  private pace(sim: Simulator) {
    if (this.held || this.hooks.keepFrameTimes) sim.pacer = new FramePacer(this.held?.times ?? null, this.held?.stoppedUs, true);
  }

  // Null while something is held or on its way that another page couldn't take over, or when another launch came first.
  save(has: (id: string) => boolean): SavedRun | null {
    this.flush();
    const { opened, watches: [watch], tape, asks } = this;
    if (!opened || !watch || this.watches.length > 1 || opened.sim !== watch.sim || watch.held.size || watch.finger || this.asked.size) return null;
    const { sim } = watch;
    if (sim.crash || sim.exited) return null;
    return { opening: opened.opening, entries: tape.length, asks, clockUs: sim.clock, screen: screenHash(sim), ...saveState(sim, opened.anchors, has) };
  }

  private open(tape: Entry[], saved: SavedRun, restored: () => void) {
    for (const [seat, , , ...action] of tape.slice(0, saved.opening)) {
      this.note(seat, action);
      this.perform(seat, action);
    }
    const sim = this.watches[0]!.sim;
    try {
      for (const [, , , ...action] of tape.slice(saved.opening, saved.entries)) if (action[0] === "swap") this.planSwap(action[1], true)();
      restoreState(sim, this.opened!.anchors, saved.state, saved.blobs);
      if (sim.clock !== saved.clockUs || screenHash(sim) !== saved.screen) throw new Error("the saved state didn't come back as it was");
    } catch (e) {
      this.watches = [];
      throw e;
    }
    this.tape = tape.slice(0, saved.entries);
    this.asks = saved.asks;
    restored();
  }

  private checkpoint(tape: Entry[]) {
    const { watches, asks, hooks, worn } = this;
    if (!hooks.back || watches.some(({ sim }) => sim.crash)) return;
    this.checkpoints?.take(watches[0]!.sim, this.now, tape, [watches, ...hooks.back.also], { watches, asks, asked: [...this.asked], worn });
  }

  private restore(tape: Entry[], from: Checkpoint<Extra>) {
    this.checkpoints!.restore(from);
    this.watches = from.extra.watches;
    const { worn } = from.extra;
    if (worn !== this.worn && worn.image) wearImage(this.watches[0]!.sim, worn.image);
    this.worn = worn;
    this.tape = tape.slice(0, from.entries);
    this.asked = new Map(from.extra.asked);
    this.asks = from.extra.asks;
    const [first] = this.sims;
    if (first?.pacer) this.pace(first);
    for (const [seat, sim] of this.sims.entries()) this.hooks.back!.restored(sim, seat);
  }

  // Yields now and then with how far it is, from 0 to 1. It starts at the nearest checkpoint that `early` accepts, or
  // at the first launch without one, or at `start.saved`. Another build gets the frame times of the one that was recorded.
  *replay(tape: Entry[], end: Moment, stop: () => boolean = () => false, early: (at: Moment) => boolean = () => false, playedToUs: () => number = () => Infinity, start?: { saved: SavedRun; restored(): void }, otherBuild = false): Generator<number, void> {
    if (otherBuild) tape = onOneBuild(tape, this.hooks.builds?.own);
    const last = end.clockUs, from = this.checkpoints?.nearest(tape, early);
    this.marks = [];
    this.held = frameTimesIn(tape);
    if (from) this.restore(tape, from);
    else {
      this.rewound();
      for (const { sim } of this.watches) sim.air.leave(sim);
      this.watches = [];
    }
    this.replaying = true;
    let slice = performance.now() + SLICE_MS;
    try {
      if (start && !from) this.open(tape, start.saved, start.restored);
      if (from && stop()) return;
      for (const entry of tape.slice(from?.entries ?? start?.saved.entries ?? 0)) {
        const [seat, ticks, clockUs, ...action] = entry;
        if (action[0] === "frames") {
          if (otherBuild) this.flush();
          else {
            if (this.watches.length < 2) yield* this.reach(ticks, clockUs, last, stop, playedToUs);
            if (stop()) return;
            if (this.hooks.keepFrameTimes) this.sims[0]?.pacer?.frames.splice(0);
            this.tape.push(entry);
          }
          continue;
        }
        if (action[0] === "ran") {
          const { sim } = this.watches[seat]!;
          while (playedToUs() < clockUs) yield clockUs / last;
          sim.runUntil(action[1], () => sim.ticks >= ticks && sim.clock >= clockUs);
          this.tape.push(entry);
          if (stop()) return;
          if (performance.now() < slice) continue;
          yield clockUs / last;
          slice = performance.now() + SLICE_MS;
          continue;
        }
        if (this.watches.length < 2) yield* this.reach(ticks, clockUs, last, stop, playedToUs);
        if (stop()) return;
        const sim = this.watches[seat]?.sim;
        if (otherBuild && action[0] === "mark") {
          if (seat === 0) this.mark();
          continue;
        }
        this.note(seat, action);
        if (action[0] === "elapse closed") {
          if (sim) yield* this.elapseClosed(sim, Math.min(action[1], last), last, stop, playedToUs);
          continue;
        }
        // Another build can crash or close before the recorded one did.
        if ((sim?.crash || sim?.exited) && !AFTER_THE_END.has(action[0])) continue;
        this.perform(seat, action);
        if (action[0] === "mark" && seat === this.watches.length - 1) this.checkpoint(tape);
      }
      if (this.watches.length < 2) yield* this.reach(end.ticks, end.clockUs, last, stop, playedToUs);
    } finally {
      this.replaying = false;
      this.held = null;
      this.sims[0]?.pacer?.letGo();
      if (!this.hooks.fetch) {
        for (const { sim } of this.watches) if (sim.phone) sim.phone.opts = { ...sim.phone.opts, live: false };
      }
    }
  }

  letGo() {
    for (const [seat, { held, finger }] of this.watches.entries()) {
      for (const key of [...held.keys()]) this.act(seat, "release", key);
      if (finger) this.act(seat, "lift");
    }
  }

  // Requests that were still out when the tape stopped go out again.
  resume() { for (const [id, { req }] of this.asked) this.fetch(id, req); }

  private *elapseClosed(sim: Simulator, untilUs: number, last: number, stop: () => boolean, playedToUs: () => number) {
    while (sim.exited && !sim.crash && sim.clock < untilUs && !stop()) {
      const beforeUs = sim.clock, nextUs = Math.min(untilUs, playedToUs());
      if (nextUs > beforeUs) {
        sim.runUntil(nextUs);
        if (sim.clock === beforeUs) return;
      }
      yield sim.clock / last;
    }
  }

  private *reach(ticks: number, clockUs: number, last: number, stop: () => boolean, playedToUs: () => number) {
    const sim = this.watches[0]?.sim;
    if (!sim) return;
    const there = () => (sim.ticks >= ticks && sim.clock >= clockUs) || stop();
    while (!there() && !sim.crash && !sim.exited) {
      const beforeTicks = sim.ticks, beforeClock = sim.clock, untilUs = Math.min(clockUs, playedToUs());
      if (untilUs < clockUs && sim.clock >= untilUs) { yield sim.clock / last; continue; }
      const slice = performance.now() + SLICE_MS;
      let moved = false;
      sim.runUntil(untilUs, () => there() || (moved && performance.now() > slice) || !(moved = true));
      yield Math.min(1, sim.clock / (last || 1));
      if (untilUs === clockUs && sim.ticks === beforeTicks && sim.clock === beforeClock) break;
    }
    while (playedToUs() < clockUs) yield clockUs / last;
  }

  private rewound() {
    this.tape = [];
    this.asked = new Map();
    this.asks = 0;
  }

  private note(seat: number, action: Action) {
    if (!this.replaying && action[0] !== "open") this.flush();
    const { ticks, clockUs } = this.now;
    if (this.keep) this.tape.push([seat, ticks, clockUs, ...action]);
  }

  private fetch(id: number, req: HttpRequest) {
    const { asked } = this;
    void this.hooks.fetch?.(req).then((res) => {
      if (asked !== this.asked || !asked.has(id)) return;
      this.act(0, "reply", id, saved(res));
    });
  }

  private connect(sim: Simulator, options: PhoneOptions | null) {
    const live = this.hooks.fetch ? !!options?.live : this.replaying && !!options?.live;
    if (sim.phone && !options) sim.phoneDrops++;
    sim.phone = options && new Phone({ ...options, live, fetch: this.ask });
  }

  private ask: NonNullable<PhoneOptions["fetch"]> = (req, reply) => {
    const id = this.asks++;
    this.asked.set(id, { req, reply });
    if (!this.replaying) this.fetch(id, req);
  };

  private together() { for (const { sim } of this.watches) sim.group = this.watches.length > 1 ? this.sims : null; }

  private perform(seat: number, action: Action): unknown {
    if (action[0] === "open") {
      const old = this.watches[seat]?.sim;
      old?.air.leave(old);
      const sim = this.launch(action[1], this.watches.find((_, i) => i !== seat)?.sim);
      this.watches[seat] = { sim, held: new Map(), finger: null };
      if (seat === 0) this.worn = { build: action[1].build, image: null };
      if (this.watches.length > 1) this.watches[0]!.sim.pacer = null;
      else this.pace(sim);
      this.together();
      return this.hooks.opened?.(sim, seat);
    }
    const watch = this.watches[seat]!, { sim, held } = watch;
    switch (action[0]) {
      case "glance":
        if (!sim.exited && !sim.crash) sim.stopApp();
        this.watches[seat] = { sim: sim.spawn("glance"), held: new Map(), finger: null };
        this.together();
        return this.hooks.opened?.(this.watches[seat]!.sim, seat);
      case "leave": return sim.air.leave(sim);
      case "close":
        sim.air.leave(sim);
        this.watches.splice(seat, 1);
        return this.together();
      case "swap": return this.planSwap(action[1])();
      case "press": return void held.set(action[1], sim.keyDown(action[1]));
      case "release":
        held.get(action[1])?.(action[2]);
        return void held.delete(action[1]);
      case "touch": watch.finger = sim.touchDown(action[1], action[2]); return;
      case "move": return watch.finger?.move(action[1], action[2]);
      case "lift":
        watch.finger?.lift();
        watch.finger = null;
        return;
      case "motion": {
        const startMs = sim.nowMs();
        sim.sensor.replay = action[1].map((s) => ({ ...s, t: s.t + startMs }));
        return;
      }
      case "activity": return sim.playActivity(action[1]);
      case "notification": {
        const [, index, choice] = action, notification = sim.sys.notifications[index]!;
        return answerNotification(sim, notification, typeof choice === "number" ? notification.actions[choice]! : choice);
      }
      case "setting": return sim.changeSetting(action[1], action.length > 2 ? jsonToValue(action[2]) : undefined);
      case "travel": return travel(sim, action[1]);
      case "epoch":
        sim.epochS = action[1];
        sim.armClockEvents();
        return;
      case "phone": return this.connect(sim, action[1]);
      case "reply": {
        const [, id, res] = action, { reply } = this.asked.get(id) ?? {};
        this.asked.delete(id);
        return reply?.(res.ok ? { ...res, body: new Uint8Array(Buffer.from(res.base64, "base64")) } : res);
      }
      case "storage":
        sim.storage.clear();
        for (const [k, v] of Object.entries(action[1])) sim.storage.set(k, jsonToValue(v));
        return;
      case "message":
      case "signin":
      case "set":
      case "eval":
      case "put":
        try {
          if (action[0] === "message" || action[0] === "signin") return actOn(sim, action);
          if (action[0] === "put") return putByHand(sim, action[1], action[2], action[3]);
          return action[0] === "set" ? turnKnob(sim, action[1], action[2]) : evaluate(sim, action[1], new Map());
        } catch (e) {
          if (this.replaying) return;
          throw e;
        }
      case "redraw": return sim.requestUpdate("requestUpdate");
      case "mark":
        if (this.replaying) this.marks.push({ clockUs: sim.clock, same: action[1] === sim.frameCount && action[2] === screenHash(sim) });
        return;
      case "by hand":
      case "frames":
      case "ran": return;
      case "start": {
        const started = actOn(sim, action);
        if (!seat && sim.process === "app" && this.keep) {
          const anchors = new Anchors(), launches = this.tape.filter((e) => e[3] === "open");
          anchors.add(sim);
          anchors.add(this.ask);
          this.opened = launches.length === 1 ? { sim, opening: this.tape.length, anchors } : null;
        }
        return started;
      }
      default: return actOn(sim, action);
    }
  }
}

const TOLD: Partial<Record<Action[0], (...values: never[]) => string>> = {
  open: () => "the app opens",
  swap: () => "the app changes to a new build",
  glance: () => "the glance opens",
  close: () => "the second watch goes away",
  press: (key: string) => `press ${key}`,
  release: (key: string) => `let go of ${key}`,
  touch: (x: number, y: number) => `touch ${x}, ${y}`,
  lift: () => "lift the finger",
  hold: (key: string, ms: number) => `press ${key}${ms > 100 ? ` for ${ms / 1000} s` : ""}`,
  tap: (x: number, y: number) => `tap ${x}, ${y}`,
  drag: (points: [number, number][]) => `drag from ${points[0]!.join(", ")} to ${points.at(-1)!.join(", ")}`,
  swipe: (direction: string) => `swipe ${direction}`,
  choose: (item: number) => `choose menu item ${item + 1}`,
  quit: () => "the app closes",
  state: (key: string, value: string) => `${key} = ${value}`,
  assign: (path: string, value: string) => `${path} = ${value}`,
  call: (path: string, args: string) => `call ${path}(${args})`,
  type: (text: string) => `type "${text}"`,
  sleep: () => "go to sleep",
  wake: () => "wake up",
  timer: (what: string) => `activity ${what}`,
  motion: () => "a recorded movement plays",
  activity: () => "a recorded activity plays",
  cover: () => "another app covers it",
  uncover: () => "back from the other app",
  "stop sync": (ms: number) => `the next sync is stopped after ${ms / 1000} s`,
  service: (event?: ServiceEvent) => `the background service runs${event ? ` ${SERVICE_EVENTS[event.name].calls}()` : ""}`,
  signin: () => "the sign-in is answered",
  notification: (_: number, choice: string | number) => (choice === "dismiss" ? "the notification is dismissed" : "the notification is opened"),
  setting: (name: string, value?: unknown) => (value === undefined ? `setting ${name} back to its default` : `setting ${name} = ${JSON.stringify(value)}`),
  set: (key: string, value: string) => `${key} = ${value}`,
  epoch: (s: number) => `the clock is set to ${new Date(s * 1000).toISOString()}`,
  phone: (options: PhoneOptions | null) => (options ? "phone connected" : "no phone"),
  message: () => "the phone app sends a message",
  reply: (id: number, res: SavedReply) => `web reply ${id + 1}: ${res.ok ? res.status : res.failure}`,
  storage: () => "the saved data is edited",
  eval: (source: string) => `console: ${source}`,
  put: (_: unknown, path: string[], typed: string) => `${path.join(".").replaceAll(".[", "[")} = ${typed}`,
  "by hand": (what: string) => `${what} (a replay can't repeat this)`,
};

export interface Told { atMs: number; seat: number; what: string; moment: Moment }

// What the player did, in words. A drag's or a tilt's many small moves are one line.
export function tell(tape: Entry[]): Told[] {
  const out: Told[] = [];
  let moving = "";
  for (const [i, [seat, ticks, clockUs, ...action]] of tape.entries()) {
    const [kind, ...values] = action, say = TOLD[kind] as ((...v: unknown[]) => string) | undefined;
    const small = kind === "move" ? "drag" : kind === "tilt" ? "tilt" : "";
    if (small ? small === moving : !say) continue;
    moving = small;
    out.push({ atMs: clockUs / 1000, seat, what: small ? `${small}…` : say!(...values), moment: { entries: i, ticks, clockUs, frame: 0 } });
  }
  return out;
}
