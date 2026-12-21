import { observatory, shrine } from "./scenery";
import { Model, unit, type Vec, point, add, mul, sin, cos, PI, tau, tint, choose, mix, abs } from "./model";

const gold = 0xffb844,
  brass = 0xad5428,
  slate = 0x475177,
  ink = 0x221d42,
  ivory = 0xffdfa2,
  stone = 0x9389a1;
function plinth(m: Model, id: number) {
  const paving = [0x7578a0, 0xe49e72, 0x6b8290][id]!;
  m.bands(
    [0, 0, -2],
    [
      [4.55, 1.44, ink],
      [4.64, 0.14, brass],
      [4.6, 0.23, slate],
      [4.71, 0.09, ink],
    ],
    64,
  );
  for (let k = 0; k < 7; k++) {
    const a = k * 0.68,
      b = a + 0.665,
      n = 8 * (k + 1);
    for (let j = 0; j < n; j++) {
      const l = (tau * (j + k * 0.5)) / n,
        h = l + tau / n - 0.005;
      const c = tint(paving, 0.68 + m.random() * 0.42);
      m.quad(point(l, a, 0), point(h, a, 0), point(h, b, 0), point(l, b, 0), c);
      if (k === 6) m.quad(point(l, b, 0), point(h, b, 0), point(h, b, -0.15), point(l, b, -0.15), c);
    }
  }
  for (const r of [2.52, 3.02, 4.26, 4.5]) {
    for (let i = 0; i < 96; i++) {
      const a = (tau * i) / 96,
        b = a + tau / 96;
      m.quad(point(a, r, 0.008), point(b, r, 0.008), point(b, r + 0.045, 0.008), point(a, r + 0.045, 0.008), gold, 0.5);
    }
  }
  for (let j = 0; j < 32; j++) {
    const a = (j * tau) / 32;
    m.quad(
      point(a, 4.32, 0.008),
      point(a + 0.045, 4.4, 0.008),
      point(a, 4.48, 0.008),
      point(a - 0.045, 4.4, 0.008),
      id === 2 ? 0xef4154 : ivory,
      0.7,
    );
  }
  m.layer("bridges");
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    for (let k = 0; k < 12; k++) {
      const p = point(a, 5.1 + k, -0.33);
      m.box(p, 2.5, 0.97, 0.32, tint(paving, 0.75 + 0.35 * m.random()), a);
      for (const sign of [-1, 1]) {
        const q = add(p, point(a + PI / 2, sign * 1.23, 0));
        m.box(q, 0.17, 1, 0.49, id === 2 ? 0xce3028 : slate, a);
        if (k % 3 === 0) {
          m.column(q, 0.14, 1.1, brass, 6);
          m.column(add(q, [0, 0, 1.1]), 0.15, 0.12, ivory, 6, 0.08, 1);
        }
      }
    }
  }
}
function pillar(m: Model, p: Vec, h: number, r: number) {
  m.bands(
    p,
    [
      [r * 1.52, 0.24, ink],
      [r * 1.51, 0.08, gold],
      [r * 1.4, 0.35, stone, r * 1.13],
      [r * 1.22, 0.1, brass],
      [r, h - 1.45, slate],
      [r * 1.1, 0.07, gold],
      [r * 1.15, 0.4, stone, r * 1.55],
      [r * 1.6, 0.12, ink],
      [r * 1.63, 0.09, gold],
    ],
    10,
  );
  for (let k = 0; k < 8; k++) {
    const q = add(p, point((k * PI) / 4, r, 0.76));
    m.column(q, r * 0.17, h - 1.36, k % 2 ? 0xc4bec1 : 0x6e6185, 6);
  }
}
function gateways(m: Model, id: number) {
  for (const side of [-1, 1]) {
    const x = side * 4.78;
    const frame = id === 2 ? 0xbb1c31 : id === 1 ? 0x2a7381 : slate;
    for (const sign of [-1, 1]) {
      const p: Vec = [x, sign * 1.12, -0.04];
      m.bands(
        p,
        [
          [0.26, 0.19, ink],
          [0.23, 0.09, gold],
          [0.19, 0.14, brass],
          [0.15, 1.55, frame, 0.125],
          [0.18, 0.08, gold],
          [0.21, 0.19, frame],
        ],
        8,
      );
      const lamp = add(p, [0, -sign * 0.31, 1.27]);
      m.beam(add(p, [0, 0, 1.91]), add(lamp, [0, 0, 0.64]), 0.04, gold);
      m.bands(
        lamp,
        [
          [0.09, 0.09, ink],
          [0.15, 0.29, id === 2 ? 0xff3816 : 0xff9226, 0.15, 1],
          [0.19, 0.14, ink, 0.04],
          [0.025, 0.13, gold],
        ],
        8,
      );
      m.column(add(lamp, [0, 0, 0.125]), 0.157, 0.17, ivory, 8, 0.157, 1);
      m.light(lamp, 0xff7715, 1.05);
    }
    if (id === 2) {
      m.box([x, 0, 1.9], 0.18, 2.97, 0.14, frame);
      for (let j = -9; j < 9; j++) {
        const at = (t: number): Vec => [x, t * 0.18, 2.21 + 0.27 * (t / 9) ** 4];
        m.beam(at(j), at(j + 1), 0.14, ink, 6);
        m.beam(add(at(j), [0, 0, 0.14]), add(at(j + 1), [0, 0, 0.14]), 0.034, gold, 4);
      }
    } else {
      m.ring([x, 0, 1.98], [0, 1.12, 0], [0, 0, 1.04], 0.16, frame, 0.1, 24, 0, PI);
      m.ring([x, 0, 1.98], [0, 0.93, 0], [0, 0, 0.85], 0.037, gold, 0.68, 24, 0, PI);
      for (let j = 0; j < 9; j++)
        m.column([x, cos((j * PI) / 8) * 1.12, 1.98 + 1.04 * sin((j * PI) / 8)], 0.1, 0.23, gold, 6, 0.025, 0.52);
    }
  }
}
function chapel(m: Model) {
  const z = 3.98;
  for (const x of [-2.22, 2.22]) {
    m.layer("rose");
    pillar(m, [x, 0, 0], 5.53, 0.39);
    m.bands(
      [x, 0, 5.53],
      [
        [0.58, 0.2, stone],
        [0.45, 0.14, brass],
        [0.46, 1.38, slate, 0.01],
        [0.06, 0.25, ivory, 0.01, 1],
      ],
      8,
    );
    for (const y of [-1, 1]) {
      m.layer(y < 0 ? "front" : "rear");
      pillar(m, [x * 0.84, y * 1.62, 0], 2.8, 0.25);
      m.beam([x * 0.84, y * 1.62, 2.8], [x, 0, 5.39], 0.17, stone, 6);
      m.beam([x * 0.84, y * 1.62, 2.94], [x, 0, 5.56], 0.06, gold, 6);
      m.column([x * 0.84, y * 1.62, 2.8], 0.21, 1.07, slate, 6, 0.01);
    }
  }
  m.layer("rose");
  const rosette = (a: number, r: number, y = 0): Vec => [r * cos(a), y, z + r * sin(a)];
  const colors = [0xffd251, 0xff4869, 0xff8b42, 0x33f6ff, 0x488cff, 0x7153ef, 0xd348b8];
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    for (let j = 0; j < 8; j++)
      for (let k = 0; k < 5; k++) {
        const s = a + (k * tau) / 80,
          t = s + tau / 80;
        const r = j * 0.235,
          h = r + 0.232;
        const c = colors[[0, 1, 5, 4, 3, 6, 1, 4][j]!]!;
        const col = k === 2 ? choose([0xfffabc, 0x70ffff, 0xffad40], m.random()) : tint(c, 0.67 + 0.4 * m.random());
        m.quad(rosette(s, r), rosette(t, r), rosette(t - 0.003, h), rosette(s + 0.003, h), col, 1);
      }
    for (const d of [-1, 1]) {
      const v = d * 0.035;
      const p = (u: number, r: number) => rosette(a + (u * tau) / 16, r, v);
      for (const side of [0, 1]) {
        const path = [p(0.5, 0.35), p(side, 0.86), p(side, 1.44), p(0.5, 1.79)];
        for (let k = 1; k < 4; k++) m.beam(path[k - 1]!, path[k]!, 0.04, ink, 4);
      }
      m.beam(p(0.5, 0.34), p(0.5, 1.5), 0.016, ivory, 4, 0.016, 0.8);
    }
  }
  for (const r of [0.33, 0.84, 1.81, 1.93, 2.05])
    m.ring([0, 0, z], [r, 0, 0], [0, 0, r], r === 1.93 ? 0.13 : 0.045, r === 1.93 ? slate : gold, 0.35);
  m.layer("far");
  for (let i = 0; i < 12; i++) {
    const a = (tau * (i + 0.5)) / 12;
    const p = point(a, 15, -1);
    pillar(m, p, 11, 0.78);
    const next = point(a + tau / 12, 15, -1);
    const center = mul(add(p, next), 0.5);
    const span = point(a + tau / 24 + PI / 2, 3.88, 0);
    m.ring(add(center, [0, 0, 9]), span, [0, 0, 3.9], 0.61, slate, 0, 18, 0, PI);
    const radial = unit(center);
    for (let k = -3; k <= 3; k++) {
      const q = add(add(center, mul(span, k * 0.245)), mul(radial, 1.1));
      const h = 7.2 - abs(k) * 0.55;
      m.column(q, 0.155, h, stone, 8);
      m.column(add(q, [0, 0, h]), 0.16, 0.23, gold, 8, 0.21, 0.4);
      if (k < 3) {
        const u = mul(span, 0.245);
        const top = h - (k >= 0 ? 0.55 : 0);
        const at = (x: number, z: number) => add(add(q, mul(u, x)), [0, 0, z]);
        const gem = (x: number, z: number) => add(at(x, z), mul(radial, -0.04));
        const colors = [0x3574b6, 0x4051ad, 0x7973d0, 0x7bdcee, 0x298fd0];
        for (let j = 0; j < 8; j++) {
          const lo = (j * top) / 8,
            hi = ((j + 1) * top) / 8;
          const c = choose(colors, m.random());
          m.quad(at(0, lo), at(1, lo), at(1, hi), at(0, hi), c, 0.88);
          m.quad(
            gem(0.5, lo),
            gem(0.89, (lo + hi) / 2),
            gem(0.5, hi),
            gem(0.11, (lo + hi) / 2),
            j % 3 ? 0x54d6fb : 0xffb778,
            0.85,
          );
        }
        for (const side of [0, 1]) {
          let q0 = at(side, top - 0.9);
          for (let j = 1; j <= 8; j++) {
            const t = j / 8;
            const q1 = at(mix(side, 0.5, t * t), top - 0.9 + t * 1.83);
            m.beam(q0, q1, 0.083, stone, 5);
            m.beam(add(q0, mul(radial, -0.085)), add(q1, mul(radial, -0.085)), 0.031, gold, 4, 0.031, 0.62);
            q0 = q1;
          }
        }
        m.ring(at(0.5, top - 0.58), mul(u, 0.26), [0, 0, 0.26], 0.045, ivory, 0.68, 12);
      }
    }
    m.ring(add(center, [0, 0, 9]), mul(span, 0.85), [0, 0, 3.25], 0.11, gold, 0.54, 18, 0, PI);
    for (let k = 0; k < 12; k++) {
      const b = (tau * (i + 0.5 + k / 12)) / 12;
      const q = point(b, 14, 8.2 + 0.67 * abs(cos((k * PI) / 12)));
      m.beam(
        q,
        add(add(center, [0, 0, 9 + 3.9 * sin((k * PI) / 12)]), mul(span, -cos((k * PI) / 12))),
        0.017,
        brass,
        3,
      );
      m.column(q, 0.12, 0.3, ivory, 5, 0, 1);
    }
  }
  m.layer("flame");
  for (let i = 0; i < 86; i++) {
    const a = tau * m.random(),
      r = 2.34 * m.random(),
      h = 0.09 + 0.45 * m.random();
    const p = point(a, r, 0);
    m.column(p, 0.06, h, ivory, 6);
    m.column(add(p, [0, 0, h]), 0.046, 0.16, 0xffed81, 5, 0.001, 1);
  }
  m.light([0, 0, 1.3], 0xff8618, 2.2);
  m.light([0, 0, 3.98], 0xef287d, 3);
  m.light([-2, 0, 2.8], 0x12abff, 2.1);
}
export function world(id: number) {
  const m = new Model();
  m.layer("ground");
  plinth(m, id);
  m.layer("gate");
  gateways(m, id);
  if (id === 0) chapel(m);
  if (id === 1) observatory(m);
  if (id === 2) shrine(m);
  return m;
}
