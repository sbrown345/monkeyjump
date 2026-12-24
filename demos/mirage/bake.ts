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

function loadJpg(name: string): Rgba {
  const buf = readFileSync(join(RAW, name));
  const decoded = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true });
  return { w: decoded.width, h: decoded.height, data: decoded.data };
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

function crop(src: Rgba, x0: number, y0: number, cw: number, ch: number): Rgba {
  const out = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const sy = clamp(y0 + y, 0, src.h - 1);
    for (let x = 0; x < cw; x++) {
      const sx = clamp(x0 + x, 0, src.w - 1);
      const si = (sy * src.w + sx) * 4;
      const di = (y * cw + x) * 4;
      out[di] = src.data[si]!;
      out[di + 1] = src.data[si + 1]!;
      out[di + 2] = src.data[si + 2]!;
      out[di + 3] = src.data[si + 3]!;
    }
  }
  return { w: cw, h: ch, data: out };
}

function keyMagenta(img: Rgba): Rgba {
  const { w, h, data } = img;
  const out = new Uint8Array(data);
  const score = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const r = out[o]!, g = out[o + 1]!, b = out[o + 2]!;
    score[i] = Math.min(r, b) - g;
  }
  const bg = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  const push = (idx: number) => {
    if (bg[idx] === 0 && score[idx]! > 26) {
      bg[idx] = 1;
      queue[tail++] = idx;
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + (w - 1));
  }
  while (head < tail) {
    const idx = queue[head++]!;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) push(idx - 1);
    if (x + 1 < w) push(idx + 1);
    if (y > 0) push(idx - w);
    if (y + 1 < h) push(idx + w);
  }
  for (let i = 0; i < w * h; i++) {
    if (score[i]! > 70) bg[i] = 1;
  }
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (bg[i] === 1) {
      out[o + 3] = 0;
      continue;
    }
    const m = score[i]!;
    if (m > 8) {
      const a = clamp(1 - (m - 8) / 52, 0, 1);
      out[o + 3] = clampByte(a * 255);
      const r = out[o]!, g = out[o + 1]!, b = out[o + 2]!;
      out[o] = clampByte(Math.min(r, Math.max(g, r - m * 0.9)));
      out[o + 2] = clampByte(Math.min(b, Math.max(g, b - m * 0.9)));
    }
  }
  return { w, h, data: out };
}

function keyGreen(img: Rgba): Rgba {
  const { w, h, data } = img;
  const out = new Uint8Array(data);
  const score = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const r = out[o]!, g = out[o + 1]!, b = out[o + 2]!;
    score[i] = g - Math.max(r, b);
  }
  const bg = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  const push = (idx: number) => {
    if (bg[idx] === 0 && score[idx]! > 48) {
      bg[idx] = 1;
      queue[tail++] = idx;
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + (w - 1));
  }
  while (head < tail) {
    const idx = queue[head++]!;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) push(idx - 1);
    if (x + 1 < w) push(idx + 1);
    if (y > 0) push(idx - w);
    if (y + 1 < h) push(idx + w);
  }
  for (let i = 0; i < w * h; i++) {
    if (score[i]! > 92) bg[i] = 1;
  }
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (bg[i] === 1) {
      out[o + 3] = 0;
      continue;
    }
    const gv = score[i]!;
    if (gv > 22) {
      const a = clamp(1 - (gv - 22) / 55, 0, 1);
      out[o + 3] = clampByte(a * 255);
      const r = out[o]!, g = out[o + 1]!, b = out[o + 2]!;
      out[o + 1] = clampByte(Math.min(g, Math.max(r, b) + 12));
    }
  }
  return { w, h, data: out };
}

function featherWallEdges(img: Rgba): Rgba {
  const { w, h, data } = img;
  const out = new Uint8Array(data);
  for (let y = 0; y < h; y++) {
    const ny = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const nx = x / (w - 1);
      const sideFade = clamp(Math.min(nx, 1 - nx) / 0.16, 0, 1);
      const topFade = clamp(ny / 0.16, 0, 1);
      const botFade = clamp((1 - ny) / 0.05, 0, 1);
      const s = sideFade * sideFade * (3 - 2 * sideFade);
      const t = topFade * topFade * (3 - 2 * topFade);
      const a = s * t * botFade;
      out[(y * w + x) * 4 + 3] = clampByte(a * 255);
    }
  }
  return { w, h, data: out };
}

