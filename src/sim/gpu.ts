import { costOf, type Cost } from "./profile.ts";

// The watch records draws to the screen into command lists. The GPU draws a list once it is full or onUpdate has
// returned, and a full list waits while LISTS_IN_FLIGHT earlier ones are unfinished. The probe's loops show it: they
// run over their time by whole lists, and stop after multiples of each shape's Gpu.* perList.
const LISTS_IN_FLIGHT = 2;

export type CostSize = Parameters<typeof costOf>[1];
type PriceOf = (key: string, size: CostSize) => number;
export const pricesIn = (costs: Record<string, Cost>): PriceOf => (key, size) => (costs[key] ? costOf(costs[key], size) : 0);

export interface GpuImage {
  key: "Gpu.image.resource" | "Gpu.image.buffer" | "Gpu.image.paletted";
  pixels: number;
  sine: number;
  bilinear: boolean;
}

export interface GpuDraw {
  key: string;
  pixels: number;
  rows?: number;
  count: number;
  image?: GpuImage;
  discardedPixels?: number;
}

export interface GpuWork {
  us: number;
  share: number;
}

export function gpuWork(d: GpuDraw, costs: Record<string, Cost>, price = pricesIn(costs)): GpuWork {
  const perList = costs[d.key]?.perList;
  let us = price(d.key, { pixels: d.pixels, rows: d.rows });
  if (d.image) {
    const { key, pixels, sine, bilinear } = d.image;
    const rate = price(key, { pixels }) + price("Gpu.image.rotation", { pixels }) * sine;
    us += bilinear ? Math.hypot(rate, price("Gpu.image.bilinear", { pixels })) : rate;
  }
  if (d.discardedPixels) us += price("Dc.clipDiscard", { pixels: d.discardedPixels });
  return { us: Math.max(0, us), share: perList ? d.count / perList : 0 };
}

export function presentUs(startUs: number, nowUs: number, gpuUs: number, costs: Record<string, Cost>): { us: number; floorWaitUs: number } {
  const push = (costs.framePresent?.us ?? 0) + gpuUs;
  const us = Math.max(push, startUs + (costs.frameMin?.us ?? 0) - nowUs);
  return { us, floorWaitUs: us - push };
}

export class Gpu {
  frameUs = 0;
  private listUs = 0;
  private listShare = 0;
  private finishing: number[] = [];

  begin(us: number) {
    this.frameUs = us;
    this.listUs = us;
    this.listShare = 0;
    this.finishing = [];
  }

  // Returns how long the app waits for room, in µs.
  record(nowUs: number, { us, share }: GpuWork): number {
    const waited = this.listShare + share > 1 ? this.submit(nowUs) : 0;
    this.frameUs += us;
    this.listUs += us;
    this.listShare += share;
    return waited;
  }

  // Returns how long after nowUs the GPU finishes everything recorded.
  finish(nowUs: number): number {
    this.submit(nowUs, Infinity);
    return this.finishing.at(-1)! - nowUs;
  }

  private submit(nowUs: number, room = LISTS_IN_FLIGHT): number {
    this.finishing = this.finishing.filter((end) => end > nowUs);
    const startUs = this.finishing.length < room ? nowUs : this.finishing.shift()!;
    this.finishing.push(Math.max(startUs, this.finishing.at(-1) ?? 0) + this.listUs);
    this.listUs = this.listShare = 0;
    return startUs - nowUs;
  }
}

type Point = readonly [number, number];

// The area of a convex quad inside a clip rectangle.
export function clippedArea(quad: Point[], clip: { x0: number; y0: number; xEnd: number; yEnd: number }): number {
  let out = quad;
  for (const [axis, limit, sign] of [[0, clip.x0, 1], [0, clip.xEnd, -1], [1, clip.y0, 1], [1, clip.yEnd, -1]] as const) {
    const next: Point[] = [];
    out.forEach((p, i) => {
      const q = out[(i + 1) % out.length]!;
      const dp = (p[axis] - limit) * sign, dq = (q[axis] - limit) * sign;
      if (dp >= 0) next.push(p);
      if (dp * dq < 0) {
        const t = dp / (dp - dq);
        next.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    });
    out = next;
  }
  return Math.abs(out.reduce((sum, p, i) => {
    const q = out[(i + 1) % out.length]!;
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0)) / 2;
}
