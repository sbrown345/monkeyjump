import { Canvas } from "../gfx/canvas.ts";
import { plain, render } from "../sim/debug.ts";
import type { Simulator } from "../sim/sim.ts";
import { storedKey } from "../toybox/ui.ts";
import { isFn, isStr, MChar, MClass, MDict, MDouble, MFloat, MLong, MMethod, MModule, MObj, MResourceId, MSym, type Value } from "../vm/values.ts";
import type { VM } from "../vm/vm.ts";

export interface ValueChange { path: string; before: string; after: string }
export interface ValueComparison { compared: number; changed: ValueChange[]; onlyBefore: string[]; onlyAfter: string[]; notCompared: string[] }

type Children = Map<string, Value>;
const NESTED_ARRAYS = 4;

class NamelessField extends Error {}

const isNested = (v: Value): boolean => v instanceof MObj || v instanceof MClass || v instanceof MModule || v instanceof MMethod || v instanceof MDict;
const isOneValue = (v: Value, levels = NESTED_ARRAYS): boolean => (Array.isArray(v) ? levels > 0 && v.every((x) => isOneValue(x as Value, levels - 1)) : !isNested(v));

// Numbers mj gives out to tell its own objects apart, so an edit that adds a sound changes them.
const MJ_IDS = new Set(["audio"]);

interface Native { text: string; holds: Children; unread: Set<string> }

function hash(px: ArrayLike<number>): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < px.length; i++) h = Math.imul(h ^ px[i]!, 0x01000193);
  return (h >>> 0).toString(16);
}

function nativeState(v: MObj, sim: Simulator): Native {
  const out: Native = { text: "", holds: new Map(), unread: new Set() }, met = new Set<object>([v]);
  const read = (x: unknown, path: string): string => {
    if (x === null || typeof x !== "object") return typeof x === "function" ? (out.unread.add("a callback"), "") : String(x);
    if (x instanceof Canvas) return `${x.w}x${x.h} pixels ${hash(x.px)}`;
    if (ArrayBuffer.isView(x)) return hash(x as Uint8Array);
    if (x instanceof MObj && x.nat && !x.f.size) {
      if (met.has(x)) return "";
      met.add(x);
      return `${x.cls.name}{${read(x.nat, path)}}`;
    }
    if (isNested(x as Value)) { out.holds.set(path, x as Value); return ""; }
    if (met.has(x)) return "";
    met.add(x);
    if (Array.isArray(x)) return `[${x.map((item, i) => read(item, `${path}[${i}]`)).join()}]`;
    if (x.constructor === Object) return Object.entries(x).filter(([k]) => !MJ_IDS.has(k) && k !== "dc").map(([k, item]) => `${k}=${read(item, `${path}.${k}`)}`).join();
    if (isStr(x as Value) || [MFloat, MDouble, MLong, MChar, MSym, MResourceId].some((c) => x instanceof c)) return render(sim.vm, x as Value, 0);
    out.unread.add(`part of ${v.cls.name}`);
    return "";
  };
  if (v.cls.name === "Dc") out.unread.add("Dc");
  else if (v.nat) out.text = read(v.nat, "");
  const timer = sim.timers.find((t) => t.obj === v);
  if (timer) {
    out.text += ` every=${timer.periodUs} repeat=${timer.repeat}`;
    out.unread.add("when a Timer is next due");
  }
  return out;
}

function sizeOf(v: MObj): string {
  const nat = v.nat?.ref?.nat ?? v.nat, canvas = nat?.canvas ?? nat?.bmp?.nat?.canvas;
  if (canvas) return ` ${canvas.w}x${canvas.h}`;
  if (nat?.durUs !== undefined) return ` ${Math.round(nat.durUs / 1000)} ms`;
  if (typeof nat?.running === "boolean") return nat.running ? " running" : " stopped";
  return typeof nat?.v === "number" ? ` ${nat.v}` : "";
}

const isList = (v: Value) => v instanceof MDict || Array.isArray(v);
// Two of a kind are compared part by part, whatever their sizes.
const sameKind = (a: Value, b: Value) => (a instanceof MObj && b instanceof MObj ? a.cls.name === b.cls.name : isList(a) && isList(b) ? a instanceof MDict === b instanceof MDict : kindOf(a) === kindOf(b));

function kindOf(v: Value): string {
  if (v instanceof MObj) return v.cls.name + sizeOf(v);
  if (v instanceof MClass) return `class ${v.name}`;
  if (v instanceof MModule) return `module ${v.name}`;
  if (v instanceof MMethod) return `method(:${v.fn.name})`;
  if (v instanceof MDict) return `Dictionary of ${v.size}`;
  return `Array of ${(v as Value[]).length}`;
}