function trimAlpha(img: Rgba, padRatio = 0.04): Rgba {
  const { w, h, data } = img;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3]! > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return img;
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const pad = Math.max(4, Math.round(Math.max(bw, bh) * padRatio));
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(w - 1, maxX + pad);
  const y1 = Math.min(h - 1, maxY + pad);
  return crop(img, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}

function resizeFit(src: Rgba, dstW: number, dstH: number, contain = false): Rgba {
  const out = new Uint8Array(dstW * dstH * 4);
  let targetW = dstW;
  let targetH = dstH;
  let offX = 0;
  let offY = 0;
  if (contain) {
    const scale = Math.min((dstW - 4) / src.w, (dstH - 4) / src.h);
    targetW = Math.max(1, Math.round(src.w * scale));
    targetH = Math.max(1, Math.round(src.h * scale));
    offX = Math.floor((dstW - targetW) / 2);
    offY = Math.floor((dstH - targetH) / 2);
  }
  const scaleX = src.w / targetW;
  const scaleY = src.h / targetH;
  for (let y = 0; y < targetH; y++) {
    const sy0 = y * scaleY;
    const sy1 = (y + 1) * scaleY;
    const iy0 = Math.floor(sy0);
    const iy1 = Math.min(src.h - 1, Math.ceil(sy1) - 1);
    for (let x = 0; x < targetW; x++) {
      const sx0 = x * scaleX;
      const sx1 = (x + 1) * scaleX;
      const ix0 = Math.floor(sx0);
      const ix1 = Math.min(src.w - 1, Math.ceil(sx1) - 1);
      let rSum = 0, gSum = 0, bSum = 0, aSum = 0, wSum = 0;
      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          if (wx <= 0) continue;
          const wt = wx * wy;
          const o = (sy * src.w + sx) * 4;
          const a = src.data[o + 3]! / 255;
          rSum += src.data[o]! * a * wt;
          gSum += src.data[o + 1]! * a * wt;
          bSum += src.data[o + 2]! * a * wt;
          aSum += a * wt;
          wSum += wt;
        }
      }
      const di = ((y + offY) * dstW + (x + offX)) * 4;
      if (wSum > 0 && aSum > 0.0001) {
        out[di] = clampByte(rSum / aSum);
        out[di + 1] = clampByte(gSum / aSum);
        out[di + 2] = clampByte(bSum / aSum);
        out[di + 3] = clampByte((aSum / wSum) * 255);
      }
    }
  }
  return { w: dstW, h: dstH, data: out };
}

function bleedRgbIntoTransparent(img: Rgba): Rgba {
  const { w, h, data } = img;
  const cur = new Uint8Array(data);
  const next = new Uint8Array(data);
  for (let pass = 0; pass < 2; pass++) {
    next.set(cur);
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
            if (cur[ni + 3]! > 16) {
              r += cur[ni]!;
              g += cur[ni + 1]!;
              b += cur[ni + 2]!;
              n++;
            }
          }
        }
        if (n > 0) {
          next[i] = clampByte(r / n);
          next[i + 1] = clampByte(g / n);
          next[i + 2] = clampByte(b / n);
        }
      }
    }
    cur.set(next);
  }
  return { w, h, data: cur };
}

function featherMapBorder(img: Rgba, rim: number): number {
  const { w, h, data } = img;
  let rSum = 0, gSum = 0, bSum = 0, cnt = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < 3 || y < 3 || x >= w - 3 || y >= h - 3) {
        const o = (y * w + x) * 4;
        rSum += data[o]!;
        gSum += data[o + 1]!;
        bSum += data[o + 2]!;
        cnt++;
      }
    }
  }
  const er = Math.round(rSum / cnt);
  const eg = Math.round(gSum / cnt);
  const eb = Math.round(bSum / cnt);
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

