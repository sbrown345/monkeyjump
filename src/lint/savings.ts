import { lineFor, type Prg } from "../prg/reader.ts";
import type { Profile } from "../sim/profile.ts";
import { OP, type CodeProfile } from "../vm/vm.ts";
import { analyzeBytecode, type BytecodeFunction } from "./bytecode.ts";
import { PRIVATE_NAME, shortFile } from "./lint.ts";
import { lintPerformance, PATTERNS, type Pattern } from "./perf.ts";

export interface Saving {
  file: string;
  lines: number[];
  function: string;
  kind: Exclude<Pattern, "method-lookup"> | "small-function";
  name: string;
  msPerFrame: number;
  advice: string;
}

const SMALL_FUNCTION_INSTRUCTIONS = 40;
const CALL_FRAME = new Set<number>([OP.ARGS, OP.ARGSRESERVE, OP.RETURN]);
const readable = (name: string) => name.replace(PRIVATE_NAME, "$1");

function callOverhead(prg: Prg, functions: BytecodeFunction[]) {
  const named = new Map<string, BytecodeFunction[]>();
  for (const fn of functions) named.set(fn.name, [...named.get(fn.name) ?? [], fn]);
  const lookups = new Map<number, number[]>();
  for (const { calls } of functions) {
    for (const [pc, { sym, target, lookup, native }] of calls) {
      if (native || lookup === undefined) continue;
      const byName = named.get(sym === undefined ? "" : prg.symbols.get(sym) ?? "") ?? [];
      const callee = target ?? (byName.length === 1 ? byName[0]!.pc : undefined);
      if (callee !== undefined) lookups.set(callee, [...lookups.get(callee) ?? [], lookup, pc]);
    }
  }
  return functions.flatMap((fn) => {
    const pcs = lookups.get(fn.pc);
    if (!pcs || fn.name === "<init>" || fn.instructions.length > SMALL_FUNCTION_INSTRUCTIONS) return [];
    return [{ fn, pcs: [...pcs, ...fn.instructions.filter(({ op }) => CALL_FRAME.has(op)).map(({ pc }) => pc)] }];
  });
}

export function possibleSavings(prg: Prg, costs: Profile, profile: CodeProfile, frames: number): Saving[] {
  const functions = analyzeBytecode(prg);
  const at = (pc: number, start = 0) => {
    const line = lineFor(prg, pc);
    return line && line.pc >= start ? line : undefined;
  };
  const ms = (pcs: number[]) => pcs.reduce((us, pc) => us + profile.bytecodeUs[pc]! + profile.nativeUs[pc]!, 0) / frames / 1000;
  const rows = new Map<string, Saving>();
  for (const { function: fn, source } of lintPerformance(prg, functions, costs, String)) {
    const { pattern, pc, pcs } = source;
    if (pattern === "method-lookup") continue;
    const msPerFrame = ms(pcs);
    if (!msPerFrame) continue;
    const line = at(pcs[0]!, pc);
    const name = readable(source.name.replace(/^:/, ""));
    const key = `${pc} ${pattern} ${name}`;
    const row = rows.get(key) ?? {
      file: line ? shortFile(line.file) : `pc ${pcs[0]}`, lines: [], function: readable(fn), kind: pattern, name, msPerFrame: 0, advice: PATTERNS[pattern],
    };
    if (line && !row.lines.includes(line.line)) row.lines.push(line.line);
    row.msPerFrame += msPerFrame;
    rows.set(key, row);
  }
  for (const { fn, pcs } of callOverhead(prg, functions)) {
    const msPerFrame = ms(pcs);
    if (!msPerFrame) continue;
    const line = at(fn.instructions[0]!.pc);
    rows.set(`${fn.pc} call`, {
      file: line ? shortFile(line.file) : `pc ${fn.pc}`, lines: line ? [line.line] : [], function: readable(fn.qualified), kind: "small-function",
      name: "calls to it", msPerFrame, advice: "Calling it costs this much on top of its own work. Write its body into the hottest caller.",
    });
  }
  for (const row of rows.values()) row.lines.sort((a, b) => a - b);
  return [...rows.values()].sort((a, b) => b.msPerFrame - a.msPerFrame);
}
