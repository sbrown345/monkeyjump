import { apiHas, loadApi } from "../api/apimir.ts";
import type { Profile } from "../sim/profile.ts";
import { filmPixels } from "./film.ts";

export const KIND = {
  work: 0, rect: 1, circle: 2, poly: 3, line: 4, text: 5, bitmap: 6, scaled: 7, xform: 8, layers: 9,
  radial: 10, angled: 11, vtext: 12, setter: 13, makeBuffer: 14,
  intoBuffer: 15, digits: 16, spaces: 17, texture: 18,
} as const;
export type KindName = keyof typeof KIND;
export const KIND_NAMES = Object.keys(KIND) as KindName[];

export const FLAG = { buffer: 1, bilinear: 2, flip: 4, tint: 8, additive: 16, multiply: 32, source: 64, aa: 128, sheet: 256, animate: 512, stack: 1024 } as const;
type FlagName = keyof typeof FLAG;

/** [kind, count, image index, p, q, flags]: p and q are the kind's own two numbers (see `ing`). */
export type Ingredient = readonly [kind: number, n: number, image: number, p: number, q: number, flags: number];

export type Alpha = "opaque" | "cut" | "soft" | "edge";
export type SpeedPacking = "raw" | "pal" | "png";
export type Art = "full" | "layer" | "frames" | "sheet" | "half" | "band" | "cutout" | "only";
export interface SpeedImage { id: string; w: number; h: number; alpha: Alpha; packing: SpeedPacking; art: Art; frame: number }

export const SPRITE_FRAMES = 8;
export const SPRITE_SIZES = [16, 32, 64, 128] as const;
const SHEET_COLUMNS = 4;
const ALPHA_SIZES = [32, 64, 128] as const;
const ALPHAS = ["opaque", "cut", "soft"] as const;
export const SMALL_LOADS = [8, 12, 16, 24, 32, 40, 50, 64] as const;
const SMALL_COPIES = 4;
export const LAYER_COUNT = 5;
export const BATCH = { spaced: 3, inRow: 3, burst: 3 } as const;
const BATCH_IMAGES = BATCH.spaced + BATCH.inRow + BATCH.burst;

const half = (n: number) => 2 * Math.round(n / 4);

export function speedImages(w: number, h: number): SpeedImage[] {
  const hw = half(w), hh = half(h);
  const image = (id: string, iw: number, ih: number, alpha: Alpha, packing: SpeedPacking, art: Art, frame = 0): SpeedImage => ({ id, w: iw, h: ih, alpha, packing, art, frame });
  const run = (n: number, make: (k: number) => SpeedImage) => Array.from({ length: n }, (_, k) => make(k));
  return [
    ...run(2, (k) => image(`Full${k}`, w, h, "opaque", "raw", "full", k)),
    ...run(LAYER_COUNT, (k) => image(`Layer${k}`, 2 * Math.round(w * 0.75), 2 * Math.round(h / 8), k % 2 ? "soft" : "cut", "raw", "layer", k)),
    ...SPRITE_SIZES.flatMap((s) => run(SPRITE_FRAMES, (k) => image(`S${s}f${k}`, s, s, "cut", "raw", "frames", k))),
    ...SPRITE_SIZES.map((s) => image(`Sheet${s}`, s * SHEET_COLUMNS, (s * SPRITE_FRAMES) / SHEET_COLUMNS, "cut", "raw", "sheet")),
    image("BigSheet32", 256, 256, "cut", "raw", "only"),
    ...run(BATCH_IMAGES, (k) => image(`HalfRaw${k}`, hw, hh, "opaque", "raw", "half", k)),
    ...run(BATCH_IMAGES, (k) => image(`HalfPal${k}`, hw, hh, "opaque", "pal", "half", k)),
    ...run(BATCH_IMAGES, (k) => image(`BandPal${k}`, w, hh, "opaque", "pal", "band", k)),
    ...ALPHA_SIZES.flatMap((s) => ALPHAS.map((a) => image(`A${s}${a}`, s, s, a, "raw", "only"))),
    image("Stage", hw, hh, "opaque", "raw", "only"),
    image("HalfCut", hw, hh, "cut", "raw", "cutout"),
    image("HalfSoft", hw, hh, "soft", "raw", "cutout"),
    image("HalfEdge", hw, hh, "edge", "raw", "cutout"),
    image("FullCut", w, h, "cut", "raw", "only"),
    image("FullSoft", w, h, "soft", "raw", "only"),
    ...ALPHAS.flatMap((a) => [image(`Pal64${a}`, 64, 64, a, "pal", "only"), image(`PalHalf${a}`, hw, hh, a, "pal", "only")]),
    ...[128, hw].map((s) => image(`PngSoft${s}`, s, s, "soft", "png", "only")),
    ...SMALL_LOADS.flatMap((s) => run(SMALL_COPIES, (k) => image(`Raw${s}n${k}`, s, s, "opaque", "raw", "only", k))),
    ...[16, 32, 50].flatMap((s) => run(3, (k) => image(`Pal${s}n${k}`, s, s, "opaque", "pal", "only", k))),
    ...run(SPRITE_FRAMES, (k) => image(`Cold64n${k}`, 64, 64, "cut", "raw", "only", k)),
  ];
}

