import { stubWarning } from "../api/stubs.ts";
import { readable } from "../sim/processes.ts";
import { jsonToValue, type Simulator, valueToJson } from "../sim/sim.ts";
import { toNum, type VM, VmError } from "../vm/vm.ts";
import { f32, isStr, MDict, MDouble, MFloat, MLong, MObj, type Value } from "../vm/values.ts";
import { watchNowS, zoneOffsetS } from "../sim/watch.ts";
import { sunEventUtc } from "./weather.ts";

type Unit = string | number | null;
interface Entry { type: number; long: string; short: string | null; unit: Unit; value: (sim: Simulator) => Value }

const F = (x: number) => new MFloat(f32(x));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const localS = (sim: Simulator, s: number) => s + zoneOffsetS(sim.watch.timezone, s);
const nowDate = (sim: Simulator) => new Date(localS(sim, watchNowS(sim)) * 1000);
const fahrenheit = (c: number) => Math.round((c * 9) / 5 + 32);
const sunSecondOfDay = (sim: Simulator, rise: boolean) => {
  const t = sunEventUtc(sim.watch.location[0], sim.watch.location[1], Math.floor(watchNowS(sim)), rise);
  return t === null ? null : ((localS(sim, t) % 86400) + 86400) % 86400;
};
const fixed = (v: Value) => () => v;
const dayCondition = (sim: Simulator, i: number) => (sim.watch.weatherOn ? (sim.watch.daily[i]?.condition ?? null) : null);

// Garmin's simulator's complications for the fenix 9 Pro, in its order, with
// its labels and units. Values mj simulates elsewhere come from there.
const ENTRIES: Entry[] = [
  { type: 1, long: "Battery", short: "BAT", unit: "%", value: (sim) => Math.round(sim.watch.battery) },
  { type: 2, long: "Steps", short: "STEPS", unit: null, value: (sim) => sim.watch.steps },
  { type: 3, long: "Calories", short: "CAL", unit: null, value: (sim) => sim.watch.calories },
  { type: 4, long: "Floors Climbed", short: "FLRS", unit: null, value: (sim) => sim.watch.floorsClimbed },
  { type: 5, long: "Intensity Minutes", short: "INT MIN", unit: null, value: fixed(0) },
  { type: 6, long: "Date", short: null, unit: null, value: (sim) => `${MONTHS[nowDate(sim).getUTCMonth()]} ${nowDate(sim).getUTCDate()}` },
  { type: 7, long: "Day of Week", short: null, unit: null, value: (sim) => `${DAYS[nowDate(sim).getUTCDay()]} ${nowDate(sim).getUTCDate()}` },
  { type: 8, long: "Current Weather", short: null, unit: null, value: (sim) => (sim.watch.weatherOn ? sim.watch.weather.condition! : null) },
  { type: 9, long: "1-Day Forecast", short: null, unit: null, value: (sim) => dayCondition(sim, 1) },
  { type: 10, long: "2-Day Forecast", short: null, unit: null, value: (sim) => dayCondition(sim, 2) },
  { type: 11, long: "3-Day Forecast", short: null, unit: null, value: (sim) => dayCondition(sim, 3) },
  { type: 12, long: "Next Event Time", short: "CAL", unit: null, value: fixed("12:00") },
  { type: 13, long: "Sunrise", short: "RISE", unit: "s", value: (sim) => sunSecondOfDay(sim, true) },
  { type: 14, long: "Sunset", short: "SET", unit: "s", value: (sim) => sunSecondOfDay(sim, false) },
  { type: 15, long: "Altitude", short: "ALT", unit: 3, value: (sim) => F(sim.watch.altitude) },
  { type: 16, long: "Barometric Pressure", short: "BARO", unit: "Pa", value: (sim) => F(sim.watch.pressure) },
  { type: 17, long: "Notification Count", short: "NOTIF", unit: null, value: (sim) => sim.watch.notifications },
  { type: 18, long: "Heart Rate", short: "HR", unit: null, value: (sim) => sim.watch.heartRate },
  { type: 19, long: "Weekly Run Distance", short: "RUN", unit: 1, value: () => F(0) },
  { type: 20, long: "Weekly Bike Distance", short: "BIKE", unit: 1, value: () => F(0) },
  { type: 21, long: "Recovery Time", short: null, unit: null, value: fixed(300) },
  { type: 22, long: "Stress", short: null, unit: null, value: (sim) => sim.watch.stress },
  { type: 23, long: "Body Battery", short: "BODY", unit: "%", value: (sim) => sim.watch.bodyBattery },
  { type: 24, long: "VO2 Max. Run", short: "VO2 MAX.", unit: null, value: (sim) => sim.watch.profile.vo2maxRunning! },
  { type: 25, long: "VO2 Max. Bike", short: "VO2 MAX.", unit: null, value: (sim) => sim.watch.profile.vo2maxCycling! },
  { type: 26, long: "Training Status", short: null, unit: null, value: fixed("No Result") },
  { type: 27, long: "5k Race Prediction", short: null, unit: "s", value: fixed(0) },
  { type: 28, long: "10k Race Prediction", short: null, unit: "s", value: fixed(0) },
  { type: 29, long: "Half Marathon Race Prediction", short: null, unit: "s", value: fixed(0) },
  { type: 30, long: "Marathon Race Prediction", short: null, unit: "s", value: fixed(0) },
  { type: 31, long: "5k Pace Prediction", short: null, unit: 4, value: () => F(0) },
  { type: 32, long: "10k Pace Prediction", short: null, unit: 4, value: () => F(0) },
  { type: 33, long: "Half Marathon Pace Prediction", short: null, unit: 4, value: () => F(0) },
  { type: 34, long: "Marathon Pace Prediction", short: null, unit: 4, value: () => F(0) },
  { type: 35, long: "Pulse Oximeter", short: null, unit: "%", value: fixed(98) },
  { type: 36, long: "Respiration Rate", short: null, unit: null, value: (sim) => sim.watch.respirationRate },
  { type: 37, long: "Solar Input", short: "SOLAR", unit: "%", value: fixed(50) },
  { type: 38, long: "Current Temperature", short: "NOW", unit: 5, value: (sim) => (sim.watch.weatherOn ? F(sim.watch.weather.temperature!) : null) },
  { type: 39, long: "High/Low Temperature", short: null, unit: null, value: (sim) => (sim.watch.weatherOn && sim.watch.daily[0] ? `${fahrenheit(sim.watch.daily[0].highTemperature!)}/${fahrenheit(sim.watch.daily[0].lowTemperature!)}` : null) },
  { type: 41, long: "Last Golf", short: null, unit: null, value: fixed("70(-2)") },
  { type: 42, long: "Sleep Score", short: "SLEEP", unit: null, value: fixed(24) },
];

