import { opClass } from "../sim/op-class.ts";
import type { Prg } from "../prg/reader.ts";
import { OP_WEIGHT_BY_NAME, type Profile } from "../sim/profile.ts";
import { OP, OP_GETFIELDK_PRIM, OP_NAMES } from "../vm/vm.ts";
import type { BytecodeFunction } from "./bytecode.ts";
import type { Finding } from "./lint.ts";

export const PATTERNS = {
  "field-read": "Cache in a local before the loop if the field stays unchanged across calls.",
  "method-lookup": "Move or batch the call if possible. For hot app helpers, consider inlining.",
  "loop-condition": "Cache a stable bound before the loop, or inline a cheap predicate.",
  "allocation": "Allocate before the loop and reuse the object or container.",
  "conversion": "Convert before the loop or keep the loop values in the target numeric type.",
  "string-concat": "Defer string construction until after the loop or build the text less often.",
  "dictionary-write": "Write an entry only when its value changes, or use indexed storage for fixed keys.",
};

export type Pattern = keyof typeof PATTERNS;

interface Loop {
  header: number;
  body: Set<number>;
  depth: number;
  fieldWrites: Set<number | undefined>;
  localWrites: Set<number>;
}

export interface PerfFinding extends Finding {
  function: string;
  count: number;
  loopDepth: number;
  usPerIteration: number;
  source: { pattern: Pattern; name: string; pc: number; pcs: number[] };
}

const LOOKUP = new Set<number>([OP.GETFIELDK, OP.GETLOCALFIELD]);
const ALLOC = new Set<number>([OP.NEWARRAY, OP.NEWDICT, OP.NEWBYTES, OP.NEWOBJECT, OP.PUSHARRAY, OP.PUSHDICT, OP.PUSHBYTES]);
const END_GUARD = new Set<number>([OP.SETLOCAL, OP.SETFIELD, OP.SETINDEX, OP.SETINDEXKEEP, OP.POP]);

type Call = BytecodeFunction["calls"] extends Map<number, infer C> ? C : never;
export type Targets = (call: Call) => number[] | "anything";

export function fieldEffects(functions: BytecodeFunction[], targetsOf: Targets = ({ target }) => target === undefined ? [] : [target]): Map<number, Set<number | undefined>> {
  const writes = new Map<number, Set<number | undefined>>();
  const callers = new Map<number, Set<number>>();
  for (const fn of functions) {
    writes.set(fn.pc, new Set([...fn.writes.values()].map((write) => write.sym)));
    for (const call of fn.calls.values()) {
      const targets = targetsOf(call);
      if (targets === "anything") writes.get(fn.pc)!.add(undefined);
      else for (const target of targets) {
        const parents = callers.get(target) ?? new Set<number>();
        parents.add(fn.pc);
        callers.set(target, parents);
      }
    }
  }
  const pending = new Set(writes.keys());
  for (const callee of pending) {
    pending.delete(callee);
    for (const caller of callers.get(callee) ?? []) {
      const changes = writes.get(caller)!;
      const before = changes.size;
      for (const field of writes.get(callee)!) changes.add(field);
      if (changes.size > before) pending.add(caller);
    }
  }
  return writes;
}

function loopsOf(fn: BytecodeFunction, effects: Map<number, Set<number | undefined>>): Loop[] {
  const prev = new Map<number, number[]>();
  const headers = new Map<number, number[]>();
  const jsrs = new Set(fn.instructions.filter((ins) => ins.op === OP.CALLSUB).map((ins) => ins.pc));
  for (const [pc, edges] of fn.edges) {
    for (const to of edges) {
      const parents = prev.get(to) ?? [];
      parents.push(pc);
      prev.set(to, parents);
      if (to <= pc && !jsrs.has(pc)) {
        const latches = headers.get(to) ?? [];
        latches.push(pc);
        headers.set(to, latches);
      }
    }
  }
  const loops = [...headers].map(([header, latches]) => {
    const body = new Set([header]);
    const todo = [...latches];
    while (todo.length) {
      const pc = todo.pop()!;
      if (pc < header || body.has(pc)) continue;
      body.add(pc);
      todo.push(...prev.get(pc) ?? []);
    }
    const last = Math.max(...latches);
    const fieldWrites = new Set<number | undefined>();
    const localWrites = new Set<number>();
    for (const ins of fn.instructions) {
      if (ins.pc < header || ins.pc > last || !fn.edges.has(ins.pc)) continue;
      if (ins.op === OP.SETLOCAL) localWrites.add(ins.a);
      if (ins.op === OP.SETFIELD) fieldWrites.add(fn.writes.get(ins.pc)?.sym);
      const callee = fn.calls.get(ins.pc)?.target;
      if (callee !== undefined) for (const sym of effects.get(callee) ?? []) fieldWrites.add(sym);
    }
    return { header, body, depth: 1, fieldWrites, localWrites };
  });
  for (const loop of loops) {
    loop.depth += loops.filter((outer) => outer !== loop && outer.body.size > loop.body.size && [...loop.body].every((pc) => outer.body.has(pc))).length;
  }
  return loops.sort((a, b) => b.depth - a.depth);
}