const step = (v: number, levels: number) => Math.round((Math.round((v / 255) * (levels - 1)) * 255) / (levels - 1));
const SOFT_ALPHAS = 9, PALETTE_MOST = 250, MOST_LEVELS = 24;

function fitInPalette(px: Uint32Array): Uint32Array {
  for (let levels = MOST_LEVELS; ; levels--) {
    const out = px.map((p) => {
      const a = step(p >>> 24, p >>> 24 === 255 ? 2 : SOFT_ALPHAS);
      return a === 0 ? 0 : ((a << 24) | (step((p >>> 16) & 255, levels) << 16) | (step((p >>> 8) & 255, levels) << 8) | step(p & 255, levels)) >>> 0;
    });
    if (new Set(out).size <= PALETTE_MOST || levels === 2) return out;
  }
}

function coverage(im: SpeedImage, x: number, y: number): number {
  if (im.alpha === "opaque") return 255;
  if (im.alpha === "edge") return x + y === 0 ? 0 : 255;
  if (im.art === "layer") {
    const ridge = im.h * (0.45 + 0.25 * Math.sin((x / im.w) * 4 * Math.PI + im.frame) + 0.1 * Math.sin((x / im.w) * 18 * Math.PI));
    return im.alpha === "cut" ? (y > ridge ? 255 : 0) : Math.round(Math.max(0, Math.min(1, (y - ridge) / (im.h * 0.5))) * 230);
  }
  const cell = im.art === "sheet" ? im.h / 2 : im.id === "BigSheet32" ? 32 : im.w;
  const f = im.art === "sheet" ? Math.floor(x / cell) + SHEET_COLUMNS * Math.floor(y / cell) : im.frame;
  const u = ((x % cell) + 0.5) / cell - 0.5, v = ((y % cell) + 0.5) / cell - 0.5;
  const r = Math.hypot(u, v * (1 + 0.25 * Math.sin((f * Math.PI) / 4)));
  return im.alpha === "cut" ? (r < 0.42 + 0.06 * Math.sin(5 * Math.atan2(v, u) + (f * Math.PI) / 4) ? 255 : 0) : Math.round(255 * Math.max(0, 1 - 2 * r));
}

export function speedPixels(im: SpeedImage, seed: number): Uint32Array {
  const px = filmPixels("photo", im.w, im.h, seed);
  const hue = (seed * 67) % 200;
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
    const i = y * im.w + x, p = px[i]!;
    const a = coverage(im, x, y);
    let r = (p >>> 16) & 255, g = (p >>> 8) & 255, b = p & 255;
    if (im.alpha !== "opaque") [r, g, b] = [(r + hue) / 2 + 40, (g + 200 - hue) / 2 + 20, (b + ((hue * 3) % 255)) / 2];
    px[i] = a === 0 ? 0 : ((a << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)) >>> 0;
  }
  return im.packing === "pal" ? fitInPalette(px) : px;
}

const DRAWS_IMAGES = (d: Ingredient) => d[0] >= KIND.bitmap && d[0] <= KIND.layers;
export function imagesOf(d: Ingredient): number[] {
  if (!DRAWS_IMAGES(d)) return [];
  const [kind, , image, , q, flags] = d;
  const run = kind === KIND.bitmap || kind === KIND.layers ? q : flags & FLAG.animate && !(flags & FLAG.sheet) ? SPRITE_FRAMES : 1;
  return Array.from({ length: run }, (_, i) => image + i);
}

