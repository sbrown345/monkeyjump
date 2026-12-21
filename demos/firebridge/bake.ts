import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodePNG, encodePNG } from "../../src/gfx/canvas.ts";

interface Canvas2D {
  w: number;
  h: number;
  px: Uint32Array;
}

const ROOT = import.meta.dir;
const RAW = join(ROOT, "..", "..", "out", "firebridge-raw");
const DRAWABLES = join(ROOT, "resources", "drawables");
const AUDIO_DIR = join(ROOT, "resources", "audio");
const SFX_RATE = 16000;

function pack(r: number, g: number, b: number, a = 255): number {
  const cr = r < 0 ? 0 : r > 255 ? 255 : r | 0;
  const cg = g < 0 ? 0 : g > 255 ? 255 : g | 0;
  const cb = b < 0 ? 0 : b > 255 ? 255 : b | 0;
  const ca = a < 0 ? 0 : a > 255 ? 255 : a | 0;
  return (((ca & 255) << 24) | ((cr & 255) << 16) | ((cg & 255) << 8) | (cb & 255)) >>> 0;
}

function hex(c: number, a = 255): number {
  return (((a & 255) << 24) | (c & 0xffffff)) >>> 0;
}

function makeCanvas(w: number, h: number): Canvas2D {
  return { w, h, px: new Uint32Array(w * h) };
}

function loadRaw(name: string): Canvas2D {
  const c = decodePNG(readFileSync(join(RAW, name)));
  return { w: c.w, h: c.h, px: new Uint32Array(c.px) };
}

function cropRect(src: Canvas2D, x0: number, y0: number, w: number, h: number): Canvas2D {
  const out = makeCanvas(w, h);
  for (let y = 0; y < h; y++) {
    const sr = (y0 + y) * src.w + x0;
    const dr = y * w;
    for (let x = 0; x < w; x++) out.px[dr + x] = src.px[sr + x]!;
  }
  return out;
}

function isMagenta(v: number, strict: boolean): boolean {
  const r = (v >>> 16) & 255;
  const g = (v >>> 8) & 255;
  const b = v & 255;
  const minRB = r < b ? r : b;
  if (strict) return r > 155 && b > 155 && minRB - g > 70;
  return r > 115 && b > 115 && minRB - g > 38;
}

function keyOutMagenta(src: Canvas2D, removeInterior: boolean): Canvas2D {
  const w = src.w;
  const h = src.h;
  const px = new Uint32Array(src.px);
  const bg = new Uint8Array(w * h);
  const qx = new Int32Array(w * h);
  const qy = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const push = (x: number, y: number): void => {
    const idx = y * w + x;
    if (bg[idx] !== 0) return;
    if (!isMagenta(px[idx]!, false)) return;
    bg[idx] = 1;
    qx[tail] = x;
    qy[tail] = y;
    tail++;
  };

  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }

  while (head < tail) {
    const x = qx[head]!;
    const y = qy[head]!;
    head++;
    if (x > 0) push(x - 1, y);
    if (x + 1 < w) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y + 1 < h) push(x, y + 1);
  }

  for (let i = 0; i < w * h; i++) {
    if (bg[i] === 1 || (removeInterior && isMagenta(px[i]!, true))) {
      px[i] = 0;
    }
  }

  for (let pass = 0; pass < 2; pass++) {
    const snap = new Uint32Array(px);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const v = snap[idx]!;
        if ((v >>> 24) === 0) continue;
        const nearEmpty =
          (snap[idx - 1]! >>> 24) === 0 ||
          (snap[idx + 1]! >>> 24) === 0 ||
          (snap[idx - w]! >>> 24) === 0 ||
          (snap[idx + w]! >>> 24) === 0;
        if (!nearEmpty) continue;
        const r = (v >>> 16) & 255;
        const g = (v >>> 8) & 255;
        const b = v & 255;
        const spill = ((r + b) * 0.5) - g;
        if (spill > 62) {
          px[idx] = 0;
        } else if (spill > 20 && b > g + 16 && r > g + 16) {
          const cap = Math.min(255, g + 14);
          px[idx] = pack(Math.min(r, cap), g, Math.min(b, cap), 255);
        }
      }
    }
  }

  return { w, h, px };
}