function circlePortrait(src: Rgba, size: number): Rgba {
  const fit = resizeFit(src, size, size, false);
  const d = fit.data;
  const cx = (size - 1) * 0.5;
  const cy = (size - 1) * 0.5;
  const rOuter = size * 0.49;
  const rRim = size * 0.435;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      const o = (y * size + x) * 4;
      if (dist > rOuter) {
        d[o + 3] = 0;
      } else if (dist > rRim) {
        const edge = clamp((rOuter - dist) * 1.4, 0, 1);
        const shine = 0.72 + 0.28 * Math.cos((x - cx) * 0.08 - (y - cy) * 0.08);
        d[o] = clampByte(228 * shine);
        d[o + 1] = clampByte(184 * shine);
        d[o + 2] = clampByte(96 * shine);
        d[o + 3] = clampByte(edge * 255);
      }
    }
  }
  return fit;
}

function makeRadialGlow(size: number, r: number, g: number, b: number, maxAlpha: number, power: number): Rgba {
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / c;
      const dy = (y - c) / c;
      const dist = Math.hypot(dx, dy);
      const v = dist >= 1 ? 0 : Math.pow(1 - dist, power);
      const core = dist >= 0.45 ? 0 : Math.pow(1 - dist / 0.45, 2.0);
      const o = (y * size + x) * 4;
      data[o] = clampByte(r + (255 - r) * core * 0.65);
      data[o + 1] = clampByte(g + (255 - g) * core * 0.65);
      data[o + 2] = clampByte(b + (255 - b) * core * 0.65);
      data[o + 3] = clampByte(maxAlpha * v);
    }
  }
  return { w: size, h: size, data };
}

function makeAlphaShadow(w: number, h: number, r: number, g: number, b: number, maxAlpha: number): Rgba {
  const data = new Uint8Array(w * h * 4);
  const cx = (w - 1) * 0.5;
  const cy = (h - 1) * 0.5;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x - cx) / cx;
      const dy = (y - cy) / cy;
      const dist = Math.hypot(dx, dy);
      const t = dist >= 1 ? 0 : Math.pow(1 - dist * dist, 1.8);
      const o = (y * w + x) * 4;
      data[o] = clampByte(r);
      data[o + 1] = clampByte(g);
      data[o + 2] = clampByte(b);
      data[o + 3] = clampByte(maxAlpha * t);
    }
  }
  return { w, h, data };
}

function makeLanternMask(size: number, darkR: number, darkG: number, darkB: number, maxAlpha: number): Rgba {
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot((x - c) / c, (y - c) / c);
      const shade = clamp(Math.pow(clamp((dist - 0.16) / 0.72, 0, 1), 1.45), 0, 1);
      const o = (y * size + x) * 4;
      data[o] = clampByte(darkR);
      data[o + 1] = clampByte(darkG);
      data[o + 2] = clampByte(darkB);
      data[o + 3] = clampByte(maxAlpha * shade);
    }
  }
  return { w: size, h: size, data };
}

function makeSkyGradient(stops: [number, number, number, number][]): Rgba {
  const h = 128;
  const data = new Uint8Array(1 * h * 4);
  for (let y = 0; y < h; y++) {
    const t = y / (h - 1);
    let s0 = stops[0]!;
    let s1 = stops[stops.length - 1]!;
    for (let i = 0; i < stops.length - 1; i++) {
      if (t >= stops[i]![0] && t <= stops[i + 1]![0]) {
        s0 = stops[i]!;
        s1 = stops[i + 1]!;
        break;
      }
    }
    const span = Math.max(0.0001, s1[0] - s0[0]);
    const u = clamp((t - s0[0]) / span, 0, 1);
    const o = y * 4;
    data[o] = clampByte(s0[1] + (s1[1] - s0[1]) * u);
    data[o + 1] = clampByte(s0[2] + (s1[2] - s0[2]) * u);
    data[o + 2] = clampByte(s0[3] + (s1[3] - s0[3]) * u);
    data[o + 3] = 255;
  }
  return { w: 1, h, data };
}

