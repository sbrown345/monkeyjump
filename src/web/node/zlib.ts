import { Unzlib, zlibSync } from "fflate";

export const constants = { Z_SYNC_FLUSH: 2 };

// Fed as a stream that never ends, so a plane the resource compiler cut short gives what it has (resources.ts, decodeYuv).
export function inflateSync(data: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [];
  new Unzlib((part) => parts.push(part)).push(data, false);
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export const deflateSync = (data: Uint8Array): Uint8Array => zlibSync(data);
