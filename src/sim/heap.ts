import { ConstantString, isFn, isStr, MClass, MDict, MDouble, MLong, MModule, type Fn, type MObj, type Value } from "../vm/values.ts";

// Heap sizes: Garmin's simulator (SDK 9.3) gives them exactly (lab/memory/expected-garmin.txt), and MJ Probe's figures from the watches agree.
const block = (bytes: number) => Math.ceil(bytes / 8) * 8;
const utf8Length = (s: string | String) => Buffer.byteLength(String(s), "utf8");

export const arrayBytes = (slots: number) => block(23 + 5 * slots);
export const byteArrayBytes = (length: number) => block(23 + length);
export const stringBytes = (utf8Bytes: number) => block(17 + utf8Bytes);
export const dictBytes = (capacity: number) => block(34 + 18 * capacity);
export const instanceBytes = (classLevels: number, fields: number) => block(43 + 48 * classLevels + 12 * fields);
export const WIDE_NUMBER_BYTES = 24;
export const METHOD_BYTES = instanceBytes(1, 2);

// The block a module's or a class's static variables take from their first use. A class with none has no block.
export function variablesBytes(members: Map<number, Value | Fn>): number {
  let variables = 0;
  for (const v of members.values()) if (!isFn(v) && !(v instanceof MClass) && !(v instanceof MModule)) variables++;
  return block(43 + 12 * variables);
}

// Every heap value holds a slot in a table that grows a chunk at a time.
const HANDLES_PER_CHUNK = 512;
const HANDLE_CHUNK_BYTES = 2128;
const SYSTEM_HANDLES = 17;
export const handleTableBytes = (values: number) => Math.floor((values + SYSTEM_HANDLES) / HANDLES_PER_CHUNK) * HANDLE_CHUNK_BYTES;

// What the system keeps on an app's heap besides its code and data, before the app makes anything.
export const systemBytes = (exceptionTableEntries: number) => 4721 + (exceptionTableEntries ? 8 + 12 * exceptionTableEntries : 0);

// What Garmin's own classes hold that mj keeps outside the object's Monkey C fields.
interface NativeHeap { fields?: number; more?: number }
const NATIVE_HEAP: Record<string, NativeHeap> = {
  "Toybox.WatchUi.View": { fields: 3 },
  "Toybox.WatchUi.Drawable": { fields: 6 },
  "Toybox.WatchUi.Text": { fields: 11 },
  "Toybox.WatchUi.Bitmap": { fields: 8, more: 320 },
  "Toybox.WatchUi.Layer": { more: 304 },
  "Toybox.WatchUi.MenuItem": { fields: 4 },
  "Toybox.Lang.Exception": { fields: 3 },
  "Toybox.Attention.ToneProfile": { fields: 2 },
  "Toybox.Attention.VibeProfile": { fields: 2 },
  "Toybox.Time.Moment": { fields: 1 },
  "Toybox.Time.Duration": { fields: 1 },
  "Toybox.Position.Location": { fields: 2 },
  "Toybox.Graphics.AffineTransform": { more: 64 },
  "Toybox.Graphics.BitmapTexture": { fields: 3 },
  "Toybox.Graphics.Dc": { more: 128 },
  "Toybox.Graphics.BufferedBitmap": { more: 48 },
  "Toybox.Graphics.BitmapReference": { more: 176 },
  "Toybox.Graphics.BufferedBitmapReference": { more: 304 },
  "Toybox.WatchUi.BitmapResource": { more: 224 },
};
const WEAK_REFERENCE = "Toybox.Lang.WeakReference";
const AUDIO_RESOURCE = "Toybox.Media.AudioResource";
const AUDIO_RESOURCE_BYTES = 32;

interface ClassShape { levels: number; declared: number; native: NativeHeap | undefined }
const shapes = new WeakMap<MClass, ClassShape>();

function shapeOf(cls: MClass): ClassShape {
  let shape = shapes.get(cls);
  if (!shape) {
    shape = { levels: 0, declared: 0, native: undefined };
    for (let c: MClass | null = cls; c?.parent; c = c.parent) {
      shape.levels++;
      shape.declared += c.ownInstanceFields.length;
      shape.native ??= NATIVE_HEAP[c.path];
    }
    shapes.set(cls, shape);
  }
  return shape;
}

export function objectBytes(o: MObj): number {
  // A weak reference shares its target's block.
  if (o.cls.path === WEAK_REFERENCE) return 0;
  if (o.cls.path === AUDIO_RESOURCE) return AUDIO_RESOURCE_BYTES;
  const { levels, declared, native } = shapeOf(o.cls);
  const fields = native?.fields !== undefined ? native.fields + declared : Math.max(declared, o.f.size);
  return instanceBytes(levels, fields) + (native?.more ?? 0);
}

export const newObjectBytes = (cls: MClass): number => {
  const { levels, declared, native } = shapeOf(cls);
  return instanceBytes(levels, (native?.fields ?? 0) + declared) + (native?.more ?? 0);
};

// The value's own block, without what it holds. 0 for what lives in its slot.
export function ownBytes(v: Value): number {
  if (isStr(v)) return stringBytes(utf8Length(v) + (v instanceof ConstantString ? 1 : 0));
  if (Array.isArray(v)) return arrayBytes(v.length);
  if (v instanceof Uint8Array) return byteArrayBytes(v.length);
  if (v instanceof MDict) return dictBytes(v.capacity);
  return v instanceof MLong || v instanceof MDouble ? WIDE_NUMBER_BYTES : 0;
}
