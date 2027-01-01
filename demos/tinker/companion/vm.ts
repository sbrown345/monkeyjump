import { OPS } from "./api.ts";
import type { Program } from "./compile.ts";

// barrel/source/Vm.mc in TypeScript, for checking a program where there is no watch. test/tinker-check.test.ts holds the
// two to the same answers.

// The watch keeps whole numbers and fractions apart: 2.0 isn't an index of a colour, and only whole numbers wrap at 32 bits.
export class Float {
  constructor(readonly v: number) {}
}
export class Func {
  constructor(readonly fn: number, readonly cells: Value[] | null) {}
}
export type Key = string | number | boolean;
export type Obj = Map<Key, Value>;
export type Value = null | boolean | number | string | Float | Func | Value[] | Obj;

export class Stop extends Error {
  // The instruction it stopped at.
  at = -1;
}

export const MOST_ITEMS = 2000;
export const MOST_TEXT = 4000;
export const DRAW_STEPS = 2200;
const FN_FIELDS = 7, MOST_CALLS = 64, ENDLESS_STEPS = 500_000;
const FLOAT_KEY = "\0float:";

export const float = (v: number) => new Float(Math.fround(v));
export const isNumber = (v: Value | undefined): v is number | Float => typeof v === "number" || v instanceof Float;
export const plain = (v: number | Float): number => (typeof v === "number" ? v : v.v);
export const toInt = (v: number): number => Math.max(-2147483648, Math.min(2147483647, Math.trunc(v)));
export const isObj = (v: Value | undefined): v is Obj => v instanceof Map;
export const keyOf = (k: Value): Key => (k instanceof Float ? FLOAT_KEY + k.v : (k as Key));
const fromKey = (k: Key): Value => (typeof k === "string" && k.startsWith(FLOAT_KEY) ? new Float(Number(k.slice(FLOAT_KEY.length))) : k);

export function truth(v: Value): boolean {
  if (typeof v === "boolean") return v;
  if (v === null) return false;
  if (isNumber(v)) return plain(v) !== 0;
  return typeof v !== "string" || v.length > 0;
}

export function same(a: Value, b: Value): boolean {
  return isNumber(a) ? isNumber(b) && plain(a) === plain(b) : a === b;
}

// Dictionary.keys() on the watch goes by hash. The sizes and the overflow area are those of src/vm/values.ts.
const TABLE_SIZES = [5, 11, 19, 37, 67, 131, 283, 521, 1031, 2053, 4099];
function hashOf(k: Key): number {
  if (typeof k !== "string") return Number(k);
  if (k.startsWith(FLOAT_KEY)) return new DataView(new Float32Array([Number(k.slice(FLOAT_KEY.length))]).buffer).getInt32(0, true);
  let h = 0;
  for (const c of new TextEncoder().encode(k)) h = (Math.imul(h, 997) + ((c << 24) >> 24)) | 0;
  return (h + (h >>> 5)) | 0;
}
export function keysOf(o: Obj): Value[] {
  let size = TABLE_SIZES[0]!, main: (Key | undefined)[] = [], over: Key[] = [], count = 0;
  const place = (k: Key) => { const at = (hashOf(k) >>> 0) % size; if (main[at] === undefined) main[at] = k; else over.push(k); };
  const order = () => [...main.filter((k) => k !== undefined), ...over];
  for (const k of o.keys()) {
    if (count + 1 > Math.ceil(0.9 * size)) {
      const old = order();
      size = TABLE_SIZES.find((s) => s > size) ?? size * 2 + 1;
      main = [];
      over = [];
      old.forEach(place);
    }
    place(k);
    count++;
  }
  return order().map(fromKey);
}

