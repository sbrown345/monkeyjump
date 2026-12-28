import type { WebRecord } from "./phone.ts";
import { lineFor, type LineEntry } from "../prg/reader.ts";
import { compareNumbers, eq, inOrder, OP, shortPath, type VM } from "../vm/vm.ts";
import { isFn, isStr, MChar, MClass, MDict, MDouble, MFloat, MLong, MMethod, MModule, MObj, MResourceId, MSym, newStr, StoredObject, type Fn, type Value } from "../vm/values.ts";
import { storageKey, storedKey } from "../toybox/ui.ts";
import type { CrashInfo, FrameRec, Simulator } from "./sim.ts";

export type TimelineEntry =
  | { t: number; kind: "callback"; label: string; us: number; ops: number; mem?: number }
  | { t: number; kind: "frame"; n: number; us: number; mem?: number }
  | { t: number; kind: "view"; op: "push" | "pop" | "switch" | "show" | "hide"; view: string; depth: number }
  | { t: number; kind: "watch"; path: string; value: string }
  | { t: number; kind: "log"; text: string }
  | { t: number; kind: "crash"; text: string }
  | { t: number; kind: "web"; op: string; url: string; code: number; bytes: number; from: string }
  | { t: number; kind: "break"; at: string; hit: number; stack: string[]; locals: Record<string, string> };

type BreakEntry = Extract<TimelineEntry, { kind: "break" }>;
type Op = "==" | "!=" | "<" | "<=" | ">" | ">=";

interface Breakpoint {
  at: string; // source/BasicApp.mc:144
  pcs: number[];
  cond: { path: string; op: Op; value: Value; text: string } | null;
  hits: number;
}

const MAX_RECORDED_HITS_PER_BREAK = 200;
const ms = (us: number) => Math.round(us / 100) / 10;

export class Debugger {
  recording = false;
  mem = false; // sample app memory after each callback and frame
  entries: TimelineEntry[] = [];
  hits = 0; // breakpoint hits, all breakpoints
  firstHit: BreakEntry | null = null; // the first hit since `until break` reset it
  onEntry?: (e: TimelineEntry) => void;
  private sim!: Simulator;
  private watches = new Map<string, string | null>(); // path -> last value (null: none yet)
  private breaks = new Map<string, Breakpoint>();

  attach(sim: Simulator) {
    this.sim = sim;
    sim.debug = this;
    const byPc = new Map<number, Breakpoint>();
    for (const b of this.breaks.values()) for (const pc of b.pcs) byPc.set(pc, b);
    sim.vm.breaks = byPc.size ? { pcs: new Set(byPc.keys()), hit: (pc) => this.hit(byPc.get(pc)!) } : null;
  }

  // Forget what was recorded (restore replays the run again from launch);
  // watches and breakpoints stay set.
  reset() {
    this.entries = [];
    this.hits = 0;
    this.firstHit = null;
    for (const b of this.breaks.values()) b.hits = 0;
    for (const k of this.watches.keys()) this.watches.set(k, null);
  }

  private add(e: TimelineEntry) {
    if (!this.recording) return;
    this.entries.push(e);
    this.onEntry?.(e);
  }

  callback(label: string, startUs: number, us: number, ops: number) {
    if (!this.recording) return;
    this.add({ t: ms(startUs), kind: "callback", label, us: Math.round(us), ops, ...(this.mem ? { mem: this.sim.memoryUsed() } : {}) });
    for (const [path, last] of this.watches) {
      const value = valueAt(this.sim, path);
      if (value === last) continue;
      this.watches.set(path, value);
      this.add({ t: ms(this.sim.clock), kind: "watch", path, value });
    }
  }
  frame(f: FrameRec) {
    this.add({ t: ms(f.startUs), kind: "frame", n: f.n, us: Math.round(f.us), ...(this.mem ? { mem: this.sim.memoryUsed() } : {}) });
  }
  view(op: "push" | "pop" | "switch" | "show" | "hide", view: MObj | undefined) {
    this.add({ t: ms(this.sim.now()), kind: "view", op, view: view?.cls.name ?? "?", depth: this.sim.views.length });
  }
  web(r: WebRecord) {
    this.add({ t: r.ms, kind: "web", op: r.op, url: r.url, code: r.code, bytes: r.bytes, from: r.from });
  }

