// Turns the fenix 9 Pro's pictures into the fenix 7X's: smaller, and dithered to its 64 colours. Writes resources-fenix7x and source/BakedTight.mc.
// bun demos/kitbash/art/fenix7x/bake.ts
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { blank, readPng, writePng, type Image } from "./png.ts";

const APP = `${import.meta.dir}/../..`, FROM = `${APP}/resources`, TO = `${APP}/resources-fenix7x`;
const SLANTS_PER_SHEET = 7;
// Seven of each fit rows of 256, 192 and 128 bytes, as the watch pads a row to 64.
const CLOSE = { wide: 36, shrink: 0.5 }, MIDDLE = { wide: 27, shrink: 0.6 }, SMALL = { wide: 18, shrink: 0.6 };
const SIZES = [CLOSE, MIDDLE, SMALL];
const SPRITE_SHRINK = 280 / 466, PLANE_SHRINK = 2;
const NOISE = 0.35;
// Only 4 of the 64 colours are greys, so a surface that is nearly grey needs its tint made stronger to keep any. `spread` is how many pixels
// round each one share a tint, as every pixel's own would be specks. `tone` is added for stone that is grey on the 9 Pro too, as a share of its brightness.
interface Look { gamma: number; vivid: number; spread: number; tone?: number[] }
const SOLID: Look = { gamma: 0.85, vivid: 1.3, spread: 0 }, WALLS: Look = { gamma: 0.85, vivid: 1.5, spread: 2 }, GROUND: Look = { gamma: 0.95, vivid: 1.6, spread: 14 };
const WARM = [0.25, -0.1, -0.1], SLATE = [0.05, -0.08, 0.5], SAND = [0.4, 0, -0.7];
const TONES: [RegExp, number[]][] = [
  [/^(floor0|ceiling0)/, WARM],
  [/^(floor1|ceiling1|raised1|roof1|bulwark|ledge)/, SLATE],
  [/^(floor3|ceiling3|raised3|tread|risers?|vaults?|arch|ashlars?|footing|flight)\b/, SAND],
];
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map((row) => row.map((v) => (v + 0.5) / 16 - 0.5));

const baked = readFileSync(`${APP}/source/Baked.mc`, "utf8");
const list = <T>(name: string) => JSON.parse(baked.match(new RegExp(`const ${name} = (\\[.*\\]) as`))![1]!) as T;

const CELLS = list<number[]>("SHEET_WIDE");

function shrink(from: Image, x0: number, wide: number, toWide: number, toTall: number, look: Look): Image {
  const means: (number[] | undefined)[] = [];
  for (let y = 0; y < toTall; y++) for (let x = 0; x < toWide; x++) {
    const left = (x * wide) / toWide, right = ((x + 1) * wide) / toWide, top = (y * from.h) / toTall, foot = ((y + 1) * from.h) / toTall;
    const sum = [0, 0, 0];
    let seen = 0, all = 0;
    for (let v = Math.floor(top); v < foot; v++) for (let u = Math.floor(left); u < right; u++) {
      const part = (Math.min(u + 1, right) - Math.max(u, left)) * (Math.min(v + 1, foot) - Math.max(v, top));
      const at = (v * from.w + x0 + u) * 4, weight = (part * from.rgba[at + 3]!) / 255;
      for (let c = 0; c < 3; c++) sum[c]! += from.rgba[at + c]! * weight;
      seen += weight;
      all += part;
    }
    means.push(seen * 2 < all ? undefined : sum.map((v) => v / seen));
  }
  const out = blank(toWide, toTall);
  for (let y = 0; y < toTall; y++) for (let x = 0; x < toWide; x++) {
    const mine = means[y * toWide + x];
    if (!mine) continue;
    const tint = [0, 0, 0];
    let light = 0;
    for (let v = Math.max(0, y - look.spread); v <= Math.min(toTall - 1, y + look.spread); v++) for (let u = Math.max(0, x - look.spread); u <= Math.min(toWide - 1, x + look.spread); u++) {
      const near = means[v * toWide + u];
      if (!near) continue;
      for (let c = 0; c < 3; c++) tint[c]! += near[c]!;
      light += bright(near);
    }
    out.rgba.set([...dither(vivid(mine, tint.map((v) => v / Math.max(1, light)), look), x, y), 255], (y * toWide + x) * 4);
  }
  return out;
}

const bright = ([r, g, b]: number[]) => 0.3 * r! + 0.59 * g! + 0.11 * b!;

function vivid(colour: number[], tint: number[], { gamma, vivid, tone = [0, 0, 0] }: Look): number[] {
  const light = 255 * (bright(colour) / 255) ** gamma;
  return tint.map((v, c) => Math.max(0, Math.min(255, light * (1 + (v - 1) * vivid + tone[c]!))));
}

const EYE = [0.55, 0.8, 0.42];
const PALETTE = Array.from({ length: 64 }, (_, n) => [n >> 4, (n >> 2) & 3, n & 3].map((v) => v * 85));
const PAIRS = PALETTE.flatMap((one, n) => PALETTE.slice(n).map((two) => [one, two] as const));
const mixes = new Map<number, { one: number[]; two: number[]; part: number }>();

const HUE = 0.4;
/** How far a dot's tint is from the one it stands for, squared. */
function astray(dot: number[], colour: number[]): number {
  const apart = bright(dot) - bright(colour);
  return dot.reduce((sum, v, c) => sum + ((v - colour[c]! - apart) * EYE[c]!) ** 2, 0);
}