export interface SpeedCell { part: string; frames: number; draws: readonly Ingredient[] | { seed: number }; music: boolean; burst: boolean; stats: boolean; note: string }

export interface PartNeeds { seconds: number; prgKb: number; poolKb: number; audio: boolean }
export const BUFFER_SHAPES = ["rect", "circle", "poly", "line", "text"] as const;
export const SPACED_FONTS = ["tiles without a space", "tiles with a space", "angled", "radial", "vector"] as const;
const NUMBER_FONTS = ["MILD", "MEDIUM", "HOT", "THAI_HOT"] as const;

interface PartContext { w: number; h: number; bpp: number; vectorFonts: boolean; image(id: string): number }
export interface SpeedPart {
  id: string;
  title: string;
  needs: PartNeeds;
  cells(c: PartContext): Omit<SpeedCell, "part">[];
}

/** Passes of WorkIng's loop in about a millisecond. Fixed, so that a refitted profile can't change the scenes. */
export const WORK_PER_MS = 28;
const FRAMES = 20, LONG_FRAMES = 40, HEAVY_FRAMES = 12, LOAD_FRAMES = 6;
const BASE_WORK_MS = 15;

const bits = (flags: readonly FlagName[]) => flags.reduce((s, f) => s | FLAG[f], 0);
const ing = {
  work: (ms: number): Ingredient => [KIND.work, Math.round(ms * WORK_PER_MS), 0, 0, 0, 0],
  rect: (n: number, w: number, h: number): Ingredient => [KIND.rect, n, 0, w, h, 0],
  circle: (n: number, r: number): Ingredient => [KIND.circle, n, 0, r, 0, 0],
  poly: (n: number, r: number, vertices: number, ...f: FlagName[]): Ingredient => [KIND.poly, n, 0, r, vertices, bits(f)],
  bitmap: (n: number, image: number, differentImages = 1, ...f: FlagName[]): Ingredient => [KIND.bitmap, n, image, 0, differentImages, bits(f)],
  scaled: (n: number, image: number, percent: number, ...f: FlagName[]): Ingredient => [KIND.scaled, n, image, percent, 0, bits(f)],
  xform: (n: number, image: number, percent: number, degrees: number, ...f: FlagName[]): Ingredient => [KIND.xform, n, image, percent, degrees, bits(f)],
  layers: (n: number, image: number, ...f: FlagName[]): Ingredient => [KIND.layers, n, image, 0, n, bits(f)],
  words: (kind: "radial" | "angled" | "vtext", n: number, size: number, chars: number): Ingredient => [KIND[kind], n, 0, size, chars, 0],
  setter: (n: number, which: "setStroke" | "setFill" | "setColor"): Ingredient => [KIND.setter, n, 0, ["setStroke", "setFill", "setColor"].indexOf(which), 0, 0],
  intoBuffer: (n: number, shape: (typeof BUFFER_SHAPES)[number], size: number, side: number, ...f: FlagName[]): Ingredient => [KIND.intoBuffer, n, BUFFER_SHAPES.indexOf(shape), size, side, bits(f)],
  digits: (n: number, font: (typeof NUMBER_FONTS)[number], digits: number): Ingredient => [KIND.digits, n, NUMBER_FONTS.indexOf(font), digits, 0, 0],
  spaces: (n: number, font: (typeof SPACED_FONTS)[number], spaces: number): Ingredient => [KIND.spaces, n, SPACED_FONTS.indexOf(font), spaces, 0, 0],
  texture: (n: number, tile: number, side: number): Ingredient => [KIND.texture, n, 0, tile, side, 0],
  makeBuffer: (n: number, w: number, h: number, depth: number): Ingredient => [KIND.makeBuffer, n, depth, w, h, 0],
};

type CellOptions = Partial<Pick<SpeedCell, "frames" | "music" | "burst" | "stats">>;
const sweep = (note: string, draws: Ingredient[], o: CellOptions = {}) => ({ frames: FRAMES, music: false, burst: false, stats: false, ...o, note, draws });
const scene = (seed: number, o: CellOptions = {}) => ({ frames: FRAMES, music: false, burst: false, stats: false, note: `scene ${seed}`, ...o, draws: { seed } });

