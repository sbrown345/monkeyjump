import { decodePNG } from "../../src/gfx/canvas.ts";

export type V3 = [number, number, number];
type V2 = [number, number];

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3) => mul(a, 1 / len(a));

export interface Tri {
  p: [V3, V3, V3];
  uv: [V2, V2, V2];
  vi: [number, number, number];
  normal: V3;
  area: number;
}

export interface Texture {
  w: number;
  h: number;
  px: Uint32Array;
}

export interface ObjModel {
  tris: Tri[];
  texture: Texture;
}

export function loadObj(objText: string, png: Uint8Array): ObjModel {
  const pos: V3[] = [];
  const uvs: V2[] = [];
  const faces: { v: number[]; t: number[] }[] = [];
  for (const line of objText.split("\n")) {
    const f = line.trim().split(/\s+/);
    if (f[0] === "v") pos.push([Number(f[1]), Number(f[2]), Number(f[3])]);
    else if (f[0] === "vt") uvs.push([Number(f[1]), Number(f[2])]);
    else if (f[0] === "f") {
      const refs = f.slice(1).map((r) => r.split("/").map((x) => (x === "" ? NaN : Number(x))));
      const at = (i: number, n: number) => (i < 0 ? n + i : i - 1);
      faces.push({ v: refs.map((r) => at(r[0]!, pos.length)), t: refs.map((r) => at(r[1]!, uvs.length)) });
    }
  }
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of pos) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, p[k]!); hi[k] = Math.max(hi[k]!, p[k]!); }
  const centre = mul(add(lo, hi), 0.5);
  const radius = Math.max(...pos.map((p) => len(sub(p, centre))));
  const P = pos.map((p) => mul(sub(p, centre), 1 / radius));
  const tris: Tri[] = [];
  for (const face of faces) {
    if (face.t.some((t) => Number.isNaN(t))) throw new Error("OBJ face without texture coordinates");
    for (let k = 1; k + 1 < face.v.length; k++) {
      const vi: [number, number, number] = [face.v[0]!, face.v[k]!, face.v[k + 1]!];
      const ti = [face.t[0]!, face.t[k]!, face.t[k + 1]!];
      const p: [V3, V3, V3] = [P[vi[0]]!, P[vi[1]]!, P[vi[2]]!];
      const c = cross(sub(p[1], p[0]), sub(p[2], p[0]));
      const area = len(c) / 2;
      if (area < 1e-9) continue;
      tris.push({ p, uv: [uvs[ti[0]!]!, uvs[ti[1]!]!, uvs[ti[2]!]!], vi, normal: mul(c, 1 / (2 * area)), area });
    }
  }
  const tex = decodePNG(png);
  return { tris, texture: { w: tex.w, h: tex.h, px: tex.px } };
}

export interface Patch {
  tris: Tri[];
  normal: V3;
  d: number;
  area: number;
  p0: V3;
  eu: V3;
  ev: V3;
  borders: { tri: Tri; k: number }[];
  twoSided: boolean;
}

const edgeKey = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);

export function patches(model: ObjModel, normalTol = 0.999, planeTol = 1e-3): Patch[] {
  const { tris } = model;
  const byEdge = new Map<string, number[]>();
  tris.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const key = edgeKey(t.vi[k]!, t.vi[(k + 1) % 3]!);
      const list = byEdge.get(key);
      if (list) list.push(i);
      else byEdge.set(key, [i]);
    }
  });
  const owner = new Int32Array(tris.length).fill(-1);
  const order = tris.map((_, i) => i).sort((a, b) => tris[b]!.area - tris[a]!.area);
  const groups: number[][] = [];
  for (const seed of order) {
    if (owner[seed] !== -1) continue;
    const g = groups.length;
    const n = tris[seed]!.normal;
    const d = dot(n, tris[seed]!.p[0]);
    const members = [seed];
    owner[seed] = g;
    for (let q = 0; q < members.length; q++) {
      const t = tris[members[q]!]!;
      for (let k = 0; k < 3; k++) {
        for (const j of byEdge.get(edgeKey(t.vi[k]!, t.vi[(k + 1) % 3]!)) ?? []) {
          if (owner[j] !== -1) continue;
          const u = tris[j]!;
          if (dot(u.normal, n) < normalTol || u.p.some((p) => Math.abs(dot(n, p) - d) > planeTol)) continue;
          owner[j] = g;
          members.push(j);
        }
      }
    }
    groups.push(members);
  }
  const result = groups.map((g) => rectPatch(g.map((i) => tris[i]!)));
  groups.forEach((g, gi) => {
    for (const i of g) {
      const t = tris[i]!;
      for (let k = 0; k < 3; k++) {
        const others = byEdge.get(edgeKey(t.vi[k]!, t.vi[(k + 1) % 3]!)) ?? [];
        if (!others.some((j) => j !== i && owner[j] === gi)) result[gi]!.borders.push({ tri: t, k });
      }
    }
  });
  for (const p of result) p.twoSided = backExposed(p, tris);
  return result;
}

