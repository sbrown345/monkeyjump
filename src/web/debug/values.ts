import { compare, parseValues, plain, render } from "../../sim/debug.ts";
import type { Simulator } from "../../sim/sim.ts";
import { type Fn, isFn, isStr, MClass, MDict, MDouble, MFloat, MLong, MMethod, MModule, MObj, newStr, type Value } from "../../vm/values.ts";
import { OP, type VM } from "../../vm/vm.ts";

export interface Place {
  name: string;
  get(): Value;
  set?(v: Value): void;
}

export type Scope = Map<string, Value>;
export type Reading = (sim: Simulator, scope: Scope) => Value;
type Finding = (sim: Simulator, scope: Scope) => Place;

const MOST_KIDS = 300;

export const text = (sim: Simulator, v: Value, depth = 0) => (Array.isArray(v) && v.length > 12 ? `array of ${v.length}` : plain(render(sim.vm, v, depth)).slice(0, 200));

const variables = (m: MModule) => [...m.members].filter(([, x]) => !isFn(x) && !(x instanceof MClass) && !(x instanceof MModule)) as [number, Value][];

const field = (vm: VM, v: MObj, k: number): Place => ({ name: plain(vm.symName(k)), get: () => v.f.get(k) ?? null, set: (x) => { v.f.set(k, x); } });
const moduleField = (vm: VM, v: MModule, k: number): Place => ({ name: plain(vm.symName(k)), get: () => v.members.get(k) as Value, set: (x) => { v.members.set(k, x); } });
const element = (v: Value[] | Uint8Array, i: number): Place => ({ name: `[${i}]`, get: () => (v[i] ?? null) as Value, set: (x) => { v[i] = x as number; } });
const entry = (vm: VM, v: MDict, k: Value): Place => ({ name: `[${render(vm, k, 0)}]`, get: () => v.get(k), set: (x) => { v.put(k, x); } });

export function placesIn({ vm }: Simulator, v: Value): Place[] {
  if (v instanceof MObj) return [...v.f.keys()].map((k) => field(vm, v, k)).sort((a, b) => a.name.localeCompare(b.name));
  if (Array.isArray(v) || v instanceof Uint8Array) return Array.from({ length: Math.min(v.length, MOST_KIDS) }, (_, i) => element(v, i));
  if (v instanceof MDict) return v.entries().slice(0, MOST_KIDS).map(([k]) => entry(vm, v, k));
  if (v instanceof MModule) return variables(v).map(([k]) => moduleField(vm, v, k));
  return [];
}

function methodsOf(sim: Simulator, v: Value): Map<string, Fn> {
  const out = new Map<string, Fn>();
  const add = (members: Map<number, Value | Fn>) => { for (const [k, x] of members) { const name = plain(sim.vm.symName(k)); if (isFn(x) && !out.has(name)) out.set(name, x as Fn); } };
  if (v instanceof MObj) for (let c: MClass | null = v.cls; c; c = c.parent) { add(c.members); add(c.statics); }
  if (v instanceof MModule) add(v.members);
  return out;
}

export function modules(sim: Simulator): MModule[] {
  return [...new Set(sim.vm.moduleByOffset.values())].filter((m) => m.name !== "globals" && variables(m).length > 0);
}

// A breakpoint's condition can run thousands of times in a callback, so finding a field by name is remembered per class.
const fieldIds = new WeakMap<MClass, Map<string, number>>();

export function member({ vm }: Simulator, v: Value, name: string): Place | undefined {
  if (v instanceof MModule) {
    const found = variables(v).find(([k]) => plain(vm.symName(k)) === name);
    return found && moduleField(vm, v, found[0]);
  }
  if (!(v instanceof MObj)) return undefined;
  const known = fieldIds.get(v.cls) ?? new Map<string, number>(), id = known.get(name);
  if (id !== undefined && v.f.has(id)) return field(vm, v, id);
  const found = [...v.f.keys()].find((k) => plain(vm.symName(k)) === name);
  if (found === undefined) return undefined;
  fieldIds.set(v.cls, known.set(name, found));
  return field(vm, v, found);
}

function openObjects(sim: Simulator): Map<string, () => Value> {
  const top = sim.views.at(-1);
  return new Map<string, () => Value>([["view", () => top?.view ?? null], ["delegate", () => top?.delegate ?? null], ["app", () => sim.app as Value]]);
}