function tightCrop(src: Canvas2D, pad = 2): Canvas2D {
  let minX = src.w;
  let minY = src.h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < src.h; y++) {
    const row = y * src.w;
    for (let x = 0; x < src.w; x++) {
      if ((src.px[row + x]! >>> 24) > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return makeCanvas(1, 1);
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(src.w - 1, maxX + pad);
  const y1 = Math.min(src.h - 1, maxY + pad);
  return cropRect(src, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}

function fitSprite(src: Canvas2D, dstW: number, dstH: number, alignBottom = false): Canvas2D {
  const out = makeCanvas(dstW, dstH);
  const scale = Math.min((dstW - 2) / src.w, (dstH - 2) / src.h);
  const rw = Math.max(1, Math.round(src.w * scale));
  const rh = Math.max(1, Math.round(src.h * scale));
  const ox = Math.floor((dstW - rw) * 0.5);
  const oy = alignBottom ? dstH - rh - 1 : Math.floor((dstH - rh) * 0.5);
  const sxStep = src.w / rw;
  const syStep = src.h / rh;

  for (let y = 0; y < rh; y++) {
    const sy0 = y * syStep;
    const sy1 = (y + 1) * syStep;
    const iy0 = Math.floor(sy0);
    const iy1 = Math.min(src.h - 1, Math.ceil(sy1) - 1);
    for (let x = 0; x < rw; x++) {
      const sx0 = x * sxStep;
      const sx1 = (x + 1) * sxStep;
      const ix0 = Math.floor(sx0);
      const ix1 = Math.min(src.w - 1, Math.ceil(sx1) - 1);
      let rr = 0;
      let gg = 0;
      let bb = 0;
      let cov = 0;
      let tot = 0;
      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;
        const row = sy * src.w;
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          if (wx <= 0) continue;
          const wt = wx * wy;
          tot += wt;
          const v = src.px[row + sx]!;
          if ((v >>> 24) > 0) {
            rr += ((v >>> 16) & 255) * wt;
            gg += ((v >>> 8) & 255) * wt;
            bb += (v & 255) * wt;
            cov += wt;
          }
        }
      }
      if (tot > 0 && cov / tot >= 0.42) {
        let r = rr / cov;
        let g = gg / cov;
        let b = bb / cov;
        if (r > g + 28 && b > g + 28) {
          const cap = Math.min(255, g + 16);
          r = Math.min(r, cap);
          b = Math.min(b, cap);
        }
        out.px[(oy + y) * dstW + (ox + x)] = pack(r, g, b, 255);
      }
    }
  }
  return out;
}

function resizeOpaque(src: Canvas2D, dstW: number, dstH: number): Canvas2D {
  const out = makeCanvas(dstW, dstH);
  const sxStep = src.w / dstW;
  const syStep = src.h / dstH;
  for (let y = 0; y < dstH; y++) {
    const sy0 = y * syStep;
    const sy1 = (y + 1) * syStep;
    const iy0 = Math.floor(sy0);
    const iy1 = Math.min(src.h - 1, Math.ceil(sy1) - 1);
    for (let x = 0; x < dstW; x++) {
      const sx0 = x * sxStep;
      const sx1 = (x + 1) * sxStep;
      const ix0 = Math.floor(sx0);
      const ix1 = Math.min(src.w - 1, Math.ceil(sx1) - 1);
      let rr = 0;
      let gg = 0;
      let bb = 0;
      let tot = 0;
      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;
        const row = sy * src.w;
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          if (wx <= 0) continue;
          const wt = wx * wy;
          const v = src.px[row + sx]!;
          rr += ((v >>> 16) & 255) * wt;
          gg += ((v >>> 8) & 255) * wt;
          bb += (v & 255) * wt;
          tot += wt;
        }
      }
      out.px[y * dstW + x] = pack(rr / tot, gg / tot, bb / tot, 255);
    }
  }
  return out;
}