function guardCalls(fn: BytecodeFunction, loop: Loop, byPc: Map<number, BytecodeFunction["instructions"][number]>): Set<number> {
  const calls = new Set<number>();
  for (const ins of fn.instructions) {
    if (ins.pc < loop.header || !loop.body.has(ins.pc)) continue;
    if (END_GUARD.has(ins.op)) break;
    if (fn.edges.get(ins.pc)?.some((to) => !loop.body.has(to))) {
      for (const call of fn.conditions.get(ins.pc) ?? []) calls.add(call);
    }
  }
  for (const [pc, dependencies] of fn.conditions) {
    if (!loop.body.has(pc)) continue;
    const edges = fn.edges.get(pc) ?? [];
    if (!edges.some((to) => !loop.body.has(to))) continue;
    const repeats = edges.some((to) => {
      const next = byPc.get(to);
      return to === loop.header || ((next?.op === OP.GOTO || next?.op === OP.GOTOFAR) && next.target === loop.header);
    });
    if (repeats) for (const call of dependencies) calls.add(call);
  }
  return calls;
}

export function lintPerformance(
  prg: Prg, functions: BytecodeFunction[], profile: Profile, where: (pc: number) => string,
): PerfFinding[] {
  const costs = profile.costs;
  const cost = (op: number) => costs[`op.${opClass(op)}`]?.us ?? costs["op.simple"]?.us
    ?? (costs.bytecode?.us ?? 1) * (OP_WEIGHT_BY_NAME[OP_NAMES[op] ?? ""] ?? 1);
  const findings: PerfFinding[] = [];
  const effects = fieldEffects(functions);
  for (const fn of functions) {
    const loops = loopsOf(fn, effects);
    if (!loops.length) continue;
    const byPc = new Map(fn.instructions.map((ins) => [ins.pc, ins]));
    const guards = new Set(loops.flatMap((loop) => [...guardCalls(fn, loop, byPc)]));
    const lookups = new Set([...fn.calls.values()].flatMap((call) => call.lookup ?? []));
    const within = new Map<number, Loop>();
    for (const loop of loops) for (const pc of loop.body) if (!within.has(pc)) within.set(pc, loop);
    const grouped = new Map<string, {
      pattern: Pattern; name: string; at: string; loopDepth: number; count: number; us: number; pcs: number[];
    }>();
    const add = (pc: number, pattern: Pattern, name: string, us: number, pcs = [pc]) => {
      const loop = within.get(pc);
      if (!loop) return;
      const at = where(pc);
      const key = JSON.stringify([loop.header, at, pattern, name]);
      const hit = grouped.get(key) ?? { pattern, name, at, loopDepth: loop.depth, count: 0, us: 0, pcs: [] };
      hit.count++;
      hit.pcs.push(...pcs);
      hit.us += us;
      grouped.set(key, hit);
    };
    for (const [pc, call] of fn.calls) {
      if (!within.has(pc)) continue;
      const lookup = call.lookup === undefined ? undefined : byPc.get(call.lookup);
      const label = call.sym === undefined ? "dynamic call" : `:${prg.symbols.get(call.sym) ?? call.sym}`;
      const lookupUs = lookup ? cost(call.primitive && LOOKUP.has(lookup.op) ? OP_GETFIELDK_PRIM : lookup.op) : 0;
      const dispatchUs = lookupUs + cost(byPc.get(pc)!.op);
      const nativeUs = call.native ? costs[call.native]?.us ?? 0 : 0;
      const pcs = call.lookup === undefined ? [pc] : [call.lookup, pc];
      if (guards.has(pc)) add(pc, "loop-condition", label, dispatchUs + nativeUs, pcs);
      else if (call.conversion) add(pc, "conversion", label, dispatchUs + nativeUs, pcs);
      else if (call.native === "Dictionary.put" || call.native === "Dictionary.remove") {
        add(pc, "dictionary-write", call.native, dispatchUs + nativeUs, pcs);
      } else if (lookup && LOOKUP.has(lookup.op) && !call.primitive) {
        add(lookup.pc, "method-lookup", label, lookupUs);
      }
    }
    for (const { pc, op } of fn.instructions) {
      const loop = within.get(pc);
      if (!loop) continue;
      const read = fn.reads.get(pc);
      if (read && !lookups.has(pc)) {
        const [slot, ...fields] = read.path;
        if (slot !== undefined && !loop.localWrites.has(slot) && !loop.fieldWrites.has(undefined) && fields.every((sym) => !loop.fieldWrites.has(sym))) {
          add(pc, "field-read", `:${prg.symbols.get(read.sym) ?? read.sym}`, cost(op));
        }
      }
      if (ALLOC.has(op)) add(pc, "allocation", OP_NAMES[op]!, cost(op));
      if (fn.concats.has(pc)) add(pc, "string-concat", "String +", cost(op) + (costs["op.strConcat"]?.us ?? 0));
      if (fn.dictWrites.has(pc)) add(pc, "dictionary-write", "Dictionary[] =", cost(op));
    }
    for (const hit of grouped.values()) {
      const usPerIteration = Number(hit.us.toFixed(4));
      const borrowed = profile.id === profile.costsFrom ? "" : ` using ${profile.costsFrom} costs`;
      findings.push({
        severity: "warn", rule: `perf-${hit.pattern}`, at: hit.at, function: fn.qualified,
        count: hit.count, loopDepth: hit.loopDepth, usPerIteration, source: { pattern: hit.pattern, name: hit.name, pc: fn.pc, pcs: hit.pcs },
        message: `${fn.qualified}: ${hit.pattern} ${hit.name}, ${hit.count} ×, ~${usPerIteration.toFixed(2)} µs/iteration (loop depth ${hit.loopDepth}${borrowed}). ${PATTERNS[hit.pattern]}`,
      });
    }
  }
  return findings.sort((a, b) => b.usPerIteration * b.loopDepth - a.usPerIteration * a.loopDepth);
}
