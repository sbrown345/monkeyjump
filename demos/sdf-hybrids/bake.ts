import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const ROOT = import.meta.dir;
const RES = join(ROOT, "resources");
const SRC = join(ROOT, "source");
mkdirSync(RES, { recursive: true });
mkdirSync(SRC, { recursive: true });

const N = 466;
const STRIP_H = 78;

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[i] = c >>> 0;
}
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
function encodeRgbPng(width: number, height: number, rgb: Uint8Array): Uint8Array {
  const rowBytes = width * 3;
  const raw = new Uint8Array((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (rowBytes + 1)] = 0;
    raw.set(rgb.subarray(y * rowBytes, (y + 1) * rowBytes), y * (rowBytes + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const idat = deflateSync(raw, { level: 6 });
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = pngChunk("IHDR", ihdr);
  const c2 = pngChunk("IDAT", idat);
  const c3 = pngChunk("IEND", new Uint8Array(0));
  const out = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  let off = 0;
  for (const part of [sig, c1, c2, c3]) {
    out.set(part, off);
    off += part.length;
  }
  return out;
}

const indexRgb = new Uint8Array(256 * 3);
const keyHex: string[] = [];
for (let v = 0; v < 256; v++) {
  const r = Math.floor(((v >> 5) * 255) / 7);
  const g = Math.floor((((v >> 2) & 7) * 255) / 7);
  const b = (v & 3) * 85;
  indexRgb[v * 3] = r;
  indexRgb[v * 3 + 1] = g;
  indexRgb[v * 3 + 2] = b;
  keyHex.push(
    r.toString(16).padStart(2, "0") +
      g.toString(16).padStart(2, "0") +
      b.toString(16).padStart(2, "0"),
  );
}
const paletteXml =
  '<palette disableTransparency="true">' +
  keyHex.map((h) => `<color>${h}</color>`).join("") +
  "</palette>";

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
function smin(a: number, b: number, k: number): number {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b * (1 - h) + a * h - k * h * (1 - h);
}
function sdCircle(px: number, py: number, r: number): number {
  return Math.hypot(px, py) - r;
}
function sdBox2(px: number, py: number, bx: number, by: number): number {
  const qx = Math.abs(px) - bx;
  const qy = Math.abs(py) - by;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
}
function sdRoundedBox(px: number, py: number, bx: number, by: number, r: number): number {
  return sdBox2(px, py, bx - r, by - r) - r;
}
function sdSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const pax = px - ax, pay = py - ay;
  const bax = bx - ax, bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h);
}
function sdArc(px: number, py: number, dirAng: number, halfSpan: number, ra: number, rb: number): number {
  const ca = Math.cos(-dirAng), sa = Math.sin(-dirAng);
  const rx = px * ca - py * sa;
  const ry = px * sa + py * ca;
  const scA = Math.sin(halfSpan), scB = Math.cos(halfSpan);
  const x = Math.abs(ry);
  const y = rx;
  const d = scB * x > scA * y
    ? Math.hypot(x - ra * scA, y - ra * scB)
    : Math.abs(Math.hypot(x, y) - ra);
  return d - rb;
}
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
function indexedToRgb(idxArr: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const k = idxArr[i] * 3;
    out[i * 3] = indexRgb[k];
    out[i * 3 + 1] = indexRgb[k + 1];
    out[i * 3 + 2] = indexRgb[k + 2];
  }
  return out;
}

const DW = 80, DH = 120;
const STROKE = 6.8;

