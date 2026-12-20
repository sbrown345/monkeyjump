import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ANY_BASELINE, anyCounts } from "../tools/any.ts";

const ROOT = join(import.meta.dir, "..");

// tsc can't forbid an explicit `any`, so this ratchet does: counts only go down.
test("explicit any counts match test/any-baseline.json", () => {
  const base = JSON.parse(readFileSync(join(ROOT, ANY_BASELINE), "utf8")) as Record<string, number>;
  const now = anyCounts(ROOT);
  const problems: string[] = [];
  for (const f of new Set([...Object.keys(base), ...Object.keys(now)])) {
    const was = base[f] ?? 0;
    const is = now[f] ?? 0;
    if (is > was) problems.push(`${f}: ${is} explicit any, baseline ${was}. Use unknown and narrow it, or a real type.`);
    if (is < was) problems.push(`${f}: ${is} explicit any, baseline ${was}. Lower the baseline: bun tools/any.ts --write-baseline`);
  }
  expect(problems).toEqual([]);
});
