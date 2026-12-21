// Software rasteriser behind Graphics.Dc. Shapes become polygon contours,
// filled with an even-odd scanline filler.

import { Canvas, type Argb } from "./canvas.ts";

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

// The fenix 9 Pro shades an anti-aliased pixel by how many of these 8 points,
// in 64ths of the pixel, fall inside (MJ Probe f51d88cf3d, look page 20;
// tools/aacoverage.ts). It blends the colour cut to 565 with its high bits
// repeated over the screen's 565 pixel shifted up with zeros (look page 9).
const AA_SAMPLES = ([[44, 4], [12, 12], [60, 20], [4, 32], [32, 32], [32, 44], [52, 52], [20, 60]] as const).map(([x, y]) => [x / 64, y / 64] as const);
const AA_ROWS = [...new Set(AA_SAMPLES.map(([, y]) => y))];
// The fenix 9 Pro stores white drawn on the screen as 565 0xFFDF; white
// copied from a buffer stays 0xFFFF (look page 20, MJ Hold's swatches).
// Only a 565 panel is assumed to do this until another watch is measured.
const SCREEN_WHITE = 0xfffbff;

export class Raster {
  clip: Clip;
  blend = 0;
  // Dc.setBlendMode sets this, and only bitmap draws use it: fills blend
  // source-over in any mode (fenix 9 Pro look page 17; page 21 in Garmin's simulator).
  bitmapBlend = 0;
  copying = false;
  aa = false;
  quant: [number, number, number] | null = null;
  // Pixels touched since the counter was reset (feeds the cost model).
  pixels = 0;
  private hits: Int8Array;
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

  private mark(i: number, opaque: boolean) {
    const cv = this.cv;
    cv.paints![i]!++;
    if (opaque) cv.owner![i] = cv.drawNo;
    else cv.blended = true;
  }

