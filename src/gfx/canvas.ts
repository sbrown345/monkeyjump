import { deflateSync, inflateSync } from "node:zlib";

export type Argb = number;

const APNG_DISPOSE_NONE = 0;
const APNG_BLEND_SOURCE = 0;
const APNG_LONGEST_FRAME_MS = 0xffff;

export interface QuantCache {
  key: number;
  version: number;
  px: Uint32Array;
  allOpaque: boolean;
  noTranslucent: boolean;
  hasWhite: boolean;
  screenPx?: Uint32Array;
}

export const UNMARKED: Argb = 1;

export class Canvas {
  px: Uint32Array;
  owner?: Uint32Array;
  paints?: Uint16Array;
  drawNo = 0;
  blended = false;
  version = 0;
  fullyDrawn = false;
  overscan?: { canvas: Canvas; margin: number };
  marks?: Canvas; // every draw is repeated here, so a pixel that isn't UNMARKED was drawn on, even in the colour it had
  evictedFromPool = false;
  private qCache: QuantCache | null = null;
  constructor(
    public w: number,
    public h: number,
    public hasAlpha = false,
  ) {
    this.px = new Uint32Array(w * h);
    if (!hasAlpha) this.px.fill(0xff000000);
  }

  get repeatsDraws() { return this.overscan !== undefined || this.marks !== undefined; }

  forgetCopies() { this.qCache = null; }

  quantCache(q: [number, number, number] | null): QuantCache {
    const key = q ? (q[0] << 8) | (q[1] << 4) | q[2] : 0;
    const hit = this.qCache;
    if (hit && hit.key === key && hit.version === this.version) return hit;
    const src = this.px, len = src.length;
    const out = hit && hit.px.length === len ? hit.px : new Uint32Array(len);
    const hasAlpha = this.hasAlpha;
    let allOpaque = true, noTranslucent = true, hasWhite = false;
    if (!q) {
      if (!hasAlpha) {
        for (let i = 0; i < len; i++) out[i] = (0xff000000 | src[i]!) >>> 0;
      } else {
        for (let i = 0; i < len; i++) {
          const c = src[i]!;
          const a = c >>> 24;
          if (a === 255) out[i] = c;
          else if (a === 0) { out[i] = 0; allOpaque = false; }
          else { out[i] = c; allOpaque = false; noTranslucent = false; }
        }
      }
    } else if (q[0] === 5 && q[1] === 6 && q[2] === 5) {
      if (!hasAlpha) {
        for (let i = 0; i < len; i++) {
          const c = src[i]!;
          if ((c & 0xffffff) === 0xffffff) hasWhite = true;
          out[i] = (0xff000000 | (c & 0x00f8fcf8) | ((c >>> 5) & 0x00070007) | ((c >>> 6) & 0x00000300)) >>> 0;
        }
      } else {
        for (let i = 0; i < len; i++) {
          const c = src[i]!;
          const a = c >>> 24;
          if (a === 255) {
            if ((c & 0xffffff) === 0xffffff) hasWhite = true;
            out[i] = (0xff000000 | (c & 0x00f8fcf8) | ((c >>> 5) & 0x00070007) | ((c >>> 6) & 0x00000300)) >>> 0;
          } else if (a === 0) { out[i] = 0; allOpaque = false; }
          else { out[i] = c; allOpaque = false; noTranslucent = false; }
        }
      }
    } else {
      const er = LEVELS[q[0]]!, eg = LEVELS[q[1]]!, eb = LEVELS[q[2]]!;
      if (!hasAlpha) {
        for (let i = 0; i < len; i++) {
          const c = src[i]!;
          out[i] = (0xff000000 | (er[(c >>> 16) & 255]! << 16) | (eg[(c >>> 8) & 255]! << 8) | eb[c & 255]!) >>> 0;
        }
      } else {
        for (let i = 0; i < len; i++) {
          const c = src[i]!;
          const a = c >>> 24;
          if (a === 255) out[i] = (0xff000000 | (er[(c >>> 16) & 255]! << 16) | (eg[(c >>> 8) & 255]! << 8) | eb[c & 255]!) >>> 0;
          else if (a === 0) { out[i] = 0; allOpaque = false; }
          else { out[i] = c; allOpaque = false; noTranslucent = false; }
        }
      }
    }
    const cache: QuantCache = { key, version: this.version, px: out, allOpaque, noTranslucent, hasWhite };
    this.qCache = cache;
    return cache;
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
    const c = new Canvas(this.w, this.h, true);
    c.hasAlpha = this.hasAlpha;
    const src = this.px, p = c.px, len = src.length;
    if (rb === 5 && gb === 6 && bb === 5) {
      for (let i = 0; i < len; i++) {
        const v = src[i]!;
        p[i] = ((v & 0xfff8fcf8) | ((v >>> 5) & 0x00070007) | ((v >>> 6) & 0x00000300)) >>> 0;
      }
      return c;
    }
    const r = LEVELS[rb]!, g = LEVELS[gb]!, b = LEVELS[bb]!;
    for (let i = 0; i < len; i++) {
      const v = src[i]!;
      p[i] = ((v & 0xff000000) | (r[(v >>> 16) & 255]! << 16) | (g[(v >>> 8) & 255]! << 8) | b[v & 255]!) >>> 0;
    }
    return c;
  }

