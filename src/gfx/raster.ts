// Software rasteriser behind Graphics.Dc. Shapes become polygon contours,
// filled with a scanline filler: even-odd, or non-zero winding for glyphs.

import { Canvas, type Argb, type QuantCache } from "./canvas.ts";

export const BLEND = { SOURCE_OVER: 0, SOURCE: 1, MULTIPLY: 2, ADDITIVE: 3 } as const;

export interface Texture {
  bmp: Canvas;
  ox: number;
  oy: number;
  buffered?: boolean; // a BufferedBitmap (pays the source cost), not a resource
}

export type Paint = { color: Argb; tex?: Texture | null };

export interface Clip {
  x0: number;
  y0: number;
  xEnd: number;
  yEnd: number;
}

export type Contour = number[]; // flat [x0,y0,x1,y1,...]
export type FillRule = "even-odd" | "non-zero";

// The fenix 9 Pro shades an anti-aliased pixel by how many of these 8 points,
// in 64ths of the pixel, fall inside (MJ Probe f51d88cf3d, look page 20;
// tools/aacoverage.ts). It adds that share of the colour and takes the same
// share of the pixel under it away, each cut to a whole number (FontSheet).
const samplePoints = (points: [number, number][]) => ({
  count: points.length,
  rows: [...new Set(points.map(([, y]) => y))].map((y) => ({ sy: y / 64, sxs: points.filter((p) => p[1] === y).map(([x]) => x / 64) })),
});
const AA_SAMPLES = samplePoints([[44, 4], [12, 12], [60, 20], [4, 32], [32, 32], [32, 44], [52, 52], [20, 60]]);
// The fenix 7X takes 4 points (firmware 22.06, look page 20: 984 of 996 edge pixels fit).
const AA_SAMPLES_2222 = samplePoints([[8, 8], [40, 8], [8, 40], [40, 40]]);
const cut2222 = (mixed: number) => Math.min(3, Math.floor(mixed) >>> 6) * 85;
const mixEighths = (color: number, under: number, eighths: number) => ((color * eighths) >> 3) + under - ((under * eighths) >> 3);
// The fenix 9 Pro stores white drawn on the screen as 565 0xFFDF; white
// copied from a buffer stays 0xFFFF (look page 20, MJ Hold's swatches).
// Only a 565 panel is assumed to do this until another watch is measured.
export const SCREEN_WHITE = 0xfffbff;

// The largest double below a half. Adding it and cutting is Math.round; adding a half would also round this number up.
const BELOW_HALF = 0.5 - 2 ** -54;

let scratchUx = new Int32Array(512);
let scratchXa = new Int32Array(512);
let scratchXb = new Int32Array(512);
let scratchFx = new Float64Array(512);

function ensureScratch(n: number) {
  if (n <= scratchUx.length) return;
  let cap = scratchUx.length;
  while (cap < n) cap <<= 1;
  scratchUx = new Int32Array(cap);
  scratchXa = new Int32Array(cap);
  scratchXb = new Int32Array(cap);
  scratchFx = new Float64Array(cap);
}

let edgeX0 = new Float64Array(512);
let edgeY0 = new Float64Array(512);
let edgeX1 = new Float64Array(512);
let edgeY1 = new Float64Array(512);
let edgeMinY = new Float64Array(512);
let edgeMaxY = new Float64Array(512);
let activeEdges = new Int32Array(512);

function ensureEdges(n: number) {
  if (n <= edgeX0.length) return;
  let cap = edgeX0.length;
  while (cap < n) cap <<= 1;
  edgeX0 = new Float64Array(cap);
  edgeY0 = new Float64Array(cap);
  edgeX1 = new Float64Array(cap);
  edgeY1 = new Float64Array(cap);
  edgeMinY = new Float64Array(cap);
  edgeMaxY = new Float64Array(cap);
  activeEdges = new Int32Array(cap);
}

let texRowBuf = new Uint32Array(1024);

function screenQuantPx(src: Canvas, qc: QuantCache, is565: boolean): Uint32Array {
  if (!is565 || !qc.hasWhite) return qc.px;
  if (qc.screenPx) return qc.screenPx;
  const orig = src.px, qpx = qc.px, out = new Uint32Array(qpx.length);
  for (let i = 0; i < qpx.length; i++) {
    const c = qpx[i]!;
    out[i] = c >= 0xff000000 && (orig[i]! & 0xffffff) === 0xffffff ? 0xfffffbff : c;
  }
  qc.screenPx = out;
  return out;
}

const TINT_R = new Uint8Array(256);
const TINT_G = new Uint8Array(256);
const TINT_B = new Uint8Array(256);
const TINT_ER = new Uint8Array(256);
const TINT_EG = new Uint8Array(256);
const TINT_EB = new Uint8Array(256);
const OPAQUE_R = new Int32Array(256);
const OPAQUE_G = new Int32Array(256);
const OPAQUE_B = new Int32Array(256);
let lastTint = -1;
let lastTintQKey = -1;

function prepareTint(tint: number, q: [number, number, number] | null, er: Uint8Array, eg: Uint8Array, eb: Uint8Array) {
  const qKey = q ? (q[0] << 8) | (q[1] << 4) | q[2] : 0;
  if (tint === lastTint && qKey === lastTintQKey) return;
  lastTint = tint;
  lastTintQKey = qKey;
  const tr = (tint >>> 16) & 255, tg = (tint >>> 8) & 255, tb = tint & 255;
  for (let v = 0; v < 256; v++) {
    const r = ((v * tr) / 255) | 0;
    const g = ((v * tg) / 255) | 0;
    const b = ((v * tb) / 255) | 0;
    TINT_R[v] = r;
    TINT_G[v] = g;
    TINT_B[v] = b;
    TINT_ER[v] = er[r]!;
    TINT_EG[v] = eg[g]!;
    TINT_EB[v] = eb[b]!;
    OPAQUE_R[v] = 0xff000000 | (er[r]! << 16);
    OPAQUE_G[v] = eg[g]! << 8;
    OPAQUE_B[v] = eb[b]!;
  }
}

// JavaScriptCore turns what it reads from a Uint32Array into doubles, since it may not fit a signed 32-bit integer.
const signedViews = new WeakMap<Uint32Array, Int32Array>();
function signed(px: Uint32Array): Int32Array {
  let view = signedViews.get(px);
  if (!view) signedViews.set(px, (view = new Int32Array(px.buffer, px.byteOffset, px.length)));
  return view;
}

export class Raster {
  clip: Clip;
  blend = 0;
  // Dc.setBlendMode sets this, and only bitmap draws use it: fills blend
  // source-over in any mode (fenix 9 Pro look page 17; page 21 in Garmin's simulator).
  bitmapBlend = 0;
  copying = false;
  argb2222 = false;
  aa = false;
  quant: [number, number, number] | null = null;
  // Pixels touched since the counter was reset (feeds the cost model).
  pixels = 0;
  private hits: Int8Array;
  private xs: number[] = [];
  private far?: Raster;
  constructor(public cv: Canvas) {
    this.clip = { x0: 0, y0: 0, xEnd: cv.w, yEnd: cv.h };
    this.hits = new Int8Array(cv.w + 2);
  }

  setClip(x: number, y: number, w: number, h: number) {
    this.clip = {
      x0: Math.max(0, Math.floor(x)),
      y0: Math.max(0, Math.floor(y)),
      xEnd: Math.min(this.cv.w, Math.floor(x + w)),
      yEnd: Math.min(this.cv.h, Math.floor(y + h)),
    };
  }
  clearClip() {
    this.clip = { x0: 0, y0: 0, xEnd: this.cv.w, yEnd: this.cv.h };
  }

  // A clip that reaches the screen's edge is taken to go on past it: an app that never set one gets the whole overscan.
  repeat(draw: (far: Raster, margin: number) => void) {
    const { overscan, marks } = this.cv, { x0, y0, xEnd, yEnd } = this.clip;
    const { canvas, margin } = overscan ?? { canvas: marks!, margin: 0 };
    const far = this.far?.cv === canvas ? this.far : (this.far = new Raster(canvas));
    far.clip = {
      x0: x0 > 0 ? x0 + margin : 0, y0: y0 > 0 ? y0 + margin : 0,
      xEnd: xEnd < this.cv.w ? xEnd + margin : canvas.w, yEnd: yEnd < this.cv.h ? yEnd + margin : canvas.h,
    };
    const { aa, blend, quant, argb2222 } = this;
    const bitmapBlend = marks && this.bitmapBlend !== BLEND.SOURCE ? BLEND.SOURCE_OVER : this.bitmapBlend;
    Object.assign(far, { aa, blend, bitmapBlend, quant, argb2222 });
    draw(far, margin);
  }

  clear(color: Argb) {
    if (this.cv.repeatsDraws) this.repeat((far) => far.clear(color));
    const { blend } = this;
    this.blend = BLEND.SOURCE;
    this.fillRect(0, 0, this.cv.w, this.cv.h, { color });
    this.blend = blend;
  }

  private mark(i: number, opaque: boolean) {
    const cv = this.cv;
    cv.paints![i]!++;
    if (opaque) cv.owner![i] = cv.drawNo;
    else cv.blended = true;
  }

  // The fenix 7X blends a fill by its whole alpha byte. A bitmap holds 2 bits of alpha, and 2-bit colours already
  // multiplied by it (look pages 15-18 and 21).
  private blend2222(color: number, dst: number, a: number): number {
    const whole = Math.round((color >>> 24) * a), level = whole >>> 6, alpha = this.copying ? level * 85 : whole;
    let out = 0xff000000;
    for (let shift = 16; shift >= 0; shift -= 8) {
      const raw = (color >>> shift) & 255, d = EXPAND[2]![(dst >>> shift) & 255]!;
      const s = this.copying ? Math.round((raw * level) / 255) * 85 : (EXPAND[2]![raw]! * alpha) / 255;
      out |= cut2222((this.blend === BLEND.MULTIPLY ? (s * d) / 255 : s) + (d * (256 - alpha)) / 255) << shift;
    }
    return out >>> 0;
  }