const labelKey = (long: string) => long.replace(/[^A-Za-z0-9]/g, "").toLowerCase();
export const complicationName = (type: number) => ENTRIES.find((e) => e.type === type)?.long ?? `Complication ${type}`;
export const COMPLICATION_TYPES = ENTRIES.map((e) => e.type);
export const complicationKey = (type: number) => labelKey(complicationName(type));
export const complicationType = (name: string) => ENTRIES.find((e) => String(e.type) === name || labelKey(e.long) === name.toLowerCase())?.type;

// A value a script set reads as the type of the complication's own value.
function valueOf(sim: Simulator, e: Entry): Value {
  const raw = sim.watch.complications.get(e.type);
  const own = e.value(sim);
  if (raw === undefined) return own;
  if (raw === "null") return null;
  const n = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(n) || typeof own === "string") return raw;
  return own instanceof MFloat ? F(n) : Math.round(n);
}

const shortLabel = (sim: Simulator, e: Entry) =>
  e.type === 6 ? MONTHS[nowDate(sim).getUTCMonth()]!.toUpperCase() : e.type === 7 ? DAYS[nowDate(sim).getUTCDay()]!.toUpperCase() : e.short;

const numberType = (v: Value) => (typeof v === "number" ? "Number" : v instanceof MFloat ? "Float" : v instanceof MLong ? "Long" : v instanceof MDouble ? "Double" : null);

function checkUpdate(vm: VM, given: Map<string, Value>, value: Value, rangesBefore: Value[]) {
  const newValue = given.get("value") ?? null, shortLabel = given.get("shortLabel") ?? null, ranges = given.get("ranges") ?? null;
  if (newValue !== null && !isStr(newValue) && !numberType(newValue)) vm.typeMismatch("null/Number/Float/String/Long/Double", newValue);
  if (shortLabel !== null && !isStr(shortLabel)) vm.typeMismatch("null/String", shortLabel);
  if (ranges !== null && !Array.isArray(ranges)) vm.typeMismatch("null/Array", ranges);
  const type = numberType(value), fits = (list: Value[]) => list.every((r) => type !== null && numberType(r) === type);
  if (Array.isArray(ranges)) {
    if (!fits(ranges)) vm.typeMismatch(type ?? "null", ranges);
  } else if (!given.has("ranges") && newValue !== null && !fits(rangesBefore)) {
    vm.throwException("Toybox.Lang.InvalidValueException", "Existing range value types are not compatible with new value type.");
  }
}

