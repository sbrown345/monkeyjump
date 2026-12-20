import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import jpeg from "jpeg-js";
import { encodePNG } from "../../src/gfx/canvas.ts";

interface Rgba {
  w: number;
  h: number;
  data: Uint8Array;
}

const ROOT = import.meta.dir;
const RAW = join(ROOT, "..", "..", "out", "mirage-raw");
const DRAWABLES = join(ROOT, "resources", "drawables");
const SOURCE = join(ROOT, "source");

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clampByte(v: number): number {
  const n = Math.round(v);
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function noise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x, y, seed + i * 31) * amp;
    norm += amp;
    x *= 2.02;
    y *= 2.02;
    amp *= 0.5;
  }
  return sum / norm;
}

function packArgb(r: number, g: number, b: number, a: number): number {
  return (((a & 255) << 24) | ((r & 255) << 16) | ((g & 255) << 8) | (b & 255)) >>> 0;
}

function writePng(name: string, img: Rgba, alpha: boolean): void {
  const px = new Uint32Array(img.w * img.h);
  const d = img.data;
  for (let i = 0; i < px.length; i++) {
    const o = i * 4;
    px[i] = packArgb(d[o]!, d[o + 1]!, d[o + 2]!, alpha ? d[o + 3]! : 255);
  }
  writeFileSync(join(DRAWABLES, name), encodePNG(img.w, img.h, px, alpha));
}

function loadJpg(name: string): Rgba {
  const buf = readFileSync(join(RAW, name));
  const dec = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true });
  return { w: dec.width, h: dec.height, data: dec.data };
}

function resizeFit(src: Rgba, dstW: number, dstH: number): Rgba {
  const out = new Uint8Array(dstW * dstH * 4);
  const sxStep = src.w / dstW;
  const syStep = src.h / dstH;
  for (let y = 0; y < dstH; y++) {
    const sy0 = y * syStep, sy1 = (y + 1) * syStep;
    const iy0 = Math.floor(sy0), iy1 = Math.min(src.h - 1, Math.ceil(sy1) - 1);
    for (let x = 0; x < dstW; x++) {
      const sx0 = x * sxStep, sx1 = (x + 1) * sxStep;
      const ix0 = Math.floor(sx0), ix1 = Math.min(src.w - 1, Math.ceil(sx1) - 1);
      let r = 0, g = 0, b = 0, a = 0, wt = 0;
      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          if (wx <= 0) continue;
          const w0 = wx * wy;
          const o = (sy * src.w + sx) * 4;
          const al = src.data[o + 3]! / 255;
          r += src.data[o]! * al * w0;
          g += src.data[o + 1]! * al * w0;
          b += src.data[o + 2]! * al * w0;
          a += al * w0;
          wt += w0;
        }
      }
      const di = (y * dstW + x) * 4;
      if (wt > 0 && a > 0.0001) {
        out[di] = clampByte(r / a);
        out[di + 1] = clampByte(g / a);
        out[di + 2] = clampByte(b / a);
        out[di + 3] = clampByte((a / wt) * 255);
      }
    }
  }
  return { w: dstW, h: dstH, data: out };
}

function featherBorder(img: Rgba, rim: number): number {
  const { w, h, data } = img;
  let rSum = 0, gSum = 0, bSum = 0, cnt = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < 3 || y < 3 || x >= w - 3 || y >= h - 3) {
        const o = (y * w + x) * 4;
        rSum += data[o]!; gSum += data[o + 1]!; bSum += data[o + 2]!; cnt++;
      }
    }
  }
  const er = Math.round(rSum / cnt), eg = Math.round(gSum / cnt), eb = Math.round(bSum / cnt);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dist = Math.min(x, y, w - 1 - x, h - 1 - y);
      if (dist < rim) {
        const t = dist / rim;
        const s = t * t * (3 - 2 * t);
        const o = (y * w + x) * 4;
        data[o] = clampByte(er + (data[o]! - er) * s);
        data[o + 1] = clampByte(eg + (data[o + 1]! - eg) * s);
        data[o + 2] = clampByte(eb + (data[o + 2]! - eb) * s);
      }
    }
  }
  return ((er & 255) << 16) | ((eg & 255) << 8) | (eb & 255);
}

function bleedRgb(img: Rgba): Rgba {
  const { w, h, data } = img;
  const cur = new Uint8Array(data);
  const nxt = new Uint8Array(data);
  for (let pass = 0; pass < 2; pass++) {
    nxt.set(cur);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (cur[i + 3]! > 0) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const ni = (ny * w + nx) * 4;
            if (cur[ni + 3]! > 24) {
              r += cur[ni]!; g += cur[ni + 1]!; b += cur[ni + 2]!; n++;
            }
          }
        }
        if (n > 0) {
          nxt[i] = clampByte(r / n);
          nxt[i + 1] = clampByte(g / n);
          nxt[i + 2] = clampByte(b / n);
        }
      }
    }
    cur.set(nxt);
  }
  return { w, h, data: cur };
}

function makeSkyGradient(stops: [number, number, number, number][]): Rgba {
  const h = 128;
  const data = new Uint8Array(h * 4);
  for (let y = 0; y < h; y++) {
    const t = y / (h - 1);
    let s0 = stops[0]!, s1 = stops[stops.length - 1]!;
    for (let i = 0; i < stops.length - 1; i++) {
      if (t >= stops[i]![0] && t <= stops[i + 1]![0]) {
        s0 = stops[i]!; s1 = stops[i + 1]!; break;
      }
    }
    const u = clamp((t - s0[0]) / Math.max(0.0001, s1[0] - s0[0]), 0, 1);
    const o = y * 4;
    data[o] = clampByte(s0[1] + (s1[1] - s0[1]) * u);
    data[o + 1] = clampByte(s0[2] + (s1[2] - s0[2]) * u);
    data[o + 2] = clampByte(s0[3] + (s1[3] - s0[3]) * u);
    data[o + 3] = 255;
  }
  return { w: 1, h, data };
}

