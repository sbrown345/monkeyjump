import { lineFor, type Prg } from "../prg/reader.ts";
import { OP, type CodeProfile } from "../vm/vm.ts";
import { analyzeBytecode, type BytecodeFunction } from "./bytecode.ts";
import { PRIVATE_NAME, shortFile } from "./lint.ts";
import { fieldEffects, type Targets } from "./perf.ts";

export interface RepeatedRead {
  file: string;
  lines: number[];
  function: string;
  name: string;
  msPerFrame: number;
}

type Known = Map<string, { slot: number | undefined; syms: number[] }>;

const RUNS_APP_CODE = new Set(["invoke", "sort", "pushView", "switchToView", "popView"]);

function forgetField(known: Known, sym: number | undefined) {
  if (sym === undefined) known.clear();
  else for (const [key, { syms }] of known) if (syms.includes(sym)) known.delete(key);
}

function knownOnEveryPath([first, ...rest]: (Known | undefined)[]): Known {
  if (!first || rest.includes(undefined)) return new Map();
  return new Map([...first].filter(([key]) => rest.every((other) => other!.has(key))));
}

function repeatsIn(fn: BytecodeFunction, effects: Map<number, Set<number | undefined>>, targetsOf: Targets): Map<number, number[]> {
  const from = new Map<number, number[]>();
  for (const [pc, edges] of fn.edges) for (const to of edges) from.set(to, [...from.get(to) ?? [], pc]);
  const lookups = new Set([...fn.calls.values()].map((call) => call.lookup));
  const after = new Map<number, Known>();
  const repeats = new Map<number, number[]>();
  for (const { pc, op, a, b } of fn.instructions) {
    if (!fn.edges.has(pc)) continue;
    const known = pc === fn.pc ? new Map() as Known : knownOnEveryPath((from.get(pc) ?? []).map((parent) => after.get(parent)));
    const path = fn.reads.get(pc)?.path;
    const read = path ? { slot: path[0], syms: path.slice(1) } : op === OP.FINDFIELD ? { slot: undefined, syms: [a, b] } : undefined;
    if (read && !lookups.has(pc)) {
      const key = JSON.stringify([read.slot ?? null, read.syms]);
      if (known.has(key)) repeats.set(pc, read.syms);
      else known.set(key, read);
    }
    if (op === OP.SETLOCAL) for (const [key, { slot }] of known) if (slot === a) known.delete(key);
    if (op === OP.SETFIELD) forgetField(known, fn.writes.get(pc)?.sym);
    if (op === OP.CALL || op === OP.CALLSELF0 || op === OP.NEWOBJECT) {
      const call = fn.calls.get(pc);
      const targets = call ? targetsOf(call) : "anything";
      if (targets === "anything") known.clear();
      else for (const target of targets) for (const sym of effects.get(target) ?? [undefined]) forgetField(known, sym);
    }
    after.set(pc, known);
  }
  return repeats;
}

export function repeatedReads(prg: Prg, profile: CodeProfile, frames: number): RepeatedRead[] {
  const functions = analyzeBytecode(prg);
  const named = new Map<string, number[]>();
  for (const fn of functions) named.set(fn.name, [...named.get(fn.name) ?? [], fn.pc]);
  const targetsOf: Targets = ({ sym, target, native }) => {
    const name = sym === undefined ? undefined : prg.symbols.get(sym);
    if (name === undefined) return target !== undefined ? [target] : native ? [] : "anything";
    if (RUNS_APP_CODE.has(name)) return "anything";
    return name === "<init>" && target !== undefined ? [target] : named.get(name) ?? [];
  };
  const effects = fieldEffects(functions, targetsOf);
  const rows = new Map<string, RepeatedRead>();
  for (const fn of functions) {
    for (const [pc, syms] of repeatsIn(fn, effects, targetsOf)) {
      const us = profile.bytecodeUs[pc]!;
      if (!us) continue;
      const line = lineFor(prg, pc);
      const known = line && line.pc >= fn.pc ? line : undefined;
      const name = syms.map((sym) => prg.symbols.get(sym) ?? `sym${sym}`).join(".").replace(PRIVATE_NAME, "$1").replace(/^globals\//, "");
      const key = `${fn.pc} ${name}`;
      const row = rows.get(key) ?? { file: known ? shortFile(known.file) : `pc ${pc}`, lines: [], function: fn.qualified.replace(PRIVATE_NAME, "$1"), name, msPerFrame: 0 };
      if (known && !row.lines.includes(known.line)) row.lines.push(known.line);
      row.msPerFrame += us / frames / 1000;
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort((x, y) => y.msPerFrame - x.msPerFrame);
}