export function moduleNamed(sim: Simulator, name: string): MModule | undefined {
  return [...sim.vm.moduleByOffset.values()].findLast((m) => m.name === name);
}

function root(sim: Simulator, scope: Scope, name: string): Place {
  if (scope.has(name)) return { name, get: () => scope.get(name)! };
  const self = scope.get("self"), found = (self !== undefined && member(sim, self, name)) || member(sim, sim.vm.globals, name);
  if (found) return found;
  const module = moduleNamed(sim, name), open = openObjects(sim).get(name);
  if (module || open) return { name, get: open ?? (() => module!) };
  const inView = member(sim, sim.views.at(-1)?.view ?? null, name);
  if (inView) return inView;
  throw new Error(`${name} is not defined here${/^[A-Z][A-Z0-9_]+$/.test(name) ? ". The compiler replaces enums and many constants with their numbers, so use the number" : ""}`);
}

export const missingName = (wrong: string) => /^([\w$]+) is not defined here/.exec(wrong)?.[1];

// Where a name is, one object away from the open view, such as view.mScene.mHeroX.
export function pathTo(sim: Simulator, name: string): string | undefined {
  for (const [from, get] of openObjects(sim)) {
    const holds = placesIn(sim, get()).find((p) => p.get() instanceof MObj && member(sim, p.get(), name));
    if (holds) return `${from}.${holds.name}.${name}`;
  }
  return undefined;
}

function namesFrom(sim: Simulator, scope: Scope): string[] {
  const self = scope.get("self") ?? null, view = sim.views.at(-1)?.view ?? null;
  return [...openObjects(sim).keys(), ...[...sim.vm.moduleByOffset.values()].map((m) => m.name), ...[sim.vm.globals, self, view].flatMap((v) => placesIn(sim, v).map((p) => p.name)), ...scope.keys()];
}

const literal = (sim: Simulator, source: string): Value | undefined => {
  try {
    const values = parseValues(sim.vm, source);
    return values.length === 1 ? values[0] : undefined;
  } catch {
    return undefined;
  }
};

const LITERAL = /^(?:\d[\w.]*|"(?:[^"\\]|\\.)*"|:[A-Za-z_]\w*|(?:true|false|null)\b)/;
const NAME = /^[A-Za-z_$][\w$]*/;
const COUNT = /^\.(size|length)\(\s*\)/;
// Loosest first. Monkey C binds & and the shifts as tightly as *.
const BINARY = [/^(?:\|\||or\b)/, /^(?:&&|and\b)/, /^(?:==|!=|<=|>=|<(?!<)|>(?!>))/, /^(?:\+|-|\^|\|(?!\|))/, /^(?:\*|\/|%|<<|>>|&(?!&))/];
const OPS: Record<string, number> = { "+": OP.ADD, "-": OP.SUB, "*": OP.MUL, "/": OP.DIV, "%": OP.MOD, "&": OP.AND, "|": OP.OR, "^": OP.XOR, "<<": OP.SHL, ">>": OP.SHR };
const WHOLE_ONLY = /^(?:%|&|\||\^|<<|>>)$/;

const isWhole = (v: Value) => typeof v === "number" || v instanceof MLong;
const isNumber = (v: Value) => isWhole(v) || v instanceof MFloat || v instanceof MDouble;
export const isTrue = (v: Value) => v !== null && v !== false && v !== 0;

// The host would charge the app for wide arithmetic, and reading a value must not change its timing.
function sum(sim: Simulator, op: string, a: Value, b: Value): Value {
  if (op === "+" && (isStr(a) || isStr(b))) return newStr([a, b].map((v) => (isStr(v) ? String(v) : text(sim, v))).join(""));
  const ok = WHOLE_ONLY.test(op) ? isWhole : isNumber, bad = [a, b].find((v) => !ok(v));
  if (bad !== undefined) throw new Error(`${text(sim, bad)} doesn't work with ${op}`);
  const { vm } = sim, { host } = vm;
  vm.host = null;
  try { return vm.arith(OPS[op]!, a, b); } finally { vm.host = host; }
}

function count(sim: Simulator, v: Value, name: string): Value {
  if (name === "length" ? isStr(v) : Array.isArray(v) || v instanceof Uint8Array) return (v as { length: number }).length;
  if (name === "size" && v instanceof MDict) return v.size;
  throw new Error(`${text(sim, v)} has no ${name}() to read`);
}

