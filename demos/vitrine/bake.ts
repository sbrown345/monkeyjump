import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodePNG } from "../../src/gfx/canvas.ts";
import { MODELS, bakeModel, modelSource, writeAtlases } from "./models.ts";
import { BODY, LID, LIGHT_COS, LIGHT_SIN, argb, atlasPng, cullCond, emitQuad, fmt, grid, layoutWord, pack, type Cell, type EmitQuad, type Frame } from "./emit.ts";

type V3 = [number, number, number];
type Rgb = [number, number, number];

const ROOT = import.meta.dir;
const DRAWABLES = join(ROOT, "resources", "drawables");
const SOURCE = join(ROOT, "source");

const argPx = process.argv.indexOf("--cell-px");
const argModels = process.argv.indexOf("--models");
const MODEL_CELL_BYTES = 600 * 1024;
const MAX_CELL_PX = argPx > 0 ? Number(process.argv[argPx + 1]) : 8192;
const TEXELS_PER_UNIT = 120;
const SHADOW_W = 64;
const SHADOW_H = 32;
const PEDESTAL_W = 96;
const BACKDROP_W = 64, BACKDROP_H = 466;
const PEDESTAL_H = 40;

const BODY_W = 1.6;
const BODY_D = 1.0;
const BODY_H = 0.8;
const LID_R = BODY_D / 2;
const LID_SEGMENTS = 6;
const COIN_Y = 0.66;
const X0 = -BODY_W / 2;
const X1 = BODY_W / 2;
const Z0 = -BODY_D / 2;
const Z1 = BODY_D / 2;
const CENTER: V3 = [0, (BODY_H + LID_R) / 2, 0];
const SCALE = 1 / Math.hypot(X1, BODY_H + LID_R - CENTER[1], Z1);
const ARC = Math.PI * LID_R;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3) => mul(a, 1 / len(a));
const model = (p: V3): V3 => mul(sub(p, CENTER), SCALE);
const ring = (theta: number): [number, number] => [BODY_H + LID_R * Math.sin(theta), LID_R * Math.cos(theta)];
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale = (c: Rgb, s: number): Rgb => [c[0] * s, c[1] * s, c[2] * s];
const hex = (v: number): Rgb => [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
const ditherTo565 = (c: Rgb, x: number, y: number): Rgb => {
  const step = (v: number, most: number) => Math.floor(v * most + (BAYER[(y & 7) * 8 + (x & 7)]! + 0.5) / 64) / most;
  return [step(c[0], 31), step(c[1], 63), step(c[2], 31)];
};
function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function noise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0, amp = 0.5, total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, seed + i * 17) * amp;
    total += amp;
    x *= 2.03;
    y *= 2.03;
    amp *= 0.5;
  }
  return sum / total;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WOOD_DARK = hex(0x4a2a14);
const WOOD_LIGHT = hex(0xb27a45);
const IRON = hex(0x3d4148);
const BRASS_LIGHT = hex(0xf0c86a);
const BRASS_DARK = hex(0x7a5520);

function wood(along: number, across: number, plank: number, seed: number): Rgb {
  const k = Math.floor(across / plank);
  const t = across / plank - k;
  const span = 0.55 + 0.45 * hash(k, 1, seed);
  const sj = (along + hash(k, 2, seed) * span) / span;
  const seg = Math.floor(sj);
  const r = hash(k * 31 + seg, 3, seed);
  const g = fbm((along + r * 40) * 2.5, across * 30 + r * 50, seed + 7);
  const rings = 0.5 + 0.5 * Math.sin(across * 140 + g * 14 + r * 20 + Math.sin(along * 6 + r * 9) * 2);
  let c = mix(WOOD_DARK, WOOD_LIGHT, clamp01(0.2 + 0.55 * g + 0.25 * rings));
  c = scale(c, 0.8 + 0.35 * r);
  const knotX = (hash(k, 9, seed) * 3 + seg) * span;
  const kd = Math.hypot((along + hash(k, 2, seed) * span - knotX - span * 0.5) * 1.4, (t - 0.5) * plank * 2.2);
  if (hash(k * 7 + seg, 11, seed) < 0.35 && kd < 0.035) c = scale(c, 0.45 + 0.4 * (0.5 + 0.5 * Math.sin(kd * 400)));
  const edge = Math.min(t, 1 - t) * plank;
  if (edge < 0.007) return scale(WOOD_DARK, 0.35);
  if (t < 0.5) c = scale(c, 1 - 0.35 * (1 - smooth(0.007, 0.025, edge)));
  else c = scale(c, 1 + 0.15 * (1 - smooth(0.007, 0.02, edge)));
  if ((sj - seg) * span < 0.006) return scale(c, 0.35);
  return c;
}

function iron(along: number, w: number, seed: number): Rgb {
  const n = fbm(along * 40, w * 3, seed + 3, 3);
  let c = scale(IRON, 0.75 + 0.5 * n);
  if (w < 0.12) c = scale(c, 1.45);
  else if (w > 0.88) c = scale(c, 0.55);
  return c;
}

