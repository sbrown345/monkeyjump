import { encodePNG } from "../../src/gfx/canvas.ts";
import type { V3 } from "./obj.ts";

export const ATLAS = 256;
export const LIGHT_COS = 0.731689;
export const LIGHT_SIN = 0.681639;

export const argb = (c: [number, number, number], a = 1) =>
  ((Math.round(clamp01(a) * 255) << 24) | (Math.round(clamp01(c[0]) * 255) << 16) | (Math.round(clamp01(c[1]) * 255) << 8) | Math.round(clamp01(c[2]) * 255)) >>> 0;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

export function atlasPng(atlas: Atlas): Uint8Array {
  const px = new Uint32Array(ATLAS * atlas.height);
  for (const cell of atlas.cells) {
    for (let y = 0; y < cell.h; y++) px.set(cell.px.subarray(y * cell.w, (y + 1) * cell.w), (cell.y + y) * ATLAS + cell.x);
  }
  return encodePNG(ATLAS, atlas.height, px, atlas.alpha);
}

export function grid(w: number, h: number, maxPx: number): [number, number] {
  let best: [number, number] = [w, h];
  let bestScore = Infinity;
  for (let m = 1; m <= 4; m++) {
    for (let n = 1; n <= 4; n++) {
      const cw = Math.ceil(w / m), ch = Math.ceil(h / n);
      if ((cw + 2) * (ch + 2) > maxPx || cw + 2 > ATLAS || ch + 2 > ATLAS) continue;
      const score = m * n * 1000 + Math.abs(cw - ch);
      if (score < bestScore) {
        bestScore = score;
        best = [m, n];
      }
    }
  }
  if (bestScore === Infinity) throw new Error(`no cell grid fits ${w}x${h} in ${maxPx} px`);
  return best;
}

export interface Cell {
  quad: number;
  w: number;
  h: number;
  px: Uint32Array;
  alpha: boolean;
  atlas: number;
  x: number;
  y: number;
}

export interface Atlas {
  alpha: boolean;
  shelves: { y: number; h: number; x: number }[];
  height: number;
  cells: Cell[];
}

export function pack(cells: Cell[]): Atlas[] {
  const atlases: Atlas[] = [];
  for (const cell of [...cells].sort((a, b) => b.h - a.h || b.w - a.w)) {
    let placed = false;
    for (const atlas of atlases) {
      if (atlas.alpha !== cell.alpha) continue;
      for (const shelf of atlas.shelves) {
        if (cell.h <= shelf.h && shelf.x + cell.w <= ATLAS) {
          cell.x = shelf.x;
          cell.y = shelf.y;
          shelf.x += cell.w;
          placed = true;
          break;
        }
      }
      if (!placed && atlas.height + cell.h <= ATLAS) {
        atlas.shelves.push({ y: atlas.height, h: cell.h, x: cell.w });
        cell.x = 0;
        cell.y = atlas.height;
        atlas.height += cell.h;
        placed = true;
      }
      if (placed) {
        cell.atlas = atlases.indexOf(atlas);
        atlas.cells.push(cell);
        break;
      }
    }
    if (!placed) {
      atlases.push({ alpha: cell.alpha, shelves: [{ y: 0, h: cell.h, x: cell.w }], height: cell.h, cells: [cell] });
      cell.atlas = atlases.length - 1;
      cell.x = 0;
      cell.y = 0;
    }
  }
  return atlases;
}

export const fmt = (x: number) => (Math.abs(x) < 1e-9 ? "0.0" : Number(x.toPrecision(6)).toString().replace(/^(-?\d+)$/, "$1.0"));

export function linExpr(terms: [string, number][], extra?: string): string {
  const parts: string[] = [];
  for (const [v, c] of terms) {
    if (Math.abs(c) < 1e-9) continue;
    if (Math.abs(c - 1) < 1e-6) parts.push(v);
    else if (Math.abs(c + 1) < 1e-6) parts.push(`-${v}`);
    else parts.push(`${v} * ${fmt(c)}`);
  }
  if (extra) parts.push(extra);
  if (parts.length === 0) return "0.0";
  return parts.reduce((acc, p) => (p.startsWith("-") ? `${acc} - ${p.slice(1)}` : `${acc} + ${p}`));
}

export function cullCond(n: V3, d: number, ex: string, ey: string, ez: string): string {
  const nz = [
    [0, n[0], ex],
    [1, n[1], ey],
    [2, n[2], ez],
  ].filter(([, c]) => Math.abs(c as number) >= 1e-6) as [number, number, string][];
  if (nz.length === 1) {
    const [, c, v] = nz[0]!;
    if (c > 0) return `${v} > ${fmt(d / c)}`;
    return `${v} < ${fmt(d / c)}`;
  }
  const lhs = linExpr(nz.map(([, c, v]) => [v, c]));
  return `${lhs} > ${fmt(d)}`;
}

export interface Frame {
  a: [string, string, string];
  b: [string, string, string];
  w: [string, string, string];
  ad: string;
  bd: string;
  wd: string;
  light: [string, string, string];
}

