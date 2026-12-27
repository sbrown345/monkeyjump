import type { Simulator } from "../sim/sim.ts";
import { toNum, VmError, type VM } from "../vm/vm.ts";
import { MDict, MObj, type Value } from "../vm/values.ts";

interface PickerState {
  title: Value;
  pattern: Value[];
  idx: number[];
  focus: number;
}

interface LoopState {
  viewLoop: true;
  factory: MObj;
  page: number;
  size: number;
  wrap: boolean;
}

const DIRECTION_NEXT = 0;
const JUSTIFY_CENTER_VCENTER = 1 | 4;

export function installPickerAndViewLoop(vm: VM, sim: Simulator) {
  const W = "Toybox.WatchUi.";
  const opt = (o: Value, k: string): Value => (o instanceof MDict ? o.get(vm.sym(vm.idOf(k))) : null);
  const isFactory = (p: Value) => p instanceof MObj && sim.hasMethod(p, "getDrawable");

  const Picker = vm.nativeClass(W + "Picker", W + "View");
  const setOptions = (self: Value, o: Value) => {
    const pattern = (opt(o, "pattern") as Value[] | null) ?? [];
    const defaults = (opt(o, "defaults") as Value[] | null) ?? [];
    const first = pattern.findIndex(isFactory);
    (self as MObj).nat = { picker: { title: opt(o, "title"), pattern, idx: pattern.map((_, i) => toNum(defaults[i] ?? 0)), focus: Math.max(0, first) } satisfies PickerState };
    return null;
  };
  vm.defFns(Picker, {
    initialize: (_vm, self, a) => setOptions(self, a[0] ?? null),
    setOptions: (_vm, self, a) => setOptions(self, a[0] ?? null),
    onUpdate: (_vm, self, a) => drawPicker((self as MObj).nat.picker as PickerState, a[0] as MObj),
  });
  vm.defFns(vm.nativeClass(W + "PickerDelegate", W + "BehaviorDelegate"), { initialize: () => null, onAccept: () => false, onCancel: () => false });
  vm.defFns(vm.nativeClass(W + "PickerFactory"), { initialize: () => null, getSize: () => 0, getValue: () => null, getDrawable: () => null });

  // The firmware draws a Picker: the title at the top, one column per
  // pattern entry, arrows round the column in focus.
  const drawPicker = (st: PickerState, dc: MObj) => {
    const W = sim.profile.width, H = sim.profile.height;
    sim.invoke(dc, "setColor", [0xffffff, 0x000000]);
    sim.invoke(dc, "clear", []);
    const place = (d: Value, x: number, y: number) => {
      if (!(d instanceof MObj)) return;
      if (d.nat && "text" in d.nat) d.nat.just = JUSTIFY_CENTER_VCENTER;
      sim.invoke(d, "setLocation", [Math.round(x), Math.round(y)]);
      sim.invoke(d, "draw", [dc]);
    };
    place(st.title, W / 2, H * 0.2);
    st.pattern.forEach((p, i) => {
      const x = (W * (i + 0.5)) / st.pattern.length;
      place(isFactory(p) ? sim.invoke(p, "getDrawable", [st.idx[i]!, i === st.focus]) : p, x, H / 2);
      if (i !== st.focus || !isFactory(p)) return;
      const a = Math.round(H * 0.04);
      sim.invoke(dc, "fillPolygon", [[[x - a, H * 0.36], [x + a, H * 0.36], [x, H * 0.36 - a]].map((q) => q.map(Math.round))]);
      sim.invoke(dc, "fillPolygon", [[[x - a, H * 0.64], [x + a, H * 0.64], [x, H * 0.64 + a]].map((q) => q.map(Math.round))]);
    });
    return null;
  };

  const Loop = vm.nativeClass(W + "ViewLoop");
  const loopOf = (self: Value) => (self as MObj).nat as LoopState;
  vm.defFns(Loop, {
    initialize: (_vm, self, a) => {
      const factory = a[0] as MObj, o = a[1] ?? null;
      const size = toNum(sim.invoke(factory, "getSize", []));
      if (size <= 0) return vm.throwException("Toybox.Lang.ValueOutOfBoundsException", "ViewLoopFactory.getSize() must be more than 0");
      const page = opt(o, "page") === null ? 0 : toNum(opt(o, "page"));
      if (page < 0 || page >= size) return vm.throwException("Toybox.Lang.ValueOutOfBoundsException", `ViewLoop :page ${page} is outside 0..${size - 1}`);
      (self as MObj).nat = { viewLoop: true, factory, page, size, wrap: opt(o, "wrap") !== false } satisfies LoopState;
      return null;
    },
    changeView: (_vm, self, a) => changeView(self as MObj, toNum(a[0] ?? DIRECTION_NEXT)),
  });
  const changeView = (self: MObj, dir: number) => {
    const entry = sim.views.find((e) => e.loop === self);
    if (!entry || entry !== sim.views[sim.views.length - 1]) return vm.throwException("Toybox.Lang.OperationNotAllowedException", "the ViewLoop isn't the active page");
    const st = loopOf(self);
    let page = st.page + (dir === DIRECTION_NEXT ? 1 : -1);
    if (page < 0 || page >= st.size) {
      if (!st.wrap) return false;
      page = (page + st.size) % st.size;
    }
    st.page = page;
    sim.queueTransition({ kind: "switch", view: self, delegate: entry.loopDelegate ?? null });
    return true;
  };
  const LoopDelegate = vm.nativeClass(W + "ViewLoopDelegate");
  const loopFor = (self: Value) => (self as MObj).nat?.loop as MObj;
  vm.defFns(LoopDelegate, {
    initialize: (_vm, self, a) => (((self as MObj).nat = { loop: a[0] ?? null }), null),
    onNextView: (_vm, self) => changeView(loopFor(self), DIRECTION_NEXT),
    onPreviousView: (_vm, self) => changeView(loopFor(self), 1 - DIRECTION_NEXT),
    handleEvent: () => false,
  });
  vm.defFns(vm.nativeClass(W + "ViewLoopFactory"), {
    initialize: () => null,
    getSize: () => 0,
    getView: () => {
      throw new VmError("Symbol Not Found Error", "ViewLoopFactory.getView must be overridden");
    },
  });
}