function makeSunbeam(w: number, h: number): Rgba {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ty = y / (h - 1);
    const center = 0.25 + ty * 0.45;
    const width = 0.14 + ty * 0.28;
    const vertFade = Math.sin(ty * Math.PI) * (1 - ty * 0.35);
    for (let x = 0; x < w; x++) {
      const tx = x / (w - 1);
      const d = Math.abs(tx - center) / width;
      const beam = d >= 1 ? 0 : Math.pow(1 - d * d, 1.8) * vertFade;
      const o = (y * w + x) * 4;
      data[o] = 255;
      data[o + 1] = 224;
      data[o + 2] = 144;
      data[o + 3] = clampByte(beam * 124);
    }
  }
  return { w, h, data };
}

function makeOrreryRing(size: number, r: number, g: number, b: number, spokes: number): Rgba {
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / c;
      const dy = (y - c) / c;
      const rad = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      let v = 0;
      v += Math.exp(-Math.pow((rad - 0.84) * 16, 2)) * 0.95;
      v += Math.exp(-Math.pow((rad - 0.58) * 18, 2)) * 0.72;
      v += Math.exp(-Math.pow((rad - 0.30) * 18, 2)) * 0.55;
      if (rad > 0.30 && rad < 0.85) {
        const spoke = Math.pow(Math.abs(Math.cos(ang * spokes * 0.5)), 22);
        v += spoke * 0.55;
      }
      for (let k = 0; k < spokes; k++) {
        const ka = (k / spokes) * Math.PI * 2;
        const distNode = Math.hypot(dx - Math.cos(ka) * 0.84, dy - Math.sin(ka) * 0.84);
        v += Math.exp(-distNode * distNode * 160) * 0.9;
      }
      v = clamp(v, 0, 1);
      const o = (y * size + x) * 4;
      data[o] = clampByte(r + (255 - r) * v * 0.45);
      data[o + 1] = clampByte(g + (255 - g) * v * 0.45);
      data[o + 2] = clampByte(b + (255 - b) * v * 0.45);
      data[o + 3] = clampByte(v * 235);
    }
  }
  return { w: size, h: size, data };
}

function makeSkyRing(size: number): Rgba {
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / c;
      const dy = (y - c) / c;
      const rad = Math.hypot(dx, dy);
      const band = Math.abs(rad - 0.76);
      if (band < 0.14) {
        const t = 1 - band / 0.14;
        const shade = 0.72 + 0.28 * Math.sin(Math.atan2(dy, dx) * 2 - 0.6);
        const o = (y * size + x) * 4;
        data[o] = clampByte((245 + 10 * t) * shade);
        data[o + 1] = clampByte((195 + 55 * t) * shade);
        data[o + 2] = clampByte((55 + 115 * t) * shade);
        data[o + 3] = clampByte(clamp(t * 2.4, 0, 1) * 255);
      }
    }
  }
  return bleedRgbIntoTransparent({ w: size, h: size, data });
}

function makeNoirSign(size: number): Rgba {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = x / (size - 1);
      const ny = y / (size - 1);
      const o = (y * size + x) * 4;
      const isBar = ny >= 0.06 && ny <= 0.14 && nx >= 0.10 && nx <= 0.90;
      const isChain = ny >= 0.14 && ny <= 0.30 && (Math.abs(nx - 0.28) < 0.04 || Math.abs(nx - 0.72) < 0.04);
      const isBoard = ny >= 0.30 && ny <= 0.84 && nx >= 0.14 && nx <= 0.86;
      if (isBar || isChain) {
        data[o] = 44; data[o + 1] = 48; data[o + 2] = 56; data[o + 3] = 255;
      } else if (isBoard) {
        const border = nx < 0.20 || nx > 0.80 || ny < 0.36 || ny > 0.78;
        const cx = (nx - 0.5) / 0.22;
        const cy = (ny - 0.57) / 0.15;
        const emblem = Math.hypot(cx, cy) < 0.72 && Math.hypot(cx, cy) > 0.42;
        if (border) {
          data[o] = 175; data[o + 1] = 132; data[o + 2] = 66; data[o + 3] = 255;
        } else if (emblem) {
          data[o] = 246; data[o + 1] = 204; data[o + 2] = 110; data[o + 3] = 255;
        } else {
          data[o] = 36; data[o + 1] = 58; data[o + 2] = 54; data[o + 3] = 255;
        }
      }
    }
  }
  return bleedRgbIntoTransparent({ w: size, h: size, data });
}

