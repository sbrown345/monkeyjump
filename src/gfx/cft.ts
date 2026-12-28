// Reader for Connect IQ .cft bitmap font files (big-endian header, sorted
// codepoint range table, 4-byte glyph index entries, and either per-glyph
// bit-packed RLE or a zlib-compressed bitmap table at 1 or 2 bits per pixel).

import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

interface CharRange {
  first: number;
  last: number;
  glyph: number;
}

export interface CftGlyph {
  w: number;
  h: number;
  bpp: 1 | 2;
  stride: number;
  pixels: Uint8Array;
}

export class CftFont {
  readonly height: number;
  readonly ascent: number;
  readonly descent: number;
  readonly internalLeading: number;
  readonly bpp: 1 | 2;
  private readonly isRle: boolean;
  private readonly buf: Uint8Array;
  private readonly dv: DataView;
  private readonly sec2: number;
  private readonly sec3: number;
  private readonly glyphCount: number;
  private readonly ranges: CharRange[];
  private readonly rawData: Uint8Array | null;
  private readonly missing: number = 0;
  private readonly cache = new Map<number, CftGlyph>();

  constructor(file: string, missingIsSpace = false) {
    const buf = readFileSync(file);
    this.buf = buf;
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    this.dv = dv;
    const flags = buf[3]!;
    this.bpp = flags & 4 ? 2 : 1;
    this.isRle = (flags & 2) !== 0;
    const sec1 = dv.getUint32(8);
    this.sec2 = dv.getUint32(12);
    this.sec3 = dv.getUint32(16);
    this.height = dv.getUint16(22);
    this.ascent = dv.getUint16(24);
    this.descent = this.height - this.ascent;
    this.internalLeading = dv.getUint16(26);
    this.glyphCount = (this.sec3 - this.sec2) / 4;

    const rangeCount = dv.getUint32(sec1 + 12);
    const ranges: CharRange[] = [];
    for (let i = 0; i < rangeCount; i++) {
      const o = sec1 + 16 + i * 12;
      ranges.push({ first: dv.getUint32(o), last: dv.getUint32(o + 4), glyph: dv.getUint32(o + 8) });
    }
    this.ranges = ranges;
    if (missingIsSpace) this.missing = this.glyphIndex(0x20);

    if (!this.isRle) {
      const zlen = dv.getUint32(this.sec3);
      this.rawData = inflateSync(buf.subarray(this.sec3 + 4, this.sec3 + 4 + zlen));
    } else {
      this.rawData = null;
    }
  }

  has(cp: number): boolean {
    return this.ranges.some((r) => cp >= r.first && cp <= r.last);
  }

  glyphIndex(cp: number): number {
    let lo = 0, hi = this.ranges.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const r = this.ranges[mid]!;
      if (cp < r.first) hi = mid - 1;
      else if (cp > r.last) lo = mid + 1;
      else return r.glyph + (cp - r.first);
    }
    return this.missing;
  }

  glyphWidth(cp: number): number {
    const idx = this.glyphIndex(cp);
    if (idx < 0 || idx >= this.glyphCount) return 0;
    return this.buf[this.sec2 + idx * 4 + 3]!;
  }

  glyph(cp: number): CftGlyph {
    const idx = this.glyphIndex(cp);
    let g = this.cache.get(idx);
    if (g) return g;
    const o = this.sec2 + idx * 4;
    const off = ((this.buf[o + 2]! & 0x7f) << 16) | this.dv.getUint16(o);
    const compressed = (this.buf[o + 2]! & 0x80) !== 0;
    const w = this.buf[o + 3]!;
    const h = this.height;
    let stride: number;
    let pixels: Uint8Array;
    if (this.rawData) {
      stride = Math.ceil((w * this.bpp) / 64) * 8;
      pixels = this.rawData.subarray(off, off + stride * h);
    } else {
      stride = Math.ceil((w * this.bpp) / 8);
      const nextOff =
        idx + 1 < this.glyphCount
          ? (((this.buf[o + 6]! & 0x7f) << 16) | this.dv.getUint16(o + 4))
          : this.buf.length - this.sec3;
      const slice = this.buf.subarray(this.sec3 + off, this.sec3 + nextOff);
      pixels = compressed ? decodeRle(slice, stride * h) : slice.subarray(0, stride * h);
    }
    g = { w, h, bpp: this.bpp, stride, pixels };
    this.cache.set(idx, g);
    return g;
  }
}

function decodeRle(data: Uint8Array, totalBytes: number): Uint8Array {
  const totalBits = totalBytes * 8;
  const maxPos = data.length * 8;
  let pos = 0;
  const readBit = () => {
    const b = (data[pos >> 3]! >> (pos & 7)) & 1;
    pos++;
    return b;
  };
  const readBits = (n: number) => {
    let v = 0;
    for (let i = 0; i < n; i++) v |= readBit() << i;
    return v >>> 0;
  };
  let tz = 0;
  while (pos < maxPos && readBit() === 0) tz++;
  const runBits = tz + 1;
  const unitBits = readBits(5) + 1;
  const esc = readBits(unitBits);

  const out = new Uint8Array(totalBytes + 8);
  let outPos = 0;
  const writeBits = (v: number, n: number) => {
    for (let i = 0; i < n; i++) {
      if ((v >>> i) & 1) out[outPos >> 3]! |= 1 << (outPos & 7);
      outPos++;
    }
  };
  let last = 0;
  while (outPos < totalBits && pos < maxPos) {
    const sym = readBits(unitBits);
    if (sym !== esc) {
      writeBits(sym, unitBits);
      last = sym;
    } else {
      const count = readBits(runBits);
      if (count === 0) {
        writeBits(esc, unitBits);
        last = esc;
      } else {
        for (let k = 0; k <= count; k++) writeBits(last, unitBits);
      }
    }
  }
  return out.subarray(0, totalBytes);
}