  // Composite one pixel. `a` scales the paint's alpha (0..1).
  plot(x: number, y: number, color: number, a = 1) {
    const q = this.quant;
    if (!this.copying && q && q[0] === 5 && q[1] === 6 && q[2] === 5 && (color & 0xffffff) === 0xffffff) {
      color = ((color & 0xff000000) | SCREEN_WHITE) >>> 0;
    }
    const cv = this.cv;
    const i = y * cv.w + x;
    let sa = ((color >>> 24) / 255) * a;
    if (sa <= 0 && this.blend !== BLEND.SOURCE) return;
    this.pixels++;
    cv.version++;
    if (cv.owner) this.mark(i, (sa >= 1 && this.blend === BLEND.SOURCE_OVER) || (this.blend === BLEND.SOURCE && a >= 1));
    const sr = (color >>> 16) & 255, sg = (color >>> 8) & 255, sb = color & 255;
    // The blend modes work on premultiplied colour, and the screen keeps only
    // the premultiplied RGB (fenix 9 Pro look page 21).
    if (this.blend === BLEND.SOURCE) {
      if (a < 1) {
        sa = a;
      } else {
        cv.px[i] = cv.hasAlpha ? color >>> 0 : (0xff000000 | (Math.round(sr * sa) << 16) | (Math.round(sg * sa) << 8) | Math.round(sb * sa)) >>> 0;
        return;
      }
    }
    if (sa >= 1 && this.blend === BLEND.SOURCE_OVER) {
      cv.px[i] = q ? (0xff000000 | (EXPAND[q[0]]![sr]! << 16) | (EXPAND[q[1]]![sg]! << 8) | EXPAND[q[2]]![sb]!) >>> 0 : (0xff000000 | (color & 0xffffff)) >>> 0;
      return;
    }
    const dst = cv.px[i]!;
    if (this.argb2222 && color >>> 24 < 255 && (!cv.hasAlpha || dst >>> 24 === 255) && (this.blend === BLEND.SOURCE_OVER || this.blend === BLEND.MULTIPLY)) {
      cv.px[i] = this.blend2222(color, dst, a);
      return;
    }
    const dr = (dst >>> 16) & 255, dg = (dst >>> 8) & 255, db = dst & 255;
    if (this.blend === BLEND.SOURCE_OVER || this.blend === BLEND.SOURCE) {
      const er = q ? EXPAND[q[0]]! : IDENTITY, eg = q ? EXPAND[q[1]]! : IDENTITY, eb = q ? EXPAND[q[2]]! : IDENTITY;
      if (!cv.hasAlpha) {
        const inv = 1 - sa;
        const r = er[sr]! * sa + er[dr]! * inv;
        const g = eg[sg]! * sa + eg[dg]! * inv;
        const b = eb[sb]! * sa + eb[db]! * inv;
        if (q && q[0] > 2) cv.px[i] = (0xff000000 | ((r | 0) << 16) | ((g | 0) << 8) | (b | 0)) >>> 0;
        else cv.px[i] = (0xff000000 | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)) >>> 0;
        return;
      }
      const da = (dst >>> 24) / 255;
      const dFactor = da * (1 - sa);
      const oa = sa + dFactor;
      if (oa <= 0) {
        cv.px[i] = 0;
        return;
      }
      const r = (er[sr]! * sa + er[dr]! * dFactor) / oa;
      const g = (eg[sg]! * sa + eg[dg]! * dFactor) / oa;
      const b = (eb[sb]! * sa + eb[db]! * dFactor) / oa;
      const A = Math.round(oa * 255);
      if (q && q[0] > 2) cv.px[i] = ((A << 24) | ((r | 0) << 16) | ((g | 0) << 8) | (b | 0)) >>> 0;
      else cv.px[i] = ((A << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)) >>> 0;
      return;
    }
    const da = cv.hasAlpha ? (dst >>> 24) / 255 : 1;
    let r: number, g: number, b: number, oa: number;
    if (this.blend === BLEND.MULTIPLY) {
      oa = sa * da;
      const k = cv.hasAlpha ? 1 / 255 : sa / 255;
      if (q && q[0] > 2) {
        const [er, eg, eb] = this.expanders(), faint = cv.hasAlpha ? 1 : sa;
        const times = (cut: Uint8Array, a: number, b: number) => cut[Math.floor((cut[a]! * cut[b]! * faint) / 255)]!;
        cv.px[i] = (((cv.hasAlpha ? Math.round(oa * 255) : 255) << 24) | (times(er, sr, dr) << 16) | (times(eg, sg, dg) << 8) | times(eb, sb, db)) >>> 0;
        return;
      }
      r = sr * dr * k;
      g = sg * dg * k;
      b = sb * db * k;
    } else {
      oa = Math.min(1, sa + da);
      r = Math.min(255, sr * sa + dr * da) / oa;
      g = Math.min(255, sg * sa + dg * da) / oa;
      b = Math.min(255, sb * sa + db * da) / oa;
    }
    cv.px[i] = (((cv.hasAlpha ? Math.round(oa * 255) : 255) << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)) >>> 0;
  }

  private onScreen(color: number) {
    const q = this.quant;
    return q && q[0] === 5 && q[1] === 6 && q[2] === 5 && (color & 0xffffff) === 0xffffff ? ((color & 0xff000000) | SCREEN_WHITE) >>> 0 : color;
  }

  plotLevel(x: number, y: number, color: number, level: number, maxLevel: number) {
    const q = this.quant;
    if (!q || this.blend !== BLEND.SOURCE_OVER || color >>> 24 !== 255 || this.cv.hasAlpha) {
      this.plot(x, y, color, level / maxLevel);
      return;
    }
    color = this.onScreen(color);
    this.pixels++;
    const cv = this.cv, i = y * cv.w + x, dst = cv.px[i]!;
    cv.version++;
    if (cv.owner) this.mark(i, level >= maxLevel);
    let out = 0xff000000;
    for (let c = 0, shift = 16; c < 3; c++, shift -= 8) {
      const bits = q[c]!, lost = 8 - bits, max = (1 << bits) - 1;
      const s = bits <= 2 ? Math.round((((color >>> shift) & 255) * max) / 255) : ((color >>> shift) & 255) >>> lost;
      const d = bits <= 2 ? Math.round((((dst >>> shift) & 255) * max) / 255) : ((dst >>> shift) & 255) >>> lost;
      const blended = Math.floor((s * level + d * (maxLevel - level) + (maxLevel >> 1)) / maxLevel);
      out |= Math.round((blended * 255) / max) << shift;
    }
    cv.px[i] = out >>> 0;
  }

  private expanders(): [Uint8Array, Uint8Array, Uint8Array] {
    const q = this.quant;
    return q ? [EXPAND[q[0]]!, EXPAND[q[1]]!, EXPAND[q[2]]!] : [IDENTITY, IDENTITY, IDENTITY];
  }

  stamp({ w, h, hits }: Coverage, x: number, y: number, color: Argb) {
    const { cv, quant: q, clip: cl } = this, m = AA_SAMPLES.count;
    const span = q && !this.argb2222 && !cv.hasAlpha && !cv.owner ? this.solidSpan({ color }) : null;
    const j1 = Math.min(h, cl.yEnd - y), i0 = Math.max(0, cl.x0 - x), i1 = Math.min(w, cl.xEnd - x);
    const { px } = cv, sR = ((span ?? 0) >>> 16) & 255, sG = ((span ?? 0) >>> 8) & 255, sB = (span ?? 0) & 255;
    const [er, eg, eb] = this.expanders();
    let drawn = 0;
    for (let j = Math.max(0, cl.y0 - y); j < j1; j++) {
      const row = j * w, dRow = (y + j) * cv.w + x;
      for (let i = i0; i < i1; i++) {
        const n = hits[row + i]!;
        if (n === 0) continue;
        if (span === null) {
          this.plotCount(x + i, y + j, color, n, m);
          continue;
        }
        drawn++;
        if (n === m) px[dRow + i] = span;
        else {
          const dst = px[dRow + i]!;
          px[dRow + i] = (0xff000000 | (mixEighths(sR, er[(dst >>> 16) & 255]!, n) << 16) | (mixEighths(sG, eg[(dst >>> 8) & 255]!, n) << 8) | mixEighths(sB, eb[dst & 255]!, n)) >>> 0;
        }
      }
    }
    if (drawn) {
      this.pixels += drawn;
      cv.version++;
    }
  }

  private plotCount(x: number, y: number, color: number, n: number, m: number) {
    color = this.onScreen(color);
    const q = this.quant;
    if (!q || this.blend !== BLEND.SOURCE_OVER || color >>> 24 !== 255) {
      this.plot(x, y, color, n / m);
      return;
    }
    this.pixels++;
    const cv = this.cv, i = y * cv.w + x, dst = cv.px[i]!;
    cv.version++;
    if (cv.owner) this.mark(i, n >= m);
    let out = 0xff000000;
    for (let c = 0, shift = 16; c < 3; c++, shift -= 8) {
      const s = EXPAND[q[c]!]![(color >>> shift) & 255]!, d = (dst >>> shift) & 255;
      out |= (this.argb2222 ? n >= m ? s : cut2222((s * Math.round((255 * n) / m) + d * (256 - Math.round((255 * n) / m))) / 255) : mixEighths(s, EXPAND[q[c]!]![d]!, n)) << shift;
    }
    cv.px[i] = out >>> 0;
  }

  private solidSpan(p: Paint): number | null {
    if (p.tex || this.blend !== BLEND.SOURCE_OVER) return null;
    const color = this.copying ? p.color : this.onScreen(p.color);
    if (color >>> 24 !== 255) return null;
    const q = this.quant;
    return q ? (0xff000000 | (EXPAND[q[0]]![(color >>> 16) & 255]! << 16) | (EXPAND[q[1]]![(color >>> 8) & 255]! << 8) | EXPAND[q[2]]![color & 255]!) >>> 0 : (0xff000000 | (color & 0xffffff)) >>> 0;
  }

  private paintSpan(y: number, xa: number, xb: number, px: number) {
    if (xb <= xa) return;
    const cv = this.cv, start = y * cv.w + xa, end = y * cv.w + xb;
    cv.px.fill(px, start, end);
    this.pixels += xb - xa;
    cv.version++;
    const owner = cv.owner;
    if (!owner) return;
    const paints = cv.paints!, drawNo = cv.drawNo;
    for (let i = start; i < end; i++) {
      paints[i]!++;
      owner[i] = drawNo;
    }
  }

  private texturedSpan(p: Paint, y: number, xa: number, xb: number, bx: number, by: number) {
    if (xb <= xa) return;
    const cv = this.cv, q = this.quant, owner = cv.owner;
    const t = p.tex!;
    const tw = t.bmp.w, th = t.bmp.h;
    let v = (y - by + t.oy) % th;
    if (v < 0) v += th;
    const sRow = (v | 0) * tw;
    const is565 = !this.copying && q !== null && q[0] === 5 && q[1] === 6 && q[2] === 5;
    const qc = t.bmp.quantCache(q);
    const qpx = screenQuantPx(t.bmp, qc, is565);
    const px = cv.px;
    const intOx = (t.ox | 0) === t.ox;
    let u = (xa - bx + t.ox) % tw;
    if (u < 0) u += tw;
    if (intOx) u = u | 0;
    const rowOff = y * cv.w;
    if (intOx && qc.allOpaque && !owner) {
      const span = xb - xa;
      if (span <= tw - u) {
        px.set(qpx.subarray(sRow + u, sRow + u + span), rowOff + xa);
      } else if (tw <= 128) {
        const need = span + u;
        if (texRowBuf.length < need) texRowBuf = new Uint32Array(need * 2);
        const tile = qpx.subarray(sRow, sRow + tw);
        let filled = tw;
        texRowBuf.set(tile, 0);
        while (filled < need) {
          const chunk = Math.min(filled, need - filled);
          texRowBuf.copyWithin(filled, 0, chunk);
          filled += chunk;
        }
        px.set(texRowBuf.subarray(u, u + span), rowOff + xa);
      } else {
        let x = xa;
        while (x < xb) {
          const take = Math.min(xb - x, tw - u);
          px.set(qpx.subarray(sRow + u, sRow + u + take), rowOff + x);
          x += take;
          u += take;
          if (u === tw) u = 0;
        }
      }
      this.pixels += span;
      cv.version++;
      return;
    }
    if (intOx && !owner && !cv.hasAlpha && !this.argb2222) {
      const er = q ? EXPAND[q[0]]! : IDENTITY, eg = q ? EXPAND[q[1]]! : IDENTITY, eb = q ? EXPAND[q[2]]! : IDENTITY;
      const drawn = paintTexturedAlphaRow(px, rowOff + xa, xb - xa, qpx, sRow, tw, u, is565, er, eg, eb, !!(q && q[0] > 2));
      if (drawn) { this.pixels += drawn; cv.version++; }
      return;
    }
    const paints = cv.paints, drawNo = cv.drawNo, spx = t.bmp.px;
    let drawn = 0;
    for (let x = xa, i = rowOff + xa; x < xb; x++, i++) {
      const ui = intOx ? u : u | 0;
      const c = qpx[sRow + ui]!;
      if (c >= 0xff000000) {
        drawn++;
        if (owner) { paints![i]!++; owner[i] = drawNo; }
        px[i] = c;
      } else if (c !== 0) {
        this.pixels += drawn;
        drawn = 0;
        this.copying = this.argb2222;
        this.plot(x, y, spx[sRow + ui]!);
        this.copying = false;
      }
      if (intOx) { if (++u === tw) u = 0; }
      else { u += 1; if (u >= tw) u -= tw; }
    }
    if (drawn) { this.pixels += drawn; cv.version++; }
  }

  private paintAt(p: Paint, x: number, y: number, bx: number, by: number): number {
    if (!p.tex) return p.color;
    const t = p.tex;
    const w = t.bmp.w, h = t.bmp.h;
    let u = (x - bx + t.ox) % w;
    let v = (y - by + t.oy) % h;
    if (u < 0) u += w;
    if (v < 0) v += h;
    return t.bmp.px[(v | 0) * w + (u | 0)]!;
  }

  plotTexture(p: Paint, x: number, y: number, bx: number, by: number) {
    this.copying = this.argb2222;
    this.plot(x, y, this.paintAt(p, x, y, bx, by));
    this.copying = false;
  }

  fillRect(x: number, y: number, w: number, h: number, p: Paint) {
    if (this.cv.repeatsDraws) this.repeat((far, by) => far.fillRect(x + by, y + by, w, h, p));
    const c = this.clip;
    const x0 = Math.max(c.x0, Math.round(x)), y0 = Math.max(c.y0, Math.round(y));
    const x1 = Math.min(c.xEnd, Math.round(x + w)), y1 = Math.min(c.yEnd, Math.round(y + h));
    if (x1 <= x0 || y1 <= y0) return;
    if (!p.tex) p = { color: this.onScreen(p.color) };
    const opaque = !p.tex && p.color >>> 24 === 255 && this.blend !== BLEND.MULTIPLY && this.blend !== BLEND.ADDITIVE;
    const cv = this.cv;
    if (opaque) {
      const col = (cv.hasAlpha ? p.color : 0xff000000 | p.color) >>> 0;
      if (x0 === 0 && x1 === cv.w) {
        cv.px.fill(col, y0 * cv.w, y1 * cv.w);
        if (y0 === 0 && y1 === cv.h) cv.fullyDrawn = true;
      } else {
        for (let yy = y0; yy < y1; yy++) cv.px.fill(col, yy * cv.w + x0, yy * cv.w + x1);
      }
      const owner = cv.owner, paints = cv.paints!, drawNo = cv.drawNo;
      if (owner) for (let yy = y0; yy < y1; yy++) for (let i = yy * cv.w + x0, end = yy * cv.w + x1; i < end; i++) {
        paints[i]!++;
        owner[i] = drawNo;
      }
      this.pixels += (x1 - x0) * (y1 - y0);
      cv.version++;
      return;
    }
    if (p.tex && this.blend === BLEND.SOURCE_OVER) {
      for (let yy = y0; yy < y1; yy++) this.texturedSpan(p, yy, x0, x1, x0, y0);
      return;
    }
    if (!p.tex && this.blend === BLEND.SOURCE_OVER && !cv.hasAlpha && !cv.owner && !this.argb2222) {
      const aByte = p.color >>> 24;
      if (aByte === 0) return;
      fillAlphaRect(cv.px, cv.w, x0, y0, x1, y1, p.color, this.quant);
      this.pixels += (x1 - x0) * (y1 - y0);
      cv.version++;
      return;
    }
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this.plot(xx, yy, this.paintAt(p, xx, yy, x0, y0));
  }

  // The fenix 7X also blends a see-through polygon's outline, so its top and left edges, inside the fill, are blended twice
  // (look pages 15 and 18, on rectangles only; a slanted edge is assumed to do the same).
  outline2222(polygon: Contour, p: Paint) {
    if (this.cv.repeatsDraws) this.repeat((far, by) => far.outline2222(polygon.map((v) => v + by), p));
    const { pixels } = this, { x0, y0, xEnd, yEnd } = this.clip;
    const bx = Math.min(...polygon.filter((_, i) => i % 2 === 0)), by = Math.min(...polygon.filter((_, i) => i % 2 === 1));
    const outline = new Map<number, [number, number]>();
    for (let i = 0; i < polygon.length; i += 2) {
      const ax = polygon[i]!, ay = polygon[i + 1]!, dx = polygon[(i + 2) % polygon.length]! - ax, dy = polygon[(i + 3) % polygon.length]! - ay;
      const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
      for (let k = 0; k <= steps; k++) {
        const x = Math.round(ax + (dx * k) / steps), y = Math.round(ay + (dy * k) / steps);
        if (x >= x0 && x < xEnd && y >= y0 && y < yEnd) outline.set(y * this.cv.w + x, [x, y]);
      }
    }
    this.copying = !!p.tex;
    for (const [x, y] of outline.values()) this.plot(x, y, this.paintAt(p, x, y, bx, by));
    this.copying = false;
    this.pixels = pixels;
  }

  fill(contours: Contour[], p: Paint, aa = this.aa, rule: FillRule = "even-odd") {
    if (this.cv.repeatsDraws) this.repeat((far, by) => far.fill(contours.map((c) => c.map((v) => v + by)), p, aa, rule));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let edgeCount = 0;
    for (let ci = 0; ci < contours.length; ci++) {
      const c = contours[ci]!;
      edgeCount += c.length >> 1;
      for (let i = 0; i < c.length; i += 2) {
        const x = c[i]!, y = c[i + 1]!;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (!isFinite(minX)) return;
    const cl = this.clip;
    const y0 = Math.max(cl.y0, Math.floor(minY)), y1 = Math.min(cl.yEnd, Math.ceil(maxY) + 1);
    if (y0 >= y1) return;
    const bx = Math.floor(minX), by = Math.floor(minY);
    const xs = this.xs;
    const hits = this.hits;
    const span = this.solidSpan(p);
    const cv = this.cv, px = cv.px, cw = cv.w, q = this.quant, owner = cv.owner;
    const useEdges = rule === "even-odd" && edgeCount > 8;
    const crossingsAt = rule === "even-odd" ? crossings : windingCrossings;
    const nEdges = useEdges ? buildEdges(contours, y0, y1) : 0;
    if (!aa) {
      const solidAlpha = span === null && !p.tex && this.blend === BLEND.SOURCE_OVER && !cv.hasAlpha && !owner && !this.argb2222 && (p.color >>> 24) > 0;
      const alphaColor = solidAlpha ? this.onScreen(p.color) : 0;
      for (let y = y0; y < y1; y++) {
        xs.length = 0;
        if (useEdges) crossingsFromEdges(nEdges, y + 0.5, xs);
        else crossingsAt(contours, y + 0.5, xs);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const xa = Math.max(cl.x0, Math.ceil(xs[k]! - 0.5));
          const xb = Math.min(cl.xEnd, Math.ceil(xs[k + 1]! - 0.5));
          if (xb <= xa) continue;
          if (span !== null) this.paintSpan(y, xa, xb, span);
          else if (p.tex && this.blend === BLEND.SOURCE_OVER) this.texturedSpan(p, y, xa, xb, bx, by);
          else if (solidAlpha) {
            fillAlphaSpan(px, y * cw + xa, y * cw + xb, alphaColor, q);
            this.pixels += xb - xa;
            cv.version++;
          } else for (let x = xa; x < xb; x++) this.plot(x, y, this.paintAt(p, x, y, bx, by));
        }
      }
      return;
    }
    const [er, eg, eb] = this.expanders();
    const samples = this.argb2222 ? AA_SAMPLES_2222 : AA_SAMPLES;
    const aaSolidQuant = span !== null && q !== null && !owner && !this.argb2222;
    let sR = 0, sG = 0, sB = 0;
    if (aaSolidQuant) {
      const col = this.onScreen(p.color);
      sR = EXPAND[q[0]]![(col >>> 16) & 255]!;
      sG = EXPAND[q[1]]![(col >>> 8) & 255]!;
      sB = EXPAND[q[2]]![col & 255]!;
    }
    for (let y = y0; y < y1; y++) {
      let nActive = 0;
      if (useEdges) {
        const bandHi = y + 1;
        for (let e = 0; e < nEdges; e++) {
          if (edgeMinY[e]! <= bandHi && edgeMaxY[e]! >= y) activeEdges[nActive++] = e;
        }
        if (nActive === 0) continue;
      }
      let lo = Infinity, hi = -Infinity;
      for (let r = 0; r < samples.rows.length; r++) {
        const grp = samples.rows[r]!;
        xs.length = 0;
        if (useEdges) crossingsFromActive(nActive, y + grp.sy, xs);
        else crossingsAt(contours, y + grp.sy, xs);
        const sxs = grp.sxs;
        for (let si = 0; si < sxs.length; si++) {
          const sx = sxs[si]!;
          for (let k = 0; k + 1 < xs.length; k += 2) {
            const xa = Math.max(cl.x0, Math.ceil(xs[k]! - sx)), xb = Math.min(cl.xEnd, Math.ceil(xs[k + 1]! - sx));
            if (xb <= xa) continue;
            hits[xa]!++;
            hits[xb]!--;
            if (xa < lo) lo = xa;
            if (xb > hi) hi = xb;
          }
        }
      }
      if (lo > hi) continue;
      if (aaSolidQuant) {
        const drawn = paintAaRow(px, y * cw, hits, lo, hi, span!, sR, sG, sB, er, eg, eb);
        if (drawn) {
          this.pixels += drawn;
          cv.version++;
        }
        continue;
      }
      let n = 0;
      for (let x = lo; x < hi; x++) {
        n += hits[x]!;
        hits[x] = 0;
        if (n > 0) this.plotCount(x, y, this.paintAt(p, x, y, bx, by), n, samples.count);
      }
      hits[hi] = 0;
    }
  }
}

