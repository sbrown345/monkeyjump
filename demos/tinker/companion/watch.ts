import { cutShort, pastEdge, type Screen, SMALLEST_LINE, textPastEdge } from "./edges.ts";
import { isSentence, type Said, spoken, Unsaid } from "./voice.ts";
import { type EventName, MANY, type Native, ONE, TESTING } from "./api.ts";
import type { Program } from "./compile.ts";
import { DRAW_STEPS, Float, float, Func, isNumber, isObj, keyOf, keysOf, MOST_ITEMS, MOST_TEXT, type NativeFn, type Obj, plain, same, show, Stop, text, toInt, truth, type Value, Vm } from "./vm.ts";

// What barrel/source/Player.mc, Natives.mc, Widgets.mc, Keeper.mc and Screens.mc do for a program, with the screen kept
// as a list of texts and places to press. Positions are the watch's own, so a part that covers another one takes its taps.

const FENIX_9_PRO: Screen = { width: 466, height: 466, round: true };

const MONDAY_MORNING_MS = Date.UTC(2026, 0, 5, 10);
const SHORTEST_MS = 50, TOAST_MS = 1800, SAVE_MS = 5000, DAY_MS = 86_400_000;
const EDGE_ROOM = 0.012, BUTTON_ROUNDING = 0.1;
const MOST_TIMERS = 20, MOST_SCREENS = 8, MOST_IN_MENU = 60, MOST_CELLS = 400, MOST_KEPT = 1500, MOST_SORTED = 1200, MOST_LOGS = 100;
// A long wait() skips the redraws after this many: a clock would ask for one each second, all night.
const MOST_REDRAWS = 300, MOST_RINGS = 5000, FINGER_SECONDS = 0.2;

export type Do =
  | { do: "press"; what: string | number }
  | { do: "type"; value: string | number }
  | { do: "key"; name: string }
  | { do: "tap"; x: number; y: number }
  | { do: "swipe"; way: string }
  | { do: "wait"; seconds: number }
  | { do: "reopen"; seconds: number }
  | { do: "pretend"; that: Obj };

interface Area { label: string; x: number; y: number; right: number; bottom: number; then: Func | null; gets: Value[] | number }
interface Board { left: number; top: number; size: number; columns: number; count: number; labels: string[]; then: Func | null }
interface Spot { first: number; count: number; then: Func | null; gets: Value[] | null }
interface Frame {
  texts: string[];
  // In the program's list but further down than the screen shows.
  below: string[];
  areas: Area[];
  spots: Spot[];
  board: Board | null;
  rows: { title: string; items: string[]; then: Func | null } | null;
  pages: number;
  focusable: number;
  mustChoose: boolean;
  card: { title: string; value: string; note: string; at: number } | null;
  shared: boolean;
}
interface Layer { on: Obj | null; places: Map<string, number>; page: number; focus: number; focusable: number }
type Dialog =
  | { kind: "menu"; title: string; items: string[]; notes: string[]; at: number; then: Func | null; ticks: boolean[] | null }
  | { kind: "ask"; start: string; then: Func | null }
  | { kind: "confirm"; title: string; then: Func | null }
  | { kind: "number"; title: string; value: number | Float; least: number | Float; most: number | Float; step: number | Float; then: Func | null };
interface Timer { id: number; due: number; every: number; then: Func | "draw" | "save" | { alarm: string } }

export interface State {
  slots: Value[];
  ms: number;
  epochMs: number;
  random: number;
  nextRandom: number[];
  sensors: Obj;
  saved: Map<string, Value>;
  closed: boolean;
  leaving: boolean;
  frame: Frame;
  layers: Layer[];
  dialogs: Dialog[];
  timers: Timer[];
  nextTimer: number;
  refreshing: boolean;
  saving: boolean;
  toast: { words: string; ends: number } | null;
  kept: Obj | null;
  today: Obj | null;
  fresh: Obj | null;
  day: number;
  alarms: Map<string, number>;
  alarmTimers: Map<string, number>;
  logs: string[];
  said: string;
  tests: { name: string; run: Func }[];
  rules: { name: string; holds: Func }[];
}

const emptyFrame = (): Frame => ({ texts: [], below: [], areas: [], spots: [], board: null, rows: null, pages: 0, focusable: 0, mustChoose: false, card: null, shared: false });
const newLayer = (on: Obj | null): Layer => ({ on, places: new Map(), page: 0, focus: -1, focusable: 0 });

const obj = (fields: Record<string, Value>): Obj => new Map(Object.entries(fields));
const WAY: Obj = obj({ x: 0, y: 0, z: -1 });
const allSensors = (): Obj => new Map<string, Value>([
  ["heart", 72], ["steps", 4200], ["battery", 80], ["tilt", new Map(WAY)], ["compass", float(90)], ["place", obj({ lat: float(51.5), lon: float(-0.12) })], ["altitude", float(120)], ["pressure", float(1013)],
  ["activity", obj({ steps: 4200, goal: 8000, calories: 1500, floors: 5, distance: 3100, week: [6000, 8100, 7200, 4000, 9000, 10200, 5000] })],
  ["weather", obj({ temp: 12, feels: 10, low: 6, high: 14, rain: 20, wind: float(14.4), humidity: 70, temps: [12, 12, 13, 13, 14, 13, 12, 11, 10, 9, 8, 8], rains: [20, 20, 10, 10, 0, 0, 0, 10, 30, 40, 40, 30] })],
  ["sun", obj({ rise: 480, set: 970 })], ["history", [60, 62, 61, 65, 70, 74, 72, 68, 66, 64]],
]);
// As on a wrist it isn't on, with no GPS, no weather and nothing recorded.
export const noSensors = (): Obj => new Map<string, Value>([...["heart", "tilt", "compass", "place", "altitude", "pressure", "weather", "sun"].map((name): [string, Value] => [name, null]), ["history", []]]);

export function cloned<X>(root: X): X {
  const made = new Map<object, object>();
  const go = (v: unknown): unknown => {
    if (v === null || typeof v !== "object" || v instanceof Float) return v;
    const known = made.get(v);
    if (known) return known;
    if (Array.isArray(v)) {
      const out: unknown[] = [];
      made.set(v, out);
      for (const item of v) out.push(go(item));
      return out;
    }
    if (v instanceof Map) {
      const out = new Map<unknown, unknown>();
      made.set(v, out);
      for (const [k, item] of v) out.set(k, go(item));
      return out;
    }
    if (v instanceof Func) {
      if (!v.cells) return v;
      const cells: Value[] = [], out = new Func(v.fn, cells);
      made.set(v, out);
      for (const cell of v.cells) cells.push(go(cell) as Value);
      return out;
    }
    const out: Record<string, unknown> = {};
    made.set(v, out);
    for (const k in v) out[k] = go((v as Record<string, unknown>)[k]);
    return out;
  };
  return go(root) as X;
}

const dayNumber = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day) / DAY_MS;
function dateOf(day: number): Record<"day" | "month" | "year" | "weekday", number> {
  const d = new Date(day * DAY_MS);
  return { day: d.getUTCDate(), month: d.getUTCMonth() + 1, year: d.getUTCFullYear(), weekday: d.getUTCDay() };
}
const two = (n: number) => String(n).padStart(2, "0");
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const listOf = (v: Value | undefined, name: string): Value[] => { if (Array.isArray(v)) return v; throw new Stop(`${name}() needs a list, and got ${text(v ?? null)}`); };
const numberOf = (v: Value | undefined, name: string): number | Float => { if (isNumber(v)) return v; throw new Stop(`${name}() needs a number, and got ${text(v ?? null)}`); };
const num = (v: Value | undefined, name: string) => plain(numberOf(v, name));
const whole = (v: Value | undefined, name: string) => toInt(num(v, name));
const funcOf = (v: Value | undefined, name: string): Func | null => { if (v === null || v === undefined || v instanceof Func) return v ?? null; throw new Stop(`${name}() needs a function, and got ${text(v)}`); };
const room = (size: number) => { if (size > MOST_ITEMS) throw new Stop(`a list holds ${MOST_ITEMS} items at most`); };
function aloud(parts: Value[], recorded: string[] = []): string {
  const [only] = parts;
  if (typeof only === "string" && parts.length === 1 && isSentence(only) && !recorded.includes(only)) throw new Stop(`speak() has no recording of "${only}": write the whole sentence out in a call of speak(), since only those are recorded`);
  try {
    return spoken(parts.map((v) => {
      if (isNumber(v)) return plain(v);
      if (typeof v === "string") return v;
      const field = isObj(v) ? (["seconds", "clock"] as const).find((k) => typeof v.get(k) === "number") : undefined;
      if (!field) throw new Unsaid("speak() takes texts, numbers, { seconds } and { clock }");
      return { [field]: (v as Obj).get(field) } as Said;
    }), recorded).join(" ");
  } catch (e) {
    throw e instanceof Unsaid ? new Stop(e.message) : e;
  }
}
const textRoom = (s: string) => { if (s.length > MOST_TEXT) throw new Stop(`a text holds ${MOST_TEXT} characters at most`); return s; };
const kindOf = (v: Value) => (v === null ? "undefined" : typeof v === "string" ? "string" : typeof v === "boolean" ? "boolean" : v instanceof Func ? "function" : isNumber(v) ? "number" : "object");
const copyOf = (v: Value): Value => (Array.isArray(v) || isObj(v) ? (Array.isArray(v) ? v.map(copyOf) : new Map(keysOf(v).map((k) => [keyOf(k), copyOf(v.get(keyOf(k)) ?? null)]))) : v);
const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const after = (a: Value, b: Value) => (isNumber(a) && isNumber(b) ? plain(a) > plain(b) : order(text(a), text(b)) > 0);
const tint = (v: Value | undefined, name: string) => { if (typeof v !== "string") whole(v, name); else if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) throw new Stop(`${name}() takes a colour such as RED or "#ff8800", and got "${v}"`); };

