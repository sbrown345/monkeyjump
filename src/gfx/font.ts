// Text rendering with the TTF files the Connect IQ SDK installs. Font sizes
// come from the device's simulator.json (points at the device ppi).

import { parse as parseTtf } from "opentype.js";
import { Canvas, type Argb } from "./canvas.ts";
import { CftFont } from "./cft.ts";
import { BLEND, type Contour, EXPAND, IDENTITY, Raster, SCREEN_WHITE } from "./raster.ts";

export interface FontSpec {
  file: string;
  emPx: number;
  missingIsSpace?: boolean; // a letter the font lacks takes a space's width, not the font's empty box
  // The line metrics of the font this file stands in for.
  ascent?: number;
  descent?: number;
}

interface Glyph {
  mask: Canvas | null;
  alpha: Uint8Array | null;
  w: number;
  h: number;
  ox: number; // offset of mask from pen position (x) and baseline (y)
  oy: number;
  adv: number;
  contours: Contour[]; // around the pen position on the baseline
}

const fontCache = new Map<string, any>();
const cftCache = new Map<string, CftFont>();

function loadTtf(file: string): any {
  let f = fontCache.get(file);
  if (!f) {
    const buf = require("node:fs").readFileSync(file);
    f = parseTtf(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    fontCache.set(file, f);
  }
  return f;
}

function loadCft({ file, missingIsSpace }: FontSpec): CftFont {
  const key = `${file} ${!!missingIsSpace}`;
  let f = cftCache.get(key);
  if (!f) {
    f = new CftFont(file, missingIsSpace);
    cftCache.set(key, f);
  }
  return f;
}

export interface BitmapGlyph {
  w: number;
  h: number;
  bpp: 1 | 2 | 4;
  stride: number;
  pixels: Uint8Array;
}

export interface BitmapFontLike {
  readonly height: number;
  readonly ascent: number;
  readonly descent: number;
  has(cp: number): boolean;
  glyphWidth(cp: number): number;
  glyph(cp: number): BitmapGlyph;
}

export const RESOURCE_FONT = "prg-font:";
const FONT_UNITS_PER_PX = 64;
const RADIANS = Math.PI / 180;

export function emOfLineHeight(file: string, height: number): number {
  const { unitsPerEm, tables: { hhea } } = loadTtf(file);
  return (Math.trunc(height) * unitsPerEm) / (hhea.ascender - hhea.descender);
}

export class Font {
  font: any = null;
  cft: BitmapFontLike | null = null;
  scale = 1;
  private em = 1; // letters are drawn at a whole size, lines are as tall as the exact one
  antiAliased = false;
  ascent: number;
  descent: number;
  height: number;
  private glyphs = new Map<number, Glyph>();
  constructor(public spec: FontSpec, bitmap?: BitmapFontLike) {
    if (bitmap) {
      this.cft = bitmap;
      this.ascent = bitmap.ascent;
      this.descent = bitmap.descent;
      this.height = bitmap.height;
    } else if (spec.file.endsWith(".cft")) {
      this.cft = loadCft(spec);
      this.ascent = this.cft.ascent;
      this.descent = this.cft.descent;
      this.height = this.cft.height;
    } else {
      this.font = loadTtf(spec.file);
      const { unitsPerEm, tables: { hhea } } = this.font;
      const isStandIn = spec.ascent !== undefined;
      this.em = isStandIn ? spec.emPx : Math.max(1, Math.round(spec.emPx));
      this.scale = this.em / unitsPerEm;
      const px = (units: number) => Math.round((units * spec.emPx) / unitsPerEm);
      this.ascent = spec.ascent ?? px(hhea.ascender);
      this.descent = spec.descent ?? px(hhea.ascender - hhea.descender) - this.ascent;
      this.height = this.ascent + this.descent;
    }
  }

  get isResource(): boolean {
    return this.spec.file.startsWith(RESOURCE_FONT);
  }

  get isBitmap(): boolean {
    return this.cft !== null;
  }

  glyph(cp: number): Glyph {
    let g = this.glyphs.get(cp);
    if (g) return g;
    const og = this.font.charToGlyph(String.fromCodePoint(cp));
    // The fenix 9 Pro gives every letter a whole-pixel width (9 fonts, facts.fonts).
    const adv = Math.round(Math.round((og.advanceWidth ?? 0) * this.scale * FONT_UNITS_PER_PX) / FONT_UNITS_PER_PX);
    const path = og.getPath(0, 0, this.em);
    const contours = flatten(path.commands);
    let mask: Canvas | null = null;
    let alpha: Uint8Array | null = null;
    let ox = 0, oy = 0, w = 0, h = 0;
    if (contours.length) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const c of contours)
        for (let i = 0; i < c.length; i += 2) {
          minX = Math.min(minX, c[i]!);
          maxX = Math.max(maxX, c[i]!);
          minY = Math.min(minY, c[i + 1]!);
          maxY = Math.max(maxY, c[i + 1]!);
        }
      ox = Math.floor(minX);
      oy = Math.floor(minY);
      w = Math.ceil(maxX) - ox + 1;
      h = Math.ceil(maxY) - oy + 1;
      mask = new Canvas(w, h, true);
      const r = new Raster(mask);
      r.fill(
        contours.map((c) => c.map((v, i) => (i % 2 ? v - oy : v - ox))),
        { color: 0xffffffff },
        true,
        "non-zero",
      );
      alpha = new Uint8Array(w * h);
      const mpx = mask.px;
      for (let i = 0; i < mpx.length; i++) alpha[i] = mpx[i]! >>> 24;
    }
    g = { mask, alpha, w, h, ox, oy, adv, contours };
    this.glyphs.set(cp, g);
    return g;
  }

  width(text: string): number {
    if (this.cft) {
      let w = 0;
      for (const ch of text) w += this.cft.glyphWidth(ch.codePointAt(0)!);
      return w;
    }
    if (text === "") return 0;
    let w = Math.max(0, -this.glyph(text.codePointAt(0)!).ox);
    for (const ch of text) w += this.glyph(ch.codePointAt(0)!).adv;
    return w;
  }

  draw(r: Raster, penX: number, topY: number, text: string, color: Argb) {
    if (r.cv.repeatsDraws) r.repeat((far, by) => this.draw(far, penX + by, topY + by, text, color));
    if (this.cft) {
      this.drawCft(r, penX, topY, text, color);
      return;
    }
    const lines = text.split("\n");
    const cv = r.cv, q = r.quant, cl = r.clip;
    const fast = r.blend === BLEND.SOURCE_OVER && !cv.hasAlpha && !cv.owner && (color >>> 24) === 255;
    let shown = color;
    if (fast && !r.copying && q && q[0] === 5 && q[1] === 6 && q[2] === 5 && (shown & 0xffffff) === 0xffffff) {
      shown = ((shown & 0xff000000) | SCREEN_WHITE) >>> 0;
    }
    const er = q ? EXPAND[q[0]]! : IDENTITY, eg = q ? EXPAND[q[1]]! : IDENTITY, eb = q ? EXPAND[q[2]]! : IDENTITY;
    const sR = er[(shown >>> 16) & 255]!, sG = eg[(shown >>> 8) & 255]!, sB = eb[shown & 255]!;
    const solidPx = (0xff000000 | (sR << 16) | (sG << 8) | sB) >>> 0;
    const cutFloor = !!(q && q[0] > 2);
    const px = cv.px, cw = cv.w;
    let ly = topY;
    for (const line of lines) {
      let pen = penX;
      const base = ly + this.ascent;
      for (const ch of line) {
        const g = this.glyph(ch.codePointAt(0)!);
        const alpha = g.alpha;
        if (alpha) {
          const gx = Math.round(pen) + g.ox, gy = Math.round(base) + g.oy;
          const j0 = Math.max(0, cl.y0 - gy), j1 = Math.min(g.h, cl.yEnd - gy);
          const i0 = Math.max(0, cl.x0 - gx), i1 = Math.min(g.w, cl.xEnd - gx);
          if (j0 < j1 && i0 < i1) {
            if (fast) {
              let drawn = 0;
              for (let j = j0; j < j1; j++) {
                const mRow = j * g.w, dRow = (gy + j) * cw + gx;
                for (let i = i0; i < i1; i++) {
                  const a = alpha[mRow + i]!;
                  if (a === 0) continue;
                  drawn++;
                  const di = dRow + i;
                  if (a === 255) px[di] = solidPx;
                  else {
                    const sa = a / 255, inv = 1 - sa, dst = px[di]!;
                    const rr = sR * sa + er[(dst >>> 16) & 255]! * inv;
                    const gg = sG * sa + eg[(dst >>> 8) & 255]! * inv;
                    const bb = sB * sa + eb[dst & 255]! * inv;
                    px[di] = cutFloor
                      ? (0xff000000 | ((rr | 0) << 16) | ((gg | 0) << 8) | (bb | 0)) >>> 0
                      : (0xff000000 | (Math.round(rr) << 16) | (Math.round(gg) << 8) | Math.round(bb)) >>> 0;
                  }
                }
              }
              if (drawn) { r.pixels += drawn; cv.version++; }
            } else {
              for (let j = j0; j < j1; j++) {
                const yy = gy + j, mRow = j * g.w;
                for (let i = i0; i < i1; i++) {
                  const a = alpha[mRow + i]!;
                  if (a) r.plot(gx + i, yy, color, a / 255);
                }
              }
            }
          }
        }
        pen += g.adv;
      }
      ly += this.height;
    }
  }

  // The fenix 9 Pro leaves a space for a line break in turned and curved text (firmware 8.26, MJ Turned Text).
  private turnedGlyphs(text: string): Glyph[] {
    return Array.from(text.replaceAll("\n", " "), (c) => this.glyph(c.codePointAt(0)!));
  }

  private get middleAboveBaseline(): number {
    return this.ascent - this.height / 2;
  }

  private fillTurned(r: Raster, g: Glyph, x: number, y: number, turn: number, color: Argb) {
    if (!g.contours.length) return;
    const cos = Math.cos(turn), sin = Math.sin(turn);
    const turned = g.contours.map((c) => {
      const out: number[] = [];
      for (let i = 0; i < c.length; i += 2) out.push(x + cos * c[i]! + sin * c[i + 1]!, y - sin * c[i]! + cos * c[i + 1]!);
      return out;
    });
    r.fill(turned, { color }, true, "non-zero");
  }

  // Unlike drawText, (x, y) is on the baseline. `before` is how much of the text comes before it, 0 to 1.
  drawAngled(r: Raster, x: number, y: number, text: string, before: number, centred: boolean, degrees: number, color: Argb) {
    const glyphs = this.turnedGlyphs(text), turn = Math.trunc(degrees) * RADIANS;
    const cos = Math.cos(turn), sin = Math.sin(turn), down = centred ? this.middleAboveBaseline : 0;
    let along = -before * glyphs.reduce((w, g) => w + g.adv, 0);
    for (const g of glyphs) {
      this.fillTurned(r, g, Math.trunc(x) + cos * along + sin * down, Math.trunc(y) - sin * along + cos * down, turn, color);
      along += g.adv;
    }
  }

  baselineRadius(radius: number, centred: boolean, clockwise: boolean): number {
    return Math.trunc(radius) + (centred ? (clockwise ? -1 : 1) * this.middleAboveBaseline : 0);
  }

  // Each letter starts on the circle and is turned as the circle is at the letter's middle.
  drawCurved(r: Raster, x: number, y: number, text: string, before: number, centred: boolean, degrees: number, radius: number, clockwise: boolean, color: Argb) {
    const baseline = this.baselineRadius(radius, centred, clockwise);
    if (baseline < 0) return;
    // The watch and Garmin's simulator draw a circle of no size as straight text, the same in both directions.
    if (baseline === 0) return this.drawAngled(r, x, y, text, before, false, Math.trunc(degrees) - 90, color);
    const glyphs = this.turnedGlyphs(text), way = clockwise ? -1 : 1;
    const span = (g: Glyph) => (way * g.adv) / baseline;
    const cx = Math.trunc(x) + 0.5, cy = Math.trunc(y) + 0.5;
    let at = Math.trunc(degrees) * RADIANS - before * glyphs.reduce((w, g) => w + span(g), 0);
    for (const g of glyphs) {
      this.fillTurned(r, g, cx + baseline * Math.cos(at), cy - baseline * Math.sin(at), at + span(g) / 2 + (way * Math.PI) / 2, color);
      at += span(g);
    }
  }

  private drawCft(r: Raster, penX: number, topY: number, text: string, color: Argb) {
    const cft = this.cft!;
    const cl = r.clip;
    const lines = text.split("\n");
    let ly = topY;
    for (const line of lines) {
      let pen = penX;
      for (const ch of line) {
        const g = cft.glyph(ch.codePointAt(0)!);
        if (g.w > 0) {
          const gx = Math.round(pen);
          const gy = Math.round(ly);
          const j0 = Math.max(0, cl.y0 - gy);
          const j1 = Math.min(g.h, cl.yEnd - gy);
          const i0 = Math.max(0, cl.x0 - gx);
          const i1 = Math.min(g.w, cl.xEnd - gx);
          if (g.bpp === 4) {
            for (let j = j0; j < j1; j++) {
              const yy = gy + j;
              const rowOff = j * g.stride;
              for (let i = i0; i < i1; i++) {
                const v = (g.pixels[rowOff + (i >> 1)]! >> ((i & 1) * 4)) & 15;
                if (v === 15) r.plot(gx + i, yy, color, 1);
                else if (v) r.plotLevel(gx + i, yy, color, v, 15);
              }
            }
          } else if (g.bpp === 2) {
            for (let j = j0; j < j1; j++) {
              const yy = gy + j;
              const rowOff = j * g.stride;
              for (let i = i0; i < i1; i++) {
                const v = (g.pixels[rowOff + (i >> 2)]! >> ((i & 3) * 2)) & 3;
                if (v === 3) r.plot(gx + i, yy, color, 1);
                else if (v) r.plotLevel(gx + i, yy, color, v, 3);
              }
            }
          } else {
            for (let j = j0; j < j1; j++) {
              const yy = gy + j;
              const rowOff = j * g.stride;
              for (let i = i0; i < i1; i++) {
                if ((g.pixels[rowOff + (i >> 3)]! >> (i & 7)) & 1) r.plot(gx + i, yy, color, 1);
              }
            }
          }
        }
        pen += g.w;
      }
      ly += this.height;
    }
  }
}