// How many of a pixel's 8 points fall inside, so a letter can be drawn many times from one count.
export interface Coverage {
  w: number;
  h: number;
  hits: Uint8Array;
}

export function coverageOf(contours: Contour[], w: number, h: number): Coverage {
  const cv = new Canvas(w, h, true);
  new Raster(cv).fill(contours, { color: 0xffffffff }, true, "non-zero");
  return { w, h, hits: Uint8Array.from(cv.px, (p) => Math.round(((p >>> 24) * AA_SAMPLES.count) / 255)) };
}

function windingCrossings(contours: Contour[], y: number, out: number[]) {
  const edges: { x: number; turn: 1 | -1 }[] = [];
  for (const c of contours) {
    for (let i = 0, j = c.length - 2; i < c.length; j = i, i += 2) {
      const x0 = c[j]!, y0 = c[j + 1]!, x1 = c[i]!, y1 = c[i + 1]!;
      if (y0 <= y !== y1 <= y) edges.push({ x: x0 + ((y - y0) * (x1 - x0)) / (y1 - y0), turn: y1 > y0 ? 1 : -1 });
    }
  }
  edges.sort((a, b) => a.x - b.x);
  let winding = 0;
  for (const { x, turn } of edges) {
    const outside = winding === 0;
    winding += turn;
    if (outside || winding === 0) out.push(x);
  }
}

function buildEdges(contours: Contour[], y0: number, y1: number): number {
  let total = 0;
  for (let ci = 0; ci < contours.length; ci++) total += contours[ci]!.length >> 1;
  ensureEdges(total);
  let count = 0;
  for (let ci = 0; ci < contours.length; ci++) {
    const c = contours[ci]!;
    const n = c.length;
    for (let i = 0; i < n; i += 2) {
      const x0 = c[i]!, ey0 = c[i + 1]!;
      const j = i + 2 < n ? i + 2 : 0;
      const x1 = c[j]!, ey1 = c[j + 1]!;
      if (ey0 === ey1) continue;
      const lo = ey0 < ey1 ? ey0 : ey1;
      const hi = ey0 < ey1 ? ey1 : ey0;
      if (hi < y0 || lo > y1) continue;
      edgeX0[count] = x0;
      edgeY0[count] = ey0;
      edgeX1[count] = x1;
      edgeY1[count] = ey1;
      edgeMinY[count] = lo;
      edgeMaxY[count] = hi;
      count++;
    }
  }
  return count;
}

function sortXs(out: number[]) {
  const len = out.length;
  if (len <= 1) return;
  if (len === 2) {
    if (out[0]! > out[1]!) {
      const t = out[0]!;
      out[0] = out[1]!;
      out[1] = t;
    }
    return;
  }
  if (len <= 32) {
    for (let i = 1; i < len; i++) {
      const v = out[i]!;
      let j = i - 1;
      while (j >= 0 && out[j]! > v) {
        out[j + 1] = out[j]!;
        j--;
      }
      out[j + 1] = v;
    }
    return;
  }
  out.sort((a, b) => a - b);
}

function crossingsFromEdges(nEdges: number, y: number, out: number[]) {
  for (let e = 0; e < nEdges; e++) {
    if (y < edgeMinY[e]! || y > edgeMaxY[e]!) continue;
    const y0 = edgeY0[e]!, y1 = edgeY1[e]!;
    if (y0 <= y ? y1 > y : y1 <= y) {
      const x0 = edgeX0[e]!;
      out.push(x0 + ((y - y0) * (edgeX1[e]! - x0)) / (y1 - y0));
    }
  }
  sortXs(out);
}

function crossingsFromActive(nActive: number, y: number, out: number[]) {
  for (let a = 0; a < nActive; a++) {
    const e = activeEdges[a]!;
    const y0 = edgeY0[e]!, y1 = edgeY1[e]!;
    if (y0 <= y ? y1 > y : y1 <= y) {
      const x0 = edgeX0[e]!;
      out.push(x0 + ((y - y0) * (edgeX1[e]! - x0)) / (y1 - y0));
    }
  }
  sortXs(out);
}

function paintTexturedAlphaRow(px: Uint32Array, dstStart: number, count: number, qpx: Uint32Array, sRow: number, tw: number, u: number, is565: boolean, er: Uint8Array, eg: Uint8Array, eb: Uint8Array, cutFloor: boolean): number {
  let drawn = 0;
  for (let k = 0; k < count; k++) {
    const c = qpx[sRow + u]!;
    if (c >= 0xff000000) {
      px[dstStart + k] = c;
      drawn++;
    } else if (c !== 0) {
      const shown = is565 && (c & 0xffffff) === 0xffffff ? ((c & 0xff000000) | SCREEN_WHITE) >>> 0 : c;
      const sa = (shown >>> 24) / 255, inv = 1 - sa, dst = px[dstStart + k]!;
      const rr = er[(shown >>> 16) & 255]! * sa + er[(dst >>> 16) & 255]! * inv;
      const gg = eg[(shown >>> 8) & 255]! * sa + eg[(dst >>> 8) & 255]! * inv;
      const bb = eb[shown & 255]! * sa + eb[dst & 255]! * inv;
      px[dstStart + k] = cutFloor
        ? (0xff000000 | ((rr | 0) << 16) | ((gg | 0) << 8) | (bb | 0)) >>> 0
        : (0xff000000 | (Math.round(rr) << 16) | (Math.round(gg) << 8) | Math.round(bb)) >>> 0;
      drawn++;
    }
    if (++u === tw) u = 0;
  }
  return drawn;
}

function paintAaRow(px: Uint32Array, rowOff: number, hits: Int8Array, lo: number, hi: number, span: number, sR: number, sG: number, sB: number, er: Uint8Array, eg: Uint8Array, eb: Uint8Array): number {
  let n = 0, drawn = 0;
  for (let x = lo; x < hi; ) {
    n += hits[x]!;
    hits[x] = 0;
    if (n === 8) {
      const runStart = x;
      x++;
      while (x < hi && hits[x] === 0) x++;
      px.fill(span, rowOff + runStart, rowOff + x);
      drawn += x - runStart;
    } else {
      if (n > 0) {
        const dst = px[rowOff + x]!;
        px[rowOff + x] = (0xff000000 | (mixEighths(sR, er[(dst >>> 16) & 255]!, n) << 16) | (mixEighths(sG, eg[(dst >>> 8) & 255]!, n) << 8) | mixEighths(sB, eb[dst & 255]!, n)) >>> 0;
        drawn++;
      }
      x++;
    }
  }
  hits[hi] = 0;
  return drawn;
}

