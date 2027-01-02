import { CutTexts } from "./cut-text.ts";
import { inflateSync } from "fflate";
import { Canvas } from "../gfx/canvas.ts";
import { CftFont } from "../gfx/cft.ts";
import { Font } from "../gfx/font.ts";
import { Raster } from "../gfx/raster.ts";
import { DcState } from "../toybox/graphics.ts";
import { AntAir } from "../toybox/ant.ts";
import { ConstantString, MChar, MClass, MDict, MDouble, MFloat, MLong, MMethod, MModule, MObj, MStaticSelf, MResourceId, MSym } from "../vm/values.ts";
import { VM } from "../vm/vm.ts";
import { Gpu } from "./gpu.ts";
import { LeakFinder } from "./leaks.ts";
import { Phone } from "./phone.ts";
import { DecodedImages, FullPool } from "./pool.ts";
import { Resources } from "./resources.ts";
import { Simulator } from "./sim.ts";

const PAGE = 1024;
const SLOT_BYTES = 8;
const SAVE_BYTES = 64;

type Typed = Uint8Array | Int8Array | Uint16Array | Int32Array | Uint32Array | Float32Array | Float64Array;
type Shape = "leaf" | "list" | "map" | "set" | "typed" | "fields";
type Class = abstract new (...args: never[]) => object;

interface Save {
  keys: string[] | null;
  slots: unknown[];
  pages: Page[] | null;
  length: number;
  bytes: number;
  holders: number;
}

// The pages one snapshot added. They are packed together off the main thread, and unpacked when a restore needs one.
class Pack {
  holders = 0;
  bytes: number;
  private packed: Uint8Array | null = null;
  constructor(readonly pages: Page[], squeezed: boolean, private repriced: (by: number) => void) {
    this.bytes = pages.reduce((sum, page) => sum + page.length * page.kind.BYTES_PER_ELEMENT, 0);
    for (const page of pages) page.pack = this;
    if (squeezed && typeof CompressionStream !== "undefined") void this.squeeze();
  }

