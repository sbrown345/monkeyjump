// Device-data modules with plausible fixed values, so watch faces and
// widgets that read them run: ActivityMonitor, UserProfile, SensorHistory.
// Each warns once so an agent knows the data is made up.

import { stubWarning } from "../api/stubs.ts";
import type { Simulator } from "../sim/sim.ts";
import { type VM } from "../vm/vm.ts";
import { MDict, MDouble, MFloat, MObj, type Value } from "../vm/values.ts";
import { watchNowS, zoneOffsetS } from "../sim/watch.ts";
import { makeMoment } from "./system.ts";

const GENDER_MALE = 1;

export const PROFILE: Record<string, number> = {
  weight: 75000, // g
  height: 178, // cm
  gender: GENDER_MALE,
  birthYear: 1990,
  restingHeartRate: 55,
  averageRestingHeartRate: 56,
  activityClass: 60,
  sleepTime: 22 * 3600 + 30 * 60,
  wakeTime: 7 * 3600,
  walkingStepLength: 760,
  runningStepLength: 1050,
  swimLength: 25,
  // Garmin's simulator's VO2 max complications.
  vo2maxRunning: 40,
  vo2maxCycling: 40,
  currentSport: 0,
};
export const HEART_RATE_ZONES = [100, 120, 140, 160, 175, 190];

const HISTORY = {
  heartRate: { base: 68, amp: 12, float: false },
  stress: { base: 35, amp: 15, float: false },
  bodyBattery: { base: 62, amp: 10, float: false },
  temperature: { base: 24, amp: 3, float: true },
  elevation: { base: 120, amp: 15, float: true },
  pressure: { base: 101200, amp: 300, float: true },
  oxygenSaturation: { base: 96, amp: 2, float: false },
};
export type HistoryName = keyof typeof HISTORY;
export const HISTORY_NAMES = Object.keys(HISTORY) as HistoryName[];
export const HISTORY_PERIOD_S = 120;
const HISTORY_SAMPLES = 180;

// Newest first: six hours of a made-up wave.
export function defaultHistory(): Record<HistoryName, number[]> {
  const wave = ({ base, amp }: { base: number; amp: number }) => Array.from({ length: HISTORY_SAMPLES }, (_, i) => base + amp * Math.sin(i / 11) + (amp / 4) * Math.sin(i / 3.7));
  return Object.fromEntries(HISTORY_NAMES.map((n) => [n, wave(HISTORY[n])])) as Record<HistoryName, number[]>;
}
const ORDER_OLDEST_FIRST = 1;

