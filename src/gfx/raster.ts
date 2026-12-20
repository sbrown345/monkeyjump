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
      const [qsr, qsg, qsb, qdr, qdg, qdb] = q ? [expand(sr, q[0]), expand(sg, q[1]), expand(sb, q[2]), expand(dr, q[0]), expand(dg, q[1]), expand(db, q[2])] : [sr, sg, sb, dr, dg, db];
      r = (qsr * sa + qdr * da * (1 - sa)) / oa;
      g = (qsg * sa + qdg * da * (1 - sa)) / oa;
      b = (qsb * sa + qdb * da * (1 - sa)) / oa;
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
      const lost = 8 - q[c]!, s = expand((color >>> shift) & 255, q[c]!), d = (((dst >>> shift) & 255) >>> lost) << lost;
      out |= Math.floor((s * n + d * (m - n)) / m) << shift;
    }
    cv.px[i] = out >>> 0;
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
      if (cv.owner) for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this.mark(yy * cv.w + xx, true);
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
    for (let y = y0; y < y1; y++) {
      if (!aa) {
        xs.length = 0;
        crossings(contours, y + 0.5, xs);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const xa = Math.max(cl.x0, Math.ceil(xs[k]! - 0.5));
          const xb = Math.min(cl.xEnd, Math.ceil(xs[k + 1]! - 0.5));
          for (let x = xa; x < xb; x++) this.plot(x, y, this.paintAt(p, x, y, bx, by));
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
  if (!o.m) {
    const x0 = Math.max(cl.x0, Math.round(dx + Math.max(0, sx))), y0 = Math.max(cl.y0, Math.round(dy + Math.max(0, sy)));
    const x1 = Math.min(cl.xEnd, Math.round(dx + Math.min(src.w, sx + sw))), y1 = Math.min(cl.yEnd, Math.round(dy + Math.min(src.h, sy + sh)));
    const ox = Math.round(dx), oy = Math.round(dy);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const c = src.px[(y - oy) * src.w + (x - ox)]!;
        if (src.hasAlpha && c >>> 24 === 0) continue;
        r.plot(x, y, shade(src.hasAlpha ? c : (c | 0xff000000) >>> 0), ga);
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
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5 - dx - tx, py = y + 0.5 - dy - ty;
      const u = ia * px + ib * py, v = ic * px + id * py;
      if (u < sx || v < sy || u >= sx + sw || v >= sy + sh) continue;
      let col: number;
      if (o.bilinear) col = sampleBilinear(src, u - 0.5, v - 0.5, sx, sy, sx + sw - 1, sy + sh - 1);
      else col = src.px[(v | 0) * src.w + (u | 0)]!;
      if (!src.hasAlpha) col = (col | 0xff000000) >>> 0;
      if (col >>> 24 === 0) continue;
      r.plot(x, y, shade(col), ga);
    }
  }
}

function sampleBilinear(s: Canvas, u: number, v: number, x0: number, y0: number, x1: number, y1: number): number {
  const fx = Math.floor(u), fy = Math.floor(v);
  const tx = u - fx, ty = v - fy;
  const g = (x: number, y: number) => s.px[Math.min(y1, Math.max(y0, y)) * s.w + Math.min(x1, Math.max(x0, x))]!;
  const c00 = g(fx, fy), c10 = g(fx + 1, fy), c01 = g(fx, fy + 1), c11 = g(fx + 1, fy + 1);
  let out = 0;
  for (let sh = 0; sh < 32; sh += 8) {
    const ch = (c: number) => (c >>> sh) & 255;
    const top = ch(c00) * (1 - tx) + ch(c10) * tx;
    const bot = ch(c01) * (1 - tx) + ch(c11) * tx;
    out |= Math.round(top * (1 - ty) + bot * ty) << sh;
  }
  return out >>> 0;
}
