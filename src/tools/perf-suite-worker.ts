import { formatCrash, Session } from "../session.ts";
import { captureProfile } from "./prof.ts";
import type { SuiteJob, SuiteJobResult } from "./perf-suite.ts";
import { PerfTrace } from "../sim/perf-trace.ts";

declare const self: Worker;

self.onmessage = (ev: MessageEvent) => {
  const { prg, device, watchdog, scenario } = ev.data as SuiteJob;
  const t0 = performance.now();
  let out: SuiteJobResult;
  try {
    const s = new Session(prg, { deviceId: device, watchdog, logFile: false, perfTrace: new PerfTrace(), profileCode: scenario.frames === undefined && scenario.measure === undefined, assume: scenario.assume }).start();
    try {
      out = { name: scenario.name, profile: captureProfile(s, scenario)("fn"), wallMs: performance.now() - t0 };
    } catch (e) {
      out = { name: scenario.name, error: s.sim.crash ? formatCrash(s.sim.crash) : (e as Error).message, wallMs: performance.now() - t0 };
    }
  } catch (e) {
    out = { name: scenario.name, error: (e as Error).message, wallMs: performance.now() - t0 };
  }
  postMessage(out);
};