const WORK_LENGTHS = [0, 2, 5, 8, 11, 13, 15, 18, 22, 30, 40, 60];
const TURNS = [5, 15, 45, 90];

function presentCells(c: PartContext, music: boolean) {
  const raw = c.image("Stage"), cut = c.image("HalfSoft"), full = c.image("Full0");
  const base = ing.work(BASE_WORK_MS);
  const o = { music };
  const work = WORK_LENGTHS.filter((_, i) => !music || i % 2 === 0).map((ms) => sweep(`work ${ms}`, [ing.work(ms)], { ...o, frames: LONG_FRAMES }));
  const shapes = [
    sweep("rect full x1", [base, ing.rect(1, c.w, c.h)], o),
    sweep("rect full x8", [base, ing.rect(8, c.w, c.h)], o),
    sweep("rect 16 x60", [base, ing.rect(60, 16, 16)], o),
    sweep("poly r100 x12 aa", [base, ing.poly(12, 100, 5, "aa")], o),
    sweep("circle r60 x12", [base, ing.circle(12, 60)], o),
  ];
  const ways: [string, (n: number, image: number, ...f: FlagName[]) => Ingredient][] = [
    ["plain", (n, i, ...f) => ing.bitmap(n, i, 1, "stack", ...f)],
    ["scaled", (n, i, ...f) => ing.xform(n, i, 200, 0, "stack", ...f)],
    ["scaledBilinear", (n, i, ...f) => ing.xform(n, i, 200, 0, "stack", "bilinear", ...f)],
    ["turned30", (n, i, ...f) => ing.xform(n, i, 200, 30, "stack", ...f)],
    ["turned30Bilinear", (n, i, ...f) => ing.xform(n, i, 200, 30, "stack", "bilinear", ...f)],
  ];
  const sources: [string, number, FlagName[]][] = [["resource", raw, []], ["soft resource", cut, []], ["buffer", raw, ["buffer"]]];
  const area = sources.flatMap(([source, image, f]) => ways.flatMap(([way, make]) =>
    (way === "plain" ? [1, 4, 12] : music ? [1] : [1, 2, 4]).map((n) => sweep(`${source} ${way} x${n}`, [base, make(n, image, ...f)], o))));
  const fullScreen = [1, 2, 4].flatMap((n) => [
    sweep(`resource full x${n}`, [base, ing.bitmap(n, full, 1, "stack")], o),
    sweep(`buffer full x${n}`, [base, ing.bitmap(n, full, 1, "stack", "buffer")], o),
  ]);
  const turned = TURNS.flatMap((deg) => [["resource", []], ["buffer", ["buffer"]]].flatMap(([source, f]) =>
    ([[], ["bilinear"]] as FlagName[][]).map((b) => sweep(`${String(source)} turned${deg}${b.length ? "Bilinear" : ""} x1`, [base, ing.xform(1, raw, 200, deg, "stack", ...(f as FlagName[]), ...b)], o))));
  const drawScaled = [sweep("resource drawScaledBitmap x1", [base, ing.scaled(1, raw, 200, "stack")], o), sweep("buffer drawScaledBitmap x1", [base, ing.scaled(1, raw, 200, "stack", "buffer")], o)];
  return [...work, ...shapes, ...area, ...drawScaled, ...(music ? [] : [...fullScreen, ...turned])];
}

function loadCells(c: PartContext) {
  const o = { frames: LOAD_FRAMES };
  const one = (id: string) => sweep(`load ${id}`, [ing.work(2), ing.bitmap(1, c.image(id))], o);
  const row = (id: string, at: number, n: number, burst: boolean) => sweep(`load ${id} ${n} ${burst ? "in one callback" : "in a row"}`, [ing.work(2), ing.bitmap(n, c.image(`${id}${at}`), n)], { ...o, burst });
  return [
    ...SMALL_LOADS.flatMap((s) => Array.from({ length: SMALL_COPIES }, (_, k) => one(`Raw${s}n${k}`))),
    ...[16, 32, 50].flatMap((s) => Array.from({ length: 3 }, (_, k) => one(`Pal${s}n${k}`))),
    ...["HalfPal", "HalfRaw", "BandPal"].flatMap((id) => [
      ...Array.from({ length: BATCH.spaced }, (_, k) => one(`${id}${k}`)),
      row(id, BATCH.spaced, BATCH.inRow, false),
      row(id, BATCH.spaced + BATCH.inRow, BATCH.burst, true),
    ]),
    row("Cold64n", 0, SPRITE_FRAMES / 2, false),
    row("Cold64n", SPRITE_FRAMES / 2, SPRITE_FRAMES / 2, true),
  ];
}

