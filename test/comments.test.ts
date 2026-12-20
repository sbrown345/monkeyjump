import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BASELINE, counts, extractRepo } from "../tools/comments.ts";

const ROOT = join(import.meta.dir, "..");

// A ratchet: comment counts may only go down, and the baseline follows them down.
// AGENTS.md ("Comments") says which comments earn a place.
test("comment counts match test/comment-baseline.json", () => {
  const base = JSON.parse(readFileSync(join(ROOT, BASELINE), "utf8")) as ReturnType<typeof counts>;
  const now = counts(extractRepo(ROOT));
  const problems: string[] = [];
  for (const f of new Set([...Object.keys(base.files), ...Object.keys(now.files)])) {
    const was = base.files[f] ?? 0;
    const is = now.files[f] ?? 0;
    if (is > was) problems.push(`${f}: ${is} comments, baseline ${was}. Put the fact in a name, type, test or fixtures/semantics line; if only prose can carry it (AGENTS.md "Comments"), raise the baseline in the same change.`);
    if (is < was) problems.push(`${f}: ${is} comments, baseline ${was}. Lower the baseline: bun tools/comments.ts --write-baseline`);
  }
  if (now.timings > base.timings) problems.push(`${now.timings} comments quote a timing or ratio, baseline ${base.timings}. Name the profile key instead of copying its number.`);
  if (now.timings < base.timings) problems.push(`timings: ${now.timings}, baseline ${base.timings}. Lower the baseline: bun tools/comments.ts --write-baseline`);
  expect(problems).toEqual([]);
});