function fillAlphaSpan(px: Uint32Array, start: number, end: number, color: number, q: [number, number, number] | null) {
  const sa = (color >>> 24) / 255, inv = 1 - sa;
  const er = q ? EXPAND[q[0]]! : IDENTITY, eg = q ? EXPAND[q[1]]! : IDENTITY, eb = q ? EXPAND[q[2]]! : IDENTITY;
  const sr = er[(color >>> 16) & 255]! * sa, sg = eg[(color >>> 8) & 255]! * sa, sb = eb[color & 255]! * sa;
  if (q && q[0] > 2) {
    for (let i = start; i < end; i++) {
      const dst = px[i]!;
      px[i] = (0xff000000 | (((sr + er[(dst >>> 16) & 255]! * inv) | 0) << 16) | (((sg + eg[(dst >>> 8) & 255]! * inv) | 0) << 8) | ((sb + eb[dst & 255]! * inv) | 0)) >>> 0;
    }
  } else {
    for (let i = start; i < end; i++) {
      const dst = px[i]!;
      px[i] = (0xff000000 | (Math.round(sr + er[(dst >>> 16) & 255]! * inv) << 16) | (Math.round(sg + eg[(dst >>> 8) & 255]! * inv) << 8) | Math.round(sb + eb[dst & 255]! * inv)) >>> 0;
    }
  }
}

function fillAlphaRect(px: Uint32Array, cw: number, x0: number, y0: number, x1: number, y1: number, color: number, q: [number, number, number] | null) {
  const sa = (color >>> 24) / 255, inv = 1 - sa;
  const er = q ? EXPAND[q[0]]! : IDENTITY, eg = q ? EXPAND[q[1]]! : IDENTITY, eb = q ? EXPAND[q[2]]! : IDENTITY;
  const sr = er[(color >>> 16) & 255]! * sa, sg = eg[(color >>> 8) & 255]! * sa, sb = eb[color & 255]! * sa;
  if (q && q[0] > 2) {
    for (let yy = y0; yy < y1; yy++) {
      for (let i = yy * cw + x0, end = yy * cw + x1; i < end; i++) {
        const dst = px[i]!;
        px[i] = (0xff000000 | (((sr + er[(dst >>> 16) & 255]! * inv) | 0) << 16) | (((sg + eg[(dst >>> 8) & 255]! * inv) | 0) << 8) | ((sb + eb[dst & 255]! * inv) | 0)) >>> 0;
      }
    }
  } else {
    for (let yy = y0; yy < y1; yy++) {
      for (let i = yy * cw + x0, end = yy * cw + x1; i < end; i++) {
        const dst = px[i]!;
        px[i] = (0xff000000 | (Math.round(sr + er[(dst >>> 16) & 255]! * inv) << 16) | (Math.round(sg + eg[(dst >>> 8) & 255]! * inv) << 8) | Math.round(sb + eb[dst & 255]! * inv)) >>> 0;
      }
    }
  }
}

export const IDENTITY = Uint8Array.from({ length: 256 }, (_, v) => v);
export const EXPAND = Array.from({ length: 9 }, (_, bits) => (bits ? Uint8Array.from({ length: 256 }, (_, v) => expand(v, bits)) : IDENTITY));

function expand(v: number, bits: number) {
  const t = bits <= 2 ? Math.round((v * ((1 << bits) - 1)) / 255) : v >>> (8 - bits);
  let out = 0;
  for (let shift = 8 - bits; shift > -bits; shift -= bits) out |= shift >= 0 ? t << shift : t >>> -shift;
  return out & 255;
}

function crossings(contours: Contour[], y: number, out: number[]) {
  for (let ci = 0; ci < contours.length; ci++) {
    const c = contours[ci]!;
    const n = c.length;
    for (let i = 0; i < n; i += 2) {
      const x0 = c[i]!, y0 = c[i + 1]!;
      const j = i + 2 < n ? i + 2 : 0;
      const x1 = c[j]!, y1 = c[j + 1]!;
      if (y0 <= y ? y1 > y : y1 <= y) out.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
    }
  }
  sortXs(out);
}

// The fenix 9 Pro cuts a curve into straight sides with corners on 16ths of a pixel, in shapes and letters (firmware 8.26, MJ Edges).
export const in16ths = (v: number) => Math.floor(v * 16 + 1e-6) / 16;
const SIDES_UP_TO_RADIUS = [[7, 16], [28, 32], [40, 48], [130, 64], [180, 96]] as const;
const sidesOfCircle = (r: number) => SIDES_UP_TO_RADIUS.find(([radius]) => r <= radius)?.[1] ?? (Math.min(256, Math.max(112, Math.ceil(r * 0.4))) || 16);

export function ellipse(cx: number, cy: number, rx: number, ry: number, n: number = sidesOfCircle(Math.max(rx, ry))): Contour {
  const out = new Array<number>(n * 2);
  const step = (Math.PI * 2) / n;
  for (let i = 0; i < n; i++) {
    const t = i * step;
    out[i * 2] = in16ths(cx + Math.cos(t) * rx);
    out[i * 2 + 1] = in16ths(cy + Math.sin(t) * ry);
  }
  return out;
}

export function ellipseRing(cx: number, cy: number, rx: number, ry: number, pen: number): Contour[] {
  const n = sidesOfCircle(Math.max(rx, ry)), half = pen / 2, out = [ellipse(cx, cy, rx + half, ry + half, n)];
  if (rx > half && ry > half) out.push(ellipse(cx, cy, rx - half, ry - half, n));
  return out;
}

// Thick line as a quad (butt ends).
export function thickLine(x0: number, y0: number, x1: number, y1: number, w: number): Contour {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (w / 2), ny = (dx / len) * (w / 2);
  return [x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny];
}

export function squarePenLine(x0: number, y0: number, x1: number, y1: number, pen: number): Contour {
  const h = pen / 2, right = x1 >= x0 ? h : -h, down = y1 >= y0 ? h : -h;
  const corners = [x0 - right, y0 - down, x0 + right, y0 - down, x1 + right, y1 - down, x1 + right, y1 + down, x1 - right, y1 + down, x0 - right, y0 + down].map(in16ths);
  if (right > 0 === down > 0) return corners;
  const sameTurn: number[] = [];
  for (let i = corners.length - 2; i >= 0; i -= 2) sameTurn.push(corners[i]!, corners[i + 1]!);
  return sameTurn;
}

export function roundPenLine(x0: number, y0: number, x1: number, y1: number, pen: number): Contour {
  const along = Math.atan2(y1 - y0, x1 - x0), sides = sidesOfCircle(pen / 2) / 2;
  const out: number[] = [];
  for (const [x, y, from] of [[x1, y1, along - Math.PI / 2], [x0, y0, along + Math.PI / 2]] as const)
    for (let i = 0; i <= sides; i++) {
      const t = from + (Math.PI * i) / sides;
      out.push(in16ths(x + (Math.cos(t) * pen) / 2), in16ths(y + (Math.sin(t) * pen) / 2));
    }
  return out;
}

// Arc band between angles (degrees, counter-clockwise from 3 o'clock).
export function arcBand(cx: number, cy: number, r: number, w: number, a0: number, a1: number, clockwise: boolean): Contour {
  let start = a0, end = a1;
  if (clockwise) [start, end] = [a1, a0];
  while (end <= start) end += 360;
  const sweep = Math.min(360, end - start);
  const ro = r + w / 2, ri = Math.max(0, r - w / 2);
  const n = Math.max(4, Math.ceil((sweep / 360) * sidesOfCircle(r)));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = ((start + (sweep * i) / n) * Math.PI) / 180;
    out.push(in16ths(cx + Math.cos(t) * ro), in16ths(cy - Math.sin(t) * ro));
  }
  for (let i = n; i >= 0; i--) {
    const t = ((start + (sweep * i) / n) * Math.PI) / 180;
    out.push(in16ths(cx + Math.cos(t) * ri), in16ths(cy - Math.sin(t) * ri));
  }
  return out;
}

export function roundRect(x: number, y: number, w: number, h: number, r: number): Contour {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (r === 0) return [x, y, x + w, y, x + w, y + h, x, y + h];
  const out: number[] = [];
  const seg = sidesOfCircle(r) / 4;
  const corner = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= seg; i++) {
      const t = ((a0 + (90 * i) / seg) * Math.PI) / 180;
      out.push(in16ths(cx + Math.cos(t) * r), in16ths(cy + Math.sin(t) * r));
    }
  };
  corner(x + w - r, y + r, -90);
  corner(x + w - r, y + h - r, 0);
  corner(x + r, y + h - r, 90);
  corner(x + r, y + r, 180);
  return out;
}

export function sideBySide(shots: Canvas[]): Canvas {
  const gap = 16;
  const out = new Canvas(gap + shots.reduce((w, c) => w + c.w + gap, 0), gap * 2 + Math.max(...shots.map((c) => c.h)), false);
  out.px.fill(0xff202020);
  const r = new Raster(out);
  let x = gap;
  for (const c of shots) {
    blit(r, c, x, gap);
    x += c.w + gap;
  }
  return out;
}

// Bitmap blit with an optional 2x3 affine transform (destination = M * src + t),
// a source sub-rectangle, tint and filtering.
export interface BlitOpts {
  sx?: number;
  sy?: number;
  sw?: number;
  sh?: number;
  m?: [number, number, number, number, number, number] | null; // a b c d tx ty: x' = a x + b y + tx
  tint?: number | null; // RGB multiply
  bilinear?: boolean;
  alpha?: number; // global alpha 0..1
  ignoreBlend?: boolean;
}

export function blit(r: Raster, src: Canvas, dx: number, dy: number, o: BlitOpts = {}) {
  if (r.cv.repeatsDraws) r.repeat((far, by) => blit(far, src, dx + by, dy + by, o));
  const fill = r.blend;
  r.blend = o.ignoreBlend ? 0 : r.bitmapBlend;
  r.copying = true;
  blitPixels(r, src, dx, dy, o);
  r.copying = false;
  r.blend = fill;
}

function shadeColor(c: number, tint: number): number {
  const tr = (tint >>> 16) & 255, tg = (tint >>> 8) & 255, tb = tint & 255;
  return (
    ((c & 0xff000000) |
      ((((((c >>> 16) & 255) * tr) / 255) | 0) << 16) |
      ((((((c >>> 8) & 255) * tg) / 255) | 0) << 8) |
      ((((c & 255) * tb) / 255) | 0)) >>>
    0
  );
}

const LONGEST_ROW_COPIED_FASTER_BY_LOOP = 32;

let shadedTexels: Int32Array = new Int32Array(4096);

const bCtx = {
  px: new Int32Array(0) as Int32Array,
  spx: new Int32Array(0) as Int32Array,
  w: 0,
  srcW: 0,
  minX: 0,
  maxX: 0,
  minY: 0,
  maxY: 0,
  kStart: 0,
  kEnd: 0,
  ia: 0,
  ib: 0,
  ic: 0,
  id: 0,
  shiftX: 0,
  oty: 0,
  sx: 0,
  sy: 0,
  sxEnd: 0,
  syEnd: 0,
  x1: 0,
  y1: 0,
  ga: 1,
  sAlpha: false,
  fast565: false,
  cutFloor: false,
  tinted: false,
  contiguousX: false,
  er: IDENTITY,
  eg: IDENTITY,
  eb: IDENTITY,
  sEr: IDENTITY,
  sEg: IDENTITY,
  sEb: IDENTITY,
};

