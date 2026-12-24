import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodePNG } from "../../src/gfx/canvas.ts";
import { clamp, fbm, hash2 } from "./noise.ts";

export const LOOM_SIZE = 233;
const ROCK = 0, MOSS = 8, FALL = 12, POOL = 20, FIRE = 26, RUNE = 30;

export const LOOM_PALETTE = [
  0x05070E, 0x0B101C, 0x141B2C, 0x1F293F, 0x2E3A55, 0x43516F, 0x60708F, 0x8D9CB8,
  0x12281F, 0x1D4431, 0x2F6A48, 0x57975F,
  0x123C74, 0x1A549C, 0x2472C4, 0x3A98E4, 0x66C0FA, 0xA8E2FF, 0xE6F8FF, 0x4EAEE8,
  0x0E2A56, 0x16407C, 0x205CA4, 0x307EC8, 0x4CA2E4, 0x2268B2,
  0xB84214, 0xE87822, 0xFFB842, 0xFFF098,
  0x785C24, 0xD8AA4A,
];

const WATERLINE = 164;
const LEFT = 56, RIGHT = 177;
const LINTEL = 48;
const FALL_HALF = 27;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const GLYPHS = ["0100111001001011", "1001011111000110", "0010011110101110", "1100001111000011", "1010010110100111", "0110101100101100"];