function makeVignetteArch(size: number): Rgba {
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / c;
      const dy = (y - c) / c;
      const dist = Math.hypot(dx, dy);
      const edge = clamp((dist - 0.68) / 0.32, 0, 1);
      const a = Math.pow(edge, 1.8) * 0.78;
      const o = (y * size + x) * 4;
      data[o] = 14;
      data[o + 1] = 16;
      data[o + 2] = 28;
      data[o + 3] = clampByte(a * 255);
    }
  }
  return { w: size, h: size, data };
}

function makeLauncherIcon(): Rgba {
  const size = 65;
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / c;
      const dy = (y - c) / c;
      const rad = Math.hypot(dx, dy);
      const o = (y * size + x) * 4;
      if (rad > 1) {
        data[o + 3] = 0;
        continue;
      }
      let r = 20, g = 88, b = 158;
      if (dy < 0.05) {
        const t = clamp((dy + 1) / 1.05, 0, 1);
        r = 38 + 205 * t * t;
        g = 110 + 115 * t;
        b = 198 - 40 * t;
      } else {
        const wave = Math.sin(dx * 12 + dy * 24) * 0.1;
        r = 18 + 30 * (1 - dy);
        g = 104 + 65 * (1 - dy) + wave * 35;
        b = 168 + 40 * (1 - dy);
      }
      const sun = Math.hypot(dx, dy + 0.16);
      if (sun < 0.28) {
        r = 255; g = 228; b = 142;
      }
      if (rad > 0.86) {
        r = 230; g = 188; b = 104;
      }
      data[o] = clampByte(r);
      data[o + 1] = clampByte(g);
      data[o + 2] = clampByte(b);
      data[o + 3] = 255;
    }
  }
  return { w: size, h: size, data };
}

mkdirSync(DRAWABLES, { recursive: true });
mkdirSync(SOURCE, { recursive: true });

const cwMap = resizeFit(loadJpg("cloudwing_map.jpg"), 224, 224);
const cwSeaHex = featherMapBorder(cwMap, 12);
writePng("cw_map.png", cwMap, false);

const cwPlane = bleedRgbIntoTransparent(resizeFit(trimAlpha(keyMagenta(loadJpg("cloudwing_plane.jpg")), 0.06), 64, 64, true));
writePng("cw_plane.png", cwPlane, true);

const cwPlaneBank = bleedRgbIntoTransparent(resizeFit(trimAlpha(keyMagenta(loadJpg("cloudwing_plane_bank.jpg")), 0.06), 64, 64, true));
writePng("cw_plane_bank.png", cwPlaneBank, true);

const cwLighthouse = bleedRgbIntoTransparent(resizeFit(trimAlpha(keyMagenta(loadJpg("cloudwing_lighthouse.jpg")), 0.05), 64, 64, true));
writePng("cw_lighthouse.png", cwLighthouse, true);

const noirRoom = resizeFit(loadJpg("noir_room.jpg"), 360, 233);
writePng("noir_room.png", noirRoom, false);

const noirFgFull = keyGreen(loadJpg("noir_fg.jpg"));
const fgLeftRaw = crop(noirFgFull, 0, 0, Math.round(noirFgFull.w * 0.25), noirFgFull.h);
const fgRightRaw = crop(noirFgFull, Math.round(noirFgFull.w * 0.77), Math.round(noirFgFull.h * 0.45), Math.round(noirFgFull.w * 0.23), Math.round(noirFgFull.h * 0.55));
writePng("noir_fg_left.png", bleedRgbIntoTransparent(resizeFit(fgLeftRaw, 64, 140, false)), true);
writePng("noir_fg_right.png", bleedRgbIntoTransparent(resizeFit(fgRightRaw, 64, 96, false)), true);

