// Resources from the PRG's resources section: strings, bitmaps, audio, JSON.
// The format is in docs/prg-format.md.

import { constants as zlibConstants, inflateSync } from "node:zlib";
import { decode as decodeJPEG } from "jpeg-js";
import { Canvas, decodePNG } from "../gfx/canvas.ts";
import { ONE_BIT_ALPHA } from "./profile.ts";
import { Font, type BitmapFontLike, type BitmapGlyph, RESOURCE_FONT } from "../gfx/font.ts";
import { utf8KeepBom, type Prg } from "../prg/reader.ts";
import type { Simulator } from "./sim.ts";
import { oggOpusDurationUs } from "./sound.ts";
import { VmError, type VM } from "../vm/vm.ts";
import type { Value } from "../vm/values.ts";

const JSON_LOAD_SLACK = 48 * 1024;

export type Packing = "raw" | "zip" | "pal" | "png" | "jpg" | "yuv";

export interface BitmapFormat {
  packing: Packing;
  bpp: number;
  palette: number;
  colours?: number[];
  storedBytes: number;
  rawBytes?: number;
}

export const RES_TYPE = { BITMAP: 0, STRING: 1, FONT: 2, JSON: 3, ANIMATION: 4, AUDIO: 6 } as const;

const SYMBOLS = 2 ** 32;

export interface ResEntry {
  sym: number;
  offset: number;
}

export interface FontMetrics {
  height: number;
  ascent: number;
  descent: number;
  width(text: string): number;
}

// Each kind of resource (Drawables, Strings, or Lib/Strings for the barrel Lib) and its resources by symbol and offset.
export function resourceTables(prg: Prg, starts?: number[]): Map<string, ResEntry[]> {
  const out = new Map<string, ResEntry[]>();
  const r = prg.resources;
  if (!r) return out;
  const dv = new DataView(r.buffer, r.byteOffset, r.byteLength);
  const table = (off: number): ResEntry[] => {
    const list: ResEntry[] = [];
    for (let i = 0, p = off + 2; i < dv.getUint16(off); i++, p += 8) {
      const sym = dv.getUint32(p);
      list.push({ sym: prg.renumbered?.get(sym) ?? sym, offset: dv.getUint32(p + 4) });
    }
    starts?.push(off, ...list.map((e) => e.offset));
    return list;
  };
  const read = (kinds: ResEntry[], prefix: string) => {
    for (const kind of kinds) {
      const name = prg.symbols.get(kind.sym) ?? String(kind.sym);
      let list = table(kind.offset);
      if (name === "Barrels" && prefix === "") {
        for (const barrel of list) read(table(barrel.offset), `${prg.symbols.get(barrel.sym) ?? `sym${barrel.sym}`}/`);
        continue;
      }
      if (name === "Strings") {
        const langs = list;
        if (starts) for (const { offset } of langs) table(offset);
        // Language symbols are named in angle brackets: <valyrian> for resources/, <deu> for resources-deu/.
        const lang = langs.find((l) => ["eng", "<eng>"].includes(prg.symbols.get(l.sym) ?? "")) ?? langs[0];
        const translated = lang ? table(lang.offset) : [], ids = new Set(translated.map((e) => e.sym));
        const untranslated = langs.find((l) => prg.symbols.get(l.sym) === "<valyrian>");
        list = [...translated, ...(untranslated ? table(untranslated.offset) : []).filter((e) => !ids.has(e.sym))];
      }
      out.set(prefix + name, list);
    }
  };
  read(table(0), "");
  return out;
}

function readString(r: Uint8Array, off: number): string {
  const len = (r[off + 1]! << 8) | r[off + 2]!;
  let bytes = r.subarray(off + 3, off + 3 + len);
  if (bytes[bytes.length - 1] === 0) bytes = bytes.subarray(0, -1);
  return utf8KeepBom.decode(bytes);
}