/** The two of the 64 colours whose mix comes nearest. Two that differ much, or have another tint, show as noise once a wall is close. */
function mix(exact: number[]) {
  const colour = exact.map((v) => (v & ~3) + 2);
  const key = colour.reduce((sum, v) => sum * 64 + (v >> 2), 0);
  let best = mixes.get(key);
  if (best) return best;
  let least = Infinity;
  for (const [one, two] of PAIRS) {
    let along = 0, apart = 0, off = 0;
    for (let c = 0; c < 3; c++) {
      const step = (two[c]! - one[c]!) * EYE[c]!;
      along += (colour[c]! - one[c]!) * EYE[c]! * step;
      apart += step * step;
    }
    const part = apart === 0 ? 0 : Math.max(0, Math.min(1, along / apart));
    for (let c = 0; c < 3; c++) off += ((one[c]! + (two[c]! - one[c]!) * part - colour[c]!) * EYE[c]!) ** 2;
    off += apart * NOISE * part * (1 - part) + HUE * (astray(one, colour) * (1 - part) + astray(two, colour) * part);
    if (off < least) {
      least = off;
      best = { one, two, part };
    }
  }
  mixes.set(key, best!);
  return best!;
}

function dither(colour: number[], x: number, y: number): number[] {
  const { one, two, part } = mix(colour);
  return part > BAYER[y & 3]![x & 3]! + 0.5 ? two : one;
}

function beside(cells: Image[]): Image {
  const w = cells[0]!.w, out = blank(w * cells.length, cells[0]!.h);
  cells.forEach((cell, n) => {
    for (let y = 0; y < cell.h; y++) out.rgba.set(cell.rgba.subarray(y * w * 4, (y + 1) * w * 4), (y * out.w + n * w) * 4);
  });
  return out;
}

const listed = readFileSync(`${FROM}/kit.xml`, "utf8");
rmSync(TO, { recursive: true, force: true });
mkdirSync(`${TO}/kit`, { recursive: true });
for (const file of readdirSync(`${FROM}/kit`)) {
  if (file.endsWith("-lit.png") || !listed.includes(`"kit/${file}"`)) continue;
  const tone = TONES.find(([name]) => name.test(file))?.[1];
  const image = readPng(`${FROM}/kit/${file}`), sheet = file.match(/-(\d)(\d)\.png$/);
  let out: Image;
  if (sheet) {
    const { wide, shrink: by } = SIZES[Number(sheet[1])]!, cell = CELLS[Number(sheet[1])]!, tall = Math.round(image.h * by);
    const slantsTrimmed = SLANTS_PER_SHEET - image.w / cell, first = sheet[2] === "0" ? slantsTrimmed : 0;
    out = beside(Array.from({ length: SLANTS_PER_SHEET }, (_, n) => n < first || n >= first + image.w / cell ? blank(wide, tall) : shrink(image, (n - first) * cell, cell, wide, tall, { ...WALLS, tone })));
  } else {
    const by = /^(floor|ceiling|raised|roof|sky|tread|riser)/.test(file) ? 1 / PLANE_SHRINK : SPRITE_SHRINK;
    out = shrink(image, 0, image.w, Math.round(image.w * by), Math.round(image.h * by), /^(floor|ceiling|raised|roof)/.test(file) ? { ...GROUND, tone } : { ...SOLID, tone });
  }
  writePng(`${TO}/kit/${file}`, out);
}
writePng(`${TO}/icon.png`, readPng(`${FROM}/icon.png`));
writeFileSync(`${TO}/kit.xml`, listed.split("\n").filter((line) => !line.includes("_lit\"")).join("\n")
  .replaceAll(' packingFormat="png"', "").replaceAll('automaticPalette="true"', 'automaticPalette="false"').replaceAll(/filename="((?:level|books)\d+\.json)"/g, 'filename="../resources/$1"'));

const half = (name: string) => Number(baked.match(new RegExp(`const ${name} = (\\d+)`))![1]) / PLANE_SHRINK;
const numbers = (values: number[]) => `[${values.join(", ")}]`;
writeFileSync(`${APP}/source/BakedTight.mc`, `// Written by art/fenix7x/bake.ts.
import Toybox.Lang;

(:tight) const PACKED = true;
(:tight) const PLANE_SHRINK = ${PLANE_SHRINK};
(:tight) const SHEET_WIDE = ${numbers(SIZES.map((s) => s.wide))} as Array<Number>;
(:tight) const MIDDLE_WIDE = ${MIDDLE.wide};
(:tight) const SMALL_WIDE = ${SMALL.wide};
(:tight) const SHEET_TALL = [${list<number[][]>("SHEET_TALL").map((row, size) => numbers(row.map((v) => Math.round(v * SIZES[size]!.shrink)))).join(", ")}] as Array<Array<Number> >;
${["TREAD_WIDE", "TREAD_TALL", "RISER_WIDE", "RISER_TALL", "SKY_WIDE", "SKY_TALL"].map((name) => `(:tight) const ${name} = ${half(name)};`).join("\n")}
(:tight) const SPRITE_WIDE = ${numbers(list<number[]>("SPRITE_WIDE").map((v) => Math.round(v * SPRITE_SHRINK)))} as Array<Number>;
(:tight) const SPRITE_TALL = ${numbers(list<number[]>("SPRITE_TALL").map((v) => Math.round(v * SPRITE_SHRINK)))} as Array<Number>;

(:tight)
function litSheets() as Array<ResourceId?> {
    return new Array<ResourceId?>[TALLNESS.size()];
}
`);