function alphaCells(c: PartContext) {
  const base = ing.work(BASE_WORK_MS);
  const small = ALPHA_SIZES.flatMap((s) => [20, 60].flatMap((n) => ALPHAS.map((a) => sweep(`${a} ${s}px x${n}`, [base, ing.bitmap(n, c.image(`A${s}${a}`))]))));
  const deep = [1, 2, 4, 8].flatMap((n) => [
    ...["Stage", "HalfCut", "HalfSoft", "HalfEdge"].map((id) => sweep(`${id} x${n}`, [base, ing.bitmap(n, c.image(id), 1, "stack")])),
    ...["Full0", "FullCut", "FullSoft"].map((id) => sweep(`${id} x${n}`, [base, ing.bitmap(n, c.image(id), 1, "stack")])),
  ]);
  const palettes = ALPHAS.flatMap((a) => [
    sweep(`palette ${a} 64px x40`, [base, ing.bitmap(40, c.image(`Pal64${a}`))]),
    sweep(`palette ${a} half x4`, [base, ing.bitmap(4, c.image(`PalHalf${a}`), 1, "stack")]),
  ]);
  const pngs = [128, half(c.w)].map((s) => sweep(`png soft ${s}px x4`, [base, ing.bitmap(4, c.image(`PngSoft${s}`), 1, "stack")]));
  const blends = (["additive", "multiply", "source"] as const).flatMap((b) => [
    sweep(`${b} soft 64px x20`, [base, ing.bitmap(20, c.image("A64soft"), 1, b)]),
    sweep(`${b} HalfSoft x4`, [base, ing.bitmap(4, c.image("HalfSoft"), 1, "stack", b)]),
    sweep(`${b} Stage x4`, [base, ing.bitmap(4, c.image("Stage"), 1, "stack", b)]),
  ]);
  const tints = ([[], ["tint"]] as FlagName[][]).flatMap((t) => [["A64opaque", 20], ["A64soft", 20], ["Stage", 4], ["HalfSoft", 4]].map(([id, n]) =>
    sweep(`drawBitmap2${t.length ? " tint" : ""} ${id} x${n}`, [base, ing.xform(Number(n), c.image(String(id)), 100, 0, ...(Number(n) === 4 ? ["stack" as const] : []), ...t)])));
  return [...small, ...deep, ...palettes, ...pngs, ...blends, ...tints];
}

function spriteCells(c: PartContext) {
  const frames = (n: number) => (n >= 100 ? HEAVY_FRAMES : FRAMES);
  const separate = SPRITE_SIZES.flatMap((s) => [10, 50, 100, ...(s === 128 ? [] : [200])].map((n) =>
    sweep(`separate ${s}px x${n}`, [ing.bitmap(n, c.image(`S${s}f0`), SPRITE_FRAMES, "animate")], { frames: frames(n) })));
  const sheets = SPRITE_SIZES.flatMap((s) => [10, 50, 100].map((n) =>
    sweep(`sheet ${s}px x${n}`, [ing.xform(n, c.image(`Sheet${s}`), 100, 0, "sheet", "animate")], { frames: frames(n) })));
  const others = [32, 64].flatMap((s) => [50, 100].flatMap((n) => [
    sweep(`flipped separate ${s}px x${n}`, [ing.xform(n, c.image(`S${s}f0`), 100, 0, "flip", "animate")], { frames: frames(n) }),
    sweep(`flipped sheet ${s}px x${n}`, [ing.xform(n, c.image(`Sheet${s}`), 100, 0, "flip", "sheet", "animate")], { frames: frames(n) }),
    sweep(`buffers ${s}px x${n}`, [ing.bitmap(n, c.image(`S${s}f0`), SPRITE_FRAMES, "animate", "buffer")], { frames: frames(n) }),
    sweep(`buffer sheet ${s}px x${n}`, [ing.xform(n, c.image(`Sheet${s}`), 100, 0, "sheet", "animate", "buffer")], { frames: frames(n) }),
  ]));
  const still = [sweep("separate 64px x50, one frame", [ing.bitmap(50, c.image("S64f0"))]), sweep("separate 64px x50, 8 images, still", [ing.bitmap(50, c.image("S64f0"), SPRITE_FRAMES)]), sweep("32px from a 256px sheet x50", [ing.xform(50, c.image("BigSheet32"), 100, 0, "sheet", "animate")])];
  return [...separate, ...sheets, ...others, ...still];
}