function makeAdditiveStamp(size: number, r: number, g: number, b: number, power: number, flare = false): Rgba {
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / c, dy = (y - c) / c;
      const dist = Math.hypot(dx, dy);
      let v = dist >= 1 ? 0 : Math.pow(1 - dist, power);
      if (flare && dist < 1) {
        const ax = Math.exp(-Math.abs(dy) * 14) * Math.pow(Math.max(0, 1 - Math.abs(dx)), 1.5);
        const ay = Math.exp(-Math.abs(dx) * 14) * Math.pow(Math.max(0, 1 - Math.abs(dy)), 1.5);
        v = Math.min(1, v + (ax + ay) * 0.55);
      }
      const o = (y * size + x) * 4;
      data[o] = clampByte(r * v);
      data[o + 1] = clampByte(g * v);
      data[o + 2] = clampByte(b * v);
      data[o + 3] = 255;
    }
  }
  return { w: size, h: size, data };
}

function makeAdditiveBolt(w: number, h: number, r: number, g: number, b: number): Rgba {
  const data = new Uint8Array(w * h * 4);
  const cx = (w - 1) * 0.5, cy = (h - 1) * 0.5;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x - cx) / cx;
      const dy = (y - cy) / cy;
      const d = Math.hypot(dx * 1.4, dy);
      const v = d >= 1 ? 0 : Math.pow(1 - d, 1.9);
      const core = d >= 0.45 ? 0 : Math.pow(1 - d / 0.45, 1.6);
      const o = (y * w + x) * 4;
      data[o] = clampByte(Math.min(255, r * v + 255 * core * 0.8));
      data[o + 1] = clampByte(Math.min(255, g * v + 255 * core * 0.8));
      data[o + 2] = clampByte(Math.min(255, b * v + 255 * core * 0.8));
      data[o + 3] = 255;
    }
  }
  return { w, h, data };
}

function makeAlphaGlow(size: number, r: number, g: number, b: number, maxA: number, power: number): Rgba {
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot((x - c) / c, (y - c) / c);
      const v = d >= 1 ? 0 : Math.pow(1 - d, power);
      const o = (y * size + x) * 4;
      data[o] = clampByte(r + (255 - r) * v * 0.55);
      data[o + 1] = clampByte(g + (255 - g) * v * 0.55);
      data[o + 2] = clampByte(b + (255 - b) * v * 0.55);
      data[o + 3] = clampByte(maxA * v);
    }
  }
  return { w: size, h: size, data };
}

function makeLanternMask(size: number, darkR: number, darkG: number, darkB: number, maxA: number): Rgba {
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot((x - c) / c, (y - c) / c);
      const shade = clamp(Math.pow(clamp((dist - 0.18) / 0.7, 0, 1), 1.45), 0, 1);
      const o = (y * size + x) * 4;
      data[o] = darkR; data[o + 1] = darkG; data[o + 2] = darkB;
      data[o + 3] = clampByte(maxA * shade);
    }
  }
  return { w: size, h: size, data };
}