function sdDigit(d: number, px: number, py: number): number {

  const w = 23, h = 41, r = 18;
  switch (d) {
    case 0:
      return Math.abs(sdRoundedBox(px, py, w, h, r)) - STROKE;
    case 1: {
      const stem = sdSegment(px, py, 4, -h + 2, 4, h - 2) - STROKE;
      const serif = sdSegment(px, py, -14, -h + 16, 4, -h + 2) - STROKE;
      const foot = sdSegment(px, py, -14, h - 2, 20, h - 2) - STROKE * 0.85;
      return smin(smin(stem, serif, 4), foot, 4);
    }
    case 2: {
      const topArc = sdArc(px, py + 19, -Math.PI * 0.45, 1.65, 21, STROKE);
      const diag = sdSegment(px, py, 19, -11, -21, h - 2) - STROKE;
      const base = sdSegment(px, py, -21, h - 2, 22, h - 2) - STROKE;
      return smin(smin(topArc, diag, 4), base, 4);
    }
    case 3: {
      const top = sdArc(px, py + 20, -0.38, 2.08, 21, STROKE);
      const bot = sdArc(px, py - 20, 0.38, 2.08, 22, STROKE);
      return smin(top, bot, 4);
    }
    case 4: {
      const stem = sdSegment(px, py, 12, -h + 2, 12, h - 2) - STROKE;
      const diag = sdSegment(px, py, 12, -h + 2, -23, 12) - STROKE;
      const bar = sdSegment(px, py, -23, 12, 24, 12) - STROKE;
      return smin(smin(stem, diag, 4), bar, 4);
    }
    case 5: {
      const top = sdSegment(px, py, -19, -h + 2, 20, -h + 2) - STROKE;
      const left = sdSegment(px, py, -19, -h + 2, -19, -4) - STROKE;
      const bot = sdArc(px + 2, py - 18, 0.08, 2.02, 22, STROKE);
      return smin(smin(top, left, 4), bot, 5);
    }
    case 6: {
      const botLoop = Math.abs(sdCircle(px, py - 19, 21)) - STROKE;
      const leftStem = sdSegment(px, py, -21, -18, -21, 19) - STROKE;
      const topArc = sdArc(px, py + 18, -Math.PI * 0.62, 1.18, 21, STROKE);
      return smin(botLoop, smin(leftStem, topArc, 3), 4);
    }
    case 7: {
      const top = sdSegment(px, py, -23, -h + 2, 23, -h + 2) - STROKE;
      const diag = sdSegment(px, py, 23, -h + 2, -8, h - 2) - STROKE;
      return smin(top, diag, 4);
    }
    case 8: {
      const top = Math.abs(sdCircle(px, py + 20, 19.5)) - STROKE;
      const bot = Math.abs(sdCircle(px, py - 20, 21.5)) - STROKE;
      return smin(top, bot, 5);
    }
    default: {
      const topLoop = Math.abs(sdCircle(px, py + 19, 21)) - STROKE;
      const rightStem = sdSegment(px, py, 21, -19, 21, 18) - STROKE;
      const botArc = sdArc(px, py - 18, Math.PI * 0.38, 1.18, 21, STROKE);
      return smin(topLoop, smin(rightStem, botArc, 3), 4);
    }
  }
}

const digitFields: Float32Array[] = [];
for (let d = 0; d < 10; d++) {
  const f = new Float32Array(DW * DH);
  for (let y = 0; y < DH; y++) {
    const py = y - DH / 2;
    for (let x = 0; x < DW; x++) {
      f[y * DW + x] = sdDigit(d, x - DW / 2, py);
    }
  }
  digitFields.push(f);
}

const digitMorphIdx: Uint8Array[] = [];
function bakeMorphPair(fA: Float32Array, fB: Float32Array): Uint8Array {
  const out = new Uint8Array(DW * DH);
  for (let i = 0; i < DW * DH; i++) {
    const dA = fA[i], dB = fB[i];
    if (dA <= 0 && dB <= 0) {
      out[i] = 127;
    } else if (dA > 0 && dB > 0) {
      out[i] = 0;
    } else if (dA <= 0 && dB > 0) {
      const u = -dA / (dB - dA);
      out[i] = 1 + clamp(Math.floor(u * 125.999), 0, 125);
    } else {
      const u = dA / (dA - dB);
      out[i] = 128 + clamp(Math.floor(u * 126.999), 0, 126);
    }
  }
  return out;
}
for (let d = 0; d < 10; d++) {
  digitMorphIdx.push(bakeMorphPair(digitFields[d], digitFields[(d + 1) % 10]));
}

