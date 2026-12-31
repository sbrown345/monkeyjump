import type { Canvas } from "../gfx/canvas.ts";
import type { BitmapFormat } from "../sim/resources.ts";
import type { VT } from "../prg/reader.ts";

export class MFloat {
  constructor(public v: number) {}
}
export class MDouble {
  constructor(public v: number) {}
}
export class MLong {
  constructor(public v: bigint) {}
}
export class MChar {
  constructor(public c: number) {}
}
export interface StoredImage { canvas: Canvas; paletted?: boolean; bpp?: number; format?: BitmapFormat }
export class StoredObject {
  constructor(
    public className: string,
    public nat: Record<string, unknown>,
    public image?: StoredImage,
  ) {}
}
export class MSym {
  constructor(
    public id: number,
    public name: string,
  ) {}
}

export class MResourceId {
  constructor(
    public id: number,
    public name: string,
  ) {}
}

export type NativeImpl = (vm: any, self: Value, args: Value[]) => Value;

export interface Fn {
  name: string;
  owner: MClass | MModule | null;
  pc: number; // bytecode entry (code offset), -1 for natives
  native?: NativeImpl;
  costUs?: number;
  arity?: number;
  costKey?: string;
  ownerCostKey?: string;
  isPrim?: boolean;
}

export class MClass {
  members = new Map<number, Value | Fn>();
  statics = new Map<number, Value | Fn>();
  staticInit: Fn | null = null;
  staticsUsed = false;
  readonly staticSelf = new MStaticSelf(this);
  ownInstanceFields: { sym: number; type: VT; make: () => Value }[] = [];
  init: Fn | null = null; // <init> (field initialisers)
  native: NativeClass | null = null;
  hidden = new Map<number, MClass>();
  consts = new Map<number, MClass>();
  staticConsts = new Set<number>();
  keyHash: Fn | null = null;
  keyEquals: Fn | null = null;
  notLoadedIn?: string;
  unavailable?: string;
  standIn?: boolean;
  constructor(
    public name: string,
    public path: string,
    public parent: MClass | null,
    public module: MModule | null,
  ) {}
  lookup(sym: number): Value | Fn | undefined {
    for (let c: MClass | null = this; c; c = c.parent) {
      const v = c.members.get(sym);
      if (v !== undefined) return v;
    }
    for (let c: MClass | null = this; c; c = c.parent) {
      const v = c.statics.get(sym);
      if (v !== undefined) return v;
    }
    return undefined;
  }
  *variables(): Generator<[number, Value]> {
    for (const held of [this.members, this.statics]) for (const [sym, v] of held) if (!isFn(v)) yield [sym, v];
  }
  isSubclassOf(other: MClass): boolean {
    for (let c: MClass | null = this; c; c = c.parent) if (c === other) return true;
    return false;
  }
}

// What `self` is in a static function called through its class: Garmin's simulator says it isn't == to the class.
export class MStaticSelf {
  constructor(public cls: MClass) {}
}

export interface NativeClass {
  // Called on `new`, before any bytecode runs, so subclasses of native classes
  // (View, BehaviorDelegate...) also get their native state.
  alloc?: (obj: MObj) => void;
}

export class MModule {
  members = new Map<number, Value | Fn>();
  consts = new Set<number>();
  init: Fn | null = null;
  initialized = false;
  used = false;
  notLoadedIn?: string;
  unavailable?: string;
  notForThisApp?: string;
  constructor(
    public name: string,
    public path: string,
    public parent: MModule | null,
  ) {}
}

// id is per VM (hashCode and "Obj: 12" show it), so a run replays the same
// in any process.
export class MObj {
  f = new Map<number, Value>();
  // A parent's fields that a subclass redeclares as hidden: code that can't see the subclass's own gets these.
  covered: Map<number, Value> | null = null;
  nat: any = undefined;
  constructor(
    public cls: MClass,
    public id: number,
  ) {}
}

// ByteArrays grow in place (add, addAll), so they sit on a resizable
// buffer that can reach more than a whole app heap (the watch's is ~780 KB):
// the memory limit, not the buffer, decides how far one can grow.
export const BYTES_MAX = 1 << 20;
export function newBytes(src: number | ArrayLike<number>): Uint8Array {
  const n = typeof src === "number" ? src : src.length;
  const b = new Uint8Array(new ArrayBuffer(n, { maxByteLength: Math.max(BYTES_MAX, n * 2) }));
  if (typeof src !== "number") b.set(src);
  return b;
}

