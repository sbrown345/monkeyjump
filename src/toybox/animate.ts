import type { Simulator } from "../sim/sim.ts";
import { describe, isEncodable, toNum, VmError, type VM } from "../vm/vm.ts";
import { MFloat, MObj, MSym, type Value } from "../vm/values.ts";

// Garmin's simulator, SDK 9.3.0, and a loop driven by animate on a fenix 9 Pro (WATCH-PERF.md, "Settled by MJ Finger").
const REDRAW_US = 100_000;

const CURVES: Record<string, (t: number) => number> = {
  ANIM_TYPE_LINEAR: (t) => t,
  ANIM_TYPE_EASE_IN: (t) => t ** 3,
  ANIM_TYPE_EASE_OUT: (t) => 1 - (1 - t) ** 3,
  ANIM_TYPE_EASE_IN_OUT: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3),
};

interface Animation { object: Value; property: Value; curve: string; from: number; to: number; startUs: number; periodUs: number; done: Value; where: string }

export function animations(vm: VM, sim: Simulator) {
  const state = sim.keep({ running: [] as Animation[], ticking: false, finishing: false, cancelled: false });
  sim.nativeHolders.push(() => state.running.flatMap((a) => [a.object, a.done]));

  const put = ({ object, property, curve, from, to, startUs, periodUs, where }: Animation, atUs: number) => {
    if (object === null) throw new VmError("Null Reference Error", `WatchUi.animate at ${where} was given null as the object to change`);
    const id = property instanceof MSym ? property.id : -1;
    if (!(object instanceof MObj) || !object.f.has(id)) throw new VmError("Symbol Not Found Error", `WatchUi.animate at ${where}: ${describe(object)} has no :${vm.symName(id)}`);
    const t = periodUs > 0 ? Math.min(1, Math.max(0, (atUs - startUs) / periodUs)) : 1;
    object.f.set(id, new MFloat(from + (to - from) * CURVES[curve]!(t)));
  };
  const show = () => {
    if (!sim.sleeping) sim.requestUpdate("animate");
  };
  const tickIn = (us: number) => sim.scheduleKind("animation", sim.now() + us, "animation", {});

  sim.moveAnimations = () => {
    try {
      for (const a of state.running) put(a, sim.now());
    } catch (e) {
      sim.recordCrash(e, "animate");
    }
  };
  sim.defineEvent("animation", () => {
    sim.moveAnimations();
    if (sim.crash) return;
    // On the watch one second's callback came at 1.1 s, with everything already where it was going (MJ System, firmware 8.26). Garmin's simulator calls at 1.0 s.
    const now = sim.now(), over = state.running.filter((a) => now > a.startUs + a.periodUs);
    state.running = state.running.filter((a) => !over.includes(a));
    for (const a of over) {
      sim.callback("animate", () => {
        if (a.done === null) return null;
        state.finishing = true;
        state.cancelled = false;
        vm.callValue(a.done, []);
        state.finishing = false;
        // Garmin's simulator, SDK 9.3.0. Not tested on a watch.
        if (state.cancelled) throw new VmError("Invalid Value", "cancelAllAnimations was called in the callback of an animate that just finished");
        return null;
      });
    }
    state.ticking = state.running.length > 0;
    if (state.ticking) tickIn(REDRAW_US);
    show();
  });

  return {
    animate: (_vm: VM, _self: Value, args: Value[]) => {
      const [object = null, property = null, type = null, from = null, to = null, seconds = null, done = null] = args;
      sim.refuseInDataField("WatchUi.animate");
      if (type === null) vm.typeMismatch("Number/Float/Boolean/Long/Double", type);
      const curve = Object.keys(CURVES).find((name) => sim.api.scopes["Toybox.WatchUi"]?.[name]?.value === type);
      if (!curve) throw new VmError("Invalid Value", `animate: ${vm.str(type)} is none of WatchUi.ANIM_TYPE_*`);
      for (const v of [from, to, seconds]) if (!isEncodable(v)) throw new VmError("Invalid Value", `animate takes numbers to start at, stop at and take in seconds, given ${describe(v)}`);
      if (toNum(seconds) < 0) throw new VmError("Invalid Value", `animate: a period of ${vm.str(seconds)} s`);
      if (sim.sleeping) throw new VmError("Permission Required", "a watch face can't call WatchUi.animate in low power");
      const periodUs = Math.round(toNum(seconds) * 1e6);
      state.running.push({ object, property, curve, from: toNum(from), to: toNum(to), startUs: sim.now(), periodUs, done, where: vm.where() });
      if (!state.ticking) tickIn(REDRAW_US);
      state.ticking = true;
      show();
      return null;
    },
    cancelAllAnimations: () => {
      state.cancelled = state.finishing;
      for (const a of state.running.splice(0)) put(a, a.startUs + a.periodUs);
      show();
      return null;
    },
  };
}
