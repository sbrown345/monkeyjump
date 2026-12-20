import { lineFor, type Prg } from "../prg/reader.ts";
import { OP_NAMES, type CodeProfile } from "../vm/vm.ts";

export const PROFILE_GROUPS = ["fn", "line", "op"] as const;
export const NO_BYTECODE_CALLER = "(no bytecode caller)";
export type ProfileGroup = typeof PROFILE_GROUPS[number];

export interface ProfileCost {
  bytecodeMs: number;
  nativeMs: number;
  totalMs: number;
}

export interface ProfileRow extends ProfileCost {
  key: string;
}

export function codeRows(prg: Prg, profile: CodeProfile, by: ProfileGroup, usPerUnit: number): ProfileRow[] {
  const rows = new Map<string, { bytecodeUs: number; nativeUs: number }>();
  for (let pc = 0; pc < profile.bytecodeUs.length; pc++) {
    const bytecodeUs = profile.bytecodeUs[pc]!;
    const nativeUs = profile.nativeUs[pc]!;
    if (!bytecodeUs && !nativeUs) continue;
    let key = NO_BYTECODE_CALLER;
    if (pc < prg.code.length) {
      if (by === "op") {
        const op = prg.code[pc]!;
        key = OP_NAMES[op] ?? `op${op}`;
      } else {
        const entry = profile.functionPc[pc]!;
        const fn = profile.functions.get(entry);
        const owner = fn?.owner?.path.replace(/^globals(?:\/|$)/, "").replaceAll("/", ".");
        key = fn ? (owner ? `${owner}.${fn.name}` : fn.name) : `pc ${entry}`;
        if (by === "line") {
          const line = lineFor(prg, pc);
          key = line && line.pc >= entry ? `${line.file}:${line.line} ${key}` : `(no source line) ${key}`;
        }
      }
    }
    let row = rows.get(key);
    if (!row) rows.set(key, row = { bytecodeUs: 0, nativeUs: 0 });
    row.bytecodeUs += bytecodeUs;
    row.nativeUs += nativeUs;
  }
  for (const [key, nativeUs] of profile.assumedUs) rows.set(key, { bytecodeUs: 0, nativeUs });
  return [...rows].map(([key, { bytecodeUs, nativeUs }]) => ({
    key,
    bytecodeMs: bytecodeUs / usPerUnit,
    nativeMs: nativeUs / usPerUnit,
    totalMs: (bytecodeUs + nativeUs) / usPerUnit,
  })).sort((a, b) => b.totalMs - a.totalMs || a.key.localeCompare(b.key, "en"));
}

export function mergeCodeProfile(target: CodeProfile, captured: CodeProfile) {
  for (let pc = 0; pc < captured.bytecodeUs.length; pc++) {
    const bytecodeUs = captured.bytecodeUs[pc]!;
    const nativeUs = captured.nativeUs[pc]!;
    if (!bytecodeUs && !nativeUs) continue;
    target.bytecodeUs[pc]! += bytecodeUs;
    target.nativeUs[pc]! += nativeUs;
    target.functionPc[pc] = captured.functionPc[pc]!;
  }
  for (const [pc, fn] of captured.functions) target.functions.set(pc, fn);
  for (const [key, us] of captured.assumedUs) target.assumedUs.set(key, (target.assumedUs.get(key) ?? 0) + us);
}
