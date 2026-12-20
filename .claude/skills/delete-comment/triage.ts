// Comment triage around tools/comments.ts.
//   bun .claude/skills/delete-comment/triage.ts shard <dir> [paths...]  number the comments under paths, split into shards
//   bun .claude/skills/delete-comment/triage.ts merge <dir>             check every shard's verdicts, join, tally
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { extractRepo } from "../../../tools/comments.ts";

export const CATS = ["tautology", "stale", "excuse", "external", "rationale", "decision", "contract", "directive"];
export const ACTIONS = ["delete", "keep", "trim", "reshape", "fixture", "issue", "readme"];
const SHARD_SIZE = 180;

const repo = join(import.meta.dir, "../../..");
const [cmd, dir, ...paths] = process.argv.slice(2);
if (!dir) throw new Error("usage: triage.ts shard|merge <dir> [paths...]");
const readJsonl = (p: string) => readFileSync(p, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));

if (cmd === "shard") {
  mkdirSync(dir, { recursive: true });
  const all = extractRepo(repo)
    .filter((c) => !paths.length || paths.some((p) => c.file === p || c.file.startsWith(p.replace(/\/?$/, "/"))))
    .map((c, k) => ({ id: `c${k}`, ...c }));
  const byFile = new Map<string, typeof all>();
  for (const c of all) byFile.set(c.file, [...(byFile.get(c.file) ?? []), c]);
  const shards: (typeof all)[] = [[]];
  for (const list of byFile.values()) {
    if (shards.at(-1)!.length + list.length > SHARD_SIZE && shards.at(-1)!.length) shards.push([]);
    shards.at(-1)!.push(...list);
  }
  shards.forEach((s, k) => writeFileSync(join(dir, `shard-${k}.jsonl`), s.map((c) => JSON.stringify(c)).join("\n") + "\n"));
  console.log(`${all.length} comments in ${shards.length} shards under ${dir}`);
} else if (cmd === "merge") {
  const problems: string[] = [];
  const joined: Record<string, unknown>[] = [];
  for (const f of readdirSync(dir).filter((f) => /^shard-\d+\.jsonl$/.test(f))) {
    const ins = readJsonl(join(dir, f));
    let outs: Record<string, string>[] = [];
    try { outs = readJsonl(join(dir, f.replace(".jsonl", ".out.jsonl"))); } catch { problems.push(`${f}: no verdicts`); continue; }
    const byId = new Map(outs.map((o) => [o.id, o]));
    if (byId.size !== outs.length) problems.push(`${f}: duplicate ids`);
    for (const o of outs) if (!CATS.includes(o.cat!) || !ACTIONS.includes(o.action!)) problems.push(`${f}: bad label ${JSON.stringify(o)}`);
    for (const i of ins) {
      const o = byId.get(i.id);
      if (!o) problems.push(`${f}: no verdict for ${i.id}`);
      else joined.push({ ...i, ...o, lines: i.kind === "trailing" ? 0 : i.endLine - i.line + 1 });
    }
  }
  writeFileSync(join(dir, "triage.jsonl"), joined.map((x) => JSON.stringify(x)).join("\n") + "\n");
  const tally = (key: string) => {
    const t: Record<string, { n: number; lines: number }> = {};
    for (const x of joined) { const k = String(x[key]); t[k] ??= { n: 0, lines: 0 }; t[k].n++; t[k].lines += x.lines as number; }
    return t;
  };
  console.table(tally("cat"));
  console.table(tally("action"));
  if (problems.length) { console.log(problems.join("\n")); process.exit(1); }
} else throw new Error(`unknown command ${cmd}`);
