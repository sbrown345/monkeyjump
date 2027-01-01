import { type Compiled, compile } from "./compile.ts";
import { Broken, cloned, comparable, Cut, type Do, noSensors, Short, type State, Watch } from "./watch.ts";
import { Float, Func, isObj, show, Stop, type Value } from "./vm.ts";

// Checks a script before it goes to a watch, as `mj verify` checks an app: its own tests first, then every order of
// presses for as long as its share of the work lasts, then presses at random. docs/verify.md says what such a search
// proves. This one runs on a pretend watch (watch.ts), so it misses texts that overlap.

export interface Told { name: string; steps: string }
export interface TestResult extends Told { wrong?: { text: string; line: number } }
export interface Finding { text: string; line: number; kind: "stop" | "rule" | "cut" | "short"; code: string; steps: string }
export interface Report {
  tests: TestResult[];
  rules: string[];
  findings: Finding[];
  presses: number;
  states: number;
  everyOrder: boolean;
}
export interface CheckOptions {
  // In instructions, so a script always gets the same answer.
  effort?: number;
  // The last version of the script: the new one is also opened with what that one saved.
  before?: string;
}

const EFFORT = 4_000_000, TEST_EFFORT = 10_000_000, MOST_FINDINGS = 3;
const MOST_CHOICES = 14, MOST_WAITING = 1500, WALK_PRESSES = 60;
const MINUTE = 60, HOUR = 3600, DAY = 86_400;

interface Root { code: string[]; steps: string[]; make: () => Watch }
interface Path { root: Root; dos: Do[] }

// ——— What the app remembers, without the clock and the dice, which would make every state a new one.

function written(v: unknown, seen: Map<object, number>): string {
  if (v === null || v === undefined || typeof v !== "object") return JSON.stringify(v ?? null);
  if (v instanceof Float) return `f${v.v}`;
  const known = seen.get(v);
  if (known !== undefined) return `#${known}`;
  seen.set(v, seen.size);
  if (v instanceof Func) return `F${v.fn}${v.cells ? written(v.cells, seen) : ""}`;
  if (Array.isArray(v)) return `[${v.map((item) => written(item, seen)).join()}]`;
  const fields: [unknown, unknown][] = v instanceof Map ? [...v] : Object.entries(v);
  return `{${fields.map(([k, item]) => `${JSON.stringify(k)}:${written(item, seen)}`).join()}}`;
}
function keyOf({ slots, layers, dialogs, timers, alarms, saved, closed, kept, today, sensors }: State, [from, to]: Compiled["globals"]): string {
  const waits = timers.map(({ every, then }) => (typeof then === "string" ? then : then instanceof Func ? `${then.fn}/${every}` : then.alarm)).sort();
  return written([closed, closed ? 0 : slots.slice(from, to), closed ? 0 : [layers, dialogs, kept, today], waits, [...alarms.keys()].sort(), closed ? saved : [...saved].filter(([k]) => !k.startsWith("~")), sensors], new Map());
}

const literal = (v: Value): string => (v instanceof Float ? String(v.v) : Array.isArray(v) ? `[${v.map(literal).join(", ")}]` : isObj(v) ? `{ ${[...v].map(([k, x]) => `${JSON.stringify(k)}: ${literal(x)}`).join(", ")} }` : JSON.stringify(v));
function inCode(what: Do): string {
  switch (what.do) {
    case "press": return `press(${JSON.stringify(what.what)});`;
    case "type": return `type(${JSON.stringify(what.value)});`;
    case "key": return `key(${JSON.stringify(what.name)});`;
    case "tap": return `tap(${what.x}, ${what.y});`;
    case "swipe": return `swipe(${JSON.stringify(what.way)});`;
    case "wait": return `wait(${what.seconds});`;
    case "reopen": return `reopen(${what.seconds || ""});`;
    case "pretend": return `pretend(${literal(what.that)});`;
  }
}