// Append to a ByteArray in place; false if it can't grow that far.
export function growBytes(b: Uint8Array, extra: ArrayLike<number>): boolean {
  const buf = b.buffer as ArrayBuffer & { resizable?: boolean; maxByteLength?: number; resize?: (n: number) => void };
  const n = b.length;
  if (!buf.resizable || n + extra.length > (buf.maxByteLength ?? 0)) return false;
  // a.addAll(a): the source is a live view of the buffer being resized.
  const src = extra instanceof Uint8Array && extra.buffer === b.buffer ? extra.slice() : extra;
  buf.resize!(n + src.length);
  b.set(src, n);
  return true;
}

export class MMethod {
  // By method(). A function only looked up to be called takes no heap.
  made = false;
  constructor(
    public fn: Fn,
    public self: Value,
  ) {}
}

// Monkey C Strings are heap objects: == compares references. A string the
// app makes (a literal run, a concatenation, a native's result) is a boxed
// JS String, so two of them with the same text are still different objects.
// Plain JS strings still appear (nested values from natives) and compare by
// text.
export const isStr = (v: unknown): v is string | String => typeof v === "string" || v instanceof String;
export const newStr = (s: string): String => new String(s);
// A string from a constant block keeps the NUL it is stored with, so it takes one byte more.
export class ConstantString extends String {}

const LAST_PRINTABLE_CHAR = 0x10fffe;

export const isCharacter = (code: number) => code >= 0 && code <= LAST_PRINTABLE_CHAR && !(code >= 0xd800 && code <= 0xdfff);

// A String can hold a character above this, but a Char can't print one.
const LAST_PRINTED_CHAR = 0xffff;

export function charText(code: number): string {
  if (code === 0) return "";
  return isCharacter(code) && code <= LAST_PRINTED_CHAR ? String.fromCodePoint(code) : "\ufffd";
}

// Garmin's String.hashCode (SDK 9.3 simulator): h = h * 997 + byte in 32
// bits over the UTF-8 bytes read as signed chars, then h + (h >>> 5).
export function strHash(s: string): number {
  return hashBytes(new Int8Array(new TextEncoder().encode(s)));
}

export function hashBytes(bytes: Int8Array | Uint8Array): number {
  let h = 0;
  for (const c of bytes) h = (Math.imul(h, 997) + c) | 0;
  return (h + (h >>> 5)) | 0;
}

// The hash a Dictionary files a key under. Numbers, Chars, Booleans, Strings,
// Symbols and Floats are values; Longs, Doubles and objects hash by heap
// handle on Garmin, which can't be reproduced, so they get a stand-in.
export function keyHash(k: Value): number {
  if (typeof k === "number") return k;
  if (isStr(k)) return strHash(String(k));
  if (typeof k === "boolean") return k ? 1 : 0;
  if (k instanceof MChar) return k.c;
  if (k instanceof MSym || k instanceof MResourceId) return k.id | 0;
  if (k instanceof MFloat) { const d = new DataView(new ArrayBuffer(4)); d.setFloat32(0, k.v); return d.getInt32(0); }
  if (k instanceof MLong) return Number(BigInt.asIntN(32, k.v));
  if (k instanceof MDouble) return Math.trunc(k.v) | 0;
  return 0;
}

// Table sizes Garmin's Dictionary grows through (measured to 16427; the last
// two are a guess at the same pattern).
const DICT_SIZES = [5, 11, 19, 37, 67, 131, 283, 521, 1033, 2053, 4099, 8219, 16427, 32771, 65581];
export const EMPTY = Symbol("empty");

export interface KeyMethods {
  hashOfKey(k: MObj): number;
  keysEqual(wanted: MObj, stored: MObj): boolean;
}
type Entry = [key: Value, value: Value];