const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** One pixel's place in the palette. The watch turns the water, the flames and the runes by changing those colours. */
function pixel(x: number, y: number): number {
  const middle = (LOOM_SIZE - 1) / 2;
  const dither = (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;
  const shade = (light: number) => ROCK + clamp(Math.floor(light * 7 + dither), 0, 7);

  for (const post of [LEFT, RIGHT]) {
    const flameY = 135, dx = x - post, dy = y - flameY;
    const lick = Math.abs(dx + Math.sin(dy * 0.5) * 1.2) / Math.max(0.5, 6.5 - Math.abs(dy + (dy < 0 ? 0 : dy * 1.2)) * 0.42);
    if (dy > -15 && dy < 6 && lick < 1) return FIRE + clamp(3 - Math.floor(lick * 3 + (dy < -8 ? 1 : 0)), 0, 3);
    if (dy >= 5 && dy < 11 && Math.abs(dx) < 11 - (dy - 5) * 1.1) return dy < 7 ? RUNE + 1 : RUNE;
  }

  if (y >= LINTEL - 13 && y < LINTEL + 5 && Math.abs(x - middle) < 76) {
    const row = y - (LINTEL - 13);
    if (row < 2) return shade(0.85);
    if (row > 15) return shade(0.12);
    const cell = Math.floor((x - 40) / 13), u = Math.floor((x - 40 - cell * 13) / 2), v = Math.floor((row - 5) / 2);
    if (x >= 40 && cell < 12 && u < 4 && v >= 0 && v < 4 && GLYPHS[(cell * 5 + 2) % 6]![v * 4 + u] === "1") return RUNE + 1;
    return shade(0.52 + fbm(x * 0.12, y * 0.12, 71, 3) * 0.24 - row * 0.012);
  }

  for (const post of [LEFT, RIGHT]) {
    const dx = x - post, half = 13 + (y > 154 ? 4 : 0);
    if (Math.abs(dx) > half || y < LINTEL || y > WATERLINE + 5) continue;
    const u = Math.floor((dx + 4) / 2), cell = Math.floor((y - 60) / 15), v = Math.floor((y - 60 - cell * 15) / 2);
    if (y >= 60 && y < 116 && u >= 0 && u < 4 && v < 4 && GLYPHS[(cell * 2 + (post === LEFT ? 0 : 3)) % 6]![v * 4 + u] === "1") return RUNE + 1;
    const towardWater = post === LEFT ? dx / half : -dx / half;
    const round = 0.44 + towardWater * 0.26 + 0.34 * Math.exp(-((y - 130) ** 2) / 700);
    const joint = (y - LINTEL) % 30 < 1 ? -0.22 : 0;
    return shade(round + joint + (fbm(x * 0.15, y * 0.15, 17, 3) - 0.5) * 0.35);
  }

  const splash = Math.hypot((x - middle) / 34, (y - WATERLINE - 2) / 9);
  if (splash < 1 && hash2(x >> 1, y >> 1, 5) > splash * 0.9) return FALL + 4 + Math.floor(hash2(x >> 1, y >> 1, 9) * 3);

  const spread = FALL_HALF + smooth(LINTEL, WATERLINE, y) * 5;
  if (Math.abs(x - middle) < spread && y >= LINTEL && y < WATERLINE) {
    const thread = Math.floor(((x - middle) / spread) * 14 + 100);
    const offset = hash2(thread, 3, 41) * 8, long = 5 + hash2(thread, 8, 43) * 3;
    const edge = Math.abs(((x - middle) / spread) * 14 + 100 - thread - 0.5);
    if (edge > 0.36 && thread % 2 === 0) return FALL;
    return FALL + (Math.floor(y / long + offset) & 7);
  }

  if (y >= WATERLINE) {
    const near = (y - WATERLINE) / (LOOM_SIZE - WATERLINE);
    const across = (x - middle) / (0.55 + near * 0.75), away = (y - WATERLINE) / (0.16 + near * 0.32);
    const ring = Math.hypot(across, away) * 0.115 - near * 2 + fbm(x * 0.05, y * 0.12, 90, 3) * 1.4;
    const bank = 100 + near * 34 + fbm(y * 0.09, 4, 12, 3) * 16;
    if (Math.abs(x - middle) > bank) return shade(0.10 + fbm(x * 0.1, y * 0.1, 33, 4) * 0.3);
    return POOL + (((Math.floor(ring) % 6) + 6) % 6);
  }

  const stone = fbm(x * 0.055, y * 0.055, 303, 5), grain = fbm(x * 0.2, y * 0.2, 77, 3);
  const drop = 16 + 26 * Math.pow(Math.abs(Math.sin(x * 0.083 + 1.1)), 5) + 14 * Math.pow(Math.abs(Math.sin(x * 0.19)), 7) + stone * 8;
  const wall = 92 - 16 * smooth(110, 30, y) + (fbm(y * 0.06, 2, 55, 3) - 0.5) * 34;
  if (y < drop || Math.abs(x - middle) > wall + 10) return shade(0.05 + stone * 0.18);
  const torch = Math.max(...[LEFT, RIGHT].map((p) => Math.exp(-(((x - p) / 40) ** 2 + ((y - 128) / 44) ** 2))));
  const water = Math.exp(-(((x - middle) / 46) ** 2)) * smooth(40, 150, y);
  const ledge = Math.sin(y * 0.24 + stone * 9);
  if (ledge > 0.86 && grain > 0.42 && y > 70) return MOSS + clamp(Math.floor((torch + water) * 2.4 + dither), 0, 3);
  return shade(0.24 + torch * 0.30 + water * 0.16 + (stone - 0.5) * 0.45 + (grain - 0.5) * 0.22 + ledge * 0.05);
}

/** Draws the cavern again: `bun demos/mirage2/loom.ts`. */
export function writeLoom(drawables: string): void {
  const px = new Uint32Array(LOOM_SIZE * LOOM_SIZE);
  for (let y = 0; y < LOOM_SIZE; y++) {
    for (let x = 0; x < LOOM_SIZE; x++) px[y * LOOM_SIZE + x] = (0xFF000000 | LOOM_PALETTE[pixel(x, y)]!) >>> 0;
  }
  writeFileSync(join(drawables, "loom_cavern.png"), encodePNG(LOOM_SIZE, LOOM_SIZE, px, false));
}

if (import.meta.main) writeLoom(join(import.meta.dir, "resources", "drawables"));
