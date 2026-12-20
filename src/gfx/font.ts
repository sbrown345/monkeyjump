// Text rendering with the TTF files the Connect IQ SDK installs. Font sizes
// come from the device's simulator.json (points at the device ppi).

import opentype from "opentype.js";
import { Canvas, type Argb } from "./canvas.ts";
import { CftFont } from "./cft.ts";
import { Raster } from "./raster.ts";

export interface FontSpec {
  file: string;
  emPx: number;
}

interface Glyph {
  mask: Canvas | null;
  ox: number; // offset of mask from pen position (x) and baseline (y)
  oy: number;
  adv: number;
}

const fontCache = new Map<string, any>();
const cftCache = new Map<string, CftFont>();

function loadTtf(file: string): any {
  let f = fontCache.get(file);
  if (!f) {
    const buf = require("node:fs").readFileSync(file);
    f = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    fontCache.set(file, f);
  }
  return f;
}

function loadCft(file: string): CftFont {
  let f = cftCache.get(file);
  if (!f) {
    f = new CftFont(file);
    cftCache.set(file, f);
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
  glyphWidth(cp: number): number;
  glyph(cp: number): BitmapGlyph;
}

export class Font {
  font: any = null;
  cft: BitmapFontLike | null = null;
  scale = 1;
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
      this.cft = loadCft(spec.file);
      this.ascent = this.cft.ascent;
      this.descent = this.cft.descent;
      this.height = this.cft.height;
    } else {
      this.font = loadTtf(spec.file);
      this.scale = spec.emPx / this.font.unitsPerEm;
      const hhea = (this.font.tables as any).hhea;
      const os2 = (this.font.tables as any).os2;
      const asc = os2?.usWinAscent ?? hhea.ascender;
      const desc = os2?.usWinDescent ?? -hhea.descender;
      this.ascent = Math.round(asc * this.scale);
      this.descent = Math.round(desc * this.scale);
      this.height = this.ascent + this.descent;
    }
  }

  get isBitmap(): boolean {
    return this.cft !== null;
  }

  glyph(cp: number): Glyph {
    let g = this.glyphs.get(cp);
    if (g) return g;
    const og = this.font.charToGlyph(String.fromCodePoint(cp));
    const adv = (og.advanceWidth ?? 0) * this.scale;
    const path = og.getPath(0, 0, this.spec.emPx);
    const contours = flatten(path.commands);
    let mask: Canvas | null = null;
    let ox = 0, oy = 0;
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
      const w = Math.ceil(maxX) - ox + 1, h = Math.ceil(maxY) - oy + 1;
      mask = new Canvas(w, h, true);
      const r = new Raster(mask);
      r.fill(
        contours.map((c) => c.map((v, i) => (i % 2 ? v - oy : v - ox))),
        { color: 0xffffffff },
        true,
      );
    }
    g = { mask, ox, oy, adv };
    this.glyphs.set(cp, g);
    return g;
  }

  width(text: string): number {
    if (this.cft) {
      let w = 0;
      for (const ch of text) w += this.cft.glyphWidth(ch.codePointAt(0)!);
      return w;
    }
    let w = 0;
    for (const ch of text) w += this.glyph(ch.codePointAt(0)!).adv;
    return Math.round(w);
  }

  draw(r: Raster, penX: number, topY: number, text: string, color: Argb) {
    if (this.cft) {
      this.drawCft(r, penX, topY, text, color);
      return;
    }
    const lines = text.split("\n");
    let ly = topY;
    for (const line of lines) {
      let pen = penX;
      const base = ly + this.ascent;
      for (const ch of line) {
        const g = this.glyph(ch.codePointAt(0)!);
        if (g.mask) {
          const m = g.mask;
          const gx = Math.round(pen) + g.ox, gy = Math.round(base) + g.oy;
          const cl = r.clip;
          for (let j = 0; j < m.h; j++) {
            const yy = gy + j;
            if (yy < cl.y0 || yy >= cl.yEnd) continue;
            for (let i = 0; i < m.w; i++) {
              const xx = gx + i;
              if (xx < cl.x0 || xx >= cl.xEnd) continue;
              const a = m.px[j * m.w + i]! >>> 24;
              if (a) r.plot(xx, yy, color, a / 255);
            }
          }
        }
        pen += g.adv;
      }
      ly += this.height;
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

function flatten(cmds: Cmd[]): number[][] {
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