function buildHighlandSlices(): { seaHex: number; layers: Rgba[] } {
  const size = 160;
  const cx = 80, cy = 80;
  const seaHex = 0x166EA0;
  const layers: Rgba[] = [];
  for (let i = 0; i < 5; i++) {
    layers.push({ w: size, h: size, data: new Uint8Array(size * size * 4) });
  }
  const put = (li: number, x: number, y: number, r: number, g: number, b: number, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const o = (y * size + x) * 4;
    const d = layers[li]!.data;
    d[o] = clampByte(r); d[o + 1] = clampByte(g); d[o + 2] = clampByte(b); d[o + 3] = clampByte(a);
  };

  const trackRx = 50, trackRy = 42;
  const isTrack = (x: number, y: number): { onRoad: boolean; curb: boolean; dash: boolean; startLine: boolean } => {
    const dx = (x - cx) / trackRx;
    const dy = (y - cy) / trackRy;
    const rad = Math.hypot(dx, dy);
    const onRoad = rad >= 0.78 && rad <= 1.18;
    const curb = (rad >= 0.73 && rad < 0.78) || (rad > 1.18 && rad <= 1.23);
    const ang = Math.atan2(dy, dx);
    const dash = Math.abs(rad - 0.98) < 0.03 && ((Math.floor((ang + Math.PI) * 14) & 1) === 0);
    const startLine = onRoad && Math.abs(x - cx) < 3 && y > cy;
    return { onRoad, curb, dash, startLine };
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x * 0.08, y * 0.08, 17, 3);
      const isl = Math.hypot((x - cx) / 72, (y - cy) / 66) + (n - 0.5) * 0.16;
      if (isl > 1.0) continue;

      if (isl > 0.93) {
        put(0, x, y, 224 + n * 24, 242, 248);
      } else if (isl > 0.86) {
        put(0, x, y, 224 - n * 18, 202 - n * 18, 146 - n * 14);
      } else {
        put(0, x, y, 76 + n * 30, 144 + n * 34, 68 + n * 18);
      }

      const tr = isTrack(x, y);
      if (tr.curb) {
        const ang = Math.atan2(y - cy, x - cx);
        const red = (Math.floor((ang + Math.PI) * 18) & 1) === 0;
        put(0, x, y, red ? 228 : 244, red ? 52 : 240, red ? 48 : 232);
      } else if (tr.onRoad) {
        const underBridge = Math.abs(x - cx) <= 13 && y >= 22 && y <= 54;
        const sh = underBridge ? 0.52 : 1.0;
        if (tr.startLine) {
          const chk = (((x >> 1) + (y >> 1)) & 1) === 0;
          put(0, x, y, chk ? 245 : 32, chk ? 245 : 32, chk ? 245 : 38);
        } else if (tr.dash) {
          put(0, x, y, 248 * sh, 212 * sh, 84 * sh);
        } else {
          const grain = (n - 0.5) * 18;
          put(0, x, y, (68 + grain) * sh, (72 + grain) * sh, (84 + grain) * sh);
        }
      }

      const inPlateau = Math.hypot((x - cx) / 31, (y - cy) / 24) + (n - 0.5) * 0.12 < 1.0;
      const inSouthRidge = Math.hypot((x - (cx + 42)) / 14, (y - (cy + 36)) / 12) < 1.0;
      const inBridgeAbut = Math.abs(x - cx) <= 10 && ((y >= 16 && y <= 25) || (y >= 51 && y <= 60));
      const inBridgeDeck = Math.abs(x - cx) <= 9 && y >= 18 && y <= 58;
      const inBridgeRail = inBridgeDeck && Math.abs(x - cx) >= 7;

      if (inPlateau || inSouthRidge) {
        const rim = inPlateau ? Math.hypot((x - cx) / 31, (y - cy) / 24) + (n - 0.5) * 0.12 > 0.84 : true;
        put(1, x, y, rim ? 174 + n * 24 : 92 + n * 26, rim ? 154 + n * 22 : 158 + n * 28, rim ? 122 + n * 18 : 74 + n * 16);
      }
      if (inBridgeAbut) {
        put(1, x, y, 186 + n * 18, 174 + n * 18, 152 + n * 16);
      }

      if (inPlateau && Math.hypot((x - cx) / 27, (y - cy) / 20) < 1.0) {
        put(2, x, y, 88 + n * 28, 166 + n * 28, 76 + n * 18);
      }
      if (inBridgeDeck) {
        if (inBridgeRail) put(2, x, y, 206, 194, 172);
        else put(2, x, y, 138 + n * 16, 132 + n * 14, 126 + n * 14);
      }
      if (inBridgeRail) {
        put(3, x, y, 224, 214, 194);
      }
    }
  }

  const houses: [number, number, number, number][] = [
    [cx - 12, cy - 2, 12, 10],
    [cx + 12, cy + 4, 11, 10],
    [cx - 48, cy + 36, 11, 9],
  ];
  for (const [hx, hy, hw, hh] of houses) {
    for (let dy = -hh / 2; dy <= hh / 2; dy++) {
      for (let dx = -hw / 2; dx <= hw / 2; dx++) {
        const px = Math.round(hx + dx), py = Math.round(hy + dy);
        const edge = Math.abs(dx) >= hw / 2 - 1 || Math.abs(dy) >= hh / 2 - 1;
        const onPlateau = Math.hypot((hx - cx) / 31, (hy - cy) / 24) < 1.0;
        const baseL = onPlateau ? 2 : 1;
        put(baseL, px, py, edge ? 214 : 238, edge ? 204 : 232, edge ? 186 : 216);
        const roofT = 1 - Math.abs(dy) / (hh / 2 + 0.5);
        put(baseL + 1, px, py, 194 + roofT * 42, 72 + roofT * 24, 48 + roofT * 14);
        if (Math.abs(dy) <= hh / 4 && baseL + 2 < 5) {
          put(baseL + 2, px, py, 232, 98, 62);
        }
      }
    }
  }

  for (let dy = -9; dy <= 9; dy++) {
    for (let dx = -9; dx <= 9; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= 8.5) put(2, cx + dx, cy - 12 + dy, 214, 206, 192);
      if (d <= 7.2) put(3, cx + dx, cy - 12 + dy, 228, 222, 210);
      if (d <= 5.5) put(4, cx + dx, cy - 12 + dy, d < 2.8 ? 255 : 218, d < 2.8 ? 236 : 74, d < 2.8 ? 148 : 54);
    }
  }

  const trees: [number, number, number][] = [
    [cx - 22, cy + 12, 2],
    [cx + 22, cy - 10, 2],
    [cx + 42, cy + 36, 1],
    [cx - 56, cy - 28, 0],
    [cx + 56, cy - 26, 0],
    [cx + 4, cy + 15, 2],
  ];
  for (const [tx, ty, baseL] of trees) {
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        const d = Math.hypot(dx, dy);
        if (d <= 5.5 && baseL + 1 < 5) put(baseL + 1, tx + dx, ty + dy, 38, 102, 52);
        if (d <= 3.8 && baseL + 2 < 5) put(baseL + 2, tx + dx, ty + dy, 58, 138, 64);
        if (d <= 2.2 && baseL + 3 < 5) put(baseL + 3, tx + dx, ty + dy, 96, 178, 78);
      }
    }
  }

  return { seaHex, layers: layers.map((img) => bleedRgb(img)) };
}

