// Worker for mj test: runs its share of tests, each in a fresh simulator.
import { runOne } from "./test.ts";
import type { TestResult } from "./unit-tests.ts";

declare const self: Worker;

self.onmessage = (ev: MessageEvent) => {
  const { prg, device, tests, logFile } = ev.data as { prg: string; device: string; tests: { name: string; index: number }[]; logFile: boolean };
  const out: TestResult[] = [];
  for (const t of tests) {
    try {
      out.push(runOne(prg, device, t.index, t.name, logFile));
    } catch (e) {
      out.push({ index: t.index, name: t.name, status: "ERROR", detail: `simulator: ${(e as Error).message}`, watchMs: 0, ops: 0, log: [] });
    }
  }
  postMessage(out);
};