  quantisedMasked([rb, gb, bb]: [number, number, number], round: boolean): Canvas {
    if (!round) return this.quantised([rb, gb, bb]);
    const w = this.w, h = this.h;
    const c = new Canvas(w, h, true);
    c.hasAlpha = this.hasAlpha;
    const src = this.px, p = c.px;
    const spans = roundSpans(w, h);
    const is565 = rb === 5 && gb === 6 && bb === 5;
    const r = LEVELS[rb]!, g = LEVELS[gb]!, b = LEVELS[bb]!;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const x0 = spans[y * 2]!, x1 = spans[y * 2 + 1]!;
      if (x0 > 0) p.fill(0xff000000, row, row + x0);
      if (is565) {
        for (let i = row + x0, end = row + x1; i < end; i++) {
          const v = src[i]!;
          p[i] = ((v & 0xfff8fcf8) | ((v >>> 5) & 0x00070007) | ((v >>> 6) & 0x00000300)) >>> 0;
        }
      } else {
        for (let i = row + x0, end = row + x1; i < end; i++) {
          const v = src[i]!;
          p[i] = ((v & 0xff000000) | (r[(v >>> 16) & 255]! << 16) | (g[(v >>> 8) & 255]! << 8) | b[v & 255]!) >>> 0;
        }
      }
      if (x1 < w) p.fill(0xff000000, row + x1, row + w);
    }
    return c;
  }

  toPNG(): Uint8Array {
    return encodePNG(this.w, this.h, this.px, this.hasAlpha);
  }

  roundMasked(): Canvas {
    const c = this.clone();
    const w = this.w, h = this.h, p = c.px;
    const spans = roundSpans(w, h);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const x0 = spans[y * 2]!, x1 = spans[y * 2 + 1]!;
      if (x0 > 0) p.fill(0xff000000, row, row + x0);
      if (x1 < w) p.fill(0xff000000, row + x1, row + w);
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

const PNG_DEPTHS: Record<number, number[]> = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
const WHOLE_PICTURE = [{ x0: 0, y0: 0, dx: 1, dy: 1 }];
// The order an interlaced PNG stores its pixels in, set by the format.
const ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]]
  .map(([x0, y0, dx, dy]) => ({ x0: x0!, y0: y0!, dx: dx!, dy: dy! }));

function unfilter(f: number, cur: Uint8Array, prev: Uint8Array, bpp: number) {
  const stride = cur.length;
  if (f === 1) {
    for (let i = bpp; i < stride; i++) cur[i] = (cur[i]! + cur[i - bpp]!) & 255;
  } else if (f === 2) {
    for (let i = 0; i < stride; i++) cur[i] = (cur[i]! + prev[i]!) & 255;
  } else if (f === 3) {
    for (let i = 0; i < bpp && i < stride; i++) cur[i] = (cur[i]! + (prev[i]! >> 1)) & 255;
    for (let i = bpp; i < stride; i++) cur[i] = (cur[i]! + ((cur[i - bpp]! + prev[i]!) >> 1)) & 255;
  } else if (f === 4) {
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp]! : 0;
      const b = prev[i]!;
      const c = i >= bpp ? prev[i - bpp]! : 0;
      const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
      cur[i] = (cur[i]! + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
    }
  }
}