  log(text: string) {
    this.add({ t: ms(this.sim.now()), kind: "log", text });
  }
  crash(c: CrashInfo) {
    this.add({ t: Math.round(c.atMs * 10) / 10, kind: "crash", text: [`${c.kind}: ${c.detail}`, ...c.stack.map((s) => `  at ${s}`)].join("\n") });
  }

  watch(path: string): string {
    this.recording = true;
    const value = valueAt(this.sim, path);
    this.watches.set(path, value);
    this.add({ t: ms(this.sim.now()), kind: "watch", path, value });
    return value;
  }
  unwatch(path: string): boolean {
    return this.watches.delete(path);
  }
  watching(): string[] {
    return [...this.watches.keys()];
  }

  // ------------------------------------------------- breakpoints
  // `file:line [if <path> <op> <literal>]`; file is a source file name or the
  // end of its path. The breakpoint fires at the first pc of each stretch of
  // code the line table gives that line.
  setBreak(spec: string): { at: string; pcs: number; if?: string } {
    const m = /^(\S+?):(\d+)(?:\s+if\s+(\S+)\s*(==|!=|<=|>=|<|>)\s*(.+))?$/.exec(spec.trim());
    if (!m) throw new Error(`break: expected file:line [if path op value], got "${spec}"`);
    const { at, pcs } = linePcs(this.sim.prg.lines, m[1]!, Number(m[2]));
    const cond = m[3] ? { path: m[3], op: m[4] as Op, value: parseValues(this.sim.vm, m[5]!)[0] ?? null, text: `${m[3]} ${m[4]} ${m[5]!.trim()}` } : null;
    this.breaks.set(at, { at, pcs, cond, hits: 0 });
    this.recording = true;
    this.attach(this.sim);
    return { at, pcs: pcs.length, ...(cond ? { if: cond.text } : {}) };
  }
  clearBreak(spec: string): string[] {
    const s = spec.trim();
    const ats = s === "all" ? [...this.breaks.keys()] : [linePcs(this.sim.prg.lines, ...splitAt(s)).at];
    const gone = ats.filter((at) => this.breaks.delete(at));
    this.attach(this.sim);
    return gone;
  }
  listBreaks() {
    return [...this.breaks.values()].map((b) => ({ at: b.at, hits: b.hits, ...(b.cond ? { if: b.cond.text } : {}) }));
  }
  hasBreaks(): boolean {
    return this.breaks.size > 0;
  }

  // Called by the VM before it runs the instruction at a breakpoint's pc.
  private hit(b: Breakpoint) {
    const vm = this.sim.vm;
    const fr = vm.frames[vm.frames.length - 1]!;
    const names = new Map<number, string>();
    for (const l of this.sim.prg.locals) if (l.start <= fr.pc && fr.pc <= l.end) names.set(l.slot, l.name);
    const scope = new Map<string, Value>([["self", fr.locals[0] ?? null]]);
    for (let i = 1; i < fr.locals.length; i++) scope.set(names.get(i) ?? `slot${i}`, fr.locals[i] ?? null);
    if (b.cond) {
      let v: Value;
      try {
        v = resolvePath(this.sim, b.cond.path, scope);
      } catch {
        return; // not resolvable here (yet): not a hit
      }
      if (!compare(v, b.cond.op, b.cond.value)) return;
    }
    b.hits++;
    this.hits++;
    const locals: Record<string, string> = {};
    for (const [k, v] of scope) locals[k] = render(vm, v, 1);
    const stack: string[] = [];
    for (let i = vm.frames.length - 1; i >= 0; i--) {
      const f = vm.frames[i]!;
      const l = lineFor(this.sim.prg, f.pc);
      stack.push(`${l ? `${shortPath(l.file)}:${l.line}` : `pc ${f.pc}`} ${f.fn.owner ? f.fn.owner.name + "." : ""}${f.fn.name}`);
    }
    const e: BreakEntry = { t: ms(this.sim.now()), kind: "break", at: b.at, hit: b.hits, stack, locals };
    this.firstHit ??= e;
    if (b.hits <= MAX_RECORDED_HITS_PER_BREAK) this.add(e);
  }
}

