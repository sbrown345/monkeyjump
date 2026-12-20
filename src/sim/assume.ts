import { analyzeBytecode } from "../lint/bytecode.ts";
import type { Prg } from "../prg/reader.ts";

export interface Assumption {
  fn: string;
  us: number;
}

export interface AssumedFn extends Assumption {
  calls: number;
  nested: number;
}

export const ASSUMED_PREFIX = "assumed ";

export function assumedText(list: readonly AssumedFn[]): string {
  const calls = (a: AssumedFn) => {
    if (!a.calls && !a.nested) return "never called, so it changed nothing";
    return `${a.calls} call${a.calls === 1 ? "" : "s"}${a.nested ? `, and ${a.nested} more inside assumed calls that cost nothing extra` : ""}`;
  };
  return list.map((a) => `${a.fn} = ${a.us / 1000} ms a call (${calls(a)})`).join("; ");
}

function pcByProfName(prg: Prg): Map<string, number> {
  const names = new Map<string, number>();
  for (const f of analyzeBytecode(prg)) {
    if (f.qualified.startsWith("shared ")) continue;
    names.set(f.qualified.replace(/^globals[/.]/, "").replaceAll("/", "."), f.pc);
  }
  return names;
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}

function nearNames(name: string, names: Iterable<string>): string[] {
  const want = name.toLowerCase();
  const method = want.split(".").pop()!;
  return [...names]
    .map((n) => ({ n, d: n.toLowerCase().split(".").pop() === method ? 0 : editDistance(want, n.toLowerCase()) }))
    .sort((a, b) => a.d - b.d || a.n.localeCompare(b.n, "en"))
    .slice(0, 5)
    .map(({ n }) => n);
}

export function resolveAssumptions(prg: Prg, list: readonly Assumption[]): Map<number, AssumedFn> {
  const names = pcByProfName(prg);
  const byPc = new Map<number, AssumedFn>();
  for (const a of list) {
    const pc = names.get(a.fn);
    if (pc === undefined) throw new Error(`--assume: no function ${a.fn} in this app (names as mj prof --by fn prints them; near: ${nearNames(a.fn, names.keys()).join(", ")})`);
    byPc.set(pc, { ...a, calls: 0, nested: 0 });
  }
  return byPc;
}