function rivet(dx: number, dy: number, r: number): Rgb | null {
  const d = Math.hypot(dx, dy) / r;
  if (d > 1) return null;
  if (d > 0.85) return scale(IRON, 0.35);
  const nz = Math.sqrt(1 - d * d * 0.9);
  const l = clamp01((-dx / r) * 0.45 + (-dy / r) * 0.55 + nz * 0.7);
  const spec = Math.pow(clamp01((-dx / r) * 0.4 + (-dy / r) * 0.5 + nz * 0.76), 30);
  return add3(scale(hex(0x6a6f78), 0.35 + 0.9 * l), spec * 0.8);
}

const add3 = (c: Rgb, s: number): Rgb => [c[0] + s, c[1] + s, c[2] + s];

function bandRivets(along: number, across: number, width: number, spacing: number, offset: number): Rgb | null {
  const k = Math.round((along - offset) / spacing);
  return rivet(along - offset - k * spacing, across - width / 2, 0.026);
}

function brass(px: number, py: number, w: number, h: number): Rgb {
  const e = Math.min(px, py, w - px, h - py);
  let c = mix(BRASS_LIGHT, BRASS_DARK, clamp01(py / h * 0.8 + fbm(px * 30, py * 30, 5, 3) * 0.3));
  if (e < 0.014) c = scale(c, px < w / 2 && py < h / 2 ? 1.25 : 0.6);
  return c;
}

function lockPlate(x: number, y: number): Rgb | null {
  const w = 0.26, h = 0.3, left = -w / 2, top = 0.74;
  const px = x - left, py = top - y;
  if (px < 0 || px > w || py < 0 || py > h) return null;
  for (const [rx, ry] of [[0.035, 0.035], [w - 0.035, 0.035], [0.035, h - 0.035], [w - 0.035, h - 0.035]] as const) {
    const r = rivet(px - rx, py - ry, 0.018);
    if (r) return mix(r, hex(0xe0b860), 0.4);
  }
  const kx = px - w / 2, ky = py - 0.15;
  if (Math.hypot(kx, ky) < 0.028 || (ky > 0 && ky < 0.075 && Math.abs(kx) < 0.012 + ky * 0.12)) return hex(0x0c0806);
  if (Math.hypot(kx, ky) < 0.05) return scale(brass(px, py, w, h), 0.75);
  return brass(px, py, w, h);
}

function handle(a: number, y: number): Rgb | null {
  const dx = a, dy = y - 0.5;
  const plate = Math.abs(dx) < 0.06 && dy > 0.04 && dy < 0.14;
  const ring = Math.hypot(dx, (dy - 0.02) * 1.2);
  if (ring > 0.1 && ring < 0.13 && dy < 0.06) {
    const t = (ring - 0.1) / 0.03;
    return scale(hex(0x6a6f78), 0.4 + 0.9 * Math.sin(t * Math.PI) * (dy < -0.04 ? 0.7 : 1));
  }
  if (ring >= 0.13 && ring < 0.15 && dy < 0.02 && dy > -0.12) return null;
  if (plate) return iron(dx, (dy - 0.04) / 0.1, 4);
  return null;
}

function shadowRing(a: number, y: number): number {
  const ring = Math.hypot(a, (y - 0.5 - 0.02 + 0.02) * 1.2);
  return ring > 0.12 && ring < 0.16 && y - 0.5 < -0.02 ? 0.55 : 1;
}

const CORNERS = [0, BODY_W, BODY_W + BODY_D, 2 * BODY_W + BODY_D, 2 * (BODY_W + BODY_D)];

function bodyOuter(face: number, p: V3): Rgb {
  const a = face === 0 ? p[0] - X0 : face === 1 ? BODY_W + (Z1 - p[2]) : face === 2 ? BODY_W + BODY_D + (X1 - p[0]) : 2 * BODY_W + BODY_D + (p[2] - Z0);
  const y = p[1];
  const bw = 0.075;
  const corner = Math.min(...CORNERS.map((c) => Math.abs(a - c)));
  if (face === 0) {
    const lock = lockPlate(p[0], y);
    if (lock) return lock;
  }
  if (face === 1 || face === 3) {
    const mid = face === 1 ? BODY_W + BODY_D / 2 : 2 * BODY_W + 1.5 * BODY_D;
    const h = handle(a - mid, y);
    if (h) return h;
  }
  if (corner < bw) {
    const r = bandRivets(y, corner, bw, 0.16, 0.08);
    if (r && y > bw && y < BODY_H - bw) return r;
    return iron(y, corner / bw, 1);
  }
  if (y < bw || y > BODY_H - bw) {
    const w = y < bw ? (bw - y) / bw : (y - (BODY_H - bw)) / bw;
    const r = bandRivets(a, (y < bw ? bw - y : BODY_H - y), bw, 0.15, 0.04);
    if (r) return r;
    return iron(a, y < bw ? 1 - w : w, 2);
  }
  if (face === 0 || face === 2) {
    for (const bx of [-0.45, 0.45]) {
      const d = p[0] - bx;
      if (Math.abs(d) < 0.045) {
        const r = bandRivets(y, d + 0.045, 0.09, 0.16, 0.08);
        if (r) return r;
        return iron(y, (d + 0.045) / 0.09, 3);
      }
    }
  }
  let c = wood(a, BODY_H - y, BODY_H / 4, 11);
  if (face === 1 || face === 3) c = scale(c, shadowRing(a - (face === 1 ? BODY_W + BODY_D / 2 : 2 * BODY_W + 1.5 * BODY_D), y));
  return c;
}