// Reads Monkey C without running any of the app's code, so it can't change the app.
class Reader {
  constructor(private rest: string) {}

  get left() { return this.rest.trim(); }

  private take(pattern: RegExp): string | undefined {
    this.rest = this.rest.trimStart();
    const found = pattern.exec(this.rest)?.[0];
    if (found !== undefined) this.rest = this.rest.slice(found.length);
    return found;
  }

  whole(): Reading {
    const read = this.binary(0), { left } = this;
    if (/^=/.test(left)) throw new Error("use == to compare");
    if (left.startsWith("(")) throw new Error("this can't call a method, which could change the app");
    if (left) throw new Error(`can't read "${left}"`);
    return read;
  }

  path(): Finding | undefined {
    const first = this.take(NAME);
    if (!first) return undefined;
    let find: Finding = (sim, scope) => root(sim, scope, first), at = first;
    for (;;) {
      const owner = find, before = at, ownerOf = (sim: Simulator, scope: Scope) => {
        const v = owner(sim, scope).get();
        if (v === null) throw new Error(`${before} is null`);
        return v;
      };
      if (COUNT.test(this.rest)) return find;
      const name = this.take(/^\.[A-Za-z_$][\w$]*/)?.slice(1);
      if (name) {
        find = (sim, scope) => {
          const v = ownerOf(sim, scope), method = () => methodsOf(sim, v).get(name), found = member(sim, v, name);
          if (found) return found;
          const fn = method();
          if (!fn) throw new Error(`${before} has no ${name}`);
          const bound = new MMethod(fn, v);
          return { name, get: () => bound };
        };
        at += `.${name}`;
      } else if (this.take(/^\[/)) {
        const key = this.binary(0);
        if (!this.take(/^\]/)) throw new Error("a ] is missing");
        find = (sim, scope) => {
          const v = ownerOf(sim, scope), k = key(sim, scope);
          if (v instanceof MDict) return entry(sim.vm, v, k);
          if (!Array.isArray(v) && !(v instanceof Uint8Array)) throw new Error(`${before} is not a list`);
          if (typeof k !== "number" || k < 0 || k >= v.length) throw new Error(`${before}[${text(sim, k)}] is outside its ${v.length} items`);
          return element(v, k);
        };
        at += "[…]";
      } else return find;
    }
  }

  private binary(level: number): Reading {
    if (level === BINARY.length) return this.unary();
    let read = this.binary(level + 1);
    for (let op = this.take(BINARY[level]!); op; op = this.take(BINARY[level]!)) {
      const a = read, b = this.binary(level + 1), how = op;
      if (level === 0) read = (sim, scope) => isTrue(a(sim, scope)) || isTrue(b(sim, scope));
      else if (level === 1) read = (sim, scope) => isTrue(a(sim, scope)) && isTrue(b(sim, scope));
      else if (level === 2) read = (sim, scope) => compare(a(sim, scope), how as Parameters<typeof compare>[1], b(sim, scope));
      else read = (sim, scope) => sum(sim, how, a(sim, scope), b(sim, scope));
    }
    return read;
  }

  private unary(): Reading {
    if (this.take(/^(?:!(?!=)|not\b)/)) { const read = this.unary(); return (sim, scope) => !isTrue(read(sim, scope)); }
    if (this.take(/^-/)) { const read = this.unary(); return (sim, scope) => sum(sim, "-", 0, read(sim, scope)); }
    if (this.take(/^\(/)) {
      const read = this.binary(0);
      if (!this.take(/^\)/)) throw new Error("a ) is missing");
      return read;
    }
    const hex = this.take(/^0x[\da-f]+/i);
    if (hex) return () => Number(hex) | 0;
    const plainValue = this.take(LITERAL);
    if (plainValue) return (sim) => {
      const v = literal(sim, plainValue);
      if (v === undefined) throw new Error(`can't read "${plainValue}" as a value`);
      return v;
    };
    const find = this.path();
    if (!find) throw new Error(this.left ? `can't read "${this.left}"` : "something is missing at the end");
    const counted = this.take(COUNT);
    return counted ? (sim, scope) => count(sim, find(sim, scope).get(), COUNT.exec(counted)![1]!) : (sim, scope) => find(sim, scope).get();
  }
}