function lasting(seconds: number): string {
  const [unit, size] = ([["day", DAY], ["hour", HOUR], ["minute", MINUTE]] as const).find(([, s]) => seconds >= s && seconds % s === 0) ?? ["second", 1], n = seconds / size;
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}
const KEYS: Record<string, string> = { up: "press Up", down: "press Down", start: "press Start", back: "press Back", menu: "hold Up" };
function inEnglish(what: Do): string {
  switch (what.do) {
    case "press": return typeof what.what === "number" ? `press square ${what.what + 1}` : `press "${what.what}"`;
    case "type": return typeof what.value === "number" ? `choose ${what.value}` : `type "${what.value}"`;
    case "key": return KEYS[what.name] ?? what.name;
    case "tap": return `tap the screen at ${what.x}, ${what.y}`;
    case "swipe": return `swipe ${what.way}`;
    case "wait": return `wait ${lasting(what.seconds)}`;
    case "reopen": return what.seconds ? `close the app and open it ${lasting(what.seconds)} later` : "close the app and open it again";
    case "pretend": return [...what.that].map(([name, v]) => (name === "random" ? `suppose chance gives ${(v as Value[]).map(show).join(", ")}` : v === null ? `suppose the watch has no ${String(name)}` : name === "time" ? `suppose it is ${String(v)}` : `suppose ${String(name)} is ${show(v)}`)).join(", ");
  }
}

const sentence = (parts: string[], between: string) => { const s = parts.join(between); return s ? `${s[0]!.toUpperCase()}${s.slice(1)}.` : ""; };
const TIMES = ["", "", " twice"];
function repeated(steps: string[]): string[] {
  const out: { step: string; times: number }[] = [];
  for (const step of steps) { const last = out.at(-1); if (last?.step === step) last.times++; else out.push({ step, times: 1 }); }
  return out.map(({ step, times }) => step + (TIMES[times] ?? ` ${times} times`));
}

// Written down from what a test did, so it can't promise anything the test doesn't check.
class Teller {
  private parts: string[] = [];
  private dos: string[] = [];
  private sees: string[] = [];
  checks = 0;
  did(step: string) { if (this.sees.length) this.turn(); this.dos.push(step); }
  saw(what: string) { this.sees.push(what); this.checks++; }
  private turn() {
    this.parts.push(sentence(repeated(this.dos), ", then "), sentence(this.sees, ", and "));
    this.dos = [];
    this.sees = [];
  }
  told(): string { this.turn(); return this.parts.filter(Boolean).join(" "); }
}

function runTest(made: Compiled, index: number): TestResult {
  const watch = new Watch(made.program), teller = new Teller();
  watch.vm.most = TEST_EFFORT;
  let name = `test ${index + 1}`, was = "";
  // Only what is done by hand can be told. A test that sets the app's variables itself has to say so.
  const own = () => { if (was && keyOf(watch.state, made.globals) !== was) teller.did("the test changes the app's values by itself"); };
  try {
    watch.open();
    const test = watch.state.tests[index]!;
    ({ name } = test);
    was = keyOf(watch.state, made.globals);
    const { act, update } = watch;
    let acting = false;
    watch.update = () => {
      if (!acting) own();
      update.call(watch);
      if (!acting) was = keyOf(watch.state, made.globals);
    };
    watch.act = (what) => {
      own();
      teller.did(inEnglish(what));
      acting = true;
      act.call(watch, what);
      acting = false;
      was = keyOf(watch.state, made.globals);
    };
    watch.onSee = (what) => {
      own();
      was = keyOf(watch.state, made.globals);
      teller.saw("sees" in what ? `the screen shows "${what.sees}"` : "misses" in what ? `the screen doesn't show "${what.misses}"` : "hears" in what ? `it says "${what.hears}"` : `${what.finds} is ${what.value}`);
    };
    watch.checkRules();
    watch.vm.run(test.run, []);
    if (!teller.checks) return { name, steps: teller.told(), wrong: { text: "this test checks nothing: end it with see(), notSee() or expect()", line: made.lines[made.program.fns[test.run.fn * 7]!]! } };
    return { name, steps: teller.told() };
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    return { name, steps: teller.told(), wrong: { text: e.message, line: made.lines[e.at] ?? 1 } };
  }
}

