import type { LoopResult } from "../probe/fit.ts";
import { DUR_MS } from "../probe/gen.ts";
import { Gpu } from "../sim/gpu.ts";
import type { Cost } from "../sim/profile.ts";
import { openProbe } from "../probe/open.ts";
import { Recorder, replayApp, type Tape } from "./speedtape.ts";

export interface TapedLoop { name: string; pass: Tape; perPass: number; watch: { n: number; ms: number } }

const WARM_PASS = 1;

export function tapeLoops(prg: string, namesInPrgOrder: readonly string[], device: string, results: readonly LoopResult[], repriced: ReadonlySet<string>): TapedLoop[] {
  const { sim, view } = openProbe(prg, device);
  const recorder = new Recorder(sim, repriced);
  const byName = new Map(results.map((r) => [r.name, r]));
  let timerUs: number[] = [], passes: Tape[] = [];
  const afterNative = sim.afterNative.bind(sim);
  sim.afterNative = (fn, ...call) => {
    afterNative(fn, ...call);
    if (fn.name !== "getTimer") return;
    const now = sim.now(), was = timerUs.at(-1);
    const pass = recorder.takeSteps(was ?? now, now);
    if (was !== undefined) passes.push(pass);
    timerUs.push(now);
  };
  return namesInPrgOrder.flatMap((name, i) => {
    const r = byName.get(name);
    if (!r) return [];
    timerUs = [];
    passes = [];
    sim.screenDc.reset();
    const [units] = sim.callback(`l${i}`, () => sim.invoke(view, `l${i}`, [sim.screenDc.obj()])) as [number, number];
    if (sim.crash) throw new Error(`probe loop ${name} crashed in the simulator: ${sim.crash.kind} ${sim.crash.detail}`);
    const pass = passes[WARM_PASS];
    return pass?.some((s) => s.draw) ? [{ name, pass, perPass: units / passes.length, watch: { n: r.n, ms: r.ms } }] : [];
  });
}

export function loopUsPerDraw({ pass, perPass, watch }: TapedLoop, costs: Record<string, Cost>): number {
  const gpu = new Gpu();
  gpu.begin(costs["Gpu.frameStart"]?.us ?? 0);
  const passCap = watch.ms < DUR_MS ? watch.n : Infinity;
  let now = 0, n = 0;
  while (now < DUR_MS * 1000 && n < passCap) {
    now = replayApp(pass, costs, gpu, now);
    n += perPass;
  }
  return now / n;
}