function buildStackedRallyCar(): Rgba[] {
  const size = 48;
  const c = (size - 1) * 0.5;
  const slices: Rgba[] = [];
  for (let z = 0; z < 8; z++) {
    const data = new Uint8Array(size * size * 4);
    const shade = 0.72 + z * 0.05;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x - c) / 18;
        const ny = (y - c) / 20;
        let r = 0, g = 0, b = 0, a = 0;
        const inWheel = z <= 2 && Math.abs(nx) >= 0.54 && Math.abs(nx) <= 0.88 &&
          (Math.abs(ny - 0.46) < 0.28 || Math.abs(ny + 0.44) < 0.28);
        const bodyW = z <= 1 ? 0.64 : z <= 4 ? 0.74 - (z - 2) * 0.04 : 0.52 - (z - 5) * 0.06;
        const bodyL = z <= 4 ? 0.92 : z === 5 ? 0.52 : z === 6 ? 0.42 : 0.30;
        const bodyShift = z >= 5 ? 0.06 : 0;
        const inBody = Math.abs(nx) <= bodyW && Math.abs(ny - bodyShift) <= bodyL &&
          Math.hypot(nx / (bodyW * 1.18), (ny - bodyShift) / (bodyL * 1.12)) <= 1.0;

        if (inWheel) {
          r = 32; g = 34; b = 42; a = 255;
        } else if (inBody) {
          r = 216 * shade; g = 46 * shade; b = 38 * shade; a = 255;
          if (Math.abs(nx) < 0.14 && z >= 2) {
            r = 248 * shade; g = 236 * shade; b = 212 * shade;
          }
          if (z === 5 && ny < -0.18 && Math.abs(nx) < 0.42) {
            r = 128; g = 212; b = 242;
          }
          if (z === 5 && ny > 0.30 && Math.abs(nx) < 0.36) {
            r = 104; g = 178; b = 218;
          }
          if (z >= 2 && z <= 3 && ny < -0.78 && Math.abs(nx) > 0.28) {
            r = 255; g = 238; b = 152;
          }
          if (z >= 2 && z <= 3 && ny > 0.78 && Math.abs(nx) > 0.28) {
            r = 255; g = 64; b = 48;
          }
          if (z === 4 && ny > 0.72 && Math.abs(nx) <= 0.68) {
            r = 180; g = 28; b = 24;
          }
          if (z === 7 && Math.abs(nx) < 0.36 && Math.abs(ny - 0.06) < 0.22) {
            r = 235; g = 186; b = 88;
          }
        }
        if (a > 0) {
          const o = (y * size + x) * 4;
          data[o] = clampByte(r); data[o + 1] = clampByte(g); data[o + 2] = clampByte(b); data[o + 3] = a;
        }
      }
    }
    slices.push(bleedRgb({ w: size, h: size, data }));
  }
  return slices;
}

function buildNeonCeiling(): Rgba {
  const size = 160;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const f = fbm(x * 0.055, y * 0.055, 77, 4);
      const f2 = fbm(x * 0.11 + 12, y * 0.11 + 7, 99, 3);
      const gx = Math.abs(((x % 20) - 10) / 10);
      const gy = Math.abs(((y % 20) - 10) / 10);
      const grid = gx > 0.90 || gy > 0.90 ? 1 : 0;
      let r = 34 + f * 96 + f2 * 74;
      let g = 28 + f * 64 + f2 * 60;
      let b = 78 + f * 72 + f2 * 52;
      if (f > 0.56) {
        const w = (f - 0.56) / 0.44;
        r += w * 125; g += w * 90; b += w * 35;
      }
      if (grid) {
        r = r * 0.6 + 68; g = g * 0.6 + 154; b = b * 0.6 + 215;
      }
      const o = (y * size + x) * 4;
      data[o] = clampByte(r); data[o + 1] = clampByte(g); data[o + 2] = clampByte(b); data[o + 3] = 255;
    }
  }
  return { w: size, h: size, data };
}

function buildKyotoTop(): Rgba {
  const w = 233, h = 136;
  const data = new Uint8Array(w * h * 4);
  const put = (x: number, y: number, r: number, g: number, b: number, a = 1) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const o = (y * w + x) * 4;
    data[o] = clampByte(data[o]! * (1 - a) + r * a);
    data[o + 1] = clampByte(data[o + 1]! * (1 - a) + g * a);
    data[o + 2] = clampByte(data[o + 2]! * (1 - a) + b * a);
    data[o + 3] = 255;
  };
  for (let y = 0; y < h; y++) {
    const ty = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const cloud = fbm(x * 0.032, y * 0.045, 42, 4);
      let r = 14 + 42 * Math.pow(ty, 1.4) + cloud * 24;
      let g = 18 + 34 * Math.pow(ty, 1.3) + cloud * 22;
      let b = 46 + 64 * Math.pow(ty, 1.1) + cloud * 32;
      if (ty > 0.72) {
        const glow = (ty - 0.72) / 0.28;
        r += glow * 72; g += glow * 44; b += glow * 26;
      }
      const star = hash2(x, y, 501);
      if (ty < 0.55 && star > 0.9965) {
        r = 255; g = 248; b = 224;
      }
      const o = (y * w + x) * 4;
      data[o] = clampByte(r); data[o + 1] = clampByte(g); data[o + 2] = clampByte(b); data[o + 3] = 255;
    }
  }
  const mx = 164, my = 46;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - mx, y - my);
      if (d < 44) {
        const halo = Math.pow(1 - d / 44, 2.2) * 0.55;
        put(x, y, 255, 226, 156, halo);
      }
      if (d < 16) {
        const crater = fbm(x * 0.25, y * 0.25, 88, 3);
        put(x, y, 252 - crater * 22, 236 - crater * 24, 188 - crater * 28, clamp((16 - d) * 0.9, 0, 1));
      }
    }
  }
  for (let x = 0; x < w; x++) {
    const m1 = 84 + Math.sin(x * 0.032) * 16 + Math.cos(x * 0.075) * 8 + fbm(x * 0.05, 1.0, 11, 3) * 10;
    const m2 = 98 + Math.sin(x * 0.045 + 1.4) * 12 + Math.cos(x * 0.09) * 6;
    for (let y = Math.floor(m1); y < h; y++) put(x, y, 22, 24, 48, 0.95);
    for (let y = Math.floor(m2); y < h; y++) put(x, y, 14, 18, 34, 0.98);
  }
  const px = 48;
  for (let tier = 0; tier < 3; tier++) {
    const tw = 22 - tier * 4;
    const ty = 104 - tier * 13;
    for (let dy = 0; dy < 10; dy++) {
      for (let dx = -tw / 2 + 3; dx <= tw / 2 - 3; dx++) put(Math.round(px + dx), ty + dy, 22, 20, 32, 1);
    }
    for (let dx = -tw; dx <= tw; dx++) {
      const lift = Math.round((Math.abs(dx) / tw) * (Math.abs(dx) / tw) * 3);
      for (let dy = -3; dy <= 1; dy++) put(Math.round(px + dx), ty + dy - lift, 18, 16, 26, 1);
    }
    put(px, ty + 4, 255, 196, 98, 0.9);
    put(px - 1, ty + 4, 255, 186, 86, 0.8);
  }
  for (let y = 62; y < 78; y++) put(px, y, 26, 22, 34, 1);

  const tx = 116;
  const drawBeam = (y0: number, y1: number, halfW: number, curve: number, r: number, g: number, b: number) => {
    for (let x = tx - halfW; x <= tx + halfW; x++) {
      const nx = (x - tx) / halfW;
      const lift = Math.round(nx * nx * curve);
      for (let y = y0 - lift; y <= y1 - lift; y++) {
        const shade = 0.82 + 0.18 * (1 - Math.abs(nx));
        put(x, y, r * shade, g * shade, b * shade, 1);
      }
    }
  };
  for (let p = -1; p <= 1; p += 2) {
    const cx = tx + p * 26;
    for (let y = 66; y < h; y++) {
      const wP = y > 118 ? 6 : 4;
      for (let dx = -wP; dx <= wP; dx++) {
        const sh = 0.72 + 0.28 * (1 - Math.abs(dx) / (wP + 1));
        if (y > 122) put(cx + dx, y, 28 * sh, 24 * sh, 32 * sh, 1);
        else put(cx + dx, y, 214 * sh, 44 * sh, 32 * sh, 1);
      }
    }
  }
  drawBeam(60, 68, 46, 6, 218, 46, 34);
  drawBeam(56, 61, 50, 7, 24, 22, 30);
  drawBeam(78, 84, 36, 1, 198, 40, 30);
  for (let y = 66; y < 80; y++) {
    for (let dx = -4; dx <= 4; dx++) put(tx + dx, y, 28, 22, 30, 1);
  }
  for (let y = 68; y < 78; y++) {
    for (let dx = -2; dx <= 2; dx++) put(tx + dx, y, 232, 186, 78, 1);
  }
  for (const lx of [tx - 34, tx + 34]) {
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        if (Math.hypot(dx / 4, dy / 6) <= 1) put(lx + dx, 92 + dy, 255, 206, 108, 1);
      }
    }
  }
  return { w, h, data };
}

