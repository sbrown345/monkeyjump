import { isStr, MDict, MDouble, MLong, StoredObject, type Value } from "../vm/values.ts";

const BLOCK_HEADER = 8, TAG = 1, COUNT = 4, STRING_ENDS = 3;

export function storedFormBytes(value: Value): number {
  const strings = new Set<string>();
  const sizeOf = (v: Value): number => {
    if (v === null) return TAG;
    if (typeof v === "boolean") return TAG + 1;
    if (v instanceof MLong || v instanceof MDouble) return TAG + 8;
    if (isStr(v)) strings.add(String(v));
    if (v instanceof Uint8Array) return TAG + COUNT + v.length;
    if (Array.isArray(v)) return v.reduce<number>((sum, x) => sum + sizeOf(x), TAG + COUNT);
    if (v instanceof MDict) return v.entries().reduce((sum, [k, x]) => sum + sizeOf(k) + sizeOf(x), TAG + COUNT);
    return TAG + 4;
  };
  const data = BLOCK_HEADER + sizeOf(value);
  return strings.size ? [...strings].reduce((sum, s) => sum + STRING_ENDS + Buffer.byteLength(s), data + BLOCK_HEADER) : data;
}

export const holdsObject = (v: Value): boolean =>
  v instanceof StoredObject || (Array.isArray(v) ? v.some(holdsObject) : v instanceof MDict && v.entries().some(([, x]) => holdsObject(x)));