function expandRow(row: Uint8Array, outPx: Uint32Array, start: number, dx: number, columns: number, depth: number, ctype: number, palette: Uint8Array | null, trns: Uint8Array | null): boolean {
  let anyAlpha = false;
  if (depth >= 8) {
    if (ctype === 6) {
      for (let x = 0, o = 0, to = start; x < columns; x++, o += 4, to += dx) {
        const al = row[o + 3]!;
        if (al !== 255) anyAlpha = true;
        outPx[to] = ((al << 24) | (row[o]! << 16) | (row[o + 1]! << 8) | row[o + 2]!) >>> 0;
      }
    } else if (ctype === 2) {
      for (let x = 0, o = 0, to = start; x < columns; x++, o += 3, to += dx) {
        outPx[to] = (0xff000000 | (row[o]! << 16) | (row[o + 1]! << 8) | row[o + 2]!) >>> 0;
      }
    } else if (ctype === 3) {
      const pal = palette!;
      for (let x = 0, to = start; x < columns; x++, to += dx) {
        const i = row[x]!;
        const al = trns && i < trns.length ? trns[i]! : 255;
        if (al !== 255) anyAlpha = true;
        outPx[to] = ((al << 24) | (pal[i * 3]! << 16) | (pal[i * 3 + 1]! << 8) | pal[i * 3 + 2]!) >>> 0;
      }
    } else if (ctype === 4) {
      for (let x = 0, o = 0, to = start; x < columns; x++, o += 2, to += dx) {
        const g = row[o]!, al = row[o + 1]!;
        if (al !== 255) anyAlpha = true;
        outPx[to] = ((al << 24) | (g << 16) | (g << 8) | g) >>> 0;
      }
    } else {
      for (let x = 0, to = start; x < columns; x++, to += dx) {
        const g = row[x]!;
        outPx[to] = (0xff000000 | (g << 16) | (g << 8) | g) >>> 0;
      }
    }
  } else {
    const mask = (1 << depth) - 1;
    for (let x = 0, to = start; x < columns; x++, to += dx) {
      const bitpos = x * depth;
      const i = (row[bitpos >> 3]! >> (8 - depth - (bitpos & 7))) & mask;
      let r = 0, g = 0, bl = 0, al = 255;
      if (ctype === 3) {
        r = palette![i * 3]!; g = palette![i * 3 + 1]!; bl = palette![i * 3 + 2]!;
        al = trns && i < trns.length ? trns[i]! : 255;
        if (al !== 255) anyAlpha = true;
      } else r = g = bl = Math.round((i * 255) / mask);
      outPx[to] = ((al << 24) | (r << 16) | (g << 8) | bl) >>> 0;
    }
  }
  return anyAlpha;
}

export function decodePNG(buf: Uint8Array): Canvas {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let p = 8;
  let w = 0, h = 0, depth = 8, ctype = 6, interlaced = false;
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
      interlaced = data[12] === 1;
      if (!PNG_DEPTHS[ctype]?.includes(depth) || data[12]! > 1) throw new Error(`a PNG can't have colour type ${ctype} with ${depth} bits and interlace method ${data[12]}`);
    } else if (type === "PLTE") palette = data;
    else if (type === "tRNS") trns = data;
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    p += 12 + len;
  }
  const z = inflateSync(Buffer.concat(idat));
  const chans = ctype === 6 ? 4 : ctype === 2 ? 3 : ctype === 4 ? 2 : 1;
  const bitsPP = chans * depth, bpp = Math.max(1, bitsPP >> 3);
  const clear = trns && (ctype === 0 || ctype === 2) ? Array.from({ length: chans }, (_, c) => (trns![c * 2]! << 8) | trns![c * 2 + 1]!) : null;
  const out = new Canvas(w, h, true);
  const outPx = out.px;
  let q = 0;
  let anyAlpha = false;
  for (const { x0, y0, dx, dy } of interlaced ? ADAM7 : WHOLE_PICTURE) {
    const columns = Math.ceil((w - x0) / dx);
    if (columns <= 0) continue;
    const stride = Math.ceil((columns * bitsPP) / 8);
    let prev = new Uint8Array(stride), cur = new Uint8Array(stride);
    const highBytes = depth === 16 ? new Uint8Array(stride / 2) : null;
    for (let y = y0; y < h; y += dy) {
      const f = z[q++]!;
      cur.set(z.subarray(q, q + stride));
      q += stride;
      unfilter(f, cur, prev, bpp);
      let row = cur;
      if (highBytes) {
        for (let i = 0; i < highBytes.length; i++) highBytes[i] = cur[i * 2]!;
        row = highBytes;
      }
      const start = y * w + x0;
      if (expandRow(row, outPx, start, dx, columns, depth, ctype, palette, trns)) anyAlpha = true;
      if (clear) {
        const sample = (i: number) => (depth === 16 ? (cur[i * 2]! << 8) | cur[i * 2 + 1]! : depth === 8 ? cur[i]! : (cur[(i * depth) >> 3]! >> (8 - depth - ((i * depth) & 7))) & ((1 << depth) - 1));
        for (let x = 0; x < columns; x++) {
          if (!clear.every((v, c) => v === sample(x * chans + c))) continue;
          outPx[start + x * dx] = 0;
          anyAlpha = true;
        }
      }
      const tmp = prev; prev = cur; cur = tmp;
    }
  }
  out.hasAlpha = anyAlpha;
  return out;
}

