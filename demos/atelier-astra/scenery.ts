import { Model, type Vec, point, add, mul, sin, cos, PI, tau, tint, choose } from "./model";
const gold = 0xffc05c,
  brass = 0x99502f,
  ink = 0x211a3b,
  pearl = 0xfff6c3;
function tree(m: Model, p: Vec, h: number, pink: boolean) {
  const palette = pink
    ? [0xffdbee, 0xf5679c, 0xdf367d, 0xb63872, 0xff9dc4]
    : [0xffc31b, 0xef6118, 0xf29116, 0xbc2415, 0xffb410];
  function branch(base: Vec, r: number, l: number, a: number, depth: number) {
    const end = add(base, point(a, l * (depth === 3 ? 0.18 : 0.71), l * (0.55 + m.random() * 0.55)));
    m.beam(base, end, r, 0x44203a, 5, r * 0.59);
    if (depth > 0) {
      for (let j = 0; j < 3; j++) branch(end, r * 0.6, l * 0.65, a + j * 2.22 + m.random(), depth - 1);
    } else {
      const c = choose(palette, m.random());
      for (let i = 0; i < 32; i++) {
        const angle = m.random() * tau;
        const q = add(end, point(angle, h * 0.117 * m.random(), h * (m.random() - 0.5) * 0.116));
        const d = h * (0.025 + m.random() * 0.063);
        const u = point(angle, d, d * 0.44),
          v = point(angle + PI / 2, d * 0.86, -d * 0.36);
        const color = tint(i % 3 === 0 ? choose(palette, m.random()) : c, 0.63 + m.random() * 0.49);
        m.quad(q, add(q, u), add(add(q, u), v), add(q, v), color, 0.4);
      }
    }
  }
  branch(p, h * 0.063, h * 0.43, 1.2, 3);
}
function island(m: Model, a: number, r: number, h: number, size: number, temple: boolean) {
  const p = point(a, r, h);
  m.column(add(p, [0, 0, -16]), size * 0.46, 16, 0x45406a, 8, size);
  for (let i = 0; i < 12; i++) {
    const q = add(p, point((i * PI) / 6, size * 0.8, -16));
    m.column(q, size * 0.12, 16 - m.random() * 0.7, choose([0x374169, 0x42365c, 0x665075], m.random()), 5, size * 0.36);
  }
  m.column(p, size, 0.3, temple ? 0x2c8581 : 0xfab55e, 10);
  for (let i = 0; i < 5; i++) {
    const q = add(p, point((i * tau) / 5, size * 0.58, 0.25)),
      s = size * (0.39 + m.random() * 0.4);
    if (temple) {
      m.column(q, s * 0.4, s * 2.6, 0x114450, 6, 0.01);
      m.column(add(q, [0, 0, s * 0.86]), s * 0.35, s * 2, 0x1d6063, 6, 0.01);
    } else {
      m.box(q, s, s, s * 1.46, 0xfcc594, a);
      m.column(add(q, [0, 0, s * 1.46]), s * 0.87, s * (0.45 + m.random()), 0xd83b26, 4, 0.03);
      for (const side of [-1, 1])
        for (const y of [0.36, 0.9]) {
          m.box(
            add(q, point(a, side * s * 0.51, s * y)),
            s * 0.23,
            0.05,
            s * 0.38,
            side === 1 ? ink : 0xffdb7d,
            a,
            0.75,
          );
        }
    }
  }
}
export function observatory(m: Model) {
  for (let i = 0; i < 16; i++)
    island(m, i * 2.4, 16 + m.random() * 24, -9 + m.random() * 11, 2 + m.random() * 4, false);
  m.bands(
    [0, 0, 0],
    [
      [2.34, 0.2, brass],
      [2.17, 0.22, 0xffd792],
      [2, 0.07, gold],
      [1.68, 0.19, ink],
      [1.74, 0.07, gold],
      [1.2, 0.14, 0xd88256],
      [0.51, 0.65, ink, 0.37],
      [0.79, 0.12, gold],
    ],
    48,
  );
  const center: Vec = [0, 0, 3.47];
  const planes: [Vec, Vec][] = [
    [
      [1, 0, 0],
      [0, 0, 1],
    ],
    [
      [0.7, 0.7, 0],
      [0, 0, 1],
    ],
    [
      [0, 1, 0],
      [0.88, 0, 0.48],
    ],
    [
      [1, 0, 0],
      [0, 0.78, -0.62],
    ],
    [
      [0.5, -0.866, 0],
      [0.71, 0.41, 0.577],
    ],
  ];
  for (const [i, [u, v]] of planes.entries()) {
    const r = 2.24 - i * 0.207;
    m.ring(center, mul(u, r), mul(v, r), 0.078, i === 1 ? ink : gold, 0.28, 72);
    m.ring(center, mul(u, r - 0.128), mul(v, r - 0.128), 0.024, brass, 0.22, 72);
    for (let j = 0; j < 48; j++) {
      const d = add(mul(u, sin((j * tau) / 48)), mul(v, cos((j * tau) / 48)));
      m.beam(add(center, mul(d, r)), add(center, mul(d, r - (j % 4 ? 0.08 : 0.26))), 0.022, pearl, 4, 0.019, 0.65);
      if (j % 12 === 0) m.column(add(center, mul(d, r)), 0.14, 0.2, pearl, 8, 0.09, 1);
    }
  }
  for (let k = 0; k < 28; k++) {
    const a = (k * PI) / 28,
      b = a + PI / 28;
    m.column(
      add(center, [0, 0, -cos(a) * 0.85]),
      sin(a) * 0.85,
      (cos(a) - cos(b)) * 0.85,
      k < 12 ? 0xffaa25 : 0xfff7ad,
      32,
      sin(b) * 0.85,
      1,
    );
  }
  for (const sign of [-1, 1]) {
    m.bands(
      [sign * 2.29, 0, 0],
      [
        [0.54, 0.3, ink],
        [0.47, 0.15, gold],
        [0.4, 2.36, 0x317281, 0.24],
        [0.43, 0.17, brass],
        [0.35, 0.38, gold, 0.23],
        [0.27, 0.16, pearl, 0.18, 1],
      ],
      8,
    );
    tree(m, [sign * 1.36, sign * 1.54, 0], sign === 1 ? 3.4 : 2.38, false);
  }
  m.light(center, 0xff9523, 3.15);
}
function pagoda(m: Model, p: Vec, s: number, layers: number) {
  const q = (x: number, y: number, z: number) => add(p, [x * s, y * s, z * s]);
  for (let l = 0; l < layers; l++) {
    const z = l * 1.33,
      w = 1.52 - l * 0.21;
    m.box(q(0, 0, z), s * w * 1.9, s * w * 1.9, 0.18 * s, ink);
    m.box(q(0, 0, z + 0.18), s * w * 1.5, s * w * 1.5, 0.88 * s, 0xff9d64, 0, 0.92);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      const at = (x: number, y: number, h: number) =>
        add(q(0, 0, z + h), add(point(a, y * s, 0), point(a + PI / 2, x * s, 0)));
      for (let j = -5; j <= 5; j++) {
        const x = j * w * 0.17;
        m.column(at(x, w * 0.76, 0.17), s * (j % 5 === 0 ? 0.099 : 0.026), s, 0x881631, 6);
      }
      for (const h of [0.31, 0.62, 0.99]) m.box(at(0, w * 0.769, h), 1.85 * w * s, 0.055 * s, 0.052 * s, ink, a);
      m.box(at(0, w * 0.94, 0.96), 2 * w * s, s * 0.12, 0.2 * s, 0xf72923, a);
      for (const sign of [-1, 1]) {
        const k = at(w * sign, w, 0.62);
        m.bands(
          k,
          [
            [0.084 * s, 0.06 * s, ink],
            [0.16 * s, 0.32 * s, 0xff511a, 0.16 * s, 1],
            [0.085 * s, 0.08 * s, gold],
          ],
          8,
        );
        m.column(add(k, [0, 0, 0.085 * s]), s * 0.166, s * 0.105, pearl, 8, s * 0.166, 1);
      }
      const roof = (t: number, r: number) =>
        at(t * r * w * 1.47, r * w * 1.47, 1.16 + 0.57 * (1 - r) ** 2 + 0.28 * t ** 4 * r);
      for (let j = -12; j < 12; j++) {
        const t = j / 12;
        for (let k = 0; k < 4; k++) {
          const u = k / 4,
            v = u + 0.25;
          m.quad(roof(t, u), roof(t + 1 / 12, u), roof(t + 1 / 12, v), roof(t, v), j % 2 ? 0x155464 : 0x226d75);
          if (k === 3) m.beam(roof(t, v), roof(t + 1 / 12, v), s * 0.048, gold, 4, 0.048 * s, 0.42);
          if (j % 4 === 0) m.beam(roof(t, u), roof(t, v), 0.038 * s, 0x143551, 4);
        }
      }
    }
  }
  m.column(q(0, 0, layers * 1.33), s * 0.21, s * 1.46, gold, 8, 0.01);
  for (let j = 0; j < 5; j++)
    m.column(q(0, 0, layers * 1.33 + 0.33 + j * 0.18), s * (0.26 - j * 0.035), s * 0.09, gold, 8);
}
export function shrine(m: Model) {
  for (let i = 0; i < 12; i++) {
    island(m, i * 2.4, 19 + m.random() * 10, -3 + m.random() * 4, 2.6 + m.random() * 2, true);
    if (i % 2 === 0) pagoda(m, point(i * 2.4, 23, -0.65), 1.42, 4);
  }
  pagoda(m, [0, 0, 0], 1, 4);
  for (const sign of [-1, 1]) {
    tree(m, [sign * 2.32, sign * 0.87, 0], sign === 1 ? 4.15 : 3.18, true);
    m.light([0, sign * 1.4, 1.3], 0xff4c1f, 2);
    for (let i = 0; i < 26; i++) {
      const q = point(m.random() * tau, 5 + m.random() * 7, -0.55);
      m.column(q, 0.24, 0.09, ink, 4);
      m.column(add(q, [0, 0, 0.09]), 0.18, 0.33, 0xff8844, 4, 0.18, 1);
      m.column(add(q, [0, 0, 0.14]), 0.19, 0.18, pearl, 4, 0.19, 1);
    }
  }
}
