// Text rendering with the TTF files the Connect IQ SDK installs. Font sizes
// come from the device's simulator.json (points at the device ppi).

import { parse as parseTtf } from "opentype.js";
import { asDrawn } from "./bidi.ts";
import type { Argb } from "./canvas.ts";
import { CftFont } from "./cft.ts";
import { type FontPrograms, type GlyphSource, Hinter } from "./hinting.ts";
import { type Contour, type Coverage, coverageOf, in16ths, type Raster } from "./raster.ts";

export interface FontSpec {
  file: string;
  emPx: number;
  letterPx?: number;
  missingIsSpace?: boolean; // a letter the font lacks takes a space's width, not the font's empty box
  lettersFrom?: string[]; // the font files to take a letter from, in this order, when this one lacks it
  // The line metrics of the font this file stands in for.
  ascent?: number;
  descent?: number;
}

interface Glyph {
  shape: Coverage | null;
  ox: number; // offset of the shape from pen position (x) and baseline (y)
  oy: number;
  adv: number;
  contours: Contour[]; // around the pen position on the baseline, as designed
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

interface TrueTypeFont extends Pick<FontPrograms, "unitsPerEm"> {
  tables: Pick<FontPrograms, "fpgm" | "prep" | "cvt"> & { maxp: { maxTwilightPoints?: number } };
  glyphs: { get(index: number): GlyphSource & { path: unknown } };
}

function hinterOf(font: TrueTypeFont, em: number): Hinter {
  const { fpgm, prep, cvt, maxp } = font.tables;
  const glyph = (index: number) => {
    const g = font.glyphs.get(index);
    void g.path; // opentype.js reads a letter's points when it's asked for the path
    return g;
  };
  return new Hinter({ unitsPerEm: font.unitsPerEm, fpgm, prep, cvt, twilightPoints: maxp.maxTwilightPoints ?? 0, glyph }, em);
}

export const RESOURCE_FONT = "prg-font:";
const FONT_UNITS_PER_PX = 64;
const WHOLE_SIZES_ONLY = 8; // a flag in a TrueType font's head table
const RADIANS = Math.PI / 180;

export function emOfLineHeight(file: string, height: number): number {
  const { unitsPerEm, tables: { hhea } } = loadTtf(file);
  return (Math.trunc(height) * unitsPerEm) / (hhea.ascender - hhea.descender);
}

// The fenix 9 Pro cuts a vector font's letters, but not its lines, to 64ths of a point (firmware 8.26, FontSheet's Pridi and Armenian).
export function letterSize(emPx: number, ppi: number): number {
  const px = ppi / 72 / 64;
  return Math.floor(emPx / px) * px;
}

export class Font {
  font: any = null;
  cft: BitmapFontLike | null = null;
  scale = 1;
  private hinter: Hinter | null = null;
  private mostBend = MOST_BEND_PX;
  private em = 1; // the size letters are drawn at, lines are as tall as the exact one
  private others: Font[] | null = null;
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
      const { unitsPerEm, tables: { head, hhea } } = this.font;
      const isStandIn = spec.ascent !== undefined;
      this.em = isStandIn ? spec.emPx : head.flags & WHOLE_SIZES_ONLY ? Math.max(1, Math.round(spec.emPx)) : (spec.letterPx ?? spec.emPx);
      this.scale = this.em / unitsPerEm;
      if (!isStandIn) {
        this.hinter = hinterOf(this.font, this.em);
        if (FINER_CURVES.test(spec.file)) this.mostBend = MOST_BEND_IN_FINER_CURVES * this.em;
      }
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

  private has(letter: string): boolean {
    return this.font.charToGlyphIndex(letter) > 0;
  }

  private drawn(line: string): string {
    return asDrawn(line, (letter) => this.has(letter));
  }

