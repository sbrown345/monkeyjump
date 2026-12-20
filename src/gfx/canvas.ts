import { deflateSync, inflateSync } from "node:zlib";

export type Argb = number;

const APNG_DISPOSE_NONE = 0;
const APNG_BLEND_SOURCE = 0;

export class Canvas {
  px: Uint32Array;
  owner?: Uint32Array;
  paints?: Uint16Array;
  drawNo = 0;
  blended = false;
  constructor(
    public w: number,
    public h: number,
    public hasAlpha = false,
  ) {
    this.px = new Uint32Array(w * h);
    if (!hasAlpha) this.px.fill(0xff000000);
  }

  clone(): Canvas {
    const c = new Canvas(this.w, this.h, this.hasAlpha);
    c.px.set(this.px);
    return c;
  }

  get(x: number, y: number): Argb {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.px[y * this.w + x]!;
  }

  // Quantise to the panel's bits per channel (RGB565 on the fenix 9 Pro,
  // 2 bits a channel, 64 colours, on the fenix 7X), as the display shows it.
  quantised([rb, gb, bb]: [number, number, number]): Canvas {
    const c = this.clone();
    const p = c.px;
    const r = levels(rb), g = levels(gb), b = levels(bb);
    for (let i = 0; i < p.length; i++) {
      const v = p[i]!;
      p[i] = (v & 0xff000000) | (r[(v >>> 16) & 255]! << 16) | (g[(v >>> 8) & 255]! << 8) | b[v & 255]!;
    }
    return c;
  }

  toPNG(): Uint8Array {
    return encodePNG(this.w, this.h, this.px, this.hasAlpha);
  }

  roundMasked(): Canvas {
    const c = this.clone();
    const r = this.w / 2;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const dx = x + 0.5 - r, dy = y + 0.5 - r;
        if (dx * dx + dy * dy > r * r) c.px[y * this.w + x] = 0xff000000;
      }
    }
    return c;
  }
}

const crcTable = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf: Uint8Array, start = 0, end = buf.length): number {
  let c = -1;
  for (let i = start; i < end; i++) c = crcTable[(c ^ buf[i]!) & 255]! ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

export function encodePNG(w: number, h: number, px: Uint32Array, alpha: boolean): Uint8Array {
  const bpp = alpha ? 4 : 3;
  const raw = new Uint8Array((w * bpp + 1) * h);
  let o = 0;
  for (let y = 0; y < h; y++) {
    raw[o++] = 0;
    for (let x = 0; x < w; x++) {
      const v = px[y * w + x]!;
      raw[o++] = (v >>> 16) & 255;
      raw[o++] = (v >>> 8) & 255;
      raw[o++] = v & 255;
      if (alpha) raw[o++] = v >>> 24;
    }
  }
  const idat = deflateSync(raw, { level: 6 });
  const chunks: Uint8Array[] = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
  const chunk = (type: string, data: Uint8Array) => {
    const b = new Uint8Array(12 + data.length);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i);
    b.set(data, 8);
    dv.setUint32(8 + data.length, crc32(b, 4, 8 + data.length));
    chunks.push(b);
  };
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr[8] = 8;
  ihdr[9] = alpha ? 6 : 2;
  chunk("IHDR", ihdr);
  chunk("IDAT", idat);
  chunk("IEND", new Uint8Array(0));
  let len = 0;
  for (const c of chunks) len += c.length;
  const out = new Uint8Array(len);
  let p = 0;
  for (const c of chunks) {
    out.set(c, p);
    p += c.length;
  }
  return out;
}

// Minimal PNG decoder (8-bit truecolour/greyscale/palette, alpha, no interlace)
// for bitmaps packed with packingFormat="png".
export function decodePNG(buf: Uint8Array): Canvas {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let p = 8;
  let w = 0, h = 0, depth = 8, ctype = 6;
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  while (p < buf.length) {
    const len = dv.getUint32(p);
    const type = String.fromCharCode(...buf.subarray(p + 4, p + 8));
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") {
      w = dv.getUint32(p + 8);
      h = dv.getUint32(p + 12);
      depth = data[8]!;
      ctype = data[9]!;
    } else if (type === "PLTE") palette = data;
    else if (type === "tRNS") trns = data;
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    p += 12 + len;
  }
  const z = inflateSync(Buffer.concat(idat));
  const chans = ctype === 6 ? 4 : ctype === 2 ? 3 : ctype === 4 ? 2 : 1;
  const bitsPP = chans * depth;
  const stride = Math.ceil((w * bitsPP) / 8);
  const bpp = Math.max(1, bitsPP >> 3);
  const out = new Canvas(w, h, true);
  let prev = new Uint8Array(stride);
  let q = 0;
  for (let y = 0; y < h; y++) {
    const f = z[q++]!;
    const line = new Uint8Array(z.subarray(q, q + stride));
    q += stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp]! : 0;
      const b = prev[i]!;
      const c = i >= bpp ? prev[i - bpp]! : 0;
      let v = line[i]!;
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, bl = 0, al = 255;
      if (depth === 8) {
        const o = x * chans;
        if (ctype === 6) [r, g, bl, al] = [line[o]!, line[o + 1]!, line[o + 2]!, line[o + 3]!];
        else if (ctype === 2) [r, g, bl] = [line[o]!, line[o + 1]!, line[o + 2]!];
        else if (ctype === 4) [r, g, bl, al] = [line[o]!, line[o]!, line[o]!, line[o + 1]!];
        else if (ctype === 0) r = g = bl = line[o]!;
        else if (ctype === 3) {
          const i = line[o]!;
          [r, g, bl] = [palette![i * 3]!, palette![i * 3 + 1]!, palette![i * 3 + 2]!];
          al = trns && i < trns.length ? trns[i]! : 255;
        }
      } else if (ctype === 3 || ctype === 0) {
        const bitpos = x * depth;
        const i = (line[bitpos >> 3]! >> (8 - depth - (bitpos & 7))) & ((1 << depth) - 1);
        if (ctype === 3) {
          [r, g, bl] = [palette![i * 3]!, palette![i * 3 + 1]!, palette![i * 3 + 2]!];
          al = trns && i < trns.length ? trns[i]! : 255;
        } else r = g = bl = Math.round((i * 255) / ((1 << depth) - 1));
      }
      out.px[y * w + x] = ((al << 24) | (r << 16) | (g << 8) | bl) >>> 0;
    }
    prev = line;
  }
  return out;
}