digitMorphIdx.push(bakeMorphPair(digitFields[5], digitFields[0]));

const dialRgb = new Uint8Array(N * N * 3);
for (let y = 0; y < N; y++) {
  const py = y - 233;
  for (let x = 0; x < N; x++) {
    const px = x - 233;
    const r = Math.hypot(px, py);
    const ang = Math.atan2(py, px);
    const grain = (hash2(x, y) - 0.5) * 6;
    const brush = Math.sin(r * 0.55) * 3;
    let s = 14 + clamp(1 - r / 245, 0, 1) * 18 + brush + grain;

    const minSec = (((ang + Math.PI / 60) % (Math.PI / 30)) + Math.PI / 30) % (Math.PI / 30) - Math.PI / 60;
    const hrSec = (((ang + Math.PI / 12) % (Math.PI / 6)) + Math.PI / 6) % (Math.PI / 6) - Math.PI / 12;
    const onHr = r > 192 && r < 220 && Math.abs(hrSec) * r < 2.5;
    const onMin = r > 206 && r < 220 && Math.abs(minSec) * r < 1.2;
    const ring = Math.exp(-Math.pow((r - 186) / 1.8, 2));
    s += ring * 14;
    if (onHr) s += 55;
    else if (onMin) s += 20;
    const off = (y * N + x) * 3;
    dialRgb[off] = clamp(Math.round(s * 0.72), 0, 255);
    dialRgb[off + 1] = clamp(Math.round(s * 0.92), 0, 255);
    dialRgb[off + 2] = clamp(Math.round(s * 1.28), 0, 255);
  }
}

function sdSculpt(px: number, py: number): number {

  let lobes = 1e9;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    lobes = smin(lobes, sdCircle(px - Math.cos(a) * 66, py - Math.sin(a) * 66, 54), 26);
  }
  let sats = 1e9;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    sats = Math.min(sats, sdCircle(px - Math.cos(a) * 142, py - Math.sin(a) * 142, 26));
  }
  let d = smin(lobes, sats, 28);
  const centerHole = sdCircle(px, py, 34);
  d = Math.max(d, -centerHole);
  const outerBezel = Math.abs(Math.hypot(px, py) - 196) - 10;
  return Math.min(d, outerBezel);
}

const bevelIdx = new Uint8Array(N * N);
for (let y = 0; y < N; y++) {
  const py = y - 233;
  for (let x = 0; x < N; x++) {
    const px = x - 233;
    const d = sdSculpt(px, py);
    const gx = sdSculpt(px + 1, py) - sdSculpt(px - 1, py);
    const gy = sdSculpt(px, py + 1) - sdSculpt(px, py - 1);
    const ang = ((Math.round((Math.atan2(gy, gx) * 8) / Math.PI) % 16) + 16) % 16;

    const distBin = clamp(Math.floor((d + 16) / 2.0), 0, 15);
    bevelIdx[y * N + x] = distBin * 16 + ang;
  }
}

function sdBox3(px: number, py: number, pz: number, bx: number, by: number, bz: number): number {
  const qx = Math.abs(px) - bx;
  const qy = Math.abs(py) - by;
  const qz = Math.abs(pz) - bz;
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) +
    Math.min(Math.max(qx, Math.max(qy, qz)), 0)
  );
}
function sdCyl(px: number, py: number, pz: number, r: number, h: number): number {
  const dx = Math.hypot(px, pz) - r;
  const dy = Math.abs(py) - h;
  return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
}