function splitAt(spec: string): [string, number] {
  const m = /^(\S+?):(\d+)$/.exec(spec);
  if (!m) throw new Error(`expected file:line, got "${spec}"`);
  return [m[1]!, Number(m[2])];
}

// The pcs where each stretch of `line` starts in the line table.
function linePcs(lines: LineEntry[], file: string, line: number): { at: string; pcs: number[] } {
  const files = [...new Set(lines.map((l) => l.file))];
  const want = file.replace(/^\.?\//, "");
  const match = files.filter((f) => f === file || f.endsWith("/" + want));
  if (!match.length) throw new Error(`no source file "${file}" in this app's line table (files: ${files.map((f) => shortPath(f)).join(", ")})`);
  if (match.length > 1) throw new Error(`"${file}" matches ${match.map((f) => shortPath(f)).join(", ")}: give more of the path`);
  const f = match[0]!;
  const pcs: number[] = [];
  lines.forEach((l, i) => {
    const prev = lines[i - 1];
    if (l.file === f && l.line === line && !(prev && prev.file === f && prev.line === line)) pcs.push(l.pc);
  });
  const at = `${shortPath(f)}:${line}`;
  if (!pcs.length) {
    const near = [...new Set(lines.filter((l) => l.file === f).map((l) => l.line))].sort((a, b) => Math.abs(a - line) - Math.abs(b - line)).slice(0, 4).sort((a, b) => a - b);
    throw new Error(`no code starts at ${at} (the compiler may have folded it into another line); lines with code near it: ${near.join(", ")}`);
  }
  return { at, pcs };
}

// A private member's name in a PRG: <globals/Class/<>name>.
const PRIVATE_NAME = /<globals\/[\w/]+\/<>(\w+)>/g;
export const plain = (name: string) => name.replace(PRIVATE_NAME, "$1");

function memberId(vm: VM, v: Value, name: string): number | undefined {
  const id = vm.idOf(name);
  if (id >= 0 && vm.member(v, id) !== undefined) return id;
  if (!(v instanceof MObj)) return undefined;
  const ids = [...v.f.keys()];
  for (let c: MClass | null = v.cls; c; c = c.parent) ids.push(...c.members.keys(), ...c.statics.keys());
  return ids.find((k) => vm.symName(k).startsWith("<globals/") && plain(vm.symName(k)) === name);
}

export function resolvePath(sim: Simulator, path: string, scope?: Map<string, Value>): Value {
  const vm = sim.vm;
  const m = /^(\$|[A-Za-z_][\w]*)/.exec(path.trim());
  if (!m) throw new Error(`bad path "${path}": start with app, view, delegate, $ or a global name`);
  const root = m[1]!;
  let v: Value;
  if (scope?.has(root)) v = scope.get(root)!;
  else if (root === "app") {
    if (!sim.app) throw new Error("no app object yet");
    v = sim.app;
  } else if (root === "view" || root === "delegate") {
    const top = sim.views[sim.views.length - 1];
    if (!top) throw new Error("no view on the stack");
    v = root === "view" ? top.view : top.delegate;
  } else if (root === "$") v = vm.globals;
  else {
    const g = vm.member(vm.globals, vm.idOf(root));
    if (g !== undefined) v = g;
    else if (root === "storage") {
      const saved = new MDict();
      for (const [k, x] of sim.storage) saved.put(storedKey(k), x);
      v = saved;
    } else throw new Error(`unknown root "${root}": use app, view, delegate, storage, $ or a global name`);
  }
  let rest = path.trim().slice(root.length);
  let at = root;
  while (rest) {
    const s = STEP.exec(rest);
    if (!s) throw new Error(`bad path "${path}" at "${rest}": use .field or [index]`);
    rest = rest.slice(s[0].length);
    if (v === null) throw new Error(`${at} is null`);
    if (s[1] !== undefined) {
      const id = memberId(vm, v, s[1]), next = id === undefined ? undefined : vm.member(v, id);
      if (next === undefined) throw new Error(`${at} (${typeLabel(v)}) has no ${s[1]}`);
      v = next;
      at += "." + s[1];
    } else {
      const key = parseValues(vm, s[2]!)[0] ?? null;
      at += `[${s[2]}]`;
      if (v instanceof MDict) v = v.get(key);
      else if ((Array.isArray(v) || v instanceof Uint8Array) && typeof key === "number") {
        if (key < 0 || key >= v.length) throw new Error(`${at} is out of range (size ${v.length})`);
        v = (v[key] ?? null) as Value;
      } else throw new Error(`${at}: ${typeLabel(v)} can't be indexed by ${render(vm, key, 0)}`);
    }
  }
  return v;
}

const INDEX = String.raw`-?\d+|"(?:[^"\\]|\\.)*"|:[A-Za-z_]\w*`;
const STEP = new RegExp(String.raw`^\.([A-Za-z_]\w*)|^\[\s*(${INDEX})\s*\]`), ONE_INDEX = new RegExp(`^(?:${INDEX})$`);
const isSaved = (sim: Simulator, path: string) => /^storage\b/.test(path) && sim.vm.member(sim.vm.globals, sim.vm.idOf("storage")) === undefined;
const isLiteral = (v: Value): boolean => (Array.isArray(v) ? v.every(isLiteral) : !(v instanceof MSym));

function savedAs(sim: Simulator, key: Value): string {
  const setting = isStr(key) && String(key).startsWith("prop:"), name = setting ? String(key) : storageKey(key);
  if (name === undefined) throw new Error(`set: ${render(sim.vm, key, 0)} can't be a key in storage`);
  return name;
}

export function setPath(sim: Simulator, path: string, valueText: string): string {
  const vm = sim.vm;
  const values = parseValues(vm, valueText);
  if (values.length !== 1) throw new Error(`set: expected one value after the path, got ${values.length}`);
  const value = values[0]!;
  const m = /^(.+?)(?:\.([A-Za-z_]\w*)|\[\s*([^\]]+?)\s*\])$/.exec(path.trim());
  if (!m) throw new Error(`set: expected <path>.field, <path>[index] or <path>[*], got "${path}"`);
  const parent = resolvePath(sim, m[1]!), saved = isSaved(sim, path.trim());
  if (saved && !isLiteral(value)) throw new Error(`set: ${render(vm, value, 0)} can't be saved: storage holds no symbols`);
  const byte = (v: Value) => {
    if (typeof v !== "number" || v < 0 || v > 255) throw new Error(`set: a ByteArray element takes a Number from 0 to 255, got ${render(vm, v, 0)}`);
    return v;
  };
  if (m[2] !== undefined) {
    const id = memberId(vm, parent, m[2]);
    if (id === undefined) throw new Error(`${m[1]} (${typeLabel(parent)}) has no ${m[2]}`);
    vm.setMember(parent, id, value);
  } else if (m[3] === "*") {
    if (parent instanceof Uint8Array) parent.fill(byte(value));
    else if (Array.isArray(parent)) parent.fill(value);
    else throw new Error(`set: ${m[1]} is ${typeLabel(parent)}, not an array`);
    if (saved) sim.saveStorage();
    return `${m[1]}[*] = ${render(vm, value, 0)} (${parent.length} elements)`;
  } else {
    if (!ONE_INDEX.test(m[3]!)) throw new Error(`set: [${m[3]}] in "${path}" isn't one index: use a whole Number, a "text" or a :symbol`);
    const key = parseValues(vm, m[3]!)[0] ?? null;
    if (saved && m[1] === "storage") sim.storage.set(savedAs(sim, key), value);
    else if (parent instanceof MDict) parent.put(key, value);
    else if ((Array.isArray(parent) || parent instanceof Uint8Array) && typeof key === "number") {
      if (key < 0 || key >= parent.length) throw new Error(`${path} is out of range (size ${parent.length})`);
      if (parent instanceof Uint8Array) parent[key] = byte(value);
      else parent[key] = value;
    } else throw new Error(`${m[1]}: ${typeLabel(parent)} can't be indexed by ${render(vm, key, 0)}`);
  }
  if (saved) sim.saveStorage();
  return `${path} = ${render(vm, resolvePath(sim, path), 1)}`;
}