export function stringResource(prg: Prg, sym: number): string | null {
  const r = prg.resources;
  const e = r && resourceTables(prg).get("Strings")?.find((x) => x.sym === sym);
  return r && e && r[e.offset] === RES_TYPE.STRING ? readString(r, e.offset) : null;
}

/** The see-through pixel in an 8-bit bitmap with no alpha. Its colours stop at 0x3f. */
const CLEAR_8BIT = 0xff;

/** Unpacks one letter of a font compiled for a watch without enhanced graphics. Every number has its lowest bit first. After the escape symbol, a count of 0 is the escape symbol itself, and any other repeats the last symbol count + 1 times. */
export function glyphFromRuns(packed: Uint8Array, length: number): Uint8Array {
  const out = new Uint8Array(length), bits = length * 8;
  let at = 0, filled = 0, last = 0;
  const number = (width: number) => {
    let value = 0;
    for (let i = 0; i < width; i++, at++) value += ((packed[at >> 3]! >> (at & 7)) & 1) * 2 ** i;
    return value;
  };
  let countBits = 1;
  while (number(1) === 0) if (++countBits > 32) throw new Error("this isn't a packed letter");
  const symbolBits = number(5) + 1, escape = number(symbolBits);
  const put = (symbol: number) => { for (let i = 0; i < symbolBits && filled < bits; i++, filled++) if (Math.floor(symbol / 2 ** i) % 2) out[filled >> 3]! |= 1 << (filled & 7); };
  while (filled < bits) {
    const symbol = number(symbolBits), count = symbol === escape ? number(countBits) : 0;
    if (count) for (let i = 0; i <= count; i++) put(last);
    else put(last = symbol);
  }
  return out;
}

type IdsByTable = Map<string, Map<number, number>>;
export type ResourceLayout = Pick<Resources, "buf" | "dv" | "byTable" | "bySymbol" | "idsByTable" | "jsonCache">;

// A resource that `known` has keeps its id.
export function layOutResources(prg: Prg, known: IdsByTable = new Map()): ResourceLayout {
  const r = prg.resources, byTable = resourceTables(prg), bySymbol = new Map<number, ResEntry>(), idsByTable: IdsByTable = new Map([...known].map(([name, ids]) => [name, new Map(ids)]));
  const used = new Set([...known.values()].flatMap((ids) => [...ids.values()]));
  let tableNumber = 0;
  for (const [name, list] of byTable) {
    tableNumber++;
    const ids = idsByTable.get(name) ?? new Map<number, number>();
    for (const e of list) {
      let id = ids.get(e.sym);
      if (id === undefined) {
        id = e.sym;
        for (let n = tableNumber; used.has(id); n++) id = n * SYMBOLS + e.sym;
        used.add(id);
        ids.set(e.sym, id);
      }
      bySymbol.set(id, e);
    }
    idsByTable.set(name, ids);
  }
  return { buf: r ?? null, dv: r ? new DataView(r.buffer, r.byteOffset, r.byteLength) : null, byTable, bySymbol, idsByTable, jsonCache: new Map() };
}

// The constant container of a JSON resource.
export function jsonPayload({ buf, dv, bySymbol }: Pick<ResourceLayout, "buf" | "dv" | "bySymbol">, id: number): Uint8Array {
  const { offset } = bySymbol.get(id)!, start = offset + 5;
  return buf!.subarray(start, start + dv!.getUint32(offset + 1));
}

export class Resources {
  bySymbol = new Map<number, ResEntry>();
  byTable = new Map<string, ResEntry[]>();
  idsByTable: IdsByTable = new Map();
  bitmapCache = new Map<number, Canvas>();
  readonly loaded = new Set<number>(); // ids the app has read anything of
  dv: DataView | null = null;
  buf: Uint8Array | null = null;

  constructor(private sim: Simulator) {
    this.wear(layOutResources(sim.prg));
    sim.vm.resourceId = (table, symbol) => this.idsByTable.get(table)?.get(symbol) ?? symbol;
  }

  wear({ buf, dv, byTable, bySymbol, idsByTable, jsonCache }: ResourceLayout) { Object.assign(this, { buf, dv, byTable, bySymbol, idsByTable, jsonCache }); }