function makeSeamlessX(src: Canvas2D, blendW: number): Canvas2D {
  const outW = src.w - blendW;
  const h = src.h;
  const out = makeCanvas(outW, h);
  for (let y = 0; y < h; y++) {
    const sRow = y * src.w;
    const dRow = y * outW;
    for (let x = 0; x < outW; x++) {
      if (x < blendW) {
        const t = 0.5 - 0.5 * Math.cos((x / blendW) * Math.PI);
        const vl = src.px[sRow + x]!;
        const vr = src.px[sRow + outW + x]!;
        const r = ((vl >>> 16) & 255) * t + ((vr >>> 16) & 255) * (1 - t);
        const g = ((vl >>> 8) & 255) * t + ((vr >>> 8) & 255) * (1 - t);
        const b = (vl & 255) * t + (vr & 255) * (1 - t);
        out.px[dRow + x] = pack(r, g, b, 255);
      } else {
        out.px[dRow + x] = src.px[sRow + x]!;
      }
    }
  }
  return out;
}

function fillRect(c: Canvas2D, x: number, y: number, w: number, h: number, col: number): void {
  const x0 = Math.max(0, x | 0);
  const y0 = Math.max(0, y | 0);
  const x1 = Math.min(c.w, (x + w) | 0);
  const y1 = Math.min(c.h, (y + h) | 0);
  for (let py = y0; py < y1; py++) {
    const row = py * c.w;
    for (let px = x0; px < x1; px++) c.px[row + px] = col;
  }
}

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function noise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number, seed: number): number {
  return (
    noise2(x, y, seed) * 0.55 +
    noise2(x * 2.05, y * 2.05, seed + 19) * 0.3 +
    noise2(x * 4.1, y * 4.1, seed + 47) * 0.15
  );
}

function bakeAddFire64(): Canvas2D {
  const c = makeCanvas(64, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = (x - 31.5) / 30.5;
      const dy = (y - 31.5) / 30.5;
      const r = Math.sqrt(dx * dx + dy * dy);
      if (r >= 1.0) {
        c.px[y * 64 + x] = pack(0, 0, 0, 255);
        continue;
      }
      const turb = fbm(x * 0.14, y * 0.14, 701);
      const fall = Math.pow(Math.max(0, 1.0 - r), 1.65) * (0.72 + turb * 0.52);
      const cr = Math.min(1.0, fall * 1.65) * 255;
      const cg = Math.min(1.0, Math.pow(fall, 1.35) * 1.15) * 255;
      const cb = Math.min(1.0, Math.pow(fall, 2.6) * 0.75) * 255;
      c.px[y * 64 + x] = pack(cr, cg, cb, 255);
    }
  }
  return c;
}

function bakeAddFlare64(): Canvas2D {
  const c = makeCanvas(64, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = (x - 31.5) / 31.0;
      const dy = (y - 31.5) / 31.0;
      const r = Math.sqrt(dx * dx + dy * dy);
      const radial = r < 1.0 ? Math.pow(1.0 - r, 2.2) : 0.0;
      const hBeam = Math.exp(-Math.abs(dy) * 11.0) * Math.max(0, 1.0 - Math.abs(dx));
      const vBeam = Math.exp(-Math.abs(dx) * 11.0) * Math.max(0, 1.0 - Math.abs(dy));
      const d1 = Math.exp(-Math.abs(dx - dy) * 10.0) * Math.max(0, 1.0 - r) * 0.65;
      const d2 = Math.exp(-Math.abs(dx + dy) * 10.0) * Math.max(0, 1.0 - r) * 0.65;
      const v = Math.min(1.0, radial * 1.2 + (hBeam + vBeam) * 0.75 + d1 + d2);
      c.px[y * 64 + x] = pack(v * 255, Math.pow(v, 1.15) * 240, Math.pow(v, 1.8) * 175, 255);
    }
  }
  return c;
}