export function pathCondition(sim: Simulator, text: string): (() => boolean) | null {
  const m = /^(\S+)\s*(==|!=|<=|>=|<|>)\s*(.+)$/.exec(text.trim());
  if (!m) return null;
  const value = parseValues(sim.vm, m[3]!)[0] ?? null;
  return () => {
    try {
      return compare(resolvePath(sim, m[1]!), m[2] as Op, value);
    } catch {
      return false;
    }
  };
}

// A path's value as text, or <why not> when it doesn't resolve.
function valueAt(sim: Simulator, path: string): string {
  try {
    return render(sim.vm, resolvePath(sim, path), 1);
  } catch (e) {
    return `<${(e as Error).message}>`;
  }
}

// Run a method as a top-level callback (time charged, crashes caught).
export function callPath(sim: Simulator, path: string, argText: string): { result: string; ms: number } | { crash: string } {
  const vm = sim.vm;
  const m = resolvePath(sim, path);
  if (!(m instanceof MMethod) && !(m instanceof MObj && m.nat?.bound instanceof MMethod)) throw new Error(`${path} is ${render(vm, m, 0)}, not a method`);
  const args = parseValues(vm, argText);
  const want = m instanceof MMethod ? argCount(vm, m.fn) : null;
  if (want !== null && want !== args.length) throw new Error(`${path} takes ${want} argument${want === 1 ? "" : "s"}, got ${args.length}`);
  const r = sim.callback(`call ${path}`, () => vm.callValue(m, args));
  if (sim.crash) return { crash: `${sim.crash.kind}: ${sim.crash.detail}` };
  return { result: render(vm, r, 1), ms: Math.round((sim.lastCb?.us ?? 0) / 10) / 100 };
}

