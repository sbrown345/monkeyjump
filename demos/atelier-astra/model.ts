export type Vec = [number, number, number];
export type Face = [Vec, Vec, Vec, number, number];
export const { cos, sin, PI, floor, min, max, abs, exp, hypot } = Math;
export const tau = PI * 2;
export const point = (a: number, r: number, z: number): Vec => [r * sin(a), -r * cos(a), z];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a: Vec) => mul(a, 1 / hypot(...a));
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const pack = (r: number, g: number, b: number) =>
  (min(255, max(r, 0)) << 16) | (min(255, max(g, 0)) << 8) | min(255, max(b, 0));
export const tint = (c: number, t: number) => pack(((c >> 16) & 255) * t, ((c >> 8) & 255) * t, (c & 255) * t);
export const choose = (colors: number[], t: number) => colors[floor(t * colors.length)]!;

export class Model {
  faces: Face[] = [];
  lights: [Vec, number, number][] = [];
  layers: Record<number, string> = {};
  layer(name: string) {
    this.layers[this.faces.length] = name;
  }
  seed = 9421;
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  light(p: Vec, c: number, r: number) {
    this.lights.push([p, c, r]);
  }
  face(a: Vec, b: Vec, c: Vec, col: number, emit = 0) {
    this.faces.push([a, b, c, col, emit]);
  }
  quad(a: Vec, b: Vec, c: Vec, d: Vec, col: number, emit = 0) {
    this.face(a, b, c, col, emit);
    this.face(c, d, a, col, emit);
  }
  box(p: Vec, x: number, y: number, z: number, c: number, a = 0, e = 0) {
    const u: Vec = [(cos(a) * x) / 2, (sin(a) * x) / 2, 0],
      v: Vec = [(-sin(a) * y) / 2, (cos(a) * y) / 2, 0];
    const b = [sub(sub(p, u), v), sub(add(p, u), v), add(add(p, u), v), add(sub(p, u), v)];
    const t = b.map((q) => add(q, [0, 0, z]));
    for (let i = 0; i < 4; i++) this.quad(b[i]!, b[(i + 1) % 4]!, t[(i + 1) % 4]!, t[i]!, c, e);
    this.quad(t[0]!, t[1]!, t[2]!, t[3]!, c, e);
    this.quad(b[3]!, b[2]!, b[1]!, b[0]!, c, e);
  }
  beam(a: Vec, b: Vec, r: number, c: number, n = 6, end = r, e = 0) {
    const w = unit(sub(b, a)),
      u = unit(cross(w, abs(w[2]) > 0.99 ? [0, 1, 0] : [0, 0, 1])),
      v = cross(w, u);
    const dir = (i: number) => add(mul(u, cos((tau * i) / n)), mul(v, sin((tau * i) / n)));
    let p = add(a, mul(u, r)),
      q = add(b, mul(u, end));
    for (let i = 1; i <= n; i++) {
      const d = dir(i),
        s = add(a, mul(d, r)),
        t = add(b, mul(d, end));
      this.quad(p, s, t, q, c, e);
      this.face(q, t, b, c, e);
      p = s;
      q = t;
    }
  }
  column(p: Vec, r: number, h: number, c: number, n = 12, end = r, e = 0) {
    this.beam(p, add(p, [0, 0, h]), r, c, n, end, e);
  }
  ring(p: Vec, u: Vec, v: Vec, r: number, c: number, e = 0, n = 48, from = 0, to = tau) {
    const at = (a: number) => add(p, add(mul(u, cos(a)), mul(v, sin(a))));
    for (let i = 0; i < n; i++) this.beam(at(mix(from, to, i / n)), at(mix(from, to, (i + 1) / n)), r, c, 5, r, e);
  }
  bands(p: Vec, parts: number[][], n = 16) {
    let z = p[2];
    for (const [r, h, c, end = r, e = 0] of parts as [number, number, number, number?, number?][]) {
      this.column([p[0], p[1], z], r, h, c, n, end, e);
      z += h;
    }
  }
}