  glyph(cp: number): Glyph {
    let g = this.glyphs.get(cp);
    if (g) return g;
    const letter = String.fromCodePoint(cp);
    if (!this.has(letter)) {
      this.others ??= (this.spec.lettersFrom ?? []).map((file) => new Font({ file, emPx: this.spec.emPx, letterPx: this.spec.letterPx }));
      const other = this.others.find((font) => font.has(letter))?.glyph(cp);
      if (other) {
        this.glyphs.set(cp, other);
        return other;
      }
    }
    const og = this.font.charToGlyph(letter);
    // The fenix 9 Pro gives every letter a whole-pixel width (9 fonts, facts.fonts).
    const adv = Math.round(Math.round((og.advanceWidth ?? 0) * this.scale * FONT_UNITS_PER_PX) / FONT_UNITS_PER_PX);
    const contours = flatten(og.getPath(0, 0, this.em).commands);
    const straight = this.hinter ? flatten(this.hintedPath(og), this.mostBend) : contours;
    let shape: Coverage | null = null;
    let ox = 0, oy = 0;
    if (straight.length) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const c of straight)
        for (let i = 0; i < c.length; i += 2) {
          minX = Math.min(minX, c[i]!);
          maxX = Math.max(maxX, c[i]!);
          minY = Math.min(minY, c[i + 1]!);
          maxY = Math.max(maxY, c[i + 1]!);
        }
      ox = Math.floor(minX);
      oy = Math.floor(minY);
      shape = coverageOf(straight.map((c) => c.map((v, i) => in16ths(i % 2 ? v - oy : v - ox))), Math.ceil(maxX) - ox + 1, Math.ceil(maxY) - oy + 1);
    }
    g = { shape, ox, oy, adv, contours };
    this.glyphs.set(cp, g);
    return g;
  }

  // The fenix 9 Pro hints straight text, but not turned text (firmware 8.26, MJ Edges and MJ Turned Text).
  private hintedPath(glyph: GlyphSource): Cmd[] {
    const upThePage: Cmd[] = this.font.hinting.getCommands(this.hinter!.points(glyph));
    return upThePage.map((c) => ({ ...c, y: -(c.y ?? 0), y1: -(c.y1 ?? 0) }));
  }

  width(text: string): number {
    if (this.cft) {
      let w = 0;
      for (const ch of text) w += this.cft.glyphWidth(ch.codePointAt(0)!);
      return w;
    }
    if (text === "") return 0;
    text = this.drawn(text);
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
    let ly = topY;
    for (const line of lines) {
      let pen = penX;
      const base = ly + this.ascent;
      for (const ch of this.drawn(line)) {
        const g = this.glyph(ch.codePointAt(0)!);
        if (g.shape) r.stamp(g.shape, Math.round(pen) + g.ox, Math.round(base) + g.oy, color);
        pen += g.adv;
      }
      ly += this.height;
    }
  }

  // The fenix 9 Pro leaves a space for a line break in turned and curved text (firmware 8.26, MJ Turned Text).
  private turnedGlyphs(text: string): Glyph[] {
    return Array.from(this.drawn(text.replaceAll("\n", " ")), (c) => this.glyph(c.codePointAt(0)!));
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

// The fenix 9 Pro halves a letter's curve until it bends by half a pixel or less (firmware 8.26, MJ Edges).
const MOST_BEND_PX = 0.5;
// These two fit only with a limit that grows with the letters, as if the watch's own files had more points than Garmin's SDK's (firmware 8.26, FontSheet).
const FINER_CURVES = /RobotoCondensed-(Regular|Bold)\.ttf$/;
const MOST_BEND_IN_FINER_CURVES = 0.0055; // of the letters' size
function sidesOfCurve(bendX: number, bendY: number, mostBend: number): number {
  let sides = 1;
  for (let bend = Math.max(Math.abs(bendX), Math.abs(bendY)); bend > mostBend; bend /= 4) sides *= 2;
  return sides;
}

type Cmd = { type: string; x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number };

export function flatten(cmds: Cmd[], mostBend = MOST_BEND_PX): number[][] {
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
      const sides = sidesOfCurve(px - 2 * c.x1! + c.x!, py - 2 * c.y1! + c.y!, mostBend);
      for (let i = 1; i <= sides; i++) {
        const t = i / sides, u = 1 - t;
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