function blitPixels(r: Raster, src: Canvas, dx: number, dy: number, o: BlitOpts) {
  const sx = o.sx ?? 0, sy = o.sy ?? 0;
  const sw = o.sw ?? src.w - sx, sh = o.sh ?? src.h - sy;
  if (sw <= 0 || sh <= 0) return;
  const cl = r.clip;
  const rawTint = o.tint ?? null;
  const tint = rawTint === 0xffffff ? null : rawTint;
  const ga = o.alpha ?? 1;
  const cv = r.cv, q = r.quant, owner = cv.owner, w = cv.w;
  const er = q ? EXPAND[q[0]]! : IDENTITY, eg = q ? EXPAND[q[1]]! : IDENTITY, eb = q ? EXPAND[q[2]]! : IDENTITY;
  const blend = r.blend;
  const direct = blend === BLEND.SOURCE_OVER && ga >= 1 && tint === null;
  const fastOver = !owner && !cv.hasAlpha && !r.argb2222 && blend === BLEND.SOURCE_OVER;
  const fastAdd = !owner && !cv.hasAlpha && blend === BLEND.ADDITIVE;
  const cutFloor = !!(q && q[0] > 2);
  const px = cv.px, spx = src.px, sAlpha = src.hasAlpha, srcW = src.w;

  if ((tint !== null || o.bilinear) && (fastOver || fastAdd)) prepareTint(tint ?? 0xffffff, q, er, eg, eb);
  const sEr = tint !== null ? TINT_ER : er;
  const sEg = tint !== null ? TINT_EG : eg;
  const sEb = tint !== null ? TINT_EB : eb;

  if (!o.m) {
    const x0 = Math.max(cl.x0, Math.round(dx + Math.max(0, sx))), y0 = Math.max(cl.y0, Math.round(dy + Math.max(0, sy)));
    const x1 = Math.min(cl.xEnd, Math.round(dx + Math.min(srcW, sx + sw))), y1 = Math.min(cl.yEnd, Math.round(dy + Math.min(src.h, sy + sh)));
    if (x1 <= x0 || y1 <= y0) return;
    const ox = Math.round(dx), oy = Math.round(dy);
    let drawn = 0;
    if (direct && !owner) {
      const qc = src.quantCache(q);
      if (qc.allOpaque) {
        drawn = blitUnscaledOpaque(px, w, qc.px, srcW, x0, y0, x1, y1, ox, oy);
        if (x0 === 0 && y0 === 0 && x1 === w && y1 === cv.h) cv.fullyDrawn = true;
      } else if (qc.noTranslucent) drawn = blitUnscaledMask(px, w, qc.px, srcW, x0, y0, x1, y1, ox, oy);
      else if (fastOver) drawn = blitUnscaledOver(px, w, qc.px, srcW, x0, y0, x1, y1, ox, oy, er, eg, eb, cutFloor);
      else { blitUnscaledFallback(r, src, x0, y0, x1, y1, ox, oy, direct, tint, ga, er, eg, eb); return; }
    } else if (fastOver) {
      drawn = blitUnscaledTintOver(px, w, spx, srcW, sAlpha, x0, y0, x1, y1, ox, oy, ga, sEr, sEg, sEb, er, eg, eb, cutFloor);
    } else if (fastAdd) {
      drawn = blitUnscaledAdd(px, w, spx, srcW, sAlpha, x0, y0, x1, y1, ox, oy, ga, tint !== null);
    } else {
      blitUnscaledFallback(r, src, x0, y0, x1, y1, ox, oy, direct, tint, ga, er, eg, eb);
      return;
    }
    if (drawn) { r.pixels += drawn; cv.version++; }
    return;
  }

  const [a, b, c, d, tx, ty] = o.m;
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-9) return;
  const ia = d / det, ib = -b / det, ic = -c / det, id = a / det;
  const sxEnd = sx + sw, syEnd = sy + sh;
  const otx = tx + dx, oty = ty + dy;
  const p0x = a * sx + b * sy + otx, p0y = c * sx + d * sy + oty;
  const p1x = a * sxEnd + b * sy + otx, p1y = c * sxEnd + d * sy + oty;
  const p2x = a * sx + b * syEnd + otx, p2y = c * sx + d * syEnd + oty;
  const p3x = a * sxEnd + b * syEnd + otx, p3y = c * sxEnd + d * syEnd + oty;
  const minX = Math.max(cl.x0, Math.floor(Math.min(p0x, p1x, p2x, p3x)));
  const maxX = Math.min(cl.xEnd - 1, Math.ceil(Math.max(p0x, p1x, p2x, p3x)));
  const minY = Math.max(cl.y0, Math.floor(Math.min(p0y, p1y, p2y, p3y)));
  const maxY = Math.min(cl.yEnd - 1, Math.ceil(Math.max(p0y, p1y, p2y, p3y)));
  if (minX > maxX || minY > maxY) return;
  const bilinear = !!o.bilinear;
  const x1 = sxEnd - 1, y1 = syEnd - 1;
  const shiftX = otx - 0.5;
  const is565 = q !== null && q[0] === 5 && q[1] === 6 && q[2] === 5;

  bCtx.px = signed(px);
  bCtx.spx = signed(spx);
  bCtx.w = w;
  bCtx.srcW = srcW;
  bCtx.minX = minX;
  bCtx.maxX = maxX;
  bCtx.minY = minY;
  bCtx.maxY = maxY;
  bCtx.ia = ia;
  bCtx.ib = ib;
  bCtx.ic = ic;
  bCtx.id = id;
  bCtx.shiftX = shiftX;
  bCtx.oty = oty;
  bCtx.sx = sx;
  bCtx.sy = sy;
  bCtx.sxEnd = sxEnd;
  bCtx.syEnd = syEnd;
  bCtx.x1 = x1;
  bCtx.y1 = y1;
  bCtx.ga = ga;
  bCtx.sAlpha = sAlpha;
  bCtx.fast565 = tint === null && is565;
  bCtx.cutFloor = cutFloor;
  bCtx.tinted = tint !== null;
  bCtx.er = er;
  bCtx.eg = eg;
  bCtx.eb = eb;
  bCtx.sEr = sEr;
  bCtx.sEg = sEg;
  bCtx.sEb = sEb;

  if (b === 0 && c === 0) {
    const n = maxX - minX + 1;
    ensureScratch(n);
    const ux = scratchUx, xa = scratchXa, xb = scratchXb, fx = scratchFx;
    let kStart = n, kEnd = 0;
    for (let k = 0; k < n; k++) {
      const u = ia * (minX + k - shiftX);
      if (u >= sx && u < sxEnd) {
        if (kStart === n) kStart = k;
        kEnd = k + 1;
        if (bilinear) {
          const bu = u - 0.5, f = Math.floor(bu);
          fx[k] = bu - f;
          xa[k] = f < sx ? sx : f > x1 ? x1 : f;
          xb[k] = f + 1 < sx ? sx : f + 1 > x1 ? x1 : f + 1;
        } else {
          ux[k] = u | 0;
        }
      }
    }
    if (kStart >= kEnd) return;
    bCtx.kStart = kStart;
    bCtx.kEnd = kEnd;
    bCtx.contiguousX = !bilinear && a === 1;
    let drawn = 0;
    if (!bilinear) {
      if (direct && !owner) {
        const qc = src.quantCache(q);
        bCtx.spx = signed(qc.px);
        if (qc.allOpaque) {
          drawn = blitScaledOpaque();
          if (drawn === w * cv.h) cv.fullyDrawn = true;
        } else if (qc.noTranslucent) drawn = blitScaledMask();
        else if (fastOver) drawn = blitScaledOver();
        else { blitScaledNearestFallback(r, src, direct, tint); return; }
      } else if (fastOver) {
        drawn = shadeRepeatedOpaqueTexels() ? blitScaledOpaque() : blitScaledTintOver();
      } else if (fastAdd) {
        drawn = blitScaledAdd();
      } else {
        blitScaledNearestFallback(r, src, direct, tint);
        return;
      }
    } else if (fastOver) {
      drawn = ga >= 1 ? blitScaledBilinearOver() : blitScaledBilinearGlobalAlpha();
    } else if (fastAdd) {
      drawn = blitScaledBilinearAdd();
    } else {
      blitScaledBilinearFallback(r, src, direct, tint);
      return;
    }
    if (drawn) { r.pixels += drawn; cv.version++; }
    return;
  }

  let drawn = 0;
  if (!bilinear && direct && fastOver) {
    const qc = src.quantCache(q);
    bCtx.spx = signed(qc.px);
    if (qc.allOpaque) drawn = blitRotOpaque();
    else if (qc.noTranslucent) drawn = blitRotMask();
    else drawn = blitRotOver();
  } else if (!bilinear && fastOver) {
    drawn = shadeRepeatedOpaqueTexels() ? blitRotOpaque() : blitRotTintOver();
  } else if (!bilinear && fastAdd) {
    drawn = blitRotAdd();
  } else if (bilinear && fastOver) {
    drawn = ga >= 1 ? blitRotBilinearOver() : blitRotBilinearGlobalAlpha();
  } else if (bilinear && fastAdd) {
    drawn = blitRotBilinearAdd();
  } else {
    blitRotFallback(r, src, bilinear, direct, tint);
    return;
  }
  if (drawn) { r.pixels += drawn; cv.version++; }
}

function blitUnscaledOpaque(px: Uint32Array, w: number, qpx: Uint32Array, srcW: number, x0: number, y0: number, x1: number, y1: number, ox: number, oy: number): number {
  const span = x1 - x0;
  for (let y = y0; y < y1; y++) {
    const sStart = (y - oy) * srcW + (x0 - ox);
    px.set(qpx.subarray(sStart, sStart + span), y * w + x0);
  }
  return span * (y1 - y0);
}

function blitUnscaledMask(px: Uint32Array, w: number, qpx: Uint32Array, srcW: number, x0: number, y0: number, x1: number, y1: number, ox: number, oy: number): number {
  let drawn = 0;
  for (let y = y0; y < y1; y++) {
    const sRow = (y - oy) * srcW - ox, dRow = y * w;
    for (let x = x0; x < x1; x++) {
      const c = qpx[sRow + x]!;
      if (c !== 0) { px[dRow + x] = c; drawn++; }
    }
  }
  return drawn;
}

function blitUnscaledOver(px: Uint32Array, w: number, qpx: Uint32Array, srcW: number, x0: number, y0: number, x1: number, y1: number, ox: number, oy: number, er: Uint8Array, eg: Uint8Array, eb: Uint8Array, cutFloor: boolean): number {
  let drawn = 0;
  for (let y = y0; y < y1; y++) {
    const sRow = (y - oy) * srcW - ox, dRow = y * w;
    for (let x = x0; x < x1; x++) {
      const c = qpx[sRow + x]!;
      if (c === 0) continue;
      drawn++;
      const i = dRow + x;
      if (c >= 0xff000000) px[i] = c;
      else {
        const sa = (c >>> 24) / 255, inv = 1 - sa, dst = px[i]!;
        const rr = er[(c >>> 16) & 255]! * sa + er[(dst >>> 16) & 255]! * inv;
        const gg = eg[(c >>> 8) & 255]! * sa + eg[(dst >>> 8) & 255]! * inv;
        const bb = eb[c & 255]! * sa + eb[dst & 255]! * inv;
        px[i] = cutFloor
          ? (0xff000000 | ((rr | 0) << 16) | ((gg | 0) << 8) | (bb | 0)) >>> 0
          : (0xff000000 | (Math.round(rr) << 16) | (Math.round(gg) << 8) | Math.round(bb)) >>> 0;
      }
    }
  }
  return drawn;
}

function blitUnscaledTintOver(px: Uint32Array, w: number, spx: Uint32Array, srcW: number, sAlpha: boolean, x0: number, y0: number, x1: number, y1: number, ox: number, oy: number, ga: number, sEr: Uint8Array, sEg: Uint8Array, sEb: Uint8Array, er: Uint8Array, eg: Uint8Array, eb: Uint8Array, cutFloor: boolean): number {
  let drawn = 0;
  for (let y = y0; y < y1; y++) {
    const sRow = (y - oy) * srcW - ox, dRow = y * w;
    for (let x = x0; x < x1; x++) {
      const c = spx[sRow + x]!;
      const aByte = sAlpha ? c >>> 24 : 255;
      if (aByte === 0) continue;
      const sa = (aByte / 255) * ga;
      if (sa <= 0) continue;
      drawn++;
      const i = dRow + x;
      if (sa >= 1) px[i] = (0xff000000 | (sEr[(c >>> 16) & 255]! << 16) | (sEg[(c >>> 8) & 255]! << 8) | sEb[c & 255]!) >>> 0;
      else px[i] = blendOver(px[i]!, c, sa, sEr, sEg, sEb, er, eg, eb, cutFloor);
    }
  }
  return drawn;
}

function blitUnscaledAdd(px: Uint32Array, w: number, spx: Uint32Array, srcW: number, sAlpha: boolean, x0: number, y0: number, x1: number, y1: number, ox: number, oy: number, ga: number, tinted: boolean): number {
  let drawn = 0;
  for (let y = y0; y < y1; y++) {
    const sRow = (y - oy) * srcW - ox, dRow = y * w;
    for (let x = x0; x < x1; x++) {
      const c = spx[sRow + x]!;
      const aByte = sAlpha ? c >>> 24 : 255;
      if (aByte === 0) continue;
      const sa = (aByte / 255) * ga;
      if (sa <= 0) continue;
      drawn++;
      px[dRow + x] = blendAdd(px[dRow + x]!, c, sa, tinted);
    }
  }
  return drawn;
}

function blitUnscaledFallback(r: Raster, src: Canvas, x0: number, y0: number, x1: number, y1: number, ox: number, oy: number, direct: boolean, tint: number | null, ga: number, er: Uint8Array, eg: Uint8Array, eb: Uint8Array) {
  const cv = r.cv, px = cv.px, w = cv.w, owner = cv.owner, paints = cv.paints, drawNo = cv.drawNo;
  const spx = src.px, sAlpha = src.hasAlpha, srcW = src.w;
  for (let y = y0; y < y1; y++) {
    const row = (y - oy) * srcW - ox;
    for (let x = x0; x < x1; x++) {
      let c = spx[row + x]!;
      if (sAlpha) { if (c >>> 24 === 0) continue; } else c = (c | 0xff000000) >>> 0;
      if (direct && c >>> 24 === 255) {
        const i = y * w + x;
        r.pixels++;
        if (owner) { paints![i]!++; owner[i] = drawNo; }
        px[i] = (0xff000000 | (er[(c >>> 16) & 255]! << 16) | (eg[(c >>> 8) & 255]! << 8) | eb[c & 255]!) >>> 0;
        cv.version++;
      } else r.plot(x, y, tint === null ? c : shadeColor(c, tint), ga);
    }
  }
}