function buildKyotoBoat(): Rgba {
  const w = 64, h = 40;
  const data = new Uint8Array(w * h * 4);
  const put = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const o = (y * w + x) * 4;
    data[o] = clampByte(r); data[o + 1] = clampByte(g); data[o + 2] = clampByte(b); data[o + 3] = clampByte(a);
  };
  for (let x = 6; x <= 57; x++) {
    const nx = (x - 32) / 26;
    const hullTop = Math.round(27 - nx * nx * 6);
    const hullBot = Math.round(35 - nx * nx * 4);
    for (let y = hullTop; y <= hullBot; y++) {
      const sh = 0.72 + 0.28 * (1 - (y - hullTop) / Math.max(1, hullBot - hullTop));
      put(x, y, 86 * sh, 52 * sh, 34 * sh, 255);
    }
  }
  for (let y = 14; y <= 27; y++) {
    for (let x = 23; x <= 32; x++) put(x, y, 32, 30, 44, 255);
  }
  for (let x = 20; x <= 36; x++) {
    const nx = Math.abs(x - 28) / 8;
    const hy = Math.round(11 + nx * 4);
    for (let y = hy; y <= 15; y++) put(x, y, 186, 148, 86, 255);
  }
  for (let y = 12; y <= 25; y++) put(50, y, 42, 34, 30, 255);
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (Math.hypot(dx / 3, dy / 4) <= 1) put(50 + dx, 18 + dy, 255, 212, 112, 255);
    }
  }
  return bleedRgb({ w, h, data });
}

function buildOutrunSky(): Rgba {
  const w = 233, h = 120;
  const data = new Uint8Array(w * h * 4);
  const cx = w * 0.5, sunY = 74;
  for (let y = 0; y < h; y++) {
    const ty = y / (h - 1);
    for (let x = 0; x < w; x++) {
      let r = 20 + 188 * Math.pow(ty, 1.5);
      let g = 12 + 86 * Math.pow(ty, 2.0);
      let b = 58 + 78 * Math.sin(ty * Math.PI);
      const sd = Math.hypot(x - cx, y - sunY);
      if (sd < 42) {
        const stripe = y > sunY + 4 && ((y - sunY) % 6) < 2;
        if (!stripe) {
          const st = clamp((y - (sunY - 42)) / 84, 0, 1);
          r = 255; g = 236 - st * 145; b = 128 - st * 48;
        }
      } else if (sd < 64) {
        const glow = Math.pow(1 - (sd - 42) / 22, 2) * 0.45;
        r = Math.min(255, r + 255 * glow);
        g = Math.min(255, g + 148 * glow);
        b = Math.min(255, b + 82 * glow);
      }
      const mtn = 86 + Math.sin(x * 0.045) * 14 + Math.cos(x * 0.11) * 8 + Math.sin(x * 0.21) * 4;
      if (y > mtn) {
        const rim = y - mtn < 2.2;
        r = rim ? 220 : 32 + (y - mtn) * 0.6;
        g = rim ? 96 : 18 + (y - mtn) * 0.3;
        b = rim ? 172 : 68 + (y - mtn) * 0.9;
      }
      const o = (y * w + x) * 4;
      data[o] = clampByte(r); data[o + 1] = clampByte(g); data[o + 2] = clampByte(b); data[o + 3] = 255;
    }
  }
  return { w, h, data };
}

