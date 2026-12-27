// Toybox.Test: the Logger and asserts that (:test) functions use. A failed
// assert throws Test.AssertException ("ASSERTION FAILED[: message]", as
// Garmin's; assertEqual also shows both values), which the runner reports
// as an ERROR, like monkeydo -t.

import type { Simulator } from "../sim/sim.ts";
import { eq, VmError, type VM } from "../vm/vm.ts";
import { isStr, MObj, type Value } from "../vm/values.ts";

export function installTest(vm: VM, sim: Simulator) {
  const T = "Toybox.Test.";
  vm.nativeModule("Toybox.Test");
  const ae = vm.nativeClass(T + "AssertException", "Toybox.Lang.Exception");
  vm.defNative(ae, "initialize", (vm, self, a) => {
    (self as MObj).nat = { message: isStr(a[0] ?? null) ? vm.str(a[0]!) : "ASSERTION FAILED" };
    return null;
  });
  // The compiler's generated harness (RunNoEvil) extends Test.Test.
  const base = vm.nativeClass(T + "Test");
  vm.defNative(base, "initialize", () => null);
  const logger = vm.nativeClass(T + "Logger");
  // Stamped with the watch clock, as System.getClockTime sees it.
  const line = (level: string) => (vm: VM, _self: Value, a: Value[]) => {
    const d = new Date(sim.epochS * 1000 + sim.nowMs());
    sim.print(`${level} (${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}): ${vm.str(a[0] ?? null)}`);
    return null;
  };
  vm.defFns(logger, { initialize: () => null, debug: line("DEBUG"), warning: line("WARNING"), error: line("ERROR"), log: line("LOG") });

  // assertEqual compares like equals(): same value and same type.
  const same = (vm: VM, a: Value, b: Value): boolean => {
    if (a === null) throw new VmError("Unexpected Type Error", "a Test assertion can't compare with null first");
    if (a instanceof MObj || b instanceof MObj) {
      const f = vm.member(a, vm.idOf("equals"));
      if (f !== undefined) return !!vm.callValue(f, [b]);
    }
    const kind = (v: Value) => (v === null ? "null" : typeof v === "object" ? v.constructor.name : typeof v);
    return kind(a) === kind(b) && eq(a, b);
  };
  const fail = (vm: VM, msg: string): never => vm.throwException(T + "AssertException", msg);
  vm.defFns(vm.nativeModule("Toybox.Test"), {
    assert: (vm, _s, a) => (a[0] ? null : fail(vm, "ASSERTION FAILED")),
    assertMessage: (vm, _s, a) => (a[0] ? null : fail(vm, `ASSERTION FAILED: ${vm.str(a[1] ?? null)}`)),
    assertEqual: (vm, _s, a) => (same(vm, a[0] ?? null, a[1] ?? null) ? null : fail(vm, `ASSERTION FAILED: ${vm.str(a[0] ?? null)} != ${vm.str(a[1] ?? null)}`)),
    assertEqualMessage: (vm, _s, a) => (same(vm, a[0] ?? null, a[1] ?? null) ? null : fail(vm, `ASSERTION FAILED: ${vm.str(a[2] ?? null)}`)),
    assertNotEqual: (vm, _s, a) => (!same(vm, a[0] ?? null, a[1] ?? null) ? null : fail(vm, `ASSERTION FAILED: ${vm.str(a[0] ?? null)} == ${vm.str(a[1] ?? null)}`)),
    assertNotEqualMessage: (vm, _s, a) => (!same(vm, a[0] ?? null, a[1] ?? null) ? null : fail(vm, `ASSERTION FAILED: ${vm.str(a[2] ?? null)}`)),
  });
}