// Iteration order is Garmin's: a main table indexed by (hash >>> 0) % size,
// keys that collide in an overflow area read after it, each in the lowest
// free spot and chained to its slot in arrival order. Removing a slot's key
// moves the first key of its chain into the slot. A put that could pass 90%
// full grows the table to the next size, and a remove from a table at most 40%
// full shrinks it to the one before, both before looking for the key. A
// literal of k entries starts at the first size above k. Found with Garmin's
// simulator.
export class MDict {
  m = new Map<unknown, Entry>();
  private cap: number;
  private main: unknown[];
  private over: unknown[] = [];
  private chains = new Map<number, unknown[]>();
  private ownHashes: Map<Entry, number> | null = null;
  constructor(hint = 0) {
    this.cap = DICT_SIZES.find((s) => s > hint) ?? DICT_SIZES[DICT_SIZES.length - 1]!;
    this.main = new Array(this.cap).fill(EMPTY);
  }
  get size() {
    return this.m.size;
  }
  get capacity() {
    return this.cap;
  }
  growsTo(): number | null {
    return this.m.size + 1 > Math.ceil(0.9 * this.cap) ? DICT_SIZES.find((s) => s > this.cap) ?? this.cap * 2 + 1 : null;
  }
  get hashesOwnKeys() {
    return this.ownHashes !== null;
  }
  entries(): Entry[] {
    const out: Entry[] = [];
    for (const id of this.main) if (id !== EMPTY) out.push(this.m.get(id)!);
    for (const id of this.over) if (id !== EMPTY) out.push(this.m.get(id)!);
    return out;
  }
  private slotOf(e: Entry) {
    return ((this.ownHashes?.get(e) ?? keyHash(e[0])) >>> 0) % this.cap;
  }
  private place(id: unknown, e: Entry) {
    const i = this.slotOf(e);
    if (this.main[i] === EMPTY) { this.main[i] = id; return; }
    const f = this.over.indexOf(EMPTY);
    if (f >= 0) this.over[f] = id;
    else this.over.push(id);
    const chain = this.chains.get(i);
    if (chain) chain.push(id);
    else this.chains.set(i, [id]);
  }
  private rehash(cap: number, app?: KeyMethods) {
    const old = this.entries(), own = this.ownHashes;
    if (own && app) this.ownHashes = new Map(old.filter((e) => own.has(e)).map((e) => [e, app.hashOfKey(e[0] as MObj)]));
    this.cap = cap;
    this.main = new Array(this.cap).fill(EMPTY);
    this.over = [];
    this.chains.clear();
    for (const e of old) this.place(own?.has(e) ? e : MDict.keyOf(e[0]), e);
  }
  static keyOf(k: Value): unknown {
    if (k === null || typeof k === "number" || typeof k === "boolean") return k;
    if (isStr(k)) return "s\u0000" + k;
    if (k instanceof MSym) return "y\u0000" + k.id;
    if (k instanceof MResourceId) return "r\u0000" + k.id;
    if (k instanceof MFloat || k instanceof MDouble) return (k instanceof MFloat ? "f\u0000" : "d\u0000") + (Object.is(k.v, -0) ? "-0" : k.v);
    if (k instanceof MLong) return "l\u0000" + k.v;
    if (k instanceof MChar) return "c\u0000" + k.c;
    return k;
  }
  // Garmin asks the wanted key about every key in the slot, also one whose full hash is another.
  private findOwn(k: MObj, hash: number, app: KeyMethods): Entry | undefined {
    const i = (hash >>> 0) % this.cap;
    for (const id of [this.main[i], ...(this.chains.get(i) ?? [])] as Entry[]) if (this.ownHashes?.has(id) && app.keysEqual(k, id[0] as MObj)) return id;
    return undefined;
  }
  // Without the app's methods, as when a debugger looks, a key is found by identity.
  private idOf(k: Value, app?: KeyMethods): unknown {
    const id = MDict.keyOf(k);
    if (!(typeof id === "object" && id instanceof MObj && id.cls.keyHash)) return id;
    return app ? this.findOwn(id, app.hashOfKey(id), app) : this.entries().find((e) => e[0] === id);
  }
  get(k: Value, app?: KeyMethods): Value {
    const e = this.m.get(this.idOf(k, app));
    return e ? e[1] : null;
  }
  has(k: Value, app?: KeyMethods) {
    return this.m.has(this.idOf(k, app));
  }
  put(k: Value, v: Value, app?: KeyMethods) {
    const larger = this.growsTo();
    if (larger !== null) this.rehash(larger, app);
    const id = MDict.keyOf(k);
    if (app && typeof id === "object" && id instanceof MObj && id.cls.keyHash) { this.putOwn(id, v, app); return; }
    const e = this.m.get(app ? id : this.idOf(k));
    if (e) { e[1] = v; return; }
    const added: Entry = [k, v];
    this.m.set(id, added);
    this.place(id, added);
  }
  private putOwn(k: MObj, v: Value, app: KeyMethods) {
    const hash = app.hashOfKey(k), found = this.findOwn(k, hash, app), e = found ?? [k, v];
    e[0] = k;
    e[1] = v;
    (this.ownHashes ??= new Map()).set(e, hash);
    if (found) return;
    this.m.set(e, e);
    this.place(e, e);
  }
  remove(k: Value, app?: KeyMethods) {
    const smaller = DICT_SIZES.findLast((s) => s < this.cap);
    if (smaller && this.m.size <= Math.floor(0.4 * this.cap)) this.rehash(smaller, app);
    const id = this.idOf(k, app), e = this.m.get(id);
    if (!e) return;
    const i = this.slotOf(e);
    this.m.delete(id);
    this.ownHashes?.delete(e);
    const chain = this.chains.get(i) ?? [];
    const moved = this.main[i] === id ? chain.shift() : chain.splice(chain.indexOf(id), 1)[0];
    if (this.main[i] === id) this.main[i] = moved ?? EMPTY;
    if (moved !== undefined) this.over[this.over.indexOf(moved)] = EMPTY;
  }
}

