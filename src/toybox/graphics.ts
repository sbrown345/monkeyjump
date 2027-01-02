import type { DrawDetails } from "../sim/frame-trace.ts";
import { existsSync } from "node:fs";
import { basename } from "node:path";
import { clippedArea, type GpuDraw, type GpuImage, gpuWork } from "../sim/gpu.ts";
import type { ScreenDraw } from "../sim/perf-trace.ts";
import { POOL_FULL, surfaceBytes } from "../sim/pool.ts";
import { costOf, type CostSizes, DECODE_COST, GET_FONTS, isArgb2222, MISSING_FONT, ONE_BIT_ALPHA } from "../sim/profile.ts";
import type { BitmapFormat, FontMetrics } from "../sim/resources.ts";

import { Canvas, UNMARKED, type Argb } from "../gfx/canvas.ts";
import { type BitmapFontLike, emOfLineHeight, Font, letterSize, RESOURCE_FONT, type FontSpec } from "../gfx/font.ts";
import { arcBand, blit, ellipse, ellipseRing, Raster, roundPenLine, roundRect, squarePenLine, thickLine, type Contour, type Paint, type Texture } from "../gfx/raster.ts";
import type { Simulator } from "../sim/sim.ts";
import { toNum, VmError, type VM } from "../vm/vm.ts";
import { isStr, MDict, MDouble, MFloat, MObj, MResourceId, MSym, type Value } from "../vm/values.ts";
import { loadResource } from "./ui.ts";

const COLOR_TRANSPARENT = -1;

const fonts = new Map<string, Font>();
export function vectorFont({ profile }: Simulator, faces: string[]): { file: string; lettersFrom?: string[]; standIn?: string } | null {
  const known = faces.find((face) => Object.hasOwn(profile.faces, face));
  if (known === undefined) return null;
  return { file: profile.faces[known]!, lettersFrom: profile.lettersFrom?.[known]?.flatMap((face) => profile.faces[face] ?? []).filter((file) => existsSync(file)), standIn: profile.faceStandIns?.[known] };
}

function needFontFile(sim: Simulator, file: string) {
  if (!file.startsWith(RESOURCE_FONT) && !existsSync(file)) throw new VmError(MISSING_FONT, `${basename(file).replace(/\.(cft|ttf)$/, "")}, one of the ${sim.profile.name}'s own fonts, isn't on this computer. ${GET_FONTS}`);
}

export function fontFor(sim: Simulator, f: Value): Font {
  if (f instanceof MObj && f.nat?.font instanceof Font) return f.nat.font;
  if (f instanceof MFloat || f instanceof MDouble) return sim.vm.throwException("Toybox.Lang.UnexpectedTypeException", `UnexpectedTypeException: Expected Number/Resource, given ${f instanceof MFloat ? "Float" : "Double"}`);
  if (typeof f === "number" && !(f >= 0 && f < sim.profile.fonts.length)) throw new VmError("Invalid Font Specified", `no font ${f}`);
  let idx = typeof f === "number" ? f : 2;
  let spec = null as null | FontSpec;
  if (f instanceof MObj && f.nat?.spec) spec = f.nat.spec;
  else if (f instanceof MObj && f.nat?.fontIndex !== undefined) idx = f.nat.fontIndex;
  else if (typeof f !== "number") sim.warn("font", "custom bitmap fonts are drawn with FONT_SMALL");
  spec ??= sim.profile.fonts[idx] ?? sim.profile.fonts[2]!;
  const key = `${spec.file}@${spec.emPx} ${spec.lettersFrom ?? ""}`;
  let font = fonts.get(key);
  if (!font) {
    needFontFile(sim, spec.file);
    font = new Font(spec);
    fonts.set(key, font);
  }
  return font;
}

export function fontMetricsFor(sim: Simulator, f: Value): { height: number; ascent: number; descent: number; isBitmap: boolean; width(s: string): number } {
  if (f instanceof MObj && f.nat?.metrics) {
    const m = f.nat.metrics as FontMetrics;
    return { height: m.height, ascent: m.ascent, descent: m.descent, isBitmap: true, width: (s) => m.width(s) };
  }
  const font = fontFor(sim, f);
  return { height: font.height, ascent: font.ascent, descent: font.descent, isBitmap: font.isBitmap, width: (s) => font.width(s) };
}

const ALL_JUSTIFY_FLAGS = 7;
const LINE_GAP = 3;
const ELLIPSIS = "\u2026";

// loadResource and makeImageRequest give a reference since Connect IQ 4.0, the picture itself before.
export function loadedBitmap(sim: Simulator, nat: BitmapNat): MObj {
  const o = sim.vm.newObject(sim.vm.nativeClass(sim.apiAllowed("Toybox.Graphics", "BitmapReference") ? "Toybox.Graphics.BitmapReference" : "Toybox.WatchUi.BitmapResource"));
  o.nat = nat;
  return o;
}

function chargeState(sim: Simulator, st: DcState, call: string, items = 0): number {
  const us = sim.cost(sim.hasCost(call) ? call : "nativeCall", { items }) + (st.isScreen ? 0 : sim.cost("Dc.setColor.offscreen", { pixels: st.cv.w * st.cv.h }));
  sim.charge(call, us);
  return us;
}

export function textDimensions(sim: Simulator, text: string, font: Value): [number, number] {
  if (text === "") return [0, 0];
  const f = fontMetricsFor(sim, font);
  const lines = text.split("\n");
  return [Math.max(...lines.map((l) => f.width(l))), f.height * lines.length + LINE_GAP * (lines.length - 1)];
}

export function wrapTextToArea(text: string, metrics: { height: number; width(s: string): number }, width: number, height: number, truncate: boolean): string | null {
  const cleaned = text.replace(/[ \n]+$/, "");
  if (cleaned === "") return "";
  if (width <= 0 || height <= 0) return truncate ? "" : null;
  const maxLines = Math.floor((height + LINE_GAP) / (Math.max(1, metrics.height) + LINE_GAP));
  if (maxLines <= 0) return truncate ? "" : null;

  const truncateLine = (s: string): string => {
    if (metrics.width(ELLIPSIS) > width) return "";
    let cut = s.replace(/ +$/, "");
    while (cut.length > 0 && metrics.width(cut + ELLIPSIS) > width) {
      cut = cut.slice(0, -1).replace(/ +$/, "");
    }
    return cut + ELLIPSIS;
  };

  const lines: { text: string; softHyphen: boolean }[] = [];
  let pos = 0;
  let overflow = false;
  while (pos <= cleaned.length) {
    if (lines.length >= maxLines) {
      overflow = true;
      break;
    }
    const nl = cleaned.indexOf("\n", pos);
    const paraEnd = nl < 0 ? cleaned.length : nl;
    const slice = cleaned.slice(pos, paraEnd);

    if (metrics.width(slice) <= width) {
      lines.push({ text: slice, softHyphen: false });
      if (nl < 0) break;
      pos = nl + 1;
      continue;
    }

    let end = pos;
    while (end < paraEnd && metrics.width(cleaned.slice(pos, end + 1)) <= width) end++;

    if (end < paraEnd && cleaned[end] === " ") {
      lines.push({ text: cleaned.slice(pos, end), softHyphen: false });
      pos = end + 1;
      continue;
    }

    let brk = -1;
    let keepChar = false;
    for (let k = end - 1; k > pos; k--) {
      const ch = cleaned[k]!;
      if (ch === " ") {
        brk = k;
        keepChar = false;
        break;
      }
      if (ch === "-" || ch === "/") {
        brk = k;
        keepChar = true;
        break;
      }
    }

    if (brk > pos) {
      lines.push({ text: cleaned.slice(pos, keepChar ? brk + 1 : brk), softHyphen: false });
      pos = brk + 1;
      continue;
    }

    let split = end;
    while (split > pos && metrics.width(cleaned.slice(pos, split) + "-") > width) split--;
    if (split > pos) {
      lines.push({ text: cleaned.slice(pos, split) + "-", softHyphen: true });
      pos = split;
    } else if (end > pos) {
      lines.push({ text: cleaned.slice(pos, end), softHyphen: false });
      pos = end;
    } else {
      return truncate ? "" : null;
    }
  }

  if (!overflow) return lines.map((l) => l.text).join("\n");
  if (!truncate) return null;
  const last = lines[lines.length - 1]!;
  const rawLast = last.softHyphen ? last.text.slice(0, -1) : last.text;
  lines[lines.length - 1] = { text: truncateLine(rawLast), softHyphen: false };
  return lines.map((l) => l.text).join("\n");
}
// Dc.setColor ignores a colour's alpha on the fenix 9 Pro (look page 15).
function opaque(c: Value): Argb | null {
  const v = toNum(c) | 0;
  return v === COLOR_TRANSPARENT ? null : (0xff000000 | v) >>> 0;
}

export function argb(c: Value): Argb | null {
  const v = toNum(c) | 0;
  if (v === COLOR_TRANSPARENT) return null;
  if ((v >>> 24) === 0) return (0xff000000 | v) >>> 0;
  return v >>> 0;
}

export interface BitmapNat {
  canvas: Canvas;
  paletted?: boolean;
  palette?: number[]; // a paletted BufferedBitmap's colours, as ARGB
  paletteValue?: Value;
  snappedVersion?: number;
  indices?: Uint8Array;
  indicesVersion?: number;
  bpp?: number; // stored bit depth
  channelBits?: [number, number, number]; // R, G, B bits it keeps, when fewer than 8
  drawnBytes?: number;
  lockedBytes?: number; // of a resource's bitmap that get() gave: it stays decoded while the app holds it
  misread?: boolean; // the watch misreads this buffer's 4-bit pixels (Profile.facts.fourBitBuffers)
  dc?: MObj;
  resource?: MObj;
  kind: "resource" | "buffered";
}

// What the fenix 7X shows when drawBitmap copies a 4-bit buffer (look page 14: every pixel of its strips fits). drawBitmap2 shows nothing.
function misreadFourBit(buffer: Canvas): Canvas {
  const shown = new Canvas(buffer.w, buffer.h);
  buffer.px.forEach((c, i) => {
    const red = (c >>> 16) & 255, green = (c >>> 8) & 255, blue = c & 255;
    shown.px[i] = ((i % buffer.w) % 8 === 0 ? 0xff000000 | (green << 8) | blue : 0xff00ff00 | Math.max(red, blue)) >>> 0;
  });
  return shown;
}

function bufferPaletteBytes(bits: number, colors: number) {
  const entries = colors && bits <= 8 ? Math.max(colors, 2 ** bits - colors) : 0;
  return Math.ceil(entries / 2) * 4;
}

function fullDepth(sim: Simulator) {
  return sim.profile.bpp > 8 ? 32 : sim.profile.bpp;
}

// Four bytes: the fenix 9 Pro held 137 but not 138 8-bit 233x233 frames (Film Lab v4), so a 256-colour palette takes over 798 bytes.
const PALETTE_ENTRY_BYTES = 4;
const MAX_PALETTE = 256;

interface BufferCopy {
  copiedAt: string;
  sourceClearedAt?: string;
}
export type BufferCopies = Map<BitmapNat, Map<BitmapNat, BufferCopy>>;

function noteBufferCopy({ sim, bitmap: destination }: DcState, source: BitmapNat) {
  if (source.kind !== "buffered" || !destination || destination === source) return;
  const copies = sim.cbBufferCopies, at = sim.vm.where();
  const taken = copies.get(destination)?.get(source);
  if (taken?.sourceClearedAt) {
    sim.warn("hazard", `a buffer copied into another at ${taken.copiedAt} was cleared at ${taken.sourceClearedAt} and got its pixels back at ${at}, all in one callback. On a fenix 9 Pro (firmware 8.26) that buffer came out empty, so the area stayed black; why isn't known. Don't clear it between the two copies: draw over the old pixels, or keep the picture in a buffer you don't copy back`);
  }
  if (!copies.has(source)) copies.set(source, new Map());
  copies.get(source)!.set(destination, { copiedAt: at });
}

