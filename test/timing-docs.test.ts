import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";

const ROOT = join(import.meta.dir, "..");
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const { measuredOn } = JSON.parse(read(`profiles/${DEFAULT_DEVICE}.json`)) as { measuredOn: { firmware: string; ciq: string; build: string } };

test("the docs name the firmware and probe build the current timings come from: after a refit, check their figures and update these lines", () => {
  expect(read("WATCH-PERF.md")).toContain(`(\`${DEFAULT_DEVICE}\`), firmware ${measuredOn.firmware}, Connect IQ ${measuredOn.ciq}, MJ Probe build ${measuredOn.build}`);
  expect(read("docs/accuracy.md")).toContain(`MJ Probe build ${measuredOn.build} on firmware ${measuredOn.firmware}`);
  expect(read("docs/profiling.md")).toContain(`on firmware ${measuredOn.firmware} (MJ Probe build ${measuredOn.build}`);
  expect(read("skills/monkeyjump/perf.md")).toContain(`with firmware ${measuredOn.firmware}. WATCH-PERF.md has the numbers`);
});

test("every dated result in WATCH-PERF.md says which firmware it ran on", () => {
  const settled = read("WATCH-PERF.md").split("\n").filter((l) => l.startsWith("## Settled by"));
  expect(settled.length).toBeGreaterThan(5);
  expect(settled.filter((l) => !/firmware (\d+\.\d+|not recorded)/.test(l))).toEqual([]);
});