function layerCells(c: PartContext) {
  const image = c.image("Layer0"), base = ing.work(BASE_WORK_MS);
  const scroll = [1, 2, 3, 4, 5].flatMap((n) => [sweep(`resource layers x${n}`, [base, ing.layers(n, image)]), sweep(`buffer layers x${n}`, [base, ing.layers(n, image, "buffer")])]);
  const changed = [["scaled", 150, 0], ["turned10", 100, 10]].flatMap(([way, pct, deg]) => [1, 3].flatMap((n) => ([[], ["buffer"]] as FlagName[][]).flatMap((b) => ([[], ["bilinear"]] as FlagName[][]).map((f) =>
    sweep(`${b.length ? "buffer" : "resource"} layer ${way}${f.length ? "Bilinear" : ""} x${n}`, [base, ing.xform(n, image, Number(pct), Number(deg), "stack", ...b, ...f)])))));
  return [...scroll, ...changed];
}

function callCells(c: PartContext) {
  const base = ing.work(BASE_WORK_MS);
  const words = (c.vectorFonts ? ["radial", "angled", "vtext"] as const : []).flatMap((k) => [[1, 20, 5], [4, 20, 5], [4, 20, 20], [4, 40, 5], [4, 40, 12]].map(([n, size, chars]) => sweep(`${k} ${size}px ${chars} chars x${n}`, [base, ing.words(k, n!, size!, chars!)])));
  const setters = (["setStroke", "setFill", "setColor"] as const).flatMap((s) => [100, 400].map((n) => sweep(`${s} x${n}`, [base, ing.setter(n, s)])));
  const sizes: [number, number][] = [[16, 16], [64, 64], [128, 128], [256, 128], [half(c.w), half(c.h)], [c.w, c.h]];
  const buffers = sizes.flatMap(([w, h]) => [0, 16, 8].filter((d) => d <= c.bpp).map((d) => sweep(`createBufferedBitmap ${w}x${h} ${d ? `${d}-bit` : "default"} x4`, [base, ing.makeBuffer(4, w, h, d)], { frames: HEAVY_FRAMES })));
  return [...words, ...setters, ...buffers];
}

function bufferCells(c: PartContext) {
  const base = ing.work(BASE_WORK_MS), big = half(Math.min(c.w, c.h)), wide = Math.round(big * 0.85), radius = Math.round(big * 0.4);
  const cell = (note: string, draw: Ingredient) => sweep(note, [base, draw]);
  const into = ([["rect", wide], ["rect", 24], ["circle", radius], ["poly", radius], ["line", wide], ["text", 8]] as const).flatMap(([shape, size]) => [
    ...[2, 10].map((n) => cell(`${shape} ${size} into a ${big} px buffer x${n}`, ing.intoBuffer(n, shape, size, big))),
    cell(`${shape} ${size} into a ${big} px buffer x10, then drawn`, ing.intoBuffer(10, shape, size, big, "stack")),
  ]);
  const small = ([["rect", 24], ["text", 2]] as const).map(([shape, size]) => cell(`${shape} ${size} into a 64 px buffer x10`, ing.intoBuffer(10, shape, size, 64)));
  const digits = NUMBER_FONTS.flatMap((font) => ([[1, 6], [4, 6], [12, 6], [4, 2]] as const).map(([n, chars]) => cell(`${chars} digits in NUMBER_${font} x${n}`, ing.digits(n, font, chars))));
  const spaces = SPACED_FONTS.filter((_, i) => c.vectorFonts || i < 2).flatMap((font) => [0, 20].map((n) => cell(`2 letters and ${n} spaces, ${font} x4`, ing.spaces(4, font, n))));
  const textures = ([[1, 8, c.w], [1, 64, c.w], [8, 8, 64]] as const).map(([n, tile, side]) => cell(`${tile} px texture over ${side} px x${n}`, ing.texture(n, tile, side)));
  return [...into, ...small, ...digits, ...spaces, ...textures];
}