export function installComplications(vm: VM, sim: Simulator) {
  const C = "Toybox.Complications.";
  const M = vm.nativeModule("Toybox.Complications");
  const Id = vm.nativeClass(C + "Id");
  const Complication = vm.nativeClass(C + "Complication");
  const Iterator = vm.nativeClass(C + "Iterator");
  vm.nativeClass(C + "ComplicationNotFoundException", "Toybox.Lang.Exception");
  const typeOf = (id: Value) => toNum((id as MObj).nat.type);
  const need = (api: string) => sim.requirePermission("ComplicationSubscriber", "Complications." + api);
  const newId = (type: number) => {
    const o = vm.newObject(Id);
    o.nat = { type };
    return o;
  };
  const entryOf = (id: Value) => ENTRIES.find((e) => e.type === typeOf(id)) ?? vm.throwException(C + "ComplicationNotFoundException", "Complication not found");
  const newComplication = (e: Entry) => {
    const o = vm.newObject(Complication);
    o.nat = { type: e.type };
    const set = (k: string, v: Value) => {
      const id = vm.idOf(k);
      if (id >= 0) vm.setMember(o, id, v);
    };
    set("complicationId", newId(e.type));
    set("longLabel", e.long);
    set("shortLabel", shortLabel(sim, e));
    set("unit", e.unit);
    set("value", valueOf(sim, e));
    set("ranges", null);
    return o;
  };
  const heard = sim.keep({ changed: null as Value, subscribed: [] as MObj[] });
  sim.nativeHolders.push(() => [heard.changed]);
  const deliver = (id: MObj) =>
    sim.schedule(sim.now(), "complication changed", () => {
      if (heard.changed !== null && heard.subscribed.includes(id)) sim.callback("onComplicationChanged", () => vm.callValue(heard.changed, [id]));
    });

  const shown = sim.keep(new Map<number, string>());
  const valueText = (type: number) => {
    const e = ENTRIES.find((x) => x.type === type);
    return e ? vm.str(valueOf(sim, e)) : "";
  };
  sim.watchListeners.push(() => {
    for (const id of heard.subscribed) {
      const now = valueText(typeOf(id));
      if (shown.get(typeOf(id)) === now) continue;
      shown.set(typeOf(id), now);
      deliver(id);
    }
  });

  vm.defFns(Id, {
    initialize: (_vm, self, a) => (((self as MObj).nat = { type: toNum(a[0] ?? 0) }), null),
    getType: (_vm, self) => typeOf(self),
    equals: (_vm, self, a) => {
      const o = a[0] ?? null;
      return o instanceof MObj && o.cls === Id && typeOf(o) === typeOf(self);
    },
  });
  vm.defFns(Complication, {
    getType: (_vm, self) => typeOf(self),
    getIcon: () => {
      stubWarning(sim, "Toybox.Complications.Complication.getIcon");
      return null;
    },
  });
  vm.defFns(Iterator, {
    next: (_vm, self) => {
      const it = (self as MObj).nat as { i: number };
      const e = ENTRIES[it.i++];
      return e ? newComplication(e) : null;
    },
  });
  vm.defFns(M, {
    getComplications: () => {
      need("getComplications");
      const o = vm.newObject(Iterator);
      o.nat = { i: 0 };
      return o;
    },
    getComplication: (_vm, _self, a) => {
      need("getComplication");
      return newComplication(entryOf(a[0] ?? null));
    },
    registerComplicationChangeCallback: (_vm, _self, a) => {
      need("registerComplicationChangeCallback");
      heard.changed = a[0] ?? null;
      return null;
    },
    subscribeToUpdates: (_vm, _self, a) => {
      need("subscribeToUpdates");
      const id = a[0] as MObj;
      entryOf(id);
      heard.subscribed.push(id);
      shown.set(typeOf(id), valueText(typeOf(id)));
      deliver(id);
      return true;
    },
    unsubscribeFromUpdates: (_vm, _self, a) => {
      heard.subscribed = heard.subscribed.filter((s) => typeOf(s) !== typeOf(a[0] ?? null));
      return null;
    },
    unsubscribeFromAllUpdates: () => ((heard.subscribed = []), null),
    exitTo: (_vm, _self, [id = null]) => {
      need("exitTo");
      if (!(id instanceof MObj && id.cls === Id)) throw new VmError("Unexpected Type Error", "exitTo takes a Complications.Id");
      const target = ENTRIES.find((e) => e.type === typeOf(id));
      if (!target) return vm.throwException("Toybox.Lang.InvalidValueException", "Invalid complication id to launch");
      sim.leaveFor(target.long, false);
      return null;
    },
    updateComplication: (_vm, _self, a) => {
      sim.requirePermission("ComplicationPublisher", "Complications.updateComplication");
      const id = a[0] ?? null, data = a[1] ?? null, { published } = sim.sys;
      if (typeof id !== "number" || !(data instanceof MDict)) throw new VmError("Invalid Value", "updateComplication takes a Number and a Dictionary such as {:value => 1}");
      const declared = sim.prg.complications?.get(id);
      if (!declared) return vm.throwException("Toybox.Lang.OperationNotAllowedException", "Complication record for given index doesn't exist.");
      const before = published.get(id), now = { ...(before ?? { value: null }) };
      const given = new Map<string, Value>();
      for (const key of ["value", "shortLabel", "unit", "ranges"] as const) {
        const k = vm.idOf(key);
        if (k < 0 || !data.has(vm.sym(k))) continue;
        given.set(key, data.get(vm.sym(k))!);
        now[key] = valueToJson(given.get(key)!);
      }
      checkUpdate(vm, given, given.has("value") ? given.get("value")! : jsonToValue(before?.value ?? null), before?.ranges === undefined ? declared.ranges : (jsonToValue(before.ranges) as Value[] | null) ?? []);
      published.set(id, now);
      if (JSON.stringify(now) !== JSON.stringify(before)) sim.systemEvent(`complication ${id}: ${JSON.stringify(readable(now.value))}`);
      return null;
    },
  });
}
