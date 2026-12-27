import { MFloat } from "../vm/values.ts";

export interface DeclaredComplication { ranges: (number | MFloat)[] }

const RANGE_TYPE = { NONE: 0, NUMBER: 1, FLOAT: 2 };

// The complications an app declares, read off builds of our own with one to three of them:
//   a byte: how many, then for each
//   id (1 byte), access (1), icon, short label and long label resources (4 each), unknown (2), range type (1), ranges (1), ranges (4 each)
export function readComplications(body: Uint8Array): Map<number, DeclaredComplication> {
  const dv = new DataView(body.buffer, body.byteOffset, body.byteLength), out = new Map<number, DeclaredComplication>();
  let p = 1;
  for (let left = body[0] ?? 0; left > 0; left--) {
    const id = dv.getUint8(p), type = dv.getUint8(p + 16), count = dv.getUint8(p + 17);
    if (type > RANGE_TYPE.FLOAT) throw new Error(`complication ${id}: unknown range type ${type}`);
    p += 18;
    out.set(id, { ranges: Array.from({ length: count }, (_, i) => (type === RANGE_TYPE.FLOAT ? new MFloat(dv.getFloat32(p + 4 * i)) : dv.getInt32(p + 4 * i))) });
    p += 4 * count;
  }
  if (p !== body.length) throw new Error(`the complications section is ${body.length} bytes long, but ${out.size} complications take ${p}`);
  return out;
}