export type Value =
  | null
  | boolean
  | number
  | string
  | String
  | MFloat
  | MDouble
  | MLong
  | MChar
  | MSym
  | MResourceId
  | Value[]
  | Uint8Array
  | MDict
  | MObj
  | StoredObject
  | MClass
  | MStaticSelf
  | MModule
  | MMethod;

export function isFn(v: unknown): v is Fn {
  return typeof v === "object" && v !== null && (v as Fn).pc !== undefined && !(v instanceof MObj);
}

export const f32 = Math.fround;

export function typeName(v: Value): string {
  if (v === null) return "Null";
  if (typeof v === "number") return "Number";
  if (typeof v === "boolean") return "Boolean";
  if (isStr(v)) return "String";
  if (v instanceof MFloat) return "Float";
  if (v instanceof MDouble) return "Double";
  if (v instanceof MLong) return "Long";
  if (v instanceof MChar) return "Char";
  if (v instanceof MSym) return "Symbol";
  if (v instanceof MResourceId) return "ResourceId";
  if (v instanceof StoredObject) return v.className.split(".").pop()!;
  if (Array.isArray(v)) return "Array";
  if (v instanceof Uint8Array) return "ByteArray";
  if (v instanceof MDict) return "Dictionary";
  if (v instanceof MMethod) return "Method";
  if (v instanceof MClass || v instanceof MStaticSelf) return "Class";
  if (v instanceof MModule) return "Module";
  if (v instanceof MObj) return v.cls.name;
  return "?";
}

export function fmtFloat(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (x === Infinity) return "inf";
  if (x === -Infinity) return "-inf";
  return toFixedEven(x, 6);
}

export function toFixedEven(x: number, f: number): string {
  if (!Number.isFinite(x)) return String(x);
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, Math.abs(x));
  const hi = dv.getUint32(0), lo = dv.getUint32(4);
  let e = (hi >>> 20) & 0x7ff;
  let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  if (e === 0) e = 1;
  else m |= 1n << 52n;
  e -= 1075; // |x| = m * 2^e
  let num = m * 10n ** BigInt(f), den = 1n;
  if (e >= 0) num <<= BigInt(e);
  else den <<= BigInt(-e);
  let q = num / den;
  const r2 = 2n * (num % den);
  if (r2 > den || (r2 === den && (q & 1n) === 1n)) q += 1n;
  const s = q.toString().padStart(f + 1, "0");
  const out = f ? `${s.slice(0, -f)}.${s.slice(-f)}` : s;
  return x < 0 || Object.is(x, -0) ? "-" + out : out;
}
