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
// `greyed` is how much of a colour's distance from grey is dropped: the 64 colours hold no faint tints, and a floor's would be specks.
interface Look { gamma: number; greyed: number }
const SOLID: Look = { gamma: 0.85, greyed: 0 }, WALLS: Look = { gamma: 0.85, greyed: 12 }, GROUND: Look = { gamma: 1, greyed: 14 };
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map((row) => row.map((v) => (v + 0.5) / 16 - 0.5));

const baked = readFileSync(`${APP}/source/Baked.mc`, "utf8");
const list = <T>(name: string) => JSON.parse(baked.match(new RegExp(`const ${name} = (\\[.*\\]) as`))![1]!) as T;

function shrink(from: Image, x0: number, wide: number, toWide: number, toTall: number, look: Look): Image {
  const out = blank(toWide, toTall);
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
    if (seen * 2 < all) continue;
    out.rgba.set([...dither(sum.map((v) => v / seen), x, y, look), 255], (y * toWide + x) * 4);
  }
  return out;
}

const EYE = [0.55, 0.8, 0.42];
const PALETTE = Array.from({ length: 64 }, (_, n) => [n >> 4, (n >> 2) & 3, n & 3].map((v) => v * 85));
const PAIRS = PALETTE.flatMap((one, n) => PALETTE.slice(n).map((two) => [one, two] as const));
const mixes = new Map<number, { one: number[]; two: number[]; part: number }>();

/** The two of the 64 colours whose mix comes nearest. Two that differ much show as noise once a wall is close. */
function mix(colour: number[]) {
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
    off += apart * NOISE * part * (1 - part);
    if (off < least) {
      least = off;
      best = { one, two, part };
    }
  }
  mixes.set(key, best!);
  return best!;
}

function strong(colour: number[], greyed: number): number[] {
  const grey = (Math.max(...colour) + Math.min(...colour)) / 2;
  return colour.map((v) => grey + Math.sign(v - grey) * Math.max(0, Math.abs(v - grey) - greyed));
}

function dither(colour: number[], x: number, y: number, { gamma, greyed }: Look): number[] {
  const { one, two, part } = mix(strong(colour, greyed).map((v) => Math.min(255, 255 * (v / 255) ** gamma)));
  return part > BAYER[y & 3]![x & 3]! + 0.5 ? two : one;
}

function beside(cells: Image[]): Image {
  const w = cells[0]!.w, out = blank(w * cells.length, cells[0]!.h);
  cells.forEach((cell, n) => {
    for (let y = 0; y < cell.h; y++) out.rgba.set(cell.rgba.subarray(y * w * 4, (y + 1) * w * 4), (y * out.w + n * w) * 4);
  });
  return out;
}

rmSync(TO, { recursive: true, force: true });
mkdirSync(`${TO}/kit`, { recursive: true });
for (const file of readdirSync(`${FROM}/kit`)) {
  if (file.endsWith("-lit.png")) continue;
  const image = readPng(`${FROM}/kit/${file}`), sheet = file.match(/-(\d)\d\.png$/);
  let out: Image;
  if (sheet) {
    const { wide, shrink: by } = SIZES[Number(sheet[1])]!, cell = image.w / SLANTS_PER_SHEET;
    out = beside(Array.from({ length: SLANTS_PER_SHEET }, (_, n) => shrink(image, n * cell, cell, wide, Math.round(image.h * by), WALLS)));
  } else {
    const by = /^(floor|ceiling|raised|roof|sky|tread|riser)/.test(file) ? 1 / PLANE_SHRINK : SPRITE_SHRINK;
    out = shrink(image, 0, image.w, Math.round(image.w * by), Math.round(image.h * by), /^(floor|ceiling|raised|roof)/.test(file) ? GROUND : SOLID);
  }
  writePng(`${TO}/kit/${file}`, out);
}
writePng(`${TO}/icon.png`, readPng(`${FROM}/icon.png`));
writeFileSync(`${TO}/kit.xml`, readFileSync(`${FROM}/kit.xml`, "utf8").split("\n").filter((line) => !line.includes("_lit\"")).join("\n")
  .replaceAll(' packingFormat="png"', "").replaceAll(/filename="((?:level|books)\d+\.json)"/g, 'filename="../resources/$1"'));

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