export const reading = (source: string): Reading => new Reader(source).whole();

function placeAt(sim: Simulator, source: string, scope: Scope): Place | null {
  const reader = new Reader(source), find = reader.path();
  return find && !reader.left ? find(sim, scope) : null;
}

// A number typed for a Float stays a Float.
export function readAs(sim: Simulator, source: string, was: Value): Value {
  const v = literal(sim, source) ?? (isStr(was) ? source : undefined);
  if (v === undefined) throw new Error(`can't read "${source}" as a value`);
  return was instanceof MFloat && typeof v === "number" ? new MFloat(v) : v;
}

// Changes a value DevTools showed inside an object, named by its id, or inside a module, named by its path.
export function putByHand(sim: Simulator, owner: number | string, path: string[], typed: string) {
  let place: Place | undefined, at: Value = typeof owner === "number" ? sim.objectWithId(owner) ?? null : sim.vm.moduleByPath.get(owner) ?? null;
  for (const name of path) {
    place = placesIn(sim, at).find((p) => p.name === name);
    if (!place) throw new Error(`${name} isn't there any more`);
    at = place.get();
  }
  place?.set?.(readAs(sim, typed, at));
}

function split(values: string): string[] {
  const out = [""];
  let deep = 0;
  for (const [part] of values.matchAll(/"(?:[^"\\]|\\.)*"|./gs)) {
    if (part === "," && deep === 0) { out.push(""); continue; }
    if ("([{".includes(part)) deep++;
    else if (")]}".includes(part)) deep--;
    out[out.length - 1] += part;
  }
  return out;
}

export function changeIn(sim: Simulator, source: string, scope: Scope): (() => Value) | null {
  if (literal(sim, source) !== undefined) return null;
  const assign = /^([^=!<>]+)=(?!=)\s*(.+)$/s.exec(source), place = assign && placeAt(sim, assign[1]!, scope);
  if (place) {
    const { name, get, set } = place;
    if (!set) throw new Error(`${name} can't be changed`);
    return () => {
      const was = get(), now = evaluate(sim, assign[2]!, scope);
      set(was instanceof MFloat && typeof now === "number" ? new MFloat(now) : now);
      return get();
    };
  }
  const call = /^([^(]+)\((.*)\)$/s.exec(source.trim()), counts = /^(.+)(\.(?:size|length)\(\s*\))$/s.exec(source.trim());
  const owner = counts && placeAt(sim, counts[1]!, scope)?.get();
  if (call && (!counts || owner instanceof MObj)) {
    const name = counts && owner instanceof MObj ? /size|length/.exec(counts[2]!)![0] : "";
    const fn = name ? methodsOf(sim, owner!).get(name) : undefined;
    const target = fn ? new MMethod(fn, owner!) : name ? null : placeAt(sim, call[1]!, scope)?.get();
    if (target instanceof MMethod) return () => {
      const args = call[2]!.trim() ? split(call[2]!).map((a) => evaluate(sim, a.trim(), scope)) : [];
      return sim.callback(`console ${target.fn.name}`, () => sim.vm.callValue(target, args)) as Value;
    };
  }
  return null;
}

// What the console takes: anything reading() does, and a change to the app as well.
export function evaluate(sim: Simulator, source: string, scope: Scope): Value {
  const change = changeIn(sim, source, scope);
  return change ? change() : literal(sim, source) ?? reading(source)(sim, scope);
}

export function complete(sim: Simulator, source: string, scope: Scope): { from: number; names: string[] } {
  const m = /([\w$.[\]":]*?)\.?([\w$]*)$/.exec(source)!, typed = m[2]!, dotted = m[0].slice(0, m[0].length - typed.length).endsWith(".");
  let names: string[] = [];
  if (!dotted) names = m[1] ? [] : namesFrom(sim, scope);
  else try {
    const v = placeAt(sim, m[1]!, scope)?.get() ?? null;
    names = [...placesIn(sim, v).map((p) => p.name).filter((n) => !n.startsWith("[")), ...[...methodsOf(sim, v).keys()].filter((n) => !n.startsWith("<")).map((n) => `${n}()`)];
  } catch {}
  return { from: source.length - typed.length, names: [...new Set(names)].filter((n) => n.startsWith(typed) && n !== typed).slice(0, 14) };
}