function weigh(v: Value, most: number, deep = 9): number {
  const items = Array.isArray(v) ? v : isObj(v) ? [...v.values()] : null;
  if (!items) return 1;
  if (deep === 0 || items.length >= most) return Infinity;
  return items.reduce<number>((n, item) => n + weigh(item, most, deep - 1), 1);
}
const canBeKept = (v: Value): boolean => (Array.isArray(v) ? v.every(canBeKept) : isObj(v) ? [...v.values()].every(canBeKept) : !(v instanceof Func));

const toNumber = (v: Value): Value => {
  if (isNumber(v)) return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v !== "string") return null;
  const found = (v.includes(".") ? /^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i : /^\s*[-+]?\d+/).exec(v)?.[0];
  return found === undefined ? null : v.includes(".") ? float(Number(found)) : toInt(Number(found));
};

export class Watch {
  readonly vm: Vm;
  readonly screen: Screen;
  s: State;
  onDo: (what: Do) => void = () => {};
  onSee: (what: { sees: string } | { misses: string } | { hears: string } | { finds: string; value: string }) => void = () => {};
  // A search rather than a test: a moment passes before each press, as with a finger, and a long wait skips what a fast
  // timer would do all night. It also minds what the round edge cuts off.
  exploring = false;
  private inEvent = false;

  constructor(readonly program: Program, { screen = FENIX_9_PRO, sensors, saved }: { screen?: Screen; sensors?: Obj; saved?: Map<string, Value> } = {}) {
    this.screen = screen;
    const table = this.natives(), find = ({ name }: Native): NativeFn => {
      const f = table[name];
      if (!f) throw new Error(`watch.ts has no ${name}`);
      return f;
    };
    const many: NativeFn[] = [];
    for (const n of [...MANY, ...TESTING]) many[n.id] = find(n);
    this.vm = new Vm(program, ONE.map((n) => { const f = find(n); return (v: Value) => f([v]); }), many, screen.width, screen.height);
    this.s = {
      slots: this.vm.slots, ms: 60_000, epochMs: MONDAY_MORNING_MS, random: 1, nextRandom: [], sensors: new Map([...allSensors(), ...(sensors ?? [])]), saved: cloned(saved ?? new Map()),
      closed: true, leaving: false, frame: emptyFrame(), layers: [newLayer(null)], dialogs: [], timers: [], nextTimer: 1, refreshing: false, saving: false, toast: null,
      kept: null, today: null, fresh: null, day: 0, alarms: new Map(), alarmTimers: new Map(), logs: [], said: "", tests: [], rules: [],
    };
  }

  get state(): State { return this.s; }
  set state(s: State) {
    this.s = s;
    this.vm.slots = s.slots;
  }

  open() {
    const { s } = this;
    Object.assign(s, { closed: false, leaving: false, frame: emptyFrame(), layers: [newLayer(null)], dialogs: [], timers: [], refreshing: false, saving: false, toast: null, kept: null, today: null, fresh: null, alarmTimers: new Map(), tests: [], rules: [] });
    const alarms = s.saved.get("~alarms");
    s.alarms = new Map(isObj(alarms ?? null) ? [...(alarms as Obj)].map(([name, ends]) => [String(name), ends as number]) : []);
    for (const name of s.alarms.keys()) this.wind(name);
    this.post(new Func(0, null), []);
    this.update();
  }

  private seconds() { return Math.floor(this.s.epochMs / 1000); }
  private dayNow() { return Math.floor(this.s.epochMs / DAY_MS); }
  private pass(ms: number) { this.s.ms += ms; this.s.epochMs += ms; }
  private top(): Layer { return this.s.layers.at(-1)!; }

  // ——— Player.mc

  private handler(name: EventName): Func | null {
    const own = this.top().on;
    if (own) { const f = own.get(name); return f instanceof Func ? f : null; }
    return this.appHandler(name);
  }
  private appHandler(name: EventName): Func | null {
    const fn = this.program.on[name];
    return fn === undefined ? null : new Func(fn, null);
  }

  private post(f: Func | null, args: Value[]): Value {
    if (!f || this.s.closed) return null;
    this.turnDay();
    const answer = this.vm.run(f, args);
    if (this.s.leaving) this.leave();
    else if (!this.s.saving && (this.s.kept || this.s.today)) {
      this.s.saving = true;
      this.timed("save", SAVE_MS, false);
    }
    return answer;
  }
  private send(name: EventName, args: Value[]): boolean {
    const f = this.handler(name);
    this.post(f, args);
    return f !== null;
  }

  private leave() {
    const { s } = this, last = this.appHandler("onClose");
    if (s.closed) return;
    s.leaving = false;
    this.turnDay();
    if (last) this.vm.run(last, []);
    this.saveKept();
    Object.assign(s, { closed: true, leaving: false, timers: [], dialogs: [], frame: emptyFrame(), toast: null });
  }

  private timed(then: Timer["then"], ms: number, again: boolean): number {
    ms = Math.max(SHORTEST_MS, ms);
    this.s.timers.push({ id: this.s.nextTimer, due: this.s.ms + ms, every: again ? ms : 0, then });
    return this.s.nextTimer++;
  }
  private forget(id: number) { this.s.timers = this.s.timers.filter((t) => t.id !== id); }

  private ring() {
    const { s } = this, due = s.timers.filter((t) => t.due <= s.ms);
    s.timers = s.timers.filter((t) => t.due > s.ms || t.every > 0);
    for (const t of due) if (t.every) t.due = t.due + t.every <= s.ms ? s.ms + t.every : t.due + t.every;
    for (const { then } of due) {
      if (s.closed) return;
      if (then instanceof Func) this.post(then, []);
      else if (then === "save") { s.saving = false; this.saveKept(); }
      else if (then !== "draw") this.alarmRings(then.alarm);
    }
    this.update();
  }

  private turnDay() {
    const { s } = this;
    if (!s.today || this.dayNow() === s.day) return;
    s.day = this.dayNow();
    for (const [k, v] of copyOf(s.fresh) as Obj) s.today.set(k, v);
  }

  update() {
    const { s } = this;
    for (let again = true; again && !s.closed && !s.dialogs.length;) {
      s.refreshing = false;
      this.turnDay();
      s.frame = emptyFrame();
      const f = this.handler("draw");
      if (f) {
        this.vm.drawing = true;
        try { this.vm.run(f, [], DRAW_STEPS); this.placeCard(true); } finally { this.vm.drawing = false; }
      }
      const layer = this.top(), moved = layer.focusable !== s.frame.focusable;
      layer.focusable = s.frame.focusable;
      again = moved && layer.focus >= 0;
      if (again) layer.focus = -1;
    }
  }

  private event(run: () => void, byHand = true) {
    if (this.s.closed) throw new Stop("the app is closed: reopen() opens it again");
    if (this.inEvent) throw new Stop("only a test can press things");
    this.inEvent = true;
    try {
      if (byHand && this.exploring && !this.s.dialogs.length) this.wait(FINGER_SECONDS);
      if (!this.s.closed) run();
      this.update();
      this.checkRules();
    } finally { this.inEvent = false; }
  }