function buildPalmTree(): Rgba {
  const w = 64, h = 64;
  const data = new Uint8Array(w * h * 4);
  const put = (x: number, y: number, r: number, g: number, b: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const o = (y * w + x) * 4;
    data[o] = clampByte(r); data[o + 1] = clampByte(g); data[o + 2] = clampByte(b); data[o + 3] = 255;
  };
  for (let y = 18; y < 62; y++) {
    const t = (y - 18) / 44;
    const tx = 32 + Math.sin(t * 2.2) * 5;
    const hw = 2 + t * 2.6;
    for (let dx = -hw; dx <= hw; dx++) {
      const sh = 0.65 + 0.35 * (1 - Math.abs(dx) / (hw + 0.5));
      const band = (y % 5) === 0 ? 0.8 : 1.0;
      put(Math.round(tx + dx), y, 108 * sh * band, 64 * sh * band, 76 * sh * band);
    }
  }
  const fronds = [-2.5, -1.9, -1.2, -0.4, 0.3, 1.0, 1.8];
  for (const ang of fronds) {
    for (let s = 0; s < 26; s++) {
      const t = s / 25;
      const fx = 32 + Math.cos(ang) * s * 1.1;
      const fy = 18 + Math.sin(ang) * s * 0.65 + t * t * 14;
      const rad = Math.max(1, Math.round((1 - t * 0.65) * 4.2));
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (dx * dx + dy * dy <= rad * rad) {
            put(Math.round(fx + dx), Math.round(fy + dy), 36 + t * 30, 114 - t * 22, 92 + t * 14);
          }
        }
      }
    }
  }
  return bleedRgb({ w, h, data });
}

function buildDragonParts(): { torso: Rgba; wing: Rgba; head: Rgba; jaw: Rgba; seg: Rgba } {
  const mk = (w: number, h: number) => ({ w, h, data: new Uint8Array(w * h * 4) });
  const setPx = (img: Rgba, x: number, y: number, r: number, g: number, b: number, a = 255) => {
    if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
    const o = (y * img.w + x) * 4;
    img.data[o] = clampByte(r); img.data[o + 1] = clampByte(g); img.data[o + 2] = clampByte(b); img.data[o + 3] = clampByte(a);
  };

  const torso = mk(64, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = (x - 32) / 24, dy = (y - 32) / 26;
      const d = Math.hypot(dx, dy);
      if (d <= 1) {
        const plate = Math.sin(dy * 16) * 0.14 + (1 - d) * 0.35;
        const rim = d > 0.84;
        if (rim) setPx(torso, x, y, 208, 162, 74);
        else if (Math.hypot(dx, dy - 0.08) < 0.36) setPx(torso, x, y, 255, 164, 52);
        else setPx(torso, x, y, 52 + plate * 68, 42 + plate * 46, 56 + plate * 44);
      }
    }
  }

  const wing = mk(64, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const nx = x / 63, ny = y / 63;
      const topEdge = 0.14 + Math.pow(nx, 0.85) * 0.24;
      const botEdge = 0.88 - Math.sin(nx * Math.PI * 3.0) * 0.12 - nx * 0.34;
      if (nx > 0.04 && ny >= topEdge && ny <= botEdge) {
        const rib = Math.abs(Math.sin(nx * Math.PI * 4.0)) < 0.12 || ny < topEdge + 0.08;
        if (rib) setPx(wing, x, y, 214, 168, 78);
        else {
          const sh = 0.65 + 0.35 * (1 - (ny - topEdge) / Math.max(0.1, botEdge - topEdge));
          setPx(wing, x, y, 138 * sh, 34 * sh, 44 * sh);
        }
      }
    }
  }

  const head = mk(64, 48);
  for (let y = 0; y < 48; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = (x - 32) / 24, dy = (y - 26) / 16;
      const d = Math.hypot(dx, dy);
      const hornL = x < 24 && y < 22 && Math.abs((22 - y) - (24 - x) * 0.9) < 3.5;
      const hornR = x > 40 && y < 22 && Math.abs((22 - y) - (x - 40) * 0.9) < 3.5;
      if (hornL || hornR) {
        setPx(head, x, y, 226, 184, 96);
      } else if (d <= 1) {
        const sh = 0.72 + 0.28 * (1 - d);
        setPx(head, x, y, 74 * sh, 52 * sh, 64 * sh);
        if (Math.hypot(x - 22, y - 24) < 4.5 || Math.hypot(x - 42, y - 24) < 4.5) {
          setPx(head, x, y, 255, 218, 84);
        }
        if (d > 0.84) setPx(head, x, y, 206, 162, 76);
      }
    }
  }

  const jaw = mk(48, 28);
  for (let y = 0; y < 28; y++) {
    for (let x = 0; x < 48; x++) {
      const dx = (x - 24) / 19, dy = (y - 12) / 11;
      if (dy >= -0.2 && Math.hypot(dx, dy) <= 1) {
        const tooth = y < 11 && ((x % 7) < 3);
        if (tooth) setPx(jaw, x, y, 248, 236, 206);
        else setPx(jaw, x, y, 164, 118, 56);
      }
    }
  }

  const seg = mk(36, 36);
  for (let y = 0; y < 36; y++) {
    for (let x = 0; x < 36; x++) {
      const d = Math.hypot((x - 18) / 15, (y - 18) / 15);
      if (d <= 1) {
        if (d > 0.78) setPx(seg, x, y, 204, 158, 72);
        else setPx(seg, x, y, 66 + (1 - d) * 48, 48 + (1 - d) * 32, 60 + (1 - d) * 38);
      }
    }
  }

  return {
    torso: bleedRgb(torso),
    wing: bleedRgb(wing),
    head: bleedRgb(head),
    jaw: bleedRgb(jaw),
    seg: bleedRgb(seg),
  };
}

