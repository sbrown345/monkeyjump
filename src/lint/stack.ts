import type { Profile } from "../sim/profile.ts";
import { DEFAULT_FRAME_SLOTS } from "../vm/vm.ts";
import type { BytecodeFunction } from "./bytecode.ts";
import type { Finding } from "./lint.ts";
import { ENTRY } from "./reach.ts";

interface Path {
  frame: BytecodeFunction;
  slots: number;
  next?: Path;
}

export function lintStack(
  functions: BytecodeFunction[], profile: Profile, where: (pc: number) => string, report: boolean,
): Finding[] {
  const { stackSlots: limit } = profile;
  const frameSlots = (fn: BytecodeFunction) => 1 + (profile.frameSlots ?? DEFAULT_FRAME_SLOTS) + fn.argc + fn.locals;
  const byPc = new Map(functions.map((f) => [f.pc, f]));
  const incoming = new Map<number, Set<number>>();
  const callbacks = new Set<number>();
  let unknown = 0;
  for (const fn of functions) {
    for (const cb of fn.callbacks) callbacks.add(cb);
    for (const call of fn.calls.values()) {
      if (call.target === undefined || !byPc.has(call.target)) {
        if (!call.native) unknown++;
        continue;
      }
      const parents = incoming.get(call.target) ?? new Set<number>();
      parents.add(fn.pc);
      incoming.set(call.target, parents);
    }
  }

  const findings: Finding[] = [];
  if (unknown) findings.push({
    severity: "info", rule: "stack-unknown",
    message: `${unknown} unresolved call sites (unknown edges). Stack paths include only resolved app frames.`,
  });
  if (limit === undefined) findings.push({
    severity: "info", rule: "stack-limit", message: `No stack slot limit measured for ${profile.id}.`,
  });

  const paths = new Map<number, Path>();
  const active = new Map<number, number>();
  const chain: BytecodeFunction[] = [];
  const recursive = new Set<number>();
  function longest(fn: BytecodeFunction): Path {
    const cached = paths.get(fn.pc);
    if (cached) return cached;
    active.set(fn.pc, chain.length);
    chain.push(fn);
    let best: Path | undefined;
    for (const [pc, call] of fn.calls) {
      if (call.target === undefined) continue;
      const callee = byPc.get(call.target);
      if (!callee) continue;
      const cycleStart = active.get(callee.pc);
      if (cycleStart !== undefined) {
        const cycle = chain.slice(cycleStart);
        if (cycle.some((f) => !recursive.has(f.pc))) findings.push({
          severity: "warn", rule: "stack-recursion", at: where(pc),
          message: `Unbounded stack if the recursion continues: ${[...cycle, callee].map((f) => f.qualified).join(" -> ")}.`,
        });
        for (const frame of cycle) recursive.add(frame.pc);
        continue;
      }
      const child = longest(callee);
      if (!best || child.slots > best.slots) best = child;
    }
    chain.pop();
    active.delete(fn.pc);
    const path = { frame: fn, slots: frameSlots(fn) + (best?.slots ?? 0), next: best };
    paths.set(fn.pc, path);
    return path;
  }

  const entries = functions.filter((fn) => ENTRY.test(fn.name) || callbacks.has(fn.pc) || !incoming.has(fn.pc));
  for (const fn of entries) longest(fn);
  for (const fn of functions) longest(fn);
  const unbounded = new Set(recursive);
  for (const pc of unbounded) {
    for (const caller of incoming.get(pc) ?? []) unbounded.add(caller);
  }
  const format = (slots: number) => Number(slots.toFixed(2));
  for (const fn of entries) {
    const path = paths.get(fn.pc)!;
    const severity = limit === undefined ? "info" : path.slots >= limit ? "error" : path.slots >= limit * 0.9 ? "warn" : "info";
    if (severity === "info" && !report) continue;
    const frames: string[] = [];
    for (let cursor: Path | undefined = path; cursor; cursor = cursor.next) {
      frames.push(`${cursor.frame.qualified} (${format(frameSlots(cursor.frame))})`);
    }
    findings.push({
      severity, rule: "stack-depth", at: where(fn.pc),
      message: `${frames.join(" -> ")}: ${format(path.slots)}${limit === undefined ? "" : ` of ${limit}`} slots.${unbounded.has(fn.pc) ? " Also reaches unbounded recursion." : ""}`,
    });
  }
  return findings;
}