function shadeRepeatedOpaqueTexels(): boolean {
  const { px, spx, sAlpha, srcW, sx, sy, sxEnd, syEnd, minX, maxX, minY, maxY, ga } = bCtx;
  const drawnOnItself = px === spx, texels = (sxEnd - sx) * (syEnd - sy), pixels = (maxX - minX + 1) * (maxY - minY + 1);
  if (drawnOnItself || ga < 1 || pixels < 2 * texels) return false;
  if (shadedTexels.length < spx.length) shadedTexels = new Int32Array(spx.length);
  const out = shadedTexels;
  for (let y = sy; y < syEnd; y++) {
    for (let i = y * srcW + sx, end = y * srcW + sxEnd; i < end; i++) {
      const col = spx[i]!;
      if (sAlpha && col >>> 24 !== 255) return false;
      out[i] = OPAQUE_R[(col >>> 16) & 255]! | OPAQUE_G[(col >>> 8) & 255]! | OPAQUE_B[col & 255]!;
    }
  }
  bCtx.spx = out;
  return true;
}

function blitScaledOpaque(): number {
  const { px, spx: qpx, w, srcW, minX, minY, maxY, kStart, kEnd, id, oty, sy, syEnd, contiguousX } = bCtx;
  const ux = scratchUx, spanLen = kEnd - kStart, u0 = ux[kStart]!;
  let prevRow = -1, prevDst = 0, drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const v = id * (y + 0.5 - oty);
    if (v < sy || v >= syEnd) continue;
    const row = (v | 0) * srcW, dRow = y * w + minX;
    if (row === prevRow) {
      if (spanLen <= LONGEST_ROW_COPIED_FASTER_BY_LOOP) for (let k = kStart; k < kEnd; k++) px[dRow + k] = px[prevDst + k]!;
      else px.copyWithin(dRow + kStart, prevDst + kStart, prevDst + kEnd);
    } else if (contiguousX) {
      px.set(qpx.subarray(row + u0, row + u0 + spanLen), dRow + kStart);
      prevRow = row;
      prevDst = dRow;
    } else {
      for (let k = kStart; k < kEnd; k++) px[dRow + k] = qpx[row + ux[k]!]!;
      prevRow = row;
      prevDst = dRow;
    }
    drawn += spanLen;
  }
  return drawn;
}

function blitScaledMask(): number {
  const { px, spx: qpx, w, srcW, minX, minY, maxY, kStart, kEnd, id, oty, sy, syEnd } = bCtx;
  const ux = scratchUx;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const v = id * (y + 0.5 - oty);
    if (v < sy || v >= syEnd) continue;
    const row = (v | 0) * srcW, dRow = y * w + minX;
    for (let k = kStart; k < kEnd; k++) {
      const col = qpx[row + ux[k]!]!;
      if (col !== 0) { px[dRow + k] = col; drawn++; }
    }
  }
  return drawn;
}

function blitScaledOver(): number {
  const { px, spx: qpx, w, srcW, minX, minY, maxY, kStart, kEnd, id, oty, sy, syEnd, er, eg, eb, cutFloor } = bCtx;
  const ux = scratchUx;
  let drawn = 0;
  if (cutFloor) {
    for (let y = minY; y <= maxY; y++) {
      const v = id * (y + 0.5 - oty);
      if (v < sy || v >= syEnd) continue;
      const row = (v | 0) * srcW, dRow = y * w + minX;
      for (let k = kStart; k < kEnd; k++) {
        const col = qpx[row + ux[k]!]!;
        if (col === 0) continue;
        drawn++;
        const i = dRow + k;
        if (col >>> 24 === 255) px[i] = col;
        else {
          const sa = (col >>> 24) / 255, inv = 1 - sa, dst = px[i]!;
          px[i] = (0xff000000 | (((er[(col >>> 16) & 255]! * sa + er[(dst >>> 16) & 255]! * inv) | 0) << 16) | (((eg[(col >>> 8) & 255]! * sa + eg[(dst >>> 8) & 255]! * inv) | 0) << 8) | ((eb[col & 255]! * sa + eb[dst & 255]! * inv) | 0)) >>> 0;
        }
      }
    }
  } else {
    for (let y = minY; y <= maxY; y++) {
      const v = id * (y + 0.5 - oty);
      if (v < sy || v >= syEnd) continue;
      const row = (v | 0) * srcW, dRow = y * w + minX;
      for (let k = kStart; k < kEnd; k++) {
        const col = qpx[row + ux[k]!]!;
        if (col === 0) continue;
        drawn++;
        const i = dRow + k;
        if (col >>> 24 === 255) px[i] = col;
        else {
          const sa = (col >>> 24) / 255, inv = 1 - sa, dst = px[i]!;
          px[i] = (0xff000000 | (Math.round(er[(col >>> 16) & 255]! * sa + er[(dst >>> 16) & 255]! * inv) << 16) | (Math.round(eg[(col >>> 8) & 255]! * sa + eg[(dst >>> 8) & 255]! * inv) << 8) | Math.round(eb[col & 255]! * sa + eb[dst & 255]! * inv)) >>> 0;
        }
      }
    }
  }
  return drawn;
}

function blitScaledTintOver(): number {
  const { px, spx, w, srcW, sAlpha, minX, minY, maxY, kStart, kEnd, id, oty, sy, syEnd, ga, sEr, sEg, sEb, er, eg, eb, cutFloor } = bCtx;
  const ux = scratchUx;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const v = id * (y + 0.5 - oty);
    if (v < sy || v >= syEnd) continue;
    const row = (v | 0) * srcW, dRow = y * w + minX;
    for (let k = kStart; k < kEnd; k++) {
      const col = spx[row + ux[k]!]!;
      const aByte = sAlpha ? col >>> 24 : 255;
      if (aByte === 0) continue;
      const sa = (aByte / 255) * ga;
      if (sa <= 0) continue;
      drawn++;
      const i = dRow + k;
      if (sa >= 1) px[i] = (0xff000000 | (sEr[(col >>> 16) & 255]! << 16) | (sEg[(col >>> 8) & 255]! << 8) | sEb[col & 255]!) >>> 0;
      else px[i] = blendOver(px[i]!, col, sa, sEr, sEg, sEb, er, eg, eb, cutFloor);
    }
  }
  return drawn;
}

function blitScaledAdd(): number {
  const { px, spx, w, srcW, sAlpha, minX, minY, maxY, kStart, kEnd, id, oty, sy, syEnd, ga, tinted } = bCtx;
  const ux = scratchUx;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const v = id * (y + 0.5 - oty);
    if (v < sy || v >= syEnd) continue;
    const row = (v | 0) * srcW, dRow = y * w + minX;
    for (let k = kStart; k < kEnd; k++) {
      const col = spx[row + ux[k]!]!;
      const aByte = sAlpha ? col >>> 24 : 255;
      if (aByte === 0) continue;
      const sa = (aByte / 255) * ga;
      if (sa <= 0) continue;
      drawn++;
      px[dRow + k] = blendAdd(px[dRow + k]!, col, sa, tinted);
    }
  }
  return drawn;
}

function blitScaledNearestFallback(r: Raster, src: Canvas, direct: boolean, tint: number | null) {
  const { minX, minY, maxY, kStart, kEnd, id, oty, sy, syEnd, er, eg, eb, ga } = bCtx;
  const ux = scratchUx;
  const cv = r.cv, px = cv.px, w = cv.w, owner = cv.owner, paints = cv.paints, drawNo = cv.drawNo;
  const spx = src.px, sAlpha = src.hasAlpha, srcW = src.w;
  for (let y = minY; y <= maxY; y++) {
    const v = id * (y + 0.5 - oty);
    if (v < sy || v >= syEnd) continue;
    const row = (v | 0) * srcW;
    for (let k = kStart; k < kEnd; k++) {
      let col = spx[row + ux[k]!]!;
      if (!sAlpha) col = (col | 0xff000000) >>> 0;
      if (col >>> 24 === 0) continue;
      const x = minX + k;
      if (direct && col >>> 24 === 255) {
        const i = y * w + x;
        r.pixels++;
        if (owner) { paints![i]!++; owner[i] = drawNo; }
        px[i] = (0xff000000 | (er[(col >>> 16) & 255]! << 16) | (eg[(col >>> 8) & 255]! << 8) | eb[col & 255]!) >>> 0;
        cv.version++;
      } else r.plot(x, y, tint === null ? col : shadeColor(col, tint), ga);
    }
  }
}

function paintTexel(px: Int32Array, i: number, col: number, er: Uint8Array, eg: Uint8Array, eb: Uint8Array, cutFloor: boolean): number {
  const alpha = col >>> 24;
  if (alpha === 0) return 0;
  px[i] = alpha === 255 ? OPAQUE_R[(col >>> 16) & 255]! | OPAQUE_G[(col >>> 8) & 255]! | OPAQUE_B[col & 255]!
    : blendOver(px[i]!, col, alpha / 255, TINT_ER, TINT_EG, TINT_EB, er, eg, eb, cutFloor);
  return 1;
}

function blitScaledBilinearOver(): number {
  const { px, spx, w, srcW, sAlpha, minX, minY, maxY, kStart, kEnd, id, oty, sy, syEnd, y1, er, eg, eb, cutFloor } = bCtx;
  const xa = scratchXa, xb = scratchXb, fx = scratchFx, solid = sAlpha ? 0 : 0xff000000 | 0, opaqueR = OPAQUE_R, opaqueG = OPAQUE_G, opaqueB = OPAQUE_B;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const v = id * (y + 0.5 - oty);
    if (v < sy || v >= syEnd) continue;
    const bv = v - 0.5, fy = bv < 0 ? -1 : bv | 0, fv = bv - fy;
    const ra = (fy < sy ? sy : fy > y1 ? y1 : fy) * srcW;
    const rb = (fy + 1 < sy ? sy : fy + 1 > y1 ? y1 : fy + 1) * srcW;
    const dRow = y * w + minX;
    for (let k = kStart; k < kEnd; k++) {
      const xak = xa[k]!, xbk = xb[k]!;
      const c00 = spx[ra + xak]! | solid, c10 = spx[ra + xbk]! | solid, c01 = spx[rb + xak]! | solid, c11 = spx[rb + xbk]! | solid;
      if (((c00 | c10 | c01 | c11) >>> 24) === 0) continue;
      const same = c00 === c10 && c00 === c01 && c00 === c11;
      if (((c00 & c10 & c01 & c11) >>> 24) !== 255) {
        drawn += paintTexel(px, dRow + k, same ? c00 : lerpCut(c00, c10, c01, c11, fx[k]!, fv), er, eg, eb, cutFloor);
        continue;
      }
      drawn++;
      if (same) px[dRow + k] = opaqueR[(c00 >>> 16) & 255]! | opaqueG[(c00 >>> 8) & 255]! | opaqueB[c00 & 255]!;
      else {
        const tx = fx[k]!, ty = fv, ix = 1 - tx, iy = 1 - ty;
        const cb = (((c00 & 255) * ix + (c10 & 255) * tx) * iy + ((c01 & 255) * ix + (c11 & 255) * tx) * ty + BELOW_HALF) | 0;
        const cg = ((((c00 >>> 8) & 255) * ix + ((c10 >>> 8) & 255) * tx) * iy + (((c01 >>> 8) & 255) * ix + ((c11 >>> 8) & 255) * tx) * ty + BELOW_HALF) | 0;
        const cr = ((((c00 >>> 16) & 255) * ix + ((c10 >>> 16) & 255) * tx) * iy + (((c01 >>> 16) & 255) * ix + ((c11 >>> 16) & 255) * tx) * ty + BELOW_HALF) | 0;
        px[dRow + k] = opaqueR[cr]! | opaqueG[cg]! | opaqueB[cb]!;
      }
    }
  }
  return drawn;
}