function rayHits(o: V3, dir: V3, tris: Tri[], skip: Set<Tri>): boolean {
  for (const t of tris) {
    if (skip.has(t)) continue;
    const e1 = sub(t.p[1], t.p[0]), e2 = sub(t.p[2], t.p[0]);
    const h = cross(dir, e2);
    const a = dot(e1, h);
    if (Math.abs(a) < 1e-12) continue;
    const f = 1 / a;
    const s = sub(o, t.p[0]);
    const u = f * dot(s, h);
    if (u < 0 || u > 1) continue;
    const q = cross(s, e1);
    const v = f * dot(dir, q);
    if (v < 0 || u + v > 1) continue;
    if (f * dot(e2, q) > 1e-6) return true;
  }
  return false;
}

// A patch is a lone plane (a blade, a sign) when rays leaving its back side mostly escape the model.
function backExposed(p: Patch, tris: Tri[]): boolean {
  const skip = new Set(p.tris);
  const back = mul(p.normal, -1);
  const side = norm(cross(p.normal, Math.abs(p.normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const up = cross(p.normal, side);
  const dirs = [back, ...[side, mul(side, -1), up, mul(up, -1)].map((d) => norm(add(back, d)))];
  let escaped = 0, cast = 0;
  for (const t of p.tris) {
    const o = add(mul(add(add(t.p[0], t.p[1]), t.p[2]), 1 / 3), mul(back, 1e-4));
    for (const d of dirs) {
      cast++;
      if (!rayHits(o, d, tris, skip)) escaped++;
    }
  }
  return escaped * 2 > cast;
}

function rectPatch(ts: Tri[]): Patch {
  let nSum: V3 = [0, 0, 0];
  let area = 0;
  for (const t of ts) {
    nSum = add(nSum, mul(t.normal, t.area));
    area += t.area;
  }
  const normal = norm(nSum);
  const pts = ts.flatMap((t) => t.p);
  const d = pts.reduce((s, p) => s + dot(normal, p), 0) / pts.length;
  const ax: V3 = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const s = norm(cross(ax, normal));
  const r = cross(normal, s);
  const hull = convexHull(pts.map((p): V2 => [dot(p, s), dot(p, r)]));
  let best = { area: Infinity, a: 0, lo: [0, 0] as V2, hi: [0, 0] as V2 };
  for (let i = 0; i < hull.length; i++) {
    const p = hull[i]!, q = hull[(i + 1) % hull.length]!;
    const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const c = Math.cos(a), sn = Math.sin(a);
    const lo: V2 = [Infinity, Infinity], hi: V2 = [-Infinity, -Infinity];
    for (const h of hull) {
      const x = h[0] * c + h[1] * sn, y = -h[0] * sn + h[1] * c;
      lo[0] = Math.min(lo[0], x); lo[1] = Math.min(lo[1], y);
      hi[0] = Math.max(hi[0], x); hi[1] = Math.max(hi[1], y);
    }
    const ar = (hi[0] - lo[0]) * (hi[1] - lo[1]);
    if (ar < best.area - 1e-12) best = { area: ar, a, lo, hi };
  }
  const c = Math.cos(best.a), sn = Math.sin(best.a);
  const du = add(mul(s, c), mul(r, sn));
  const dv = add(mul(s, -sn), mul(r, c));
  const { lo, hi } = best;
  const at = (u: number, v: number) => add(add(mul(normal, d), mul(du, u)), mul(dv, v));
  const eu = mul(du, hi[0] - lo[0]);
  let ev = mul(dv, hi[1] - lo[1]);
  let p0 = at(lo[0], lo[1]);
  // The engine's quads face the viewer when cross(ev, eu) points along the normal (v runs down the texture).
  if (dot(cross(ev, eu), normal) < 0) {
    ev = mul(ev, -1);
    p0 = at(lo[0], hi[1]);
  }
  return { tris: ts, normal, d, area, p0, eu, ev, borders: [], twoSided: false };
}

function convexHull(points: V2[]): V2[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const crossZ = (o: V2, a: V2, b: V2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: V2[] = [], upper: V2[] = [];
  for (const q of p) {
    while (lower.length >= 2 && crossZ(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 1e-12) lower.pop();
    lower.push(q);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]!;
    while (upper.length >= 2 && crossZ(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 1e-12) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

export type Rgba = [number, number, number, number];

function sample(tex: Texture, u: number, v: number): Rgba {
  const x = Math.min(tex.w - 1, Math.max(0, u * tex.w - 0.5));
  const y = Math.min(tex.h - 1, Math.max(0, (1 - v) * tex.h - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(tex.w - 1, x0 + 1), y1 = Math.min(tex.h - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const out: Rgba = [0, 0, 0, 0];
  const taps: [number, number, number][] = [[x0, y0, (1 - fx) * (1 - fy)], [x1, y0, fx * (1 - fy)], [x0, y1, (1 - fx) * fy], [x1, y1, fx * fy]];
  for (const [tx, ty, w] of taps) {
    const c = tex.px[ty * tex.w + tx]!;
    const a = ((c >>> 24) & 255) / 255;
    out[0] += ((c >> 16) & 255) / 255 * a * w;
    out[1] += ((c >> 8) & 255) / 255 * a * w;
    out[2] += (c & 255) / 255 * a * w;
    out[3] += a * w;
  }
  return out;
}

export function patchDensity(p: Patch, tex: Texture): number {
  let uvArea = 0;
  for (const t of p.tris) {
    const [a, b, c] = t.uv;
    uvArea += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
  }
  return Math.sqrt((uvArea * tex.w * tex.h) / p.area);
}

// Texels up to one texel past the patch's outline take the colour across it, so neighbours meet without cracks even across
// T-junctions, where no other triangle shares the edge's vertices.
export function patchTexels(p: Patch, tex: Texture, W: number, H: number): (i: number, j: number) => Rgba {
  const lu = dot(p.eu, p.eu), lv = dot(p.ev, p.ev);
  const to2 = (q: V3): V2 => [(dot(sub(q, p.p0), p.eu) / lu) * W, (dot(sub(q, p.p0), p.ev) / lv) * H];
  const tris = p.tris.map((t) => {
    const [a, b, c] = t.p.map(to2) as [V2, V2, V2];
    return { t, a, b, c, area: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) };
  });
  const borders = p.borders.map(({ tri, k }) => ({ tri: tris.find((x) => x.t === tri)!, k }));
  const bary = (x: (typeof tris)[number], px: number, py: number): V3 => {
    const { a, b, c, area } = x;
    const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
    const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
    return [w0, w1, 1 - w0 - w1];
  };
  const uvAt = (x: (typeof tris)[number], w: V3) => {
    const [ua, ub, uc] = x.t.uv;
    return sample(tex, ua[0] * w[0] + ub[0] * w[1] + uc[0] * w[2], ua[1] * w[0] + ub[1] * w[1] + uc[1] * w[2]);
  };
  const at = (px: number, py: number): Rgba => {
    for (const x of tris) {
      const w = bary(x, px, py);
      if (w[0] >= -1e-9 && w[1] >= -1e-9 && w[2] >= -1e-9) return uvAt(x, w);
    }
    let best: { x: (typeof tris)[number]; w: V3 } | null = null;
    let bestD = 1;
    for (const { tri, k } of borders) {
      const pts = [tri.a, tri.b, tri.c];
      const e0 = pts[k]!, e1 = pts[(k + 1) % 3]!;
      const ex = e1[0] - e0[0], ey = e1[1] - e0[1];
      const t = Math.max(0, Math.min(1, ((px - e0[0]) * ex + (py - e0[1]) * ey) / (ex * ex + ey * ey)));
      const qx = e0[0] + ex * t, qy = e0[1] + ey * t;
      const d = Math.hypot(px - qx, py - qy);
      if (d <= bestD) {
        bestD = d;
        best = { x: tri, w: bary(tri, qx, qy) };
      }
    }
    if (!best) return [0, 0, 0, 0];
    const w = best.w.map((v) => Math.max(0, v)) as V3;
    const sum = w[0] + w[1] + w[2];
    return uvAt(best.x, [w[0] / sum, w[1] / sum, w[2] / sum]);
  };
  return (i, j) => {
    const out: Rgba = [0, 0, 0, 0];
    for (const [sx, sy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]] as const) {
      const c = at(i + sx, j + sy);
      for (let k = 0; k < 4; k++) out[k] = out[k]! + c[k]! / 4;
    }
    return out;
  };
}