function lidOuter(x: number, s: number): Rgb {
  const bw = 0.075;
  if (Math.abs(x) < 0.085 && s > ARC - 0.2) {
    const px = x + 0.085, py = s - (ARC - 0.2);
    const loop = Math.hypot(px - 0.085, py - 0.14);
    if (loop < 0.03) return hex(0x0c0806);
    if (loop < 0.045) return scale(BRASS_DARK, 0.7);
    return brass(px, py, 0.17, 0.2);
  }
  const edge = Math.min(Math.abs(x - X0), Math.abs(x - X1));
  if (edge < bw) {
    const r = bandRivets(s, edge, bw, 0.17, 0.09);
    if (r && s > bw && s < ARC - bw) return r;
    return iron(s, edge / bw, 5);
  }
  if (s < bw * 0.7 || s > ARC - bw) {
    const w = s < bw ? 1 - s / (bw * 0.7) : (s - (ARC - bw)) / bw;
    const r = bandRivets(x, s < bw ? s : ARC - s, bw, 0.15, 0.04);
    if (r && s > ARC - bw) return r;
    return iron(x, w, 6);
  }
  for (const bx of [-0.45, 0.45]) {
    const d = x - bx;
    if (Math.abs(d) < 0.045) {
      const r = bandRivets(s, d + 0.045, 0.09, 0.17, 0.09);
      if (r) return r;
      return iron(s, (d + 0.045) / 0.09, 7);
    }
  }
  return wood(x, s, ARC / (LID_SEGMENTS * 2), 23);
}

const CAP_RING = Array.from({ length: LID_SEGMENTS + 1 }, (_, k) => ring((k * Math.PI) / LID_SEGMENTS));

function capInside(y: number, z: number): number {
  if (y < BODY_H) return -1;
  let best = Infinity;
  for (let k = 0; k < LID_SEGMENTS; k++) {
    const [ay, az] = CAP_RING[k]!, [by, bz] = CAP_RING[k + 1]!;
    const ex = bz - az, ey = by - ay;
    const side = (z - az) * ey - (y - ay) * ex;
    if (side > 0) return -1;
    const t = clamp01(((z - az) * ex + (y - ay) * ey) / (ex * ex + ey * ey));
    best = Math.min(best, Math.hypot(z - az - ex * t, y - ay - ey * t));
  }
  return best;
}

function capOuter(y: number, z: number): Rgb | null {
  const d = capInside(y, z);
  if (d < 0) return null;
  if (d < 0.07) {
    const ang = Math.atan2(y - BODY_H, z);
    const r = bandRivets(ang * LID_R, d, 0.07, 0.15, 0.06);
    if (r && y > BODY_H + 0.05) return r;
    return iron(ang * LID_R, 1 - d / 0.07, 8);
  }
  return wood(z, y - BODY_H, 0.125, 31);
}

const INNER = 0.55;

function innerWall(along: number, y: number): Rgb {
  const depth = smooth(COIN_Y, COIN_Y + 0.12, y);
  return scale(wood(along, BODY_H - y, BODY_H / 4, 41), INNER * (0.45 + 0.55 * depth));
}

function lidPanel(x: number, z: number): Rgb {
  const edge = Math.min(x - X0, X1 - x, z - Z0, Z1 - z);
  if (edge < 0.05) {
    const r = bandRivets(Math.abs(z - Z0) < 0.05 || Math.abs(z - Z1) < 0.05 ? x : z, edge, 0.05, 0.16, 0.08);
    if (r) return scale(r, 0.7);
    return scale(iron(x + z, 1 - edge / 0.05, 9), 0.75);
  }
  return scale(wood(x, z, BODY_D / 6, 53), INNER * (0.7 + 0.3 * smooth(0.05, 0.16, edge)));
}

interface Coin {
  x: number;
  z: number;
  r: number;
  sx: number;
  rot: number;
  tilt: number;
  gem: Rgb | null;
}

const COINS: Coin[] = (() => {
  const rand = rng(77);
  const coins: Coin[] = [];
  const gems = [hex(0xd0203a), hex(0x20a050), hex(0x2a60e0), hex(0xa040d0)];
  for (let i = 0; i < 260; i++) {
    const gem = rand() < 0.035 ? gems[Math.floor(rand() * gems.length)]! : null;
    coins.push({
      x: X0 + 0.04 + rand() * (BODY_W - 0.08),
      z: Z0 + 0.04 + rand() * (BODY_D - 0.08),
      r: gem ? 0.035 + rand() * 0.015 : 0.05 + rand() * 0.025,
      sx: 0.65 + rand() * 0.35,
      rot: rand() * Math.PI,
      tilt: rand() * Math.PI * 2,
      gem,
    });
  }
  return coins;
})();