const noirDet = bleedRgbIntoTransparent(resizeFit(trimAlpha(keyMagenta(loadJpg("noir_detective.jpg")), 0.04), 64, 64, true));
writePng("noir_detective.png", noirDet, true);
writePng("noir_portrait.png", circlePortrait(loadJpg("noir_portrait.jpg"), 64), true);
writePng("noir_sign.png", makeNoirSign(48), true);

const astroSea = resizeFit(loadJpg("astro_sea.jpg"), 224, 224);
const astroSeaHex = featherMapBorder(astroSea, 12);
writePng("astro_sea.png", astroSea, false);

const astroShip = bleedRgbIntoTransparent(resizeFit(trimAlpha(keyMagenta(loadJpg("astro_airship.jpg")), 0.05), 64, 64, true));
writePng("astro_airship.png", astroShip, true);

const astroShrine = resizeFit(loadJpg("astro_shrine.jpg"), 233, 233);
writePng("astro_shrine.png", astroShrine, false);

const dioFloor = resizeFit(loadJpg("diorama_floor.jpg"), 128, 128);
writePng("dio_floor.png", dioFloor, false);

const dioWallRaw = loadJpg("diorama_wall.jpg");
const dioWallCrop = crop(
  dioWallRaw,
  Math.round(dioWallRaw.w * 0.06),
  Math.round(dioWallRaw.h * 0.05),
  Math.round(dioWallRaw.w * 0.88),
  Math.round(dioWallRaw.h * 0.87),
);
let dwR = 0, dwG = 0, dwB = 0, dwN = 0;
for (let x = 0; x < dioWallCrop.w; x++) {
  const o = x * 4;
  dwR += dioWallCrop.data[o]!;
  dwG += dioWallCrop.data[o + 1]!;
  dwB += dioWallCrop.data[o + 2]!;
  dwN++;
}
const wallBgR = Math.round(dwR / dwN);
const wallBgG = Math.round(dwG / dwN);
const wallBgB = Math.round(dwB / dwN);
writePng("dio_wall.png", featherWallEdges(resizeFit(dioWallCrop, 128, 96, false)), true);

const dioHero = bleedRgbIntoTransparent(resizeFit(trimAlpha(keyMagenta(loadJpg("diorama_hero.jpg")), 0.04), 64, 64, true));
writePng("dio_hero.png", dioHero, true);

writePng("glow_warm.png", makeRadialGlow(64, 255, 192, 86, 205, 2.2), true);
writePng("glow_cyan.png", makeRadialGlow(64, 88, 204, 255, 210, 2.1), true);
writePng("glow_sun.png", makeRadialGlow(64, 255, 232, 168, 225, 2.5), true);
writePng("sunbeam.png", makeSunbeam(64, 128), true);
writePng("orrery_ring.png", makeOrreryRing(64, 255, 210, 102, 8), true);
writePng("rune_burst.png", makeOrreryRing(64, 112, 220, 255, 6), true);
writePng("cloud_shadow.png", makeAlphaShadow(64, 64, 14, 30, 56, 98), true);
writePng("contact_shadow.png", makeAlphaShadow(64, 32, 10, 14, 26, 146), true);
writePng("lantern_mask.png", makeLanternMask(116, 12, 18, 40, 192), true);
writePng("sky_ring.png", makeSkyRing(64), true);
writePng("vignette_arch.png", makeVignetteArch(116), true);
writePng("icon.png", makeLauncherIcon(), true);

writePng("sky_cloudwing.png", makeSkyGradient([
  [0.0, 26, 102, 192],
  [0.45, 76, 166, 232],
  [0.78, 182, 224, 245],
  [1.0, 255, 226, 174],
]), false);

writePng("sky_astrolabe.png", makeSkyGradient([
  [0.0, 22, 34, 78],
  [0.45, 66, 72, 134],
  [0.78, 186, 124, 132],
  [1.0, 255, 196, 126],
]), false);

