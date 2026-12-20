import { z } from "zod";
import type { PerfFinding } from "./perf.ts";
import type { Finding } from "./lint.ts";

const baselineSchema = z.strictObject({
  version: z.literal(1),
  device: z.string(),
  functions: z.record(z.string(), z.strictObject({
    findings: z.number().int().nonnegative(),
    sites: z.number().int().nonnegative(),
    weightedUs: z.number().nonnegative(),
  })),
});

type Baseline = z.infer<typeof baselineSchema>;

const round = (n: number) => Number(n.toFixed(4));

export function perfBaseline(device: string, perf: PerfFinding[]): Baseline {
  const totals = new Map<string, Baseline["functions"][string]>();
  for (const finding of perf) {
    const total = totals.get(finding.function) ?? { findings: 0, sites: 0, weightedUs: 0 };
    total.findings++;
    total.sites += finding.count;
    total.weightedUs = round(total.weightedUs + finding.usPerIteration * finding.loopDepth);
    totals.set(finding.function, total);
  }
  return { version: 1, device, functions: Object.fromEntries([...totals].sort(([a], [b]) => a.localeCompare(b, "en"))) };
}

export function checkPerfBaseline(current: Baseline, json: unknown): Finding[] {
  const previous = baselineSchema.parse(json);
  if (previous.device !== current.device) throw new Error(`Performance baseline is for ${previous.device}. The selected device is ${current.device}.`);
  const findings: Finding[] = [];
  for (const [fn, now] of Object.entries(current.functions)) {
    const before = Object.hasOwn(previous.functions, fn) ? previous.functions[fn]! : { findings: 0, sites: 0, weightedUs: 0 };
    if (now.findings <= before.findings && now.sites <= before.sites && now.weightedUs <= before.weightedUs) continue;
    findings.push({
      severity: "error", rule: "perf-baseline",
      message: `${fn}: findings ${before.findings} -> ${now.findings}, sites ${before.sites} -> ${now.sites}, depth-weighted µs ${before.weightedUs} -> ${now.weightedUs}.`,
    });
  }
  return findings;
}