  // Composite one pixel. `a` scales the paint's alpha (0..1).
  plot(x: number, y: number, color: number, a = 1) {
    if (!this.copying) color = this.onScreen(color);
    const cv = this.cv;
    const i = y * cv.w + x;
    let sa = ((color >>> 24) / 255) * a;
    if (sa <= 0 && this.blend !== BLEND.SOURCE) return;
    this.pixels++;
    if (cv.owner) this.mark(i, (sa >= 1 && this.blend === BLEND.SOURCE_OVER) || (this.blend === BLEND.SOURCE && a >= 1));
    const dst = cv.px[i]!;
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
      const q = this.quant;
      cv.px[i] = q ? (0xff000000 | (EXPAND[q[0]]![sr]! << 16) | (EXPAND[q[1]]![sg]! << 8) | EXPAND[q[2]]![sb]!) >>> 0 : (0xff000000 | (color & 0xffffff)) >>> 0;
      return;
    }
    const da = cv.hasAlpha ? (dst >>> 24) / 255 : 1;
    const dr = (dst >>> 16) & 255, dg = (dst >>> 8) & 255, db = dst & 255;
    let r: number, g: number, b: number, oa: number;
    if (this.blend === BLEND.MULTIPLY) {
      oa = sa * da;
      const k = cv.hasAlpha ? 1 / 255 : sa / 255;
      r = sr * dr * k;
      g = sg * dg * k;
      b = sb * db * k;
    } else if (this.blend === BLEND.ADDITIVE) {
      oa = Math.min(1, sa + da);
      r = Math.min(255, sr * sa + dr * da) / oa;
      g = Math.min(255, sg * sa + dg * da) / oa;
      b = Math.min(255, sb * sa + db * da) / oa;
    } else {
      oa = sa + da * (1 - sa);
      if (oa <= 0) {
        cv.px[i] = 0;
        return;
      }
      const q = this.quant;
      const er = q ? EXPAND[q[0]]! : IDENTITY, eg = q ? EXPAND[q[1]]! : IDENTITY, eb = q ? EXPAND[q[2]]! : IDENTITY;
      r = (er[sr]! * sa + er[dr]! * da * (1 - sa)) / oa;
      g = (eg[sg]! * sa + eg[dg]! * da * (1 - sa)) / oa;
      b = (eb[sb]! * sa + eb[db]! * da * (1 - sa)) / oa;
      const A = cv.hasAlpha ? Math.round(oa * 255) : 255, cut = q && q[0] > 2 ? Math.floor : Math.round;
      cv.px[i] = ((A << 24) | (cut(r) << 16) | (cut(g) << 8) | cut(b)) >>> 0;
      return;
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

  private plotCount(x: number, y: number, color: number, n: number) {
    color = this.onScreen(color);
    const q = this.quant;
    if (!q || this.blend !== BLEND.SOURCE_OVER || color >>> 24 !== 255) {
      this.plot(x, y, color, n / AA_SAMPLES.length);
      return;
    }
    this.pixels++;
    const cv = this.cv, i = y * cv.w + x, dst = cv.px[i]!, m = AA_SAMPLES.length;
    if (cv.owner) this.mark(i, n >= m);
    let out = 0xff000000;
    for (let c = 0, shift = 16; c < 3; c++, shift -= 8) {
      const lost = 8 - q[c]!, s = EXPAND[q[c]!]![(color >>> shift) & 255]!, d = (((dst >>> shift) & 255) >>> lost) << lost;
      out |= Math.floor((s * n + d * (m - n)) / m) << shift;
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
    const owner = cv.owner;
    if (!owner) return;
    const paints = cv.paints!, drawNo = cv.drawNo;
    for (let i = start; i < end; i++) {
      paints[i]!++;
      owner[i] = drawNo;
    }
  }

  private texturedSpan(p: Paint, y: number, xa: number, xb: number, bx: number, by: number) {
    const cv = this.cv, q = this.quant, owner = cv.owner, paints = cv.paints, drawNo = cv.drawNo;
    const er = q ? EXPAND[q[0]]! : IDENTITY, eg = q ? EXPAND[q[1]]! : IDENTITY, eb = q ? EXPAND[q[2]]! : IDENTITY;
    for (let x = xa, i = y * cv.w + xa; x < xb; x++, i++) {
      const c = this.paintAt(p, x, y, bx, by);
      const shown = this.copying ? c : this.onScreen(c);
      if (shown >>> 24 !== 255) {
        this.plot(x, y, c);
        continue;
      }
      this.pixels++;
      if (owner) {
        paints![i]!++;
        owner[i] = drawNo;
      }
      cv.px[i] = (0xff000000 | (er[(shown >>> 16) & 255]! << 16) | (eg[(shown >>> 8) & 255]! << 8) | eb[shown & 255]!) >>> 0;
    }
  }

  private paintAt(p: Paint, x: number, y: number, bx: number, by: number): number {
    if (!p.tex) return p.color;
    const t = p.tex;
    const w = t.bmp.w, h = t.bmp.h;
    let u = (x - bx - t.ox) % w;
    let v = (y - by - t.oy) % h;
    if (u < 0) u += w;
    if (v < 0) v += h;
    return t.bmp.px[(v | 0) * w + (u | 0)]!;
  }

  fillRect(x: number, y: number, w: number, h: number, p: Paint) {
    const c = this.clip;
    const x0 = Math.max(c.x0, Math.round(x)), y0 = Math.max(c.y0, Math.round(y));
    const x1 = Math.min(c.xEnd, Math.round(x + w)), y1 = Math.min(c.yEnd, Math.round(y + h));
    if (x1 <= x0 || y1 <= y0) return;
    if (!p.tex) p = { color: this.onScreen(p.color) };
    const opaque = !p.tex && p.color >>> 24 === 255 && this.blend !== BLEND.MULTIPLY && this.blend !== BLEND.ADDITIVE;
    if (opaque) {
      const cv = this.cv;
      const col = (cv.hasAlpha ? p.color : 0xff000000 | p.color) >>> 0;
      for (let yy = y0; yy < y1; yy++) cv.px.fill(col, yy * cv.w + x0, yy * cv.w + x1);
      const owner = cv.owner, paints = cv.paints!, drawNo = cv.drawNo;
      if (owner) for (let yy = y0; yy < y1; yy++) for (let i = yy * cv.w + x0, end = yy * cv.w + x1; i < end; i++) {
        paints[i]!++;
        owner[i] = drawNo;
      }
      this.pixels += (x1 - x0) * (y1 - y0);
      return;
    }
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this.plot(xx, yy, this.paintAt(p, xx, yy, x0, y0));
  }

  fill(contours: Contour[], p: Paint, aa = this.aa) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of contours) {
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
    const bx = Math.floor(minX), by = Math.floor(minY);
    const xs: number[] = [];
    const hits = this.hits;
    const span = this.solidSpan(p);
    for (let y = y0; y < y1; y++) {
      if (!aa) {
        xs.length = 0;
        crossings(contours, y + 0.5, xs);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const xa = Math.max(cl.x0, Math.ceil(xs[k]! - 0.5));
          const xb = Math.min(cl.xEnd, Math.ceil(xs[k + 1]! - 0.5));
          if (span !== null) this.paintSpan(y, xa, xb, span);
          else if (p.tex && this.blend === BLEND.SOURCE_OVER) this.texturedSpan(p, y, xa, xb, bx, by);
          else for (let x = xa; x < xb; x++) this.plot(x, y, this.paintAt(p, x, y, bx, by));
        }
        continue;
      }
      let lo = Infinity, hi = -Infinity;
      for (const sy of AA_ROWS) {
        xs.length = 0;
        crossings(contours, y + sy, xs);
        for (const [sx, sy2] of AA_SAMPLES) {
          if (sy2 !== sy) continue;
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
      let n = 0;
      for (let x = lo; x < hi; x++) {
        n += hits[x]!;
        hits[x] = 0;
        if (n > 0) this.plotCount(x, y, this.paintAt(p, x, y, bx, by), n);
      }
      hits[hi] = 0;
    }
  }
}

const IDENTITY = Uint8Array.from({ length: 256 }, (_, v) => v);
const EXPAND = Array.from({ length: 9 }, (_, bits) => (bits ? Uint8Array.from({ length: 256 }, (_, v) => expand(v, bits)) : IDENTITY));

function expand(v: number, bits: number) {
  const t = bits <= 2 ? Math.round((v * ((1 << bits) - 1)) / 255) : v >>> (8 - bits);
  let out = 0;
  for (let shift = 8 - bits; shift > -bits; shift -= bits) out |= shift >= 0 ? t << shift : t >>> -shift;
  return out & 255;
}

function crossings(contours: Contour[], y: number, out: number[]) {
  for (const c of contours) {
    const n = c.length;
    for (let i = 0; i < n; i += 2) {
      const x0 = c[i]!, y0 = c[i + 1]!;
      const j = i + 2 < n ? i + 2 : 0;
      const x1 = c[j]!, y1 = c[j + 1]!;
      if (y0 <= y ? y1 > y : y1 <= y) out.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
    }
  }
  out.sort((a, b) => a - b);
}

export function ellipse(cx: number, cy: number, rx: number, ry: number): Contour {
  const n = Math.max(16, Math.min(256, Math.ceil(Math.max(rx, ry) * 1.2)));
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    out.push(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry);
  }
  return out;
}

export function ring(cx: number, cy: number, r: number, w: number): Contour[] {
  const ro = r + w / 2, ri = Math.max(0, r - w / 2);
  const out = [ellipse(cx, cy, ro, ro)];
  if (ri > 0) out.push(ellipse(cx, cy, ri, ri));
  return out;
}

// Thick line as a quad (butt ends).
export function thickLine(x0: number, y0: number, x1: number, y1: number, w: number): Contour {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (w / 2), ny = (dx / len) * (w / 2);
  return [x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny];
}

// Arc band between angles (degrees, counter-clockwise from 3 o'clock).
export function arcBand(cx: number, cy: number, r: number, w: number, a0: number, a1: number, clockwise: boolean): Contour {
  let start = a0, end = a1;
  if (clockwise) [start, end] = [a1, a0];
  while (end <= start) end += 360;
  const sweep = end - start;
  const ro = r + w / 2, ri = Math.max(0, r - w / 2);
  const n = Math.max(4, Math.ceil((sweep / 360) * Math.max(24, ro * 1.2)));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = ((start + (sweep * i) / n) * Math.PI) / 180;
    out.push(cx + Math.cos(t) * ro, cy - Math.sin(t) * ro);
  }
  for (let i = n; i >= 0; i--) {
    const t = ((start + (sweep * i) / n) * Math.PI) / 180;
    out.push(cx + Math.cos(t) * ri, cy - Math.sin(t) * ri);
  }
  return out;
}