function noteBufferCleared({ sim, bitmap }: DcState) {
  const copies = bitmap && sim.cbBufferCopies.get(bitmap);
  if (!copies) return;
  for (const copy of copies.values()) copy.sourceClearedAt ??= sim.vm.where();
}

const RGB565_MASK = 0xf8fcf8;
const WHITE_565 = 0xf8fcf8, WHITE_AS_COMPILED_565 = 0xf8f8f8;
const listed565 = (c: Argb) => ((c & RGB565_MASK) === WHITE_565 ? WHITE_AS_COMPILED_565 : c & RGB565_MASK);
// What Garmin's simulator does, and the fenix 9 Pro too for a picture without a palette: what counts is each list, not the colours the picture uses.
function refuseForeignColours(st: DcState, b: BitmapNat) {
  const { sim, bitmap: target } = st;
  if (!target?.paletted || !target.palette) return;
  const colours = b.palette ?? sim.res.format.get(b.canvas)?.colours;
  const refuse = (why: string, fix: string) => {
    sim.warn("hazard", `a ${b.canvas.w}x${b.canvas.h} bitmap drawn into a buffer of ${target.palette!.length} palette colours (${sim.vm.where()}) throws "${why}" on the watch too. ${fix}`);
    sim.vm.throwException("Toybox.Graphics.InvalidPaletteException", why);
  };
  if (!colours || colours.length > target.palette.length) {
    refuse("Bitmap Palette cannot be larger than the target palette", `${colours ? `The bitmap has ${colours.length}` : "The bitmap has no palette of its own"}: in the resource file, give it <palette disableTransparency="true"> with the buffer's colours, and no packingFormat or automaticPalette`);
  }
  const shown = (c: Argb) => (isArgb2222(sim.profile) ? c : listed565(c));
  const known = new Set(target.palette.map(shown));
  const missing = colours!.find((c) => c !== 0 && !known.has(shown(c)));
  if (missing !== undefined) refuse("Bitmap source color cannot be found in the target palette", `The buffer's palette has no 0x${(missing & 0xffffff).toString(16).padStart(6, "0")}: call setPalette with the bitmap's own colours before drawing it, then set the others`);
}

export function drawResource(st: DcState, b: BitmapNat) {
  noteBufferCopy(st, b);
  if (b.kind !== "resource") return;
  const { sim } = st, { canvas } = b;
  const bytes = bytesOf(sim, b);
  const locked = sim.lockedAgainst(canvas, bytes);
  if (locked !== undefined) {
    sim.warn("hazard", `a ${canvas.w}x${canvas.h} bitmap drawn at ${sim.vm.where()} needs ${bytes} bytes of the graphics pool, where the app has locked ${locked} of ${sim.profile.graphicsPool}. This ends the app and no catch stops it. Call get() on the loaded reference first and draw what it gives: get() throws OutOfGraphicsMemoryException, which can be caught, and the bitmap then stays decoded`);
    throw new VmError("Unhandled Exception", `Exception: ${POOL_FULL}`);
  }
  sim.chargeImageDraw(canvas, bytes, st.isScreen);
  decode(sim, b, bytes);
}

const bytesOf = (sim: Simulator, b: BitmapNat) => b.drawnBytes ?? resourceBytes(sim, b.canvas, sim.res.format.get(b.canvas));

function needRoom(sim: Simulator, b: BitmapNat) {
  if (b.kind === "resource" && sim.lockedAgainst(b.canvas, bytesOf(sim, b)) !== undefined) sim.vm.throwException("Toybox.Graphics.OutOfGraphicsMemoryException", POOL_FULL);
}

function decode(sim: Simulator, b: BitmapNat, bytes: number) {
  const image = b.canvas, prior = b.drawnBytes;
  const format = sim.res.format.get(image);
  b.drawnBytes = bytes;
  const state = sim.drawImage(image, bytes);
  if (state === "cached" && prior !== undefined) return;
  const packing = format?.packing ?? "raw";
  const name = state === "cached" ? "Resource.redecode" : DECODE_COST[packing];
  const size = { pixels: image.w * image.h, bytes: format?.storedBytes };
  let us = sim.cost(name, size);
  if (state !== "cached" && (packing === "raw" || packing === "pal") && sim.profile.costs["Resource.decodeSmall"]) us = Math.min(us, sim.cost("Resource.decodeSmall", size));
  if (us > 0) sim.charge(name, us);
  if (state === "cached") return;
  const shape = `${image.w}x${image.h}`;
  if (state === "evicted") {
    sim.warn("perf", `a ${shape} bitmap drawn at ${sim.vm.where()} was decoded again: the graphics pool (${sim.profile.graphicsPool} bytes) had evicted it, whether or not the app still holds it. Keep what one scene draws under that: an 8-bit palette (automaticPalette="true") takes half the room of 16-bit`);
  }
}

function resourceBytes(sim: Simulator, image: Canvas, format: BitmapFormat | undefined) {
  const bits = format?.bpp || (image.hasAlpha && image.px.some(p => (p >>> 24) !== 255) ? fullDepth(sim) : sim.profile.bpp);
  return surfaceBytes(image.w, image.h, bits, PALETTE_ENTRY_BYTES * (format?.palette ?? 0));
}

