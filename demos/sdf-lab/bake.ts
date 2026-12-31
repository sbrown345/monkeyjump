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
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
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

function sdBox(px: number, py: number, bx: number, by: number): number {
  const qx = Math.abs(px) - bx;
  const qy = Math.abs(py) - by;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
}

function sdRoundedBox(px: number, py: number, bx: number, by: number, r: number): number {
  return sdBox(px, py, bx - r, by - r) - r;
}

function sdSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const pax = px - ax, pay = py - ay;
  const bax = bx - ax, bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function sdStar(px: number, py: number, r: number, n: number, m: number): number {

  const an = Math.PI / n;
  const en = Math.PI / m;
  const acsX = Math.cos(an), acsY = Math.sin(an);
  const ecsX = Math.cos(en), ecsY = Math.sin(en);
  const bn = (((Math.atan2(px, py) % (2 * an)) + 2 * an) % (2 * an)) - an;
  let rx = Math.hypot(px, py) * Math.cos(bn);
  let ry = Math.hypot(px, py) * Math.abs(Math.sin(bn));
  rx -= r * acsX;
  ry -= r * acsY;
  const k = clamp(-(rx * ecsX + ry * ecsY), 0, (r * acsY) / ecsY);
  rx += ecsX * k;
  ry += ecsY * k;
  return Math.hypot(rx, ry) * Math.sign(rx);
}

function sdHexagon(px: number, py: number, r: number): number {
  const kx = -0.866025404, ky = 0.5, kz = 0.577350269;
  let x = Math.abs(px), y = Math.abs(py);
  const d = 2 * Math.min(kx * x + ky * y, 0);
  x -= d * kx;
  y -= d * ky;
  x -= clamp(x, -kz * r, kz * r);
  y -= r;
  return Math.hypot(x, y) * Math.sign(y);
}

function sdArc(px: number, py: number, scA: number, scB: number, ra: number, rb: number): number {

  const x = Math.abs(px);
  const y = py;
  const d = scB * x > scA * y
    ? Math.hypot(x - ra * scA, y - ra * scB)
    : Math.abs(Math.hypot(x, y) - ra);
  return d - rb;
}

const neonIdx = new Uint8Array(N * N);
for (let y = 0; y < N; y++) {
  const py = y - 233;
  for (let x = 0; x < N; x++) {
    const px = x - 233;
    const star = sdStar(px, py, 108, 5, 2.55) - 10;
    let orbs = 1e9;
    for (let i = 0; i < 3; i++) {
      const ang = (i * 2 * Math.PI) / 3 - Math.PI / 2;
      const dOrb = sdCircle(px - Math.cos(ang) * 140, py - Math.sin(ang) * 140, 26);
      orbs = Math.min(orbs, dOrb);
    }
    let d = smin(star, orbs, 32);

    const portal = sdCircle(px, py, 34);
    d = Math.max(d, -portal);

    const outerRing = Math.abs(Math.hypot(px, py) - 204) - 5;
    d = Math.min(d, outerRing);

    neonIdx[y * N + x] = clamp(Math.round(d + 64), 0, 255);
  }
}

const morphIdx = new Uint8Array(N * N);
for (let y = 0; y < N; y++) {
  const py = y - 233;
  for (let x = 0; x < N; x++) {
    const px = x - 233;

    const dStar = sdStar(px, py, 148, 6, 2.8) - 8;
    const dHoleA = sdCircle(px, py, 34);
    const dA = Math.max(dStar, -dHoleA);

    const moonMain = sdCircle(px + 20, py, 134);
    const moonCut = sdCircle(px - 42, py + 12, 110);
    const crescent = Math.max(moonMain, -moonCut);
    const sat = sdCircle(px - 98, py + 24, 34);
    const tiny = sdCircle(px - 62, py - 92, 18);

    const dB = smin(crescent, Math.min(sat, tiny), 20);

    let idx: number;
    if (dA <= 0 && dB <= 0) {
      idx = 127;
    } else if (dA > 0 && dB > 0) {
      idx = 0;
    } else if (dA <= 0 && dB > 0) {
      const u = -dA / (dB - dA);
      idx = 1 + clamp(Math.floor(u * 125.999), 0, 125);
    } else {
      const u = dA / (dA - dB);
      idx = 128 + clamp(Math.floor(u * 126.999), 0, 126);
    }
    morphIdx[y * N + x] = idx;
  }
}

const stoneRgb = new Uint8Array(N * N * 3);
const bloomIdx = new Uint8Array(N * N);

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