function coins(x: number, z: number): Rgb {
  const wall = Math.min(x - X0, X1 - x, z - Z0, Z1 - z);
  const ao = 0.55 + 0.45 * smooth(0, 0.12, wall);
  let c: Rgb = scale(hex(0x6a4810), 0.6 + 0.4 * fbm(x * 20, z * 20, 81, 3));
  for (let i = COINS.length - 1; i >= 0; i--) {
    const k = COINS[i]!;
    const dx = x - k.x, dz = z - k.z;
    const cr = Math.cos(k.rot), sr = Math.sin(k.rot);
    const u = (dx * cr + dz * sr) / k.sx, v = -dx * sr + dz * cr;
    const d = Math.hypot(u, v) / k.r;
    if (d > 1) continue;
    if (k.gem) {
      const facet = Math.floor((Math.atan2(v, u) + Math.PI) / (Math.PI / 3));
      const l = 0.55 + 0.45 * Math.cos(facet * 1.1 + k.tilt) * (1 - d * 0.5);
      c = d > 0.85 ? scale(k.gem, 0.3) : add3(scale(k.gem, l), d < 0.25 ? 0.5 : 0);
    } else {
      const lx = Math.cos(k.tilt) * 0.5, ly = Math.sin(k.tilt) * 0.5;
      const shade = 0.75 + 0.35 * (u / k.r * lx + v / k.r * ly);
      let g = mix(hex(0xb07a18), hex(0xffe27a), clamp01(shade - 0.25));
      if (d > 0.86) g = scale(hex(0x8a5a10), 0.8 + 0.4 * (u * lx + v * ly) / k.r);
      else if (d > 0.62 && d < 0.7) g = scale(g, 0.75);
      else if (d < 0.3) g = scale(g, 0.92 + 0.15 * fbm(u * 200, v * 200, 91, 2));
      const spec = Math.pow(clamp01(1 - Math.hypot(u / k.r + lx * 0.6, v / k.r + ly * 0.6) * 1.6), 3);
      c = add3(g, spec * 0.45);
    }
    break;
  }
  return scale(c, ao);
}

interface QuadDef {
  name: string;
  group: 0 | 1;
  p0: V3;
  p1: V3;
  p2: V3;
  glow: boolean;
  slack?: number;
  alpha: boolean;
  texel: (p: V3, fu: number, fv: number) => Rgb | null;
}

function lidSegment(k: number): QuadDef {
  const [ya, za] = ring(((k + 1) * Math.PI) / LID_SEGMENTS);
  const [yb, zb] = ring((k * Math.PI) / LID_SEGMENTS);
  const sTop = ARC - ((k + 1) * ARC) / LID_SEGMENTS;
  const sBot = ARC - (k * ARC) / LID_SEGMENTS;
  return {
    name: `lid${k}`,
    group: 1,
    p0: [X0, ya, za],
    p1: [X1, ya, za],
    p2: [X0, yb, zb],
    glow: false,
    alpha: false,
    texel: (p, _fu, fv) => lidOuter(p[0], sTop + (sBot - sTop) * fv),
  };
}

const TOP = BODY_H + LID_R;
const QUADS: QuadDef[] = [
  { name: "front", group: 0, p0: [X0, BODY_H, Z1], p1: [X1, BODY_H, Z1], p2: [X0, 0, Z1], glow: false, alpha: false, texel: (p) => bodyOuter(0, p) },
  { name: "right", group: 0, p0: [X1, BODY_H, Z1], p1: [X1, BODY_H, Z0], p2: [X1, 0, Z1], glow: false, alpha: false, texel: (p) => bodyOuter(1, p) },
  { name: "back", group: 0, p0: [X1, BODY_H, Z0], p1: [X0, BODY_H, Z0], p2: [X1, 0, Z0], glow: false, alpha: false, texel: (p) => bodyOuter(2, p) },
  { name: "left", group: 0, p0: [X0, BODY_H, Z0], p1: [X0, BODY_H, Z1], p2: [X0, 0, Z0], glow: false, alpha: false, texel: (p) => bodyOuter(3, p) },
  ...Array.from({ length: LID_SEGMENTS }, (_, k) => lidSegment(k)),
  { name: "capRight", group: 1, p0: [X1, TOP, Z1], p1: [X1, TOP, Z0], p2: [X1, BODY_H, Z1], glow: false, alpha: true, texel: (p) => capOuter(p[1], p[2]) },
  { name: "capLeft", group: 1, p0: [X0, TOP, Z0], p1: [X0, TOP, Z1], p2: [X0, BODY_H, Z0], glow: false, alpha: true, texel: (p) => capOuter(p[1], p[2]) },
  { name: "coins", group: 0, p0: [X0, COIN_Y, Z0], p1: [X1, COIN_Y, Z0], p2: [X0, COIN_Y, Z1], glow: true, slack: 3, alpha: false, texel: (p) => coins(p[0], p[2]) },
  { name: "innerBack", group: 0, p0: [X0, BODY_H, Z0], p1: [X1, BODY_H, Z0], p2: [X0, COIN_Y, Z0], glow: false, slack: 2, alpha: false, texel: (p) => innerWall(p[0], p[1]) },
  { name: "innerFront", group: 0, p0: [X1, BODY_H, Z1], p1: [X0, BODY_H, Z1], p2: [X1, COIN_Y, Z1], glow: false, slack: 2, alpha: false, texel: (p) => innerWall(-p[0], p[1]) },
  { name: "innerRight", group: 0, p0: [X1, BODY_H, Z0], p1: [X1, BODY_H, Z1], p2: [X1, COIN_Y, Z0], glow: false, slack: 2, alpha: false, texel: (p) => innerWall(p[2], p[1]) },
  { name: "innerLeft", group: 0, p0: [X0, BODY_H, Z1], p1: [X0, BODY_H, Z0], p2: [X0, COIN_Y, Z1], glow: false, slack: 2, alpha: false, texel: (p) => innerWall(-p[2], p[1]) },
  { name: "lidPanel", group: 1, p0: [X0, BODY_H, Z1], p1: [X1, BODY_H, Z1], p2: [X0, BODY_H, Z0], glow: false, slack: 3, alpha: false, texel: (p) => lidPanel(p[0], p[2]) },
];
const OUTER_QUADS = 4 + LID_SEGMENTS + 2;

