// Toybox.WatchUi and Toybox.Application: views, delegates, input events,
// menus, the view stack, resources and the app object.

import { stubWarning } from "../api/stubs.ts";
import { animations } from "./animate.ts";
import type { Simulator } from "../sim/sim.ts";
import { RES_TYPE } from "../sim/resources.ts";
import { describe, eq, toNum, VmError, type VM } from "../vm/vm.ts";
import { MChar, MClass, MDict, MDouble, MFloat, MLong, MModule, MObj, MResourceId, MSym, isStr, newBytes, StoredObject, type Value } from "../vm/values.ts";
import { clearDc, DcState, drawResource, drawTextAt, fontFor, fontMetricsFor, loadedBitmap, textDimensions, wrapTextToArea, argb, type BitmapNat } from "./graphics.ts";
import { Canvas } from "../gfx/canvas.ts";
import { surfaceBytes } from "../sim/pool.ts";
import { chargeItems, made } from "./lang.ts";
import { holdsObject, storedFormBytes } from "./stored-form.ts";
import { installConfirmation } from "./confirmation.ts";
import { blit, roundRect, thickLine } from "../gfx/raster.ts";

const A = (a: Value[], i: number): Value => (i < a.length ? a[i]! : null);

export function installUi(vm: VM, sim: Simulator) {
  const W = "Toybox.WatchUi.";
  const UI = vm.nativeModule("Toybox.WatchUi");

  const View = vm.nativeClass(W + "View");
  const mLayout = vm.idOf("mLayout");
  if (mLayout >= 0) {
    View.hidden.set(mLayout, View);
    View.native!.alloc = (o) => void o.f.set(mLayout, null);
  }
  vm.defFns(View, {
    initialize: () => null,
    onLayout: () => null,
    onShow: () => null,
    onHide: () => null,
    onUpdate: (vm, self, a) => {
      // Default View.onUpdate clears to the background colour, then draws
      // the layout (Drawables set via setLayout). Apps that set texts and
      // call View.onUpdate(dc) rely on the clear.
      const d = A(a, 0);
      if (d instanceof MObj && d.nat instanceof DcState) clearDc(sim, d.nat);
      drawViewLayout(sim, self as MObj, d);
      return null;
    },
    drawLayout: (_vm, self, a) => {
      drawViewLayout(sim, self as MObj, A(a, 0));
      return null;
    },
    setActionMenuIndicator: (_vm, self, a) => {
      const o = self as MObj;
      o.nat = { ...(o.nat ?? {}), actionMenuIndicator: A(a, 0) };
      return null;
    },
    setLayout: (_vm, self, a) => {
      const o = self as MObj;
      if (mLayout >= 0) o.f.set(mLayout, A(a, 0));
      else o.nat = { ...(o.nat ?? {}), layout: A(a, 0) };
      return null;
    },
    findDrawableById: (vm, self, a) => {
      const layout = layoutOf(vm, self as MObj);
      const want = A(a, 0);
      for (const d of layout) if (d instanceof MObj && sameId(vm, vm.member(d, vm.idOf("identifier")) ?? null, want)) return d;
      return null;
    },
  });
  for (const n of ["WatchFace", "DataField", "GlanceView"]) vm.nativeClass(W + n, W + "View");
  vm.nativeClass(W + "SimpleDataField", W + "DataField");
  vm.defFns(vm.nativeClass(W + "WatchFace"), { onEnterSleep: () => null, onExitSleep: () => null });
  vm.defFns(vm.nativeClass(W + "DataField"), {
    getBackgroundColor: () => 0x000000,
    getObscurityFlags: () => 15,
    compute: () => null,
    onTimerStart: () => null,
    onTimerStop: () => null,
    onTimerPause: () => null,
    onTimerResume: () => null,
    onTimerLap: () => null,
    onTimerReset: () => null,
  });
  vm.defFns(vm.nativeClass(W + "SimpleDataField"), {
    onUpdate: (vm, self, a) => {
      const dc = A(a, 0);
      const o = self as MObj;
      const labelId = vm.idOf("label");
      const label = labelId >= 0 ? o.f.get(labelId) : null;
      const val = o.nat?.computed;
      const bg = toNum(sim.invoke(o, "getBackgroundColor", []) ?? 0), fg = bg === 0xffffff ? 0x000000 : 0xffffff;
      const st = (dc as MObj).nat as DcState, { w, h } = st.cv;
      st.bg = argb(bg);
      clearDc(sim, st);
      const write = (text: string, y: number, font: number) => drawTextAt(sim, st, w >> 1, Math.round(h * y), font, text, 1, argb(fg), null);
      if (label !== null && label !== undefined) write(vm.str(label), 0.22, 2);
      write(val === null || val === undefined ? "--" : vm.str(val), 0.48, 6);
      return null;
    },
  });

  const Input = vm.nativeClass(W + "InputDelegate");
  const no = () => false;
  vm.defFns(Input, {
    initialize: () => null,
    onKey: no, onKeyPressed: no, onKeyReleased: no, onTap: no, onSwipe: no, onDrag: no, onFlick: no, onHold: no, onRelease: no, onSelectable: no,
  });
  const Behavior = vm.nativeClass(W + "BehaviorDelegate", W + "InputDelegate");
  vm.defFns(Behavior, {
    initialize: () => null,
    onSelect: no, onBack: no, onMenu: no, onNextPage: no, onPreviousPage: no, onNextMode: no, onPreviousMode: no, onActionMenu: no,
  });

  const KeyEvent = vm.nativeClass(W + "KeyEvent");
  vm.defFns(KeyEvent, {
    getKey: (_vm, self) => (self as MObj).nat.key,
    getType: (_vm, self) => (self as MObj).nat.type,
  });
  const SelectableEvent = vm.nativeClass(W + "SelectableEvent");
  vm.defFns(SelectableEvent, {
    getInstance: (_vm, self) => (self as MObj).nat.zone,
    getPreviousState: (vm, self) => vm.sym(vm.idOf((self as MObj).nat.previous)),
  });
  const ClickEvent = vm.nativeClass(W + "ClickEvent");
  vm.defFns(ClickEvent, {
    getCoordinates: (_vm, self) => [...(self as MObj).nat.coords],
    getType: (_vm, self) => (self as MObj).nat.type,
  });
  const DragEvent = vm.nativeClass(W + "DragEvent");
  vm.defFns(DragEvent, {
    getCoordinates: (_vm, self) => [...(self as MObj).nat.coords],
    getType: (_vm, self) => (self as MObj).nat.type,
  });
  const SwipeEvent = vm.nativeClass(W + "SwipeEvent");
  vm.defFns(SwipeEvent, { getDirection: (_vm, self) => (self as MObj).nat.direction });
  const FlickEvent = vm.nativeClass(W + "FlickEvent");
  vm.defFns(FlickEvent, { getDirection: (_vm, self) => (self as MObj).nat.direction });

  // ---- Menus (Menu2). Drawn as a simple list; selection goes to the
  // Menu2InputDelegate.
  const resText = (v: Value): Value => {
    if (typeof v !== "number" && !(v instanceof MResourceId)) return v;
    if (typeof v === "number" || sim.res.type(v.id) !== RES_TYPE.STRING) throw new VmError("Unexpected ResourceId Type", `${describe(v)} isn't a string resource`);
    return sim.res.string(v.id);
  };
  const dictOpt = (o: Value, k: string): Value => (o instanceof MDict ? o.get(vm.sym(vm.idOf(k))) : null);
  const MenuItem = vm.nativeClass(W + "MenuItem");
  const itemFns = {
    initialize: (_vm: VM, self: Value, a: Value[]) => {
      const opts = A(a, 3);
      (self as MObj).nat = { label: resText(A(a, 0)), sub: resText(A(a, 1)), id: A(a, 2), opts, icon: dictOpt(opts, "icon"), enabled: false };
      return null;
    },
    getLabel: (_vm: VM, self: Value) => (self as MObj).nat.label,
    setLabel: (_vm: VM, self: Value, a: Value[]) => {
      (self as MObj).nat.label = resText(A(a, 0));
      return null;
    },
    getSubLabel: (_vm: VM, self: Value) => (self as MObj).nat.sub,
    setSubLabel: (_vm: VM, self: Value, a: Value[]) => {
      (self as MObj).nat.sub = resText(A(a, 0));
      return null;
    },
    getId: (_vm: VM, self: Value) => (self as MObj).nat.id,
  };
  const iconFns = {
    getIcon: (_vm: VM, self: Value) => (self as MObj).nat.icon ?? null,
    setIcon: (_vm: VM, self: Value, a: Value[]) => {
      (self as MObj).nat.icon = A(a, 0);
      return null;
    },
  };
  vm.defFns(MenuItem, { ...itemFns, ...iconFns });
  const Toggle = vm.nativeClass(W + "ToggleMenuItem", W + "MenuItem");
  vm.defFns(Toggle, {
    ...itemFns,
    initialize: (_vm, self, a) => {
      const opts = A(a, 4);
      (self as MObj).nat = { label: resText(A(a, 0)), sub: resText(A(a, 1)), id: A(a, 2), enabled: A(a, 3) === true, opts, icon: dictOpt(opts, "icon"), toggle: true };
      return null;
    },
    setSubLabel: (_vm, self, a) => {
      const n = (self as MObj).nat;
      if (!(n.sub instanceof MDict)) n.sub = resText(A(a, 0));
      return null;
    },
    isEnabled: (_vm, self) => (self as MObj).nat.enabled,
    setEnabled: (_vm, self, a) => {
      (self as MObj).nat.enabled = A(a, 0) === true;
      return null;
    },
  });
  const CheckboxItem = vm.nativeClass(W + "CheckboxMenuItem", W + "MenuItem");
  vm.defFns(CheckboxItem, {
    ...itemFns,
    initialize: (_vm, self, a) => {
      const opts = A(a, 4);
      const checked = A(a, 3) === true;
      (self as MObj).nat = { label: resText(A(a, 0)), sub: resText(A(a, 1)), id: A(a, 2), checked, enabled: checked, opts, icon: dictOpt(opts, "icon"), checkbox: true };
      return null;
    },
    isChecked: (_vm, self) => !!(self as MObj).nat.checked,
    setChecked: (_vm, self, a) => {
      const checked = A(a, 0) === true;
      (self as MObj).nat.checked = checked;
      (self as MObj).nat.enabled = checked;
      return null;
    },
  });
  const IconItem = vm.nativeClass(W + "IconMenuItem", W + "MenuItem");
  vm.defFns(IconItem, {
    ...itemFns,
    ...iconFns,
    initialize: (vm, self, a) => {
      if (A(a, 3) === null) vm.typeMismatch("ResourceId", null);
      (self as MObj).nat = { label: resText(A(a, 0)), sub: resText(A(a, 1)), id: A(a, 2), icon: A(a, 3), opts: A(a, 4), enabled: false };
      return null;
    },
  });
  const CustomItem = vm.nativeClass(W + "CustomMenuItem", W + "MenuItem");
  vm.defFns(CustomItem, {
    initialize: (_vm, self, a) => {
      const opts = A(a, 1);
      (self as MObj).nat = {
        label: "",
        sub: null,
        id: A(a, 0),
        opts,
        drawable: dictOpt(opts, "drawable"),
        icon: dictOpt(opts, "icon"),
        dividerIcon: dictOpt(opts, "dividerIcon"),
        custom: true,
        focused: false,
        selected: false,
      };
      return null;
    },
    isFocused: (_vm, self) => !!(self as MObj).nat.focused,
    isSelected: (_vm, self) => !!(self as MObj).nat.selected,
    setDrawable: (_vm, self, a) => {
      (self as MObj).nat.drawable = A(a, 0);
      return null;
    },
    setDividerIcon: (_vm, self, a) => {
      (self as MObj).nat.dividerIcon = A(a, 0);
      return null;
    },
    getDividerIcon: (_vm, self) => (self as MObj).nat.dividerIcon ?? null,
    draw: (_vm, self, a) => {
      const d = (self as MObj).nat.drawable;
      if (d instanceof MObj) sim.invoke(d, "draw", [A(a, 0)]);
      return null;
    },
  });
  const initMenu2 = (self: MObj, o: Value, extra: Record<string, unknown> = {}) => {
    const f = dictOpt(o, "focus");
    self.nat = {
      menu: true,
      items: [] as MObj[],
      title: resText(dictOpt(o, "title")),
      footer: resText(dictOpt(o, "footer")),
      focus: typeof f === "number" ? f : 0,
      icon: dictOpt(o, "icon"),
      theme: dictOpt(o, "theme"),
      dividerType: dictOpt(o, "dividerType"),
      dirty: false,
      ...extra,
    };
  };
  const addItemOf = (itemClass: MClass, refusal: () => never) => (_vm: VM, self: Value, a: Value[]) => {
    const item = A(a, 0);
    if (!vm.isA(item, MenuItem)) return vm.throwException("Toybox.Lang.UnexpectedTypeException", "UnexpectedTypeException: Unexpected item type, expected MenuItem");
    if (!vm.isA(item, itemClass)) return refusal();
    (self as MObj).nat.items.push(item);
    return null;
  };
  const itemIndex = (v: Value): number => {
    if (v === null) return vm.typeMismatch("Number/Float/Long/Double/Char", v, 0);
    const index = toNum(v);
    if (index < 0) throw new VmError("Array Out Of Bounds Error", `menu item ${index}`);
    return index;
  };
  const HIGHEST_MENU_THEME = Math.max(...Object.entries(sim.api.scopes["Toybox.WatchUi"] ?? {}).map(([name, m]) => (name.startsWith("MENU_THEME_") ? m.value ?? 0 : 0)));
  const Menu2 = vm.nativeClass(W + "Menu2", W + "View");
  vm.defFns(Menu2, {
    initialize: (_vm, self, a) => {
      initMenu2(self as MObj, A(a, 0));
      return null;
    },
    addItem: addItemOf(MenuItem, () => vm.typeMismatch("MenuItem")),
    getItem: (_vm, self, a) => (self as MObj).nat.items[itemIndex(A(a, 0))] ?? null,
    updateItem: (_vm, self, a) => {
      (self as MObj).nat.items[toNum(A(a, 1))] = A(a, 0);
      return null;
    },
    deleteItem: (_vm, self, a) => {
      const idx = itemIndex(A(a, 0));
      const items = (self as MObj).nat.items as MObj[];
      if (idx >= items.length) return null;
      items.splice(idx, 1);
      return true;
    },
    findItemById: (vm, self, a) => {
      const at = (self as MObj).nat.items.findIndex((it: MObj) => sameId(vm, it.nat.id, A(a, 0)));
      chargeItems(vm, "Menu2.findItemById", at < 0 ? (self as MObj).nat.items.length : at + 1);
      return at;
    },
    setFocus: (_vm, self, a) => {
      const f = A(a, 0);
      (self as MObj).nat.focus = f === null ? 0 : toNum(f);
      return null;
    },
    setTitle: (_vm, self, a) => {
      (self as MObj).nat.title = resText(A(a, 0));
      return null;
    },
    setFooter: (_vm, self, a) => {
      (self as MObj).nat.footer = resText(A(a, 0));
      return null;
    },
    setIcon: (_vm, self, a) => {
      (self as MObj).nat.icon = A(a, 0);
      stubWarning(sim, "Toybox.WatchUi.Menu2.setIcon");
      return null;
    },
    getIcon: (_vm, self) => (self as MObj).nat.icon ?? null,
    setTheme: (_vm, self, a) => {
      const theme = A(a, 0);
      if (typeof theme === "number" && (theme < 0 || theme > HIGHEST_MENU_THEME)) vm.throwException("Toybox.Lang.InvalidValueException", "Invalid value for theme is provided");
      (self as MObj).nat.theme = theme;
      return null;
    },
    setDivider: (_vm, self, a) => {
      (self as MObj).nat.dividerType = A(a, 0);
      return null;
    },
    setDividerType: (_vm, self, a) => {
      (self as MObj).nat.dividerType = A(a, 0);
      return null;
    },
    setDirty: (_vm, self, a) => {
      (self as MObj).nat.dirty = A(a, 0) === true;
      return null;
    },
    didSetFocus: () => null,
    onUpdate: (_vm, self, a) => {
      drawMenu(sim, self as MObj, A(a, 0) as MObj);
      return null;
    },
  });
  const CheckboxMenu = vm.nativeClass(W + "CheckboxMenu", W + "Menu2");
  vm.defFns(CheckboxMenu, {
    initialize: (_vm, self, a) => {
      initMenu2(self as MObj, A(a, 0), { checkboxMenu: true });
      return null;
    },
    addItem: addItemOf(CheckboxItem, () => vm.throwException("Toybox.Lang.Exception", "CheckboxMenu can only contain CheckboxMenuItem")),
  });
  const drawableOrNull = (v: Value): Value =>
    v === null || vm.isA(v, vm.nativeClass(W + "Drawable")) ? v : vm.throwException("Toybox.Lang.UnexpectedTypeException", "UnexpectedTypeException: Unexpected drawable type, expected Drawable");
  const CustomMenu = vm.nativeClass(W + "CustomMenu", W + "Menu2");
  vm.defFns(CustomMenu, {
    initialize: (_vm, self, a) => {
      const opts = A(a, 2);
      const numOpt = (k: string) => {
        const v = dictOpt(opts, k);
        return typeof v === "number" ? v : null;
      };
      initMenu2(self as MObj, opts, {
        customMenu: true,
        itemHeight: Math.max(1, toNum(A(a, 0))),
        backgroundColor: A(a, 1),
        focusItemHeight: numOpt("focusItemHeight"),
        titleItemHeight: numOpt("titleItemHeight"),
        footerItemHeight: numOpt("footerItemHeight"),
        foreground: dictOpt(opts, "foreground"),
        titleSelected: false,
        footerSelected: false,
      });
      return null;
    },
    setItemHeight: (_vm, self, a) => {
      (self as MObj).nat.itemHeight = Math.max(1, toNum(A(a, 0)));
      return null;
    },
    setFocusItemHeight: (_vm, self, a) => {
      const v = A(a, 0);
      (self as MObj).nat.focusItemHeight = v === null ? null : Math.max(1, toNum(v));
      return null;
    },
    setTitleItemHeight: (_vm, self, a) => {
      const v = A(a, 0);
      (self as MObj).nat.titleItemHeight = v === null ? null : Math.max(1, toNum(v));
      return null;
    },
    setFooterItemHeight: (_vm, self, a) => {
      const v = A(a, 0);
      (self as MObj).nat.footerItemHeight = v === null ? null : Math.max(1, toNum(v));
      return null;
    },
    setBackgroundColor: (_vm, self, a) => {
      (self as MObj).nat.backgroundColor = A(a, 0);
      return null;
    },
    setTitle: (_vm, self, a) => {
      (self as MObj).nat.title = drawableOrNull(A(a, 0));
      return null;
    },
    setFooter: (_vm, self, a) => {
      (self as MObj).nat.footer = drawableOrNull(A(a, 0));
      return null;
    },
    setForeground: (_vm, self, a) => {
      (self as MObj).nat.foreground = A(a, 0);
      return null;
    },
    setDividerType: (_vm, self, a) => {
      (self as MObj).nat.dividerType = A(a, 0);
      return null;
    },
    validateDrawable: (_vm, _self, a) => (A(a, 0) instanceof MObj ? A(a, 0) : null),
    draw: (_vm, _self, a) => {
      const d = A(a, 0);
      if (d instanceof MObj) sim.invoke(d, "draw", [A(a, 1)]);
      return null;
    },
    drawTitle: (_vm, self, a) => {
      const t = (self as MObj).nat.title;
      if (t instanceof MObj) sim.invoke(t, "draw", [A(a, 0)]);
      return null;
    },
    drawFooter: (_vm, self, a) => {
      const f = (self as MObj).nat.footer;
      if (f instanceof MObj) sim.invoke(f, "draw", [A(a, 0)]);
      return null;
    },
    drawForeground: (_vm, self, a) => {
      const f = (self as MObj).nat.foreground;
      if (f instanceof MObj) sim.invoke(f, "draw", [A(a, 0)]);
      return null;
    },
    isTitleSelected: (_vm, self) => !!(self as MObj).nat.titleSelected,
    isFooterSelected: (_vm, self) => !!(self as MObj).nat.footerSelected,
    getScreenHeight: () => sim.profile.height,
    onUpdate: (_vm, self, a) => {
      drawCustomMenu(sim, self as MObj, A(a, 0) as MObj);
      return null;
    },
  });
  const ActionMenuItem = vm.nativeClass(W + "ActionMenuItem");
  vm.defFns(ActionMenuItem, {
    initialize: (_vm, self, a) => {
      const opts = A(a, 0);
      if (opts === null) vm.typeMismatch("Object/Array/Dictionary/ByteArray", opts);
      const label = resText(dictOpt(opts, "label"));
      if (!isStr(label)) vm.throwException("Toybox.Lang.UnexpectedTypeException", "UnexpectedTypeException: Unexpected label type, expected Lang.String or string ResourceId");
      (self as MObj).nat = { label, id: A(a, 1), opts };
      return null;
    },
    getLabel: (_vm, self) => (self as MObj).nat.label,
    getId: (_vm, self) => (self as MObj).nat.id,
  });
  const ActionMenu = vm.nativeClass(W + "ActionMenu");
  vm.defFns(ActionMenu, {
    initialize: (_vm, self, a) => {
      const opts = A(a, 0);
      (self as MObj).nat = { menu: true, actionMenu: true, items: [] as MObj[], focus: 0, theme: dictOpt(opts, "theme"), opts };
      return null;
    },
    addItem: (_vm, self, a) => {
      (self as MObj).nat.items.push(A(a, 0));
      return null;
    },
  });
  const ActionMenuDelegate = vm.nativeClass(W + "ActionMenuDelegate");
  vm.defFns(ActionMenuDelegate, { initialize: () => null, onSelect: () => null, onBack: no });
  const M2D = vm.nativeClass(W + "Menu2InputDelegate", W + "BehaviorDelegate");
  vm.defFns(M2D, { initialize: () => null, onSelect: () => null, onBack: no, onDone: () => null, onFooter: () => null, onTitle: () => null, onWrap: () => true });
  // Legacy Menu: modelled as a Menu2.
  const Menu = vm.nativeClass(W + "Menu", W + "Menu2");
  vm.defFns(Menu, {
    initialize: (_vm, self) => {
      (self as MObj).nat = { menu: true, items: [], legacy: true, focus: 0 };
      return null;
    },
    addItem: (_vm, self, a) => {
      (self as MObj).nat.items.push({ nat: { label: resText(A(a, 0)), id: A(a, 1) } });
      return null;
    },
    setTitle: (_vm, self, a) => {
      (self as MObj).nat.title = resText(A(a, 0));
      return null;
    },
  });
  const MenuDelegate = vm.nativeClass(W + "MenuInputDelegate", W + "BehaviorDelegate");
  vm.defFns(MenuDelegate, { initialize: () => null, onMenuItem: () => null });
  installConfirmation(vm);
  const TextPicker = vm.nativeClass(W + "TextPicker", W + "View");
  vm.defFns(TextPicker, {
    initialize: (_vm, self, a) => {
      (self as MObj).nat = { textPicker: true, initial: vm.str(A(a, 0) ?? "") };
      return null;
    },
  });
  vm.defFns(vm.nativeClass(W + "WatchFaceDelegate"), { initialize: () => null });
  const TextPickerDelegate = vm.nativeClass(W + "TextPickerDelegate");
  vm.defFns(TextPickerDelegate, { initialize: () => null, onTextEntered: no, onCancel: no });
  const ProgressBar = vm.nativeClass(W + "ProgressBar", W + "View");
  vm.defFns(ProgressBar, {
    initialize: (_vm, self, a) => {
      (self as MObj).nat = { text: A(a, 0), value: A(a, 1) };
      return null;
    },
    setDisplayString: () => null,
    setProgress: () => null,
  });

  // Drawables (layouts): minimal Text/Bitmap support.
  // Drawable's public fields (locX, locY, width, height, identifier,
  // isVisible) live on the object, where layout code reads them.
  const setField = (o: MObj, name: string, v: Value) => {
    const id = vm.idOf(name);
    if (id >= 0) o.f.set(id, v);
  };
  const getField = (o: MObj, name: string): Value => {
    const id = vm.idOf(name);
    return id >= 0 ? (o.f.get(id) ?? null) : null;
  };
  const textOf = (v: Value): string => (v instanceof MResourceId && sim.res.type(v.id) === RES_TYPE.STRING ? vm.str(sim.res.string(v.id)) : vm.str(v ?? ""));
  const optOf = (o: Value, k: string): Value => (o instanceof MDict ? o.get(vm.sym(vm.idOf(k))) : null);
  const initDrawable = (self: MObj, o: Value) => {
    for (const k of ["locX", "locY", "width", "height", "identifier"]) setField(self, k, optOf(o, k) ?? (k === "identifier" ? null : 0));
    setField(self, "isVisible", optOf(o, "visible") ?? true);
  };
  const Drawable = vm.nativeClass(W + "Drawable");
  vm.defFns(Drawable, {
    initialize: (_vm, self, a) => {
      (self as MObj).nat = { opts: A(a, 0) };
      initDrawable(self as MObj, A(a, 0));
      return null;
    },
    draw: () => null,
    setLocation: (_vm, self, a) => {
      setField(self as MObj, "locX", A(a, 0));
      setField(self as MObj, "locY", A(a, 1));
      return null;
    },
    setSize: (_vm, self, a) => {
      setField(self as MObj, "width", A(a, 0));
      setField(self as MObj, "height", A(a, 1));
      return null;
    },
    setVisible: (_vm, self, a) => {
      setField(self as MObj, "isVisible", A(a, 0));
      return null;
    },
  });
  const BitmapD = vm.nativeClass(W + "Bitmap", W + "Drawable");
  vm.defFns(BitmapD, {
    initialize: (vm, self, a) => {
      const o = A(a, 0);
      initDrawable(self as MObj, o);
      const rez = optOf(o, "rezId");
      chargeItems(vm, rez !== null ? "Bitmap.initialize" : "nativeCall", 0);
      const bmp = rez !== null ? loadResource(vm, sim, rez) : optOf(o, "bitmap");
      (self as MObj).nat = { bmp };
      const c = bmp instanceof MObj ? bmp.nat?.canvas : null;
      if (c) {
        setField(self as MObj, "width", c.w);
        setField(self as MObj, "height", c.h);
      }
      return null;
    },
    getDimensions: (_vm, self) => [toNum(getField(self as MObj, "width") ?? 0), toNum(getField(self as MObj, "height") ?? 0)],
    setBitmap: (vm, self, a) => {
      const v = A(a, 0);
      const bmp = v instanceof MResourceId ? loadResource(vm, sim, v) : v;
      (self as MObj).nat.bmp = bmp;
      const c = bmp instanceof MObj ? bmp.nat?.canvas : null;
      if (c) {
        setField(self as MObj, "width", c.w);
        setField(self as MObj, "height", c.h);
      }
      return null;
    },
    draw: (vm, self, a) => {
      const o = self as MObj;
      if (getField(o, "isVisible") === false || !(o.nat?.bmp instanceof MObj)) return null;
      const d = A(a, 0);
      const fn = vm.member(d, vm.idOf("drawBitmap"));
      if (fn !== undefined) vm.callValue(fn, [toNum(getField(o, "locX") ?? 0), toNum(getField(o, "locY") ?? 0), o.nat.bmp]);
      return null;
    },
  });
  const Text = vm.nativeClass(W + "Text", W + "Drawable");
  vm.defFns(Text, {
    initialize: (vm, self, a) => {
      const o = A(a, 0);
      const g = (k: string) => (o instanceof MDict ? o.get(vm.sym(vm.idOf(k))) : null);
      (self as MObj).nat = { text: resText(g("text")), color: g("color"), font: g("font"), x: g("locX"), y: g("locY"), just: g("justification"), sized: g("width") !== null && g("height") !== null };
      initDrawable(self as MObj, o);
      return null;
    },
    setText: (_vm, self, a) => {
      (self as MObj).nat.text = A(a, 0);
      return null;
    },
    setColor: (_vm, self, a) => {
      (self as MObj).nat.color = A(a, 0);
      return null;
    },
    draw: (vm, self, a) => {
      const o = self as MObj, n = o.nat;
      const hidden = getField(o, "isVisible") === false;
      chargeItems(vm, hidden ? "nativeCall" : "Text.draw", 0);
      if (hidden) return null;
      const st = (A(a, 0) as MObj).nat as DcState;
      const col = argb(n.color ?? 0xffffff) ?? 0xffffffff;
      const [width, height] = textDimensions(sim, textOf(n.text), n.font ?? 2);
      if (!n.sized) {
        setField(o, "width", width);
        setField(o, "height", height);
      }
      drawTextAt(sim, st, toNum(getField(o, "locX") ?? n.x ?? 0), toNum(getField(o, "locY") ?? n.y ?? 0), n.font ?? 2, textOf(n.text), toNum(n.just ?? 2), col, null);
      return null;
    },
    setFont: (_vm, self, a) => {
      (self as MObj).nat.font = A(a, 0);
      return null;
    },
    setJustification: (_vm, self, a) => {
      (self as MObj).nat.just = A(a, 0);
      return null;
    },
    setBackgroundColor: (_vm, self, a) => {
      (self as MObj).nat.bg = A(a, 0);
      return null;
    },
  });

  // TextArea: Text wrapped to :width/:height. :font may be a list (largest
  // first); the first that fits is used, as on the device.
  const TextArea = vm.nativeClass(W + "TextArea", W + "Text");
  vm.defFns(TextArea, {
    initialize: (vm, self, a) => {
      const o = A(a, 0);
      initDrawable(self as MObj, o);
      (self as MObj).nat = { text: optOf(o, "text") ?? "", color: optOf(o, "color"), bg: optOf(o, "backgroundColor"), font: optOf(o, "font"), just: optOf(o, "justification") };
      return null;
    },
    draw: (vm, self, a) => {
      const o = self as MObj, n = o.nat;
      const hidden = getField(o, "isVisible") === false;
      chargeItems(vm, hidden ? "nativeCall" : "TextArea.draw", 0);
      if (hidden) return null;
      const st = (A(a, 0) as MObj).nat as DcState;
      const x = toNum(getField(o, "locX") ?? 0), y = toNum(getField(o, "locY") ?? 0);
      const w = toNum(getField(o, "width") ?? sim.profile.width), h = toNum(getField(o, "height") ?? sim.profile.height);
      const text = textOf(n.text);
      const fonts: Value[] = Array.isArray(n.font) ? n.font : [n.font ?? 2];
      let fv: Value = fonts[fonts.length - 1]!;
      let metrics = fontMetricsFor(sim, fv);
      let fitted: string | null = null;
      for (const f of fonts) {
        const m = fontMetricsFor(sim, f);
        const fit = wrapTextToArea(text, m, w, h, false);
        if (fit !== null) {
          fv = f;
          metrics = m;
          fitted = fit;
          break;
        }
      }
      const lines = (fitted ?? wrapTextToArea(text, metrics, w, h, true) ?? "").split("\n");
      const bg = n.bg === null || n.bg === undefined ? null : argb(n.bg);
      if (bg !== null && bg >>> 24) st.r.fillRect(x, y, w, h, { color: bg });
      const just = toNum(n.just ?? 2);
      const lx = (just & 3) === 1 ? x + w / 2 : (just & 3) === 0 ? x + w : x;
      const step = metrics.height + 3;
      const total = lines.length * metrics.height + Math.max(0, lines.length - 1) * 3;
      const top = just & 4 ? y + (h - total) / 2 : y;
      const col = argb(n.color ?? 0xffffff) ?? 0xffffffff;
      lines.forEach((l, i) => {
        if ((i + 1) * metrics.height + i * 3 <= h + 0.5) drawTextAt(sim, st, lx, top + i * step, fv, l, just & 3, col, null);
      });
      return null;
    },
  });

  // Selectable / Button: a Drawable that shows one of its state drawables
  // (or colours). Focus moves between them in the real UI; here they draw
  // their current state (default unless setState is called).
  const STATES = ["stateDefault", "stateHighlighted", "stateSelected", "stateDisabled", "stateHighlightedSelected"];
  const drawState = (vm: VM, o: MObj, d: Value) => {
    const st = (d as MObj).nat as DcState;
    const n = o.nat;
    const x = toNum(getField(o, "locX") ?? 0), y = toNum(getField(o, "locY") ?? 0);
    const w = toNum(getField(o, "width") ?? 0), h = toNum(getField(o, "height") ?? 0);
    const paint = (v: Value) => {
      if (v === null || v === undefined) return;
      if (typeof v === "number") {
        const c = argb(v);
        if (c !== null && w > 0 && h > 0) {
          const px0 = st.r.pixels;
          st.r.fillRect(x, y, w, h, { color: c });
          sim.charge("Dc.fillRectangle", Math.max(0, sim.cost("Dc.fillRectangle", { pixels: st.r.pixels - px0 })));
        }
      } else if (v instanceof MObj) {
        const drawFn = vm.member(v, vm.idOf("draw"));
        if (drawFn !== undefined) {
          // A state drawable is placed relative to the selectable: shift it
          // by the selectable's origin for this draw only.
          const ox = getField(v, "locX"), oy = getField(v, "locY");
          const shift = v.f.has(vm.idOf("locX"));
          if (shift) {
            setField(v, "locX", x + toNum(ox ?? 0));
            setField(v, "locY", y + toNum(oy ?? 0));
          }
          try {
            vm.callValue(drawFn, [d]);
          } finally {
            if (shift) {
              setField(v, "locX", ox);
              setField(v, "locY", oy);
            }
          }
        }
        else if (v.nat?.canvas) {
          drawResource(st, v.nat);
          const px0 = st.r.pixels;
          blit(st.r, v.nat.canvas, x, y);
          sim.charge(v.nat.kind === "resource" ? "Dc.drawBitmap.resource" : "Dc.drawBitmap", Math.max(0, sim.cost(v.nat.kind === "resource" ? "Dc.drawBitmap.resource" : "Dc.drawBitmap", { pixels: st.r.pixels - px0 })));
        }
      }
    };
    if (n.background !== undefined) paint(n.background);
    paint(getField(o, n.state) ?? n.states[n.state] ?? getField(o, "stateDefault"));
  };
  const initSelectable = (self: MObj, o: Value) => {
    initDrawable(self, o);
    const states: Record<string, Value> = {};
    for (const s of STATES) states[s] = optOf(o, s);
    for (const s of ["stateDefault", "stateHighlighted", "stateSelected", "stateDisabled"]) setField(self, s, states[s]!);
    self.nat = { states, state: "stateDefault", background: optOf(o, "background") ?? undefined, behavior: optOf(o, "behavior") };
  };
  const NO_SUCH_STATE = "State assigned to Selectable does not exist";
  const badState = vm.nativeClass(W + "InvalidSelectableStateException", "Toybox.Lang.Exception");
  vm.defNative(badState, "initialize", (vm, self, a) => {
    (self as MObj).nat = { message: a.length ? vm.str(a[0]!) : NO_SUCH_STATE };
    return null;
  });
  const Selectable = vm.nativeClass(W + "Selectable", W + "Drawable");
  vm.defFns(Selectable, {
    initialize: (_vm, self, a) => {
      initSelectable(self as MObj, A(a, 0));
      return null;
    },
    draw: (vm, self, a) => {
      if (getField(self as MObj, "isVisible") === false) return null;
      drawState(vm, self as MObj, A(a, 0));
      return null;
    },
    getState: (vm, self) => vm.sym(vm.idOf((self as MObj).nat.state)),
    setState: (vm, self, a) => {
      const s = A(a, 0);
      if (!(s instanceof MSym)) return vm.typeMismatch("Symbol", s);
      if (!STATES.includes(s.name)) vm.throwException("Toybox.WatchUi.InvalidSelectableStateException", NO_SUCH_STATE);
      (self as MObj).nat.state = s.name;
      return null;
    },
  });
  const Button = vm.nativeClass(W + "Button", W + "Selectable");
  vm.defFns(Button, {
    initialize: (_vm, self, a) => {
      initSelectable(self as MObj, A(a, 0));
      for (const field of ["background", "behavior"]) setField(self as MObj, field, optOf(A(a, 0), field));
      return null;
    },
  });

  // The compiler's Rez <init> calls this to fill in Rez.Drawables.X and the rest.
  // Garmin's compiler looks for it in Application, or in WatchUi when it builds for an older watch (fenix 3, Connect IQ 1.4).
  const initResources = (vm: VM, self: Value) => fillRez(vm, sim, self, "");
  vm.defFns(UI, {
    initResources,
    requestUpdate: () => {
      sim.requestUpdate("requestUpdate");
      return null;
    },
    pushView: (_vm, _self, a) => {
      const v = A(a, 0) as MObj, d = A(a, 1) as MObj | null;
      sim.queueTransition({ kind: "push", view: v, delegate: d });
      return true;
    },
    popView: () => {
      sim.queueTransition({ kind: "pop" });
      return null;
    },
    switchToView: (_vm, _self, a) => {
      const v = A(a, 0) as MObj, d = A(a, 1) as MObj | null;
      sim.queueTransition({ kind: "switch", view: v, delegate: d });
      return true;
    },
    getCurrentView: () => {
      const t = sim.views[sim.views.length - 1];
      return t ? [t.view, t.delegate] : [null, null];
    },
    loadResource: (vm, _self, a) => loadResource(vm, sim, A(a, 0)),
    showToast: (vm, _self, a) => {
      sim.note(`[toast] ${vm.str(A(a, 0))}`);
      return null;
    },
    showActionMenu: (_vm, _self, a) => {
      const menu = A(a, 0) as MObj, delegate = A(a, 1) as MObj | null;
      sim.queueTransition({ kind: "push", view: menu, delegate });
      return null;
    },
    configureTouchEvents: (vm, _self, a) => {
      const o = A(a, 0);
      const on = o instanceof MDict ? o.get(vm.sym(vm.idOf("enabled"))) : undefined;
      if (typeof on !== "boolean") return vm.throwException("Toybox.Lang.InvalidValueException", "option :enabled is required");
      sim.switchTouch(on);
      return true;
    },
    getTouchEventsConfiguration: (vm) => {
      const d = new MDict();
      d.put(vm.sym(vm.idOf("enabled")), sim.touchEnabled);
      return d;
    },
    ...animations(vm, sim),
  });

  const APP = vm.nativeModule("Toybox.Application");
  const AppBase = vm.nativeClass("Toybox.Application.AppBase");
  vm.defFns(AppBase, {
    initialize: () => null,
    onStart: () => null,
    onStop: () => null,
    getInitialView: () => {
      throw new VmError("Symbol Not Found Error", "AppBase.getInitialView not overridden");
    },
    getProperty: (vm, _self, a) => {
      const name = vm.str(A(a, 0));
      return sim.storage.get("prop:" + name) ?? sim.propertyDefaults.get(name) ?? null;
    },
    setProperty: (vm, _self, a) => {
      sim.storage.set("prop:" + vm.str(A(a, 0)), A(a, 1));
      sim.propertyWrites++;
      return null;
    },
    deleteProperty: (vm, _self, a) => {
      sim.storage.delete("prop:" + vm.str(A(a, 0)));
      sim.propertyWrites++;
      return null;
    },
    clearProperties: () => null,
    saveProperties: () => null,
    onSettingsChanged: () => null,
    getSettingsView: () => null,
    getGlanceView: () => null,
    getServiceDelegate: (vm) => [vm.newObject(vm.nativeClass("Toybox.System.ServiceDelegate"))],
    getGoalView: () => null,
    getSyncDelegate: () => null,
    onBackgroundData: () => null,
    onStorageChanged: () => null,
  });
  vm.defFns(APP, {
    getApp: () => sim.app,
    loadResource: (vm, _self, a) => loadResource(vm, sim, A(a, 0)),
    initResources,
    initBarrelResources: (vm, _self, a) => fillRez(vm, sim, A(a, 0), `${vm.symName((A(a, 1) as MSym).id)}/`),
  });
  const Storage = vm.nativeModule("Toybox.Application.Storage");
  const key = (vm: VM, k: Value): string => storageKey(k) ?? vm.typeMismatch("Number/Float/String/Boolean/Long/Double/Char", k);
  vm.defFns(Storage, {
    getValue: (vm, _self, a) => {
      const stored = sim.storage.get(key(vm, A(a, 0))) ?? null;
      chargeItems(vm, stored === null ? "Storage.getValue.missing" : "Storage.getValue", roughBytes(stored), "Storage.getValue");
      return storedCopy(stored, (o) => fromStorage(sim, o), (v) => made(vm, v));
    },
    setValue: (vm, _self, a) => {
      const k = key(vm, A(a, 0)), v = A(a, 1);
      if (v instanceof MSym || v instanceof MResourceId) vm.typeMismatch("null/Number/Float/String/Array/Boolean/Dictionary/Long/Double/Char/ByteArray", v);
      checkStorable(vm, v);
      const copy = storedCopy(v, (o) => toStorage(sim, o)), most = sim.profile.facts?.storageLimitBytes;
      chargeItems(vm, "Storage.setValue", roughBytes(copy));
      const bytes = holdsObject(copy) ? 0 : storedFormBytes(copy);
      if (bytes > LARGEST_STORED) throw new VmError("Out Of Memory Error", `Storage.setValue: one value takes up to ${LARGEST_STORED} bytes as stored, and this one ${bytes}. No catch stops it: split it over several keys`);
      if (typeof most === "number" && roughStoredBytes(k, copy) + [...sim.storage].reduce((n, [name, held]) => (name === k || name.startsWith("prop:") ? n : n + roughStoredBytes(name, held)), 0) > most) {
        vm.throwException("Toybox.Lang.StorageFullException", "Toybox.Application.Storage.setValue() storage limit exceeded");
      }
      sim.storage.set(k, copy);
      sim.storageWrites++;
      sim.saveStorage();
      return null;
    },
    deleteValue: (vm, _self, a) => {
      sim.storage.delete(key(vm, A(a, 0)));
      sim.storageWrites++;
      sim.saveStorage();
      return null;
    },
    clearValues: () => {
      for (const k of [...sim.storage.keys()]) if (!k.startsWith("prop:")) sim.storage.delete(k);
      sim.storageWrites++;
      sim.saveStorage();
      return null;
    },
  });
  const Props = vm.nativeModule("Toybox.Application.Properties");
  vm.defFns(Props, {
    getValue: (vm, _self, a) => {
      const name = vm.str(A(a, 0)), k = "prop:" + name;
      if (sim.storage.has(k)) return sim.storage.get(k) ?? null;
      if (sim.propertyDefaults.has(name)) return sim.propertyDefaults.get(name) ?? null;
      return vm.throwException("Toybox.Application.Properties.InvalidKeyException", "Key does not exist in Application Properties");
    },
    setValue: (vm, _self, a) => {
      const name = vm.str(A(a, 0)), k = "prop:" + name;
      if (!sim.storage.has(k) && !sim.propertyDefaults.has(name)) vm.throwException("Toybox.Application.Properties.InvalidKeyException", "Key does not exist in Application Properties");
      sim.storage.set(k, A(a, 1));
      sim.propertyWrites++;
      sim.saveStorage();
      return null;
    },
  });
  vm.nativeClass("Toybox.Application.Properties.InvalidKeyException", "Toybox.Lang.Exception");
}