function choices(watch: Watch): Do[] {
  const { state } = watch, { frame, dialogs, timers, layers } = state, dialog = dialogs.at(-1);
  if (state.closed) return [{ do: "reopen", seconds: 0 }];
  const key = (name: string): Do => ({ do: "key", name }), press = (what: string | number): Do => ({ do: "press", what });
  if (dialog) {
    const answers: Do[] = dialog.kind === "menu" ? [...new Set(dialog.items)].map(press) : dialog.kind === "confirm" ? [press("Yes"), press("No")]
      : dialog.kind === "ask" ? ["", "Test", "7"].map((value) => ({ do: "type", value })) : [dialog.least, dialog.most, dialog.value].map((v) => ({ do: "type", value: typeof v === "number" ? v : v.v }));
    return [...answers, key("back")];
  }
  const own = layers.at(-1)!.on, has = (name: "onTap" | "onSwipe" | "onButton" | "onMenu" | "onBack") => (own ? own.get(name) instanceof Func : watch.program.on[name] !== undefined);
  const spots: Do[] = [
    ...new Set([...(frame.rows?.items ?? []), ...frame.areas.filter((a) => typeof a.gets !== "number").map((a) => a.label)]),
  ].map(press);
  if (frame.board && (frame.board.then || has("onTap"))) for (let i = 0; i < frame.board.count; i++) spots.push(press(i));
  const hands: Do[] = [
    ...(has("onButton") ? ["up", "down", "start"].map(key) : frame.pages > 1 ? [key("down")] : []),
    ...(has("onSwipe") ? ["left", "right", "up", "down"].map((way): Do => ({ do: "swipe", way })) : []),
    ...(has("onTap") && !frame.board ? [0.25, 0.5, 0.75].map((part): Do => ({ do: "tap", x: Math.round(watch.screen.width * part), y: Math.round(watch.screen.height / 2) })) : []),
    ...(has("onMenu") ? [key("menu")] : []),
    ...(timers.some((t) => t.then !== "save") ? [1, MINUTE].map((seconds): Do => ({ do: "wait", seconds })) : []),
    key("back"),
  ];
  return [...spots, ...hands];
}