for (let y = 0; y < N; y++) {
  const py = y - 233;
  for (let x = 0; x < N; x++) {
    const px = x - 233;
    const r = Math.hypot(px, py);
    const ang = Math.atan2(py, px);

    const grain = (hash2(x, y) - 0.5) * 10;
    const brush = Math.sin(r * 0.45) * 4 + Math.cos(ang * 12) * 2.5;
    const radialGrad = clamp(1 - r / 260, 0, 1);
    let shade = 22 + radialGrad * 24 + brush + grain;

    const groove1 = Math.exp(-Math.pow((r - 178) / 2.2, 2));
    const groove2 = Math.exp(-Math.pow((r - 118) / 2.2, 2));

    const sector = (((ang + Math.PI / 12) % (Math.PI / 6)) + Math.PI / 6) % (Math.PI / 6) - Math.PI / 12;
    const tickDist = Math.abs(sector) * r;
    const onTick = r > 184 && r < 214 && tickDist < 2.4;
    shade -= (groove1 + groove2) * 12;
    if (onTick) shade += 28;

    const rr = clamp(Math.round(shade * 0.85), 0, 255);
    const gg = clamp(Math.round(shade * 0.96), 0, 255);
    const bb = clamp(Math.round(shade * 1.25), 0, 255);
    const off = (y * N + x) * 3;
    stoneRgb[off] = rr;
    stoneRgb[off + 1] = gg;
    stoneRgb[off + 2] = bb;

    const c30 = Math.cos(Math.PI / 6), s30 = Math.sin(Math.PI / 6);
    const rx = px * c30 - py * s30;
    const ry = px * s30 + py * c30;
    const hex1 = Math.abs(sdHexagon(px, py, 108)) - 3.5;
    const hex2 = Math.abs(sdHexagon(rx, ry, 108)) - 3.5;
    const ring1 = Math.abs(r - 154) - 4.0;
    const ring2 = Math.abs(r - 64) - 3.5;
    const core = sdCircle(px, py, 20);

    const rayH = sdSegment(px, py, -186, 0, 186, 0) - 2.5;
    const rayV = sdSegment(px, py, 0, -186, 0, 186) - 2.5;
    const rays = Math.max(Math.min(rayH, rayV), -(r - 64));

    const arcTop = sdArc(px, py, Math.sin(0.65), Math.cos(0.65), 184, 4.5);
    const arcBot = sdArc(px, -py, Math.sin(0.65), Math.cos(0.65), 184, 4.5);

    const d = Math.min(hex1, hex2, ring1, ring2, core, rays, arcTop, arcBot);

    bloomIdx[y * N + x] = clamp(Math.round(Math.max(0, d) * 2.2), 0, 255);
  }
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

const iconW = 65;
const iconRgb = new Uint8Array(iconW * iconW * 3);
for (let y = 0; y < iconW; y++) {
  const sy = Math.floor((y * N) / iconW);
  for (let x = 0; x < iconW; x++) {
    const sx = Math.floor((x * N) / iconW);
    const d = neonIdx[sy * N + sx] - 64;
    let r = 8, g = 18, b = 42;
    if (d < 0) {
      r = 16; g = 90; b = 150;
    } else if (d < 7) {
      r = 120; g = 250; b = 255;
    } else if (d % 20 < 4) {
      r = 32; g = 150; b = 210;
    }
    const off = (y * iconW + x) * 3;
    iconRgb[off] = r;
    iconRgb[off + 1] = g;
    iconRgb[off + 2] = b;
  }
}
writeFileSync(join(RES, "Icon.png"), encodeRgbPng(iconW, iconW, iconRgb));

const xml: string[] = [
  '<resources>',
  '  <string id="AppName">SDF Lab</string>',
  '  <string id="AppNameDebug">SDF Lab Debug</string>',
  '  <drawables>',
  '    <bitmap id="LauncherIcon" filename="Icon.png" automaticPalette="true"/>',
];

const mc: string[] = [
  "import Toybox.Lang;",
  "",
  "const KEYS = [" + keyHex.map((h) => "0x" + h).join(", ") + "] as Array<Number>;",
];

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

writeStrips("Neon", indexedToRgb(neonIdx, N, N), true);
writeStrips("Morph", indexedToRgb(morphIdx, N, N), true);
writeStrips("Stone", stoneRgb, false);
writeStrips("Bloom", indexedToRgb(bloomIdx, N, N), true);

xml.push("  </drawables>", "</resources>");
writeFileSync(join(RES, "art.xml"), xml.join("\n") + "\n");
writeFileSync(join(SRC, "Art.mc"), mc.join("\n") + "\n");

console.log("Baked SDF Lab assets into", RES, "and", SRC);
