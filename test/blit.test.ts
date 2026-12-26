import { expect, test } from "bun:test";
import { Canvas } from "../src/gfx/canvas.ts";
import { BLEND, blit, type BlitOpts, type Clip, EXPAND, Raster } from "../src/gfx/raster.ts";

type Rgb = [red: number, green: number, blue: number];
type Quant = Rgb | null;
interface Draw { src: Canvas; dx: number; dy: number; o: BlitOpts & { m: NonNullable<BlitOpts["m"]> }; quant: Quant; additive: boolean }

const rgb = (c: number): Rgb => [(c >>> 16) & 255, (c >>> 8) & 255, c & 255];
const argb = (a: number, [r, g, b]: Rgb) => ((a << 24) | (r << 16) | (g << 8) | b) >>> 0;
const each = (f: (channel: 0 | 1 | 2) => number): Rgb => [f(0), f(1), f(2)];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function mix(texels: [number, number, number, number], tx: number, ty: number): number {
  const [c00, c10, c01, c11] = texels, ix = 1 - tx, iy = 1 - ty;
  if (texels.every((c) => c === c00)) return c00;
  if (texels.every((c) => c >>> 24 === 255)) {
    return argb(255, each((n) => Math.round((rgb(c00)[n] * ix + rgb(c10)[n] * tx) * iy + (rgb(c01)[n] * ix + rgb(c11)[n] * tx) * ty)));
  }
  const weights = [(c00 >>> 24) * ix * iy, (c10 >>> 24) * tx * iy, (c01 >>> 24) * ix * ty, (c11 >>> 24) * tx * ty];
  const alpha = weights.reduce((sum, w) => sum + w);
  if (Math.round(alpha) === 0) return 0;
  return argb(Math.round(alpha), each((n) => Math.round(texels.map((c, i) => rgb(c)[n] * weights[i]!).reduce((sum, v) => sum + v) / alpha)));
}

function paintPixelByPixel(dst: Canvas, clip: Clip, { src, dx, dy, o, quant, additive }: Draw): number {
  const { sx = 0, sy = 0, sw = src.w, sh = src.h, tint, bilinear, alpha: globalAlpha = 1 } = o, [a, b, c, d, tx, ty] = o.m;
  const det = a * d - b * c, ia = d / det, ib = -b / det, ic = -c / det, id = a / det;
  const texel = (x: number, y: number) => (src.px[clamp(y, sy, sy + sh - 1) * src.w + clamp(x, sx, sx + sw - 1)]! | (src.hasAlpha ? 0 : 0xff000000)) >>> 0;
  const shown = (v: number, n: 0 | 1 | 2) => (quant ? EXPAND[quant[n]]![v]! : v);
  const tinted = (v: number, n: 0 | 1 | 2) => Math.trunc((v * rgb(tint ?? 0xffffff)[n]) / 255);
  const whole = quant && quant[0] > 2 ? Math.trunc : Math.round;
  let painted = 0;
  for (let y = clip.y0; y < clip.yEnd; y++) for (let x = clip.x0; x < clip.xEnd; x++) {
    const qx = x - (tx + dx - 0.5), qy = y + 0.5 - (ty + dy), u = ia * qx + ib * qy, v = ic * qx + id * qy;
    if (u < sx || v < sy || u >= sx + sw || v >= sy + sh) continue;
    const cu = Math.floor(u - 0.5), cv = Math.floor(v - 0.5);
    const color = bilinear ? mix([texel(cu, cv), texel(cu + 1, cv), texel(cu, cv + 1), texel(cu + 1, cv + 1)], u - 0.5 - cu, v - 0.5 - cv) : texel(Math.floor(u), Math.floor(v));
    const alpha = ((color >>> 24) / 255) * globalAlpha, i = y * dst.w + x, under = rgb(dst.px[i]!);
    if (alpha <= 0) continue;
    painted++;
    dst.px[i] = argb(255, each((n) => {
      const over = tinted(rgb(color)[n], n);
      if (additive) return Math.round(Math.min(255, over * alpha + under[n]));
      return alpha >= 1 ? shown(over, n) : whole(shown(over, n) * alpha + shown(under[n], n) * (1 - alpha));
    }));
  }
  return painted;
}