function bakeBridgeTile(): Canvas2D {
  const c = makeCanvas(64, 48);
  const deck = hex(0x4b4642);
  const deckHi = hex(0x736c64);
  const deckDk = hex(0x282524);
  const steel = hex(0x4f5a64);
  const steelHi = hex(0x8493a1);
  const steelDk = hex(0x232a30);
  const rust = hex(0x6e3f27);
  const yel = hex(0xdca628);
  const blk = hex(0x1d1b1e);

  fillRect(c, 0, 0, 64, 48, hex(0x16141a));
  fillRect(c, 0, 0, 64, 9, deck);
  fillRect(c, 0, 0, 64, 2, deckHi);
  fillRect(c, 0, 8, 64, 2, deckDk);
  for (let x = 2; x < 64; x += 8) {
    fillRect(c, x, 2, 5, 5, rust);
    fillRect(c, x, 2, 5, 1, deckHi);
  }
  for (let x = 0; x < 64; x++) {
    const s = (x >> 3) & 1;
    fillRect(c, x, 10, 1, 4, s === 0 ? yel : blk);
  }
  fillRect(c, 0, 14, 64, 7, steel);
  fillRect(c, 0, 14, 64, 2, steelHi);
  fillRect(c, 0, 19, 64, 2, steelDk);
  for (let x = 4; x < 64; x += 8) {
    c.px[17 * 64 + x] = steelHi;
    c.px[17 * 64 + x + 1] = steelDk;
  }
  fillRect(c, 0, 40, 64, 8, steelDk);
  fillRect(c, 0, 40, 64, 2, steel);
  fillRect(c, 0, 21, 5, 19, steel);
  fillRect(c, 0, 21, 2, 19, steelHi);
  fillRect(c, 30, 21, 5, 19, steel);
  fillRect(c, 30, 21, 2, 19, steelHi);
  for (let i = 0; i < 20; i++) {
    const xA = 5 + Math.round((i / 19) * 24);
    const xB = 29 - Math.round((i / 19) * 24);
    fillRect(c, xA, 21 + i, 3, 1, steel);
    fillRect(c, xB, 21 + i, 3, 1, steelDk);
    fillRect(c, xA + 30, 21 + i, 3, 1, steel);
    fillRect(c, xB + 30, 21 + i, 3, 1, steelDk);
  }
  return c;
}

function save(name: string, c: Canvas2D, alpha: boolean): void {
  writeFileSync(join(DRAWABLES, name), encodePNG(c.w, c.h, c.px, alpha));
}

function processQuad(raw: Canvas2D, qx: number, qy: number, w: number, h: number, removeInterior: boolean, alignBottom: boolean): Canvas2D {
  const hw = raw.w >> 1;
  const hh = raw.h >> 1;
  const cell = cropRect(raw, qx * hw, qy * hh, hw, hh);
  const keyed = keyOutMagenta(cell, removeInterior);
  const cropped = tightCrop(keyed, 2);
  return fitSprite(cropped, w, h, alignBottom);
}

mkdirSync(DRAWABLES, { recursive: true });

const heroRaw = loadRaw("hero_raw.png");
save("hero_run0.png", processQuad(heroRaw, 0, 0, 64, 64, true, true), true);
save("hero_fire.png", processQuad(heroRaw, 1, 0, 64, 64, true, true), true);
save("hero_aimup.png", processQuad(heroRaw, 0, 1, 64, 64, true, true), true);
save("hero_jump.png", processQuad(heroRaw, 1, 1, 64, 64, true, true), true);

const enemiesRaw = loadRaw("enemies_raw.png");
save("soldier_stand.png", processQuad(enemiesRaw, 0, 0, 60, 60, false, true), true);
save("soldier_run.png", processQuad(enemiesRaw, 1, 0, 60, 60, false, true), true);
save("barrel.png", processQuad(enemiesRaw, 0, 1, 36, 48, false, true), true);
save("crate.png", processQuad(enemiesRaw, 1, 1, 44, 44, false, true), true);

const bossRaw = loadRaw("boss_raw.png");
save("boss_hull.png", processQuad(bossRaw, 0, 0, 64, 40, false, false), true);
save("boss_turret.png", processQuad(bossRaw, 1, 0, 56, 44, false, false), true);
save("boss_barrel.png", processQuad(bossRaw, 0, 1, 64, 28, false, false), true);
save("boss_tread.png", processQuad(bossRaw, 1, 1, 64, 28, false, false), true);