export function roundRect(x: number, y: number, w: number, h: number, r: number): Contour {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (r === 0) return [x, y, x + w, y, x + w, y + h, x, y + h];
  const out: number[] = [];
  const seg = Math.max(4, Math.ceil(r / 2));
  const corner = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= seg; i++) {
      const t = ((a0 + (90 * i) / seg) * Math.PI) / 180;
      out.push(cx + Math.cos(t) * r, cy + Math.sin(t) * r);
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
  const fill = r.blend;
  r.blend = o.ignoreBlend ? 0 : r.bitmapBlend;
  r.copying = true;
  blitPixels(r, src, dx, dy, o);
  r.copying = false;
  r.blend = fill;
}

function blitPixels(r: Raster, src: Canvas, dx: number, dy: number, o: BlitOpts) {
  const sx = o.sx ?? 0, sy = o.sy ?? 0;
  const sw = o.sw ?? src.w - sx, sh = o.sh ?? src.h - sy;
  const cl = r.clip;
  const tint = o.tint ?? null;
  const ga = o.alpha ?? 1;
  const shade = (c: number) => {
    if (tint === null) return c;
    const tr = (tint >>> 16) & 255, tg = (tint >>> 8) & 255, tb = tint & 255;
    return (
      ((c & 0xff000000) |
        ((((((c >>> 16) & 255) * tr) / 255) | 0) << 16) |
        ((((((c >>> 8) & 255) * tg) / 255) | 0) << 8) |
        ((((c & 255) * tb) / 255) | 0)) >>>
      0
    );
  };
  const cv = r.cv, q = r.quant, owner = cv.owner, paints = cv.paints, drawNo = cv.drawNo, w = cv.w;
  const er = q ? EXPAND[q[0]]! : IDENTITY, eg = q ? EXPAND[q[1]]! : IDENTITY, eb = q ? EXPAND[q[2]]! : IDENTITY;
  const direct = r.blend === BLEND.SOURCE_OVER && ga >= 1 && tint === null;
  const px = cv.px;
  if (!o.m) {
    const x0 = Math.max(cl.x0, Math.round(dx + Math.max(0, sx))), y0 = Math.max(cl.y0, Math.round(dy + Math.max(0, sy)));
    const x1 = Math.min(cl.xEnd, Math.round(dx + Math.min(src.w, sx + sw))), y1 = Math.min(cl.yEnd, Math.round(dy + Math.min(src.h, sy + sh)));
    const ox = Math.round(dx), oy = Math.round(dy);
    const spx = src.px, sAlpha = src.hasAlpha;
    for (let y = y0; y < y1; y++) {
      const row = (y - oy) * src.w - ox;
      for (let x = x0; x < x1; x++) {
        let c = spx[row + x]!;
        if (sAlpha) {
          if (c >>> 24 === 0) continue;
        } else c = (c | 0xff000000) >>> 0;
        if (direct && c >>> 24 === 255) {
          const i = y * w + x;
          r.pixels++;
          if (owner) {
            paints![i]!++;
            owner[i] = drawNo;
          }
          px[i] = (0xff000000 | (er[(c >>> 16) & 255]! << 16) | (eg[(c >>> 8) & 255]! << 8) | eb[c & 255]!) >>> 0;
        } else r.plot(x, y, shade(c), ga);
      }
    }
    return;
  }
  const [a, b, c, d, tx, ty] = o.m;
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-9) return;
  const ia = d / det, ib = -b / det, ic = -c / det, id = a / det;
  const pts = [
    [sx, sy],
    [sx + sw, sy],
    [sx, sy + sh],
    [sx + sw, sy + sh],
  ].map(([u, v]) => [a * u! + b * v! + tx + dx, c * u! + d * v! + ty + dy]);
  const minX = Math.max(cl.x0, Math.floor(Math.min(...pts.map((p) => p[0]!))));
  const maxX = Math.min(cl.xEnd - 1, Math.ceil(Math.max(...pts.map((p) => p[0]!))));
  const minY = Math.max(cl.y0, Math.floor(Math.min(...pts.map((p) => p[1]!))));
  const maxY = Math.min(cl.yEnd - 1, Math.ceil(Math.max(...pts.map((p) => p[1]!))));
  const bilinear = !!o.bilinear, spx = src.px, sAlpha = src.hasAlpha;
  if (b === 0 && c === 0) {
    const n = maxX - minX + 1;
    if (n <= 0) return;
    const us = new Float64Array(n), xa = new Int32Array(n), xb = new Int32Array(n), fx = new Float64Array(n);
    const x1 = sx + sw - 1, y1 = sy + sh - 1;
    for (let k = 0; k < n; k++) {
      const u = (us[k] = ia * (minX + k + 0.5 - dx - tx)), bu = u - 0.5, f = Math.floor(bu);
      fx[k] = bu - f;
      xa[k] = Math.min(x1, Math.max(sx, f));
      xb[k] = Math.min(x1, Math.max(sx, f + 1));
    }
    for (let y = minY; y <= maxY; y++) {
      const v = id * (y + 0.5 - dy - ty);
      if (v < sy || v >= sy + sh) continue;
      const row = (v | 0) * src.w;
      const bv = v - 0.5, fy = Math.floor(bv), fv = bv - fy;
      const ra = Math.min(y1, Math.max(sy, fy)) * src.w, rb = Math.min(y1, Math.max(sy, fy + 1)) * src.w;
      for (let k = 0; k < n; k++) {
        const u = us[k]!;
        if (u < sx || u >= sx + sw) continue;
        let col = bilinear ? lerp4(spx[ra + xa[k]!]!, spx[ra + xb[k]!]!, spx[rb + xa[k]!]!, spx[rb + xb[k]!]!, fx[k]!, fv) : spx[row + (u | 0)]!;
        if (!sAlpha) col = (col | 0xff000000) >>> 0;
        if (col >>> 24 === 0) continue;
        const x = minX + k;
        if (direct && col >>> 24 === 255) {
          const i = y * w + x;
          r.pixels++;
          if (owner) {
            paints![i]!++;
            owner[i] = drawNo;
          }
          px[i] = (0xff000000 | (er[(col >>> 16) & 255]! << 16) | (eg[(col >>> 8) & 255]! << 8) | eb[col & 255]!) >>> 0;
        } else r.plot(x, y, shade(col), ga);
      }
    }
    return;
  }
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5 - dy - ty;
    const [ulo, uhi] = columnsMaybeInside(ia, ib * py, sx, sx + sw, dx + tx - 0.5, minX, maxX);
    const [lo, hi] = columnsMaybeInside(ic, id * py, sy, sy + sh, dx + tx - 0.5, ulo, uhi);
    for (let x = lo; x <= hi; x++) {
      const qx = x + 0.5 - dx - tx;
      const u = ia * qx + ib * py, v = ic * qx + id * py;
      if (u < sx || v < sy || u >= sx + sw || v >= sy + sh) continue;
      let col: number;
      if (bilinear) col = sampleBilinear(src, u - 0.5, v - 0.5, sx, sy, sx + sw - 1, sy + sh - 1);
      else col = spx[(v | 0) * src.w + (u | 0)]!;
      if (!sAlpha) col = (col | 0xff000000) >>> 0;
      if (col >>> 24 === 0) continue;
      if (direct && col >>> 24 === 255) {
        const i = y * w + x;
        r.pixels++;
        if (owner) {
          paints![i]!++;
          owner[i] = drawNo;
        }
        px[i] = (0xff000000 | (er[(col >>> 16) & 255]! << 16) | (eg[(col >>> 8) & 255]! << 8) | eb[col & 255]!) >>> 0;
      } else r.plot(x, y, shade(col), ga);
    }
  }
}