function written(v: Value, deep: number, quoted: boolean): string {
  if (v === null) return "null";
  if (typeof v === "string") return quoted ? `"${v.length > 24 ? `${v.slice(0, 24)}…` : v}"` : v;
  if (v instanceof Float) {
    if (Math.abs(v.v) >= 2147483648) return v.v.toFixed(0);
    return v.v === Math.trunc(v.v) ? String(Math.trunc(v.v)) : v.v.toFixed(5).replace(/0+$/, "");
  }
  if (v instanceof Func) return "a function";
  if (Array.isArray(v)) {
    if (deep <= 0) return "a list";
    let out = "";
    for (let i = 0; i < v.length && out.length < MOST_TEXT; i++) out += (i > 0 ? "," : "") + written(v[i]!, deep - 1, false);
    return quoted ? `[${out}]` : out;
  }
  if (isObj(v)) return deep <= 0 ? "an object" : `{${keysOf(v).map((k) => `${written(k, 1, false)}: ${written(v.get(keyOf(k)) ?? null, deep - 1, true)}`).join(", ")}}`;
  return String(v);
}
export const text = (v: Value) => written(v, 3, false);
export const show = (v: Value) => written(v, 1, true);

function keyIn(o: Obj, k: Value): Key {
  const key = keyOf(k), other = typeof key === "number" ? String(key) : typeof key === "string" && String(toInt(Number(key))) === key ? Number(key) : key;
  return !o.has(key) && o.has(other) ? other : key;
}

function wholeIndex(k: Value): number | null {
  if (typeof k === "number") return k;
  if (k instanceof Float) return k.v === Math.trunc(k.v) ? k.v : null;
  if (typeof k !== "string") return null;
  const found = /^\s*[-+]?\d+/.exec(k);
  return found ? toInt(Number(found[0])) : null;
}

export function get(o: Value, k: Value): Value {
  if (Array.isArray(o) || typeof o === "string") {
    const at = wholeIndex(k);
    return at !== null && at >= 0 && at < o.length ? o[at]! : null;
  }
  if (isObj(o)) return k === null ? null : (o.get(keyIn(o, k)) ?? null);
  throw new Stop(`can't read ${show(k)} of ${show(o)}`);
}

function put(o: Value, k: Value, v: Value) {
  if (Array.isArray(o)) {
    const at = wholeIndex(k);
    if (at === null || at < 0) throw new Stop(`a list has no place ${show(k)}`);
    if (at >= MOST_ITEMS) throw new Stop(`a list holds ${MOST_ITEMS} items at most`);
    while (o.length < at) o.push(null);
    o[at] = v;
  } else if (isObj(o) && k !== null) o.set(keyIn(o, k), v);
  else throw new Stop(`can't set ${show(k)} of ${show(o)}`);
}

const both = (a: Value, b: Value): a is number => typeof a === "number" && typeof b === "number";
const N = (v: Value): number => (v instanceof Float ? v.v : (v as number));

function add(a: Value, b: Value): Value {
  if (both(a, b)) return (a + (b as number)) | 0;
  if (isNumber(a) && isNumber(b)) return float(plain(a) + plain(b));
  if (typeof a !== "string" && typeof b !== "string") throw new Stop(`+ needs numbers or text, and got ${show(a)} and ${show(b)}`);
  const out = text(a) + text(b);
  if (out.length > MOST_TEXT) throw new Stop(`a text holds ${MOST_TEXT} characters at most`);
  return out;
}
const minus = (a: Value, b: Value): Value => (both(a, b) ? (a - (b as number)) | 0 : float(N(a) - N(b)));
const times = (a: Value, b: Value): Value => (both(a, b) ? Math.imul(a, b as number) : float(N(a) * N(b)));

function divide(a: Value, b: Value, whole: boolean): Value {
  if (!isNumber(a) || !isNumber(b)) throw new Stop(`${whole ? "/" : "%"} needs two numbers, and got ${show(a)} and ${show(b)}`);
  if (plain(b) === 0) throw new Stop("can't divide by zero");
  if (both(a, b)) {
    const rest = (a % (b as number)) | 0;
    return !whole ? rest : rest === 0 ? (a / (b as number)) | 0 : float(Math.fround(a) / (b as number));
  }
  const x = plain(a), y = plain(b), part = Math.fround(x / y);
  return float(whole ? part : x - y * toInt(part));
}