export function installDevice(vm: VM, sim: Simulator) {
  const obj = (cls: string, fields: Record<string, Value>) => {
    const o = vm.newObject(vm.nativeClass(cls));
    for (const [k, v] of Object.entries(fields)) {
      const id = vm.idOf(k);
      if (id >= 0) o.f.set(id, v);
    }
    return o;
  };
  const dur = (secs: number) => {
    const o = vm.newObject(vm.nativeClass("Toybox.Time.Duration"));
    o.nat = { v: secs };
    return o;
  };
  const nowSecs = () => Math.floor(sim.epochS + sim.nowMs() / 1000);
  const once = sim.keep(new Set<string>());
  const made = (what: string) => {
    if (once.has(what)) return;
    once.add(what);
    sim.warn("data", `${what}: made-up values unless a state step sets them (docs/scripting.md "Watch state")`);
  };

  const AM = vm.nativeModule("Toybox.ActivityMonitor");
  const amInfo = () =>
    obj("Toybox.ActivityMonitor.Info", {
      steps: sim.watch.steps,
      stepGoal: 10000,
      calories: sim.watch.calories,
      distance: 512000, // cm
      floorsClimbed: sim.watch.floorsClimbed,
      floorsDescended: 5,
      floorsClimbedGoal: 10,
      metersClimbed: new MFloat(21.3),
      metersDescended: new MFloat(15.2),
      activeMinutesDay: obj("Toybox.ActivityMonitor.ActiveMinutes", { total: 34, moderate: 20, vigorous: 7 }),
      activeMinutesWeek: obj("Toybox.ActivityMonitor.ActiveMinutes", { total: 180, moderate: 120, vigorous: 30 }),
      activeMinutesWeekGoal: 150,
      moveBarLevel: 1,
      isSleepMode: false,
      respirationRate: sim.watch.respirationRate,
      stressScore: sim.watch.stress,
      timeToRecovery: 18,
      pushes: null,
      pushGoal: null,
      pushDistance: null,
    });
  vm.defFns(AM, {
    getInfo: () => {
      made("ActivityMonitor.getInfo");
      return amInfo();
    },
    getHistory: () => {
      made("ActivityMonitor.getHistory");
      const day = 86400;
      return Array.from({ length: 7 }, (_, i) =>
        obj("Toybox.ActivityMonitor.History", {
          startOfDay: makeMoment(vm, Math.floor(nowSecs() / day) * day - (i + 1) * day),
          steps: 8000 + ((i * 1371) % 4000),
          stepGoal: 10000,
          calories: 2000 + i * 37,
          distance: 600000 + i * 9000,
          floorsClimbed: 5 + (i % 4),
          floorsDescended: 4 + (i % 3),
          activeMinutes: obj("Toybox.ActivityMonitor.ActiveMinutes", { total: 30 + i, moderate: 20, vigorous: 5 }),
        }),
      );
    },
  });

  const UP = vm.nativeModule("Toybox.UserProfile");
  vm.defFns(UP, {
    getProfile: () => {
      made("UserProfile.getProfile");
      const { currentSport: _, sleepTime, wakeTime, ...fields } = sim.watch.profile;
      const upcoming = (secondOfDay: number) => {
        const zone = sim.watch.timezone, now = watchNowS(sim);
        const today = Math.floor((now + zoneOffsetS(zone, now)) / 86400) * 86400 + secondOfDay;
        const [first, next] = [today, today + 86400].map((local) => local - zoneOffsetS(zone, local - zoneOffsetS(zone, local)));
        return makeMoment(vm, first! > now ? first! : next!);
      };
      return obj("Toybox.UserProfile.Profile", { ...fields, sleepTime: dur(sleepTime!), wakeTime: dur(wakeTime!), upcomingSleepTime: upcoming(sleepTime!), upcomingWakeTime: upcoming(wakeTime!) });
    },
    getHeartRateZones: () => [...sim.watch.heartRateZones],
    getCurrentSport: () => sim.watch.profile.currentSport!,
    getUserActivityHistory: () => {
      stubWarning(sim, "Toybox.UserProfile.getUserActivityHistory");
      return null;
    },
  });

  const SH = vm.nativeModule("Toybox.SensorHistory");
  const series = (name: HistoryName) => (_vm: VM, _self: Value, a: Value[]) => {
    const fn = `get${name[0]!.toUpperCase()}${name.slice(1)}History`;
    made(`SensorHistory.${fn}`);
    const o = a[0];
    const get = (k: string) => (o instanceof MDict ? o.get(vm.sym(vm.idOf(k))) : null);
    const values = sim.watch.history[name];
    const period = get("period");
    const asked = typeof period === "number" ? period : period instanceof MObj ? Math.floor(period.nat.v / HISTORY_PERIOD_S) + 1 : values.length;
    const n = Math.max(0, Math.min(values.length, asked));
    const t = nowSecs();
    const float = HISTORY[name].float;
    const samples = values.slice(0, n).map((v, i) => ({ when: t - i * HISTORY_PERIOD_S, data: float ? new MFloat(v) : Math.round(v) }));
    if (get("order") === ORDER_OLDEST_FIRST) samples.reverse();
    const it = vm.newObject(vm.nativeClass("Toybox.SensorHistory.SensorHistoryIterator"));
    it.nat = { samples, i: 0, float };
    return it;
  };
  vm.defFns(SH, Object.fromEntries(HISTORY_NAMES.map((name) => [`get${name[0]!.toUpperCase()}${name.slice(1)}History`, series(name)])));
  const It = vm.nativeClass("Toybox.SensorHistory.SensorHistoryIterator");
  const num = (v: Value) => (v instanceof MFloat || v instanceof MDouble ? v.v : (v as number));
  const pick = (self: Value, better: (a: number, b: number) => boolean) => {
    const s = (self as MObj).nat.samples as { data: Value }[];
    if (!s.length) return null;
    return s.reduce((x, y) => (better(num(y.data), num(x.data)) ? y : x)).data;
  };
  vm.defFns(It, {
    next: (vm, self) => {
      const n = (self as MObj).nat;
      const s = n.samples[n.i++];
      return s ? obj("Toybox.SensorHistory.SensorSample", { data: s.data, when: makeMoment(vm, s.when) }) : null;
    },
    getMax: (_vm, self) => pick(self, (a, b) => a > b),
    getMin: (_vm, self) => pick(self, (a, b) => a < b),
    getNewestSampleTime: (vm, self) => {
      const s = (self as MObj).nat.samples as { when: number }[];
      return s.length ? makeMoment(vm, Math.max(...s.map((x) => x.when))) : null;
    },
    getOldestSampleTime: (vm, self) => {
      const s = (self as MObj).nat.samples as { when: number }[];
      return s.length ? makeMoment(vm, Math.min(...s.map((x) => x.when))) : null;
    },
  });
}