interface Hit3 {
  d: number;
  mat: number;
}
function map3d(px: number, py: number, pz: number): Hit3 {

  let d = py;
  let mat = 0;

  const dais1 = sdCyl(px, py - 0.22, pz, 2.05, 0.22);
  const dais2 = sdCyl(px, py - 0.56, pz, 1.35, 0.18);
  const pedestal = sdCyl(px, py - 0.92, pz, 0.55, 0.24);
  const dDais = Math.min(dais1, dais2, pedestal);
  if (dDais < d) { d = dDais; mat = 1; }

  const cy = py - 1.95;
  const dCrys = (Math.abs(px) + Math.abs(cy) * 0.72 + Math.abs(pz) - 0.58) * 0.577;
  if (dCrys < d) { d = dCrys; mat = 3; }

  const ax = Math.abs(px) - 2.55;
  const az = Math.abs(pz) - 2.25;
  const shaft = sdCyl(ax, py - 1.8, az, 0.42, 1.8);
  const base = sdBox3(ax, py - 0.16, az, 0.56, 0.16, 0.56) - 0.04;
  const cap = sdBox3(ax, py - 3.6, az, 0.58, 0.16, 0.58) - 0.04;
  const dPil = Math.min(shaft, base, cap);
  if (dPil < d) { d = dPil; mat = 2; }

  const rr = Math.hypot(px, pz);
  let wall = Math.max(Math.abs(rr - 5.3) - 0.35, py - 3.2);
  wall = Math.max(wall, pz - 1.4);

  const arch = Math.min(
    sdBox3(px, py - 0.95, pz + 5.3, 1.05, 0.95, 1.2),
    Math.hypot(px, py - 1.9) - 1.05,
  );
  wall = Math.max(wall, -arch);
  if (wall < d) { d = wall; mat = 1; }

  return { d, mat };
}

