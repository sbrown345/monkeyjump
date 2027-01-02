import type { Canvas } from "../../gfx/canvas.ts";
import { Gpu, type GpuStall, type GpuWork, presentUs } from "../../sim/gpu.ts";
import type { Cost } from "../../sim/profile.ts";
import type { Draw, Shot } from "./recorder.ts";

export type GpuStep =
  | { kind: "record"; atUs: number; waitedUs: number; work: GpuWork }
  | { kind: "read"; atUs: number; waitedUs: 0; picture: Canvas }
  | { kind: "change"; atUs: number; waitedUs: number; picture: Canvas; firstUs: number };

// One call into the watch that draws, from its start to its return.
export interface DrawCall { fromUs: number; toUs: number; draws: Draw[]; steps: GpuStep[] }

// What the app and the GPU did in a frame, in order, with the app's own work in the gaps between.
export interface FramePlan { startUs: number; workedToUs: number; frameStartUs: number; costs: Record<string, Cost>; calls: DrawCall[] }

export interface GpuList { fromUs: number; toUs: number; draws: Draw[] }
export interface Wait { fromUs: number; toUs: number; why: GpuStall; draw: Draw | undefined }
export interface Played { us: number; workedToUs: number; gpuDoneUs: number; floorWaitUs: number; lists: GpuList[]; waits: Wait[] }

const NONE: ReadonlySet<Draw> = new Set();

// Plays a frame's steps again, leaving some draws out. What the app does between them stays as it was.
export function playFrame({ startUs, workedToUs, frameStartUs, costs, calls }: FramePlan, without = NONE): Played {
  const lists: GpuList[] = [], waits: Wait[] = [];
  let recorded: Draw[] = [], laterUs = 0;
  const gpu = new Gpu((fromUs, toUs) => { lists.push({ fromUs, toUs, draws: recorded }); recorded = []; });
  gpu.begin(frameStartUs);
  for (const call of calls) {
    if (call.draws.length && call.draws.every((d) => without.has(d))) { laterUs -= call.toUs - call.fromUs; continue; }
    for (const step of call.steps) {
      const nowUs = step.atUs + laterUs;
      if (step.kind === "read") { gpu.reads(step.picture); continue; }
      const waitUs = step.kind === "record" ? gpu.record(nowUs, step.work) : gpu.waitToChange(nowUs, step.picture, step.firstUs);
      if (step.kind === "record") recorded.push(...call.draws);
      if (waitUs > 0) waits.push({ fromUs: nowUs, toUs: nowUs + waitUs, why: step.kind === "record" ? "behind" : "buffer", draw: call.draws[0] });
      laterUs += waitUs - step.waitedUs;
    }
  }
  const workedUs = workedToUs + laterUs, gpuUs = gpu.end(workedUs), { us, floorWaitUs } = presentUs(startUs, workedUs, gpuUs, costs);
  return { us: workedUs + us - startUs, workedToUs: workedUs, gpuDoneUs: workedUs + gpuUs, floorWaitUs, lists, waits };
}

export const usWithout = (shot: Shot, draws: Iterable<Draw>) => playFrame(shot.plan, new Set(draws)).us;

// The draws to the screen with no pixel left in the picture, because later ones cover them or they fall outside the glass.
export function hiddenDraws({ screen: { canvas: { w, h }, draws } }: Shot, round: boolean): Draw[] {
  const covered = new Uint8Array(w * h), hidden: Draw[] = [], r = w / 2;
  if (round && w === h) for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if ((x + 0.5 - r) ** 2 + (y + 0.5 - r) ** 2 > r * r) covered[i] = 1;
  for (const d of draws.toReversed()) {
    if (d.off) continue;
    let seen = false;
    for (let y = 0, s = 0; y < d.h; y++) for (let x = 0, t = (y + d.y) * w + d.x; x < d.w; x++, s++, t++) {
      const alpha = d.px[s]! >>> 24;
      if (!alpha || covered[t]) continue;
      seen = true;
      if (alpha === 255) covered[t] = 1;
    }
    if (!seen) hidden.unshift(d);
  }
  return hidden;
}