function blitScaledBilinearGlobalAlpha(): number {
  const { px, spx, w, srcW, sAlpha, minX, minY, maxY, kStart, kEnd, id, oty, sy, syEnd, y1, ga, sEr, sEg, sEb, er, eg, eb, cutFloor } = bCtx;
  const xa = scratchXa, xb = scratchXb, fx = scratchFx;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const v = id * (y + 0.5 - oty);
    if (v < sy || v >= syEnd) continue;
    const bv = v - 0.5, fy = bv < 0 ? -1 : bv | 0, fv = bv - fy;
    const ra = (fy < sy ? sy : fy > y1 ? y1 : fy) * srcW;
    const rb = (fy + 1 < sy ? sy : fy + 1 > y1 ? y1 : fy + 1) * srcW;
    const dRow = y * w + minX;
    for (let k = kStart; k < kEnd; k++) {
      const xak = xa[k]!, xbk = xb[k]!;
      const c00 = spx[ra + xak]!, c10 = spx[ra + xbk]!, c01 = spx[rb + xak]!, c11 = spx[rb + xbk]!;
      if (sAlpha && ((c00 | c10 | c01 | c11) >>> 24) === 0) continue;
      let cr: number, cg: number, cb: number, ca: number;
      if (c00 === c10 && c00 === c01 && c00 === c11) {
        ca = sAlpha ? c00 >>> 24 : 255;
        cr = (c00 >>> 16) & 255; cg = (c00 >>> 8) & 255; cb = c00 & 255;
      } else {
        const mix = lerp4Fast(c00, c10, c01, c11, fx[k]!, fv, sAlpha);
        ca = mix >>> 24;
        if (ca === 0) continue;
        cr = (mix >>> 16) & 255; cg = (mix >>> 8) & 255; cb = mix & 255;
      }
      const sa = (ca / 255) * ga;
      if (sa <= 0) continue;
      drawn++;
      const i = dRow + k;
      const inv = 1 - sa, dst = px[i]!;
      const rr = sEr[cr]! * sa + er[(dst >>> 16) & 255]! * inv;
      const gg = sEg[cg]! * sa + eg[(dst >>> 8) & 255]! * inv;
      const bb = sEb[cb]! * sa + eb[dst & 255]! * inv;
      px[i] = cutFloor
        ? (0xff000000 | ((rr | 0) << 16) | ((gg | 0) << 8) | (bb | 0)) >>> 0
        : (0xff000000 | (Math.round(rr) << 16) | (Math.round(gg) << 8) | Math.round(bb)) >>> 0;
    }
  }
  return drawn;
}

function blitScaledBilinearAdd(): number {
  const { px, spx, w, srcW, sAlpha, minX, minY, maxY, kStart, kEnd, id, oty, sy, syEnd, y1, ga, tinted } = bCtx;
  const xa = scratchXa, xb = scratchXb, fx = scratchFx;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const v = id * (y + 0.5 - oty);
    if (v < sy || v >= syEnd) continue;
    const bv = v - 0.5, fy = Math.floor(bv), fv = bv - fy;
    const ra = (fy < sy ? sy : fy > y1 ? y1 : fy) * srcW;
    const rb = (fy + 1 < sy ? sy : fy + 1 > y1 ? y1 : fy + 1) * srcW;
    const dRow = y * w + minX;
    for (let k = kStart; k < kEnd; k++) {
      const xak = xa[k]!, xbk = xb[k]!;
      const c00 = spx[ra + xak]!, c10 = spx[ra + xbk]!, c01 = spx[rb + xak]!, c11 = spx[rb + xbk]!;
      if (sAlpha && ((c00 | c10 | c01 | c11) >>> 24) === 0) continue;
      const col = c00 === c10 && c00 === c01 && c00 === c11 ? c00 : lerp4Fast(c00, c10, c01, c11, fx[k]!, fv, sAlpha);
      const aByte = sAlpha ? col >>> 24 : 255;
      if (aByte === 0) continue;
      const sa = (aByte / 255) * ga;
      if (sa <= 0) continue;
      drawn++;
      px[dRow + k] = blendAdd(px[dRow + k]!, col, sa, tinted);
    }
  }
  return drawn;
}

function blitScaledBilinearFallback(r: Raster, src: Canvas, direct: boolean, tint: number | null) {
  const { minX, minY, maxY, kStart, kEnd, id, oty, sy, syEnd, y1, er, eg, eb, ga } = bCtx;
  const xa = scratchXa, xb = scratchXb, fx = scratchFx;
  const cv = r.cv, px = cv.px, w = cv.w, owner = cv.owner, paints = cv.paints, drawNo = cv.drawNo;
  const spx = src.px, sAlpha = src.hasAlpha, srcW = src.w;
  for (let y = minY; y <= maxY; y++) {
    const v = id * (y + 0.5 - oty);
    if (v < sy || v >= syEnd) continue;
    const bv = v - 0.5, fy = Math.floor(bv), fv = bv - fy;
    const ra = (fy < sy ? sy : fy > y1 ? y1 : fy) * srcW;
    const rb = (fy + 1 < sy ? sy : fy + 1 > y1 ? y1 : fy + 1) * srcW;
    for (let k = kStart; k < kEnd; k++) {
      let col = lerp4(spx[ra + xa[k]!]!, spx[ra + xb[k]!]!, spx[rb + xa[k]!]!, spx[rb + xb[k]!]!, fx[k]!, fv);
      if (!sAlpha) col = (col | 0xff000000) >>> 0;
      if (col >>> 24 === 0) continue;
      const x = minX + k;
      if (direct && col >>> 24 === 255) {
        const i = y * w + x;
        r.pixels++;
        if (owner) { paints![i]!++; owner[i] = drawNo; }
        px[i] = (0xff000000 | (er[(col >>> 16) & 255]! << 16) | (eg[(col >>> 8) & 255]! << 8) | eb[col & 255]!) >>> 0;
        cv.version++;
      } else r.plot(x, y, tint === null ? col : shadeColor(col, tint), ga);
    }
  }
}

let rotLo = 0, rotHi = -1;
function computeRotSpan(ia: number, ibpy: number, ic: number, idpy: number, sx: number, sxEnd: number, sy: number, syEnd: number, shiftX: number, minX: number, maxX: number): boolean {
  let lo = minX, hi = maxX;
  if (Math.abs(ia) >= 1e-9) {
    const a0 = (sx - ibpy) / ia + shiftX, b0 = (sxEnd - ibpy) / ia + shiftX;
    const cLo = Math.floor(a0 < b0 ? a0 : b0) - 1, cHi = Math.ceil(a0 > b0 ? a0 : b0) + 1;
    if (cLo > lo) lo = cLo;
    if (cHi < hi) hi = cHi;
  }
  if (Math.abs(ic) >= 1e-9) {
    const a0 = (sy - idpy) / ic + shiftX, b0 = (syEnd - idpy) / ic + shiftX;
    const cLo = Math.floor(a0 < b0 ? a0 : b0) - 1, cHi = Math.ceil(a0 > b0 ? a0 : b0) + 1;
    if (cLo > lo) lo = cLo;
    if (cHi < hi) hi = cHi;
  }
  while (lo <= hi) {
    const qx = lo - shiftX, u = ia * qx + ibpy, v = ic * qx + idpy;
    if (u >= sx && v >= sy && u < sxEnd && v < syEnd) break;
    lo++;
  }
  while (hi >= lo) {
    const qx = hi - shiftX, u = ia * qx + ibpy, v = ic * qx + idpy;
    if (u >= sx && v >= sy && u < sxEnd && v < syEnd) break;
    hi--;
  }
  rotLo = lo;
  rotHi = hi;
  return lo <= hi;
}

function blitRotOpaque(): number {
  const { px, spx: qpx, w, srcW, minX, maxX, minY, maxY, ia, ib, ic, id, shiftX, oty, sx, sy, sxEnd, syEnd } = bCtx;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5 - oty, ibpy = ib * py, idpy = id * py;
    if (!computeRotSpan(ia, ibpy, ic, idpy, sx, sxEnd, sy, syEnd, shiftX, minX, maxX)) continue;
    const dRow = y * w, lo = rotLo, hi = rotHi;
    for (let x = lo; x <= hi; x++) {
      const qx = x - shiftX;
      px[dRow + x] = qpx[((ic * qx + idpy) | 0) * srcW + ((ia * qx + ibpy) | 0)]!;
    }
    drawn += hi - lo + 1;
  }
  return drawn;
}

function blitRotMask(): number {
  const { px, spx: qpx, w, srcW, minX, maxX, minY, maxY, ia, ib, ic, id, shiftX, oty, sx, sy, sxEnd, syEnd } = bCtx;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5 - oty, ibpy = ib * py, idpy = id * py;
    if (!computeRotSpan(ia, ibpy, ic, idpy, sx, sxEnd, sy, syEnd, shiftX, minX, maxX)) continue;
    const dRow = y * w;
    for (let x = rotLo, hi = rotHi; x <= hi; x++) {
      const qx = x - shiftX;
      const col = qpx[((ic * qx + idpy) | 0) * srcW + ((ia * qx + ibpy) | 0)]!;
      if (col !== 0) { px[dRow + x] = col; drawn++; }
    }
  }
  return drawn;
}

function blitRotOver(): number {
  const { px, spx: qpx, w, srcW, minX, maxX, minY, maxY, ia, ib, ic, id, shiftX, oty, sx, sy, sxEnd, syEnd, er, eg, eb, cutFloor } = bCtx;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5 - oty, ibpy = ib * py, idpy = id * py;
    if (!computeRotSpan(ia, ibpy, ic, idpy, sx, sxEnd, sy, syEnd, shiftX, minX, maxX)) continue;
    const dRow = y * w;
    for (let x = rotLo, hi = rotHi; x <= hi; x++) {
      const qx = x - shiftX;
      const col = qpx[((ic * qx + idpy) | 0) * srcW + ((ia * qx + ibpy) | 0)]!;
      if (col === 0) continue;
      drawn++;
      const i = dRow + x;
      if (col >>> 24 === 255) px[i] = col;
      else px[i] = blendOver(px[i]!, col, (col >>> 24) / 255, er, eg, eb, er, eg, eb, cutFloor);
    }
  }
  return drawn;
}

function blitRotTintOver(): number {
  const { px, spx, w, srcW, sAlpha, minX, maxX, minY, maxY, ia, ib, ic, id, shiftX, oty, sx, sy, sxEnd, syEnd, ga, sEr, sEg, sEb, er, eg, eb, cutFloor } = bCtx;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5 - oty, ibpy = ib * py, idpy = id * py;
    if (!computeRotSpan(ia, ibpy, ic, idpy, sx, sxEnd, sy, syEnd, shiftX, minX, maxX)) continue;
    const dRow = y * w;
    for (let x = rotLo, hi = rotHi; x <= hi; x++) {
      const qx = x - shiftX;
      const col = spx[((ic * qx + idpy) | 0) * srcW + ((ia * qx + ibpy) | 0)]!;
      const aByte = sAlpha ? col >>> 24 : 255;
      if (aByte === 0) continue;
      const sa = (aByte / 255) * ga;
      if (sa <= 0) continue;
      drawn++;
      const i = dRow + x;
      if (sa >= 1) px[i] = (0xff000000 | (sEr[(col >>> 16) & 255]! << 16) | (sEg[(col >>> 8) & 255]! << 8) | sEb[col & 255]!) >>> 0;
      else px[i] = blendOver(px[i]!, col, sa, sEr, sEg, sEb, er, eg, eb, cutFloor);
    }
  }
  return drawn;
}

function blitRotAdd(): number {
  const { px, spx, w, srcW, sAlpha, minX, maxX, minY, maxY, ia, ib, ic, id, shiftX, oty, sx, sy, sxEnd, syEnd, ga, tinted } = bCtx;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5 - oty, ibpy = ib * py, idpy = id * py;
    if (!computeRotSpan(ia, ibpy, ic, idpy, sx, sxEnd, sy, syEnd, shiftX, minX, maxX)) continue;
    const dRow = y * w;
    for (let x = rotLo, hi = rotHi; x <= hi; x++) {
      const qx = x - shiftX;
      const col = spx[((ic * qx + idpy) | 0) * srcW + ((ia * qx + ibpy) | 0)]!;
      const aByte = sAlpha ? col >>> 24 : 255;
      if (aByte === 0) continue;
      const sa = (aByte / 255) * ga;
      if (sa <= 0) continue;
      drawn++;
      px[dRow + x] = blendAdd(px[dRow + x]!, col, sa, tinted);
    }
  }
  return drawn;
}

function blitRotBilinearOver(): number {
  const { px, spx, w, srcW, sAlpha, minX, maxX, minY, maxY, ia, ib, ic, id, shiftX, oty, sx, sy, sxEnd, syEnd, x1, y1, er, eg, eb, cutFloor } = bCtx;
  const solid = sAlpha ? 0 : 0xff000000 | 0, opaqueR = OPAQUE_R, opaqueG = OPAQUE_G, opaqueB = OPAQUE_B;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5 - oty, ibpy = ib * py, idpy = id * py;
    if (!computeRotSpan(ia, ibpy, ic, idpy, sx, sxEnd, sy, syEnd, shiftX, minX, maxX)) continue;
    const dRow = y * w;
    for (let x = rotLo, hi = rotHi; x <= hi; x++) {
      const qx = x - shiftX;
      const bu = ia * qx + ibpy - 0.5, bv = ic * qx + idpy - 0.5;
      const fx0 = bu < 0 ? -1 : bu | 0, fy0 = bv < 0 ? -1 : bv | 0;
      const xak = fx0 < sx ? sx : fx0 > x1 ? x1 : fx0;
      const xbk = fx0 + 1 < sx ? sx : fx0 + 1 > x1 ? x1 : fx0 + 1;
      const ra = (fy0 < sy ? sy : fy0 > y1 ? y1 : fy0) * srcW;
      const rb = (fy0 + 1 < sy ? sy : fy0 + 1 > y1 ? y1 : fy0 + 1) * srcW;
      const c00 = spx[ra + xak]! | solid, c10 = spx[ra + xbk]! | solid, c01 = spx[rb + xak]! | solid, c11 = spx[rb + xbk]! | solid;
      if (((c00 | c10 | c01 | c11) >>> 24) === 0) continue;
      const same = c00 === c10 && c00 === c01 && c00 === c11;
      if (((c00 & c10 & c01 & c11) >>> 24) !== 255) {
        drawn += paintTexel(px, dRow + x, same ? c00 : lerpCut(c00, c10, c01, c11, bu - fx0, bv - fy0), er, eg, eb, cutFloor);
        continue;
      }
      drawn++;
      if (same) px[dRow + x] = opaqueR[(c00 >>> 16) & 255]! | opaqueG[(c00 >>> 8) & 255]! | opaqueB[c00 & 255]!;
      else {
        const tx = bu - fx0, ty = bv - fy0, ix = 1 - tx, iy = 1 - ty;
        const cb = (((c00 & 255) * ix + (c10 & 255) * tx) * iy + ((c01 & 255) * ix + (c11 & 255) * tx) * ty + BELOW_HALF) | 0;
        const cg = ((((c00 >>> 8) & 255) * ix + ((c10 >>> 8) & 255) * tx) * iy + (((c01 >>> 8) & 255) * ix + ((c11 >>> 8) & 255) * tx) * ty + BELOW_HALF) | 0;
        const cr = ((((c00 >>> 16) & 255) * ix + ((c10 >>> 16) & 255) * tx) * iy + (((c01 >>> 16) & 255) * ix + ((c11 >>> 16) & 255) * tx) * ty + BELOW_HALF) | 0;
        px[dRow + x] = opaqueR[cr]! | opaqueG[cg]! | opaqueB[cb]!;
      }
    }
  }
  return drawn;
}

