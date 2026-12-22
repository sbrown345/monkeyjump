import type { WatchFaceConfigTable } from "../prg/watchface-config.ts";
import type { Simulator } from "../sim/sim.ts";
import { toNum, type VM } from "../vm/vm.ts";
import { MDict, MObj, type Value } from "../vm/values.ts";
import { complicationType } from "./complications.ts";

export interface WatchFaceSettings {
  styleId: number | null;
  accentColor: number | null;
  complicationColor: number | null;
  complications: (number | null)[];
}

const CONFIG_TYPE = { style: 0, complication: 1, accentColor: 2, complicationColor: 3 } as const;

export const defaultFace = (t: WatchFaceConfigTable): WatchFaceSettings => ({
  styleId: t.defaultStyle,
  accentColor: t.defaultAccent,
  complicationColor: t.defaultComplicationColor,
  complications: t.complications.map((c) => c.defaultType),
});

// Garmin's simulator's checks, in its order.
function invalid(t: WatchFaceConfigTable, s: WatchFaceSettings): string | null {
  if (s.styleId !== null && !t.styles.includes(s.styleId)) return "Invalid style id.";
  if (s.accentColor !== null && t.accentColors.length && !t.accentColors.includes(s.accentColor)) return "Invalid color value, not included in the custom colors.";
  if (s.complicationColor !== null && t.complicationColors.length && !t.complicationColors.includes(s.complicationColor)) return "Invalid color value, not included in the custom colors.";
  if (s.complications.length !== t.complications.length) return "Complication settings array size mismatch.";
  return null;
}