export type NativeFn = (values: Value[]) => Value;

export class Vm {
  slots: Value[];
  // Instructions run since the start, with what the built-in functions add.
  spent = 0;
  // Past this many it stops, whatever it is doing.
  most = Infinity;
  drawing = false;
  private left = 0;
  private depth = 0;

  constructor(readonly program: Program, private one: ((v: Value) => Value)[], private many: (NativeFn | undefined)[], width: number, height: number) {
    this.slots = Array.from({ length: program.size }, (_, i) => {
      const v = program.slots[i] ?? null;
      return v !== null && typeof v === "object" ? (Array.isArray(v) ? this.constant(v) : new Func(v.f, null)) : this.constant(v);
    });
    this.slots[3] = width;
    this.slots[4] = height;
  }

  private constant(v: Program["slots"][number]): Value {
    if (Array.isArray(v)) return v.map((item) => this.constant(item));
    if (typeof v === "number") return (v | 0) === v ? v : float(v);
    return v as Value;
  }

  // What a built-in function costs beyond its own instruction. Only draw() can't pause to pay for it.
  spend(steps: number) {
    this.left -= steps;
    this.spent += steps;
    if (this.drawing && this.left < 0) this.late();
  }

  private late(): never {
    throw new Stop(this.drawing ? `draw() takes too long: it ran ${DRAW_STEPS} instructions and wasn't done. Work things out when something happens, and only draw them here` : "this never ends");
  }

  private enter(f: Func, from: Value[], at: number, count: number) {
    const r = this.slots, info = f.fn * FN_FIELDS, { fns } = this.program, params = fns[info + 1]!, wanted = fns[info + 2]!;
    for (let i = 0; i < wanted; i++) r[params + i] = i < count ? from[at + i]! : null;
    f.cells?.forEach((cell, i) => { r[fns[info + 5]! + i] = cell; });
  }

  lastCallAt = 0;

  // A built-in function may call this again before it returns, as press() in a test does.
  run(f: Func, args: Value[], limit = ENDLESS_STEPS): Value {
    if (this.spent > this.most) throw new Stop("this takes too long to check");
    const outer = this.left, { depth } = this;
    this.enter(f, args, 0, args.length);
    this.left = limit;
    try {
      return this.go(this.program.fns[f.fn * FN_FIELDS]!);
    } finally {
      this.left = outer;
      this.depth = depth;
    }
  }