  checkRules() {
    if (this.s.closed) return;
    for (const { name, holds } of this.s.rules) {
      let ok: boolean;
      try { ok = truth(this.vm.run(holds, [])); } catch (e) { if (e instanceof Stop) e.message = `the rule "${name}" stopped: ${e.message}`; throw e; }
      if (!ok) throw new Broken(name);
    }
  }

  // ——— What a hand or the time does

  act(what: Do) {
    this.onDo(what);
    const { s } = this;
    switch (what.do) {
      case "press": return this.event(() => this.press(what.what));
      case "tap": return this.event(() => { if (!s.dialogs.length) this.tap(toInt(what.x), toInt(what.y)); });
      case "type": return this.event(() => this.type(what.value));
      case "key": return this.event(() => this.key(what.name));
      case "swipe": return this.event(() => this.swipe(what.way));
      case "wait": return this.event(() => this.wait(what.seconds), false);
      case "reopen": {
        const wasIn = this.inEvent;
        if (wasIn) throw new Stop("only a test can reopen the app");
        this.leave();
        this.s.epochMs += what.seconds * 1000;
        // As a watch that was restarted, or now() would run past 32 bits after 24 days.
        this.s.ms = what.seconds >= DAY_MS / 1000 ? 60_000 : this.s.ms + what.seconds * 1000;
        this.open();
        // An alarm that ended meanwhile rings as soon as the app is open.
        if ([...s.alarms.values()].some((ends) => ends <= this.seconds())) this.wait(SHORTEST_MS / 1000);
        return this.checkRules();
      }
      case "pretend": {
        for (const [name, v] of what.that) {
          if (name === "random") s.nextRandom.push(...listOf(v, "pretend").map((n) => whole(n, "pretend")));
          else if (name === "time") {
            const at = typeof v === "string" && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(v) ? Date.parse(`${v.replace(" ", "T")}:00Z`) : NaN;
            if (Number.isNaN(at)) throw new Stop(`pretend() takes a time such as "2026-12-25 08:00", and got ${show(v)}`);
            s.epochMs = at;
          } else if (s.sensors.has(name)) s.sensors.set(name, v);
          else throw new Stop(`pretend() doesn't know ${String(name)}: it takes ${[...s.sensors.keys(), "random", "time"].join(", ")}`);
        }
        if (!s.closed) { this.update(); this.checkRules(); }
      }
    }
  }

  labels(): string[] {
    const { frame, dialogs } = this.s, dialog = dialogs.at(-1);
    if (dialog) return dialog.kind === "menu" ? dialog.items : dialog.kind === "confirm" ? ["Yes", "No"] : [];
    return [...(frame.rows?.items ?? []), ...frame.areas.filter((a) => typeof a.gets !== "number").map((a) => a.label), ...(frame.board?.labels.filter(Boolean) ?? [])];
  }

  private press(what: string | number) {
    const { s } = this, dialog = s.dialogs.at(-1), words = String(what);
    // A button can go away in the moment before the finger lands.
    if (this.exploring && typeof what === "string" && !this.labels().includes(words)) return;
    const missing = () => new Stop(`there is no ${show(what)} to press. ${this.labels().length ? `There is ${this.labels().slice(0, 12).map((l) => `"${l}"`).join(", ")}` : dialog?.kind === "ask" || dialog?.kind === "number" ? "The app asks for a value: use type()" : "Nothing on this screen can be pressed"}`);
    if (dialog?.kind === "menu") {
      const i = dialog.items.indexOf(words);
      if (i < 0) throw missing();
      if (dialog.ticks) { dialog.at = i; dialog.ticks[i] = !dialog.ticks[i]; return; }
      s.dialogs.pop();
      this.post(dialog.then, [i, words]);
      return;
    }
    if (dialog?.kind === "confirm" && (words === "Yes" || words === "No")) {
      s.dialogs.pop();
      if (words === "Yes") this.post(dialog.then, []);
      return;
    }
    if (dialog) throw missing();
    const { frame } = s, { rows, board } = frame, row = rows ? rows.items.indexOf(words) : -1;
    if (rows && row >= 0) {
      this.top().places.set(rows.title, row);
      this.post(rows.then, [row]);
      return;
    }
    const cell = !board ? -1 : typeof what === "number" && what >= 0 && what < board.count ? what : board.labels.indexOf(words);
    if (board && cell >= 0) return void this.tap(Math.floor(board.left + (cell % board.columns + 0.5) * board.size), Math.floor(board.top + (Math.floor(cell / board.columns) + 0.5) * board.size));
    const area = frame.areas.find((a) => a.label === words && typeof a.gets !== "number");
    if (!area) throw missing();
    this.tap(Math.floor((area.x + area.right) / 2), Math.floor((area.y + area.bottom) / 2));
  }

  private type(value: string | number) {
    const dialog = this.s.dialogs.at(-1);
    if (dialog?.kind === "ask") {
      this.s.dialogs.pop();
      this.post(dialog.then, [String(value)]);
    } else if (dialog?.kind === "number") {
      const n = Number(value), least = plain(dialog.least), most = plain(dialog.most);
      if (!(n >= least && n <= most)) throw new Stop(`${dialog.title} takes ${least} to ${most}, and this types ${value}`);
      this.s.dialogs.pop();
      this.post(dialog.then, [Number.isInteger(n) ? n : float(n)]);
    } else throw new Stop("type() answers ask() or askNumber(), and the app isn't asking");
  }

  private key(name: string) {
    const { s } = this, { frame } = s, dialog = s.dialogs.at(-1), layer = this.top();
    if (!["up", "down", "start", "back", "menu"].includes(name)) throw new Stop(`key() takes "up", "down", "start", "back" or "menu", and got "${name}"`);
    if (dialog) {
      if (name === "back") {
        s.dialogs.pop();
        if (dialog.kind === "menu" && dialog.ticks) this.post(dialog.then, [dialog.ticks]);
      }
      else if (dialog.kind === "menu" && name === "start") this.press(dialog.items[dialog.at]!);
      else if (dialog.kind === "menu" && name !== "menu") dialog.at = (dialog.at + (name === "down" ? 1 : dialog.items.length - 1)) % dialog.items.length;
      else if (dialog.kind === "confirm" && name === "start") this.press("Yes");
      else if (dialog.kind === "number" && name === "start") { s.dialogs.pop(); this.post(dialog.then, [dialog.value]); }
      else if (dialog.kind === "number" && name !== "menu") {
        const v = Math.min(plain(dialog.most), Math.max(plain(dialog.least), plain(dialog.value) + plain(dialog.step) * (name === "up" ? 1 : -1)));
        dialog.value = dialog.value instanceof Float || dialog.step instanceof Float ? float(v) : v;
      }
      return;
    }
    if (name === "menu") return void this.send("onMenu", []);
    if (name === "back") {
      if (this.handler("onBack") && truth(this.post(this.handler("onBack"), [])) || s.closed) return;
      if (s.layers.length > 1) this.closeLayer(); else this.leave();
      return;
    }
    if (name === "start") {
      if (frame.rows) return this.chooseRow(layer.places.get(frame.rows.title) ?? 0);
    } else if (this.scroll(name === "up" ? -1 : 1, true)) return;
    if (this.send("onButton", [name]) || frame.focusable === 0) return;
    let at = layer.focus < frame.focusable ? layer.focus : -1;
    if (name === "start") {
      if (at < 0 && !frame.mustChoose) at = frame.focusable - 1;
      const spot = frame.spots.find((x) => at >= x.first && at < x.first + x.count);
      if (spot) return void this.post(spot.then, spot.gets ?? [at - spot.first]);
      at = 0;
    } else if (at < 0) at = name === "down" ? 0 : frame.focusable - 1;
    else at = (at + (name === "down" ? 1 : frame.focusable - 1)) % frame.focusable;
    layer.focus = at;
  }

  private scroll(by: number, around: boolean): boolean {
    const { rows, pages } = this.s.frame, layer = this.top();
    if (rows) {
      const count = rows.items.length;
      if (!count) return true;
      const to = (layer.places.get(rows.title) ?? 0) + by;
      layer.places.set(rows.title, around ? (to + count) % count : Math.max(0, Math.min(count - 1, to)));
      return true;
    }
    if (pages < 2) return false;
    layer.page = (layer.page + (by > 0 ? 1 : pages - 1)) % pages;
    return true;
  }

