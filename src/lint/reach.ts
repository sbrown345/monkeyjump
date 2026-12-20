import { costMeasured, type Profile } from "../sim/profile.ts";
import type { BytecodeFunction } from "./bytecode.ts";
import type { Finding } from "./lint.ts";

export const ENTRY = /^(?:on[A-Z]|<init>$|initialize$|get(?:InitialView|ServiceDelegate|GlanceView|SettingsView|GoalView|WatchFaceView|AppConfig|AppSettingsView)$)/;

const UPDATE_HAZARDS: Record<string, { profileKey: string; advice: string }> = {
  "System.getDeviceSettings": { profileKey: "System.getDeviceSettings", advice: "Read it once in initialize or onShow and keep the fields you need." },
  "Application.Storage.getValue": { profileKey: "Storage.getValue", advice: "Read it once in initialize or onShow and keep it in a field." },
  "Application.Storage.setValue": { profileKey: "Storage.setValue", advice: "Save in onHide or onStop, or only when the value changes." },
};

function reachable(functions: BytecodeFunction[], roots: RegExp, followCallbacks: boolean) {
  const byPc = new Map(functions.map((f) => [f.pc, f]));
  const callers = new Map<BytecodeFunction, BytecodeFunction | undefined>();
  for (const fn of functions) if (roots.test(fn.name)) callers.set(fn, undefined);
  for (const fn of callers.keys()) {
    const visit = (pc: number) => {
      const target = byPc.get(pc);
      if (target && !callers.has(target)) callers.set(target, fn);
    };
    for (const call of fn.calls.values()) if (call.target !== undefined) visit(call.target);
    if (followCallbacks) for (const pc of fn.callbacks) visit(pc);
  }
  const path = (fn: BytecodeFunction) => {
    const chain = [fn];
    for (let up = callers.get(fn); up; up = callers.get(up)) chain.unshift(up);
    return chain.map((f, i) => (i === 0 ? f.qualified : f.name)).join(" -> ");
  };
  return { reached: callers.keys(), path };
}

export function lintReleasePrintln(functions: BytecodeFunction[], where: (pc: number) => string): Finding[] {
  const { reached, path } = reachable(functions, ENTRY, true);
  const out: Finding[] = [];
  for (const fn of reached) {
    for (const [pc, call] of fn.calls) {
      if (call.native !== "System.println") continue;
      out.push({
        severity: "warn", rule: "release-println", at: where(pc),
        message: `${path(fn)} can call System.println in this release. Guard the call with \`if (DIAGNOSTICS)\` (skills/monkeyjump/release-build.md).`,
      });
    }
  }
  return out;
}

export function lintUpdateCalls(functions: BytecodeFunction[], profile: Profile, where: (pc: number) => string): Finding[] {
  const { reached, path } = reachable(functions, /^onUpdate$/, false);
  const out: Finding[] = [];
  for (const fn of reached) {
    for (const [pc, call] of fn.calls) {
      const hazard = call.native && UPDATE_HAZARDS[call.native];
      if (!hazard) continue;
      const measured = costMeasured(profile, hazard.profileKey) ? "measured on" : "not measured on";
      out.push({
        severity: "warn", rule: "slow-frame-call", at: where(pc),
        message: `${path(fn)} can call ${call.native} during a frame. ${hazard.advice} See ${hazard.profileKey} in \`mj profile\` (${measured} the ${profile.name}).`,
      });
    }
  }
  return out;
}