// Storage serialises: what it hands back is never the object that was stored, so changing a
// dictionary read from it changes nothing until it is stored again.
function storedCopy(v: Value, object: (o: MObj | StoredObject) => Value, copied: (v: Value) => Value = (v) => v): Value {
  if (Array.isArray(v)) return copied(v.map((x) => storedCopy(x, object, copied)));
  if (v instanceof Uint8Array) return copied(newBytes(v));
  if (v instanceof MObj || v instanceof StoredObject) return object(v);
  if (!(v instanceof MDict)) return v;
  const d = new MDict(v.size);
  for (const [k, x] of v.entries()) d.put(k, storedCopy(x, object, copied));
  return copied(d);
}

const STORABLE_CLASSES = new Set(["Toybox.Graphics.BitmapReference", "Toybox.WatchUi.BitmapResource", "Toybox.Complications.Id", "Toybox.Application.WatchFaceConfig.Id", "Toybox.BluetoothLowEnergy.ScanResult"]);

function toStorage(sim: Simulator, o: MObj | StoredObject): Value {
  if (o instanceof StoredObject) return o;
  const nat = o.nat as Partial<BitmapNat>;
  if (!nat.canvas) return new StoredObject(o.cls.path, { ...nat });
  return new StoredObject(o.cls.path, {}, { canvas: nat.canvas, paletted: nat.paletted, bpp: nat.bpp, format: sim.res.format.get(nat.canvas) });
}