const heliRaw = loadRaw("heli_raw.png");
const heliKeyed = tightCrop(keyOutMagenta(heliRaw, true), 2);
save("heli.png", fitSprite(heliKeyed, 64, 44, false), true);

const plumeRaw = loadRaw("plume_raw.png");
save("plume_0.png", processQuad(plumeRaw, 0, 0, 64, 64, true, false), true);
save("plume_1.png", processQuad(plumeRaw, 1, 0, 64, 64, true, false), true);
save("plume_2.png", processQuad(plumeRaw, 0, 1, 64, 64, true, false), true);
save("plume_3.png", processQuad(plumeRaw, 1, 1, 64, 64, true, false), true);

const bgRaw = loadRaw("bg_raw.png");
const bgPre = resizeOpaque(bgRaw, 297, 154);
save("bg_desert.png", makeSeamlessX(bgPre, 64), false);

save("add_fire64.png", bakeAddFire64(), false);
save("add_flare64.png", bakeAddFlare64(), false);
save("bridge_tile.png", bakeBridgeTile(), false);

const iconSrc = processQuad(plumeRaw, 1, 0, 65, 65, true, false);
const iconCanvas = makeCanvas(65, 65);
for (let i = 0; i < 65 * 65; i++) {
  const v = iconSrc.px[i]!;
  iconCanvas.px[i] = (v >>> 24) > 0 ? v : hex(0x1b1224);
}
save("icon.png", iconCanvas, false);

function encodeMonoWav(samples: Float32Array, rate: number): Uint8Array {
  const n = samples.length;
  const dataBytes = n * 2;
  const out = new Uint8Array(44 + dataBytes);
  const dv = new DataView(out.buffer);
  const putStr = (off: number, s: string): void => {
    for (let i = 0; i < s.length; i++) out[off + i] = s.charCodeAt(i);
  };
  putStr(0, "RIFF");
  dv.setUint32(4, 36 + dataBytes, true);
  putStr(8, "WAVE");
  putStr(12, "fmt ");
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  putStr(36, "data");
  dv.setUint32(40, dataBytes, true);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]!));
    dv.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }
  return out;
}

function makeRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return (s / 0x7fffffff) * 2 - 1;
  };
}

function bakeShotWav(seed: number): Uint8Array {
  const dur = 0.175;
  const n = Math.floor(SFX_RATE * dur);
  const buf = new Float32Array(n);
  const rnd = makeRng(seed);
  const hits = [0.0, 0.055, 0.11];
  for (const h0 of hits) {
    let phase = 0;
    let lp = 0;
    const start = Math.floor(h0 * SFX_RATE);
    const len = Math.floor(0.058 * SFX_RATE);
    for (let i = 0; i < len && start + i < n; i++) {
      const t = i / SFX_RATE;
      const env = Math.exp(-t * 58);
      const freq = 310 * Math.exp(-t * 36) + 72;
      phase += (2 * Math.PI * freq) / SFX_RATE;
      const noise = rnd();
      lp = lp * 0.52 + noise * 0.48;
      const crack = (noise - lp) * 0.95 * Math.exp(-t * 95);
      const thump = Math.sin(phase) * 0.65 * env;
      const body = lp * 0.6 * env;
      buf[start + i] = Math.tanh((crack + thump + body) * 1.65) * 0.78;
    }
  }
  return encodeMonoWav(buf, SFX_RATE);
}

function bakeBoomWav(seed: number): Uint8Array {
  const dur = 0.52;
  const n = Math.floor(SFX_RATE * dur);
  const buf = new Float32Array(n);
  const rnd = makeRng(seed);
  let phase = 0;
  let lp1 = 0;
  let lp2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SFX_RATE;
    const env = Math.exp(-t * 5.6);
    const punch = Math.exp(-t * 32);
    const freq = 148 * Math.exp(-t * 14) + 34;
    phase += (2 * Math.PI * freq) / SFX_RATE;
    const raw = rnd();
    lp1 = lp1 * 0.84 + raw * 0.16;
    lp2 = lp2 * 0.94 + lp1 * 0.06;
    const sub = Math.sin(phase) * 0.9 * Math.exp(-t * 7.5);
    const grit = Math.round((raw * 0.45 * punch + lp1 * 1.45 * env + lp2 * 1.2 * env) * 18) / 18;
    const fadeOut = i > n - 640 ? (n - i) / 640 : 1;
    buf[i] = Math.tanh((sub + grit) * 1.45) * 0.88 * fadeOut;
  }
  return encodeMonoWav(buf, SFX_RATE);
}

