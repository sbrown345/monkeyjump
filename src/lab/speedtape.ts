import { Gpu, gpuWork, presentUs, pricesIn, type CostSize, type GpuDraw } from "../sim/gpu.ts";
import type { Cost } from "../sim/profile.ts";
import type { Simulator } from "../sim/sim.ts";

type Costs = Record<string, Cost>;

/** `plainUs` leaves out the waits for the GPU and `calls`, which a replay charges anew. */
export interface Step { plainUs: number; calls: { key: string; size: CostSize }[]; draw?: GpuDraw }
export type Tape = Step[];

export class Recorder {
  private marks: { atUs: number; calls: Step["calls"]; callsUs: number; waitedUs: number; draw?: GpuDraw }[] = [];
  private calls: Step["calls"] = [];
  private callsUs = 0;

  constructor(private sim: Simulator, repriced: ReadonlySet<string>) {
    const cost = sim.cost.bind(sim), queueOnGpu = sim.queueOnGpu.bind(sim);
    sim.cost = (key, size) => {
      const us = cost(key, size);
      if (repriced.has(key)) {
        this.calls.push({ key, size: { ...size } });
        this.callsUs += us;
      }
      return us;
    };
    sim.queueOnGpu = (draw) => {
      const atUs = sim.now();
      queueOnGpu(draw);
      this.mark(atUs, sim.now() - atUs, draw);
    };
  }

  mark(atUs = this.sim.now(), waitedUs = 0, draw?: GpuDraw) {
    this.marks.push({ atUs, calls: this.calls, callsUs: this.callsUs, waitedUs, draw });
    this.calls = [];
    this.callsUs = 0;
  }

  takeSteps(fromUs: number, toUs: number): Tape {
    this.mark(toUs);
    const mine = this.marks.filter((m) => m.atUs >= fromUs && m.atUs <= toUs);
    this.marks = [];
    let free = fromUs;
    return mine.map(({ atUs, calls, callsUs, waitedUs, draw }) => {
      const plainUs = atUs - free - callsUs;
      free = atUs + waitedUs;
      return { plainUs, calls, draw };
    });
  }
}

export function replayFrame(tape: Tape, costs: Costs): { workUs: number; gapUs: number } {
  const gpu = new Gpu();
  gpu.begin(costs["Gpu.frameStart"]?.us ?? 0);
  const workUs = replayApp(tape, costs, gpu, 0);
  return { workUs, gapUs: presentUs(0, workUs, gpu.finish(workUs), costs).us };
}

export function replayApp(tape: Tape, costs: Costs, gpu: Gpu, startUs: number): number {
  const price = pricesIn(costs);
  let now = startUs;
  for (const { plainUs, calls, draw } of tape) {
    now += plainUs;
    for (const c of calls) now += price(c.key, c.size);
    if (draw) now += gpu.record(now, gpuWork(draw, costs, price));
  }
  return now;
}