function fromStorage(sim: Simulator, o: MObj | StoredObject): Value {
  if (o instanceof MObj) return o;
  if (o.image) {
    const { canvas, paletted, bpp, format } = o.image;
    if (format) sim.res.format.set(canvas, format);
    return loadedBitmap(sim, { canvas, kind: "resource", paletted, bpp });
  }
  const made = sim.vm.newObject(sim.vm.nativeClass(o.className));
  made.nat = { ...o.nat };
  return made;
}

// A string key keeps its text, so storage files stay readable; one that
// starts like another type's tag, a property's or an escape gets a backslash in front.
export function storageKey(k: Value): string | undefined {
  if (isStr(k)) return /^(#|[bclf]:|prop:|\\)/.test(String(k)) ? `\\${k}` : String(k);
  if (typeof k === "number") return `#${k}`;
  if (typeof k === "boolean") return `b:${k}`;
  if (k instanceof MChar) return `c:${k.c}`;
  if (k instanceof MLong) return `l:${k.v}`;
  if (k instanceof MFloat || k instanceof MDouble) return `f:${k.v}`;
  return undefined;
}

export function storedKey(key: string): Value {
  const [, tag, rest = ""] = /^(#|[bclf]:|\\)(.*)$/s.exec(key) ?? [];
  if (tag === "#") return Number(rest);
  if (tag === "b:") return rest === "true";
  if (tag === "c:") return new MChar(Number(rest));
  if (tag === "l:") return new MLong(BigInt(rest));
  if (tag === "f:") return new MFloat(Number(rest));
  return tag ? rest : key;
}

const LARGEST_STORED = 32767;
const heldBytes = new WeakMap<object, number>();
const textBytes = (s: string) => new TextEncoder().encode(s).length;

function roughStoredBytes(key: string, v: Value): number {
  return textBytes(key) + roughBytes(v);
}

export function storedObjectBytes({ image }: StoredObject): number {
  return image ? surfaceBytes(image.canvas.w, image.canvas.h, image.format?.bpp || 16) : 4;
}

function roughBytes(v: Value): number {
  if (v instanceof Uint8Array) return v.length;
  if (isStr(v)) return textBytes(String(v));
  if (v instanceof StoredObject) return storedObjectBytes(v);
  if (!Array.isArray(v) && !(v instanceof MDict)) return v instanceof MLong || v instanceof MDouble ? 8 : 4;
  const known = heldBytes.get(v);
  if (known !== undefined) return known;
  const n = Array.isArray(v) ? v.reduce<number>((sum, x) => sum + roughBytes(x), 0) : [...v.entries()].reduce((sum, [k, x]) => sum + roughBytes(k) + roughBytes(x), 0);
  heldBytes.set(v, n);
  return n;
}

function checkStorable(vm: VM, v: Value, depth = 0) {
  if (depth > 32) vm.throwException("Toybox.Lang.UnexpectedTypeException", "nested too deep");
  if (v === null || typeof v === "number" || isStr(v) || typeof v === "boolean" || v instanceof Uint8Array) return;
  if (Array.isArray(v)) {
    for (const x of v) checkStorable(vm, x, depth + 1);
    return;
  }
  if (v instanceof MDict) {
    for (const [k, x] of v.entries()) {
      checkStorable(vm, k, depth + 1);
      checkStorable(vm, x, depth + 1);
    }
    return;
  }
  if (v instanceof MFloat || v instanceof MDouble || v instanceof MLong || v instanceof MChar) return;
  if (v instanceof MObj && STORABLE_CLASSES.has(v.cls.path)) return;
  vm.throwException("Toybox.Lang.UnexpectedTypeException", "UnexpectedTypeException: Given value cannot be serialized");
}

const sameId = (vm: VM, a: Value, b: Value) => (a instanceof MResourceId || b instanceof MResourceId ? eq(a, b) : vm.str(a) === vm.str(b));

function fillRez(vm: VM, sim: Simulator, rez: Value, prefix: string): null {
  if (!(rez instanceof MModule)) return null;
  for (const [table, list] of sim.res.byTable) {
    if (!table.startsWith(prefix)) continue;
    const kind = vm.idOf(table.slice(prefix.length));
    const mod = kind >= 0 ? rez.members.get(kind) : undefined;
    if (!(mod instanceof MModule)) continue;
    for (const e of list) mod.members.set(e.sym, vm.newResourceId(table, e.sym));
  }
  return null;
}

const LOADS_REMEMBERED = 6, NEAR_BYTES = 250_000;

function chargeReach(sim: Simulator, id: number, type: number) {
  const { costs } = sim.profile, depth = sim.res.depth(id), again = sim.res.loadedLately(id, LOADS_REMEMBERED);
  if (costs["WatchUi.loadResource.depth"]) sim.charge("WatchUi.loadResource", sim.cost("WatchUi.loadResource.depth", { bytes: depth }));
  if (type === RES_TYPE.BITMAP && !again && depth >= NEAR_BYTES && costs["WatchUi.loadResource.first"]) sim.charge("WatchUi.loadResource", sim.cost("WatchUi.loadResource.first"));
}

export function loadResource(vm: VM, sim: Simulator, resource: Value): Value {
  if (typeof resource === "number") throw new VmError("Unexpected ResourceId Type", `${resource} isn't a resource`);
  if (!(resource instanceof MResourceId)) vm.typeMismatch("ResourceId", resource);
  const id = resource.id;
  const t = sim.res.type(id);
  chargeItems(vm, t === RES_TYPE.STRING ? "WatchUi.loadResource.string" : "WatchUi.loadResource", 0, "WatchUi.loadResource");
  if (t < 0) throw new VmError("Unexpected ResourceId Type", `${id} isn't a resource`);
  if (t === RES_TYPE.STRING) return sim.res.string(id);
  if (t === RES_TYPE.BITMAP || t === RES_TYPE.JSON) chargeReach(sim, id, t);
  if (t === RES_TYPE.BITMAP) {
    const c = sim.res.bitmap(id);
    if (!c) return null;
    const f = sim.res.format.get(c);
    // The pixels go to the graphics pool, not the app heap: on the fenix 9
    // Pro, two 256x104 atlases and a 156x48 strip added ~18 KB of app memory
    // (mostly their code), not the ~125 KB their pixels would take.
    return loadedBitmap(sim, { canvas: c, kind: "resource", paletted: !!f && f.palette > 0 && f.bpp <= 8, bpp: f?.bpp });
  }
  if (t === RES_TYPE.JSON) {
    sim.charge("Resource.json", sim.cost("Resource.json", { bytes: sim.res.jsonBytes(id) }));
    return sim.res.json(id, vm);
  }
  if (t === RES_TYPE.AUDIO) {
    const o = vm.newObject(vm.nativeClass("Toybox.Audio.AudioResource"));
    o.nat = { audio: id, resource, bytes: sim.res.audioBytes(id), durUs: sim.res.audioDurationUs(id) };
    return o;
  }
  if (t === RES_TYPE.FONT) {
    const font = sim.res.font(id);
    if (!font) sim.warn("font", "custom font resource could not be decoded: drawn with FONT_SMALL");
    const o = vm.newObject(vm.nativeClass("Toybox.WatchUi.FontResource"));
    o.nat = font ? { font } : { fontIndex: 2 };
    if (!sim.apiAllowed("Toybox.Graphics", "FontReference")) return o;
    const reference = vm.newObject(vm.nativeClass("Toybox.Graphics.FontReference"));
    reference.nat = { ...o.nat, resource: o };
    return reference;
  }
  sim.warn("resource", `resource type ${t} not supported yet`);
  return null;
}

// The drawables setLayout gave. A View keeps them in a field its subclasses can use, unless this app has no such name.
export function layoutOf(vm: VM, view: MObj): Value[] {
  const mLayout = vm.idOf("mLayout"), layout = mLayout >= 0 ? view.f.get(mLayout) : view.nat?.layout;
  return Array.isArray(layout) ? layout : [];
}

function drawViewLayout(sim: Simulator, view: MObj, d: Value) {
  for (const x of layoutOf(sim.vm, view)) sim.invoke(x, "draw", [d]);
  const ind = view.nat?.actionMenuIndicator;
  if (ind !== null && ind !== undefined && d instanceof MObj && d.nat instanceof DcState) {
    const st = d.nat;
    const W = st.cv.w, H = st.cv.h;
    const enabled = ind instanceof MDict ? ind.get(sim.vm.sym(sim.vm.idOf("enabled"))) : true;
    if (enabled !== false) {
      const pw = Math.max(6, Math.round(W * 0.022));
      const ph = Math.max(28, Math.round(H * 0.14));
      st.r.fill([roundRect(W - pw - Math.round(W * 0.02), Math.round((H - ph) / 2), pw, ph, Math.floor(pw / 2))], { color: 0xff3b9eff });
    }
  }
}

export function drawTextPicker(sim: Simulator, picker: MObj, dcObj: MObj) {
  const st = dcObj.nat as DcState;
  const W = st.cv.w, H = st.cv.h;
  st.r.fillRect(0, 0, W, H, { color: 0xff000000 });
  const f = fontFor(sim, 2), fs = fontFor(sim, 1);
  const label = "Keyboard";
  f.draw(st.r, Math.round(W / 2 - f.width(label) / 2), Math.round(H / 2 - f.height), label, 0xffffffff);
  const text: string = picker.nat.initial;
  if (text) fs.draw(st.r, Math.round(W / 2 - fs.width(text) / 2), Math.round(H / 2 + 8), text, 0xffaaaaaa);
}

export function drawActionMenu(sim: Simulator, menu: MObj, dcObj: MObj) {
  const st = dcObj.nat as DcState;
  const n = menu.nat;
  const W = st.cv.w, H = st.cv.h;
  st.r.fillRect(0, 0, W, H, { color: 0xff0b0e13 });
  const panelX = Math.round(W * 0.22);
  st.r.fillRect(panelX, 0, W - panelX, H, { color: 0xff161c24 });
  st.r.fillRect(panelX, 0, Math.max(2, Math.round(W * 0.008)), H, { color: 0xff2d7ff9 });
  const f = fontFor(sim, 2);
  const items: MObj[] = n.items;
  const focus = Math.max(0, Math.min(items.length - 1, n.focus ?? 0));
  const rowH = Math.round(H / 5);
  const padX = Math.round(W * 0.06);
  const textX = panelX + padX;
  const rowGap = Math.max(3, Math.round(H * 0.01));
  const cy = H / 2;
  for (let i = 0; i < items.length; i++) {
    const y = cy + (i - focus) * rowH - rowH / 2;
    if (y < -rowH || y > H) continue;
    const it = items[i]!.nat;
    if (i === focus) st.r.fill([roundRect(panelX + Math.round(padX / 2), Math.round(y), W - panelX - padX, rowH - rowGap, 10)], { color: 0xff1e4b7a });
    const label = sim.vm.str(it.label ?? null);
    const whole = st.r.clip;
    st.r.clip = { ...whole, xEnd: Math.min(whole.xEnd, W - Math.round(W * 0.06)) };
    const top = Math.round(y + (rowH - rowGap - f.height) / 2);
    f.draw(st.r, textX, top, label, i === focus ? 0xffffffff : 0xffcccccc);
    st.r.clip = whole;
  }
}

function drawCustomMenu(sim: Simulator, menu: MObj, dcObj: MObj) {
  const st = dcObj.nat as DcState;
  const n = menu.nat;
  const W = st.cv.w, H = st.cv.h;
  const bg = argb(n.backgroundColor ?? 0) ?? 0xff000000;
  st.r.fillRect(0, 0, W, H, { color: bg });
  const items: MObj[] = n.items;
  const focus = Math.max(0, Math.min(items.length - 1, n.focus ?? 0));
  const itemH = (i: number) => (i === focus && n.focusItemHeight ? (n.focusItemHeight as number) : (n.itemHeight as number));
  const ys: number[] = new Array(items.length);
  if (items.length > 0) {
    const fh = itemH(focus);
    ys[focus] = Math.round((H - fh) / 2);
    for (let i = focus - 1; i >= 0; i--) ys[i] = ys[i + 1]! - itemH(i);
    for (let i = focus + 1; i < items.length; i++) ys[i] = ys[i - 1]! + itemH(i - 1);
  }
  const paintSub = (y: number, h: number, fn: (subDc: MObj) => void) => {
    if (h <= 0 || y + h <= 0 || y >= H) return;
    const cv = new Canvas(W, h, true);
    const sub = new DcState(sim, cv, false);
    sub.bg = bg;
    fn(sub.obj());
    blit(st.r, cv, 0, Math.round(y));
  };
  const titleH = (n.titleItemHeight as number | null) ?? Math.round(H * 0.22);
  const titleY = (items.length > 0 ? ys[0]! : Math.round(H * 0.35)) - titleH;
  paintSub(titleY, titleH, (subDc) => sim.invoke(menu, "drawTitle", [subDc]));
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    it.nat.focused = i === focus;
    const h = itemH(i);
    const y = ys[i]!;
    paintSub(y, h, (subDc) => sim.invoke(it, "draw", [subDc]));
  }
  const footerH = (n.footerItemHeight as number | null) ?? Math.round(H * 0.22);
  const footerY = items.length > 0 ? ys[items.length - 1]! + itemH(items.length - 1) : Math.round(H * 0.65);
  paintSub(footerY, footerH, (subDc) => sim.invoke(menu, "drawFooter", [subDc]));
  sim.invoke(menu, "drawForeground", [dcObj]);
}

function drawMenu(sim: Simulator, menu: MObj, dcObj: MObj) {
  const st = dcObj.nat as DcState;
  const n = menu.nat;
  const W = st.cv.w, H = st.cv.h;
  st.r.fillRect(0, 0, W, H, { color: 0xff000000 });
  const fTitle = fontFor(sim, 3), f = fontFor(sim, 2), fs = fontFor(sim, 1);
  const items: MObj[] = n.items;
  const focus: number = n.focus ?? 0;
  const rowH = Math.round(H / 5);
  const edge = Math.round(W / 60), textX = Math.round(W * 0.135), titleY = Math.round(H * 0.085);
  const toggleW = Math.round(W * 0.125), togglePad = Math.round(W * 0.03);
  const toggleY = Math.round(rowH * 0.32), toggleYEnd = Math.round(rowH * 0.65), rowGap = Math.max(4, Math.round(edge / 2));
  const cy = H / 2, r = W / 2;
  const insetAt = (yy: number) => {
    if (!sim.profile.round) return 0;
    const dy = Math.abs(yy - cy);
    if (dy >= r) return r;
    return Math.round(r - Math.sqrt(r * r - dy * dy));
  };
  if (n.title !== null && n.title !== undefined) {
    if (n.title instanceof MObj) {
      sim.invoke(n.title, "draw", [dcObj]);
    } else {
      const t = sim.vm.str(n.title);
      fTitle.draw(st.r, Math.round(W / 2 - fTitle.width(t) / 2), titleY - focus * rowH, t, 0xffffffff);
    }
  }
  for (let i = 0; i < items.length; i++) {
    const y = cy + (i - focus) * rowH - rowH / 2;
    if (y + rowH < 0 || y > H) continue;
    const it = items[i]!.nat;
    const rowMid = y + (rowH - rowGap) / 2;
    const edgeInset = Math.max(insetAt(rowMid), insetAt(rowMid + (rowMid >= cy ? rowH * 0.25 : -rowH * 0.25)));
    const rowLeft = Math.max(textX, edgeInset + Math.round(W * 0.04));
    const rowRight = Math.min(W - Math.round(W * 0.105), W - edgeInset - Math.round(W * 0.04));
    if (rowRight - rowLeft < Math.round(W * 0.45)) continue;
    if (i === focus) st.r.fill([roundRect(edge, Math.round(y), W - 2 * edge, rowH - rowGap, 12)], { color: 0xff1e3a5a });
    const label = sim.vm.str(it.label ?? null);
    const icon = it.icon instanceof MObj ? it.icon : null, iconSize = Math.round(rowH * 0.5), iconY = Math.round(y + (rowH - rowGap - iconSize) / 2);
    const wordsLeft = icon ? rowLeft + iconSize + Math.round(W * 0.025) : rowLeft;
    if (icon && sim.hasMethod(icon, "draw")) {
      const drawn = new Canvas(iconSize, iconSize, true);
      sim.invoke(icon, "draw", [new DcState(sim, drawn, false).obj()]);
      blit(st.r, drawn, rowLeft, iconY);
    } else if (icon) sim.invoke(dcObj, "drawBitmap", [rowLeft, iconY, icon]);
    const hasCtrl = !!(it.toggle || it.checkbox);
    const ctrlRight = rowRight;
    const ctrlLeft = ctrlRight - toggleW;
    const whole = st.r.clip;
    st.r.clip = { ...whole, xEnd: Math.min(whole.xEnd, hasCtrl ? ctrlLeft - togglePad : rowRight) };
    // ToggleMenuItem's docs: its sub-label may be {:enabled => text, :disabled => text}.
    const sub = it.sub instanceof MDict ? it.sub.get(sim.vm.sym(sim.vm.idOf(it.enabled ? "enabled" : "disabled"))) : it.sub;
    const hasSub = sub !== null && sub !== undefined;
    const dim = Math.abs(i - focus) >= 2;
    const fgCol = dim ? 0xff888888 : 0xffffffff;
    const subCol = dim ? 0xff666666 : 0xffaaaaaa;
    const top = Math.round(y + (rowH - rowGap - f.height - (hasSub ? fs.height : 0)) / 2);
    f.draw(st.r, wordsLeft, top, label, fgCol);
    if (hasSub && top + f.height + fs.height <= H - Math.round(H * 0.04)) fs.draw(st.r, wordsLeft, top + f.height, sim.vm.str(sub), subCol);
    st.r.clip = whole;
    if (it.toggle) {
      const on = it.enabled;
      st.r.fill([roundRect(ctrlLeft, Math.round(y + toggleY), toggleW, Math.round(toggleYEnd - toggleY), 10)], { color: on ? 0xff2e9e44 : 0xff555555 });
    } else if (it.checkbox) {
      const box = Math.round(rowH * 0.36);
      const bx = ctrlLeft + Math.round((toggleW - box) / 2);
      const by = Math.round(y + (rowH - rowGap - box) / 2);
      if (it.checked) {
        st.r.fill([roundRect(bx, by, box, box, 7)], { color: dim ? 0xff1f6e2f : 0xff2e9e44 });
        const sw = Math.max(3, Math.round(box * 0.14));
        const x0 = bx + box * 0.22, y0 = by + box * 0.54;
        const x1 = bx + box * 0.43, y1 = by + box * 0.74;
        const x2 = bx + box * 0.80, y2 = by + box * 0.28;
        st.r.fill([thickLine(x0, y0, x1, y1, sw)], { color: fgCol });
        st.r.fill([thickLine(x1, y1, x2, y2, sw)], { color: fgCol });
        st.r.fill([roundRect(x1 - sw / 2, y1 - sw / 2, sw, sw, sw / 2)], { color: fgCol });
      } else {
        st.r.fill([roundRect(bx, by, box, box, 7)], { color: 0xff7a8490 });
        st.r.fill([roundRect(bx + 3, by + 3, box - 6, box - 6, 4)], { color: i === focus ? 0xff1e3a5a : 0xff000000 });
      }
    }
  }
  if (n.footer !== null && n.footer !== undefined) {
    const fFoot = fontFor(sim, 0);
    const fy = cy + (items.length - focus) * rowH - rowH / 2 + Math.round(rowH * 0.16);
    if (fy >= -rowH && fy + fFoot.height <= H) {
      if (n.footer instanceof MObj) sim.invoke(n.footer, "draw", [dcObj]);
      else {
        const ft = sim.vm.str(n.footer);
        const avail = W - 2 * Math.max(insetAt(fy), insetAt(fy + fFoot.height)) - 12;
        if (fFoot.width(ft) <= avail) fFoot.draw(st.r, Math.round(W / 2 - fFoot.width(ft) / 2), fy, ft, 0xff888888);
      }
    }
  }
}

export { MSym };
