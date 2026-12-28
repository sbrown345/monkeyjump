import type { Simulator } from "../sim/sim.ts";
import { toNum, VmError, type VM } from "../vm/vm.ts";
import { f32, MDict, MDouble, MFloat, MLong, MObj, MResourceId, type Value } from "../vm/values.ts";
import { loadResource } from "./ui.ts";

// Garmin's FirFilter and IirFilter, as fixtures/semantics pins them against
// Garmin's simulator. The first call passes its first (taps - 1) samples
// through unfiltered; every later call reads the history the calls before it
// left, so a first call with fewer samples than that leaves gaps that crash.
interface FilterState {
  b: number[];
  a: number[];
  xs: (Value | undefined)[];
  ys: (Value | undefined)[];
  started: boolean;
}

type Sample = { v: Value; computed: boolean };

export function installFilters(vm: VM, sim: Simulator) {
  const M = "Toybox.Math.";
  const Filter = vm.nativeClass(M + "Filter");
  const Fir = vm.nativeClass(M + "FirFilter", M + "Filter");
  const Iir = vm.nativeClass(M + "IirFilter", M + "Filter");
  const told = sim.keep({ warnedWide: false });
  const option = (o: MDict, k: string) => o.get(vm.sym(vm.idOf(k)));
  const coefficients = (o: MDict, k: string, missing: string): number[] => {
    let v = option(o, k);
    if (v === null) return vm.throwException("Toybox.Lang.InvalidOptionsException", missing);
    if (v instanceof MResourceId) {
      v = loadResource(vm, sim, v);
      if (!Array.isArray(v)) return vm.throwException("Toybox.Lang.InvalidOptionsException", ":rezId option did not point to a valid JSON array resource");
    }
    const list = (v as Value[]).map((c) => toNum(c));
    if (!list.length) throw new VmError("Invalid Value", "Failed invoking <symbol>");
    return list;
  };
  const options = (a: Value[]): MDict => {
    const o = a[0] ?? null;
    if (!(o instanceof MDict)) throw new VmError("Unexpected Type Error", "Failed invoking <symbol>");
    return o;
  };
  const gainOf = (o: MDict) => {
    const g = option(o, "gain");
    return g === null ? vm.throwException("Toybox.Lang.InvalidOptionsException", "Missing :gain field in options") : toNum(g);
  };
  const init = (self: Value, b: number[], a: number[], gain: number) => {
    (self as MObj).nat = { b: b.map((c) => f32(c * gain)), a: a.map((c) => f32(c * gain)), xs: [], ys: [], started: false } satisfies FilterState;
    return null;
  };

  const asFloat = (s: Sample | undefined): number => {
    const v = s?.v ?? null;
    if (v === null || v === undefined) throw new VmError("Invalid Value", "Cannot convert object to Float");
    if (s!.computed && (v instanceof MLong || v instanceof MDouble)) throw new VmError("System Error", "Failed invoking <symbol>");
    return toNum(v);
  };

  const apply = (self: Value, args: Value[]): Value => {
    const data = args[0] ?? null;
    if (!Array.isArray(data)) return vm.throwException("Toybox.Lang.UnexpectedTypeException", "Expected an Array");
    if (!told.warnedWide && data.some((v) => v instanceof MLong || v instanceof MDouble)) {
      told.warnedWide = true;
      sim.warn("hazard", "A Long or Double sample in Math.FirFilter/IirFilter.apply: Garmin's simulator crashes on some of them (System Error) and turns some into garbage. Pass Numbers or Floats.");
    }
    const st = (self as MObj).nat as FilterState;
    const hx = Math.max(st.b.length, st.a.length) - 1;
    const xs: Sample[] = [...st.xs.map((v) => ({ v: v ?? null, computed: false })), ...data.map((v) => ({ v, computed: false }))];
    const ys: (Sample | undefined)[] = st.ys.map((v) => ({ v: v ?? null, computed: false }));
    const out: Value[] = [];
    sim.charge("Math.Filter.apply", sim.cost("Math.Filter.apply") + data.length * (st.b.length + st.a.length - 1) * sim.cost(st.a.length > 1 && sim.hasCost("Math.IirFilter.tap") ? "Math.IirFilter.tap" : "Math.Filter.tap"));
    for (let i = 0; i < data.length; i++) {
      const n = st.xs.length + i;
      let y: Value;
      if (!st.started && i < hx) y = data[i]!;
      else {
        let acc = 0;
        for (let k = 0; k < st.b.length; k++) acc = f32(acc + f32(st.b[k]! * asFloat(xs[n - k])));
        for (let k = 1; k < st.a.length; k++) acc = f32(acc - f32(st.a[k]! * asFloat(ys[n - k])));
        xs[n]!.computed = true;
        y = new MFloat(acc);
      }
      ys[n] = { v: y, computed: false };
      out.push(y);
    }
    st.started = true;
    const keep = <T>(list: T[]) => Array.from({ length: hx }, (_, k) => list[list.length - hx + k]);
    st.xs = keep(xs.map((s) => s.v));
    st.ys = keep(ys.map((s) => s?.v));
    return out;
  };

  vm.defFns(Filter, {
    initialize: () => null,
    apply: () => vm.throwException("Toybox.Lang.SymbolNotAllowedException", "Filter.apply is abstract"),
  });
  vm.defFns(Fir, {
    initialize: (_vm, self, a) => {
      const o = options(a);
      return init(self, coefficients(o, "coefficients", "Missing :coefficients fields in options"), [], gainOf(o));
    },
    apply: (_vm, self, a) => apply(self, a),
  });
  vm.defFns(Iir, {
    initialize: (_vm, self, a) => {
      const o = options(a);
      const ca = coefficients(o, "coefficients_a", "Missing :coefficients_a field in options");
      const cb = coefficients(o, "coefficients_b", "Missing :coefficients_b field in options");
      if (cb.length > ca.length) {
        sim.warn("hazard", "An IirFilter with more :coefficients_b than :coefficients_a: Garmin's simulator stops responding on its first apply.");
        throw new VmError("System Error", "IirFilter: more :coefficients_b than :coefficients_a");
      }
      return init(self, cb, ca, gainOf(o));
    },
    apply: (_vm, self, a) => apply(self, a),
  });
}