function blitRotBilinearGlobalAlpha(): number {
  const { px, spx, w, srcW, sAlpha, minX, maxX, minY, maxY, ia, ib, ic, id, shiftX, oty, sx, sy, sxEnd, syEnd, x1, y1, ga, sEr, sEg, sEb, er, eg, eb, cutFloor } = bCtx;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5 - oty, ibpy = ib * py, idpy = id * py;
    if (!computeRotSpan(ia, ibpy, ic, idpy, sx, sxEnd, sy, syEnd, shiftX, minX, maxX)) continue;
    const dRow = y * w;
    for (let x = rotLo, hi = rotHi; x <= hi; x++) {
      const qx = x - shiftX;
      const bu = ia * qx + ibpy - 0.5, bv = ic * qx + idpy - 0.5;
      const fx0 = bu < 0 ? -1 : bu | 0, fy0 = bv < 0 ? -1 : bv | 0;
      const xak = fx0 < sx ? sx : fx0 > x1 ? x1 : fx0;
      const xbk = fx0 + 1 < sx ? sx : fx0 + 1 > x1 ? x1 : fx0 + 1;
      const ra = (fy0 < sy ? sy : fy0 > y1 ? y1 : fy0) * srcW;
      const rb = (fy0 + 1 < sy ? sy : fy0 + 1 > y1 ? y1 : fy0 + 1) * srcW;
      const c00 = spx[ra + xak]!, c10 = spx[ra + xbk]!, c01 = spx[rb + xak]!, c11 = spx[rb + xbk]!;
      if (sAlpha && ((c00 | c10 | c01 | c11) >>> 24) === 0) continue;
      let cr: number, cg: number, cb: number, ca: number;
      if (c00 === c10 && c00 === c01 && c00 === c11) {
        ca = sAlpha ? c00 >>> 24 : 255;
        cr = (c00 >>> 16) & 255; cg = (c00 >>> 8) & 255; cb = c00 & 255;
      } else {
        const mix = lerp4Fast(c00, c10, c01, c11, bu - fx0, bv - fy0, sAlpha);
        ca = mix >>> 24;
        if (ca === 0) continue;
        cr = (mix >>> 16) & 255; cg = (mix >>> 8) & 255; cb = mix & 255;
      }
      const sa = (ca / 255) * ga;
      if (sa <= 0) continue;
      drawn++;
      const i = dRow + x;
      const inv = 1 - sa, dst = px[i]!;
      const rr = sEr[cr]! * sa + er[(dst >>> 16) & 255]! * inv;
      const gg = sEg[cg]! * sa + eg[(dst >>> 8) & 255]! * inv;
      const bb = sEb[cb]! * sa + eb[dst & 255]! * inv;
      px[i] = cutFloor
        ? (0xff000000 | ((rr | 0) << 16) | ((gg | 0) << 8) | (bb | 0)) >>> 0
        : (0xff000000 | (Math.round(rr) << 16) | (Math.round(gg) << 8) | Math.round(bb)) >>> 0;
    }
  }
  return drawn;
}

function blitRotBilinearAdd(): number {
  const { px, spx, w, srcW, sAlpha, minX, maxX, minY, maxY, ia, ib, ic, id, shiftX, oty, sx, sy, sxEnd, syEnd, x1, y1, ga, tinted } = bCtx;
  let drawn = 0;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5 - oty, ibpy = ib * py, idpy = id * py;
    if (!computeRotSpan(ia, ibpy, ic, idpy, sx, sxEnd, sy, syEnd, shiftX, minX, maxX)) continue;
    const dRow = y * w;
    for (let x = rotLo, hi = rotHi; x <= hi; x++) {
      const qx = x - shiftX;
      const bu = ia * qx + ibpy - 0.5, bv = ic * qx + idpy - 0.5;
      const fx0 = Math.floor(bu), fy0 = Math.floor(bv);
      const xak = fx0 < sx ? sx : fx0 > x1 ? x1 : fx0;
      const xbk = fx0 + 1 < sx ? sx : fx0 + 1 > x1 ? x1 : fx0 + 1;
      const ra = (fy0 < sy ? sy : fy0 > y1 ? y1 : fy0) * srcW;
      const rb = (fy0 + 1 < sy ? sy : fy0 + 1 > y1 ? y1 : fy0 + 1) * srcW;
      const c00 = spx[ra + xak]!, c10 = spx[ra + xbk]!, c01 = spx[rb + xak]!, c11 = spx[rb + xbk]!;
      if (sAlpha && ((c00 | c10 | c01 | c11) >>> 24) === 0) continue;
      const col = c00 === c10 && c00 === c01 && c00 === c11 ? c00 : lerp4Fast(c00, c10, c01, c11, bu - fx0, bv - fy0, sAlpha);
      const aByte = sAlpha ? col >>> 24 : 255;
      if (aByte === 0) continue;
      const sa = (aByte / 255) * ga;
      if (sa <= 0) continue;
      drawn++;
      px[dRow + x] = blendAdd(px[dRow + x]!, col, sa, tinted);
    }
  }
  return drawn;
}

function blitRotFallback(r: Raster, src: Canvas, bilinear: boolean, direct: boolean, tint: number | null) {
  const { minX, maxX, minY, maxY, ia, ib, ic, id, shiftX, oty, sx, sy, sxEnd, syEnd, x1, y1, er, eg, eb, ga } = bCtx;
  const cv = r.cv, px = cv.px, w = cv.w, owner = cv.owner, paints = cv.paints, drawNo = cv.drawNo;
  const spx = src.px, sAlpha = src.hasAlpha, srcW = src.w;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5 - oty, ibpy = ib * py, idpy = id * py;
    if (!computeRotSpan(ia, ibpy, ic, idpy, sx, sxEnd, sy, syEnd, shiftX, minX, maxX)) continue;
    for (let x = rotLo, hi = rotHi; x <= hi; x++) {
      const qx = x - shiftX;
      const u = ia * qx + ibpy, v = ic * qx + idpy;
      let col = bilinear ? sampleBilinear(src, u - 0.5, v - 0.5, sx, sy, x1, y1) : spx[(v | 0) * srcW + (u | 0)]!;
      if (!sAlpha) col = (col | 0xff000000) >>> 0;
      if (col >>> 24 === 0) continue;
      if (direct && col >>> 24 === 255) {
        const i = y * w + x;
        r.pixels++;
        if (owner) { paints![i]!++; owner[i] = drawNo; }
        px[i] = (0xff000000 | (er[(col >>> 16) & 255]! << 16) | (eg[(col >>> 8) & 255]! << 8) | eb[col & 255]!) >>> 0;
        cv.version++;
      } else r.plot(x, y, tint === null ? col : shadeColor(col, tint), ga);
    }
  }
}

function blendOver(dst: number, col: number, sa: number, sEr: Uint8Array, sEg: Uint8Array, sEb: Uint8Array, er: Uint8Array, eg: Uint8Array, eb: Uint8Array, cutFloor: boolean): number {
  const inv = 1 - sa;
  const rr = sEr[(col >>> 16) & 255]! * sa + er[(dst >>> 16) & 255]! * inv;
  const gg = sEg[(col >>> 8) & 255]! * sa + eg[(dst >>> 8) & 255]! * inv;
  const bb = sEb[col & 255]! * sa + eb[dst & 255]! * inv;
  return cutFloor
    ? (0xff000000 | ((rr | 0) << 16) | ((gg | 0) << 8) | (bb | 0)) >>> 0
    : (0xff000000 | (Math.round(rr) << 16) | (Math.round(gg) << 8) | Math.round(bb)) >>> 0;
}

function blendAdd(dst: number, col: number, sa: number, tinted: boolean): number {
  const sr = tinted ? TINT_R[(col >>> 16) & 255]! : (col >>> 16) & 255;
  const sg = tinted ? TINT_G[(col >>> 8) & 255]! : (col >>> 8) & 255;
  const sb = tinted ? TINT_B[col & 255]! : col & 255;
  let rr = sr * sa + ((dst >>> 16) & 255); if (rr > 255) rr = 255;
  let gg = sg * sa + ((dst >>> 8) & 255); if (gg > 255) gg = 255;
  let bb = sb * sa + (dst & 255); if (bb > 255) bb = 255;
  return (0xff000000 | (Math.round(rr) << 16) | (Math.round(gg) << 8) | Math.round(bb)) >>> 0;
}

function sampleBilinear(s: Canvas, u: number, v: number, x0: number, y0: number, x1: number, y1: number): number {
  const fx = Math.floor(u), fy = Math.floor(v);
  const xa = fx < x0 ? x0 : fx > x1 ? x1 : fx;
  const xb = fx + 1 < x0 ? x0 : fx + 1 > x1 ? x1 : fx + 1;
  const ra = (fy < y0 ? y0 : fy > y1 ? y1 : fy) * s.w;
  const rb = (fy + 1 < y0 ? y0 : fy + 1 > y1 ? y1 : fy + 1) * s.w;
  return lerp4(s.px[ra + xa]!, s.px[ra + xb]!, s.px[rb + xa]!, s.px[rb + xb]!, u - fx, v - fy);
}

// Texels count by their alpha, so a clear one lends no colour: Garmin's simulator draws no dark rim round a cut-out.
function lerpCut(c00: number, c10: number, c01: number, c11: number, tx: number, ty: number): number {
  const ix = 1 - tx, iy = 1 - ty;
  const w00 = (c00 >>> 24) * ix * iy, w10 = (c10 >>> 24) * tx * iy, w01 = (c01 >>> 24) * ix * ty, w11 = (c11 >>> 24) * tx * ty;
  const alpha = w00 + w10 + w01 + w11;
  const a = Math.round(alpha);
  if (a === 0) return 0;
  const b = Math.round(((c00 & 255) * w00 + (c10 & 255) * w10 + (c01 & 255) * w01 + (c11 & 255) * w11) / alpha);
  const g = Math.round((((c00 >>> 8) & 255) * w00 + ((c10 >>> 8) & 255) * w10 + ((c01 >>> 8) & 255) * w01 + ((c11 >>> 8) & 255) * w11) / alpha);
  const r = Math.round((((c00 >>> 16) & 255) * w00 + ((c10 >>> 16) & 255) * w10 + ((c01 >>> 16) & 255) * w01 + ((c11 >>> 16) & 255) * w11) / alpha);
  return ((a << 24) | (r << 16) | (g << 8) | b) >>> 0;
}

function lerp4Fast(c00: number, c10: number, c01: number, c11: number, tx: number, ty: number, sAlpha: boolean): number {
  if (sAlpha && ((c00 & c10 & c01 & c11) >>> 24) !== 255) return lerpCut(c00, c10, c01, c11, tx, ty);
  const ix = 1 - tx, iy = 1 - ty;
  const b = Math.round(((c00 & 255) * ix + (c10 & 255) * tx) * iy + ((c01 & 255) * ix + (c11 & 255) * tx) * ty);
  const g = Math.round((((c00 >>> 8) & 255) * ix + ((c10 >>> 8) & 255) * tx) * iy + (((c01 >>> 8) & 255) * ix + ((c11 >>> 8) & 255) * tx) * ty);
  const r = Math.round((((c00 >>> 16) & 255) * ix + ((c10 >>> 16) & 255) * tx) * iy + (((c01 >>> 16) & 255) * ix + ((c11 >>> 16) & 255) * tx) * ty);
  return (0xff000000 | (r << 16) | (g << 8) | b) >>> 0;
}

function lerp4(c00: number, c10: number, c01: number, c11: number, tx: number, ty: number): number {
  if (c00 === c10 && c00 === c01 && c00 === c11) return c00 >>> 0;
  return lerp4Fast(c00, c10, c01, c11, tx, ty, true);
}
