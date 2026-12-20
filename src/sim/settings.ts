// App property defaults (resources/properties.xml) from the PRG's settings
// section. The format is in docs/prg-format.md.

import { SECTION, utf8KeepBom, VT, type Prg } from "../prg/reader.ts";
import { MChar, MDict, MDouble, MFloat, MLong, newBytes, type Value } from "../vm/values.ts";

export function propertyDefaults(prg: Prg): Map<string, Value> {
  const out = new Map<string, Value>();
  const s = prg.sections.find((x) => x.sentinel === SECTION.SETTINGS);
  if (!s) return out;
  try {
    const start = new DataView(prg.bytes.buffer, prg.bytes.byteOffset).getUint32(s.offset) === SECTION.SETTINGS ? s.offset + 8 : s.offset;
    const root = readSettings(prg.bytes.subarray(start, start + s.length));
    if (root instanceof MDict) for (const [k, v] of root.entries()) out.set(String(k), v);
  } catch {}
  return out;
}

function readSettings(buf: Uint8Array): Value {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const strings = new Map<number, string>();
  let p = 0;
  if (dv.getUint32(0) === 0xabcdabcd) {
    const start = 8, end = start + dv.getUint32(4);
    for (p = start; p < end; ) {
      const len = dv.getUint16(p);
      strings.set(p - start, utf8KeepBom.decode(buf.subarray(p + 2, p + 1 + len)));
      p += 2 + len;
    }
    p = end;
  }
  p += 8;
  const value = (): Value => {
    const t = dv.getUint8(p++);
    switch (t) {
      case VT.NULL: return null;
      case VT.INT: p += 4; return dv.getInt32(p - 4);
      case VT.FLOAT: p += 4; return new MFloat(dv.getFloat32(p - 4));
      case VT.STRING: p += 4; return strings.get(dv.getUint32(p - 4)) ?? "";
      case VT.BOOLEAN: return dv.getUint8(p++) === 1;
      case VT.LONG: p += 8; return new MLong(dv.getBigInt64(p - 8));
      case VT.DOUBLE: p += 8; return new MDouble(dv.getFloat64(p - 8));
      case VT.CHAR: p += 4; return new MChar(dv.getUint32(p - 4));
      case VT.ARRAY: {
        const n = dv.getUint32(p);
        p += 4;
        const a: Value[] = [];
        for (let i = 0; i < n; i++) a.push(value());
        return a;
      }
      case VT.HASH: {
        const n = dv.getUint32(p);
        p += 4;
        const d = new MDict(n);
        for (let i = 0; i < n; i++) {
          const k = value();
          d.put(k, value());
        }
        return d;
      }
      case VT.BYTEARRAY: {
        const n = dv.getUint32(p);
        p += 4 + n;
        return newBytes(buf.subarray(p - n, p));
      }
      default: throw new Error(`settings value type ${t}`);
    }
  };
  return value();
}