  private go(start: number): Value {
    const r = this.slots, { code: c, fns } = this.program, calls: { pc: number; from: number; kept: Value[] }[] = [];
    let a: Value = null, pc = start;
    const call = (to: number, from = 0, kept: Value[] = []) => {
      if (this.depth >= MOST_CALLS) throw new Stop("too many calls inside each other: does a function call itself for ever?");
      this.depth++;
      calls.push({ pc, from, kept });
      pc = to;
    };
    try {
      for (;;) {
        if (this.left <= 0) this.late();
        const i = c[pc++]!, x = i >> 6, s = x & 8191, to = i >> 19;
        this.left--;
        this.spent++;
        switch (OPS[i & 63]!) {
          case "LOAD": a = r[x]!; break;
          case "STORE": r[x] = a; break;
          case "INT": a = x; break;
          case "JUMP": pc = x; break;
          case "LOOP": {
            const v = add(r[s]!, 1);
            r[s] = v;
            if (N(v) < N(r[c[pc]!]!)) pc = to; else pc++;
            break;
          }
          case "GET": a = get(r[s]!, r[to]!); break;
          case "ADDN": case "ADD": a = add(a, r[x]!); break;
          case "JLT": if (N(a) < N(r[s]!)) pc = to; break;
          case "JGE": if (N(a) >= N(r[s]!)) pc = to; break;
          case "JLE": if (N(a) <= N(r[s]!)) pc = to; break;
          case "JGT": if (N(a) > N(r[s]!)) pc = to; break;
          case "JEQI": if (isNumber(a) && plain(a) === s) pc = to; break;
          case "JNEI": if (!isNumber(a) || plain(a) !== s) pc = to; break;
          case "INC": r[s] = add(r[s]!, to); break;
          case "ADDTO": r[x] = add(r[x]!, a); break;
          case "JLTI": if (N(a) < s) pc = to; break;
          case "JGEI": if (N(a) >= s) pc = to; break;
          case "JLEI": if (N(a) <= s) pc = to; break;
          case "JGTI": if (N(a) > s) pc = to; break;
          case "SUBN": a = minus(a, r[x]!); break;
          case "MULN": a = times(a, r[x]!); break;
          case "ADDI": a = add(a, x); break;
          case "SUB": {
            const b = r[x]!;
            if (!isNumber(a) || !isNumber(b)) throw new Stop(`- needs two numbers, and got ${show(a)} and ${show(b)}`);
            a = minus(a, b);
            break;
          }
          case "JF": case "JFB": if (!truth(a)) pc = x; break;
          case "JT": case "JTB": if (truth(a)) pc = x; break;
          case "JEQ": if (same(a, r[s]!)) pc = to; break;
          case "JNE": if (!same(a, r[s]!)) pc = to; break;
          case "CHECK": case "CHECKS": {
            const v = (i & 63) === 30 ? a : r[x]!;
            if (!isNumber(v)) throw new Stop(`this needs a number, and got ${show(v)}${typeof v === "string" ? ". Use a.localeCompare(b) to put texts in order" : ""}`);
            break;
          }
          case "CALL": call(x); break;
          case "RET": {
            const back = calls.pop();
            if (!back) return a;
            this.depth--;
            back.kept.forEach((v, k) => { r[back.from + k] = v; });
            ({ pc } = back);
            break;
          }
          case "ONE": a = this.one[x]!(a); break;
          case "MANY": this.lastCallAt = pc - 1; a = this.many[to & 255]!(r.slice(s, s + (i >> 27))); break;
          case "CALLV": {
            if (!(a instanceof Func)) throw new Stop(`this isn't a function, so it can't be called: ${show(a)}`);
            const info = a.fn * FN_FIELDS, from = fns[info + 3]!, until = fns[info + 4]!;
            call(fns[info]!, from, until > 0 ? r.slice(from, until) : []);
            this.enter(a, r.slice(s, s + to), 0, to);
            break;
          }
          case "SET": put(r[s]!, r[to]!, a); break;
          case "GETI": a = get(r[x]!, a); break;
          case "MODI": a = divide(a, x, false); break;
          case "DIV": a = divide(a, r[x]!, true); break;
          case "MOD": a = divide(a, r[x]!, false); break;
          case "FIELD": a = get(a, r[x]!); break;
          case "LIST": a = r.slice(s, s + to); break;
          case "OBJECT": a = new Map(); break;
          case "NEG": a = typeof a === "number" ? -a | 0 : float(-N(a)); break;
          case "TOINT":
            if (a instanceof Float) a = toInt(a.v);
            else if (typeof a === "boolean" || a === null) a = a ? 1 : 0;
            else if (typeof a !== "number") throw new Stop(`this needs a whole number, and got ${show(a)}`);
            break;
          case "CELL": a = [a]; break;
          case "GETC": a = (r[x] as Value[])[0]!; break;
          case "SETC": (r[x] as Value[])[0] = a; break;
          case "CLOSE": a = new Func(to, r.slice(s, s + fns[to * FN_FIELDS + 6]!)); break;
          case "AND": a = N(a) & N(r[x]!); break;
          case "OR": a = N(a) | N(r[x]!); break;
          case "XOR": a = N(a) ^ N(r[x]!); break;
          case "SHL": a = N(a) << (N(r[x]!) & 31); break;
          case "SHR": a = N(a) >> (N(r[x]!) & 31); break;
        }
      }
    } catch (e) {
      if (e instanceof Stop && e.at < 0) e.at = pc - 1;
      throw e;
    }
  }
}