const range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
export const SCENE_SEEDS = { first: range(1, 130), second: range(131, 110), music: range(241, 20) };
const REPEAT_EVERY = 5, MUSIC_REPEATS = 25;

export const PARTS: readonly SpeedPart[] = [
  { id: "present", title: "The gap between onUpdate returning and the next one, by callback length and by what was drawn", needs: { seconds: 90, prgKb: 800, poolKb: 1600, audio: false }, cells: (c) => presentCells(c, false) },
  { id: "loads", title: "First draws of small bitmaps, and of batches spaced out, in a row and in one callback", needs: { seconds: 25, prgKb: 3000, poolKb: 450, audio: false }, cells: loadCells },
  { id: "scenes", title: "Random scenes", needs: { seconds: 300, prgKb: 5500, poolKb: 3500, audio: false }, cells: () => SCENE_SEEDS.first.map((s) => scene(s)) },
  { id: "sprites", title: "10 to 200 small sprites a frame: separate bitmaps, sheets, flips", needs: { seconds: 75, prgKb: 1000, poolKb: 350, audio: false }, cells: spriteCells },
  { id: "alpha", title: "Opaque, cut-out and soft bitmaps, stacked, blended and tinted", needs: { seconds: 80, prgKb: 2600, poolKb: 550, audio: false }, cells: alphaCells },
  { id: "layers", title: "One to five scrolling layers, scaled and turned ones", needs: { seconds: 25, prgKb: 1000, poolKb: 2800, audio: false }, cells: layerCells },
  { id: "calls", title: "drawRadialText, drawAngledText, setStroke, createBufferedBitmap", needs: { seconds: 35, prgKb: 0, poolKb: 1050, audio: false }, cells: callCells },
  {
    id: "scenesAgain", title: "More random scenes, every fifth one a repeat", needs: { seconds: 300, prgKb: 5500, poolKb: 3500, audio: false },
    cells: () => SCENE_SEEDS.second.flatMap((s, i) => [scene(s), ...(i % REPEAT_EVERY === REPEAT_EVERY - 1 ? [scene(SCENE_SEEDS.first[i]!)] : [])]),
  },
  {
    id: "music", title: "Random scenes and the presentation sweep with music playing", needs: { seconds: 150, prgKb: 5000, poolKb: 3000, audio: true },
    cells: (c) => [...SCENE_SEEDS.music.map((s) => scene(s, { music: true })), ...range(0, MUSIC_REPEATS).map((i) => scene(SCENE_SEEDS.first[i * 5]!, { music: true })), ...presentCells(c, true)],
  },
  { id: "buffers", title: "Shapes and text drawn into a buffer, number fonts, spaces in text, small textures", needs: { seconds: 60, prgKb: 0, poolKb: 350, audio: false }, cells: bufferCells },
];

// Scenes without half-size bitmaps, so that the loads part draws its own for the first time.
export const REFERENCE_SEEDS = [3, 12, 184] as const;
export const REFERENCE = "reference";
const REFERENCE_EVERY_FRAMES = 1300;

export function schedule({ width: w, height: h, bpp, ciqVersion }: Pick<Profile, "width" | "height" | "bpp" | "ciqVersion">, images: readonly SpeedImage[], parts: readonly SpeedPart[]): SpeedCell[][] {
  const image = (id: string) => {
    const i = images.findIndex((x) => x.id === id);
    if (i < 0) throw new Error(`MJ Speed has no image ${id}`);
    return i;
  };
  const vectorFonts = apiHas(loadApi(), "Toybox.Graphics", "getVectorFont", ciqVersion);
  const references = (music: boolean) => REFERENCE_SEEDS.map((s, i) => ({ ...scene(s, { music, stats: i === 0 }), note: `reference ${i + 1}`, part: REFERENCE }));
  let framesSince = Infinity;
  const out = parts.map((p) => p.cells({ w, h, bpp, vectorFonts, image }).flatMap((cell) => {
    const due = framesSince >= REFERENCE_EVERY_FRAMES;
    framesSince = (due ? 0 : framesSince) + cell.frames;
    return [...(due ? references(cell.music) : []), { ...cell, part: p.id }];
  }));
  out.at(-1)!.push(...references(false));
  return out;
}