function normal3d(px: number, py: number, pz: number): [number, number, number] {
  const e = 0.004;
  const nx = map3d(px + e, py, pz).d - map3d(px - e, py, pz).d;
  const ny = map3d(px, py + e, pz).d - map3d(px, py - e, pz).d;
  const nz = map3d(px, py, pz + e).d - map3d(px, py, pz - e).d;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function softShadow3d(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number {
  let res = 1.0;
  let t = 0.12;
  for (let i = 0; i < 20; i++) {
    const h = map3d(ox + dx * t, oy + dy * t, oz + dz * t).d;
    if (h < 0.005) return 0.15;
    res = Math.min(res, (6.0 * h) / t);
    t += clamp(h, 0.06, 0.7);
    if (t > 9.0) break;
  }
  return clamp(res, 0.15, 1.0);
}

const scene3dRgb = new Uint8Array(N * N * 3);
const field3dIdx = new Uint8Array(N * N);

const camPos = [0.0, 4.9, 8.1];
const lookAt = [0.0, 0.85, -0.3];
let fX = lookAt[0] - camPos[0], fY = lookAt[1] - camPos[1], fZ = lookAt[2] - camPos[2];
const fLen = Math.hypot(fX, fY, fZ);
fX /= fLen; fY /= fLen; fZ /= fLen;

let rX = -fZ, rY = 0, rZ = fX;
const rLen = Math.hypot(rX, rZ);
rX /= rLen; rZ /= rLen;

const uX = rY * fZ - rZ * fY;
const uY = rZ * fX - rX * fZ;
const uZ = rX * fY - rY * fX;

const lLen = Math.hypot(0.65, 0.82, 0.45);
const lX = 0.65 / lLen, lY = 0.82 / lLen, lZ = 0.45 / lLen;

for (let y = 0; y < N; y++) {
  const sy = (233 - y) / 233;
  for (let x = 0; x < N; x++) {
    const sx = (x - 233) / 233;
    const dx0 = fX * 1.48 + rX * sx + uX * sy;
    const dy0 = fY * 1.48 + rY * sx + uY * sy;
    const dz0 = fZ * 1.48 + rZ * sx + uZ * sy;
    const dl = Math.hypot(dx0, dy0, dz0);
    const dx = dx0 / dl, dy = dy0 / dl, dz = dz0 / dl;

    let t = 0.2;
    let hitMat = -1;
    for (let s = 0; s < 56; s++) {
      const h = map3d(camPos[0] + dx * t, camPos[1] + dy * t, camPos[2] + dz * t);
      if (h.d < 0.008) {
        hitMat = h.mat;
        break;
      }
      t += h.d;
      if (t > 20.0) break;
    }

    const off = (y * N + x) * 3;
    if (hitMat < 0) {

      const sky = clamp(sy * 0.5 + 0.5, 0, 1);
      scene3dRgb[off] = Math.round(8 + sky * 12);
      scene3dRgb[off + 1] = Math.round(14 + sky * 22);
      scene3dRgb[off + 2] = Math.round(30 + sky * 42);
      field3dIdx[y * N + x] = 255;
      continue;
    }

    const hx = camPos[0] + dx * t;
    const hy = camPos[1] + dy * t;
    const hz = camPos[2] + dz * t;
    const [nx, ny, nz] = normal3d(hx, hy, hz);
    const diff = Math.max(0, nx * lX + ny * lY + nz * lZ);
    const sh = diff > 0.02 ? softShadow3d(hx + nx * 0.02, hy + ny * 0.02, hz + nz * 0.02, lX, lY, lZ) : 0.2;

    const ao = clamp(0.5 + 0.5 * (map3d(hx + nx * 0.35, hy + ny * 0.35, hz + nz * 0.35).d / 0.35), 0.35, 1.0);

    let cr = 0.38, cg = 0.42, cb = 0.50;
    if (hitMat === 0) {
      const rr = Math.hypot(hx, hz);
      const checker = (Math.floor(hx * 1.1) + Math.floor(hz * 1.1)) & 1;
      const ring = Math.abs((rr % 1.3) - 0.65) < 0.04 ? 0.12 : 0;
      cr = (checker ? 0.24 : 0.29) + ring;
      cg = (checker ? 0.28 : 0.34) + ring;
      cb = (checker ? 0.38 : 0.45) + ring;
    } else if (hitMat === 1) {
      cr = 0.44; cg = 0.43; cb = 0.48;
    } else if (hitMat === 2) {
      cr = 0.52; cg = 0.50; cb = 0.52;
    } else {
      cr = 0.32; cg = 0.85; cb = 1.0;
    }

    const lit = (0.24 * ao + 0.86 * diff * sh);
    const fog = clamp(Math.exp(-Math.max(0, t - 7.0) * 0.085), 0.15, 1.0);
    const em = hitMat === 3 ? 0.45 : 0;
    scene3dRgb[off] = clamp(Math.round((cr * lit + em * 0.3) * fog * 255 + 10 * (1 - fog)), 0, 255);
    scene3dRgb[off + 1] = clamp(Math.round((cg * lit + em * 0.8) * fog * 255 + 16 * (1 - fog)), 0, 255);
    scene3dRgb[off + 2] = clamp(Math.round((cb * lit + em) * fog * 255 + 34 * (1 - fog)), 0, 255);

    const dist3 = Math.hypot(hx, hy - 1.85, hz);
    field3dIdx[y * N + x] = clamp(Math.round((dist3 / 7.8) * 250), 0, 254);
  }
}

function sdArena(px: number, py: number): number {

  const outer = 200 - Math.hypot(px, py);
  const ax = Math.abs(px), ay = Math.abs(py);
  const pillar = Math.hypot(ax - 88, ay - 88) - 34;

  const arcTop = sdArc(px, py, -Math.PI / 2, 0.42, 134, 11);
  const arcBot = sdArc(px, py, Math.PI / 2, 0.42, 134, 11);
  return Math.min(outer, pillar, arcTop, arcBot);
}

const arenaRgb = new Uint8Array(N * N * 3);
for (let y = 0; y < N; y++) {
  const py = y - 233;
  for (let x = 0; x < N; x++) {
    const px = x - 233;
    const d = sdArena(px, py);
    const grain = (hash2(x, y) - 0.5) * 8;
    const off = (y * N + x) * 3;
    if (d > 0) {

      const tile = (Math.floor((x + 12) / 36) + Math.floor((y + 12) / 36)) & 1;
      const joint = (x + 12) % 36 < 2 || (y + 12) % 36 < 2 ? -10 : 0;
      const ao = clamp(d / 28, 0.35, 1.0);
      const base = (tile ? 36 : 42) * ao + joint + grain;
      arenaRgb[off] = clamp(Math.round(base * 0.82), 0, 255);
      arenaRgb[off + 1] = clamp(Math.round(base * 0.94), 0, 255);
      arenaRgb[off + 2] = clamp(Math.round(base * 1.18), 0, 255);
    } else {

      const gx = sdArena(px + 2, py) - sdArena(px - 2, py);
      const gy = sdArena(px, py + 2) - sdArena(px, py - 2);
      const gl = Math.hypot(gx, gy) || 1;
      const lit = clamp(0.5 + 0.45 * ((-gx * 0.7 - gy * 0.7) / gl), 0.15, 1.0);
      const rim = Math.exp(-Math.pow(d / 5.5, 2)) * 34;
      const base = 26 + lit * 48 + rim + grain;
      arenaRgb[off] = clamp(Math.round(base * 0.78), 0, 255);
      arenaRgb[off + 1] = clamp(Math.round(base * 0.88), 0, 255);
      arenaRgb[off + 2] = clamp(Math.round(base * 1.08), 0, 255);
    }
  }
}

const GRID = 64;
const sdfHexParts: string[] = [];
for (let gy = 0; gy < GRID; gy++) {
  const py = ((gy + 0.5) * N) / GRID - 233;
  for (let gx = 0; gx < GRID; gx++) {
    const px = ((gx + 0.5) * N) / GRID - 233;
    const d = sdArena(px, py);
    const b = clamp(Math.round(d * 0.75 + 128), 0, 255);
    sdfHexParts.push(b.toString(16).padStart(2, "0"));
  }
}
const arenaSdfHex = sdfHexParts.join("");

const OW = 64;
const orbRgb = new Uint8Array(OW * OW * 3);
for (let y = 0; y < OW; y++) {
  const py = (y - OW / 2 + 0.5) / (OW / 2);
  for (let x = 0; x < OW; x++) {
    const px = (x - OW / 2 + 0.5) / (OW / 2);
    const r = Math.hypot(px, py);
    const diamond = Math.abs(px) * 1.25 + Math.abs(py) * 0.85;
    const glow = Math.exp(-r * r * 5.2);
    const core = clamp(1 - diamond * 1.8, 0, 1);
    const flare = Math.exp(-Math.abs(px) * 14) * Math.exp(-r * 2.2) + Math.exp(-Math.abs(py) * 14) * Math.exp(-r * 2.2);
    const off = (y * OW + x) * 3;
    orbRgb[off] = clamp(Math.round((glow * 180 + core * 255 + flare * 160)), 0, 255);
    orbRgb[off + 1] = clamp(Math.round((glow * 90 + core * 245 + flare * 210)), 0, 255);
    orbRgb[off + 2] = clamp(Math.round((glow * 255 + core * 255 + flare * 255)), 0, 255);
  }
}
writeFileSync(join(RES, "Orb.png"), encodeRgbPng(OW, OW, orbRgb));

const iconW = 65;
const iconRgb = new Uint8Array(iconW * iconW * 3);
for (let y = 0; y < iconW; y++) {
  const sy = Math.floor((y * N) / iconW);
  for (let x = 0; x < iconW; x++) {
    const sx = Math.floor((x * N) / iconW);
    const so = (sy * N + sx) * 3;
    const f = field3dIdx[sy * N + sx];
    const wave = Math.abs(f - 110) < 14 ? (14 - Math.abs(f - 110)) / 14 : 0;
    const off = (y * iconW + x) * 3;
    iconRgb[off] = clamp(Math.round(scene3dRgb[so] + wave * 120), 0, 255);
    iconRgb[off + 1] = clamp(Math.round(scene3dRgb[so + 1] + wave * 220), 0, 255);
    iconRgb[off + 2] = clamp(Math.round(scene3dRgb[so + 2] + wave * 255), 0, 255);
  }
}
writeFileSync(join(RES, "Icon.png"), encodeRgbPng(iconW, iconW, iconRgb));

const xml: string[] = [
  "<resources>",
  '  <string id="AppName">SDF Hybrids</string>',
  '  <string id="AppNameDebug">SDF Hybrids Debug</string>',
  "  <drawables>",
  '    <bitmap id="LauncherIcon" filename="Icon.png" automaticPalette="true"/>',
  '    <bitmap id="Orb" filename="Orb.png" automaticPalette="false"/>',
];

const mc: string[] = [
  "import Toybox.Lang;",
  "",
  "const KEYS = [" + keyHex.map((h) => "0x" + h).join(", ") + "] as Array<Number>;",
];

const digitIds: string[] = [];
for (let d = 0; d < 11; d++) {
  const name = d < 10 ? `Digit${d}` : "Digit5to0";
  digitIds.push(`Rez.Drawables.${name}`);
  writeFileSync(join(RES, `${name}.png`), encodeRgbPng(DW, DH, indexedToRgb(digitMorphIdx[d], DW, DH)));
  xml.push(`    <bitmap id="${name}" filename="${name}.png" dithering="none">${paletteXml}</bitmap>`);
}
mc.push(`const DIGIT_IDS = [${digitIds.join(", ")}] as Array<ResourceId>;`);

function writeStrips(prefix: string, rgbFull: Uint8Array, isPaletted: boolean) {
  const ids: string[] = [];
  for (let y0 = 0; y0 < N; y0 += STRIP_H) {
    const h = Math.min(STRIP_H, N - y0);
    const name = `${prefix}${y0}`;
    ids.push(`Rez.Drawables.${name}`);
    const slice = rgbFull.subarray(y0 * N * 3, (y0 + h) * N * 3);
    writeFileSync(join(RES, `${name}.png`), encodeRgbPng(N, h, slice));
    if (isPaletted) {
      xml.push(`    <bitmap id="${name}" filename="${name}.png" dithering="none">${paletteXml}</bitmap>`);
    } else {
      xml.push(`    <bitmap id="${name}" filename="${name}.png" automaticPalette="false"/>`);
    }
  }
  mc.push(`const ${prefix.toUpperCase()}_IDS = [${ids.join(", ")}] as Array<ResourceId>;`);
}

writeStrips("Dial", dialRgb, false);
writeStrips("Bevel", indexedToRgb(bevelIdx, N, N), true);
writeStrips("Scene3d", scene3dRgb, false);
writeStrips("Field3d", indexedToRgb(field3dIdx, N, N), true);
writeStrips("Arena", arenaRgb, false);

const hexChunks: string[] = [];
for (let i = 0; i < arenaSdfHex.length; i += 1024) {
  hexChunks.push(`"${arenaSdfHex.slice(i, i + 1024)}"`);
}
mc.push(`const ARENA_SDF_HEX = [${hexChunks.join(", ")}] as Array<String>;`);

xml.push("  </drawables>", "</resources>");
writeFileSync(join(RES, "art.xml"), xml.join("\n") + "\n");
writeFileSync(join(SRC, "Art.mc"), mc.join("\n") + "\n");

console.log("Baked all 5 SDF Hybrid assets into", RES);
