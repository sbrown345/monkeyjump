import { BYTES_MAX, ConstantString, EMPTY, MChar, MClass, MDict, MDouble, MFloat, MLong, MMethod, MModule, MObj, MStaticSelf, MResourceId, MSym } from "../vm/values.ts";
import { Canvas } from "../gfx/canvas.ts";
import { CftFont } from "../gfx/cft.ts";
import { Font, RESOURCE_FONT } from "../gfx/font.ts";
import { Raster } from "../gfx/raster.ts";
import { DcState } from "../toybox/graphics.ts";
import { leftAlone, shapeOf } from "./snapshot.ts";
import { Phone } from "./phone.ts";
import type { Simulator } from "./sim.ts";

type Class = abstract new (...args: never[]) => object;

// The position in this list is written to disk. A page reads only what the same build wrote.
const CLASSES: Class[] = [Object, Array, Map, Set, MFloat, MDouble, MLong, MChar, MSym, MResourceId, MObj, MDict, MClass, MStaticSelf, MModule, MMethod, Canvas, Raster, DcState, Phone, Font, CftFont, String, ConstantString, Uint8Array, Int8Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array, ArrayBuffer, DataView];
const CLASS_IDS = new Map(CLASSES.map((cls, i) => [cls.prototype as object, i]));
const ANCHOR = 255;
const [NUMBER, OTHER, REF, UNDEFINED, NULL, TRUE, FALSE, NO_KEY] = [0, 1, 2, 3, 4, 5, 6, 7];
// What the page and its DevTools hang on a watch, which is the new page's own after a reload.
const PAGE_OWNS = new Set(["onPrint", "onVibrate", "onTransmit", "onWeb", "onActivitySaved", "onFrame", "debug"]);
const TOOLS_OWN = new Set([...PAGE_OWNS, "frameTrace", "perfTrace", "traceCalls", "overdraw", "queueOnGpu", "gpuReads", "waitToChange", "pacer", "breaks", "callTrace", "codeProfile", "lines", "locals"]);
const DRAWING_AIDS = new Set(["qCache", "owner", "paints", "overscan", "far"]);
const FRAMES_KEPT = 1000;
const draws = (o: object) => o instanceof Canvas || o instanceof Raster;

export class CannotSave extends Error {}

// What a watch is made of right after a launch. The same launch makes the same things in the same order, so a number
// means the same thing on another page.
export class Anchors {
  readonly ids = new Map<object, number>();
  readonly things: object[] = [];

  add(root: object) {
    let at = this.things.length;
    this.see(root);
    for (; at < this.things.length; at++) {
      const o = this.things[at]!;
      if (o instanceof Map) for (const [k, v] of o) { this.see(k); this.see(v); }
      else if (o instanceof Set) for (const v of o) this.see(v);
      else if (Array.isArray(o)) for (const v of o) this.see(v);
      else if (ArrayBuffer.isView(o)) this.see(o.buffer);
      else if (typeof o !== "function" && !(o instanceof String)) for (const k of Object.keys(o)) if (!TOOLS_OWN.has(k) && !(draws(o) && DRAWING_AIDS.has(k))) this.see((o as Record<string, unknown>)[k]);
    }
    this.print = this.describe();
  }

  // What a change of build made, in the order it made it.
  also(things: object[]) {
    for (const o of things) this.see(o);
    this.print += `+${things.length}`;
  }

  // Tells two watches apart that were opened with a different app, storage or settings.
  print = "";
  private describe(): string {
    let hash = 0;
    for (const o of this.things) {
      const size = o instanceof Map || o instanceof Set ? o.size : Array.isArray(o) ? o.length : ArrayBuffer.isView(o) ? o.byteLength : typeof o === "function" ? -1 : CLASS_IDS.get(Object.getPrototypeOf(o) as object) ?? -2;
      hash = (Math.imul(hash, 31) + size) | 0;
    }
    return `${this.things.length}:${hash}`;
  }

  private see(v: unknown) {
    if (v === null || (typeof v !== "object" && typeof v !== "function") || this.ids.has(v)) return;
    this.ids.set(v, this.things.length);
    this.things.push(v);
  }
}