// Bytecode functions start with ARGS/ARGSRESERVE n, n counting self.
function argCount(vm: VM, fn: Fn): number | null {
  if (fn.native || fn.pc < 0) return null;
  const op = vm.code[fn.pc];
  return op === OP.ARGS || op === OP.ARGSRESERVE ? vm.code[fn.pc + 1]! - 1 : null;
}

function typeLabel(v: Value): string {
  if (v instanceof MObj) return v.cls.name;
  if (v instanceof MModule) return `module ${v.name}`;
  if (v instanceof MClass) return `class ${v.name}`;
  return render(null, v, 0);
}

// Shortest decimal that reads back as the same 32-bit float.
function f32Text(x: number): string {
  if (!Number.isFinite(x)) return String(x);
  for (let p = 1; p <= 9; p++) {
    const s = String(Number(x.toPrecision(p)));
    if (Math.fround(Number(s)) === x) return /[.e]/.test(s) ? s : s + ".0";
  }
  return String(x);
}

const ITEMS = 32;
function list(items: string[], total: number): string {
  return items.join(", ") + (total > items.length ? `, … ${total - items.length} more` : "");
}

// Monkey C-ish text for a value. depth is how many levels of object and
// module fields to show; arrays and dictionaries don't use it up.
export function render(vm: VM | null, v: Value, depth = 1, inside: Value[] = []): string {
  if (v === null) return "null";
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (isStr(v)) return JSON.stringify(String(v));
  if (v instanceof MFloat) return f32Text(v.v);
  if (v instanceof MDouble) return `${Number.isInteger(v.v) ? v.v.toFixed(1) : v.v}d`;
  if (v instanceof MLong) return `${v.v}l`;
  if (v instanceof MChar) return `'${String.fromCodePoint(v.c)}'`;
  if (v instanceof MSym) return `:${v.name}`;
  if (v instanceof MResourceId) return v.name;
  if (typeof v === "object" && inside.includes(v)) return Array.isArray(v) ? "[…]" : "{…}";
  const deeper = [...inside, v];
  if (Array.isArray(v)) return `[${list(v.slice(0, ITEMS).map((x) => render(vm, x, depth, deeper)), v.length)}]`;
  if (v instanceof Uint8Array) return `[${list([...v.slice(0, ITEMS)].map(String), v.length)}]b`;
  if (v instanceof MDict) {
    const es = v.entries();
    return `{${list(es.slice(0, ITEMS).map(([k, x]) => `${render(vm, k, 0, deeper)}=>${render(vm, x, depth, deeper)}`), es.length)}}`;
  }
  if (v instanceof MMethod) return `method(:${v.fn.name})`;
  if (v instanceof StoredObject) return v.image ? `${v.className}{${v.image.canvas.w}x${v.image.canvas.h}}` : `${v.className}{}`;
  if (v instanceof MClass) return `class ${v.name}`;
  const name = (id: number) => plain(vm?.symName(id) ?? `sym${id}`);
  if (v instanceof MObj) {
    if (v.nat?.bound instanceof MMethod) return `method(:${v.nat.bound.fn.name})`;
    // A native object (KeyEvent, Timer...) shows its plain state: key=4.
    const nat = v.nat?.constructor === Object ? Object.entries(v.nat).filter(([, x]) => ["number", "boolean", "string"].includes(typeof x)) : [];
    if (depth <= 0) return v.f.size || nat.length ? `${v.cls.name}{…}` : `${v.cls.name}{}`;
    const fields = [...v.f].map(([k, x]) => `${name(k)}=${render(vm, x, depth - 1, deeper)}`);
    return `${v.cls.name}{${[...fields, ...nat.map(([k, x]) => `${k}=${JSON.stringify(x)}`)].join(", ")}}`;
  }
  if (v instanceof MModule) {
    if (depth <= 0) return `module ${v.name}`;
    const vars = [...v.members].filter(([, x]) => !isFn(x) && !(x instanceof MClass) && !(x instanceof MModule));
    return `module ${v.name}{${vars.map(([k, x]) => `${name(k)}=${render(vm, x as Value, depth - 1, deeper)}`).join(", ")}}`;
  }
  return String(v);
}