function buildLoomCavernPaletteData(): { basePalette: number[]; rows: string } {
  const basePalette: number[] = [
    0x0C1220, 0x141E32, 0x1E2A44, 0x2A3854, 0x3A4A68, 0x4E5E7C, 0x6A7A96, 0x8A98B0,
    0x16382E, 0x225442, 0x347458, 0x4E9670,
    0x123C74, 0x1A549C, 0x2472C4, 0x3A98E4, 0x66C0FA, 0xA8E2FF, 0xE6F8FF, 0x4EAEE8,
    0x0E2A56, 0x16407C, 0x205CA4, 0x307EC8, 0x4CA2E4, 0x2268B2,
    0xB84214, 0xE87822, 0xFFB842, 0xFFF098,
    0x785C24, 0xD8AA4A,
  ];
  const w = 116, h = 116;
  const grid = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const ny = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const nx = x / (w - 1);
      const rock = fbm(x * 0.08, y * 0.08, 303, 4);
      const arch = Math.hypot((nx - 0.5) * 1.15, (ny - 0.56) * 1.05);
      let idx = 1;
      if (ny > 0.72) {
        const ripple = Math.floor((ny * 28 + Math.sin(nx * 18 + rock * 5) * 1.6)) % 6;
        idx = 20 + ((ripple + 6) % 6);
        if (Math.abs(nx - 0.5) < 0.16 && ny < 0.82) {
          idx = 12 + ((Math.floor(x * 0.7 + y * 1.3)) % 8);
        }
      } else if (Math.abs(nx - 0.5 + Math.sin(ny * 8) * 0.02) < 0.11 + ny * 0.05 && ny > 0.16) {
        const flow = Math.floor(y * 0.85 + rock * 5.0) % 8;
        idx = 12 + ((flow + 8) % 8);
      } else if (arch > 0.56 || ny < 0.18) {
        idx = clamp(Math.floor(rock * 6), 0, 5);
        if (rock > 0.62 && ny > 0.2 && ny < 0.72) idx = 8 + clamp(Math.floor((rock - 0.62) * 11), 0, 3);
      } else {
        idx = clamp(Math.floor(rock * 7) + 1, 1, 7);
        if (rock > 0.64) idx = 8 + clamp(Math.floor((rock - 0.64) * 11), 0, 3);
      }
      if ((Math.hypot(nx - 0.24, ny - 0.58) < 0.04 || Math.hypot(nx - 0.76, ny - 0.58) < 0.04)) {
        const d = Math.min(Math.hypot(nx - 0.24, ny - 0.58), Math.hypot(nx - 0.76, ny - 0.58));
        idx = 26 + clamp(Math.floor((1 - d / 0.04) * 4), 0, 3);
      }
      if (ny > 0.28 && ny < 0.64 && (Math.abs(nx - 0.30) < 0.025 || Math.abs(nx - 0.70) < 0.025) && ((y % 7) < 4)) {
        idx = (y % 2) === 0 ? 30 : 31;
      }
      grid[y * w + x] = idx;
    }
  }
  const pngData = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const col = basePalette[grid[i]!]!;
    const o = i * 4;
    pngData[o] = (col >> 16) & 255;
    pngData[o + 1] = (col >> 8) & 255;
    pngData[o + 2] = col & 255;
    pngData[o + 3] = 255;
  }
  writePng("loom_cavern.png", { w, h, data: pngData }, false);
  const palXml = basePalette.map((c) => `            <color>${c.toString(16).padStart(6, "0").toUpperCase()}</color>`).join("\n");
  return { basePalette, rows: palXml };
}

function makeLauncherIcon(): Rgba {
  const size = 65;
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / c, dy = (y - c) / c;
      const rad = Math.hypot(dx, dy);
      if (rad > 1) continue;
      const o = (y * size + x) * 4;
      let r = 24, g = 34, b = 78;
      if (dy < 0.06) {
        const t = clamp((dy + 1) / 1.06, 0, 1);
        r = 34 + 215 * t * t;
        g = 26 + 98 * t;
        b = 88 + 90 * Math.sin(t * Math.PI);
      } else {
        const wave = Math.sin(dy * 26 + dx * 6) * 0.14;
        r = 20 + 68 * (1 - dy) + wave * 40;
        g = 86 + 74 * (1 - dy) + wave * 35;
        b = 152 + 64 * (1 - dy);
      }
      if (Math.hypot(dx, dy + 0.18) < 0.28) { r = 255; g = 212; b = 114; }
      if (rad > 0.86) { r = 118; g = 224; b = 255; }
      data[o] = clampByte(r); data[o + 1] = clampByte(g); data[o + 2] = clampByte(b); data[o + 3] = 255;
    }
  }
  return { w: size, h: size, data };
}

mkdirSync(DRAWABLES, { recursive: true });
mkdirSync(SOURCE, { recursive: true });

const { seaHex: stackSeaHex, layers: stackLayers } = buildHighlandSlices();
stackLayers.forEach((img, idx) => writePng(`stack_h${idx}.png`, img, true));

const carSlices = buildStackedRallyCar();
carSlices.forEach((img, idx) => writePng(`car_s${idx}.png`, img, true));

const trenchFloor = resizeFit(loadJpg("astro_sea.jpg"), 160, 160);
const trenchSeaHex = featherBorder(trenchFloor, 10);
writePng("trench_floor.png", trenchFloor, false);
writePng("trench_ceil.png", buildNeonCeiling(), false);

const rawPlane = readFileSync(join(ROOT, "..", "mirage", "resources", "drawables", "cw_plane.png"));
writeFileSync(join(DRAWABLES, "trench_ship.png"), rawPlane);

