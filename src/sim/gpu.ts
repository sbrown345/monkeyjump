import type { Canvas } from "../gfx/canvas.ts";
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
  textureCopies?: number;
}

// Why an app waits for the GPU in onUpdate: it is two lists behind, or the app changes a buffer.
export type GpuStall = "behind" | "buffer";

export interface GpuWork {
  us: number;
  share: number;
}

export function gpuWork(d: GpuDraw, costs: Record<string, Cost>, price?: PriceOf): GpuWork {
  const c = costs[d.key];
  const perList = c?.perList ?? (d.key === "Gpu.glyph.number" ? costs["Gpu.glyph"]?.perList : undefined);
  let us: number;
  if (price) {
    us = price(d.key, { pixels: d.pixels, rows: d.rows });
    if (d.image) {
      const { key, pixels, sine, bilinear } = d.image;
      const rate = price(key, { pixels }) + price("Gpu.image.rotation", { pixels }) * sine;
      us += bilinear ? Math.hypot(rate, price("Gpu.image.bilinear", { pixels })) : rate;
    }
    if (d.discardedPixels) us += price("Dc.clipDiscard", { pixels: d.discardedPixels });
  } else {
    us = c ? costOf(c, { pixels: d.pixels, rows: d.rows }) : 0;
    if (d.image) {
      const { key, pixels, sine, bilinear } = d.image;
      const ci = costs[key], cr = costs["Gpu.image.rotation"];
      const rate = (ci ? costOf(ci, { pixels }) : 0) + (cr ? costOf(cr, { pixels }) : 0) * sine;
      if (bilinear) {
        const cb = costs["Gpu.image.bilinear"];
        us += Math.hypot(rate, cb ? costOf(cb, { pixels }) : 0);
      } else us += rate;
    }
    if (d.discardedPixels) {
      const cd = costs["Dc.clipDiscard"];
      if (cd) us += costOf(cd, { pixels: d.discardedPixels });
    }
  }
  return { us: us > 0 ? us : 0, share: perList ? d.count / perList : 0 };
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
  private reading = new Set<Canvas>();
  private bufferUnchanged = false;

  constructor(private listDrawn?: (fromUs: number, toUs: number) => void) {}

  begin(us: number) {
    this.reading.clear();
    this.bufferUnchanged = true;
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

  reads(picture: Canvas) {
    this.reading.add(picture);
  }

  // Changing a picture that recorded draws still read makes the watch draw them first, and so does a frame's first change
  // to any buffer, which takes firstUs more (Gpu.firstChange). Returns how long the app waits, in µs.
  waitToChange(nowUs: number, picture: Canvas, firstUs = 0): number {
    const first = this.bufferUnchanged && firstUs > 0;
    if (!first && !this.reading.has(picture)) return 0;
    this.reading.clear();
    this.bufferUnchanged = false;
    return Math.max(0, this.finish(nowUs)) + (first ? firstUs : 0);
  }

  end(nowUs: number): number {
    this.bufferUnchanged = false;
    return this.finish(nowUs);
  }

  // Returns how long after nowUs the GPU finishes everything recorded.
  finish(nowUs: number): number {
    this.submit(nowUs, Infinity);
    return this.finishing.at(-1)! - nowUs;
  }

  private submit(nowUs: number, room = LISTS_IN_FLIGHT): number {
    this.finishing = this.finishing.filter((end) => end > nowUs);
    const startUs = this.finishing.length < room ? nowUs : this.finishing.shift()!;
    const fromUs = Math.max(startUs, this.finishing.at(-1) ?? 0);
    this.finishing.push(fromUs + this.listUs);
    if (this.listUs > 0) this.listDrawn?.(fromUs, fromUs + this.listUs);
    this.listUs = this.listShare = 0;
    return startUs - nowUs;
  }
}

type Point = readonly [number, number];

const clipX0 = new Float64Array(16), clipY0 = new Float64Array(16);
const clipX1 = new Float64Array(16), clipY1 = new Float64Array(16);

// The area of a convex quad inside a clip rectangle.
export function clippedArea(quad: Point[], clip: { x0: number; y0: number; xEnd: number; yEnd: number }): number {
  let n = quad.length;
  for (let i = 0; i < n; i++) {
    clipX0[i] = quad[i]![0];
    clipY0[i] = quad[i]![1];
  }
  let inX = clipX0, inY = clipY0, outX = clipX1, outY = clipY1;
  for (let pass = 0; pass < 4; pass++) {
    if (n === 0) return 0;
    const axis = pass >> 1;
    const limit = pass === 0 ? clip.x0 : pass === 1 ? clip.xEnd : pass === 2 ? clip.y0 : clip.yEnd;
    const sign = (pass & 1) === 0 ? 1 : -1;
    let m = 0;
    for (let i = 0; i < n; i++) {
      const j = i + 1 < n ? i + 1 : 0;
      const px = inX[i]!, py = inY[i]!, qx = inX[j]!, qy = inY[j]!;
      const dp = ((axis === 0 ? px : py) - limit) * sign;
      const dq = ((axis === 0 ? qx : qy) - limit) * sign;
      if (dp >= 0) {
        outX[m] = px;
        outY[m] = py;
        m++;
      }
      if (dp * dq < 0) {
        const t = dp / (dp - dq);
        outX[m] = px + t * (qx - px);
        outY[m] = py + t * (qy - py);
        m++;
      }
    }
    n = m;
    const tx = inX; inX = outX; outX = tx;
    const ty = inY; inY = outY; outY = ty;
  }
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const j = i + 1 < n ? i + 1 : 0;
    sum = sum + inX[i]! * inY[j]! - inX[j]! * inY[i]!;
  }
  return Math.abs(sum) / 2;
}