function fieldsOf(vm: VM, fields: Iterable<[number, Value]>, path: string): Children {
  const out: Children = new Map();
  for (const [id, v] of fields) {
    const raw = vm.prg.symbols.get(id);
    if (raw === undefined) throw new NamelessField();
    const name = plain(raw);
    out.set(`${path}.${out.has(`${path}.${name}`) ? raw : name}`, v);
  }
  return out;
}

function childrenOf(vm: VM, v: Value, path: string): Children {
  if (v instanceof MObj) return fieldsOf(vm, v.f, path);
  if (v instanceof MMethod) return new Map([[`${path}.self`, v.self]]);
  if (v instanceof MClass) return fieldsOf(vm, [...v.variables()].filter(([id]) => !v.staticConsts.has(id)), path);
  if (v instanceof MModule) {
    if (v.path.startsWith("Toybox") || v.name === "Rez") return new Map();
    return fieldsOf(vm, [...v.members].filter(([id, x]) => !isFn(x) && !v.consts.has(id)) as [number, Value][], path);
  }
  if (v instanceof MDict) return new Map(v.entries().map(([k, x], i) => [`${path}[${isNested(k) ? `key ${i}` : render(vm, k, 0)}]`, x]));
  return Array.isArray(v) ? new Map(v.map((x, i) => [`${path}[${i}]`, x as Value])) : new Map();
}

function roots({ app, views, vm, storage }: Simulator): Children {
  const out: Children = new Map(), top = views.length - 1;
  for (const [i, { view, delegate }] of [...views.entries()].reverse()) {
    out.set(i === top ? "view" : `views[${i}].view`, view);
    out.set(i === top ? "delegate" : `views[${i}].delegate`, delegate);
  }
  const saved = new MDict();
  for (const [k, v] of storage) saved.put(storedKey(k), v);
  return out.set("storage", saved).set("app", app).set("$", vm.globals);
}

function firstChange(path: string, before: Value, after: Value, vms: [VM, VM]): ValueChange | null {
  if ((Array.isArray(before) && Array.isArray(after)) || (before instanceof Uint8Array && after instanceof Uint8Array)) {
    if (before.length !== after.length) return { path, before: `${before.length} items`, after: `${after.length} items` };
    for (let i = 0; i < before.length; i++) {
      const change = firstChange(`${path}[${i}]`, before[i] as Value, after[i] as Value, vms);
      if (change) return change;
    }
    return null;
  }
  const text = (v: Value, vm: VM) => (isNested(v) ? kindOf(v) : render(vm, v, 0)), was = text(before, vms[0]), is = text(after, vms[1]);
  return was === is ? null : { path, before: was, after: is };
}

/** Walks both runs together, so an object is compared once however it is reached. Null when a build has no field names. */
export function compareValues(before: Simulator, after: Simulator): ValueComparison | null {
  const vms: [VM, VM] = [before.vm, after.vm], out: ValueComparison = { compared: 0, changed: [], onlyBefore: [], onlyAfter: [], notCompared: [] };
  const unread = new Set<string>();
  const met = new Map<object, Set<object>>(), queue: [path: string, Value, Value][] = [];
  const pair = (a: Children, b: Children) => {
    for (const [path, v] of a) {
      const other = b.get(path);
      if (other === undefined) out.onlyBefore.push(path);
      else queue.push([path, v, other]);
    }
    for (const path of b.keys()) if (!a.has(path)) out.onlyAfter.push(path);
  };
  pair(roots(before), roots(after));
  try {
    for (const [path, a, b] of queue) {
      if (isOneValue(a) || isOneValue(b) || !sameKind(a, b)) {
        const change = firstChange(path, a, b, vms);
        out.compared++;
        if (change) out.changed.push(change);
        continue;
      }
      if (met.get(a as object)?.has(b as object)) continue;
      met.set(a as object, (met.get(a as object) ?? new Set()).add(b as object));
      const mine = childrenOf(vms[0], a, path), theirs = childrenOf(vms[1], b, path);
      if (a instanceof MObj && b instanceof MObj) {
        const was = nativeState(a, before), is = nativeState(b, after);
        if (a.nat || (!mine.size && !theirs.size)) out.compared++;
        if (was.text !== is.text) out.changed.push({ path, before: kindOf(a), after: kindOf(b) + (kindOf(a) === kindOf(b) ? ", with other contents" : "") });
        for (const what of [...was.unread, ...is.unread]) unread.add(what);
        for (const [at, v] of was.holds) mine.set(path + at, v);
        for (const [at, v] of is.holds) theirs.set(path + at, v);
      }
      pair(mine, theirs);
    }
  } catch (e) {
    if (e instanceof NamelessField) return null;
    throw e;
  }
  return { ...out, notCompared: [...unread] };
}