type Cmd = { type: string; x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number };

export function flatten(cmds: Cmd[]): number[][] {
  const out: number[][] = [];
  let cur: number[] = [];
  let px = 0, py = 0;
  for (const c of cmds) {
    if (c.type === "M") {
      if (cur.length > 4) out.push(cur);
      cur = [c.x!, c.y!];
      px = c.x!;
      py = c.y!;
    } else if (c.type === "L") {
      cur.push(c.x!, c.y!);
      px = c.x!;
      py = c.y!;
    } else if (c.type === "Q") {
      for (let i = 1; i <= 6; i++) {
        const t = i / 6, u = 1 - t;
        cur.push(u * u * px + 2 * u * t * c.x1! + t * t * c.x!, u * u * py + 2 * u * t * c.y1! + t * t * c.y!);
      }
      px = c.x!;
      py = c.y!;
    } else if (c.type === "C") {
      for (let i = 1; i <= 8; i++) {
        const t = i / 8, u = 1 - t;
        cur.push(
          u * u * u * px + 3 * u * u * t * c.x1! + 3 * u * t * t * c.x2! + t * t * t * c.x!,
          u * u * u * py + 3 * u * u * t * c.y1! + 3 * u * t * t * c.y2! + t * t * t * c.y!,
        );
      }
      px = c.x!;
      py = c.y!;
    } else if (c.type === "Z") {
      if (cur.length > 4) out.push(cur);
      cur = [];
    }
  }
  if (cur.length > 4) out.push(cur);
  return out;
}