export function parseValues(vm: VM, text: string): Value[] {
  let p = 0;
  const fail = (): never => {
    throw new Error(`can't read "${text.slice(p)}" as a value (numbers, 1.5, 2.5d, 7l, "text", true, false, null, :sym, [arrays])`);
  };
  const skip = () => {
    while (p < text.length && /[\s,]/.test(text[p]!)) p++;
  };
  const one = (): Value => {
    skip();
    const rest = text.slice(p);
    let m: RegExpExecArray | null;
    if (rest.startsWith("[")) {
      p++;
      const out: Value[] = [];
      for (skip(); text[p] !== "]"; skip()) {
        if (p >= text.length) fail();
        out.push(one());
      }
      p++;
      return out;
    }
    if ((m = /^"((?:[^"\\]|\\.)*)"/.exec(rest))) {
      p += m[0].length;
      return newStr(JSON.parse(m[0]) as string);
    }
    if ((m = /^(true|false|null)\b/.exec(rest))) {
      p += m[0].length;
      return m[1] === "null" ? null : m[1] === "true";
    }
    if ((m = /^:([A-Za-z_]\w*)/.exec(rest))) {
      p += m[0].length;
      const id = vm.idOf(m[1]!);
      if (id < 0) throw new Error(`:${m[1]} isn't a symbol this app uses`);
      return vm.sym(id);
    }
    if ((m = /^(-?\d+(\.\d+)?(e[+-]?\d+)?)([ld])?(?![\w.])/i.exec(rest))) {
      p += m[0].length;
      const suffix = m[4]?.toLowerCase();
      if (suffix === "l") {
        const n = BigInt(m[2] || m[3] ? Math.trunc(Number(m[1])) : m[1]!);
        if (BigInt.asIntN(64, n) !== n) throw new Error(`${m[1]} doesn't fit a Long`);
        return new MLong(n);
      }
      if (suffix === "d") return new MDouble(Number(m[1]));
      if (m[2] || m[3]) return new MFloat(Math.fround(Number(m[1])));
      const n = Number(m[1]);
      if ((n | 0) !== n) throw new Error(`${m[1]} doesn't fit a Number: write ${m[1]}l for a Long`);
      return n;
    }
    return fail();
  };
  const out: Value[] = [];
  for (skip(); p < text.length; skip()) out.push(one());
  return out;
}

const ORDER = { "<": OP.LT, "<=": OP.LTE, ">": OP.GT, ">=": OP.GTE };
const isNumeric = (v: Value) => typeof v === "number" || v instanceof MFloat || v instanceof MDouble || v instanceof MLong || v instanceof MChar;

export function compare(a: Value, op: Op, b: Value): boolean {
  if (op === "==") return eq(a, b);
  if (op === "!=") return !eq(a, b);
  if (isNumeric(a) && isNumeric(b)) return compareNumbers(ORDER[op], a, b);
  return isStr(a) && isStr(b) && inOrder(ORDER[op], String(a), String(b));
}