  private async squeeze() {
    const raw = this.pages.map(({ data }) => new Uint8Array(data!.buffer as ArrayBuffer, data!.byteOffset, data!.byteLength));
    const packed = new Uint8Array(await new Response(new Blob(raw).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
    if (this.holders) this.repriced(packed.length - this.bytes);
    this.bytes = packed.length;
    this.packed = packed;
    for (const page of this.pages) if (!page.inUse) page.data = null;
  }

  letGo(page: Page) {
    page.inUse = false;
    if (this.packed) page.data = null;
  }

  unpack() {
    const all = inflateSync(this.packed!);
    let at = 0;
    for (const page of this.pages) {
      const end = at + page.length * page.kind.BYTES_PER_ELEMENT;
      page.data ??= new page.kind(all.slice(at, end).buffer);
      at = end;
    }
  }
}

class Page {
  inUse = true;
  pack!: Pack;
  readonly length: number;
  readonly kind: { new (buffer: ArrayBuffer): Typed; BYTES_PER_ELEMENT: number };
  constructor(public data: Typed | null) {
    this.length = data!.length;
    this.kind = data!.constructor as Page["kind"];
  }
}

export interface Snapshot { objects: object[]; saves: Save[] }

const NEVER_CHANGES: Class[] = [MFloat, MDouble, MLong, MChar, MSym, MResourceId, String, ConstantString, Font, CftFont, DataView, ArrayBuffer, WeakMap, Date];
const TYPED: Class[] = [Uint8Array, Int8Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array];

// What a class holds besides the run's state: the app and device it was given, caches, and what DevTools hangs on it.
const LEFT_ALONE = new Map<Class, string[]>([
  [Object, []], [MObj, []], [MDict, []], [MClass, []], [MStaticSelf, []], [MModule, []], [MMethod, []], [DcState, []], [Gpu, []], [LeakFinder, []], [DecodedImages, []], [FullPool, []], [CutTexts, []], [AntAir, []],
  [Simulator, ["prg", "prgBytes", "profile", "api", "opts", "frameTrace", "perfTrace", "traceCalls", "overdraw", "queueOnGpu", "gpuReads", "waitToChange", "pacer"]],
  [VM, ["prg", "code", "dv", "host", "hooks", "native", "toyboxBySym", "syms", "framePool", "breaks", "callTrace", "codeProfile", "containerCache"]],
  [Canvas, ["owner", "paints", "overscan", "drawNo", "blended", "qCache"]],
  [Raster, ["far", "hits", "xs"]],
  [Resources, ["buf", "dv", "bySymbol", "byTable", "idsByTable", "jsonCache"]],
  [Phone, ["opts"]],
]);

const FIELD_CLASSES = new Map([...LEFT_ALONE].map(([cls, keys]) => [cls.prototype as object, new Set(keys)]));
const SHAPES = new Map<object | null, Shape>([
  [Array.prototype, "list"], [Map.prototype, "map"], [Set.prototype, "set"],
  ...NEVER_CHANGES.map((cls) => [cls.prototype as object, "leaf"] as const),
  ...TYPED.map((cls) => [cls.prototype as object, "typed"] as const),
  ...[...FIELD_CLASSES.keys()].map((proto) => [proto, "fields"] as const),
]);
const NOTHING_LEFT_ALONE = new Set<string>();

export function savesFieldsOf(cls: Class, leftAlone: string[]) {
  FIELD_CLASSES.set(cls.prototype as object, new Set(leftAlone));
  SHAPES.set(cls.prototype as object, "fields");
}

export function shapeOf(o: object): Shape {
  const shape = SHAPES.get(Object.getPrototypeOf(o) as object | null);
  if (!shape) throw new Error(`a snapshot doesn't know what a ${o.constructor?.name ?? "bare object"} holds: add it to src/sim/snapshot.ts`);
  if (Object.isFrozen(o)) return "leaf";
  if (o instanceof MClass && o.native) return "leaf";
  if (o instanceof MModule && o.path.startsWith("Toybox")) return "leaf";
  if (shape === "fields" && "pc" in o && "owner" in o) return "leaf";
  return shape;
}

export const leftAlone = (o: object) => FIELD_CLASSES.get(Object.getPrototypeOf(o) as object) ?? NOTHING_LEFT_ALONE;

function keysOf(o: object): string[] {
  const skip = leftAlone(o), keys = Object.keys(o);
  return skip.size ? keys.filter((k) => !skip.has(k)) : keys;
}

function slotsOf(o: object, shape: Shape, keys: string[] | null): unknown[] {
  if (shape === "list") return o as unknown[];
  if (shape === "set") return [...(o as Set<unknown>)];
  if (shape === "map") {
    const slots: unknown[] = [];
    for (const [k, v] of o as Map<unknown, unknown>) slots.push(k, v);
    return slots;
  }
  return keys!.map((k) => (o as Record<string, unknown>)[k]);
}

function sameList(a: readonly unknown[], b: readonly unknown[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false;
  return true;
}

function samePage(page: Typed, from: Typed, start: number, length: number): boolean {
  if (page.length !== length) return false;
  for (let i = 0; i < length; i++) if (page[i] !== from[start + i]) return false;
  return true;
}

// Copies of everything that can change in a run. A copy is put back into the same objects, so what the simulator's
// closures hold stays true. Snapshots share what didn't change between them.
export class Snapshots {
  bytes = 0;
  private latest = new Map<object, Save>();
  private inUse = new Set<Page>();
  private added: Page[] = [];

  constructor(private readonly squeezed = true) {}

  take(roots: object[], squeezed = this.squeezed): Snapshot {
    this.added = [];
    const objects: object[] = [], saves: Save[] = [], shapes: Shape[] = [], seen = new Set<object>();
    const visit = (v: unknown) => {
      if (typeof v !== "object" || v === null || seen.has(v)) return;
      seen.add(v);
      const shape = shapeOf(v);
      if (shape === "leaf") return;
      objects.push(v);
      shapes.push(shape);
    };
    roots.forEach(visit);
    for (let i = 0; i < objects.length; i++) {
      const o = objects[i]!, shape = shapes[i]!, was = this.latest.get(o);
      if (shape === "typed") { saves.push(this.saveTyped(o as Typed, was)); continue; }
      const keys = shape === "fields" ? keysOf(o) : null, slots = slotsOf(o, shape, keys);
      for (const v of slots) visit(v);
      saves.push(was && sameList(was.slots, slots) && (!keys || sameList(was.keys!, keys)) ? was
        : { keys, slots: shape === "list" ? slots.slice() : slots, pages: null, length: slots.length, bytes: SAVE_BYTES + slots.length * SLOT_BYTES, holders: 0 });
    }
    if (this.added.length) new Pack(this.added, squeezed, (by) => { this.bytes += by; });
    for (const save of saves) this.hold(save);
    this.bytes += objects.length * 2 * SLOT_BYTES;
    return this.standOn({ objects, saves });
  }

  restore(snapshot: Snapshot) {
    const { objects, saves } = snapshot;
    for (const page of pagesOf(saves)) if (!page.data) page.pack.unpack();
    for (let i = 0; i < objects.length; i++) putBack(objects[i]!, saves[i]!);
    this.standOn(snapshot);
  }

  // The next snapshot is compared with this one, so its pages stay unpacked.
  private standOn(snapshot: Snapshot): Snapshot {
    const { objects, saves } = snapshot, was = this.inUse;
    this.latest = new Map(objects.map((o, i) => [o, saves[i]!]));
    this.inUse = new Set(pagesOf(saves));
    for (const page of this.inUse) { page.inUse = true; was.delete(page);}
    for (const page of was) page.pack.letGo(page);
    return snapshot;
  }

  drop({ objects, saves }: Snapshot) {
    this.bytes -= objects.length * 2 * SLOT_BYTES;
    for (const save of saves) {
      if (--save.holders) continue;
      this.bytes -= save.bytes;
      for (const { pack } of save.pages ?? []) if (!--pack.holders) this.bytes -= pack.bytes;
    }
  }

  private hold(save: Save) {
    if (save.holders++) return;
    this.bytes += save.bytes;
    for (const { pack } of save.pages ?? []) if (!pack.holders++) this.bytes += pack.bytes;
  }

  private saveTyped(from: Typed, was: Save | undefined): Save {
    const pages: Page[] = [];
    let same = was?.length === from.length;
    for (let start = 0; start < from.length; start += PAGE) {
      const length = Math.min(PAGE, from.length - start), old = was?.pages![start / PAGE];
      if (old && samePage(old.data!, from, start, length)) { pages.push(old); continue; }
      same = false;
      const page = new Page(from.slice(start, start + length));
      pages.push(page);
      this.added.push(page);
    }
    return same ? was! : { keys: null, slots: [], pages, length: from.length, bytes: SAVE_BYTES + pages.length * SLOT_BYTES, holders: 0 };
  }
}

function* pagesOf(saves: Save[]): Generator<Page> {
  for (const { pages } of saves) if (pages) yield* pages;
}

function putBack(o: object, { keys, slots, pages, length }: Save) {
  if (keys) {
    const fields = o as Record<string, unknown>;
    if (o instanceof Canvas) o.forgetCopies();
    for (const [i, k] of keys.entries()) if (!Object.is(fields[k], slots[i])) fields[k] = slots[i];
    const now = keysOf(o);
    if (now.length !== keys.length) for (const k of now) if (!keys.includes(k)) delete fields[k];
  } else if (Array.isArray(o)) {
    o.length = length;
    for (let i = 0; i < length; i++) o[i] = slots[i];
  } else if (o instanceof Map) {
    o.clear();
    for (let i = 0; i < length; i += 2) o.set(slots[i], slots[i + 1]);
  } else if (o instanceof Set) {
    o.clear();
    for (const v of slots) o.add(v);
  } else {
    const typed = o as Typed;
    if (typed.length !== length) (typed.buffer as ArrayBuffer).resize(length * typed.BYTES_PER_ELEMENT);
    for (const [i, page] of pages!.entries()) typed.set(page.data!, i * PAGE);
  }
}