  get worn(): ResourceLayout { return { buf: this.buf, dv: this.dv, byTable: this.byTable, bySymbol: this.bySymbol, idsByTable: this.idsByTable, jsonCache: this.jsonCache }; }

  type(sym: number): number {
    const e = this.bySymbol.get(sym);
    return e && this.buf ? (this.buf[e.offset] ?? -1) : -1;
  }

  depth(id: number): number { return this.bySymbol.get(id)?.offset ?? 0; }

  private lately: number[] = [];

  /** Whether this was among the last `many` loads, and remembers it as the latest. */
  loadedLately(id: number, many: number): boolean {
    const was = this.lately.includes(id);
    this.lately = [id, ...this.lately.filter((other) => other !== id)].slice(0, many);
    return was;
  }

  private fontCache = new Map<number, Font | null>();

  font(sym: number): Font | null {
    this.loaded.add(sym);
    if (!this.fontCache.has(sym)) this.fontCache.set(sym, this.readFont(sym));
    return this.fontCache.get(sym)!;
  }

  readFont(sym: number): Font | null {
    const e = this.bySymbol.get(sym);
    if (!e || !this.buf || !this.dv || this.buf[e.offset] !== RES_TYPE.FONT) return null;
    try {
      const o = e.offset;
      if (o + 43 > this.buf.length) return null;
      const height = this.dv.getUint32(o + 5);
      const ascent = this.dv.getUint32(o + 9);
      const rawBpp = this.buf[o + 17]!;
      const bpp: 1 | 2 | 4 = rawBpp === 4 ? 4 : rawBpp === 2 ? 2 : 1;
      const glyphCount = this.dv.getUint32(o + 19);
      const rangeCount = this.dv.getUint32(o + 39);
      const gOff = o + 43 + rangeCount * 12;
      const dataStart = gOff + glyphCount * 4;
      if (height === 0 || height > 512 || rangeCount > 4096 || glyphCount === 0 || glyphCount > 65536 || dataStart > this.buf.length) return null;
      const ranges: { first: number; last: number; glyph: number }[] = [];
      for (let i = 0; i < rangeCount; i++) {
        const p = o + 43 + i * 12;
        ranges.push({ first: this.dv.getUint32(p), last: this.dv.getUint32(p + 4), glyph: this.dv.getUint32(p + 8) });
      }
      const offsets = new Uint32Array(glyphCount);
      const widths = new Uint8Array(glyphCount);
      for (let i = 0; i < glyphCount; i++) {
        const p = gOff + i * 4;
        offsets[i] = ((this.buf[p + 2]! & 0x7f) << 16) | this.dv.getUint16(p);
        widths[i] = this.buf[p + 3]!;
      }
      let rawData: Uint8Array;
      const runs = dataStart + 4 <= this.buf.length && this.dv.getUint32(dataStart) === 0xd000000d;
      if (runs) {
        rawData = this.buf.subarray(dataStart + 4);
      } else if (dataStart + 8 <= this.buf.length && this.dv.getUint32(dataStart) === 0xcd00000d) {
        const zlen = this.dv.getUint32(dataStart + 4);
        rawData = inflateSync(this.buf.subarray(dataStart + 8, dataStart + 8 + zlen));
      } else if (dataStart + 2 <= this.buf.length && this.buf[dataStart] === 0x78) {
        rawData = inflateSync(this.buf.subarray(dataStart));
      } else {
        rawData = this.buf.subarray(dataStart);
      }
      const glyphIndex = (cp: number) => {
        let lo = 0, hi = ranges.length - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const r = ranges[mid]!;
          if (cp < r.first) hi = mid - 1;
          else if (cp > r.last) lo = mid + 1;
          else return r.glyph + (cp - r.first);
        }
        return 0;
      };
      const glyphCache = new Map<number, BitmapGlyph>();
      const bitmap: BitmapFontLike = {
        height,
        ascent,
        descent: Math.max(0, height - ascent),
        has: (cp) => ranges.some((r) => cp >= r.first && cp <= r.last),
        glyphWidth(cp: number) {
          const idx = glyphIndex(cp);
          return widths[idx < glyphCount ? idx : 0] ?? 0;
        },
        glyph(cp: number): BitmapGlyph {
          const idx = glyphIndex(cp);
          const safe = idx < glyphCount ? idx : 0;
          let g = glyphCache.get(safe);
          if (g) return g;
          const w = widths[safe] ?? 0;
          const off = offsets[safe] ?? 0;
          if (runs) {
            const stride = Math.ceil((w * bpp) / 8);
            g = { w, h: height, bpp, stride, pixels: glyphFromRuns(rawData.subarray(off), stride * height) };
            glyphCache.set(safe, g);
            return g;
          }
          const stride = Math.ceil((w * bpp) / 64) * 8;
          g = { w, h: height, bpp, stride, pixels: rawData.subarray(off, off + stride * height) };
          glyphCache.set(safe, g);
          return g;
        },
      };
      const font = new Font({ file: `${RESOURCE_FONT}${sym}`, emPx: 0 }, bitmap);
      font.antiAliased = bpp > 1;
      return font;
    } catch {
      return null;
    }
  }

  fontMetrics(sym: number): FontMetrics | null {
    const f = this.font(sym);
    if (!f) return null;
    return { height: f.height, ascent: f.ascent, descent: f.descent, width: (text: string) => f.width(text) };
  }

  string(sym: number): string | null {
    this.loaded.add(sym);
    const e = this.bySymbol.get(sym);
    return e && this.buf && this.buf[e.offset] === RES_TYPE.STRING ? readString(this.buf, e.offset) : null;
  }

  jsonCache = new Map<number, (vm: VM) => Value>();
  json(sym: number, vm: VM): Value {
    this.loaded.add(sym);
    const payload = jsonPayload(this, sym);
    const fileBytes = payload.length;
    // Garmin's simulator needs the file and the finished table in memory at
    // once, and up to JSON_LOAD_SLACK more for some sizes. A serialized
    // Number is as big as its array slot.
    const peak = this.sim.memoryUsed() + 2 * fileBytes, limit = this.sim.memoryLimit();
    if (peak > limit) throw new VmError("Out Of Memory Error", `loading a ${fileBytes}-byte JSON resource needs ~${peak} bytes of ${limit} (estimated)`);
    if (peak + JSON_LOAD_SLACK > limit) this.sim.warn("memory", `loading a ${fileBytes}-byte JSON resource left ~${limit - peak} bytes spare at its peak; Garmin's simulator runs out with up to ${JSON_LOAD_SLACK} spare. Load big tables in smaller resources`);
    let make = this.jsonCache.get(sym);
    if (!make) {
      make = vm.parseContainerBytes(payload, true);
      this.jsonCache.set(sym, make);
    }
    return make(vm);
  }

  jsonBytes(sym: number): number {
    return jsonPayload(this, sym).length;
  }

  // The audio file's length in bytes, or 0.
  audioBytes(sym: number): number {
    return this.audioFile(sym)?.length ?? 0;
  }

  // The original WAV or Ogg Opus file, or null.
  audioFile(sym: number): Uint8Array | null {
    this.loaded.add(sym);
    const e = this.bySymbol.get(sym);
    if (!e || !this.buf || !this.dv || this.buf[e.offset] !== RES_TYPE.AUDIO) return null;
    let p = e.offset + 1;
    if (this.dv.getUint32(p) === AUDIO_TAG) p += 5;
    const len = this.dv.getUint32(p);
    return this.buf.subarray(p + 4, p + 4 + len);
  }

  isOpus(sym: number): boolean {
    const f = this.audioFile(sym);
    return !!f && new TextDecoder("latin1").decode(f.subarray(0, 4)) === "OggS";
  }

  // Playback length in µs from the WAV header (byte rate), or undefined.
  audioDurationUs(sym: number): number | undefined {
    const file = this.audioFile(sym);
    if (!file) return undefined;
    if (this.isOpus(sym)) return oggOpusDurationUs(file);
    const dv = new DataView(file.buffer, file.byteOffset, file.byteLength);
    try {
      if (dv.getUint32(0) !== 0x52494646) return undefined; // "RIFF"
      const byteRate = dv.getUint32(28, true);
      let p = 12;
      while (p + 8 <= file.length) {
        const id = dv.getUint32(p), size = dv.getUint32(p + 4, true);
        if (id === 0x64617461 && byteRate > 0) return (size / byteRate) * 1e6; // "data"
        p += 8 + size + (size & 1);
      }
    } catch {}
    return undefined;
  }

  launcherIcon(): Canvas | null {
    const offset = this.sim.prg.entryPoints[0]?.iconOffset;
    for (const [sym, e] of this.bySymbol) if (e.offset === offset && this.type(sym) === RES_TYPE.BITMAP) return this.bitmap(sym);
    return null;
  }

  bitmap(sym: number): Canvas | null {
    this.loaded.add(sym);
    const hit = this.bitmapCache.get(sym);
    if (hit) return hit;
    const e = this.bySymbol.get(sym);
    if (!e || !this.dv) return null;
    const c = this.decodeBitmap(e.offset + 1);
    if (c) {
      this.bitmapCache.set(sym, c);
      const format = this.lastFormat;
      if (format) this.format.set(c, format);
      if (format?.packing === "zip" && format.rawBytes && format.storedBytes >= format.rawBytes) {
        const name = this.sim.prg.symbols.get(sym) ?? sym;
        this.sim.warn("hazard", `a ${c.w}x${c.h} compress="true" bitmap (${name}) loaded at ${this.sim.vm.where()} is stored in ${format.storedBytes} bytes, no smaller than its ${format.rawBytes} raw bytes. Drawing noise at 105% and 110% of raw size stopped MJ Film with an uncatchable "Invalid Value" on the fenix 9 Pro (firmware 7.22). Disable compression for this bitmap.`);
      }
    }
    return c;
  }

  // The picture another build has under this id.
  decodeFrom(layout: ResourceLayout, id: number): { canvas: Canvas; format: BitmapFormat | null } | null {
    const { worn } = this;
    this.wear(layout);
    try {
      const canvas = this.decodeBitmap(this.bySymbol.get(id)!.offset + 1);
      return canvas && { canvas, format: this.lastFormat };
    } finally { this.wear(worn); }
  }

  // How a decoded bitmap resource is stored: bit depth and palette size,
  // or PNG-packed (packingFormat="png").
  format = new WeakMap<Canvas, BitmapFormat>();
  private lastFormat: BitmapFormat | null = null;

  // Decodes the bitmap whose tag is at off, setting lastFormat; warnings go through this.sim.warn("resource", ...).
  private decodeBitmap(off: number): Canvas | null {
    const buf = this.buf!, dv = this.dv!;
    this.lastFormat = null;
    const tag = dv.getUint32(off);
    if (tag === NATIVE_TAG || tag === NATIVE_TAG_2) return this.decodeNative(off);
    if (tag === GARMIN_JPEG_TAG && buf[off + 10] === 3) {
      try {
        const c = this.decodeJpeg(off);
        this.lastFormat = { packing: "jpg", bpp: 0, palette: 0, storedBytes: this.packedLength(off) };
        return c;
      } catch (err) {
        this.sim.warn("resource", `JPEG bitmap at ${off} decode failed: ${errorText(err)}`);
        return null;
      }
    }
    if (tag === GARMIN_JPEG_TAG && buf[off + 10] === 1) {
      try {
        const c = this.decodeYuv(off);
        this.lastFormat = { packing: "yuv", bpp: 0, palette: 0, storedBytes: [12, 18, 22, 26].reduce((sum, at) => sum + dv.getUint32(off + at, true), 0) };
        return c;
      } catch (err) {
        this.sim.warn("resource", `YUV bitmap at ${off} decode failed: ${errorText(err)}`);
        return null;
      }
    }
    const sig = findBytes(buf.subarray(off, off + 96), PNG_SIGNATURE);
    const png = sig < 0 ? null : this.png(buf.subarray(off + sig));
    if (png) {
      this.lastFormat = { packing: "png", bpp: 0, palette: 0, storedBytes: this.packedLength(off) };
      return png;
    }
    this.sim.warn("resource", `bitmap at ${off}: unsupported format 0x${tag.toString(16)}`);
    return null;
  }

  private packedLength(off: number): number {
    return this.dv!.getUint32(off + 2 + this.dv!.getUint16(off + 4, true), true);
  }

  private png(bytes: Uint8Array): Canvas | null {
    try {
      const c = decodePNG(bytes);
      return this.sim.profile.bpp === 16 && !c.hasAlpha ? withoutSixthGreenBit(c) : c;
    } catch (err) {
      this.sim.warn("resource", `PNG bitmap decode failed: ${errorText(err)}`);
      return null;
    }
  }

  private decodeNative(off: number): Canvas {
    const buf = this.buf!, dv = this.dv!;
    const end = off + 8 + dv.getUint32(off + 4);
    const w = dv.getUint16(off + 8), h = dv.getUint16(off + 10);
    const flags = dv.getUint16(off + 14), rowBytes = dv.getUint16(off + 16);
    const bpp = buf[off + 18]!, paletteSize = dv.getUint16(off + 19);
    const grey = () => {
      const c = new Canvas(w, h, false);
      c.px.fill(GREY);
      return c;
    };
    if (flags & BMP_ENCODED) {
      this.lastFormat = { packing: "png", bpp: 0, palette: 0, storedBytes: end - (off + 21) };
      const body = buf.subarray(off + 21, end);
      const sig = findBytes(body.subarray(0, 256), PNG_SIGNATURE.subarray(0, 4));
      if (sig < 0) {
        this.sim.warn("resource", "JPG/YUV-packed bitmaps are drawn as grey placeholders");
        return grey();
      }
      return this.png(body.subarray(sig)) ?? grey();
    }
    const compressed = !!(flags & BMP_COMPRESSED);
    this.lastFormat = { packing: compressed ? "zip" : paletteSize ? "pal" : "raw", bpp, palette: paletteSize, storedBytes: end - (off + 21), rawBytes: rowBytes * h };
    if (compressed) {
      this.sim.warn("resource", "compressed bitmaps are drawn as grey placeholders");
      return grey();
    }
    const palette: number[] = [];
    for (let i = 0; i < paletteSize; i++) palette.push(dv.getUint32(off + 21 + 4 * i));
    const rows = off + 21 + 4 * paletteSize;
    const colour = this.pixelColour(bpp, flags, palette);
    if (paletteSize) this.lastFormat.colours = palette.map((_, i) => colour(i));
    const c = new Canvas(w, h, true);
    for (let y = 0; y < h; y++) {
      const row = rows + y * rowBytes;
      for (let x = 0; x < w; x++) {
        let raw: number;
        if (bpp < 8) {
          const bit = x * bpp;
          raw = (buf[row + (bit >> 3)]! >> (bit & 7)) & ((1 << bpp) - 1);
        } else if (bpp === 8) raw = buf[row + x]!;
        else if (bpp === 16) raw = buf[row + 2 * x]! | (buf[row + 2 * x + 1]! << 8);
        else raw = buf[row + 3 * x]! | (buf[row + 3 * x + 1]! << 8) | (buf[row + 3 * x + 2]! << 16);
        c.px[y * w + x] = colour(raw);
      }
    }
    if (flags & BMP_ALPHA_PLANE) {
      const alpha = rows + h * rowBytes;
      for (let i = 0; i < w * h; i++) {
        const a = buf[alpha + i]!, p = c.px[i]!;
        if (a === 0) {
          c.px[i] = 0;
          continue;
        }
        const scale = 128 / Math.max(a >> 1, 1);
        const ch = (shift: number) => Math.min(255, Math.round(((p >>> shift) & 255) * scale));
        c.px[i] = ((a << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)) >>> 0;
      }
    }
    c.hasAlpha = c.px.some((p) => p >>> 24 !== 255);
    return c;
  }

  private pixelColour(bpp: number, flags: number, palette: number[]): (raw: number) => number {
    const opaque = (rgb: number) => (0xff000000 | rgb) >>> 0;
    if (palette.length) {
      const screenBpp = this.sim.profile.bpp;
      return (raw) => {
        const e = palette[raw];
        if (e === undefined || e === 0xffffffff) return 0;
        if (screenBpp === 8) return argb2222(e);
        return opaque(bpp <= 8 && screenBpp === 16 ? rgb565(e) : e & 0xffffff);
      };
    }
    if (flags & BMP_ALPHA_IN_PIXEL && bpp === 16) {
      return (raw) => (raw & 0x8000 ? opaque((widen5((raw >> 10) & 31) << 16) | (widen5((raw >> 5) & 31) << 8) | widen5(raw & 31)) : 0);
    }
    if (flags & BMP_ALPHA_IN_PIXEL && bpp === 8) return argb2222;
    if (bpp === 16) return (raw) => opaque(rgb565(raw));
    if (bpp === 24) return (raw) => opaque(raw);
    if (bpp === 8) return (raw) => (raw === CLEAR_8BIT ? 0 : opaque(rgb222(raw)));
    return (raw) => raw;
  }

  private decodeYuv(off: number): Canvas {
    const buf = this.buf!, dv = this.dv!;
    const w = dv.getUint16(off + 6, true), h = dv.getUint16(off + 8, true);
    const cw = Math.ceil(w / 2), chroma = cw * Math.ceil(h / 2);
    const lengths = [dv.getUint32(off + 12, true), dv.getUint32(off + 18, true), dv.getUint32(off + 22, true), dv.getUint32(off + 26, true)];
    let at = off + 6 + dv.getUint16(off + 4, true);
    let short = false;
    const [mask, luma, cb, cr] = lengths.map((n, i) => {
      const want = i === 1 ? w * h : i === 0 ? Math.ceil((w * h) / 2) : Math.ceil(chroma / 2);
      if (!n) return null;
      if (at + n > buf.length) throw new Error(`plane ${i} of ${n} bytes doesn't fit the section`);
      const got = inflateSync(buf.subarray(at, at + n), { finishFlush: zlibConstants.Z_SYNC_FLUSH });
      at += n;
      if (got.length >= want) return got;
      short = true;
      const full = new Uint8Array(want).fill(i === 1 ? 0 : i === 0 ? 0 : 0x88);
      full.set(got);
      return full;
    });
    if (!luma || !cb || !cr) throw new Error("missing a Y, U or V plane");
    if (short) this.sim.warn("resource", `YUV bitmap at ${off}: a plane inflates short of its size (the resource compiler cuts small ones); mj fills the rest with black and grey`);
    const nibble = (plane: Uint8Array, i: number) => (plane[i >> 1]! >> ((i & 1) * 4)) & 15;
    const c = new Canvas(w, h, !!mask);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, k = (y >> 1) * cw + (x >> 1);
      const l = luma[i]! * 4, u = nibble(cb, k) * 16 - 128, v = nibble(cr, k) * 16 - 128;
      const opacity = mask ? 255 - nibble(mask, i) * 17 : 255;
      if (opacity === 0) {
        c.px[i] = 0;
        continue;
      }
      const ch = (n: number) => Math.min(255, Math.max(0, Math.round((n * 255) / opacity)));
      c.px[i] = ((opacity << 24) | (ch(l + 1.402 * v) << 16) | (ch(l - 0.344136 * u - 0.714136 * v) << 8) | ch(l + 1.772 * u)) >>> 0;
    }
    return c;
  }

  private decodeJpeg(off: number): Canvas {
    const buf = this.buf!, dv = this.dv!;
    const headerBytes = dv.getUint16(off + 4, true);
    if (headerBytes !== 12 && headerBytes !== 16) throw new Error(`header length ${headerBytes}`);
    const w = dv.getUint16(off + 6, true), h = dv.getUint16(off + 8, true);
    const maskBytes = headerBytes === 16 ? dv.getUint32(off + 12, true) : 0;
    const start = off + 6 + headerBytes;
    const jpegBytes = dv.getUint32(start - 4, true);
    const jpegStart = start + maskBytes;
    if (jpegBytes < 2 || jpegStart + jpegBytes > buf.length) throw new Error(`JPEG of ${jpegBytes} bytes doesn't fit the section`);
    const jpeg = buf.subarray(jpegStart, jpegStart + jpegBytes);
    if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error("no JPEG start marker");
    const img = decodeJPEG(jpeg, { useTArray: true, formatAsRGBA: true });
    if (img.width !== w || img.height !== h) throw new Error(`JPEG is ${img.width}x${img.height}, header says ${w}x${h}`);
    const mask = maskBytes ? inflateSync(buf.subarray(start, start + maskBytes)) : null;
    if (mask && mask.length < Math.ceil((w * h) / 2)) throw new Error(`alpha mask is ${mask.length} bytes for ${w}x${h}`);
    const c = new Canvas(w, h, !!mask);
    for (let i = 0; i < w * h; i++) {
      const [r, g, b] = [img.data[4 * i]!, img.data[4 * i + 1]!, img.data[4 * i + 2]!];
      if (!mask) {
        c.px[i] = (0xff000000 | (r << 16) | (g << 8) | b) >>> 0;
        continue;
      }
      const nibble = (mask[i >> 1]! >> ((i & 1) * 4)) & 15;
      const opacity = 255 - nibble * 17;
      if (opacity === 0) {
        c.px[i] = 0;
        continue;
      }
      const ch = (v: number) => Math.min(255, Math.round((v * 255) / opacity));
      c.px[i] = ((opacity << 24) | (ch(r) << 16) | (ch(g) << 8) | ch(b)) >>> 0;
    }
    return c;
  }
}

