// Counts explicit `any` per TypeScript file (comments and string literals don't count).
//   bun tools/any.ts                   print the counts
//   bun tools/any.ts --write-baseline  rewrite test/any-baseline.json
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { codeOnly, sourceFiles } from "./comments.ts";

export const ANY_BASELINE = "test/any-baseline.json";
const ANY = new RegExp("(?<!\\.)\\bany\\b", "g");
const STRINGS = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g;

export function anyCounts(repo: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of sourceFiles(repo).filter((f) => f.endsWith(".ts"))) {
    const code = codeOnly(readFileSync(join(repo, f), "utf8"), f).replace(STRINGS, '""');
    const n = code.match(ANY)?.length ?? 0;
    if (n) out[f] = n;
  }
  return Object.fromEntries(Object.entries(out).sort());
}

if (import.meta.main) {
  const repo = join(import.meta.dir, "..");
  const counts = anyCounts(repo);
  if (process.argv.includes("--write-baseline")) writeFileSync(join(repo, ANY_BASELINE), JSON.stringify(counts, null, 2) + "\n");
  console.log(counts, Object.values(counts).reduce((a, b) => a + b, 0));
}