writePng("kyoto_top.png", buildKyotoTop(), false);
writePng("kyoto_boat.png", buildKyotoBoat(), true);

writePng("outrun_sky.png", buildOutrunSky(), false);
writePng("outrun_palm.png", buildPalmTree(), true);

const dragonBg = resizeFit(loadJpg("diorama_wall.jpg"), 233, 233);
for (let i = 0; i < dragonBg.data.length; i += 4) {
  dragonBg.data[i] = clampByte(dragonBg.data[i]! * 0.68);
  dragonBg.data[i + 1] = clampByte(dragonBg.data[i + 1]! * 0.64);
  dragonBg.data[i + 2] = clampByte(dragonBg.data[i + 2]! * 0.78);
}
writePng("dragon_bg.png", dragonBg, false);
const dragon = buildDragonParts();
writePng("drg_torso.png", dragon.torso, true);
writePng("drg_wing.png", dragon.wing, true);
writePng("drg_head.png", dragon.head, true);
writePng("drg_jaw.png", dragon.jaw, true);
writePng("drg_seg.png", dragon.seg, true);

const { rows: loomPalXml } = buildLoomCavernPaletteData();

writePng("add_sun96.png", makeAdditiveStamp(96, 255, 224, 148, 2.3, true), false);
writePng("add_warm80.png", makeAdditiveStamp(80, 255, 168, 62, 2.1, false), false);
writePng("add_cyan80.png", makeAdditiveStamp(80, 74, 198, 255, 2.0, false), false);
writePng("add_red64.png", makeAdditiveStamp(64, 255, 58, 44, 2.1, false), false);
writePng("add_bolt48.png", makeAdditiveBolt(48, 48, 92, 224, 255), false);
writePng("add_fire96.png", makeAdditiveStamp(96, 255, 138, 36, 1.85, false), false);
writePng("alpha_glow.png", makeAlphaGlow(64, 255, 212, 114, 185, 2.2), true);
writePng("lantern_mask.png", makeLanternMask(116, 10, 16, 36, 178), true);

writePng("sky_highland.png", makeSkyGradient([
  [0.0, 28, 104, 194],
  [0.48, 86, 172, 236],
  [0.82, 192, 228, 246],
  [1.0, 255, 232, 186],
]), false);

writePng("icon.png", makeLauncherIcon(), true);

const drawablesXml = `<drawables>
    <bitmap id="LauncherIcon" filename="icon.png"/>
    <bitmap id="StackH0" filename="stack_h0.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="StackH1" filename="stack_h1.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="StackH2" filename="stack_h2.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="StackH3" filename="stack_h3.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="StackH4" filename="stack_h4.png" automaticPalette="false" packingFormat="png"/>
${carSlices.map((_, i) => `    <bitmap id="CarS${i}" filename="car_s${i}.png" automaticPalette="false"/>`).join("\n")}
    <bitmap id="TrenchFloor" filename="trench_floor.png" automaticPalette="false"/>
    <bitmap id="TrenchCeil" filename="trench_ceil.png" automaticPalette="false"/>
    <bitmap id="TrenchShip" filename="trench_ship.png" automaticPalette="false"/>
    <bitmap id="KyotoTop" filename="kyoto_top.png" automaticPalette="false"/>
    <bitmap id="KyotoBoat" filename="kyoto_boat.png" automaticPalette="false"/>
    <bitmap id="OutrunSky" filename="outrun_sky.png" automaticPalette="false"/>
    <bitmap id="OutrunPalm" filename="outrun_palm.png" automaticPalette="false"/>
    <bitmap id="DragonBg" filename="dragon_bg.png" automaticPalette="false"/>
    <bitmap id="DrgTorso" filename="drg_torso.png" automaticPalette="false"/>
    <bitmap id="DrgWing" filename="drg_wing.png" automaticPalette="false"/>
    <bitmap id="DrgHead" filename="drg_head.png" automaticPalette="false"/>
    <bitmap id="DrgJaw" filename="drg_jaw.png" automaticPalette="false"/>
    <bitmap id="DrgSeg" filename="drg_seg.png" automaticPalette="false"/>
    <bitmap id="LoomCavern" filename="loom_cavern.png" dithering="none">
        <palette disableTransparency="true">
${loomPalXml}
        </palette>
    </bitmap>
    <bitmap id="AddSun96" filename="add_sun96.png" automaticPalette="false"/>
    <bitmap id="AddWarm80" filename="add_warm80.png" automaticPalette="false"/>
    <bitmap id="AddCyan80" filename="add_cyan80.png" automaticPalette="false"/>
    <bitmap id="AddRed64" filename="add_red64.png" automaticPalette="false"/>
    <bitmap id="AddBolt48" filename="add_bolt48.png" automaticPalette="false"/>
    <bitmap id="AddFire96" filename="add_fire96.png" automaticPalette="false"/>
    <bitmap id="AlphaGlow" filename="alpha_glow.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="LanternMask" filename="lantern_mask.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="SkyHighland" filename="sky_highland.png" automaticPalette="false"/>
</drawables>
`;
writeFileSync(join(DRAWABLES, "drawables.xml"), drawablesXml);

const paletteMc = `const STACK_SEA_COLOR = 0x${stackSeaHex.toString(16).padStart(6, "0").toUpperCase()};
const TRENCH_SEA_COLOR = 0x${trenchSeaHex.toString(16).padStart(6, "0").toUpperCase()};
`;
writeFileSync(join(SOURCE, "Palette.mc"), paletteMc);

console.log(`Baked MJ Mirage 2 assets: STACK_SEA=0x${stackSeaHex.toString(16).padStart(6, "0")} TRENCH_SEA=0x${trenchSeaHex.toString(16).padStart(6, "0")}`);