function columnsMaybeInside(k: number, base: number, min: number, max: number, shift: number, lo: number, hi: number): [number, number] {
  if (Math.abs(k) < 1e-9) return [lo, hi];
  const a = (min - base) / k + shift, b = (max - base) / k + shift;
  return [Math.max(lo, Math.floor(Math.min(a, b)) - 1), Math.min(hi, Math.ceil(Math.max(a, b)) + 1)];
}

function sampleBilinear(s: Canvas, u: number, v: number, x0: number, y0: number, x1: number, y1: number): number {
  const fx = Math.floor(u), fy = Math.floor(v);
  const xa = Math.min(x1, Math.max(x0, fx)), xb = Math.min(x1, Math.max(x0, fx + 1));
  const ra = Math.min(y1, Math.max(y0, fy)) * s.w, rb = Math.min(y1, Math.max(y0, fy + 1)) * s.w;
  return lerp4(s.px[ra + xa]!, s.px[ra + xb]!, s.px[rb + xa]!, s.px[rb + xb]!, u - fx, v - fy);
}

function lerp4(c00: number, c10: number, c01: number, c11: number, tx: number, ty: number): number {
  if (c00 === c10 && c00 === c01 && c00 === c11) return c00 >>> 0;
  let out = 0;
  for (let sh = 0; sh < 32; sh += 8) {
    const top = ((c00 >>> sh) & 255) * (1 - tx) + ((c10 >>> sh) & 255) * tx;
    const bot = ((c01 >>> sh) & 255) * (1 - tx) + ((c11 >>> sh) & 255) * tx;
    out |= Math.round(top * (1 - ty) + bot * ty) << sh;
  }
  return out >>> 0;
}