export const BODY: Frame = { a: ["ax", "ay", "az"], b: ["bx", "by", "bz"], w: ["wx", "wy", "wz"], ad: "ad", bd: "bd", wd: "dist", light: ["lx", "LIGHT_SIN", "lz"] };
export const LID: Frame = { a: ["ax", "lay2", "laz2"], b: ["bx", "lby", "lbz"], w: ["wx", "lwy", "lwz"], ad: "lax", bd: "lay", wd: "law", light: ["lx", "my", "mz"] };

const dotExpr = (names: [string, string, string], v: V3, extra?: string) => linExpr([[names[0], v[0]], [names[1], v[1]], [names[2], v[2]]], extra);

function lightExpr(f: Frame, n: V3): string {
  const terms: [string, number][] = [];
  let k = 0;
  f.light.forEach((name, i) => {
    if (name === "LIGHT_SIN") k += LIGHT_SIN * n[i]!;
    else terms.push([name, n[i]!]);
  });
  return linExpr(terms, Math.abs(k) < 1e-9 ? undefined : fmt(k));
}

export interface EmitQuad {
  normal: V3;
  c00: V3;
  eu: V3;
  ev: V3;
  m: number;
  n: number;
  cw: number;
  ch: number;
  cellStart: number;
  tol: number;
  layout: number;
  avg: number;
  glow: boolean;
  glowFloor?: number;
}

export function layoutWord(name: string, cw: number, ch: number, m: number, n: number, slack: number, cell: number): number {
  if (cw > 255 || ch > 255 || m > 4 || n > 4 || !Number.isInteger(slack) || slack < 1 || slack > 3 || cell > 511) throw new Error(`${name}: layout doesn't pack`);
  return cw | (ch << 8) | ((m - 1) << 16) | ((n - 1) << 18) | (slack << 20) | (cell << 22);
}

export const hexRgb = (c: number) => `0x${c.toString(16).padStart(6, "0")}`;

export function emitQuad(q: EmitQuad, indent: string, f: Frame, clipArgs: string, self = "", compactOther = false): string[] {
  const lines: string[] = [];
  if (!q.glow) {
    lines.push(`${indent}s = ${lightExpr(f, q.normal)};`);
    lines.push(`${indent}tint = s > 0 ? tints[(s * 31).toNumber()] : TINT_AMBIENT;`);
  } else if (q.glowFloor !== undefined) {
    lines.push(`${indent}s = ${lightExpr(f, q.normal)};`);
    lines.push(`${indent}tint = s > ${fmt(q.glowFloor / 31)} ? tints[(s * 31).toNumber()] : tints[${q.glowFloor}];`);
  }
  const X = dotExpr(f.a, q.c00, f.ad);
  const Y = dotExpr(f.b, q.c00, f.bd);
  const Z = dotExpr(f.w, q.c00, f.wd);
  const U = `${dotExpr(f.a, q.eu)}, ${dotExpr(f.b, q.eu)}, ${dotExpr(f.w, q.eu)}`;
  const V = `${dotExpr(f.a, q.ev)}, ${dotExpr(f.b, q.ev)}, ${dotExpr(f.w, q.ev)}`;
  const layHex = `0x${q.layout.toString(16)}`;
  const avgHex = hexRgb(q.avg);
  const plain = q.glow && q.glowFloor === undefined;
  lines.push(`${indent}if (DIAGNOSTICS) { ${self}mVisible++; }`);
  lines.push(`${indent}if (mode == 0) {`);
  if (q.m * q.n === 1) {
    lines.push(`${indent}    ${self}cells1(dc, xf, full, uSlice, vSlice, ${X}, ${Y}, ${Z}, ${U}, ${V}, bitmaps[${q.cellStart}], ${q.cw}, ${q.ch}, ${q.tol}, ${plain ? "0xFFFFFF" : "tint"}, outlines, ${clipArgs});`);
  } else if (plain) {
    lines.push(`${indent}    ${self}cells(dc, bitmaps, xf, ${self}mPlain, ${self}mUPlain, ${self}mVPlain, ${X}, ${Y}, ${Z}, ${U}, ${V}, ${layHex}, 0, outlines);`);
  } else {
    lines.push(`${indent}    ${self}cells(dc, bitmaps, xf, full, uSlice, vSlice, ${X}, ${Y}, ${Z}, ${U}, ${V}, ${layHex}, tint, outlines);`);
  }
  lines.push(`${indent}} else {`);
  if (compactOther) {
    const cam = [...f.a, f.ad, ...f.b, f.bd, ...f.w, f.wd].join(", ");
    const consts = [...q.c00, ...q.eu, ...q.ev].map(fmt).join(", ");
    lines.push(`${indent}    ${self}otherModeAt(dc, mode, ${cam}, ${consts}, ${layHex}, ${avgHex}, ${plain ? "0xFFFFFF" : "tint"}, outlines);`);
  } else {
    lines.push(`${indent}    ${self}otherMode(dc, mode, ${X}, ${Y}, ${Z}, ${U}, ${V}, ${layHex}, ${avgHex}, ${plain ? "0xFFFFFF" : "tint"}, outlines);`);
  }
  lines.push(`${indent}}`);
  return lines;
}