function randomDraws(seed: number) {
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const below = (n: number) => Math.floor(random() * n), one = <T>(...of: T[]) => of[below(of.length)]!;
  const canvas = (w: number, h: number, alphas: "none" | "clear" | "any") => {
    const c = new Canvas(w, h, alphas !== "none"), flat = random() < 0.3, unused = one(0, 255), few = Array.from({ length: 3 }, () => below(2 ** 24));
    const alpha = () => (alphas === "none" ? unused : alphas === "clear" ? one(0, 255, 255) : one(0, 1, 255, 255, below(256)));
    for (let i = 0; i < c.px.length; i++) c.px[i] = argb(alpha(), rgb(flat ? one(...few) : one(0xffffff, below(2 ** 24), below(2 ** 24))));
    return c;
  };
  return (): { screen: Canvas; clip: [number, number, number, number]; draw: Draw } => {
    const screen = new Canvas(1 + below(70), 1 + below(70)), src = canvas(1 + below(24), 1 + below(24), one("none", "clear", "any"));
    for (let i = 0; i < screen.px.length; i++) screen.px[i] = argb(255, rgb(one(0xffffff, below(2 ** 24))));
    const sx = below(src.w), sy = below(src.h), scale = () => one(1, 2, 0.5, 1 / 3, 0.2 + random() * 9) * one(1, 1, 1, -1);
    const turn = one(0, 0, random() * 7, Math.PI / 2), a = scale(), d = scale(), shear = one(0, 0, random() * 2 - 1);
    const m: Draw["o"]["m"] = turn === 0 ? [a, 0, shear, d, 0, 0] : [a * Math.cos(turn), -d * Math.sin(turn), a * Math.sin(turn), d * Math.cos(turn), random() * 9 - 4, random() * 9 - 4];
    const place = (size: number, middle: number) => one(Math.round, (at: number) => at)(random() * size - middle);
    return {
      screen, clip: one<[number, number, number, number]>([0, 0, screen.w, screen.h], [below(screen.w), below(screen.h), 1 + below(40), 1 + below(40)]),
      draw: {
        src, dx: place(screen.w, (m[0] * src.w + m[1] * src.h) / 2), dy: place(screen.h, (m[2] * src.w + m[3] * src.h) / 2), quant: one<Quant>([5, 6, 5], [5, 6, 5], [2, 2, 2], null), additive: random() < 0.15,
        o: {
          ...one({}, { sx, sy, sw: 1 + below(src.w - sx), sh: 1 + below(src.h - sy) }),
          m, tint: one(null, 0xffffff, below(2 ** 24)), bilinear: random() < 0.6, alpha: one(1, 1, 1, random()),
        },
      },
    };
  };
}

test("bitmaps drawn scaled, turned, clipped, tinted and see-through match a pixel-by-pixel drawing", () => {
  const next = randomDraws(20261226);
  let pixels = 0;
  for (let n = 0; n < 4000; n++) {
    const { screen, clip: [x, y, w, h], draw } = next(), expected = screen.clone();
    const r = new Raster(screen);
    r.setClip(x, y, w, h);
    r.quant = draw.quant;
    r.bitmapBlend = draw.additive ? BLEND.ADDITIVE : BLEND.SOURCE_OVER;
    blit(r, draw.src, draw.dx, draw.dy, draw.o);

    const painted = paintPixelByPixel(expected, r.clip, draw);
    const wrong = screen.px.findIndex((c, i) => c !== expected.px[i]);
    if (wrong >= 0) throw new Error(`draw ${n}, pixel ${wrong % screen.w},${Math.floor(wrong / screen.w)}: ${screen.px[wrong]!.toString(16)}, not ${expected.px[wrong]!.toString(16)} ${JSON.stringify({ ...draw, src: [draw.src.w, draw.src.h] })}`);
    expect(r.pixels).toBe(painted);
    pixels += r.pixels;
  }
  expect(pixels).toBeGreaterThan(100_000);
});

test("a tinted bitmap drawn on itself reads the pixels it has already painted", () => {
  const canvas = new Canvas(4, 1);
  canvas.px.fill(0xffffffff);
  blit(new Raster(canvas), canvas, 0, 0, { sw: 2, sh: 1, m: [2, 0, 0, 1, 0, 0], tint: 0x808080 });
  expect([...canvas.px].map((c) => c & 255)).toEqual([128, 64, 32, 32]);
});