// A paletted BufferedBitmap holds palette indices: it can only show its
// palette's colours, and setPalette recolours every pixel at once. Here the
// pixels are kept as colours and snapped to the palette when the bitmap is
// used (drawn from, or recoloured).
// The fenix 7X rounds the palette to its own 64 colours first, then picks the entry nearest to the colour drawn (look pages 3-5: all 1,536 swatches fit).
export function paletteColours(sim: Simulator, v: Value): Argb[] | null {
  if (!Array.isArray(v) || !v.length) return null;
  const colours = v.map((c) => {
    const n = typeof c === "number" ? c : 0;
    if (n === COLOR_TRANSPARENT) return 0;
    return (n >>> 0) <= 0xffffff ? (0xff000000 | n) >>> 0 : n >>> 0;
  });
  if (!isArgb2222(sim.profile)) return colours;
  const own = new Canvas(colours.length, 1, true);
  own.px.set(colours);
  return [...own.quantised(sim.profile.channelBits).px];
}
const panelMask = ({ channelBits: [r, g, b] }: Simulator["profile"]): number => {
  const high = (bits: number) => 0xff & ~(0xff >> bits);
  return (high(r) << 16) | (high(g) << 8) | high(b);
};
function nearestIndex(pal: number[], c: number): number {
  let best = 0, bd = Infinity;
  for (let i = 0; i < pal.length; i++) {
    const p = pal[i]!;
    if (p === c) return i;
    const da = ((p >>> 24) - (c >>> 24)) * 2, dr = ((p >>> 16) & 255) - ((c >>> 16) & 255), dg = ((p >>> 8) & 255) - ((c >>> 8) & 255), db = (p & 255) - (c & 255);
    const d = da * da + dr * dr + dg * dg + db * db;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

// Colours can't tell entries of one colour apart. While pixels hold such an entry, the canvas marks what is drawn on.
function markDraws({ canvas, indices, indicesVersion }: BitmapNat, palette: number[]) {
  const seen = new Set<number>(), shared = palette.map((c) => seen.size === seen.add(c).size);
  if (!indices || indicesVersion !== canvas.version || !shared.includes(true) || !indices.some((i) => shared[i])) {
    canvas.marks = undefined;
    return;
  }
  if (canvas.marks?.version === 0) return;
  canvas.marks ??= new Canvas(canvas.w, canvas.h, true);
  canvas.marks.px.fill(UNMARKED);
  canvas.marks.version = 0;
}

// Map every pixel to its palette entry's colour in `to` (the same palette to
// snap, a new one to recolour).
function repalette(nat: BitmapNat, to: number[]) {
  const from = nat.palette;
  if (!from) return;
  const px = nat.canvas.px, toLen = to.length, marked = nat.canvas.marks?.px;
  if (nat.indices && nat.indicesVersion === nat.canvas.version && toLen > 0) {
    const idx = nat.indices;
    if (toLen >= from.length) {
      for (let i = 0; i < px.length; i++) px[i] = to[idx[i]!]!;
    } else {
      for (let i = 0; i < px.length; i++) {
        const mapped = idx[i]! % toLen;
        idx[i] = mapped;
        px[i] = to[mapped]!;
      }
    }
    nat.canvas.version++;
    nat.snappedVersion = nat.canvas.version;
    nat.indicesVersion = nat.canvas.version;
    markDraws(nat, to);
    return;
  }
  const memo = new Map<number, number>();
  const trackIdx = toLen > 0 && toLen <= 256;
  const idx = trackIdx ? (nat.indices && nat.indices.length === px.length ? nat.indices : (nat.indices = new Uint8Array(px.length))) : null;
  let lastIn = -1, lastIdx = 0, lastOut = 0;
  for (let i = 0; i < px.length; i++) {
    if (marked && idx && marked[i] === UNMARKED) {
      idx[i] = idx[i]! % toLen;
      px[i] = to[idx[i]!]!;
      continue;
    }
    const c = px[i]!;
    if (c === lastIn) {
      px[i] = lastOut;
      if (idx) idx[i] = lastIdx;
      continue;
    }
    let mapped = memo.get(c);
    if (mapped === undefined) {
      mapped = nearestIndex(from, c) % toLen;
      memo.set(c, mapped);
    }
    const o = to[mapped]!;
    px[i] = o;
    if (idx) idx[i] = mapped;
    lastIn = c;
    lastIdx = mapped;
    lastOut = o;
  }
  nat.canvas.version++;
  nat.snappedVersion = nat.canvas.version;
  nat.indicesVersion = idx ? nat.canvas.version : -1;
  markDraws(nat, to);
}
export function snapPalette(b: BitmapNat) {
  if (b.kind === "buffered" && b.palette && b.snappedVersion !== b.canvas.version) repalette(b, b.palette);
}

interface BitmapTexture extends Texture { source?: BitmapNat }

function snapTexture({ tex }: Paint) {
  const source = (tex as BitmapTexture | null | undefined)?.source;
  if (source) snapPalette(source);
}

export function bitmapOf(v: Value): BitmapNat {
  if (v instanceof MObj && v.nat?.canvas) return v.nat as BitmapNat;
  if (v instanceof MObj && v.nat?.ref) return bitmapOf(v.nat.ref);
  if (v instanceof MObj && v.nat?.unusable) throw new VmError("Invalid Value", v.nat.unusable);
  throw new VmError("Unexpected Type Error", "expected a bitmap");
}

function chargeDrawn({ sim, isScreen }: DcState, name: string, us: number) {
  sim.charge(name, us);
  if (isScreen && !sim.assuming) sim.perfTrace?.screenDrawAlsoCost(us);
}

// Any draw from a bitmap pays by the pixels of the whole source bitmap
// (up to a cap), whatever part of it is drawn or visible; drawing a
// BufferedBitmapReference without .get() costs ~0.8 ms more (probe).
function chargeSource(st: DcState, v: Value, b: BitmapNat) {
  const sim = st.sim;
  if (b.kind === "buffered" && st.isScreen) sim.gpuReads(b.canvas);
  if (b.kind === "buffered" || st.isScreen) chargeDrawn(st, "Dc.bitmapSource", sim.cost("Dc.bitmapSource", { pixels: b.canvas.w * b.canvas.h }));
  if (b.kind === "buffered" && v instanceof MObj && v.nat?.ref) {
    chargeDrawn(st, "Dc.bitmapRef", sim.cost("Dc.bitmapRef"));
    sim.warn("perf", `drawing a BufferedBitmapReference (${sim.vm.where()}) costs ~0.8 ms more than drawing its BufferedBitmap: call .get() once and keep the bitmap`);
  }
}

type GpuShape = "rect" | "curve" | "polygon" | "outline" | "line";

const GPU_SHAPE: Record<string, GpuShape> = {
  clear: "rect", fillRectangle: "rect", fillRoundedRectangle: "rect", drawRectangle: "rect", drawPoint: "rect",
  fillCircle: "curve", fillEllipse: "curve", fillPolygon: "polygon", drawLine: "line",
  drawCircle: "outline", drawEllipse: "outline", drawRoundedRectangle: "outline", drawArc: "outline",
};

function textWork(st: DcState, text: string, glyphPixels: number) {
  const chars = text.replace(/\s/g, "").length;
  return { chars, gpu: st.isScreen ? { key: "Gpu.glyph", pixels: glyphPixels, count: chars } : undefined };
}

const NUMBER_FONTS = [5, 6, 7, 8, 14, 15, 16, 17];
const isNumberFont = (sim: Simulator, { spec }: Font) => NUMBER_FONTS.some((i) => sim.profile.fonts[i]?.file === spec.file && sim.profile.fonts[i]?.emPx === spec.emPx);

function digitWork(sim: Simulator, st: DcState, text: string, glyphPixels: number) {
  const work = textWork(st, text, glyphPixels), perPixel = sim.profile.costs["Gpu.glyph"]?.perPixel;
  if (!work.gpu) return work;
  if (sim.profile.costs["Gpu.glyph.number"]) work.gpu.key = "Gpu.glyph.number";
  else {
    const mostTheProbeLoopsAllow = perPixel ? sim.cost("Dc.drawText.number", { chars: work.chars, glyphPixels }) / perPixel : glyphPixels;
    work.gpu.pixels = Math.min(glyphPixels, mostTheProbeLoopsAllow);
  }
  return work;
}

function charsByCost(tiles: BitmapFontLike | null, text: string): CostSizes {
  const shown = [...text.replaceAll("\n", "")];
  if (tiles) {
    const missingChars = shown.filter((ch) => !tiles.has(ch.codePointAt(0)!)).length;
    return { chars: shown.length - missingChars, missingChars };
  }
  const spaces = shown.filter((ch) => /\s/.test(ch)).length;
  return { chars: shown.length - spaces, spaces };
}

const numbers = (vm: VM, a: Value[], ...at: number[]) => at.map((i) => (A(a, i) === null ? vm.typeMismatch("Number/Float/Boolean/Long/Double", null) : N(a, i)));
const textArgument = (vm: VM, v: Value) => (isStr(v) ? vm.str(v) : vm.typeMismatch("String", v));

function justification(flags: number, call: string) {
  if (flags < 0) throw new VmError("Invalid Value", `${call}: ${flags} is not a justification`);
  return { before: flags & 2 ? 0 : flags & 1 ? 0.5 : 1, centred: (flags & 4) !== 0 };
}

function drawTurned(sim: Simulator, st: DcState, call: string, text: string, draw: (r: Raster, text: string, color: Argb) => void): null {
  const px0 = st.r.pixels;
  if (text.includes("\n")) sim.differs("turned-line-break", `${call.slice(3)} with a line break (${sim.vm.where()}): the watch leaves a space for it, and Garmin's simulator doesn't`);
  if (st.fg !== null) draw(st.r, text, st.fg);
  charge(sim, st, call, px0, null, { ...textWork(st, text, st.r.pixels - px0), spaces: text.match(/\s/g)?.length });
  return null;
}

const onScreenPrice = (st: DcState, b: BitmapNat) => (st.isScreen && b.kind === "resource" && st.sim.profile.costs["Dc.drawBitmap.resource"] ? "Dc.drawBitmap.resource" : undefined);

const seeThrough = (paint: Paint) => (paint.tex ? paint.tex.bmp.hasAlpha && !paint.tex.bmp.quantCache(null).allOpaque : paint.color >>> 24 < 255);

const copiesAcross = (clip0: number, clipEnd: number, start: number, end: number, offset: number, size: number) =>
  Math.ceil((Math.min(clipEnd, end) - start + offset) / size) - Math.floor((Math.max(clip0, start) - start + offset) / size);

// A shape costs the GPU its whole bounding box, not only the pixels it covers, and a texture is one more image over it.
function shapeWork(st: DcState, name: string, box: Box, paint?: Paint): GpuDraw {
  const c = st.r.clip;
  const w = Math.max(0, Math.min(c.xEnd, box.xEnd) - Math.max(c.x0, box.x0)), rows = Math.max(0, Math.min(c.yEnd, box.yEnd) - Math.max(c.y0, box.y0));
  const key = `Gpu.${GPU_SHAPE[name.slice(3)] ?? "rect"}`;
  return {
    key: st.r.aa && st.sim.profile.costs[key + ".aa"] ? key + ".aa" : key, pixels: w * rows, rows, count: 1,
    ...(paint?.tex && w && rows ? { textureCopies: copiesAcross(c.x0, c.xEnd, box.x0, box.xEnd, paint.tex.ox, paint.tex.bmp.w) * copiesAcross(c.y0, c.yEnd, box.y0, box.yEnd, paint.tex.oy, paint.tex.bmp.h) } : {}),
    ...(paint?.tex && st.isScreen ? { image: { key: "Gpu.image.buffer", pixels: w * rows, sine: 0, bilinear: false } } : {}),
  };
}

// The transparent pixels of a bitmap cost as much as the others.
function placed(st: DcState, x: number, y: number, w: number, h: number, m?: readonly number[]): { pixels: number; scale: number; sine: number } {
  const cl = st.r.clip;
  let pixels: number;
  let scale: number;
  let sine: number;
  if (!m) {
    const cw = Math.min(cl.xEnd, x + w) - Math.max(cl.x0, x);
    const ch = Math.min(cl.yEnd, y + h) - Math.max(cl.y0, y);
    pixels = cw > 0 && ch > 0 ? cw * ch : 0;
    scale = 1;
    sine = 0;
  } else if (m[1] === 0 && m[3] === 0) {
    const x0 = x + m[2]!, x1 = x0 + m[0]! * w;
    const y0 = y + m[5]!, y1 = y0 + m[4]! * h;
    const loX = x0 < x1 ? x0 : x1, hiX = x0 < x1 ? x1 : x0;
    const loY = y0 < y1 ? y0 : y1, hiY = y0 < y1 ? y1 : y0;
    const cw = Math.min(cl.xEnd, hiX) - Math.max(cl.x0, loX);
    const ch = Math.min(cl.yEnd, hiY) - Math.max(cl.y0, loY);
    pixels = cw > 0 && ch > 0 ? cw * ch : 0;
    scale = Math.abs(m[0]!);
    sine = 0;
  } else {
    const ox = x + m[2]!, oy = y + m[5]!;
    const a = m[0]!, b0 = m[1]!, c = m[3]!, d = m[4]!;
    pixels = clippedArea([[ox, oy], [ox + a * w, oy + c * w], [ox + a * w + b0 * h, oy + c * w + d * h], [ox + b0 * h, oy + d * h]], cl);
    scale = Math.hypot(a, c);
    sine = scale ? Math.abs(c) / scale : 0;
  }
  return { pixels, scale, sine };
}

function onGpu(st: DcState, b: BitmapNat, x: number, y: number, w: number, h: number, m?: readonly number[], bilinear = false): GpuDraw | undefined {
  if (!st.isScreen) return undefined;
  const { pixels, scale, sine } = placed(st, x, y, w, h, m);
  const moved = scale !== 1 || sine !== 0;
  return {
    key: "Gpu.image", pixels: 0, count: 1,
    image: {
      key: b.paletted ? "Gpu.image.paletted" : b.kind !== "resource" ? "Gpu.image.buffer" : "Gpu.image.resource",
      pixels, sine, bilinear: bilinear && moved && !(b.paletted && b.kind === "buffered"),
    },
  };
}

export class DcState {
  r: Raster;
  fg: number | null = 0xffffffff;
  bg: number | null = 0xff000000;
  fill: Paint = { color: 0xffffffff };
  stroke: Paint = { color: 0xffffffff };
  pen = 1;
  colourSetAt = -1;
  private o: MObj | null = null;
  constructor(
    public sim: Simulator,
    public cv: Canvas,
    public isScreen: boolean,
    public bitmap?: BitmapNat,
  ) {
    this.r = new Raster(cv);
    this.r.quant = (isScreen ? sim.profile.channelBits : bitmap?.channelBits) ?? null;
    this.r.argb2222 = isArgb2222(sim.profile);
  }
  get colourSetInThisCallback(): boolean {
    return this.colourSetAt === this.sim.clock;
  }
  get unseen(): boolean {
    return this.isScreen && this.sim.skipsScreenDraws;
  }
  get clipped(): boolean {
    const { x0, y0, xEnd, yEnd } = this.r.clip;
    return x0 > 0 || y0 > 0 || xEnd < this.cv.w || yEnd < this.cv.h;
  }
  // charge() prices a clipped shape, and warns about a textured one, by the pixels it drew.
  // The fenix 9 Pro smooths curves and slanted edges with setAntiAlias(false) too (firmware 8.26, MJ Fractions).
  get smoothsShapes(): boolean {
    return this.r.aa || !this.r.argb2222;
  }
  unseenShape(paint: Paint): boolean {
    return this.unseen && !this.clipped && !paint.tex;
  }
  obj(): MObj {
    if (!this.o) {
      const vm = this.sim.vm;
      this.o = vm.newObject(vm.nativeClass("Toybox.Graphics.Dc"));
      this.o.nat = this;
    }
    return this.o;
  }
  reset() {
    this.fg = 0xffffffff;
    this.bg = 0xff000000;
    this.fill = { color: 0xffffffff };
    this.stroke = { color: 0xffffffff };
    this.pen = 1;
    this.r.aa = false;
    this.r.bitmapBlend = 0;
    this.r.clearClip();
  }
}

const A = (a: Value[], i: number): Value => (i < a.length ? a[i]! : null);
const N = (a: Value[], i: number) => toNum(A(a, i));
// The watch and Garmin's simulator cut a position or size to whole pixels, towards zero, anti-aliased or not (fixtures/fractions).
const wholePixels = (v: Value) => Math.trunc(toNum(v)) + 0;
const px = (a: Value[], i: number) => wholePixels(A(a, i));

function dc(self: Value): DcState {
  return (self as MObj).nat as DcState;
}

function needVectorFont(vm: VM, font: Value, call: string) {
  if (!vm.isA(font, vm.nativeClass("Toybox.Graphics.VectorFont"))) throw new VmError("Symbol Not Found Error", `${call} needs a font from Graphics.getVectorFont()`);
}

function polyFrom(vm: VM, v: Value): Contour {
  if (!Array.isArray(v)) throw new VmError("Unexpected Type Error", "fillPolygon needs an Array of points");
  const out: number[] = [];
  for (const p of v) {
    if (!Array.isArray(p)) return vm.typeMismatch("Array", p);
    if (p.length < 2) throw new VmError("Array Out Of Bounds Error", "a polygon point must be [x, y]");
    out.push(wholePixels(p[0]!), wholePixels(p[1]!));
  }
  return out;
}

// Charge a draw call: the call's own time, and on the screen the GPU's time for it. A per-pixel cost in a Dc.* entry
// was timed in a loop of draws, where it is the GPU's: on the screen a Gpu.* entry replaces it.
const storedBytes = (sim: Simulator, b: BitmapNat | undefined) => (b?.bpp ?? sim.profile.bpp) / 8;

// What copying a picture into a buffer costs beyond the same draw to the screen, or undefined on a watch where only small copies were timed.
function copyUs(st: DcState, b: BitmapNat, x: number, y: number, w: number, h: number): number | undefined {
  const { sim, bitmap: into } = st, { costs } = sim.profile;
  if (st.isScreen) return undefined;
  const { x0, y0, xEnd, yEnd } = st.r.clip;
  const pixels = Math.max(0, Math.min(xEnd, x + w) - Math.max(x0, x)) * Math.max(0, Math.min(yEnd, y + h) - Math.max(y0, y));
  if (into?.paletted && costs["Dc.drawBitmap.toPalette"]) return sim.cost("Dc.drawBitmap.toPalette", { pixels });
  if (b.kind !== "buffered" || !costs["Dc.drawBitmap.copy"]) return undefined;
  return sim.cost("Dc.drawBitmap.copy", { bytes: pixels * (storedBytes(sim, b) + storedBytes(sim, into)) }) + sim.cost("Dc.bufferTarget", { pixels: st.cv.w * st.cv.h });
}

// What drawBitmap2 from one buffer into another costs beyond the same draw to the screen, or undefined on a watch where only small ones were timed.
function turnUs(st: DcState, b: BitmapNat, x: number, y: number, w: number, h: number, m?: readonly number[], bilinear = false): number | undefined {
  const { sim } = st;
  if (st.isScreen || b.kind !== "buffered" || !sim.profile.costs["Dc.drawBitmap2.write"]) return undefined;
  const { pixels, scale, sine } = placed(st, x, y, w, h, m);
  const step = scale ? 1 / scale : 0;
  const bytesPassed = pixels * step * Math.sqrt(Math.max(0, 1 - sine * sine)) * storedBytes(sim, b), rowChanges = pixels * Math.min(1, step * sine);
  return sim.cost("Dc.drawBitmap2.offscreen") + sim.cost("Dc.bufferTarget", { pixels: st.cv.w * st.cv.h })
    + sim.cost("Dc.drawBitmap2.write", { bytes: pixels * storedBytes(sim, st.bitmap) }) + sim.cost("Dc.drawBitmap2.read", { bytes: bytesPassed }) + sim.cost("Dc.drawBitmap2.rowChange", { items: rowChanges })
    + (bilinear && sim.profile.costs["Dc.drawBitmap2.rowChange.bilinear"] ? sim.cost("Dc.drawBitmap2.rowChange.bilinear", { items: rowChanges }) : 0);
}

function screenDraw(sim: Simulator, call: string, price: string, gpu: GpuDraw, chargedUs: number): ScreenDraw {
  const { image } = gpu, { costs } = sim.profile, gpuUs = gpuWork(gpu, costs).us;
  const gpuWith = (change: Partial<GpuImage>) => (image ? gpuWork({ ...gpu, image: { ...image, ...change } }, costs).us : gpuUs);
  const callUs = (key: string) => (costs[key] ? costOf(costs[key], { pixels: 0 }) : 0);
  const fromResourceUs = image && price === "Dc.drawBitmap.resource" ? callUs(price) + callUs("Dc.drawBitmap.resource.inApp") - callUs(call === price ? "Dc.drawBitmap" : call) : 0;
  return {
    call: call.replace(/^Dc\.(\w+).*/, "$1"), gpuUs,
    smoothedUs: image?.bilinear ? gpuUs - gpuWith({ bilinear: false }) : 0,
    uncopiedUs: fromResourceUs && image?.pixels ? fromResourceUs + gpuUs - gpuWith({ key: "Gpu.image.buffer" }) : 0,
    offScreenUs: image && !image.pixels ? chargedUs : 0,
  };
}

function charge(sim: Simulator, st: DcState, name: string, px0: number, paint: Paint | null,
  extra: Partial<Pick<DrawDetails, "vertices" | "source" | "destination" | "sourceRect" | "transform">>
    & Pick<CostSizes, "chars" | "spaces" | "missingChars" | "glyphPixels">
    & { extras?: string[]; area?: number; price?: string; gpu?: GpuDraw; offscreenUs?: number } = {}): number {
  const pixels = st.r.pixels - px0;
  if (!st.isScreen) sim.waitToChange(st.cv);
  sim.pixelsDrawn += pixels;
  sim.glyphPixelsDrawn += extra.glyphPixels ?? 0;
  const { gpu } = extra;
  const shown = { pixels: st.isScreen ? 0 : pixels };
  const colourful = !st.isScreen && paint && !paint.tex && gpu ? colouredIntoBuffer(st, name, gpu, extra.vertices) : undefined;
  let us = colourful ?? sim.cost(extra.price ?? name, { ...extra, ...shown });
  if (st.isScreen && (extra.price ?? name) === "Dc.drawBitmap.resource") us += sim.cost("Dc.drawBitmap.resource.inApp");
  // Clipping doesn't make a shape free: the watch still pays a little for
  // every pixel of the shape it clips away.
  // Only with a clip set: the area is the shape's bounding box, which
  // would overcount round shapes that aren't clipped at all.
  const cl = st.r.clip;
  if (st.clipped && extra.area && extra.area > pixels) {
    if (!st.isScreen) us += sim.cost("Dc.clipDiscard", { pixels: extra.area - pixels });
    else if (gpu) gpu.discardedPixels = extra.area - pixels;
  }
  if (!st.isScreen && colourful === undefined) us += extra.offscreenUs !== undefined ? extra.offscreenUs : sim.profile.costs[name + ".offscreen"] ? sim.cost(name + ".offscreen", { pixels }) : gpu ? sim.gpuWork(gpu).us : 0;
  if (!st.isScreen && paint && sim.profile.costs["Dc.bufferTarget"]) us += sim.cost("Dc.bufferTarget", { pixels: st.cv.w * st.cv.h });
  // Anti-aliased shapes cost extra per pixel; bitmap options cost extra per call.
  // Anti-aliasing: a shape-specific entry if measured (big AA polygons are
  // faster than plain ones on the watch), else the generic one.
  if (st.r.aa && paint) us += sim.cost(sim.profile.costs[name + ".aa"] ? name + ".aa" : "Dc.aa", shown);
  for (const x of extra.extras ?? []) us += sim.cost(x, shown);
  if (paint?.tex) {
    us += sim.cost("Dc.texturedFill", { ...shown, textureCopies: gpu?.textureCopies });
    if (paint.tex.buffered) us += sim.cost("Dc.bitmapSource", { pixels: paint.tex.bmp.w * paint.tex.bmp.h });
    if (name === "Dc.fillPolygon") us += sim.cost("Dc.texturedFill.polygon", shown);
    if (!st.isScreen) us += sim.cost("Dc.texturedFill.offscreen", { pixels });
    const t = paint.tex.bmp;
    const pow2 = (n: number) => (n & (n - 1)) === 0;
    if (pixels > 100_000 && (!pow2(t.w) || !pow2(t.h) || t.w * t.h < 64)) {
      sim.warn(
        "hazard",
        `${name} with a ${t.w}x${t.h} BitmapTexture over ${pixels} px (${sim.vm.where()}): a full-screen fill with a tiny non-power-of-two texture hung a real fenix 9 Pro (Sprite Lab CRT filter, Nov 2026). Test this on the watch before relying on it.`,
      );
    }
  } else if (paint && paint.color >>> 24 !== 255) us += sim.cost("Dc.alphaFill", shown);
  // Fitted adjustments can be negative; a call never takes less than nothing.
  const trace = sim.frameTrace?.active ? sim.frameTrace : undefined;
  const ts = trace ? sim.now() : 0;
  const charged = Math.max(0, us);
  sim.charge(name, charged);
  sim.overdraw?.draw(st.cv, name, pixels, charged, () => sim.vm.where());
  trace?.draw(name, ts, sim.now(), {
    pixels, target: st.isScreen ? "screen" : "buffer", clip: { ...cl },
    vertices: extra.vertices, source: extra.source, destination: extra.destination,
    sourceRect: extra.sourceRect, transform: extra.transform,
  });
  if (!st.isScreen) sim.perfTrace?.bufferDraw(st.cv, charged, true, () => sim.vm.where());
  else if (gpu) {
    if (!sim.assuming) sim.perfTrace?.screenDraw(sim.vm.frames.at(-1)?.pc ?? -1, () => sim.vm.where(), screenDraw(sim, name, extra.price ?? name, gpu, charged));
    sim.queueOnGpu(gpu);
  }
  return charged;
}

function colouredIntoBuffer(st: DcState, name: string, { pixels, rows }: GpuDraw, vertices?: number): number | undefined {
  const { sim } = st, { costs, facts } = sim.profile;
  if (!costs["Dc.fillRectangle.intoBuffer"] || (!st.colourSetInThisCallback && !facts?.uncolouredBufferDrawsCostTheSame)) return undefined;
  const timed = `${name}.intoBuffer`;
  if (costs[timed]) return sim.cost(timed, { pixels, rows, vertices });
  const rectanglesExtra = sim.cost("Dc.fillRectangle.intoBuffer", { pixels, rows }) - sim.cost("Dc.fillRectangle", {});
  return sim.cost(name, {}) + rectanglesExtra;
}

interface Box {
  x0: number;
  y0: number;
  xEnd: number;
  yEnd: number;
}

function bounds(cs: Contour[]): Box {
  let x0 = Infinity, y0 = Infinity, xEnd = -Infinity, yEnd = -Infinity;
  for (const c of cs) for (let i = 0; i + 1 < c.length; i += 2) {
    const x = c[i]!, y = c[i + 1]!;
    if (x < x0) x0 = x;
    if (x > xEnd) xEnd = x;
    if (y < y0) y0 = y;
    if (y > yEnd) yEnd = y;
  }
  return { x0, y0, xEnd, yEnd };
}

const boxArea = (b: Box) => (b.xEnd > b.x0 && b.yEnd > b.y0 ? Math.round((b.xEnd - b.x0) * (b.yEnd - b.y0)) : 0);

export function installGraphics(vm: VM, sim: Simulator) {
  const radialDirections = Object.entries(sim.api.scopes["Toybox.Graphics"] ?? {}).flatMap(([name, m]) => (name.startsWith("RADIAL_TEXT_DIRECTION_") ? [m.value] : []));
  const clockwise = sim.api.scopes["Toybox.Graphics"]?.RADIAL_TEXT_DIRECTION_CLOCKWISE?.value;
  const G = vm.nativeModule("Toybox.Graphics");
  const Dc = vm.nativeClass("Toybox.Graphics.Dc");

  const drawnBitmap = (v: Value): BitmapNat =>
    v instanceof MObj ? bitmapOf(v) : vm.throwException("Toybox.Lang.UnexpectedTypeException", "UnexpectedTypeException: Expected an object of type WatchUi.BitmapResource");
  const symTransform = sym(vm, "transform");
  const symBitmapX = sym(vm, "bitmapX");
  const symBitmapY = sym(vm, "bitmapY");
  const symBitmapWidth = sym(vm, "bitmapWidth");
  const symBitmapHeight = sym(vm, "bitmapHeight");
  const symTintColor = sym(vm, "tintColor");
  const symBlendMode = sym(vm, "blendMode");
  const symFilterMode = sym(vm, "filterMode");

  const shape = (name: string, f: (st: DcState, a: Value[]) => { contours: Contour[]; paint: Paint; vertices?: number; path?: Contour; thenDraw?: () => void }) =>
    vm.defNative(Dc, name, (_vm, self, a) => {
      const st = dc(self);
      const px0 = st.r.pixels;
      const { contours, paint, vertices, path, thenDraw } = f(st, a);
      snapTexture(paint);
      if (!st.unseenShape(paint)) {
        st.r.fill(contours, path ? anchoredTo([path], contours, paint) : paint, st.smoothsShapes);
        if (thenDraw) {
          const { pixels } = st.r;
          thenDraw();
          st.r.pixels = pixels;
        }
      }
      const box = bounds(contours);
      charge(sim, st, `Dc.${name}`, px0, paint, { vertices, area: boxArea(box), gpu: shapeWork(st, `Dc.${name}`, box, paint) });
      return null;
    });

  vm.defFns(Dc, {
    initialize: () => null,
    getWidth: (_vm, self) => dc(self).cv.w,
    getHeight: (_vm, self) => dc(self).cv.h,
    setColor: (_vm, self, a) => {
      const st = dc(self);
      st.fg = opaque(A(a, 0));
      st.bg = opaque(A(a, 1));
      if (st.fg !== null) {
        st.fill = { color: st.fg };
        st.stroke = { color: st.fg };
      } else {
        st.fill = { color: 0 };
        st.stroke = { color: 0 };
      }
      const us = chargeState(sim, st, "Dc.setColor");
      st.colourSetAt = sim.clock;
      if (!st.isScreen) sim.perfTrace?.bufferDraw(st.cv, us, false, () => sim.vm.where());
      return null;
    },
    setFill: (_vm, self, a) => {
      dc(self).fill = paintOf(sim, A(a, 0));
      sim.charge("Dc.setFill", sim.cost("Dc.setFill"));
      return null;
    },
    setStroke: (_vm, self, a) => {
      dc(self).stroke = paintOf(sim, A(a, 0));
      sim.charge("Dc.setStroke", sim.cost("Dc.setStroke"));
      return null;
    },
    setPenWidth: (_vm, self, a) => {
      const width = px(a, 0);
      if (!(width >= 1)) throw new VmError("Invalid Value", `setPenWidth(${width}): a pen is at least 1 wide`);
      dc(self).pen = width;
      return null;
    },
    setAntiAlias: (vm, self, a) => {
      if (dc(self).bitmap?.paletted) vm.throwException("Toybox.Graphics.InvalidPaletteException", "Anti aliased primitives cannot be drawn to a paletted buffer");
      chargeState(sim, dc(self), "Dc.setAntiAlias");
      dc(self).r.aa = A(a, 0) === true;
      return null;
    },
    setBlendMode: (_vm, self, a) => {
      dc(self).r.bitmapBlend = N(a, 0);
      return null;
    },
    setClip: (_vm, self, a) => {
      chargeState(sim, dc(self), "Dc.setClip");
      dc(self).r.setClip(px(a, 0), px(a, 1), px(a, 2), px(a, 3));
      return null;
    },
    clearClip: (_vm, self) => {
      chargeState(sim, dc(self), "Dc.clearClip");
      dc(self).r.clearClip();
      return null;
    },
    clear: (_vm, self) => {
      clearDc(sim, dc(self));
      return null;
    },
    fillRectangle: (_vm, self, a) => {
      const st = dc(self);
      const px0 = st.r.pixels;
      let paint = st.fill;
      if (st.bitmap?.paletted && !paint.tex && paint.color === 0) {
        sim.warn("hazard", palettedTransparentHazard(sim.vm.where(), "fillRectangle"));
        paint = { color: 0xffffffff };
      }
      snapTexture(paint);
      if (paint.tex) st.r.fill([[px(a, 0), px(a, 1), px(a, 0) + px(a, 2), px(a, 1), px(a, 0) + px(a, 2), px(a, 1) + px(a, 3), px(a, 0), px(a, 1) + px(a, 3)]], paint, false);
      else if (!st.unseenShape(paint)) st.r.fillRect(px(a, 0), px(a, 1), px(a, 2), px(a, 3), paint);
      const box = { x0: px(a, 0), y0: px(a, 1), xEnd: px(a, 0) + px(a, 2), yEnd: px(a, 1) + px(a, 3) };
      charge(sim, st, "Dc.fillRectangle", px0, paint, { area: boxArea(box), gpu: shapeWork(st, "Dc.fillRectangle", box, paint) });
      return null;
    },
    drawPoint: (_vm, self, a) => {
      const st = dc(self);
      const px0 = st.r.pixels;
      snapTexture(st.stroke);
      st.r.fillRect(px(a, 0), px(a, 1), 1, 1, st.stroke);
      charge(sim, st, "Dc.drawPoint", px0, st.stroke, { gpu: shapeWork(st, "Dc.drawPoint", { x0: px(a, 0), y0: px(a, 1), xEnd: px(a, 0) + 1, yEnd: px(a, 1) + 1 }) });
      return null;
    },
    drawText: (_vm, self, a) => {
      const justify = A(a, 4) === null ? 2 : Math.trunc(N(a, 4));
      if (!(justify >= 0 && justify <= ALL_JUSTIFY_FLAGS)) throw new VmError("Invalid Value", `drawText: ${justify} is not a justification`);
      drawTextAt(sim, dc(self), px(a, 0), px(a, 1), A(a, 2), sim.vm.str(A(a, 3)), justify);
      return null;
    },
    getTextWidthInPixels: (vm, self, a) => {
      const text = A(a, 0);
      if (!isStr(text)) vm.typeMismatch("String", text);
      chargeState(sim, dc(self), "Dc.getTextWidthInPixels", String(text).length);
      return textDimensions(sim, vm.str(text), A(a, 1))[0];
    },
    getTextDimensions: (_vm, self, a) => {
      const text = sim.vm.str(A(a, 0));
      chargeState(sim, dc(self), "Dc.getTextDimensions", text.length);
      return textDimensions(sim, text, A(a, 1));
    },
    getFontHeight: (_vm, _self, a) => fontMetricsFor(sim, A(a, 0)).height,
    drawLine: (_vm, self, a) => {
      const st = dc(self);
      const px0 = st.r.pixels;
      const x0 = px(a, 0) + 0.5, y0 = px(a, 1) + 0.5, x1 = px(a, 2) + 0.5, y1 = px(a, 3) + 0.5;
      snapTexture(st.stroke);
      if (!st.unseenShape(st.stroke)) {
        if (st.pen <= 1 && !st.smoothsShapes) bresenham(st.r, st.stroke, Math.round(x0 - 0.5), Math.round(y0 - 0.5), Math.round(x1 - 0.5), Math.round(y1 - 0.5));
        else {
          const onWholePixels = !st.r.aa && st.pen % 2 === 1 && (x0 === x1 || y0 === y1), line = penLine(st, st.stroke, x0, y0, x1, y1, st.pen);
          if (line) st.r.fill([line], anchoredTo([[x0, y0, x1, y1]], [line], st.stroke), st.smoothsShapes && !onWholePixels);
        }
      }
      const pad = st.pen / 2;
      const box = { x0: Math.min(x0, x1) - pad, y0: Math.min(y0, y1) - pad, xEnd: Math.max(x0, x1) + pad, yEnd: Math.max(y0, y1) + pad };
      charge(sim, st, "Dc.drawLine", px0, st.stroke, { gpu: shapeWork(st, "Dc.drawLine", box, st.stroke) });
      return null;
    },
    drawBitmap: (_vm, self, a) => {
      const st = dc(self);
      const px0 = st.r.pixels;
      const b = drawnBitmap(A(a, 2));
      refuseForeignColours(st, b);
      drawResource(st, b);
      snapPalette(b);
      if (!st.unseen) blit(st.r, b.misread ? misreadFourBit(b.canvas) : b.canvas, px(a, 0), px(a, 1));
      charge(sim, st, b.kind === "resource" && sim.profile.costs["Dc.drawBitmap.resource"] ? "Dc.drawBitmap.resource" : "Dc.drawBitmap", px0, null, { extras: b.paletted && b.kind === "buffered" ? ["Dc.drawBitmap.paletted"] : [],
        gpu: onGpu(st, b, px(a, 0), px(a, 1), b.canvas.w, b.canvas.h), offscreenUs: copyUs(st, b, px(a, 0), px(a, 1), b.canvas.w, b.canvas.h),
        source: sim.frameTrace?.active ? { width: b.canvas.w, height: b.canvas.h, kind: b.kind } : undefined });
      chargeSource(st, A(a, 2), b);
      return null;
    },
    drawScaledBitmap: (_vm, self, a) => {
      const st = dc(self);
      const px0 = st.r.pixels;
      const b = drawnBitmap(A(a, 4));
      refuseForeignColours(st, b);
      drawResource(st, b);
      snapPalette(b);
      const sx = px(a, 2) / b.canvas.w, sy = px(a, 3) / b.canvas.h;
      if (st.r.bitmapBlend !== 0) {
        sim.warn("hazard", `drawScaledBitmap at ${sim.vm.where()}: ignores setBlendMode on the watch and draws source-over; use drawBitmap or ARGB alpha instead`);
      }
      if (!st.unseen) blit(st.r, b.canvas, px(a, 0), px(a, 1), { m: [sx, 0, 0, sy, 0, 0], ignoreBlend: true });
      const price = onScreenPrice(st, b), gpu = onGpu(st, b, px(a, 0), px(a, 1), b.canvas.w, b.canvas.h, [sx, 0, 0, 0, sy, 0], true);
      charge(sim, st, "Dc.drawScaledBitmap", px0, null, sim.frameTrace?.active ? {
        price, gpu, source: { width: b.canvas.w, height: b.canvas.h, kind: b.kind },
        destination: { x: px(a, 0), y: px(a, 1) }, transform: [sx, 0, 0, 0, sy, 0],
      } : { price, gpu });
      if (!st.isScreen && b.paletted && b.kind === "buffered") sim.charge("Dc.drawScaledBitmap.paletted", Math.max(0, sim.cost("Dc.drawScaledBitmap.paletted", { pixels: b.canvas.w * b.canvas.h })));
      chargeSource(st, A(a, 4), b);
      return null;
    },
    drawOffsetBitmap: (_vm, self, a) => {
      const st = dc(self);
      const px0 = st.r.pixels;
      const b = drawnBitmap(A(a, 6));
      const right = px(a, 2) + px(a, 4), bottom = px(a, 3) + px(a, 5);
      if (right > b.canvas.w || bottom > b.canvas.h) vm.throwException("Toybox.Lang.InvalidValueException", "The offset draw parameters are outside the bitmap dimensions");
      refuseForeignColours(st, b);
      drawResource(st, b);
      snapPalette(b);
      if (!st.unseen) blit(st.r, b.canvas, px(a, 0) - px(a, 2), px(a, 1) - px(a, 3), { sx: px(a, 2), sy: px(a, 3), sw: px(a, 4), sh: px(a, 5) });
      charge(sim, st, "Dc.drawBitmap", px0, null, { price: onScreenPrice(st, b), gpu: onGpu(st, b, px(a, 0), px(a, 1), px(a, 4), px(a, 5)), offscreenUs: copyUs(st, b, px(a, 0), px(a, 1), px(a, 4), px(a, 5)) });
      chargeSource(st, A(a, 6), b);
      return null;
    },
    drawBitmap2: (_vm, self, a) => {
      const st = dc(self);
      const px0 = st.r.pixels;
      const b = drawnBitmap(A(a, 2));
      drawResource(st, b);
      snapPalette(b);
      const o = A(a, 3);
      const dict = o instanceof MDict ? o : null;
      const tf = dict ? dict.get(symTransform) : null;
      if (tf !== null && !vm.isA(tf, vm.nativeClass("Toybox.Graphics.AffineTransform"))) vm.throwException("Toybox.Lang.UnexpectedTypeException", "Expected AffineTransform");
      if (st.bitmap?.bpp !== undefined && st.bitmap.bpp < 8) vm.throwException("Toybox.Lang.InvalidValueException", "Target must be at least 8bpp");
      // The watch refuses a paletted BufferedBitmap here (probe paletteOps).
      if (b.paletted && b.kind === "buffered") {
        sim.warn("hazard", `drawBitmap2 of a paletted BufferedBitmap (${sim.vm.where()}) throws "Source must not use a color palette" on the watch. Use drawBitmap, or drawScaledBitmap to scale it`);
        vm.throwException("Toybox.Lang.InvalidValueException", "Source must not use a color palette");
      }
      // The fenix 9 Pro refuses paletted resources here (4- and 8-bit; the
      // compiler palettes a bitmap by default), with the message below.
      // drawBitmap draws them fine. Garmin's docs don't say so.
      if (b.kind === "resource" && b.paletted) {
        sim.warn("hazard", `drawBitmap2 with a ${b.bpp}-bit paletted resource (${sim.vm.where()}) throws on a real fenix 9 Pro. Set automaticPalette="false" on the bitmap, or use drawBitmap`);
        vm.throwException("Toybox.Lang.InvalidValueException", "Source must not use a color palette");
      }
      const m = tf instanceof MObj ? (tf.nat.m as number[]) : null;
      // A source rectangle outside the bitmap throws (Garmin's simulator,
      // and the docs).
      const bxOpt = dict ? dict.get(symBitmapX) : null;
      const byOpt = dict ? dict.get(symBitmapY) : null;
      const bwOpt = dict ? dict.get(symBitmapWidth) : null;
      const bhOpt = dict ? dict.get(symBitmapHeight) : null;
      const whole = (v: Value) => Math.trunc(toNum(v));
      const sx = bxOpt === null ? 0 : whole(bxOpt), sy = byOpt === null ? 0 : whole(byOpt);
      const sw = bwOpt === null ? b.canvas.w - sx : whole(bwOpt), sh = bhOpt === null ? b.canvas.h - sy : whole(bhOpt);
      if (!(sx >= 0 && sy >= 0 && sw >= 0 && sh >= 0 && sx + sw <= b.canvas.w && sy + sh <= b.canvas.h))
        vm.throwException("Toybox.Lang.InvalidValueException", "The offset draw parameters are outside the bitmap dimensions");
      const tint = dict ? dict.get(symTintColor) : null;
      const blend = dict ? dict.get(symBlendMode) : null;
      if (blend !== null) sim.warn("hazard", `drawBitmap2(..., { :blendMode }) at ${sim.vm.where()}: drawBitmap2 has no :blendMode option and draws source-over; call dc.setBlendMode before it instead`);
      const filterOpt = dict ? dict.get(symFilterMode) : null;
      const bilinear = filterOpt !== null && toNum(filterOpt) === 1;
      if (filterOpt !== null && toNum(filterOpt) > 1) vm.throwException("Toybox.Lang.InvalidValueException", "The specified filterMode is not valid");
      const dx = px(a, 0), dy = px(a, 1);
      if (!b.misread && !st.unseen) blit(st.r, b.canvas, dx, dy, {
        sx: bxOpt === null ? undefined : sx,
        sy: byOpt === null ? undefined : sy,
        sw: bwOpt === null ? undefined : sw,
        sh: bhOpt === null ? undefined : sh,
        m: m ? [m[0]!, m[1]!, m[3]!, m[4]!, m[2]!, m[5]!] : null,
        tint: tint === null ? null : (toNum(tint) & 0xffffff),
        bilinear,
      });
      const extras: string[] = [];
      if (m) extras.push("Dc.drawBitmap2.transform");
      if (bilinear) extras.push("Dc.drawBitmap2.bilinear");
      if (tint !== null) extras.push("Dc.drawBitmap2.tint");
      if (blend !== null) extras.push("Dc.drawBitmap2.blend");
      const sliced = bwOpt !== null || bhOpt !== null || bxOpt !== null || byOpt !== null;
      if (sliced) extras.push("Dc.drawBitmap2.slice");
      const png = sliced && b.kind === "resource" && sim.res.format.get(b.canvas)?.packing === "png";
      const src = b.canvas.w * b.canvas.h;
      const left = dx + (m ? m[0]! * sx + m[1]! * sy : sx), top = dy + (m ? m[3]! * sx + m[4]! * sy : sy);
      const price = onScreenPrice(st, b), gpu = onGpu(st, b, left, top, sw, sh, m ?? undefined, bilinear), offscreenUs = turnUs(st, b, left, top, sw, sh, m ?? undefined, bilinear);
      charge(sim, st, "Dc.drawBitmap2", px0, null, sim.frameTrace?.active ? {
        extras, price, gpu, offscreenUs, source: { width: b.canvas.w, height: b.canvas.h, kind: b.kind },
        destination: { x: dx, y: dy }, sourceRect: { x: sx, y: sy, width: sw, height: sh },
        transform: m?.slice(),
      } : { extras, price, gpu, offscreenUs });
      chargeSource(st, A(a, 2), b);
      const pngUs = png ? Math.max(0, sim.cost("Dc.drawBitmap2.png", { pixels: src })) : 0;
      if (st.isScreen) {
        if (pngUs) chargeDrawn(st, "Dc.drawBitmap2.png", pngUs);
      } else if (b.kind === "resource") {
        // Into a BufferedBitmap a resource costs whichever is larger: a flat
        // extra on top of the buffer overhead, or a cost that grows with the
        // whole source and its packing (a small sheet and a 256x104 PNG atlas
        // both cost ~1.47 ms there). Without a source rectangle that cost is
        // a flat extra plus a little per pixel drawn.
        const size = !sliced && sim.profile.costs["Dc.drawBitmap2.resourceWhole"]
          ? Math.max(0, sim.cost("Dc.drawBitmap2.resourceWhole", { pixels: st.r.pixels - px0 }))
          : Math.max(0, sim.cost("Dc.drawBitmap2.resource", { pixels: src })) + pngUs;
        const flat = sim.profile.costs["Dc.drawBitmap2.resource.offscreen"] ? sim.cost("Dc.drawBitmap2.resource.offscreen") : 0;
        sim.charge("Dc.drawBitmap2.resource.offscreen", Math.max(flat, size - (flat ? sim.cost("Dc.drawBitmap2.offscreen") : 0)));
      }
      return null;
    },
    drawAngledText: (vm, self, a) => {
      needVectorFont(vm, A(a, 2), "drawAngledText");
      const [x, y, flags, degrees] = numbers(vm, a, 0, 1, 4, 5), { before, centred } = justification(flags!, "drawAngledText");
      return drawTurned(sim, dc(self), "Dc.drawAngledText", textArgument(vm, A(a, 3)), (r, text, color) => fontFor(sim, A(a, 2)).drawAngled(r, x!, y!, text, before, centred, degrees!, color));
    },
    drawRadialText: (vm, self, a) => {
      needVectorFont(vm, A(a, 2), "drawRadialText");
      const [x, y, flags, degrees, radius, direction] = numbers(vm, a, 0, 1, 4, 5, 6, 7), { before, centred } = justification(flags!, "drawRadialText");
      if (!radialDirections.includes(direction!)) throw new VmError("Invalid Value", `drawRadialText: ${direction} is not a direction`);
      const font = fontFor(sim, A(a, 2));
      if (font.baselineRadius(radius!, centred, direction === clockwise) < 0) sim.warn("hazard", `drawRadialText with a radius of ${radius}${centred ? " and VCENTER" : ""} (${vm.where()}) draws nothing`);
      return drawTurned(sim, dc(self), "Dc.drawRadialText", textArgument(vm, A(a, 3)), (r, text, color) => font.drawCurved(r, x!, y!, text, before, centred, degrees!, radius!, direction === clockwise, color));
    },
  });

  shape("fillPolygon", (st, a) => {
    const c = polyFrom(sim.vm, A(a, 0));
    // The docs give a 64-point limit; Garmin's simulator draws more.
    if (c.length / 2 > 64) sim.warn("hazard", `fillPolygon with ${c.length / 2} points (${sim.vm.where()}): the docs allow 64; untested on the watch`);
    // Anti-aliased, the fenix 9 Pro puts the corners on pixel corners: polygons
    // sharing a horizontal edge leave no seam and a top edge is hard (MJ Probe
    // 97807b5287, AA seam page screenshot; tools/seamcheck.ts).
    return { contours: [st.smoothsShapes ? c : c.map((v) => v + 0.5)], paint: st.fill, vertices: c.length / 2, thenDraw: !st.r.aa && (!st.r.argb2222 || seeThrough(st.fill)) ? () => outlinePolygon(st, c, st.fill) : undefined };
  });
  shape("fillCircle", (st, a) => {
    const x = px(a, 0) + 0.5, y = px(a, 1) + 0.5, r = px(a, 2), path = ellipse(x, y, r, r), rim = ellipseRing(x, y, r, r, 2);
    // Anti-aliased, the fenix 9 Pro draws a 2 px outline over the circle (firmware 8.26): it is a pixel bigger, and a see-through one has a brighter rim.
    return { contours: [path], paint: st.fill, thenDraw: st.r.aa && !st.r.argb2222 ? () => st.r.fill(rim, anchoredTo([path], rim, st.fill)) : undefined };
  });
  shape("drawCircle", (st, a) => ellipseOutline(st, px(a, 0), px(a, 1), px(a, 2), px(a, 2)));
  shape("fillEllipse", (st, a) => ({ contours: [ellipse(px(a, 0) + 0.5, px(a, 1) + 0.5, px(a, 2), px(a, 3))], paint: st.fill }));
  shape("drawEllipse", (st, a) => ellipseOutline(st, px(a, 0), px(a, 1), px(a, 2), px(a, 3)));
  // The pen runs along the middle of the edge pixels, so half of a thick one falls outside, as in Garmin's simulator.
  const rectOutline = (x: number, y: number, w: number, h: number, r: number, pen: number) => {
    const out = (pen - 1) / 2, inside = (pen + 1) / 2, innerW = w - 2 * inside, innerH = h - 2 * inside;
    const outer = roundRect(x - out, y - out, w + 2 * out, h + 2 * out, r && r + pen / 2);
    return innerW > 0 && innerH > 0 ? [outer, roundRect(x + inside, y + inside, innerW, innerH, Math.max(0, r - pen / 2))] : [outer];
  };
  shape("drawRectangle", (st, a) => ({ contours: rectOutline(px(a, 0), px(a, 1), px(a, 2), px(a, 3), 0, st.pen), paint: st.stroke }));
  shape("fillRoundedRectangle", (st, a) => ({ contours: [roundRect(px(a, 0), px(a, 1), px(a, 2), px(a, 3), px(a, 4))], paint: st.fill }));
  shape("drawRoundedRectangle", (st, a) => ({ contours: rectOutline(px(a, 0), px(a, 1), px(a, 2), px(a, 3), px(a, 4), st.pen), paint: st.stroke }));
  shape("drawArc", (st, a) => {
    // Without anti-aliasing the fenix 9 Pro's arcs with an odd pen run half a pixel further in (firmware 8.26, pens 1 to 8).
    const inwards = !st.r.aa && !st.r.argb2222 && st.pen % 2 === 1 ? 0.5 : 0, band = (pen: number) => arcBand(px(a, 0) + 0.5, px(a, 1) + 0.5, px(a, 2) - inwards, pen, N(a, 4), N(a, 5), N(a, 3) === 1);
    return { contours: [band(st.pen)], paint: st.stroke, path: band(0) };
  });

  vm.defFns(G, {
    createColor: (_vm, _self, a) => ((N(a, 0) & 255) << 24) | ((N(a, 1) & 255) << 16) | ((N(a, 2) & 255) << 8) | (N(a, 3) & 255),
    createBufferedBitmap: (vm, _self, a) => {
      const ref = vm.newObject(vm.nativeClass("Toybox.Graphics.BufferedBitmapReference"));
      const unusable = bufferWithoutPixels(vm, A(a, 0));
      if (unusable) sim.warn("hazard", `${unusable} (${vm.where()}): Garmin's simulator makes the reference, and stops the app when it is used`);
      ref.nat = unusable ? { unusable } : { ref: newBuffered(vm, sim, A(a, 0)) };
      return ref;
    },
    getVectorFont: (vm, _self, a) => {
      const o = A(a, 0);
      const get = (k: string) => (o instanceof MDict ? o.get(sym(vm, k)) : null);
      const faces = get("face"), base = get("font"), size = get("size");
      let spec: FontSpec;
      if (base !== null) {
        const scale = get("scale");
        if (!(scale instanceof MFloat)) return vm.typeMismatch("Float", scale);
        const font = fontFor(sim, base);
        if (font.isBitmap) return null;
        const emPx = font.spec.emPx * scale.v;
        spec = { ...font.spec, emPx, letterPx: letterSize(emPx, sim.profile.ppi) };
      } else {
        if (faces === null) return null;
        if (size === null) return vm.typeMismatch("Number/Float/Boolean/Long/Double", size);
        const height = toNum(size);
        if (!(height >= 1)) vm.throwException("Toybox.Lang.InvalidOptionsException", "Invalid :size value provided");
        const found = vectorFont(sim, Array.isArray(faces) ? faces.map((f) => vm.str(f)) : [vm.str(faces)]);
        if (!found) return null;
        const { file, lettersFrom, standIn } = found;
        needFontFile(sim, file);
        if (standIn) sim.warn("font", standIn);
        const emPx = emOfLineHeight(file, height);
        spec = { file, emPx, letterPx: letterSize(emPx, sim.profile.ppi), lettersFrom };
      }
      const f = vm.newObject(vm.nativeClass("Toybox.Graphics.VectorFont"));
      f.nat = { spec };
      return f;
    },
    getFontHeight: (_vm, _self, a) => fontMetricsFor(sim, A(a, 0)).height,
    getFontAscent: (_vm, _self, a) => fontMetricsFor(sim, A(a, 0)).ascent,
    getFontDescent: (_vm, _self, a) => fontMetricsFor(sim, A(a, 0)).descent,
    fitTextToArea: (vm, _self, a) => {
      const text = vm.str(A(a, 0));
      const m = fontMetricsFor(sim, A(a, 1));
      return wrapTextToArea(text, m, N(a, 2), N(a, 3), !!A(a, 4));
    },
  });

  vm.nativeClass("Toybox.Graphics.VectorFont");
  const BBRef = vm.nativeClass("Toybox.Graphics.BufferedBitmapReference", "Toybox.Graphics.ResourceReference");
  vm.defFns(BBRef, {
    get: (_vm, self) => (bitmapOf(self), (self as MObj).nat.ref),
    getWidth: (_vm, self) => bitmapOf(self).canvas.w,
    getHeight: (_vm, self) => bitmapOf(self).canvas.h,
  });
  const BB = vm.nativeClass("Toybox.Graphics.BufferedBitmap");
  vm.defFns(BB, {
    initialize: (vm, self, a) => {
      if (sim.apiAllowed("Toybox.Graphics", "createBufferedBitmap")) throw new VmError("Symbol Not Found Error", "new Graphics.BufferedBitmap: this watch makes buffers with Graphics.createBufferedBitmap()");
      const made = newBuffered(vm, sim, A(a, 0));
      (self as MObj).nat = made.nat;
      return null;
    },
    getDc: (vm, self) => {
      const nat = (self as MObj).nat as BitmapNat;
      if (!nat.dc) nat.dc = new DcState(sim, nat.canvas, false, nat).obj();
      return nat.dc;
    },
    getWidth: (_vm, self) => (self as MObj).nat.canvas.w,
    getHeight: (_vm, self) => (self as MObj).nat.canvas.h,
    // Recolours every pixel: each takes the new palette's colour at its old
    // palette's index. Cost from the probe (BufferedBitmap.setPalette).
    setPalette: (vm, self, a) => {
      const nat = (self as MObj).nat as BitmapNat;
      const np = paletteColours(sim, A(a, 0));
      if (!np) return vm.throwException("Toybox.Lang.InvalidValueException", "setPalette needs an array of colours");
      if (np.length !== nat.palette?.length) return vm.throwException("Toybox.Graphics.InvalidPaletteException", "New palette size does not match the existing palette");
      repalette(nat, np);
      nat.palette = np;
      nat.paletted = true;
      nat.paletteValue = A(a, 0);
      sim.charge("BufferedBitmap.setPalette", sim.cost("BufferedBitmap.setPalette", { pixels: nat.canvas.w * nat.canvas.h, items: np.length }));
      return null;
    },
    getPalette: (_vm, self) => {
      const given = ((self as MObj).nat as BitmapNat).paletteValue;
      return Array.isArray(given) ? given.map((c) => (typeof c === "number" && c !== COLOR_TRANSPARENT ? c & panelMask(sim.profile) : c)) : null;
    },
    isCached: () => false,
  });
  const BR = vm.nativeClass("Toybox.WatchUi.BitmapResource");
  vm.defFns(BR, {
    getWidth: (_vm, self) => (self as MObj).nat.canvas.w,
    getHeight: (_vm, self) => (self as MObj).nat.canvas.h,
  });
  const BRef = vm.nativeClass("Toybox.Graphics.BitmapReference", "Toybox.Graphics.ResourceReference");
  vm.defFns(BRef, {
    get: (vm, self) => {
      const nat = (self as MObj).nat as BitmapNat;
      needRoom(sim, nat);
      const bytes = bytesOf(sim, nat);
      if (nat.kind === "resource") decode(sim, nat, bytes);
      if (nat.resource) return nat.resource;
      const resource = (nat.resource = vm.newObject(BR));
      resource.nat = nat.kind === "resource" ? { ...nat, lockedBytes: bytes } : nat;
      return resource;
    },
    getWidth: (_vm, self) => (needRoom(sim, (self as MObj).nat), (self as MObj).nat.canvas.w),
    getHeight: (_vm, self) => (needRoom(sim, (self as MObj).nat), (self as MObj).nat.canvas.h),
  });

  vm.defFns(vm.nativeClass("Toybox.Graphics.FontReference", "Toybox.Graphics.ResourceReference"), { get: (_vm, self) => (self as MObj).nat.resource });

  const Tex = vm.nativeClass("Toybox.Graphics.BitmapTexture");
  vm.defFns(Tex, {
    initialize: (vm, self, a) => {
      const o = A(a, 0);
      const get = (k: string) => (o instanceof MDict ? o.get(sym(vm, k)) : null);
      if (o === null) vm.typeMismatch("Object/Array/Dictionary/ByteArray", o);
      const src = get("bitmap");
      if (src === null) vm.throwException("Toybox.Lang.UnexpectedTypeException", "Expected a bitmap object");
      const b = bitmapOf(src instanceof MResourceId ? loadResource(vm, sim, src) : src);
      // Paletted sources work here on the fenix 9 Pro: an 8-bit resource and
      // a paletted BufferedBitmap both fill fine (probe bitmapFormats, paletteOps).
      const offset = (key: string, axis: string, side: string, size: number) => {
        const value = get(key);
        const by = value === null ? 0 : toNum(value);
        if (by < 0) vm.throwException("Toybox.Lang.InvalidValueException", `The ${axis} offset should not be a negative value`);
        if (!(by < size)) vm.throwException("Toybox.Lang.InvalidValueException", `The ${axis} offset should not exceed bitmap ${side}`);
        return by;
      };
      const tex: BitmapTexture = { bmp: b.canvas, source: b, buffered: b.kind === "buffered", ox: offset("offsetX", "x", "width", b.canvas.w), oy: offset("offsetY", "y", "height", b.canvas.h) };
      (self as MObj).nat = { tex };
      return null;
    },
    setOffset: (_vm, self, a) => {
      const t = (self as MObj).nat.tex;
      t.ox = toNum(A(a, 0));
      t.oy = toNum(A(a, 1));
      return null;
    },
  });

  const AT = vm.nativeClass("Toybox.Graphics.AffineTransform");
  const M = (self: Value) => (self as MObj).nat.m as number[];
  const mul = (x: number[], y: number[]) => [
    x[0]! * y[0]! + x[1]! * y[3]!, x[0]! * y[1]! + x[1]! * y[4]!, x[0]! * y[2]! + x[1]! * y[5]! + x[2]!,
    x[3]! * y[0]! + x[4]! * y[3]!, x[3]! * y[1]! + x[4]! * y[4]!, x[3]! * y[2]! + x[4]! * y[5]! + x[5]!,
  ];
  const post = (self: Value, t: number[]) => {
    (self as MObj).nat.m = mul(M(self), t);
    return null;
  };
  const setm = (self: Value, t: number[]) => {
    (self as MObj).nat.m = t;
    return null;
  };
  vm.defFns(AT, {
    initialize: (_vm, self) => {
      (self as MObj).nat = { m: [1, 0, 0, 0, 1, 0] };
      return null;
    },
    setMatrix: (_vm, self, a) => {
      const m = A(a, 0);
      if (!Array.isArray(m)) vm.throwException("Toybox.Lang.UnexpectedTypeException", "setMatrix takes an Array");
      if ((m as Value[]).length !== 6) vm.throwException("Toybox.Lang.InvalidValueException", "The specified array length is incorrect");
      return setm(self, (m as Value[]).map((v) => toNum(v)));
    },
    getMatrix: (_vm, self) => M(self).map((v) => new MFloat(Math.fround(v))),
    setToScale: (_vm, self, a) => setm(self, [N(a, 0), 0, 0, 0, N(a, 1), 0]),
    setToTranslation: (_vm, self, a) => setm(self, [1, 0, N(a, 0), 0, 1, N(a, 1)]),
    setToRotation: (_vm, self, a) => {
      const c = Math.cos(N(a, 0)), s = Math.sin(N(a, 0));
      return setm(self, [c, -s, 0, s, c, 0]);
    },
    setToShear: (_vm, self, a) => setm(self, [1, N(a, 0), 0, N(a, 1), 1, 0]),
    scale: (_vm, self, a) => post(self, [N(a, 0), 0, 0, 0, N(a, 1), 0]),
    translate: (_vm, self, a) => post(self, [1, 0, N(a, 0), 0, 1, N(a, 1)]),
    rotate: (_vm, self, a) => {
      const c = Math.cos(N(a, 0)), s = Math.sin(N(a, 0));
      return post(self, [c, -s, 0, s, c, 0]);
    },
    shear: (_vm, self, a) => post(self, [1, N(a, 0), 0, N(a, 1), 1, 0]),
    concatenate: (_vm, self, a) => post(self, M(A(a, 0))),
    preConcatenate: (_vm, self, a) => setm(self, mul(M(A(a, 0)), M(self))),
    invert: (_vm, self) => {
      const [a0, b0, c0, d0, e0, f0] = M(self) as [number, number, number, number, number, number];
      const det = a0 * e0 - b0 * d0;
      if (!det) vm.throwException("Toybox.Lang.ValueOutOfBoundsException", "The matrix could not be inverted");
      return setm(self, [e0 / det, -b0 / det, (b0 * f0 - c0 * e0) / det, -d0 / det, a0 / det, (c0 * d0 - a0 * f0) / det]);
    },
    transformPoint: (vm, self, a) => {
      const m = M(self), p = A(a, 0) as Value[];
      if (p.length !== 2) vm.throwException("Toybox.Lang.InvalidValueException", "The specified array length is incorrect");
      const x = toNum(p[0]!), y = toNum(p[1]!);
      return [new MFloat(Math.fround(m[0]! * x + m[1]! * y + m[2]!)), new MFloat(Math.fround(m[3]! * x + m[4]! * y + m[5]!))];
    },
  });
}

function sym(vm: VM, name: string): MSym {
  return vm.sym(vm.idOf(name));
}

function paintOf(sim: Simulator, v: Value): Paint {
  if (v instanceof MObj && v.nat?.tex) return { color: 0xffffffff, tex: v.nat.tex };
  const c = toNum(v) | 0;
  if (c === COLOR_TRANSPARENT) return { color: 0 };
  sim.checkFillAlpha(c);
  return { color: c >>> 0 };
}

function palettedTransparentHazard(where: string, op: string): string {
  return `${op} with COLOR_TRANSPARENT on a paletted BufferedBitmap (${where}): the watch treats COLOR_TRANSPARENT (-1) as 0xFFFFFF instead of transparent (MJ PalTest, firmware 7.22). Keep a fresh buffer, or clear to an opaque index-0 colour and swap index 0 to COLOR_TRANSPARENT with setPalette()`;
}

export function clearDc(sim: Simulator, st: DcState) {
  noteBufferCleared(st);
  const c = st.r.clip;
  if (!st.isScreen && c.x0 === 0 && c.y0 === 0 && c.xEnd === st.cv.w && c.yEnd === st.cv.h) sim.overdraw?.begin(st.cv);
  const px0 = st.r.pixels;
  let color = st.bg ?? (st.cv.hasAlpha ? 0 : 0xff000000);
  if (st.bitmap?.paletted && st.bg === null) {
    sim.warn("hazard", palettedTransparentHazard(sim.vm.where(), "clear"));
    color = 0xffffffff;
  }
  st.r.clear(color);
  if (st.isScreen && !st.clipped) sim.cutTexts.cleared();
  const offscreenUs = !st.isScreen && sim.profile.costs["Dc.clear.byBytes"] ? sim.cost("Dc.clear.byBytes", { pixels: (st.r.pixels - px0) * storedBytes(sim, st.bitmap) }) : undefined;
  charge(sim, st, "Dc.clear", px0, null, { offscreenUs, gpu: shapeWork(st, "Dc.clear", { x0: 0, y0: 0, xEnd: st.cv.w, yEnd: st.cv.h }) });
}

// dc.drawText, also used by the Text/TextArea/Button drawables so they pay
// the same measured costs. fg/bg default to the Dc's colours.
export function drawTextAt(sim: Simulator, st: DcState, x0: number, y0: number, fontV: Value, text: string, just: number, fg: number | null = st.fg, bg: number | null = st.bg) {
  const px0 = st.r.pixels;
  const font = fontFor(sim, fontV);
  if (font.antiAliased && st.bitmap?.paletted) sim.vm.throwException("Toybox.Lang.Exception", "Anti-aliased font cannot be drawn to a paletted buffer");
  const lines = text.split("\n");
  const w = Math.max(...lines.map((l) => font.width(l)));
  const h = font.height * lines.length + LINE_GAP * (lines.length - 1);
  const isCentred = (just & 3) === 1, isRight = (just & 3) === 0, half = font.isBitmap ? (n: number) => Math.floor(n / 2) : (n: number) => n / 2;
  // The fenix 9 Pro fills a TrueType line's background one pixel lower than the line (firmware 8.26, FontSheet).
  const top = (just & 4 ? y0 - half(h) : y0) + (font.isBitmap ? 1 : 0), boxDown = font.isBitmap ? 0 : 1;
  let bgPixels = 0;
  lines.forEach((l, i) => {
    const w = font.width(l), x = Math.round(isCentred ? x0 - half(w) : isRight ? x0 - w + 1 : x0), y = Math.round(top + i * (font.height + LINE_GAP));
    const before = st.r.pixels;
    if (bg !== null && bg >>> 24 && w > 0) st.r.fillRect(x, y + boxDown, w, font.height, { color: bg });
    bgPixels += st.r.pixels - before;
    if (fg === null) return;
    font.draw(st.r, x, y, l, fg);
    if (st.isScreen) sim.cutTexts.drawn({ font, text: l, color: fg, x, y, anchor: `${x0},${y0},${just},${i}` }, () => sim.vm.where(), sim.visibleScreen(), st.r.clip, sim.clock);
  });
  const custom = font.isResource && !!sim.profile.costs["Dc.drawText.custom"];
  const digits = !custom && !!sim.profile.costs["Dc.drawText.number"] && isNumberFont(sim, font);
  const glyphPixels = st.r.pixels - px0 - bgPixels;
  const offscreenUs = !st.isScreen && !custom && sim.profile.costs["Dc.drawText.intoBuffer"] && (st.colourSetInThisCallback || sim.profile.facts?.uncolouredBufferDrawsCostTheSame) ? sim.cost("Dc.drawText.intoBuffer", { pixels: st.cv.w * st.cv.h }) : undefined;
  let us = charge(sim, st, "Dc.drawText", px0, null, { offscreenUs, ...(digits ? digitWork(sim, st, text, glyphPixels) : textWork(st, text, glyphPixels)), glyphPixels, ...charsByCost(custom && sim.profile.costs["Dc.drawText.custom"]!.perMissingChar ? font.cft : null, text), price: custom ? "Dc.drawText.custom" : digits ? "Dc.drawText.number" : undefined });
  if (lines.length > 1) {
    const more = sim.cost(custom ? "Dc.drawText.custom.line" : digits ? "Dc.drawText.number" : "Dc.drawText") * (lines.length - 1);
    sim.charge("Dc.drawText", more);
    us += more;
  }
  if (st.isScreen && sim.perfTrace) {
    const box = { pixels: Math.ceil(w) * h };
    const price = (key: string) => (sim.profile.costs[key] ? costOf(sim.profile.costs[key], box) : 0);
    sim.perfTrace.text({ key: `${font.spec.file}@${font.spec.emPx} ${x0},${y0} ${just} ${fg} ${bg} ${text}`, text, us, blitUs: price("Dc.drawBitmap") + price("Dc.bitmapSource"), where: sim.vm.where() });
  }
}

function bufferSize(vm: VM, opts: Value): { w: number; h: number; copied: Canvas | null } {
  const get = (k: string) => (opts instanceof MDict ? opts.get(sym(vm, k)) : null);
  const resource = get("bitmapResource"), copied = resource instanceof MObj ? bitmapOf(resource).canvas : null;
  return copied ? { w: copied.w, h: copied.h, copied } : { w: Math.trunc(toNum(get("width") ?? 0)), h: Math.trunc(toNum(get("height") ?? 0)), copied };
}

function bufferWithoutPixels(vm: VM, opts: Value): string | null {
  const { w, h } = bufferSize(vm, opts);
  return w > 0 && h > 0 ? null : `a ${w}x${h} BufferedBitmap has no pixels`;
}

function newBuffered(vm: VM, sim: Simulator, opts: Value): MObj {
  const get = (k: string) => (opts instanceof MDict ? opts.get(sym(vm, k)) : null);
  const { w, h, copied } = bufferSize(vm, opts);
  const pal = get("palette");
  const depth = get("colorDepth");
  if (typeof depth === "number" && depth > sim.profile.bpp) vm.throwException("Toybox.Graphics.InvalidPaletteException", "Color depth cannot exceed the system palette size");
  if (Array.isArray(pal) && pal.length > MAX_PALETTE) vm.throwException("Toybox.Graphics.InvalidPaletteException", `Palette cannot exceed ${MAX_PALETTE} colors`);
  const broken = sim.profile.facts?.brokenColorDepths;
  const misread = depth === 4 && !pal && sim.profile.facts?.fourBitBuffers === "misread";
  if (typeof depth === "number" && Array.isArray(broken) && broken.includes(depth)) {
    sim.warn("device", `a ${depth}-bit BufferedBitmap (${vm.where()}) doesn't draw correctly on the ${sim.profile.name}: ${String(sim.profile.facts?.brokenColorDepthsFrom ?? "")}. This simulator ${misread ? "does the same in drawBitmap and drawBitmap2, and draws it as if it worked elsewhere" : "draws it as if it worked"}.`);
  }
  const bmp = vm.newObject(vm.nativeClass("Toybox.Graphics.BufferedBitmap"));
  const canvas = new Canvas(w, h, true);
  const palette = paletteColours(sim, pal) ?? undefined;
  if (copied) canvas.px.set(copied.px);
  else if (palette && palette[0] !== undefined) canvas.px.fill(palette[0]);
  const nat: BitmapNat = { canvas, kind: "buffered", paletted: !!pal, palette, paletteValue: pal ?? undefined, misread };
  bmp.nat = nat;
  const colors = nat.palette?.length ?? 0;
  const alpha = get("alphaBlending");
  let bits = alpha === 1 ? sim.profile.bpp : fullDepth(sim);
  if (colors) bits = colors <= 2 ? 1 : colors <= 4 ? 2 : colors <= 16 ? 4 : 8;
  else if (typeof depth === "number" && depth > 0 && alpha !== 0) bits = depth;
  const bytes = surfaceBytes(w, h, bits, bufferPaletteBytes(bits, colors));
  nat.bpp = bits;
  if (alpha === 1 && !colors && bits === 16) nat.channelBits = ONE_BIT_ALPHA;
  reserve(vm, sim, bmp, bytes);
  sim.charge("Graphics.createBufferedBitmap", sim.cost("Graphics.createBufferedBitmap", { bytes }));
  return bmp;
}

function reserve(vm: VM, sim: Simulator, bitmap: MObj, bytes: number) {
  if (!sim.chargeGraphicsPool(bitmap, bytes)) vm.throwException("Toybox.Graphics.OutOfGraphicsMemoryException", POOL_FULL);
}

export function newPlainBuffered(vm: VM, sim: Simulator, w: number, h: number): { bitmap: MObj; canvas: Canvas } {
  const bitmap = vm.newObject(vm.nativeClass("Toybox.Graphics.BufferedBitmap"));
  const canvas = new Canvas(w, h, true);
  bitmap.nat = { canvas, kind: "buffered", paletted: false } satisfies BitmapNat;
  reserve(vm, sim, bitmap, surfaceBytes(w, h, sim.profile.bpp));
  return { bitmap, canvas };
}

const ellipseOutline = (st: DcState, x: number, y: number, rx: number, ry: number) =>
  ({ contours: ellipseRing(x + 0.5, y + 0.5, rx, ry, st.pen), paint: st.stroke, path: ellipse(x + 0.5, y + 0.5, rx, ry) });

// A texture starts at the path the pen follows, not at the pen's edge (fenix 9 Pro, firmware 8.26, MJ Edges).
function anchoredTo(path: Contour[], drawn: Contour[], paint: Paint): Paint {
  if (!paint.tex) return paint;
  const from = bounds(path), at = bounds(drawn);
  return { ...paint, tex: { ...paint.tex, ox: paint.tex.ox + Math.floor(at.x0) - Math.floor(from.x0), oy: paint.tex.oy + Math.floor(at.y0) - Math.floor(from.y0) } };
}

// The fenix 9 Pro's pens (firmware 8.26, MJ Edges): square for a plain colour, flat ends for a see-through colour or a texture, round ends when anti-aliased.
function penLine(st: DcState, paint: Paint, x0: number, y0: number, x1: number, y1: number, pen: number): Contour | null {
  if (!st.r.aa && !paint.tex && !seeThrough(paint)) return squarePenLine(x0, y0, x1, y1, pen);
  if (x0 === x1 && y0 === y1) return null;
  return st.r.aa && pen > 1 ? roundPenLine(x0, y0, x1, y1, pen) : thickLine(x0, y0, x1, y1, pen);
}

function outlinePolygon(st: DcState, c: Contour, paint: Paint) {
  if (st.r.argb2222) return st.r.outline2222(c, paint);
  const edges: Contour[] = [];
  for (let i = 0; i < c.length; i += 2) {
    const next = (i + 2) % c.length, edge = penLine(st, paint, c[i]! + 0.5, c[i + 1]! + 0.5, c[next]! + 0.5, c[next + 1]! + 0.5, 1);
    if (edge) edges.push(edge);
  }
  if (edges.length) st.r.fill(edges, anchoredTo([c], edges, paint), true, "non-zero");
}

function bresenham(r: Raster, paint: Paint, x0: number, y0: number, x1: number, y1: number) {
  if (r.cv.repeatsDraws) r.repeat((far, by) => bresenham(far, paint, x0 + by, y0 + by, x1 + by, y1 + by));
  const left = Math.min(x0, x1), top = Math.min(y0, y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  const c = r.clip;
  const offClip = dx >= -dy ? (sx > 0 ? c.x0 - x0 : x0 - c.xEnd + 1) : sy > 0 ? c.y0 - y0 : y0 - c.yEnd + 1;
  if (offClip > 0) {
    const long = Math.max(dx, -dy), other = Math.floor((2 * offClip * Math.min(dx, -dy) + long) / (2 * long || 1));
    if (offClip > long) return;
    const [wide, high] = dx >= -dy ? [offClip, other] : [other, offClip], x = x0 + sx * wide, y = y0 + sy * high;
    x0 = x | 0;
    y0 = y | 0;
    if (x0 !== x || y0 !== y) return;
    err += wide * dy + high * dx;
  }
  const longestSeen = Math.max(c.xEnd - c.x0, c.yEnd - c.y0);
  for (let i = 0; i < longestSeen; i++) {
    if (x0 >= c.x0 && x0 < c.xEnd && y0 >= c.y0 && y0 < c.yEnd) {
      if (paint.tex) r.plotTexture(paint, x0, y0, left, top);
      else r.plot(x0, y0, paint.color);
    }
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}