const AUDIO_TAG = 0xc001bea7;
const NATIVE_TAG = 0x0c11f95e;
const NATIVE_TAG_2 = 0x0c11ee5e;
const GARMIN_JPEG_TAG = 0x1c00001c;
const BMP_ALPHA_PLANE = 0x1;
const BMP_COMPRESSED = 0x08;
const BMP_ENCODED = 0x40;
const BMP_ALPHA_IN_PIXEL = 0x2000;
function argb2222(premultiplied: number): number {
  const alpha = (premultiplied >> 6) & 3;
  if (!alpha) return 0;
  const channel = (shift: number) => Math.min(255, Math.round((((premultiplied >> shift) & 3) * 255) / alpha));
  return (((alpha * 85) << 24) | (channel(4) << 16) | (channel(2) << 8) | channel(0)) >>> 0;
}
const GREY = 0xff808080;
const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const widen5 = (c: number) => (c << 3) | (c >> 2);
const widen6 = (c: number) => (c << 2) | (c >> 4);
// An opaque packingFormat="png" bitmap on the fenix 9 Pro (firmware 8.26): 5 bits a channel, and green's sixth is 0 on the screen.
function withoutSixthGreenBit(c: Canvas): Canvas {
  const cut = c.quantised(ONE_BIT_ALPHA);
  for (let i = 0; i < cut.px.length; i++) cut.px[i] = (cut.px[i]! & 0xfffff8ff) >>> 0;
  return cut;
}

const rgb565 = (v: number) => (widen5((v >> 11) & 31) << 16) | (widen6((v >> 5) & 63) << 8) | widen5(v & 31);
const rgb222 = (v: number) => ((((v >> 4) & 3) * 85) << 16) | ((((v >> 2) & 3) * 85) << 8) | ((v & 3) * 85);
const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

function findBytes(hay: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