export function viewLoopPage(sim: Simulator, loop: MObj): { view: MObj; delegate: MObj | null } | null {
  const st = loop.nat as LoopState;
  const pair = sim.callback("ViewLoopFactory.getView", () => sim.invoke(st.factory, "getView", [st.page]));
  if (!Array.isArray(pair) || !(pair[0] instanceof MObj)) return null;
  return { view: pair[0], delegate: pair[1] instanceof MObj ? pair[1] : null };
}

export function pickerKey(sim: Simulator, top: { view: MObj; delegate: MObj | null }, code: number) {
  const st = top.view.nat.picker as PickerState;
  const factories = st.pattern.map((p, i) => (p instanceof MObj && sim.hasMethod(p, "getDrawable") ? i : -1)).filter((i) => i >= 0);
  const f = st.pattern[st.focus] as MObj | undefined;
  if ((code === 13 || code === 8) && f && factories.includes(st.focus)) {
    const n = sim.callback("getSize", () => Math.max(1, toNum(sim.invoke(f, "getSize", []))));
    if (typeof n !== "number") return;
    st.idx[st.focus] = (st.idx[st.focus]! + (code === 8 ? 1 : -1) + n) % n;
    sim.requestUpdate("menu");
    return;
  }
  const at = factories.indexOf(st.focus);
  if (code === 4) {
    if (at >= 0 && at < factories.length - 1) {
      st.focus = factories[at + 1]!;
      sim.requestUpdate("menu");
      return;
    }
    const values = sim.callback("getValue", () => st.pattern.map((p, i) => (factories.includes(i) ? sim.invoke(p, "getValue", [st.idx[i]!]) : null)));
    if (!values) return;
    if (top.delegate) sim.callback("onAccept", () => sim.invoke(top.delegate!, "onAccept", [values]));
    return;
  }
  if (code === 5) {
    if (at > 0) {
      st.focus = factories[at - 1]!;
      sim.requestUpdate("menu");
      return;
    }
    const handled = top.delegate ? sim.callback("onCancel", () => sim.invoke(top.delegate!, "onCancel", [])) : false;
    if (handled !== true) sim.popView();
  }
}