  private swipe(way: string) {
    if (!["left", "right", "up", "down"].includes(way)) throw new Stop(`swipe() takes "left", "right", "up" or "down", and got "${way}"`);
    if (this.s.dialogs.length) { if (way === "right") this.s.dialogs.pop(); return; }
    if ((way === "up" || way === "down") && this.scroll(way === "up" ? 3 : -3, false)) return;
    if (!this.send("onSwipe", [way]) && way === "right") this.key("back");
  }

  private chooseRow(row: number) {
    const rows = this.s.frame.rows!, count = rows.items.length;
    if (!count) return;
    row = Math.max(0, Math.min(count - 1, row));
    this.top().places.set(rows.title, row);
    this.post(rows.then, [row]);
  }

  private tap(x: number, y: number) {
    const { areas, board } = this.s.frame, area = areas.findLast((a) => x >= a.x && y >= a.y && x < a.right && y < a.bottom);
    if (area) {
      this.top().focus = -1;
      if (typeof area.gets === "number") this.chooseRow(area.gets); else this.post(area.then, area.gets);
      return;
    }
    const cell = board?.then ? this.cellAt(x, y) : -1;
    if (cell >= 0) this.post(board!.then, [cell]); else this.send("onTap", [x, y]);
  }

  private cellAt(x: number, y: number): number {
    const b = this.s.frame.board;
    if (!b || x < b.left || y < b.top) return -1;
    const column = Math.floor((x - b.left) / b.size), i = Math.floor((y - b.top) / b.size) * b.columns + column;
    return column < b.columns && i < b.count ? i : -1;
  }

  private wait(seconds: number) {
    const { s } = this, until = s.ms + Math.round(seconds * 1000);
    // Timers stand still under a menu or a question.
    for (let rings = 0, redraws = 0; !s.closed && !s.dialogs.length;) {
      const next = s.timers.reduce<Timer | null>((a, b) => (a && a.due <= b.due ? a : b), null);
      if (!next || next.due > until) break;
      if (next.then === "draw" && ++redraws > MOST_REDRAWS) next.due = Math.max(next.due, until);
      if (++rings > MOST_RINGS && this.exploring) { for (const t of s.timers) t.due = Math.max(t.due, until); }
      else if (rings > MOST_RINGS) throw new Stop(`wait(${seconds}): more than ${MOST_RINGS} timers end in that time. reopen(${seconds}) lets it pass with the app closed`);
      if (next.due > s.ms) this.pass(next.due - s.ms);
      this.ring();
    }
    if (until > s.ms) this.pass(until - s.ms);
  }

  private closeLayer(): boolean {
    if (this.s.layers.length < 2) return false;
    this.s.layers.pop();
    this.s.frame = emptyFrame();
    return true;
  }

  shows(words: string): boolean {
    const { frame, dialogs, toast, ms } = this.s, dialog = dialogs.at(-1);
    const texts = !dialog ? [...frame.texts, ...frame.below, ...(toast && ms < toast.ends ? [toast.words] : [])] : dialog.kind === "menu" ? [dialog.title, ...dialog.items, ...dialog.notes] : dialog.kind === "ask" ? [dialog.start] : dialog.kind === "confirm" ? [dialog.title, "Yes", "No"] : [dialog.title, text(dialog.value)];
    return texts.some((t) => t.includes(words));
  }
  texts(): string[] {
    const { frame, dialogs } = this.s, dialog = dialogs.at(-1);
    return this.s.closed ? [] : !dialog ? [...frame.texts, ...frame.below] : dialog.kind === "ask" ? [dialog.start] : dialog.kind === "menu" ? [dialog.title, ...dialog.items, ...dialog.notes] : dialog.kind === "confirm" ? [dialog.title] : [dialog.title, text(dialog.value)];
  }

  // ——— Keeper.mc

  private save(key: string, v: Value, name: string) {
    if (weigh(v, MOST_KEPT) > MOST_KEPT) throw new Stop(`${name}: it holds more than ${MOST_KEPT} values, or lists more than 8 deep`);
    if (!canBeKept(v)) throw new Stop(`${name}: only numbers, texts, lists and objects can be kept`);
    this.s.saved.set(key, copyOf(v));
  }
  private saveKept() {
    if (this.s.kept) this.save("~keep", this.s.kept, "keep()");
    if (this.s.today) this.save("~today", obj({ day: this.s.day, value: this.s.today }), "keep()");
  }
  private filled(into: Obj, saved: Value) {
    if (!isObj(saved)) return;
    for (const [key, was] of into) {
      const now = saved.get(key) ?? null;
      if (now !== null && (was === null || (kindOf(was) === kindOf(now) && Array.isArray(was) === Array.isArray(now)))) into.set(key, copyOf(now));
    }
  }
  private wind(name: string) {
    const left = this.s.alarms.get(name)! - this.seconds();
    this.s.alarmTimers.set(name, this.timed({ alarm: name }, Math.max(0, left) * 1000, false));
  }
  private alarmRings(name: string) {
    if (!this.s.alarms.delete(name)) return;
    this.s.alarmTimers.delete(name);
    this.s.saved.set("~alarms", new Map(this.s.alarms));
    this.post(this.appHandler("onAlarm"), [name]);
  }

  // ——— Natives.mc and Widgets.mc

  private below(n: number): number {
    const { s } = this;
    s.random = (Math.imul(s.random, 1103515245) + 12345) & 0x7fffffff;
    return ((s.random >> 8) & 0x3fffff) % n;
  }
  private chosen(n: number): number {
    const next = this.s.nextRandom.shift();
    return next === undefined ? this.below(n) : ((next % n) + n) % n;
  }

  private spot(count: number, then: Func | null, gets: Value[] | null, mustChoose: boolean) {
    const { frame } = this.s;
    frame.spots.push({ first: frame.focusable, count, then, gets });
    frame.focusable += count;
    frame.mustChoose ||= mustChoose;
  }
  private button(label: string, x: number, y: number, w: number, h: number, then: Func | null, gets: Value[], mustChoose: boolean) {
    this.whole("a button", label, w * 0.94, h);
    this.s.frame.texts.push(label);
    this.s.frame.areas.push({ label, x, y, right: x + w, bottom: y + h, then, gets });
    this.spot(1, then, gets, mustChoose);
    this.vm.spend(8);
  }
  private inside(what: string, past: number) {
    if (this.exploring && past > this.screen.width * EDGE_ROOM) throw new Cut(what, past);
  }
  private whole(part: string, words: string, w: number, h: number) {
    if (this.exploring && cutShort(words, w, h, this.screen)) throw new Short(part, words);
  }
  private heading(part: string, words: string, y: number) {
    const line = this.screen.height * SMALLEST_LINE;
    if (cutShort(words, this.wideAt(y - line * 0.4), line, this.screen)) this.whole(`the title of ${part}`, words, this.wideAt(y - line * 0.85), line * 2.1);
  }
  private wideAt(y: number): number {
    const { width, height, round } = this.screen;
    if (!round) return width * 0.94;
    const from = Math.abs(y * 2 / height - 1);
    return from >= 1 ? 0 : width * Math.sqrt(1 - from * from) * 0.94;
  }

  private placeCard(alone: boolean) {
    const { frame } = this.s, { card } = frame, { width, height } = this.screen;
    frame.card = null;
    if (!card) return;
    const down = !alone ? 0 : card.note ? 0.11 : 0.18;
    try {
      this.heading("card()", card.title, height * (0.17 + down));
      this.whole("the value of card()", card.value, Math.min(width * 0.86, this.wideAt(height * (0.56 + down))), height * 0.32);
      if (card.note) this.whole("the note of card()", card.note, Math.min(width * 0.84, this.wideAt(height * (0.705 + down))), height * 0.17);
    } catch (e) { if (e instanceof Stop) e.at = card.at; throw e; }
  }