export interface SavedState {
  anchors: string;
  kinds: Uint8Array;
  // Per object: its anchor, or how it was made.
  heads: Int32Array;
  keys: string[][];
  tags: Uint8Array;
  numbers: Float64Array;
  others: unknown[];
  texts: string[];
  buffers: { id: string; length: number; most: number }[];
  weak: Int32Array;
}

export type Blobs = Map<string, Uint8Array>;

function hashOf(bytes: Uint8Array): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  const words = bytes.byteOffset % 4 ? new Uint32Array(bytes.slice(0, bytes.length & ~3).buffer) : new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.length >>> 2);
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    a = Math.imul(a ^ w, 0x01000193);
    b = Math.imul((b ^ w) + (a >>> 15), 0x85ebca6b);
  }
  for (let i = bytes.length & ~3; i < bytes.length; i++) a = Math.imul(a ^ bytes[i]!, 0x01000193);
  return `${bytes.length.toString(36)}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

function valueToSave(o: object, k: string): unknown {
  if (draws(o) && DRAWING_AIDS.has(k)) return k === "qCache" ? null : undefined;
  if (k === "run" && "kind" in o && "holds" in o) return null;
  const v = (o as Record<string, unknown>)[k];
  return k === "frames" && "frameCount" in o ? (v as unknown[]).slice(-FRAMES_KEPT) : v;
}

const classIdOf = (o: object) => CLASS_IDS.get(Object.getPrototypeOf(o) as object);

function ownKeys(o: object, sim: Simulator): string[] {
  const skip = leftAlone(o);
  return Object.keys(o).filter((k) => !skip.has(k) && !(o === sim && PAGE_OWNS.has(k)));
}

// Every object that can have changed since the launch, as plain data. `has` says which blobs are stored already.
export function saveState(sim: Simulator, anchors: Anchors, has: (id: string) => boolean): { state: SavedState; blobs: Blobs } {
  const ids = new Map<object, number>(), queue: object[] = [], where = new Map<object, string>();
  const tags: number[] = [], numbers: number[] = [], others: unknown[] = [], texts: string[] = [], kinds: number[] = [], heads: number[] = [];
  const keys: string[][] = [], keyIds = new Map<string, number>(), buffers: SavedState["buffers"] = [], blobs: Blobs = new Map(), weakMaps: WeakMap<WeakKey, unknown>[] = [];

  const idOf = (o: object, holder: object, key: string | number) => {
    let id = ids.get(o);
    if (id === undefined) {
      ids.set(o, (id = queue.length));
      queue.push(o);
      where.set(o, `${(where.get(holder) ?? "").split(" > ").slice(-3).join(" > ")} > ${holder.constructor?.name}.${key}`);
    }
    return id;
  };
  const put = (v: unknown, holder: object, key: string | number) => {
    if (typeof v === "number") { tags.push(NUMBER); numbers.push(v); }
    else if (v === undefined) tags.push(UNDEFINED);
    else if (v === null) tags.push(NULL);
    else if (typeof v === "boolean") tags.push(v ? TRUE : FALSE);
    else if (v === EMPTY) tags.push(NO_KEY);
    else if (typeof v === "string" || typeof v === "bigint") { tags.push(OTHER); others.push(v); }
    else { tags.push(REF); numbers.push(idOf(v as object, holder, key)); }
  };
  const putKeys = (names: string[]) => {
    const text = names.join("\n");
    let id = keyIds.get(text);
    if (id === undefined) { keyIds.set(text, (id = keys.length)); keys.push(names); }
    heads.push(id);
  };
  const fill = (o: object, all: boolean) => {
    if (o instanceof Map) { heads.push(o.size); for (const [k, v] of o) { put(k, o, "key"); put(v, o, "value"); } }
    else if (o instanceof Set) { heads.push(o.size); for (const v of o) put(v, o, "value"); }
    else if (Array.isArray(o)) { heads.push(o.length); for (let i = 0; i < o.length; i++) put(o[i], o, "[]"); }
    else {
      const names = all ? Object.keys(o) : ownKeys(o, sim);
      putKeys(names);
      for (const k of names) put(valueToSave(o, k), o, k);
    }
  };
  const putBuffer = (buffer: ArrayBuffer) => {
    const bytes = new Uint8Array(buffer), id = hashOf(bytes);
    if (!blobs.has(id) && !has(id)) blobs.set(id, bytes.slice());
    heads.push(buffers.length);
    buffers.push({ id, length: buffer.byteLength, most: buffer.resizable ? buffer.maxByteLength : 0 });
  };

  idOf(sim, sim, "");
  for (let at = 0; at < queue.length; at++) {
    const o = queue[at]!, anchor = anchors.ids.get(o);
    if (anchor !== undefined) {
      kinds.push(ANCHOR);
      heads.push(anchor);
      if (o instanceof WeakMap) weakMaps.push(o);
      if (typeof o === "function" || o instanceof ArrayBuffer) { heads.push(0); continue; }
      const shape = shapeOf(o);
      heads.push(shape === "leaf" ? 0 : 1);
      if (shape === "leaf") continue;
      if (shape === "typed") putBuffer((o as Uint8Array).buffer as ArrayBuffer);
      else fill(o, false);
      continue;
    }
    const kind = typeof o === "function" ? undefined : classIdOf(o);
    if (kind === undefined) throw new CannotSave(`${where.get(o)} holds ${typeof o === "function" ? "waiting code" : `a ${o.constructor?.name}`}`);
    kinds.push(kind);
    if (o instanceof ArrayBuffer) putBuffer(o);
    else if (ArrayBuffer.isView(o)) { heads.push(idOf(o.buffer, o, "buffer"), o.byteOffset, o instanceof DataView ? o.byteLength : (o as Uint8Array).length); }
    else if (o instanceof String) { heads.push(texts.length); texts.push(o.valueOf()); }
    else if (o instanceof Font) { heads.push(0, 0); put(o.spec, o, "spec"); put(o.font || o.isResource || o.spec.file.endsWith(".cft") ? null : o.cft, o, "cft"); }
    else { heads.push(Object.isFrozen(o) ? 1 : 0); fill(o, true); }
  }
  const weak: number[] = [];
  for (let m = 0; m < weakMaps.length; m++) {
    for (let i = 0; i < queue.length; i++) {
      const value = weakMaps[m]!.get(queue[i]!);
      if (value === undefined) continue;
      const known = typeof value === "object" && value !== null ? ids.get(value) : undefined;
      if (known !== undefined) weak.push(ids.get(weakMaps[m]!)!, i, known);
      else if (typeof value === "string" || typeof value === "number") { weak.push(ids.get(weakMaps[m]!)!, i, -1 - others.length); others.push(value); }
      else if (isPlain(value)) { weak.push(ids.get(weakMaps[m]!)!, i, -1 - others.length); others.push(value); }
    }
  }
  return { blobs, state: { anchors: anchors.print, kinds: Uint8Array.from(kinds), heads: Int32Array.from(heads), keys, tags: Uint8Array.from(tags), numbers: Float64Array.from(numbers), others, texts, buffers, weak: Int32Array.from(weak) } };
}

const isPlain = (v: unknown): boolean => v === null || typeof v !== "object" ? typeof v !== "function" : (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype) && Object.values(v).every(isPlain);

// Turns a newly launched watch into the saved one.
export function restoreState(sim: Simulator, anchors: Anchors, state: SavedState, blobs: Blobs) {
  if (anchors.print !== state.anchors) throw new Error("the watch didn't open the way it did before");
  const { kinds, heads, keys, tags, numbers, others, texts } = state, made: object[] = [], later: (() => void)[] = [];
  let head = 0, tag = 0, number = 0, other = 0;
  const bytesOf = (i: number) => {
    const bytes = blobs.get(state.buffers[i]!.id);
    if (!bytes) throw new Error("part of the saved state is missing");
    return bytes;
  };
  // Making comes first and filling second, as objects refer to ones that come after them.
  const starts: [kind: number, head: number][] = [];
  for (const kind of kinds) {
    starts.push([kind, head]);
    if (kind === ANCHOR) head += heads[head + 1] ? 3 : 2;
    else if (kind === CLASSES.indexOf(ArrayBuffer) || kind === CLASSES.indexOf(String) || kind === CLASSES.indexOf(ConstantString)) head += 1;
    else if (isView(kind)) head += 3;
    else head += 2;
  }
  const make = (i: number): object => {
    if (made[i]) return made[i];
    const [kind, at] = starts[i]!;
    if (kind === ANCHOR) return (made[i] = anchors.things[heads[at]!]!);
    const cls = CLASSES[kind]! as unknown as { new (...args: unknown[]): object; prototype: object };
    if (cls === (ArrayBuffer as unknown)) {
      const { length, most } = state.buffers[heads[at]!]!, buffer = most ? new ArrayBuffer(length, { maxByteLength: Math.max(most, BYTES_MAX) }) : new ArrayBuffer(length);
      new Uint8Array(buffer).set(bytesOf(heads[at]!));
      return (made[i] = buffer);
    }
    if (isView(kind)) {
      const buffer = make(heads[at]!) as ArrayBuffer, offset = heads[at + 1]!, length = heads[at + 2]!;
      return (made[i] = buffer.resizable && !offset ? new cls(buffer) : new cls(buffer, offset, length));
    }
    if (cls === (String as unknown) || cls === (ConstantString as unknown)) return (made[i] = new (cls as unknown as typeof ConstantString)(texts[heads[at]!]));
    if (cls === (Array as unknown) || cls === (Map as unknown) || cls === (Set as unknown)) return (made[i] = new cls());
    return (made[i] = Object.create(cls.prototype) as object);
  };
  for (let i = 0; i < starts.length; i++) make(i);
  const take = (): unknown => {
    switch (tags[tag++]) {
      case NUMBER: return numbers[number++];
      case REF: return made[numbers[number++]!];
      case UNDEFINED: return undefined;
      case NULL: return null;
      case TRUE: return true;
      case FALSE: return false;
      case NO_KEY: return EMPTY;
      default: return others[other++];
    }
  };
  for (let i = 0; i < starts.length; i++) {
    const [kind, at] = starts[i]!, o = made[i]!;
    let size: number;
    if (kind !== ANCHOR && o instanceof Font) {
      const spec = take() as Font["spec"], bitmap = take();
      later.push(() => Object.assign(o, spec.file.startsWith(RESOURCE_FONT) ? sim.res.readFont(Number(spec.file.slice(RESOURCE_FONT.length))) : new Font(spec, (bitmap ?? undefined) as CftFont | undefined), { spec }));
      continue;
    }
    if (kind === ANCHOR) {
      if (!heads[at + 1]) continue;
      size = heads[at + 2]!;
      if (ArrayBuffer.isView(o)) {
        const buffer = o.buffer as ArrayBuffer, bytes = bytesOf(size);
        if (buffer.byteLength !== bytes.length) buffer.resize(bytes.length);
        new Uint8Array(buffer).set(bytes);
        continue;
      }
    } else {
      if (isView(kind) || o instanceof ArrayBuffer || o instanceof String) continue;
      size = heads[at + 1]!;
      if (heads[at]) later.push(() => Object.freeze(o));
    }
    if (o instanceof Map) { o.clear(); for (let k = 0; k < size; k++) { const key = take(); o.set(key, take()); } }
    else if (o instanceof Set) { o.clear(); for (let k = 0; k < size; k++) o.add(take()); }
    else if (Array.isArray(o)) { o.length = size; for (let k = 0; k < size; k++) o[k] = take(); }
    else {
      const names = keys[size]!, fields = o as Record<string, unknown>;
      if (kind === ANCHOR) for (const k of ownKeys(o, sim)) if (!names.includes(k)) delete fields[k];
      if (o instanceof Canvas) o.forgetCopies();
      for (const k of names) { const v = take(); if (!Object.is(fields[k], v)) fields[k] = v; }
    }
  }
  for (const event of sim.events) if (event.kind) sim.giveRun(event);
  for (const freeze of later) freeze();
  for (let i = 0; i < state.weak.length; i += 3) {
    const value = state.weak[i + 2]!;
    (made[state.weak[i]!] as WeakMap<object, unknown>).set(made[state.weak[i + 1]!]!, value < 0 ? others[-1 - value] : made[value]);
  }
}

const VIEWS = new Set([Uint8Array, Int8Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array, DataView].map((cls) => CLASSES.indexOf(cls)));
const isView = (kind: number) => VIEWS.has(kind);