const chance = (seed: number) => (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const some = <X>(items: X[], most: number, next: (n: number) => number): X[] => {
  const left = [...items];
  while (left.length > most) left.splice(next(left.length), 1);
  return left;
};

function stopOf(run: () => void): Stop | null {
  try { run(); return null; } catch (e) {
    if (e instanceof Stop) return e;
    throw e;
  }
}

class Explorer {
  readonly findings: Finding[] = [];
  presses = 0;
  states = 0;
  everyOrder = false;
  private known = new Set<string>();
  private spent = 0;

  constructor(private made: Compiled, private roots: Root[]) {}

  private start(root: Root): { watch: Watch; stop: Stop | null } {
    const watch = root.make();
    watch.exploring = true;
    return { watch, stop: stopOf(() => { watch.open(); watch.checkRules(); }) };
  }
  private count<X>(watch: Watch, run: () => X): X {
    const was = watch.vm.spent;
    try { return run(); } finally { this.spent += watch.vm.spent - was; }
  }
  private lineOf(stop: Stop) { return this.made.lines[stop.at] ?? 1; }
  private same(stop: Stop) { return stop instanceof Broken ? stop.message : `${this.lineOf(stop)} ${stop.message.replace(/".*?"|\d+/g, "")}`; }

  private replay({ root, dos }: Path): Stop | null {
    const { watch, stop } = this.start(root);
    let found = stop;
    for (const what of dos) {
      if (found) break;
      found = stopOf(() => watch.act(what));
    }
    this.spent += watch.vm.spent;
    return found;
  }

  private found(stop: Stop, path: Path) {
    const what = this.same(stop);
    if (this.known.has(what) || this.findings.length >= MOST_FINDINGS) return;
    this.known.add(what);
    let { root, dos } = path;
    const still = (next: Path) => { const other = this.replay(next); return other !== null && this.same(other) === what; };
    // A path that needs nothing special about the watch says more.
    if (root !== this.roots[0] && still({ root: this.roots[0]!, dos })) root = this.roots[0]!;
    for (let i = dos.length - 1; i >= 0; i--) {
      const fewer = dos.toSpliced(i, 1);
      if (still({ root, dos: fewer })) dos = fewer;
    }
    this.findings.push({ text: stop.message, line: this.lineOf(stop), kind: stop instanceof Broken ? "rule" : stop instanceof Cut ? "cut" : stop instanceof Short ? "short" : "stop", code: [...root.code, ...dos.map(inCode)].join(" "), steps: sentence(repeated([...root.steps, ...dos.map(inEnglish)]), ", then ") || "Open the app." });
  }

  // One press further at a time, never from a state it has been in.
  search(share: number) {
    const seen = new Set<string>(), queue: { state: State; path: Path; watch: Watch }[] = [], until = this.spent + share, next = chance(1);
    let all = true;
    for (const root of this.roots) {
      const { watch, stop } = this.start(root);
      this.spent += watch.vm.spent;
      if (stop) { this.found(stop, { root, dos: [] }); continue; }
      seen.add(keyOf(watch.state, this.made.globals));
      queue.push({ state: watch.state, path: { root, dos: [] }, watch });
    }
    for (let at = queue.shift(); at; at = queue.shift()) {
      const { state, path, watch } = at;
      watch.state = state;
      const open = choices(watch), dos = some(open, MOST_CHOICES, next);
      if (dos.length < open.length) all = false;
      for (const what of dos) {
        if (this.spent > until) { all = false; break; }
        watch.state = cloned(state);
        this.presses++;
        const stop = this.count(watch, () => stopOf(() => watch.act(what))), further: Path = { root: path.root, dos: [...path.dos, what] };
        if (stop) { this.found(stop, further); continue; }
        const key = keyOf(watch.state, this.made.globals);
        this.spent += key.length;
        if (seen.has(key)) continue;
        seen.add(key);
        if (queue.length < MOST_WAITING) queue.push({ state: watch.state, path: further, watch }); else all = false;
      }
      if (this.spent > until) { all &&= queue.length === 0; break; }
    }
    this.states = seen.size;
    this.everyOrder = all;
  }

  wander(share: number) {
    const until = this.spent + share, next = chance(2);
    for (let walk = 0; this.spent < until && this.findings.length < MOST_FINDINGS; walk++) {
      const root = this.roots[walk % this.roots.length]!, { watch, stop } = this.start(root), dos: Do[] = [];
      this.spent += watch.vm.spent + 1;
      if (stop) return;
      watch.state.random = walk + 1;
      for (let i = 0; i < WALK_PRESSES && this.spent < until; i++) {
        const open = choices(watch), kind = next(24);
        const what: Do = watch.state.closed ? { do: "reopen", seconds: [0, HOUR, DAY][next(3)]! } : kind === 0 ? { do: "wait", seconds: [1, 30, 10 * MINUTE, DAY][next(4)]! } : kind === 1 ? { do: "reopen", seconds: [0, DAY, 40 * DAY][next(3)]! } : open[next(open.length)]!;
        dos.push(what);
        this.presses++;
        const wrong = this.count(watch, () => stopOf(() => watch.act(what)));
        if (!wrong) continue;
        this.found(wrong, { root: { code: [...root.code, "// if chance has it:"], steps: [...root.steps, "with some luck"], make: () => { const w = root.make(); w.state.random = walk + 1; return w; } }, dos });
        break;
      }
    }
  }
}

// What the last version leaves behind after some use.
function savedBy(before: string): Map<string, Value>[] {
  let made: Compiled;
  try { made = compile(before); } catch { return []; }
  const out: Map<string, Value>[] = [];
  for (let seed = 1; seed <= 3; seed++) {
    const watch = new Watch(made.program), next = chance(seed);
    watch.vm.most = EFFORT / 10;
    const stop = stopOf(() => {
      watch.open();
      for (let i = 0; i < 25; i++) { const open = choices(watch); watch.act(open[next(open.length)]!); }
    });
    if (stop) continue;
    if (!watch.state.closed) stopOf(() => watch.act({ do: "reopen", seconds: 0 }));
    if (watch.state.saved.size) out.push(watch.state.saved);
  }
  return out;
}

export function check(source: string, { effort = EFFORT, before }: CheckOptions = {}): Report {
  const made = compile(source, "App", true), first = new Watch(made.program), opened = stopOf(() => first.open());
  const nothing = noSensors();
  const roots: Root[] = [
    { code: [], steps: [], make: () => new Watch(made.program) },
    { code: [inCode({ do: "pretend", that: nothing })], steps: ["with no heart rate, GPS, weather or sensors on the watch, open the app"], make: () => new Watch(made.program, { sensors: nothing }) },
    ...(before === undefined ? [] : savedBy(before)).map((saved): Root => ({ code: ["// with what the last version saved:", `// ${JSON.stringify(comparable(saved.get("~keep") ?? saved.get("~today") ?? null)).slice(0, 300)}\n`], steps: ["open the app with what its last version saved"], make: () => new Watch(made.program, { saved }) })),
  ];
  const explorer = new Explorer(made, roots), tests = opened ? [] : first.state.tests.map((_, i) => runTest(made, i));
  explorer.search(effort / 2);
  explorer.wander(effort / 2);
  return { tests, rules: first.state.rules.map((r) => r.name), findings: explorer.findings, presses: explorer.presses, states: explorer.states, everyOrder: explorer.everyOrder };
}

export const passed = ({ tests, findings }: Report) => !findings.length && tests.every((t) => !t.wrong);

// For whoever wrote the script: what to fix, with the steps as a test.
export function mistakes({ tests, findings }: Report): string {
  return [
    ...tests.flatMap(({ name, wrong }) => (wrong ? [`test "${name}" fails at line ${wrong.line}: ${wrong.text}`] : [])),
    ...findings.map(({ text, line, kind, code }) => `${{ rule: text, stop: `the app stops at line ${line}: ${text}`, cut: `line ${line}: ${text}. Move it nearer the middle, make it smaller or shorter, or use paragraph()`, short: `line ${line}: ${text}. Say it in fewer words` }[kind]}\n  to see it: ${code || "open the app"}`),
  ].join("\n");
}

// For the owner, who doesn't read code.
export function promises({ tests, rules, findings, presses, states, everyOrder }: Report): string {
  return [
    ...tests.map(({ name, steps }, i) => `${i + 1}. ${name}\n   ${steps}`),
    ...(rules.length ? ["", "Always:", ...rules.map((r) => `- ${r}`)] : []),
    "",
    ...(findings.length ? ["Known problems:", ...findings.map(({ text, kind, steps }) => `- ${steps} ${kind === "stop" ? "The app stops:" : "Then"} ${text}.`)]
      : [everyOrder ? `I also tried every order of the buttons, ${presses.toLocaleString("en")} presses in all, and nothing broke.` : `I also tried ${presses.toLocaleString("en")} presses, through ${states.toLocaleString("en")} different situations, and nothing broke. There are more than I could try.`]),
  ].join("\n").trim();
}