function solidCentre(q: QuadDef, inner: boolean): V3 {
  if (inner) return [0, (COIN_Y + BODY_H) / 2, 0];
  return [0, q.group === 1 ? BODY_H : BODY_H / 2, 0];
}

interface Baked {
  def: QuadDef;
  m: number;
  n: number;
  cw: number;
  ch: number;
  texels: (Rgb | null)[];
  avg: Rgb;
  cells: Cell[];
}

const GLOW_TINT: Rgb = [1, 243 / 255, 220 / 255];

function bake(def: QuadDef, index: number): Baked {
  const eu = sub(def.p1, def.p0), ev = sub(def.p2, def.p0);
  const rawW = Math.round(len(eu) * TEXELS_PER_UNIT), rawH = Math.round(len(ev) * TEXELS_PER_UNIT);
  const [m, n] = grid(rawW, rawH, MAX_CELL_PX);
  const cw = Math.ceil(rawW / m), ch = Math.ceil(rawH / n);
  const W = m * cw, H = n * ch;
  const texels: (Rgb | null)[] = new Array(W * H);
  const sum: Rgb = [0, 0, 0];
  let count = 0;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const fu = (i + 0.5) / W, fv = (j + 0.5) / H;
      let c = def.texel(add(def.p0, add(mul(eu, fu), mul(ev, fv))), fu, fv);
      if (c && def.glow) c = [c[0] * GLOW_TINT[0], c[1] * GLOW_TINT[1], c[2] * GLOW_TINT[2]];
      texels[j * W + i] = c;
      if (c) {
        sum[0] += c[0];
        sum[1] += c[1];
        sum[2] += c[2];
        count++;
      }
    }
  }
  const at = (i: number, j: number) => texels[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))] ?? null;
  const cells: Cell[] = [];
  for (let cj = 0; cj < n; cj++) {
    for (let ci = 0; ci < m; ci++) {
      const w = cw + 2, h = ch + 2;
      const px = new Uint32Array(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const c = at(ci * cw + x - 1, cj * ch + y - 1);
          px[y * w + x] = c ? argb(c) : 0;
        }
      }
      cells.push({ quad: index, w, h, px, alpha: def.alpha, atlas: -1, x: 0, y: 0 });
    }
  }
  return { def, m, n, cw, ch, texels, avg: scale(sum, 1 / Math.max(1, count)), cells };
}

function icon(): Uint8Array {
  const size = 65;
  const px = new Uint32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      let c: Rgb | null = null;
      if (u > 0.12 && u < 0.88 && v > 0.45 && v < 0.85) c = bodyOuter(0, [X0 + (u - 0.12) / 0.76 * BODY_W, BODY_H * (0.85 - v) / 0.4, Z1]);
      else if (u > 0.12 && u < 0.88 && v >= 0.2 && v <= 0.45 && Math.hypot((u - 0.5) / 0.38, (0.45 - v) / 0.25) <= 1.02) c = lidOuter(X0 + (u - 0.12) / 0.76 * BODY_W, ARC * (1 - (0.45 - v) / 0.25 * 0.5));
      px[y * size + x] = c ? argb(c) : 0;
    }
  }
  return encodePNG(size, size, px, true);
}

function shadow(): Uint8Array {
  const w = SHADOW_W, h = SHADOW_H;
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2));
      px[y * w + x] = argb([0.02, 0.015, 0.01], 0.85 * (1 - smooth(0.35, 1, d)));
    }
  }
  return encodePNG(w, h, px, true);
}