writePng("sky_candlekeep.png", makeSkyGradient([
  [0.0, Math.max(4, wallBgR - 6), Math.max(6, wallBgG - 6), Math.max(8, wallBgB - 6)],
  [0.45, wallBgR, wallBgG, wallBgB],
  [0.85, Math.min(255, wallBgR + 8), Math.min(255, wallBgG + 8), Math.min(255, wallBgB + 10)],
  [1.0, Math.max(4, wallBgR - 4), Math.max(6, wallBgG - 4), Math.max(8, wallBgB - 4)],
]), false);

const drawablesXml = `<drawables>
    <bitmap id="LauncherIcon" filename="icon.png"/>
    <bitmap id="CwMap" filename="cw_map.png" automaticPalette="false"/>
    <bitmap id="CwMapFine" filename="cw_map_fine.png" automaticPalette="false"/>
    <bitmap id="CwPlane" filename="cw_plane.png" automaticPalette="false"/>
    <bitmap id="CwPlaneBank" filename="cw_plane_bank.png" automaticPalette="false"/>
    <bitmap id="CwLighthouse" filename="cw_lighthouse.png" automaticPalette="false"/>
    <bitmap id="NoirRoom" filename="noir_room.png" automaticPalette="false"/>
    <bitmap id="NoirFgLeft" filename="noir_fg_left.png" automaticPalette="false"/>
    <bitmap id="NoirFgRight" filename="noir_fg_right.png" automaticPalette="false"/>
    <bitmap id="NoirDetective" filename="noir_detective.png" automaticPalette="false"/>
    <bitmap id="NoirPortrait" filename="noir_portrait.png" automaticPalette="false"/>
    <bitmap id="NoirSign" filename="noir_sign.png" automaticPalette="false"/>
    <bitmap id="AstroSea" filename="astro_sea.png" automaticPalette="false"/>
    <bitmap id="AstroSeaFine" filename="astro_sea_fine.png" automaticPalette="false"/>
    <bitmap id="AstroAirship" filename="astro_airship.png" automaticPalette="false"/>
    <bitmap id="AstroShrine" filename="astro_shrine.png" automaticPalette="false"/>
    <bitmap id="DioFloor" filename="dio_floor.png" automaticPalette="false"/>
    <bitmap id="DioWall" filename="dio_wall.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="DioHero" filename="dio_hero.png" automaticPalette="false"/>
    <bitmap id="GlowWarm" filename="glow_warm.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="GlowCyan" filename="glow_cyan.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="GlowSun" filename="glow_sun.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="Sunbeam" filename="sunbeam.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="OrreryRing" filename="orrery_ring.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="RuneBurst" filename="rune_burst.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="CloudShadow" filename="cloud_shadow.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="ContactShadow" filename="contact_shadow.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="LanternMask" filename="lantern_mask.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="SkyRing" filename="sky_ring.png" automaticPalette="false"/>
    <bitmap id="VignetteArch" filename="vignette_arch.png" automaticPalette="false" packingFormat="png"/>
    <bitmap id="SkyCloudwing" filename="sky_cloudwing.png" automaticPalette="false"/>
    <bitmap id="SkyAstrolabe" filename="sky_astrolabe.png" automaticPalette="false"/>
    <bitmap id="SkyCandlekeep" filename="sky_candlekeep.png" automaticPalette="false"/>
</drawables>
`;
writeFileSync(join(DRAWABLES, "drawables.xml"), drawablesXml);

const paletteMc = `const CW_SEA_COLOR = 0x${cwSeaHex.toString(16).padStart(6, "0").toUpperCase()};
const ASTRO_SEA_COLOR = 0x${astroSeaHex.toString(16).padStart(6, "0").toUpperCase()};
`;
writeFileSync(join(SOURCE, "Palette.mc"), paletteMc);

console.log(`Baked MJ Mirage assets: CW_SEA=0x${cwSeaHex.toString(16).padStart(6, "0")} ASTRO_SEA=0x${astroSeaHex.toString(16).padStart(6, "0")}`);