function bakeMegaWav(): Uint8Array {
  const dur = 1.22;
  const n = Math.floor(SFX_RATE * dur);
  const buf = new Float32Array(n);
  const rnd = makeRng(99173);
  let phaseA = 0;
  let phaseB = 0;
  let lp1 = 0;
  let lp2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SFX_RATE;
    const env1 = Math.exp(-t * 2.5);
    const env2 = t > 0.13 ? Math.exp(-(t - 0.13) * 2.9) : 0;
    const env3 = t > 0.30 ? Math.exp(-(t - 0.30) * 3.4) * 0.75 : 0;
    const fA = 128 * Math.exp(-t * 6.5) + 26;
    const fB = 96 * Math.exp(-Math.max(0, t - 0.13) * 5.0) + 22;
    phaseA += (2 * Math.PI * fA) / SFX_RATE;
    phaseB += (2 * Math.PI * fB) / SFX_RATE;
    const raw = rnd();
    lp1 = lp1 * 0.86 + raw * 0.14;
    lp2 = lp2 * 0.96 + lp1 * 0.04;
    const crack = raw * (Math.exp(-t * 42) + (t > 0.13 ? Math.exp(-(t - 0.13) * 35) * 0.8 : 0));
    const sub = Math.sin(phaseA) * env1 * 0.95 + Math.sin(phaseB) * env2 * 0.85;
    const roar = (lp1 * 1.35 + lp2 * 1.55) * (env1 * 0.75 + env2 * 0.65 + env3 * 0.55);
    const fadeOut = i > n - 1200 ? (n - i) / 1200 : 1;
    buf[i] = Math.tanh((crack * 0.7 + sub + roar) * 1.5) * 0.92 * fadeOut;
  }
  return encodeMonoWav(buf, SFX_RATE);
}

function bakePowerWav(): Uint8Array {
  const dur = 0.36;
  const n = Math.floor(SFX_RATE * dur);
  const buf = new Float32Array(n);
  const notes = [523.25, 659.25, 783.99, 1046.5];
  const step = 0.075;
  for (let idx = 0; idx < notes.length; idx++) {
    const start = Math.floor(idx * step * SFX_RATE);
    const len = Math.floor((idx === 3 ? 0.14 : 0.085) * SFX_RATE);
    const freq = notes[idx]!;
    for (let i = 0; i < len && start + i < n; i++) {
      const t = i / SFX_RATE;
      const env = Math.exp(-t * (idx === 3 ? 14 : 24));
      const sq = Math.sin(2 * Math.PI * freq * t) + 0.35 * Math.sin(6 * Math.PI * freq * t);
      buf[start + i] = Math.tanh((buf[start + i]! + sq * env * 0.55) * 1.2) * 0.75;
    }
  }
  return encodeMonoWav(buf, SFX_RATE);
}

mkdirSync(AUDIO_DIR, { recursive: true });
writeFileSync(join(AUDIO_DIR, "sfx_shot_a.wav"), bakeShotWav(101));
writeFileSync(join(AUDIO_DIR, "sfx_shot_b.wav"), bakeShotWav(202));
writeFileSync(join(AUDIO_DIR, "sfx_boom_a.wav"), bakeBoomWav(303));
writeFileSync(join(AUDIO_DIR, "sfx_boom_b.wav"), bakeBoomWav(404));
writeFileSync(join(AUDIO_DIR, "sfx_mega.wav"), bakeMegaWav());
writeFileSync(join(AUDIO_DIR, "sfx_power.wav"), bakePowerWav());

console.log("Processed all generated sprites and SFX into", DRAWABLES, AUDIO_DIR);