// Animated PNG: full frames with per-frame delays in ms (browsers and most
// viewers play it; tools that don't show the first frame). Identical
// consecutive frames are merged into one longer frame.
export function encodeAPNG(w: number, h: number, frames: { px: Uint32Array; ms: number }[], loops = 0): Uint8Array {
  const merged: { px: Uint32Array; ms: number }[] = [];
  for (const f of frames) {
    const last = merged[merged.length - 1];
    if (last && last.px.length === f.px.length && last.px.every((v, i) => v === f.px[i])) last.ms += f.ms;
    else merged.push({ px: f.px, ms: f.ms });
  }
  const parts: Uint8Array[] = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
  const chunk = (type: string, data: Uint8Array) => {
    const b = new Uint8Array(12 + data.length);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i);
    b.set(data, 8);
    dv.setUint32(8 + data.length, crc32(b, 4, 8 + data.length));
    parts.push(b);
  };
  const u32 = (n: number) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n);
    return b;
  };
  const ihdr = new Uint8Array(13);
  const idv = new DataView(ihdr.buffer);
  idv.setUint32(0, w);
  idv.setUint32(4, h);
  ihdr[8] = 8;
  ihdr[9] = 2;
  chunk("IHDR", ihdr);
  const actl = new Uint8Array(8);
  new DataView(actl.buffer).setUint32(0, merged.length);
  new DataView(actl.buffer).setUint32(4, loops);
  chunk("acTL", actl);
  let seq = 0;
  merged.forEach((f, i) => {
    const raw = new Uint8Array((w * 3 + 1) * h);
    let o = 0;
    for (let y = 0; y < h; y++) {
      raw[o++] = 0;
      for (let x = 0; x < w; x++) {
        const v = f.px[y * w + x]!;
        raw[o++] = (v >>> 16) & 255;
        raw[o++] = (v >>> 8) & 255;
        raw[o++] = v & 255;
      }
    }
    const fctl = new Uint8Array(26);
    const fdv = new DataView(fctl.buffer);
    fdv.setUint32(0, seq++);
    fdv.setUint32(4, w);
    fdv.setUint32(8, h);
    fdv.setUint32(12, 0);
    fdv.setUint32(16, 0);
    fdv.setUint16(20, Math.max(1, Math.min(65535, Math.round(f.ms))));
    fdv.setUint16(22, 1000);
    fctl[24] = APNG_DISPOSE_NONE;
    fctl[25] = APNG_BLEND_SOURCE;
    chunk("fcTL", fctl);
    const z = deflateSync(raw, { level: 6 });
    if (i === 0) chunk("IDAT", z);
    else {
      const d = new Uint8Array(4 + z.length);
      d.set(u32(seq++), 0);
      d.set(z, 4);
      chunk("fdAT", d);
    }
  });
  chunk("IEND", new Uint8Array(0));
  let len = 0;
  for (const p of parts) len += p.length;
  const out = new Uint8Array(len);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

// 8-bit value -> panel channel level, bits repeated to fill a byte.
// 5/6-bit panels truncate (fenix 9 Pro); 2-bit MIP panels round to the
// nearest of {0, 85, 170, 255} (Garmin simulator on fenix 7X).
function levels(bits: number): Uint8Array {
  const t = new Uint8Array(256);
  const max = (1 << bits) - 1;
  for (let x = 0; x < 256; x++) {
    const v = bits <= 2 ? Math.round((x * max) / 255) : x >>> (8 - bits);
    let out = 0;
    for (let shift = 8 - bits; shift > -bits; shift -= bits) out |= shift >= 0 ? v << shift : v >>> -shift;
    t[x] = out & 255;
  }
  return t;
}