function pedestalAt(x: number, y: number): Rgb | null {
  const w = PEDESTAL_W, h = PEDESTAL_H, top = h * 0.8;
  const u = (x - w / 2) / (w / 2);
  const vt = (y - top / 2) / (top / 2);
  const vr = (y - (h - top / 2)) / (top / 2);
  const dt = Math.hypot(u, vt);
  if (dt <= 1) {
    const c = mix(hex(0x4e463f), hex(0x2a2420), smooth(0, 1.1, Math.hypot(u + 0.2, vt + 0.3)));
    return dt > 0.95 ? mix(c, hex(0x5e544b), 0.6) : c;
  }
  if (Math.hypot(u, vr) <= 1 && vt > 0) return mix(hex(0x241f1b), hex(0x120f0d), clamp01(Math.abs(u) * 1.1));
  return null;
}

function pedestal(): Uint8Array {
  const w = PEDESTAL_W, h = PEDESTAL_H, ss = 4;
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum: Rgb = [0, 0, 0];
      let hits = 0;
      for (let j = 0; j < ss; j++) {
        for (let i = 0; i < ss; i++) {
          const c = pedestalAt(x + (i + 0.5) / ss, y + (j + 0.5) / ss);
          if (c) { sum = add(sum, c); hits++; }
        }
      }
      px[y * w + x] = hits ? argb(mul(sum, 1 / hits), hits / (ss * ss)) : 0;
    }
  }
  return encodePNG(w, h, px, true);
}

interface QuadMeta extends EmitQuad {
  index: number;
  name: string;
  group: 0 | 1;
  inner: boolean;
  d: number;
}

function emitGroup(quads: QuadMeta[], indent: string, ex: string, ey: string, ez: string, f: Frame, clipArgs: string): string[] {
  const lines: string[] = [];
  const used = new Set<number>();
  for (let i = 0; i < quads.length; i++) {
    if (used.has(i)) continue;
    const a = quads[i]!;
    let opp = -1;
    if (!a.inner && a.d > 0) {
      for (let j = i + 1; j < quads.length; j++) {
        if (used.has(j)) continue;
        const b = quads[j]!;
        if (!b.inner && b.d > 0 && Math.abs(a.normal[0] + b.normal[0]) < 1e-6 && Math.abs(a.normal[1] + b.normal[1]) < 1e-6 && Math.abs(a.normal[2] + b.normal[2]) < 1e-6) {
          opp = j;
          break;
        }
      }
    }
    used.add(i);
    lines.push(`${indent}if (${cullCond(a.normal, a.d, ex, ey, ez)}) {`);
    lines.push(...emitQuad(a, indent + "    ", f, clipArgs));
    if (opp >= 0) {
      const b = quads[opp]!;
      used.add(opp);
      lines.push(`${indent}} else if (${cullCond(b.normal, b.d, ex, ey, ez)}) {`);
      lines.push(...emitQuad(b, indent + "    ", f, clipArgs));
    }
    lines.push(`${indent}}`);
  }
  return lines;
}