export function installWatchFaceConfig(vm: VM, sim: Simulator) {
  const W = "Toybox.Application.WatchFaceConfig.";
  const M = vm.nativeModule("Toybox.Application.WatchFaceConfig");
  const Settings = vm.nativeClass(W + "Settings");
  const Color = vm.nativeClass(W + "Color");
  const Ref = vm.nativeClass(W + "ComplicationRef");
  const Id = vm.nativeClass(W + "Id");
  const table = () => sim.prg.watchFaceConfig ?? null;
  const id = (k: string) => vm.idOf(k);
  const set = (o: MObj, k: string, v: Value) => {
    if (id(k) >= 0) o.f.set(id(k), v);
  };
  const get = (o: Value, k: string): Value => (o instanceof MObj && id(k) >= 0 ? (o.f.get(id(k)) ?? null) : null);
  const nulls = (fields: string[]) => (_vm: VM, self: Value) => {
    for (const k of fields) set(self as MObj, k, null);
    return null;
  };
  const color = (rgb: number | null) => {
    if (rgb === null) return null;
    const c = vm.newObject(Color);
    set(c, "color", rgb);
    return c;
  };
  const newId = () => {
    const o = vm.newObject(Id);
    o.nat = { index: 0 };
    return o;
  };
  const toObject = (s: WatchFaceSettings) => {
    const o = vm.newObject(Settings);
    set(o, "styleId", s.styleId);
    set(o, "accentColor", color(s.accentColor));
    set(o, "complicationColor", color(s.complicationColor));
    const t = table()!;
    set(o, "complicationSettings", s.complications.map((type, i) => {
      const r = vm.newObject(Ref);
      set(r, "complicationId", type === null ? null : newComplicationId(vm, type));
      set(r, "uniqueIdentifier", t.complications[i]?.id ?? null);
      return r;
    }));
    return o;
  };
  const fromObject = (o: Value): WatchFaceSettings => {
    const rgb = (c: Value) => (get(c, "color") === null ? null : toNum(get(c, "color")));
    const refs = get(o, "complicationSettings");
    return {
      styleId: get(o, "styleId") === null ? null : toNum(get(o, "styleId")),
      accentColor: rgb(get(o, "accentColor")),
      complicationColor: rgb(get(o, "complicationColor")),
      complications: Array.isArray(refs) ? refs.map((r) => { const cid = get(r, "complicationId"); return cid instanceof MObj ? toNum(cid.nat?.type ?? null) : null; }) : [],
    };
  };

  vm.defFns(Settings, { initialize: nulls(["styleId", "accentColor", "complicationColor", "complicationSettings"]) });
  vm.defFns(Color, { initialize: nulls(["color"]) });
  vm.defFns(Ref, { initialize: nulls(["complicationId", "uniqueIdentifier"]) });
  vm.defFns(Id, { equals: (_vm, self, a) => a[0] instanceof MObj && a[0].cls === (self as MObj).cls });
  vm.defFns(M, {
    getIds: () => (table() && sim.watch.watchFace ? [newId()] : table() ? [] : null),
    getSettings: () => {
      const t = table();
      if (!t) return null;
      sim.watch.watchFace ??= defaultFace(t);
      return toObject(sim.watch.watchFace);
    },
    setSettings: (_vm, _self, a) => {
      const t = table();
      if (!t) return vm.throwException("Toybox.Lang.InvalidValueException", "Failed to load WatchFaceConfig table, app may not support this feature.");
      const s = fromObject(a[1] ?? null);
      const bad = invalid(t, s);
      if (bad) return vm.throwException("Toybox.Lang.InvalidValueException", bad);
      sim.watch.watchFace = s;
      return null;
    },
  });

  sim.editWatchFace = (field, raw) => {
    const t = table();
    if (!t) throw new Error("state watchFace: this app has no <watchface-config> resource");
    const s = structuredClone(sim.watch.watchFace ?? defaultFace(t));
    const rgb = () => (raw === "none" ? null : Number(raw));
    let type: number;
    if (field === "styleId") (s.styleId = raw === "none" ? null : Number(raw)), (type = CONFIG_TYPE.style);
    else if (field === "accentColor") (s.accentColor = rgb()), (type = CONFIG_TYPE.accentColor);
    else if (field === "complicationColor") (s.complicationColor = rgb()), (type = CONFIG_TYPE.complicationColor);
    else if (/^complication\.\d+$/.test(field)) {
      const uid = Number(field.split(".")[1]);
      const slot = t.complications.findIndex((c) => c.id === uid);
      if (slot < 0) throw new Error(`state watchFace.${field}: no complication slot ${uid} (slots: ${t.complications.map((c) => c.id).join(", ")})`);
      const ct = raw === "none" ? null : complicationType(raw);
      if (ct === undefined) throw new Error(`state watchFace.${field}: no such complication ${JSON.stringify(raw)}`);
      const allowed = t.complications[slot]!.types;
      if (ct !== null && allowed.length && !allowed.includes(ct)) throw new Error(`state watchFace.${field}: slot ${uid} allows complication types ${allowed.join(", ")}`);
      s.complications[slot] = ct;
      type = CONFIG_TYPE.complication;
    } else throw new Error(`state watchFace.${field}: expected styleId, accentColor, complicationColor or complication.<slot id>`);
    if ([s.styleId, s.accentColor, s.complicationColor].some((v) => v !== null && !Number.isFinite(v))) throw new Error(`state watchFace.${field}: expected a number (colours as 0xRRGGBB), or none`);
    const bad = invalid(t, s);
    if (bad) throw new Error(`state watchFace.${field}: ${bad}`);
    sim.watch.watchFace = s;
    const d = sim.topDelegate();
    if (d && sim.hasMethod(d, "onWatchFaceConfigEdited")) {
      const opts = new MDict();
      const put = (k: string, v: Value) => {
        if (id(k) >= 0) opts.put(vm.sym(id(k)), v);
      };
      put("configId", newId());
      put("type", type);
      put("committed", true);
      sim.callback("onWatchFaceConfigEdited", () => sim.invoke(d, "onWatchFaceConfigEdited", [opts]));
    }
  };
}

function newComplicationId(vm: VM, type: number): MObj {
  const o = vm.newObject(vm.nativeClass("Toybox.Complications.Id"));
  o.nat = { type };
  return o;
}