// Animated PNG: full frames with per-frame delays in ms (browsers and most
// viewers play it; tools that don't show the first frame). Identical
// consecutive frames are merged into one longer frame.
export function encodeAPNG(w: number, h: number, frames: Iterable<ApngFrame>, loops = 0): Uint8Array {
  const parts: { bytes: Uint8Array; at: number }[] = [];
  streamAPNG(w, h, frames, (bytes, at) => parts.push({ bytes, at }), loops);
  const out = new Uint8Array(Math.max(...parts.map((p) => p.at + p.bytes.length)));
  for (const p of parts) out.set(p.bytes, p.at);
  return out;
}

export interface ApngFrame {
  readonly px: Uint32Array;
  ms: number;
}

export function streamAPNG(w: number, h: number, frames: Iterable<ApngFrame>, write: (bytes: Uint8Array, at: number) => void, loops = 0) {
  let end = 0;
  const append = (bytes: Uint8Array) => {
    write(bytes, end);
    end += bytes.length;
  };
  const chunk = (type: string, data: Uint8Array) => {
    const b = new Uint8Array(12 + data.length);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i);
    b.set(data, 8);
    dv.setUint32(8 + data.length, crc32(b, 4, 8 + data.length));
    return b;
  };
  const animation = (count: number) => {
    const actl = new Uint8Array(8);
    new DataView(actl.buffer).setUint32(0, count);
    new DataView(actl.buffer).setUint32(4, loops);
    return chunk("acTL", actl);
  };
  append(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]));
  const ihdr = new Uint8Array(13);
  const idv = new DataView(ihdr.buffer);
  idv.setUint32(0, w);
  idv.setUint32(4, h);
  ihdr[8] = 8;
  ihdr[9] = 2;
  append(chunk("IHDR", ihdr));
  const animationAt = end;
  append(animation(0));

  let count = 0, seq = 0;
  const raw = new Uint8Array((w * 3 + 1) * h);
  const frame = (px: Uint32Array, ms: number) => {
    for (; ms > APNG_LONGEST_FRAME_MS; ms -= APNG_LONGEST_FRAME_MS) oneFrame(px, APNG_LONGEST_FRAME_MS);
    oneFrame(px, ms);
  };
  const oneFrame = (px: Uint32Array, ms: number) => {
    let o = 0;
    for (let y = 0; y < h; y++) {
      raw[o++] = 0;
      for (let x = 0; x < w; x++) {
        const v = px[y * w + x]!;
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
    fdv.setUint16(20, Math.max(1, Math.round(ms)));
    fdv.setUint16(22, 1000);
    fctl[24] = APNG_DISPOSE_NONE;
    fctl[25] = APNG_BLEND_SOURCE;
    append(chunk("fcTL", fctl));
    const z = deflateSync(raw, { level: 6 });
    if (count++ === 0) append(chunk("IDAT", z));
    else {
      const d = new Uint8Array(4 + z.length);
      new DataView(d.buffer).setUint32(0, seq++);
      d.set(z, 4);
      append(chunk("fdAT", d));
    }
  };
  let shown: { px: Uint32Array; ms: number } | undefined;
  for (const { px, ms } of frames) {
    if (shown?.px.length === px.length && shown.px.every((v, i) => v === px[i])) shown.ms += ms;
    else {
      if (shown) frame(shown.px, shown.ms);
      shown = { px, ms };
    }
  }
  if (shown) frame(shown.px, shown.ms);
  append(chunk("IEND", new Uint8Array(0)));
  write(animation(count), animationAt);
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

const LEVELS = Array.from({ length: 9 }, (_, bits) => (bits ? levels(bits) : Uint8Array.from({ length: 256 }, (_, v) => v)));

const roundSpanCache = new Map<number, Int32Array>();
export function roundSpans(w: number, h: number): Int32Array {
  const key = w * 65536 + h;
  let spans = roundSpanCache.get(key);
  if (spans) return spans;
  spans = new Int32Array(h * 2);
  const r = w / 2, r2 = r * r;
  for (let y = 0; y < h; y++) {
    const dy = y + 0.5 - r;
    const dy2 = dy * dy;
    let x0 = w, x1 = 0;
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - r;
      if (dx * dx + dy2 <= r2) {
        if (x0 === w) x0 = x;
        x1 = x + 1;
      }
    }
    spans[y * 2] = x0;
    spans[y * 2 + 1] = x1;
  }
  roundSpanCache.set(key, spans);
  return spans;
}