  private natives(): Record<string, NativeFn> {
    const vm = () => this.vm, spend = (steps: number) => vm().spend(Math.max(0, Math.trunc(steps)));
    const around = (name: string) => { if (!vm().drawing) throw new Stop(`${name}() only works in draw()`); };
    const canvas = (name: string) => { around(name); this.s.frame.shared = true; this.placeCard(false); };
    const nums = (v: Value[], from: number, count: number, name: string) => { for (let i = from; i < from + count; i++) numberOf(v[i], name); };
    // A drawing call that leaves nothing to press or read.
    const shape = (name: string, from = 0, count = 99): NativeFn => (v) => { canvas(name); nums(v, from, Math.min(count, v.length - from), name); return null; };
    const cornersPast = (v: Value[], at: number, rounding: number) => {
      const [x, y, w, h] = v.slice(at, at + 4).map((n) => plain(n as number)) as [number, number, number, number], inset = h * rounding;
      return pastEdge(x + inset, y + inset, w - 2 * inset, h - 2 * inset, this.screen);
    };
    const best = (values: Value[], name: string, most: boolean) => { nums(values, 0, values.length, name); return values.reduce((a, b) => ((most ? plain(b as number) > plain(a as number) : plain(b as number) < plain(a as number)) ? b : a)); };
    const maths = (name: string, f: (x: number) => number): NativeFn => ([v]) => toInt(f(num(v, name)));
    const fraction = (name: string, f: (x: number) => number): NativeFn => ([v]) => float(f(num(v, name)));
    const said = (words: Value | undefined) => { this.s.frame.texts.push(text(words ?? null)); };
    const part = (v: Value[], size: number, name: string): [number, number] => {
      let from = v[1] !== null && v[1] !== undefined ? whole(v[1], name) : 0, to = v[2] !== null && v[2] !== undefined ? whole(v[2], name) : size;
      if (from < 0) from = Math.max(0, from + size);
      if (to < 0) to += size;
      return [from, Math.min(to, size)];
    };
    const indexOf = ([from = null, wanted = null]: Value[]) => {
      if (typeof from === "string") return from.indexOf(text(wanted));
      const a = listOf(from, "indexOf");
      spend(typeof wanted === "number" ? a.length / 3 : a.length / 2);
      return a.findIndex((item) => same(item, wanted));
    };
    const sensor = (name: string): NativeFn => () => copyOf(this.s.sensors.get(name) ?? null);
    const spotOn = (v: Value | undefined, name: string): [number, number] => {
      const lat = isObj(v ?? null) ? (v as Obj).get("lat") : null, lon = isObj(v ?? null) ? (v as Obj).get("lon") : null;
      if (!isNumber(lat) || !isNumber(lon)) throw new Stop(`${name}() takes two places such as { lat: 51.5, lon: -0.12 }, and got ${text(v ?? null)}`);
      return [plain(lat) * Math.PI / 180, plain(lon) * Math.PI / 180];
    };
    const push = (dialog: Dialog) => { this.s.dialogs.push(dialog); return null; };
    const pickFrom = (name: "menu" | "tick"): NativeFn => ([title = null, v, f]) => {
      const list = listOf(v, name), then = funcOf(f, name), field = (item: Value, key: string) => (isObj(item) ? item.get(key) ?? null : null);
      if (list.length > MOST_IN_MENU) throw new Stop(`${name}() holds ${MOST_IN_MENU} items at most: use rows() for more`);
      if (!list.length) return null;
      const items = list.map((item) => text(isObj(item) ? field(item, "text") : item)), notes = list.map((item) => field(item, "note")).filter((n) => n !== null).map(text);
      return push({ kind: "menu", title: text(title), items, notes, at: 0, then, ticks: name === "tick" ? list.map((item) => field(item, "done") === true) : null });
    };
    const colorOnly = (name: string): NativeFn => ([v]) => { around(name); tint(v, name); return null; };
    const onlyTexts = (name: string, v: Value | undefined) => { if (typeof v !== "string") throw new Stop(`${name}() takes a text, and got ${show(v ?? null)}`); return v; };
    const timer = (name: string, again: boolean): NativeFn => ([f, ms]) => {
      if (this.s.timers.length >= MOST_TIMERS) throw new Stop(`too many timers: ${MOST_TIMERS} at most`);
      const then = funcOf(f, name);
      return this.timed(then ?? "draw", whole(ms, name), again);
    };
    const act = (what: Do) => { this.act(what); return null; };

    return {
      ".length": ([v = null]) => {
        if (Array.isArray(v) || typeof v === "string") return v.length;
        const own = isObj(v) ? v.get("length") : null;
        if (typeof own === "number") return own;
        throw new Stop(`only lists and texts have a length, and this is ${text(v)}`);
      },
      "Math.floor": maths("Math.floor", Math.floor), "Math.ceil": maths("Math.ceil", Math.ceil), "Math.round": maths("Math.round", (x) => Math.floor(Math.fround(x + 0.5))), "Math.trunc": maths("Math.trunc", Math.trunc),
      "Math.abs": ([v]) => { const n = numberOf(v, "Math.abs"); return typeof n === "number" ? Math.abs(n) | 0 : float(Math.abs(n.v)); },
      "Math.sqrt": ([v]) => { if (num(v, "Math.sqrt") < 0) throw new Stop("Math.sqrt() needs a number from 0 up"); return float(Math.sqrt(num(v, "Math.sqrt"))); },
      "Math.sin": fraction("Math.sin", Math.sin), "Math.cos": fraction("Math.cos", Math.cos),
      "Math.random": () => float(this.below(4194304) / 4194304),
      "Math.min": (v) => best(v, "Math.min", false), "Math.max": (v) => best(v, "Math.max", true),
      ...Object.fromEntries(([["Math.most", "Math.max", true], ["Math.least", "Math.min", false]] as const).map(([name, called, most]): [string, NativeFn] => [name, ([v]) => {
        const a = listOf(v, called);
        spend(a.length * 2 / 3);
        if (!a.length) throw new Stop(`${called}() of an empty list`);
        return best(a, called, most);
      }])),
      "Math.pow": ([a, b]) => { const x = numberOf(a, "Math.pow"), y = numberOf(b, "Math.pow"), v = Math.fround(plain(x) ** plain(y)); return typeof x === "number" && typeof y === "number" && y >= 0 && Math.abs(v) < 16777216 ? Math.round(v) : float(v); },
      "Math.atan2": ([a, b]) => float(Math.atan2(num(a, "Math.atan2"), num(b, "Math.atan2"))),
      random: ([v]) => { const n = whole(v, "random"); return n < 1 ? 0 : this.chosen(n); },
      pick: ([v]) => { const a = listOf(v, "pick"); return a.length ? a[this.chosen(a.length)]! : null; },
      seed: ([v]) => { this.s.random = whole(v, "seed") >>> 0; return null; },
      shuffle: ([v]) => { const a = listOf(v, "shuffle"); spend(a.length / 2); for (let i = a.length - 1; i > 0; i--) { const j = this.below(i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; },
      range: ([v]) => { const n = whole(v, "range"); room(n); spend(n / 4); return Array.from({ length: Math.max(0, n) }, (_, i) => i); },
      sum: ([v]) => { const a = listOf(v, "sum"); spend(a.length / 3); nums(a, 0, a.length, "sum"); return a.reduce<Value>((x, y) => (typeof x === "number" && typeof y === "number" ? (x + y) | 0 : float(plain(x as number) + plain(y as number))), 0); },
      count: ([v, wanted = null]) => { const a = listOf(v, "count"); spend(a.length / 2); return a.filter((x) => same(x, wanted)).length; },
      clamp: ([v, least, most]) => { const n = numberOf(v, "clamp"), a = numberOf(least, "clamp"), b = numberOf(most, "clamp"); return plain(n) < plain(a) ? a : plain(n) > plain(b) ? b : n; },
      around: ([a, b, c, corners]) => {
        const i = whole(a, "around"), columns = whole(b, "around"), count = whole(c, "around");
        if (columns < 1) throw new Stop("around() needs at least 1 column");
        spend(4);
        const x = i % columns, y = Math.trunc(i / columns), ways = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const;
        return ways.slice(0, corners === true ? 8 : 4).flatMap(([dx, dy]) => { const to = (y + dy) * columns + x + dx; return x + dx >= 0 && x + dx < columns && y + dy >= 0 && to < count ? [to] : []; });
      },
      inRow: ([list, c, who = null, n]) => {
        const cells = listOf(list, "inRow"), columns = whole(c, "inRow"), need = whole(n, "inRow");
        if (columns < 1 || need < 1) return null;
        if (cells.length > MOST_CELLS) throw new Stop(`inRow() is for boards of ${MOST_CELLS} cells at most`);
        spend(cells.length * 2);
        const is = (x: number, y: number) => x >= 0 && x < columns && y >= 0 && y * columns + x < cells.length && same(cells[y * columns + x]!, who);
        for (let i = 0; i < cells.length; i++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]] as const) {
          const x = i % columns, y = Math.trunc(i / columns);
          if (!is(x, y) || is(x - dx, y - dy)) continue;
          const found = Array.from({ length: need }, (_, k) => k).filter((k) => is(x + dx * k, y + dy * k));
          if (found.length === need) return found.map((k) => (y + dy * k) * columns + x + dx * k);
        }
        return null;
      },

      String: ([v = null]) => text(v), Number: ([v = null]) => toNumber(v), parseInt: ([v = null]) => { const n = toNumber(v); return n === null ? null : toInt(plain(n as number)); }, isNaN: ([v = null]) => toNumber(v) === null,
      typeof: ([v = null]) => kindOf(v), "Array.isArray": ([v]) => Array.isArray(v),
      Array: ([v]) => { const n = whole(v, "Array"); room(n); return Array.from({ length: Math.max(0, n) }, () => null); },
      "Object.keys": ([v = null]) => (isObj(v) ? keysOf(v) : listOf(v, "Object.keys").map((_, i) => i)),
      "Object.values": ([v = null]) => (isObj(v) ? keysOf(v).map((k) => v.get(keyOf(k)) ?? null) : [...listOf(v, "Object.values")]),
      copy: ([v = null]) => { const n = weigh(v, MOST_ITEMS); if (n > MOST_ITEMS) throw new Stop(`copy() takes ${MOST_ITEMS} values at most, and lists up to 8 deep`); spend(n * 3 / 4 + 3); return copyOf(v); },
      ".pop": ([v]) => listOf(v, "pop").pop() ?? null,
      ".shift": ([v]) => { const a = listOf(v, "shift"); spend(a.length / 2); return a.shift() ?? null; },
      ".reverse": ([v]) => { const a = listOf(v, "reverse"); spend(a.length / 5); return a.reverse(); },
      ".push": ([v, ...more]) => { const a = listOf(v, "push"); room(a.length + more.length); return a.push(...more); },
      ".pushAll": ([v, w]) => { const a = listOf(v, "push"), more = listOf(w, "push"); room(a.length + more.length); return a.push(...more); },
      ".unshift": ([v, item = null]) => { const a = listOf(v, "unshift"); room(a.length + 1); spend(a.length / 2); return a.unshift(item); },
      ".indexOf": indexOf, ".includes": (v) => indexOf(v) >= 0,
      ".slice": (v) => { const from = v[0] ?? null; if (typeof from === "string") { const [a, b] = part(v, from.length, "slice"); return a < b ? from.slice(a, b) : ""; } const list = listOf(from, "slice"), [a, b] = part(v, list.length, "slice"); return a < b ? list.slice(a, b) : []; },
      ".splice": ([v, at, n, ...more]) => {
        const a = listOf(v, "splice"), size = a.length;
        let from = whole(at, "splice");
        from = Math.min(size, from < 0 ? Math.max(0, from + size) : from);
        room(size + more.length + 3);
        spend(size * 3 / 4);
        return a.splice(from, n === undefined ? size - from : Math.max(0, whole(n, "splice")), ...more);
      },
      ".join": ([v, by]) => { const a = listOf(v, "join"); spend(a.length); return textRoom(a.map((x) => (x === null ? "" : text(x))).join(by === undefined ? "," : text(by))); },
      ".concat": ([v, more = null]) => { const a = listOf(v, "concat"); if (Array.isArray(more)) room(a.length + more.length); return Array.isArray(more) ? [...a, ...more] : [...a, more]; },
      ".fill": ([v, x = null]) => { const a = listOf(v, "fill"); spend(a.length / 4); return a.fill(x); },
      ".sort": ([v]) => {
        const a = listOf(v, "sort");
        spend(a.length < 50 ? a.length * a.length / 2 : MOST_SORTED);
        let steps = 0;
        for (let i = 1; i < a.length; i++) {
          const item = a[i]!;
          let j = i - 1;
          for (; j >= 0 && after(a[j]!, item); j--) { a[j + 1] = a[j]!; steps++; }
          a[j + 1] = item;
          if (steps > MOST_SORTED) throw new Stop("this list is too long to sort in one go: give sort() a function, such as (a, b) => a - b");
        }
        return a;
      },
      "Text.order": ([a = null, b = null]) => { if (typeof a !== "string" || typeof b !== "string") throw new Stop(`a text can only be compared with another text, and this compares ${show(a)} with ${show(b)}`); return order(a, b); },
      ".localeCompare": ([a = null, b = null]) => order(text(a).toLowerCase(), text(b).toLowerCase()) || order(text(b), text(a)),
      ".toUpperCase": ([v = null]) => text(v).toUpperCase(), ".toLowerCase": ([v = null]) => text(v).toLowerCase(), ".trim": ([v = null]) => text(v).replace(/^ +| +$/g, ""),
      ".split": ([v = null, by = null]) => { const out = text(v).split(text(by)); spend(out.length); return out; },
      ".substring": (v) => { const s = text(v[0]!), [a, b] = part(v, s.length, "substring"); return a < b ? s.slice(a, b) : ""; },
      ".charAt": ([v = null, i]) => text(v)[whole(i, "charAt")] ?? "",
      ".startsWith": ([v = null, by = null]) => text(v).startsWith(text(by)),
      ".padStart": ([v = null, n, by]) => { let s = text(v); const size = whole(n, "padStart"), pad = by === undefined ? " " : text(by); if (pad && size <= 200) while (s.length < size) s = pad + s; return s; },
      ".repeat": ([v = null, n]) => { const s = text(v), times = Math.max(0, whole(n, "repeat")); if (times * s.length > MOST_TEXT) throw new Stop(`a text holds ${MOST_TEXT} characters at most`); spend(times); return s.repeat(times); },
      ".replace": ([v = null, old = null, by = null]) => { const s = text(v), at = s.indexOf(text(old)); return at < 0 ? s : s.slice(0, at) + text(by) + s.slice(at + text(old).length); },
      ".toFixed": ([v, n]) => { const digits = n === undefined ? 0 : whole(n, "toFixed"); if (digits < 0 || digits > 6) throw new Stop("toFixed() takes 0 to 6"); return num(v, "toFixed").toFixed(digits); },

      color: colorOnly("color"), clear: colorOnly("clear"),
      text: (v) => {
        canvas("text");
        nums(v, 1, 2, "text");
        said(v[0]);
        const words = text(v[0]!), whole = (at: number, otherwise: number) => (typeof v[at] === "number" ? v[at] : otherwise);
        this.inside(`"${words}"`, textPastEdge(words, plain(v[1] as number), plain(v[2] as number), whole(3, 2), whole(4, 1), this.screen));
        return null;
      },
      paragraph: (v) => { canvas("paragraph"); nums(v, 1, 4, "paragraph"); said(v[0]); this.whole("the paragraph()", text(v[0]!), plain(v[3] as number), plain(v[4] as number)); spend(text(v[0]!).length / 4); return null; },
      rect: shape("rect"), box: shape("box"), circle: shape("circle"), ring: shape("ring"), arc: shape("arc"), line: shape("line"), gauge: (v) => { around("gauge"); nums(v, 0, v.length, "gauge"); return null; },
      bars: (v) => { shape("bars", 1, 4)(v); this.inside("the bars()", cornersPast(v, 1, 0)); spend(listOf(v[0], "bars").length * 3 / 2); return null; },
      plot: (v) => { shape("plot", 1, 4)(v); this.inside("the plot()", cornersPast(v, 1, 0)); spend(listOf(v[0], "plot").length * 3 / 2); return null; },
      pixels: (v) => { shape("pixels", 1, 3)(v); const rows = listOf(v[0], "pixels").map(text), colors = v[4]; spend(rows.length * Math.max(0, ...rows.map((r) => r.length))); if (isObj(colors ?? null)) for (const c of new Set(rows.join(""))) if ((colors as Obj).get(c) != null) tint((colors as Obj).get(c), "pixels"); return null; },
      playingCard: (v) => { shape("playingCard", 1, 3)(v); if (v[0] !== null) { const c = whole(v[0], "playingCard"); this.s.frame.texts.push(["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"][Math.abs(c) % 13]!); } spend(12); return null; },
      button: (v) => { canvas("button"); nums(v, 1, 4, "button"); this.inside(`the button "${text(v[0]!)}"`, cornersPast(v, 1, BUTTON_ROUNDING)); this.button(text(v[0]!), num(v[1], "button"), num(v[2], "button"), num(v[3], "button"), num(v[4], "button"), funcOf(v[5], "button"), [], false); return null; },
      grid: (v) => {
        canvas("grid");
        const cells = listOf(v[0], "grid"), columns = whole(v[1], "grid"), colors = listOf(v[2], "grid"), labels = v[3] ?? null, then = funcOf(v[4], "grid"), { width, height, round } = this.screen;
        if (columns < 1 || !cells.length) return null;
        spend(cells.length * 2);
        const rows = Math.floor((cells.length + columns - 1) / columns), size = Math.trunc(round ? width * 0.92 / Math.sqrt(columns * columns + rows * rows) : Math.min(width * 0.92 / columns, height * 0.92 / rows));
        if (size < 1) return null;
        const words = cells.map((cell) => {
          const pair = Array.isArray(cell) && cell.length === 2 ? cell : null, of = pair ? pair[0]! : cell;
          const color = typeof of === "number" && of >= 0 ? colors[of] : typeof of === "string" ? colors[0] : undefined;
          if (color !== undefined && color !== null) tint(color, "grid");
          const own = pair?.[1] ?? (Array.isArray(labels) && typeof of === "number" ? labels[of] : typeof of === "string" ? of : null);
          return own === null || own === undefined ? "" : text(own);
        });
        this.s.frame.texts.push(...words.filter(Boolean));
        this.s.frame.board = { left: Math.trunc((width - size * columns) / 2), top: Math.trunc((height - size * rows) / 2), size, columns, count: cells.length, labels: words, then };
        if (then) this.spot(cells.length, then, null, true);
        return null;
      },
      cellAt: ([x, y]) => this.cellAt(whole(x, "cellAt"), whole(y, "cellAt")),
      list: ([v, at, title]) => {
        canvas("list");
        const items = listOf(v, "list"), chosen = whole(at, "list");
        spend(12);
        items.forEach((item, i) => (Math.abs(i - chosen) <= (i < chosen && title !== undefined ? 1 : 2) ? this.s.frame.texts : this.s.frame.below).push(text(item)));
        const { height } = this.screen, high = Math.trunc(height / 6);
        for (const item of items) this.whole("list()", text(item), this.wideAt(height / 2 + high * 0.3) * 0.88, high);
        if (title !== undefined) { said(title); this.heading("list()", text(title), height * 0.13); }
        return null;
      },
      rows: ([t = null, v, f]) => {
        canvas("rows");
        const { frame } = this.s, title = text(t), items = listOf(v, "rows"), then = funcOf(f, "rows"), { width, height } = this.screen, { places } = this.top(), high = height * 0.172;
        const chosen = Math.max(0, Math.min(items.length - 1, places.get(title) ?? 0));
        places.set(title, chosen);
        const words = items.map((item) => (isObj(item) ? text(item.get("text") ?? null) : text(item)));
        const roomOnceChosen = this.wideAt(height * 0.53 + high * 0.3) * 0.92;
        items.forEach((item, i) => {
          const note = isObj(item) ? item.get("note") ?? null : null, left = isObj(item) && (item.get("done") ?? null) !== null ? roomOnceChosen - high * 0.64 : roomOnceChosen;
          this.whole("rows()", words[i]!, left * 0.94, note === null ? high : high * 0.5);
          if (note !== null) this.whole("the note in rows()", text(note), left * 0.9, high * 0.4);
        });
        this.heading("rows()", title, height * 0.13);
        items.forEach((item, i) => {
          const y = height * 0.53 + (i - chosen) * high, seen = i > chosen - 2 && i <= chosen + 2 && y <= height, note = isObj(item) ? item.get("note") ?? null : null;
          (seen ? frame.texts : frame.below).push(words[i]!, ...(note === null ? [] : [text(note)]));
          if (!seen) return;
          if (isObj(item) && i !== chosen && (item.get("color") ?? null) !== null) tint(item.get("color"), "rows");
          frame.areas.push({ label: words[i]!, x: 0, y: y - high / 2, right: width, bottom: y + high / 2, then: null, gets: i });
          spend(16);
        });
        frame.texts.push(title, ...(items.length ? [] : ["Nothing here"]));
        frame.rows = { title, items: words, then };
        return null;
      },
      card: ([title = null, value = null, note = null]) => {
        around("card");
        const { frame } = this.s;
        said(title);
        said(value);
        if (note !== null) said(note);
        if (frame.card) { frame.shared = true; this.placeCard(false); }
        frame.card = { title: text(title), value: text(value), note: note === null ? "" : text(note), at: vm().lastCallAt };
        if (frame.shared) this.placeCard(false);
        spend(14);
        return null;
      },
      buttons: ([v, f]) => {
        canvas("buttons");
        const labels = listOf(v, "buttons"), then = funcOf(f, "buttons"), count = labels.length, { width, height } = this.screen;
        if (!count) return null;
        if (count > 3) throw new Stop("buttons() has room for 3 at most: use choices() or rows() for more");
        const gap = width * 0.025, w = count === 1 ? width * 0.42 : (this.wideAt(height * 0.855) * 0.93 - gap * (count - 1)) / count, left = (width - w * count - gap * (count - 1)) / 2;
        labels.forEach((label, i) => this.button(text(label), left + i * (w + gap), height * 0.725, w, height * 0.135, then, [i], false));
        return null;
      },
      choices: ([question = null, v, f]) => {
        canvas("choices");
        const options = listOf(v, "choices").map(text), then = funcOf(f, "choices"), count = options.length, { width, height } = this.screen;
        if (count < 1 || count > 4) throw new Stop("choices() takes 1 to 4 options: use rows() for more");
        said(question);
        const brief = count === 4 && options.every((o) => o.length <= 8), from = brief ? 0.5 : count === 4 ? 0.38 : count === 3 ? 0.46 : 0.54, high = brief ? 0.165 : count === 4 ? 0.118 : 0.135;
        this.whole("the question of choices()", text(question), width * 0.72, height * (from - 0.1));
        options.forEach((label, i) => {
          const y = height * (from + (high + 0.02) * (brief ? Math.floor(i / 2) : i)), w = brief ? width * 0.335 : Math.min(width * 0.82, this.wideAt(y + height * high) * 0.96);
          this.button(label, brief ? width * (i % 2 === 0 ? 0.155 : 0.51) : (width - w) / 2, y, w, height * high, then, [i], true);
        });
        return null;
      },
      letters: ([f, colors = null, typing]) => {
        canvas("letters");
        const then = funcOf(f, "letters"), { width, height } = this.screen, h = height * 0.115;
        ["qwertyuiop", "asdfghjkl", "zxcvbnm", "<>"].slice(0, typing === false ? 3 : 4).forEach((keys, row) => {
          const w = width * (row === 3 ? 0.27 : 0.0875), left = (width - keys.length * w) / 2, y = height * 0.44 + row * h;
          [...keys].forEach((key, i) => {
            if (isObj(colors) && (colors.get(key) ?? null) !== null) tint(colors.get(key), "letters");
            this.s.frame.areas.push({ label: key === "<" ? "DEL" : key === ">" ? "OK" : key, x: left + i * w, y, right: left + (i + 1) * w, bottom: y + h, then, gets: [key] });
            this.spot(1, then, [key], true);
          });
        });
        spend(26 * 7);
        return null;
      },
      pages: ([v]) => { around("pages"); const count = whole(v, "pages"), layer = this.top(); this.s.frame.pages = count; if (layer.page >= count) layer.page = 0; return layer.page; },
      screen: ([v = null]) => {
        const on = v instanceof Func ? obj({ draw: v }) : v;
        if (!isObj(on) || !(on.get("draw") instanceof Func)) throw new Stop("screen() takes a function that draws, or an object such as { draw, onTap }");
        if (vm().drawing) throw new Stop("screen() only works outside draw(): call it when something is pressed");
        if (this.s.layers.length >= MOST_SCREENS) throw new Stop("screen(): too many on top of each other");
        this.s.layers.push(newLayer(on));
        return null;
      },
      back: () => { if (!this.closeLayer()) this.s.leaving = true; return null; },
      exit: () => { this.s.leaving = true; return null; },
      menu: pickFrom("menu"), tick: pickFrom("tick"),
      ask: ([start = null, f]) => push({ kind: "ask", start: text(start), then: funcOf(f, "ask") }),
      confirm: ([question = null, f]) => push({ kind: "confirm", title: text(question), then: funcOf(f, "confirm") }),
      askNumber: ([title = null, v, a, b, f, by]) => {
        const start = numberOf(v, "askNumber"), least = numberOf(a, "askNumber"), most = numberOf(b, "askNumber"), step = by === undefined ? 1 : numberOf(by, "askNumber");
        this.heading("askNumber()", text(title), this.screen.height * 0.13);
        return push({ kind: "number", title: text(title), value: plain(start) < plain(least) ? least : plain(start) > plain(most) ? most : start, least, most, step, then: funcOf(f, "askNumber") });
      },
      toast: ([v = null]) => { const { height } = this.screen; this.whole("toast()", text(v), this.wideAt(height * 0.88) - height / 12, height * 0.17); this.s.toast = { words: text(v), ends: this.s.ms + TOAST_MS }; this.timed("draw", TOAST_MS + SHORTEST_MS, false); return null; },
      "console.log": ([v = null]) => { this.s.logs.push(text(v)); if (this.s.logs.length > MOST_LOGS) this.s.logs.shift(); return null; },
      vibrate: ([v]) => { if (Array.isArray(v)) v.slice(0, 8).forEach((ms) => whole(ms, "vibrate")); else whole(v, "vibrate"); return null; },
      beep: ([v]) => { whole(v, "beep"); return null; }, tone: ([hz, ms]) => { whole(hz, "tone"); whole(ms, "tone"); return null; }, light: () => null, host: () => null,
      speak: (parts) => { this.s.said = aloud(parts, this.program.sentences); return null; },

      setInterval: timer("setInterval", true), setTimeout: timer("setTimeout", false), clearInterval: ([v]) => { if (typeof v === "number") this.forget(v); return null; },
      refresh: ([v]) => { const ms = whole(v, "refresh"); if (!this.s.refreshing) { this.s.refreshing = true; this.timed("draw", ms, false); } return null; },
      save: ([k = null, v = null]) => { this.save(text(k), v, "save()"); return null; },
      load: ([k = null, otherwise]) => { const v = this.s.saved.get(text(k)) ?? null; return v === null && otherwise !== undefined ? otherwise : copyOf(v); },
      keep: ([v = null]) => {
        if (!isObj(v)) throw new Stop("keep() takes an object, such as keep({ notes: [] })");
        if (this.s.kept) throw new Stop("keep() works once in an app: put everything in one object");
        this.filled(v, this.s.saved.get("~keep") ?? null);
        this.s.kept = v;
        return v;
      },
      keepToday: ([v = null]) => {
        if (!isObj(v)) throw new Stop("keepToday() takes an object, such as keepToday({ glasses: 0 })");
        if (this.s.today) throw new Stop("keepToday() works once in an app: put everything in one object");
        this.s.fresh = copyOf(v) as Obj;
        this.s.day = this.dayNow();
        const saved = this.s.saved.get("~today") ?? null;
        if (isObj(saved) && saved.get("day") === this.s.day) this.filled(v, saved.get("value") ?? null);
        this.s.today = v;
        return v;
      },
      alarm: ([n = null, v]) => {
        const { s } = this, name = text(n), seconds = whole(v, "alarm"), timer = s.alarmTimers.get(name);
        if (timer !== undefined) this.forget(timer);
        s.alarmTimers.delete(name);
        s.alarms.delete(name);
        if (seconds > 0) { s.alarms.set(name, this.seconds() + seconds); this.wind(name); }
        s.saved.set("~alarms", new Map(s.alarms));
        return null;
      },
      alarmLeft: ([v = null]) => { const ends = this.s.alarms.get(text(v)); return ends === undefined ? null : Math.max(0, ends - this.seconds()); },

      clock: () => { const d = new Date(this.s.epochMs); return `${d.getUTCHours()}:${two(d.getUTCMinutes())}`; },
      time: () => { const d = new Date(this.s.epochMs); return obj({ hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds(), ...dateOf(this.dayNow()) }); },
      now: () => this.s.ms, seconds: () => this.seconds(), today: () => this.dayNow(),
      dayOf: ([y, m, d]) => dayNumber(whole(y, "dayOf"), whole(m, "dayOf"), whole(d, "dayOf")),
      dateOf: ([v]) => obj(dateOf(whole(v, "dateOf"))),
      dateText: ([v]) => { const { weekday, day, month } = dateOf(whole(v, "dateText")); spend(6); return `${DAYS[weekday]} ${day} ${MONTHS[month - 1]}`; },
      hours: ([v]) => { const m = Math.trunc(whole(v, "hours") / 60); return `${Math.trunc(m / 60)}:${two(m % 60)}`; },
      duration: ([v]) => { const n = whole(v, "duration"), s = Math.abs(n); return `${n < 0 ? "-" : ""}${s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}`; },
      ...Object.fromEntries(["steps", "heart", "battery", "activity", "tilt", "compass", "place", "altitude", "pressure", "weather", "sun"].map((name) => [name, sensor(name)])),
      history: ([, count]) => { const a = this.s.sensors.get("history") ?? []; return listOf(a, "history").slice(-(count === undefined ? 60 : whole(count, "history"))); },
      distance: ([p, q]) => { const a = spotOn(p, "distance"), b = spotOn(q, "distance"), up = Math.sin((b[0] - a[0]) / 2), over = Math.sin((b[1] - a[1]) / 2); return float(12742000 * Math.asin(Math.sqrt(up * up + Math.cos(a[0]) * Math.cos(b[0]) * over * over))); },
      bearing: ([p, q]) => { const a = spotOn(p, "bearing"), b = spotOn(q, "bearing"), over = b[1] - a[1], turn = Math.atan2(Math.sin(over) * Math.cos(b[0]), Math.cos(a[0]) * Math.sin(b[0]) - Math.sin(a[0]) * Math.cos(b[0]) * Math.cos(over)) * 180 / Math.PI; return float(turn < 0 ? turn + 360 : turn); },

      test: ([name, f]) => { const run = funcOf(f, "test"); if (run) this.s.tests.push({ name: onlyTexts("test", name), run }); return null; },
      always: ([name, f]) => { const holds = funcOf(f, "always"); if (holds) this.s.rules.push({ name: onlyTexts("always", name), holds }); return null; },
      press: ([v = null]) => act({ do: "press", what: typeof v === "number" ? v : text(v) }),
      type: ([v = null]) => act({ do: "type", value: isNumber(v) ? plain(v) : text(v) }),
      key: ([v = null]) => act({ do: "key", name: text(v) }),
      tap: ([x, y]) => act({ do: "tap", x: num(x, "tap"), y: num(y, "tap") }),
      swipe: ([v = null]) => act({ do: "swipe", way: text(v) }),
      wait: ([v]) => act({ do: "wait", seconds: num(v, "wait") }),
      reopen: ([v]) => act({ do: "reopen", seconds: v === undefined ? 0 : num(v, "reopen") }),
      pretend: ([v = null]) => { if (!isObj(v)) throw new Stop("pretend() takes an object, such as pretend({ heart: 120 })"); return act({ do: "pretend", that: copyOf(v) as Obj }); },
      see: ([v = null]) => { this.update(); const words = text(v); if (!this.shows(words)) throw new Stop(`"${words}" isn't on the screen. ${this.seen()}`); this.onSee({ sees: words }); return null; },
      notSee: ([v = null]) => { this.update(); const words = text(v); if (this.shows(words)) throw new Stop(`"${words}" is on the screen, and shouldn't be. ${this.seen()}`); this.onSee({ misses: words }); return null; },
      hear: (parts) => {
        const wanted = aloud(parts, this.program.sentences);
        if (this.s.said !== wanted) throw new Stop(`the app should have said "${wanted}", and ${this.s.said ? `last said "${this.s.said}"` : "said nothing"}`);
        this.onSee({ hears: wanted });
        return null;
      },
      expect: ([what = null, got = null, wanted = null]) => {
        if (JSON.stringify(comparable(got)) !== JSON.stringify(comparable(wanted))) throw new Stop(`${text(what)} should be ${show(wanted)}, and is ${show(got)}`);
        this.onSee({ finds: text(what), value: show(wanted) });
        return null;
      },
    };
  }

  private seen() {
    const texts = this.texts().filter(Boolean);
    return this.s.closed ? "The app is closed" : texts.length ? `It shows ${texts.slice(0, 12).map((t) => `"${t}"`).join(", ")}` : "The screen has no text";
  }
}

export class Cut extends Stop {
  constructor(what: string, past: number) { super(`the round edge of the watch cuts off ${what} by ${Math.ceil(past)} pixels`); }
}
export class Short extends Stop {
  constructor(part: string, words: string) { super(`${part} has no room for "${words}", and ends it in "…"`); }
}
export class Broken extends Stop {
  constructor(readonly rule: string) { super(`this rule is broken: ${rule}`); }
}

export const comparable = (v: Value): unknown => (v instanceof Float ? v.v : v instanceof Func ? `function ${v.fn}` : Array.isArray(v) ? v.map(comparable) : isObj(v) ? { object: [...v].map(([k, x]) => [String(k), comparable(x)]).sort((a, b) => order(a[0] as string, b[0] as string)) } : v);