function main() {
  const baked = QUADS.map(bake);
  const cells = baked.flatMap((b) => b.cells);
  const atlases = pack(cells);
  mkdirSync(DRAWABLES, { recursive: true });
  for (const f of readdirSync(DRAWABLES)) if (/^([a-z]+-)?atlas\d+\.png$/.test(f)) rmSync(join(DRAWABLES, f));
  const only = argModels > 0 ? process.argv[argModels + 1]!.split(",") : null;
  const models = MODELS.filter((d) => !only || only.includes(d.file)).map((d) => bakeModel(d, ROOT, { maxDensity: TEXELS_PER_UNIT / SCALE, maxCellPx: MAX_CELL_PX, cellBytes: MODEL_CELL_BYTES }));
  const modelDrawables = models.flatMap((b) => writeAtlases(b, DRAWABLES));
  atlases.forEach((atlas, i) => writeFileSync(join(DRAWABLES, `atlas${i}.png`), atlasPng(atlas)));
  writeFileSync(join(DRAWABLES, "icon.png"), icon());
  writeFileSync(
    join(DRAWABLES, "drawables.xml"),
    [
      "<drawables>",
      '    <bitmap id="LauncherIcon" filename="icon.png"/>',
      '    <bitmap id="Backdrop" filename="backdrop.png" automaticPalette="false"/>',
      '    <bitmap id="Shadow" filename="shadow.png" automaticPalette="false"/>',
      '    <bitmap id="Pedestal" filename="pedestal.png" automaticPalette="false"/>',
      ...atlases.map((_, i) => `    <bitmap id="ChestAtlas${i}" filename="atlas${i}.png" automaticPalette="false"/>`),
      ...modelDrawables,
      "</drawables>",
      "",
    ].join("\n"),
  );
  const backdrop = new Uint32Array(BACKDROP_W * BACKDROP_H);
  for (let y = 0; y < BACKDROP_H; y++) {
    const t = y / (BACKDROP_H - 1);
    const colour = t < 0.62 ? mix(hex(0x0e1622), hex(0x2c3446), t / 0.62) : mix(hex(0x2c3446), hex(0x161210), (t - 0.62) / 0.38);
    for (let x = 0; x < BACKDROP_W; x++) backdrop[y * BACKDROP_W + x] = argb(ditherTo565(colour, x, y));
  }
  writeFileSync(join(DRAWABLES, "backdrop.png"), encodePNG(BACKDROP_W, BACKDROP_H, backdrop, false));
  writeFileSync(join(DRAWABLES, "shadow.png"), shadow());
  writeFileSync(join(DRAWABLES, "pedestal.png"), pedestal());

  const metas: QuadMeta[] = [];
  let cellStart = 0;
  baked.forEach((b, index) => {
    const { def, m, n, cw, ch } = b;
    const eu = mul(sub(def.p1, def.p0), SCALE / (m * cw));
    const ev = mul(sub(def.p2, def.p0), SCALE / (n * ch));
    const normal = norm(cross(sub(def.p2, def.p0), sub(def.p1, def.p0)));
    const inner = index >= OUTER_QUADS;
    const away = dot(normal, sub(add(def.p0, mul(add(sub(def.p1, def.p0), sub(def.p2, def.p0)), 0.5)), solidCentre(def, inner)));
    if (inner ? away >= 0 : away <= 0) throw new Error(`${def.name}: normal faces the wrong way`);
    const p0 = model(def.p0);
    const c00 = add(p0, add(mul(eu, cw / 2), mul(ev, ch / 2)));
    const avg = argb(b.avg) & 0xffffff;
    const slack = def.slack ?? 1;
    metas.push({ index, name: def.name, group: def.group, inner, glow: def.glow, normal, d: dot(normal, p0), c00, eu, ev, m, n, cw, ch, cellStart, tol: slack * 4, layout: layoutWord(def.name, cw, ch, m, n, slack, cellStart), avg });
    cellStart += m * n;
  });
  const bodyInner = metas.filter((q) => q.group === 0 && q.inner);
  const bodyInnerOrdered = [...bodyInner.filter((q) => !q.glow), ...bodyInner.filter((q) => q.glow)];
  const bodyOuter = metas.filter((q) => q.group === 0 && !q.inner);
  const lidInner = metas.filter((q) => q.group === 1 && q.inner);
  const lidSegs = metas.filter((q) => q.group === 1 && !q.inner && Math.abs(q.normal[0]) < 1e-6);
  const lidCaps = metas.filter((q) => q.group === 1 && !q.inner && Math.abs(q.normal[0]) >= 1e-6);

  const bodyLines = [
    "        var bitmaps = mCells;",
    "        var xf = mXf;",
    "        var full = mFull;",
    "        var uSlice = mUSlice;",
    "        var vSlice = mVSlice;",
    "        var tints = mTint;",
    "        var s;",
    "        var tint;",
    "        if (part != BODY_OUTER) {",
    ...emitGroup(bodyInnerOrdered, "            ", "ex", "ey", "ez", BODY, "0.0, 0.0"),
    "        }",
    "        if (part != BODY_INNER) {",
    ...emitGroup(bodyOuter, "            ", "ex", "ey", "ez", BODY, "0.0, 0.0"),
    "        }",
  ];

  const lidLines = [
    "        var bitmaps = mCells;",
    "        var xf = mXf;",
    "        var full = mFull;",
    "        var uSlice = mUSlice;",
    "        var vSlice = mVSlice;",
    "        var tints = mTint;",
    "        var clipW = clip ? mWf : 0.0;",
    "        var clipH = clip ? mHf : 0.0;",
    "        var s;",
    "        var tint;",
    ...(lidInner.length > 0 ? [
      "        if (open) {",
      ...emitGroup(lidInner, "            ", "ex", "fy", "fz", LID, "clipW, clipH"),
      "        }",
    ] : []),
    "        if (fz >= 0.0) {",
    ...emitGroup([...lidSegs].reverse(), "            ", "ex", "fy", "fz", LID, "clipW, clipH"),
    "        } else {",
    ...emitGroup(lidSegs, "            ", "ex", "fy", "fz", LID, "clipW, clipH"),
    "        }",
    ...emitGroup(lidCaps, "        ", "ex", "fy", "fz", LID, "clipW, clipH"),
  ];

  const cellRows = cells.map((c) => `        ${c.atlas}, ${c.x}, ${c.y}, ${c.w}, ${c.h}, ${c.alpha ? 1 : 0},`);
  const hingeY = (BODY_H - CENTER[1]) * SCALE, hingeZ = Z0 * SCALE;
  const mc = `import Toybox.Graphics;
import Toybox.Lang;

// Generated by demos/vitrine/bake.ts. Rebake rather than edit.
const LIGHT_COS = ${LIGHT_COS};
const LIGHT_SIN = ${LIGHT_SIN};
const CHEST_CELLS = ${cells.length};
const BODY_OUTER = 0;
const BODY_INNER = 1;
const BODY_ALL = 2;
const CHEST_HINGE_Y = ${fmt(hingeY)};
const CHEST_HINGE_Z = ${fmt(hingeZ)};
const CHEST_FLOOR_Y = ${fmt(-CENTER[1] * SCALE)};
const CHEST_HALF_W = ${fmt(X1 * SCALE)};
const SHADOW_W = ${SHADOW_W};
const SHADOW_H = ${SHADOW_H};
const PEDESTAL_W = ${PEDESTAL_W};
const PEDESTAL_H = ${PEDESTAL_H};
const BACKDROP_W = ${BACKDROP_W};
const PEDESTAL_TOP = ${(PEDESTAL_H * 0.8).toFixed(1)};

function chestCells() as Array<Number> {
    return [
${cellRows.join("\n")}
    ] as Array<Number>;
}

function chestAtlases() as Array<ResourceId> {
    return [${atlases.map((_, i) => `Rez.Drawables.ChestAtlas${i}`).join(", ")}] as Array<ResourceId>;
}

class ChestMesh {
    var mVisible as Number = 0;
    var mDraws as Number = 0;
    var mCells as Array<Graphics.BufferedBitmap> = [];
    var mTint as Array<Number> = new [32] as Array<Number>;
    var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    var mFull as Dictionary = {};
    var mUSlice as Dictionary = {};
    var mVSlice as Dictionary = {};
    var mPlain as Dictionary = {};
    var mUPlain as Dictionary = {};
    var mVPlain as Dictionary = {};
    protected var mWf as Float = 0.0;
    protected var mHf as Float = 0.0;

    function cells(dc as Graphics.Dc, bitmaps as Array<Graphics.BufferedBitmap>, xf as Graphics.AffineTransform,
                             full as Dictionary, uSlice as Dictionary, vSlice as Dictionary, X as Float, Y as Float, Z as Float, Ux as Float, Uy as Float, Uz as Float,
                             Vx as Float, Vy as Float, Vz as Float, layout as Number, tint as Number,
                             outlines as Boolean) as Void {
    }

    function cells1(dc as Graphics.Dc, xf as Graphics.AffineTransform,
                              full as Dictionary, uSlice as Dictionary, vSlice as Dictionary, X as Float, Y as Float, Z as Float, Ux as Float, Uy as Float, Uz as Float,
                              Vx as Float, Vy as Float, Vz as Float, bmp as Graphics.BufferedBitmap, cw as Number, ch as Number, tol as Number, tint as Number,
                              outlines as Boolean, clipW as Float, clipH as Float) as Void {
    }

    function otherMode(dc as Graphics.Dc, mode as Number, X as Float, Y as Float, Z as Float, Ux as Float, Uy as Float, Uz as Float,
                                 Vx as Float, Vy as Float, Vz as Float, layout as Number, avg as Number, tint as Number,
                                 outlines as Boolean) as Void {
    }

    protected function drawBody(dc as Graphics.Dc, ax as Float, ay as Float, az as Float, ad as Float,
                                bx as Float, by as Float, bz as Float, bd as Float,
                                wx as Float, wy as Float, wz as Float, dist as Float, ex as Float, ey as Float, ez as Float,
                                lx as Float, lz as Float, part as Number, mode as Number, outlines as Boolean) as Void {
${bodyLines.join("\n")}
    }

    protected function drawLid(dc as Graphics.Dc, ax as Float, lay2 as Float, laz2 as Float, lax as Float,
                               bx as Float, lby as Float, lbz as Float, lay as Float,
                               wx as Float, lwy as Float, lwz as Float, law as Float,
                               ex as Float, fy as Float, fz as Float, lx as Float, my as Float, mz as Float,
                               open as Boolean, mode as Number, outlines as Boolean, clip as Boolean) as Void {
${lidLines.join("\n")}
    }
}
`;
  writeFileSync(join(SOURCE, "Chest.mc"), mc);
  writeFileSync(join(SOURCE, "Models.mc"), modelSource(models));
  const pixels = cells.reduce((s, c) => s + c.w * c.h, 0);
  console.log(`${QUADS.length} quads, ${cells.length} cells, ${atlases.length} atlases, ${pixels} cell px (${(pixels * 2 / 1024).toFixed(0)} KB at 16 bits)`);
  for (const b of baked) console.log(`  ${b.def.name.padEnd(11)} ${b.m}x${b.n} cells of ${b.cw}x${b.ch}`);
  for (const b of models) {
    const { order: o, verdict: v } = b;
    const cells = b.patches.reduce((sum, pc) => sum + pc.cells.length, 0);
    console.log(`${b.def.name.padEnd(8)} ${b.patches.length} patches (${b.patches.filter((pc) => pc.patch.twoSided).length} two-sided), ${cells} cells, ${b.atlases.length} atlases, ${(b.cellBytes / 1024).toFixed(0)} KB of cells, ${b.density.toFixed(0)} texels/unit; ` +
      `${o.occurrences.length} draw blocks for ${o.entries.length} faces over ${o.bins.yaw}${o.bins.pitchSplit === null ? "" : "x2"} view bins; ` +
      `order wrong at ${v.wrongPixels} of ${v.coveredPixels} pixels over ${v.views} random views (cyclic overlap ${o.brokenPixels} px)`);
  }
}

main();
