// Toybox.System, Math, Timer, Time, Attention, Sensor, Activity, Audio.

import { stubWarning } from "../api/stubs.ts";
import type { Simulator } from "../sim/sim.ts";
import { TONE_NOTES, type Note } from "../sim/sound.ts";
import tzLookup from "tz-lookup";
import { displayModeValue, standardOffsetS, watchNowS, zoneOffsetS } from "../sim/watch.ts";
import { singleAtan, singleAtan2 } from "./atan.ts";
import { installAudioIo } from "./audio.ts";
import { locationDegrees, makeLocation } from "./position.ts";
import { OP, toNum, VmError, type VM } from "../vm/vm.ts";
import { f32, MDict, MDouble, MFloat, MLong, MObj, MSym, type Value } from "../vm/values.ts";

const A = (a: Value[], i: number): Value => (i < a.length ? a[i]! : null);
const N = (a: Value[], i: number) => toNum(A(a, i));
const F = (x: number) => new MFloat(f32(x));

const PCM16_MONO_16KHZ_BYTES_PER_SEC = 2 * 16_000;
const PLAYBACK_STOPPED = 0;
const PLAYBACK_PLAYING = 1;
const PLAYBACK_PAUSED = 2;

const deviceSettings = (sim: Simulator) => (sim.profile.facts?.deviceSettings ?? {}) as { touch?: boolean; fontScale?: number; tones?: boolean };

function toneNotes(sim: Simulator, vm: VM, t: Value): Note[] {
  if (!(t instanceof MDict)) {
    const id = toNum(t);
    const measured = (sim.profile.facts?.toneNotes as Record<string, Note[]> | undefined)?.[id];
    return measured ?? TONE_NOTES[id] ?? TONE_NOTES[0]!;
  }
  const profile = t.get(vm.sym(vm.idOf("toneProfile")));
  const notes = (Array.isArray(profile) ? profile : []).map((p) => {
    const n = (p as MObj).nat as { a?: Value; b?: Value } | undefined;
    return { hz: toNum(n?.a ?? 0), ms: toNum(n?.b ?? 0) };
  });
  const repeat = t.get(vm.sym(vm.idOf("repeatCount")));
  return Array.from({ length: 1 + (repeat === null ? 0 : Math.max(0, toNum(repeat))) }, () => notes).flat();
}

const CONNECTION_STATE_NOT_CONNECTED = 1;
const CONNECTION_STATE_CONNECTED = 2;

interface LocalMomentNat { v: number; off: number; tz: number; dst: number; isDst: boolean }

const LOCATION_ONE_SHOT = 0;
const LOCATION_DISABLE = 2;
const QUALITY_NOT_AVAILABLE = 0;
const QUALITY_GOOD = 4;
const GPS_PERIOD_US = 1_000_000;
// The docs of enableSensorEvents: "at a rate of 1 Hz".
const SENSOR_EVENT_US = 1_000_000;

// Garmin's simulator's activity profile, read from its output.
const SPORT_RUNNING = 1;
const SUB_SPORT_GENERIC = 0;
const RUN_PROFILE_ID = 16777216;

export const EPOCH0 = Date.UTC(2026, 10, 17, 10, 0, 0) / 1000;
export function makeMoment(vm: VM, secs: Value) {
  const o = vm.newObject(vm.nativeClass("Toybox.Time.Moment"));
  o.nat = { v: secs };
  return o;
}

export function installSystem(vm: VM, sim: Simulator, randomSeed = 12345) {
  const Sys = vm.nativeModule("Toybox.System");
  vm.defFns(Sys, {
    println: (vm, _self, a) => {
      sim.charge("System.println", sim.cost("System.println"));
      sim.print(vm.str(A(a, 0)));
      return null;
    },
    print: (vm, _self, a) => {
      sim.charge("System.println", sim.cost("System.println"));
      sim.print(vm.str(A(a, 0)), false);
      return null;
    },
    getTimer: () => {
      sim.charge("System.getTimer", sim.cost("System.getTimer"));
      return Math.floor(sim.nowMs()) | 0;
    },
    getClockTime: (vm) => {
      const now = watchNowS(sim), zone = sim.watch.timezone;
      const off = zoneOffsetS(zone, now);
      const d = new Date((now + off) * 1000);
      const o = vm.newObject(vm.nativeClass("Toybox.System.ClockTime"));
      const set = (k: string, v: Value) => vm.setMember(o, vm.idOf(k), v);
      set("hour", d.getUTCHours());
      set("min", d.getUTCMinutes());
      set("sec", d.getUTCSeconds());
      set("timeZoneOffset", off);
      set("dst", off - standardOffsetS(zone, now));
      return o;
    },
    getDeviceSettings: (vm) => {
      const o = vm.newObject(vm.nativeClass("Toybox.System.DeviceSettings"));
      const set = (k: string, v: Value) => {
        const id = vm.idOf(k);
        if (id >= 0) vm.setMember(o, id, v);
      };
      set("screenWidth", sim.profile.width);
      set("screenHeight", sim.profile.height);
      set("screenShape", sim.profile.round ? 1 : 3);
      const ds = deviceSettings(sim);
      set("isTouchScreen", ds.touch ?? sim.profile.touch);
      const btnIds = new Set(sim.profile.buttons.map((b) => b.id));
      const inputButtons = btnIds.size
        ? (btnIds.has("enter") ? 1 : 0) | (btnIds.has("up") ? 2 : 0) | (btnIds.has("down") ? 4 : 0) | (btnIds.has("menu") ? 8 : 0) | (btnIds.has("esc") ? 128 : 0)
        : 1 | 2 | 4 | 8 | 128;
      set("inputButtons", inputButtons);
      set("is24Hour", sim.watch.is24Hour);
      set("tonesOn", ds.tones ?? true);
      set("vibrateOn", true);
      set("partNumber", "006-B4954-00");
      set("monkeyVersion", sim.ciq.split(".").map(Number));
      set("firmwareVersion", sim.profile.firmware.split(".").map(Number));
      set("fontScale", F(ds.fontScale ?? 1));
      set("requiresBurnInProtection", sim.profile.display === "amoled");
      set("isNightModeEnabled", false);
      set("systemLanguage", 0);
      set("distanceUnits", 0);
      set("paceUnits", 0);
      set("heightUnits", 0);
      set("weightUnits", 0);
      set("temperatureUnits", 0);
      set("elevationUnits", 0);
      set("activityTrackingOn", true);
      set("doNotDisturb", false);
      set("phoneConnected", sim.phone !== null);
      const conn = new MDict();
      for (const k of ["bluetooth", "wifi"]) {
        const c = vm.newObject(vm.nativeClass("Toybox.System.ConnectionInfo"));
        const id = vm.idOf("state");
        if (id >= 0) c.f.set(id, k === "bluetooth" && sim.phone ? CONNECTION_STATE_CONNECTED : CONNECTION_STATE_NOT_CONNECTED);
        const kid = vm.idOf(k);
        if (kid >= 0) conn.put(vm.sym(kid), c);
      }
      set("connectionInfo", conn);
      set("connectionAvailable", sim.phone !== null || sim.lte?.state === "connected");
      set("uniqueIdentifier", "monkeyjump-0000");
      set("alarmCount", 0);
      set("notificationCount", sim.watch.notifications);
      return o;
    },
    getSystemStats: (vm) => {
      const o = vm.newObject(vm.nativeClass("Toybox.System.Stats"));
      const set = (k: string, v: Value) => {
        const id = vm.idOf(k);
        if (id >= 0) vm.setMember(o, id, v);
      };
      const total = sim.memoryLimit(), used = sim.memoryUsed();
      sim.leakCheckDue = true;
      set("totalMemory", total);
      set("usedMemory", used);
      set("freeMemory", total - used);
      set("battery", F(sim.watch.battery));
      set("batteryInDays", F(sim.watch.batteryInDays));
      set("charging", sim.watch.charging);
      set("solarIntensity", null);
      return o;
    },
    exit: () => sim.exitApp("System.exit()"),
    exitTo: () => {
      sim.schedule(sim.now(), "exit", () => sim.stopApp());
      return null;
    },
    isAppInstalled: () => {
      stubWarning(sim, "Toybox.System.isAppInstalled");
      return false;
    },
    error: (vm, _self, a) => {
      throw new VmError("System Error", vm.str(A(a, 0)));
    },
    getDisplayMode: () => displayModeValue(sim.watch.display),
  });

  const M = vm.nativeModule("Toybox.Math");
  const sampleVariance = (vm: VM, a: Value[]) => {
    const xs = (A(a, 0) as Value[]).map((v) => toNum(v));
    if (xs.length < 2) return vm.throwException("Toybox.Lang.InvalidValueException", "need at least two samples");
    const m = A(a, 1) === null ? xs.reduce((p, q) => p + q, 0) / xs.length : N(a, 1);
    return xs.reduce((p, q) => p + (q - m) * (q - m), 0) / (xs.length - 1);
  };
  const isWide = (v: Value) => v instanceof MDouble || v instanceof MLong;
  const fl = (double: (x: number) => number, single = double) => (_vm: VM, _s: Value, a: Value[]) => {
    const x = A(a, 0);
    return isWide(x) ? new MDouble(double(toNum(x))) : F(single(f32(toNum(x))));
  };
  const fl2 = (double: (x: number, y: number) => number, single = double) => (_vm: VM, _s: Value, a: Value[]) => {
    const x = A(a, 0), y = A(a, 1);
    return isWide(x) || isWide(y) ? new MDouble(double(toNum(x), toNum(y))) : F(single(f32(toNum(x)), f32(toNum(y))));
  };
  const toWhole = (double: (x: number) => number, single = double) => {
    const real = fl(double, single);
    return (vm: VM, self: Value, a: Value[]) => (typeof a[0] === "number" || a[0] instanceof MLong ? a[0] : real(vm, self, a));
  };
  const numeric = (vm: VM, v: Value): number => {
    if (typeof v === "number" || v instanceof MFloat || v instanceof MDouble || v instanceof MLong) return toNum(v);
    return vm.throwException("Toybox.Lang.UnexpectedTypeException", `Expected a Number, Float, Long or Double, given ${vm.str(v)}`);
  };
  const modeKey = (v: Value): unknown => MDict.keyOf(v);
  const random = sim.keep({ seed: randomSeed });
  const lcg = () => {
    random.seed = (Math.imul(random.seed, 1103515245) + 12345) & 0x7fffffff;
    return random.seed;
  };
  vm.defFns(M, {
    sin: fl(Math.sin), cos: fl(Math.cos), tan: fl(Math.tan),
    asin: fl(Math.asin), acos: fl(Math.acos), atan: fl(Math.atan, singleAtan),
    sqrt: fl(Math.sqrt), ln: fl(Math.log), log: fl2((x, base) => Math.log(x) / Math.log(base)),
    floor: toWhole(Math.floor), ceil: toWhole(Math.ceil), round: toWhole((x) => Math.floor(x + 0.5), (x) => Math.floor(f32(x + 0.5))), toRadians: fl((x) => (x * Math.PI) / 180), toDegrees: fl((x) => (x * 180) / Math.PI),
    atan2: fl2(Math.atan2, singleAtan2),
    pow: fl2(Math.pow),
    max: (vm, _s, a) => (numeric(vm, A(a, 1)) > numeric(vm, A(a, 0)) ? A(a, 1) : A(a, 0)),
    min: (vm, _s, a) => (numeric(vm, A(a, 1)) < numeric(vm, A(a, 0)) ? A(a, 1) : A(a, 0)),
    abs: (vm, _s, a) => {
      const x = A(a, 0);
      if (typeof x === "number") return Math.abs(x) | 0;
      if (x instanceof MFloat) return new MFloat(Math.abs(x.v));
      if (x instanceof MDouble) return new MDouble(Math.abs(x.v));
      if (x instanceof MLong) return new MLong(BigInt.asIntN(64, x.v < 0n ? -x.v : x.v));
      return vm.throwException("Toybox.Lang.UnexpectedTypeException", `Expected a Number, Float, Long or Double, given ${vm.str(x)}`);
    },
    mode: (vm, _s, a) => {
      const counts = new Map<unknown, { v: Value; n: number }>();
      for (const v of A(a, 0) as Value[]) {
        const c = counts.get(modeKey(v));
        if (c) c.n++;
        else counts.set(modeKey(v), { v, n: 1 });
      }
      const top = Math.max(0, ...[...counts.values()].map((c) => c.n));
      const winners = [...counts.values()].filter((c) => c.n === top);
      if (winners.length !== 1) vm.throwException("Toybox.Lang.InvalidValueException", "Found multiple equally common values for 'mode'");
      return winners[0]!.v;
    },
    rand: () => lcg(),
    srand: (_vm, _s, a) => {
      random.seed = N(a, 0) | 0;
      return null;
    },
    mean: (vm, _s, a) => {
      const xs = (A(a, 0) as Value[]).map((v) => toNum(v));
      if (!xs.length) return vm.throwException("Toybox.Lang.InvalidValueException", "mean of an empty array");
      return new MDouble(xs.reduce((p, q) => p + q, 0) / xs.length);
    },
    variance: (vm, _s, a) => new MDouble(sampleVariance(vm, a)),
    stdev: (vm, _s, a) => new MDouble(Math.sqrt(sampleVariance(vm, a))),
  });

  const Timer = vm.nativeClass("Toybox.Timer.Timer");
  vm.defFns(Timer, {
    initialize: (_vm, self) => {
      (self as MObj).nat = { running: false };
      return null;
    },
    start: (vm, self, a) => {
      const o = self as MObj;
      const ms = N(a, 1);
      if (ms < sim.profile.minTimerMs) {
        sim.warn("timer", `Timer.start(${ms} ms) at ${vm.where()}: the watch's fastest timer is ${sim.profile.minTimerMs} ms; clamped`);
      }
      // Restarting a running timer replaces it.
      sim.timers = sim.timers.filter((t) => t.obj !== o);
      if (sim.timers.length >= sim.profile.maxTimers) {
        throw new VmError("Too Many Timers Error", `${sim.timers.length + 1} timers running (limit ${sim.profile.maxTimers})`);
      }
      const periodUs = Math.max(sim.profile.minTimerMs, ms) * 1000;
      sim.addTimer({ obj: o, cb: A(a, 0), periodUs, repeat: A(a, 2) === true, due: sim.now() + periodUs });
      o.nat = { running: true };
      return null;
    },
    stop: (_vm, self) => {
      sim.timers = sim.timers.filter((t) => t.obj !== self);
      return null;
    },
  });

  const T = vm.nativeModule("Toybox.Time");
  const secondsOf = (time: Value): Value => (time as MObj).nat.v;
  const moment = makeMoment;
  const duration = (vm: VM, secs: Value) => {
    const o = vm.newObject(vm.nativeClass("Toybox.Time.Duration"));
    o.nat = { v: secs };
    return o;
  };
  const todayS = () => {
    const zone = sim.watch.timezone, now = watchNowS(sim);
    const midnight = Math.floor((now + zoneOffsetS(zone, now)) / 86400) * 86400;
    return midnight - zoneOffsetS(zone, midnight - zoneOffsetS(zone, midnight));
  };
  vm.defFns(T, {
    now: (vm) => moment(vm, Math.floor(sim.epochS + sim.nowMs() / 1000)),
    today: (vm) => moment(vm, todayS()),
  });
  const Moment = vm.nativeClass("Toybox.Time.Moment");
  const Dur = vm.nativeClass("Toybox.Time.Duration");
  for (const C of [Moment, Dur]) {
    vm.defFns(C, {
      initialize: (_vm, self, a) => {
        (self as MObj).nat = { v: A(a, 0) };
        return null;
      },
      value: (_vm, self) => secondsOf(self),
      add: (vm, self, a) => (C === Moment ? moment : duration)(vm, vm.arith(OP.ADD, secondsOf(self), secondsOf(A(a, 0)))),
      subtract: (vm, self, a) => {
        const o = A(a, 0) as MObj;
        const d = vm.arith(OP.SUB, secondsOf(self), secondsOf(o));
        if (C === Moment && o.cls !== Moment) return moment(vm, d);
        return duration(vm, toNum(d) < 0 ? vm.arith(OP.SUB, 0, d) : d);
      },
      compare: (vm, self, a) => vm.arith(OP.SUB, secondsOf(self), secondsOf(A(a, 0))),
      greaterThan: (_vm, self, a) => toNum(secondsOf(self)) > toNum(secondsOf(A(a, 0))),
      lessThan: (_vm, self, a) => toNum(secondsOf(self)) < toNum(secondsOf(A(a, 0))),
    });
  }
  const scaled = (vm: VM, op: number, self: Value, by: Value) => {
    if (typeof by !== "number" && !(by instanceof MFloat)) throw new VmError("System.error()", "a Duration is multiplied and divided by a Number or Float only");
    return duration(vm, Math.trunc(toNum(vm.arith(op, secondsOf(self), by))) | 0);
  };
  vm.defFns(Dur, {
    divide: (vm, self, a) => scaled(vm, OP.DIV, self, A(a, 0)),
    multiply: (vm, self, a) => scaled(vm, OP.MUL, self, A(a, 0)),
  });
  const Greg = vm.nativeModule("Toybox.Time.Gregorian");
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const unsigned32 = (v: Value) => (v instanceof MLong ? Number(BigInt.asUintN(32, v.v)) : Math.trunc(toNum(v)) >>> 0);
  const info = (vm: VM, a: Value[], medium: boolean, local: boolean) => {
    const nat = (A(a, 0) as MObj).nat as { v: Value; off?: number };
    const at = unsigned32(nat.v);
    const d = new Date(unsigned32(at + (nat.off ?? (local ? zoneOffsetS(sim.watch.timezone, at) : 0))) * 1000);
    const o = vm.newObject(vm.nativeClass("Toybox.Time.Gregorian.Info"));
    const set = (k: string, v: Value) => {
      const id = vm.idOf(k);
      if (id >= 0) vm.setMember(o, id, v);
    };
    set("year", d.getUTCFullYear());
    set("month", medium ? MONTHS[d.getUTCMonth()]! : d.getUTCMonth() + 1);
    set("day", d.getUTCDate());
    set("day_of_week", medium ? DAYS[d.getUTCDay()]! : d.getUTCDay() + 1);
    set("hour", d.getUTCHours());
    set("min", d.getUTCMinutes());
    set("sec", d.getUTCSeconds());
    return o;
  };
  vm.defFns(Greg, {
    info: (vm, _s, a) => info(vm, a, N(a, 1) !== 0, true),
    utcInfo: (vm, _s, a) => info(vm, a, N(a, 1) !== 0, false),
    duration: (vm, _s, a) => {
      const o = A(a, 0) as MDict;
      let total: Value = 0;
      for (const [k, v] of o.entries()) {
        const unit = { seconds: 1, minutes: 60, hours: 3600, days: 86400, years: 31557600 }[(k as MSym).name];
        if (unit !== undefined && v !== null) total = vm.arith(OP.ADD, total, vm.arith(OP.MUL, v, unit));
      }
      return duration(vm, total);
    },
    localMoment: (vm, _s, a) => {
      const [lat, lon] = locationDegrees(A(a, 0));
      const secs = (A(a, 1) as MObj).nat.v as number;
      const zone = tzLookup(lat, lon);
      const year = new Date(secs * 1000).getUTCFullYear();
      const jan = zoneOffsetS(zone, Date.UTC(year, 0, 1) / 1000), jul = zoneOffsetS(zone, Date.UTC(year, 6, 1) / 1000);
      const off = zoneOffsetS(zone, secs);
      const tz = Math.min(jan, jul);
      return localMoment(vm, { v: secs, off, tz, dst: Math.max(jan, jul) - tz, isDst: off !== tz });
    },
    moment: (vm, _s, a) => {
      const o = A(a, 0) as MDict;
      const today = new Date(todayS() * 1000);
      const given = (name: string, otherwise: number) => {
        const v = o.get(vm.sym(vm.idOf(name)));
        return v === null ? otherwise : Math.trunc(toNum(v));
      };
      const month = given("month", today.getUTCMonth() + 1) - 1;
      const hour = given("hour", today.getUTCHours()), minute = given("minute", today.getUTCMinutes()), second = given("second", today.getUTCSeconds());
      const at = new Date(Date.UTC(given("year", today.getUTCFullYear()), month, given("day", today.getUTCDate()), hour, minute, second));
      const isTime = hour >= 0 && hour < 24 && minute >= 0 && minute < 60 && second >= 0 && second < 60;
      if (!isTime || at.getUTCMonth() !== month || at.getUTCFullYear() < 1970) throw new VmError("Invalid Value", `Gregorian.moment: no such date or time, ${vm.str(o)}`);
      return moment(vm, (at.getTime() / 1000) | 0);
    },
  });

  const LocalMoment = vm.nativeClass("Toybox.Time.LocalMoment");
  const localMoment = (vm: VM, nat: LocalMomentNat) => {
    const o = vm.newObject(LocalMoment);
    o.nat = nat;
    return o;
  };
  const lmNat = (v: Value) => (v as MObj).nat as LocalMomentNat;
  vm.defFns(LocalMoment, {
    initialize: (_vm, self, a) => {
      const tz = N(a, 2), dst = N(a, 3), isDst = A(a, 4) === true;
      (self as MObj).nat = { v: N(a, 1), tz, dst, isDst, off: tz + (isDst ? dst : 0) } satisfies LocalMomentNat;
      return null;
    },
    value: (_vm, self) => lmNat(self).v,
    getOffset: (_vm, self) => lmNat(self).off,
    getTimeZoneOffset: (_vm, self) => lmNat(self).tz,
    getDaylightSavingsTimeOffset: (_vm, self) => lmNat(self).dst,
    isDaylightSavingsTime: (_vm, self) => lmNat(self).isDst,
    toMoment: (vm, self) => moment(vm, lmNat(self).v),
    add: (vm, self, a) => localMoment(vm, { ...lmNat(self), v: lmNat(self).v + (A(a, 0) as MObj).nat.v }),
    subtract: (vm, self, a) => {
      const o = A(a, 0) as MObj;
      return o.cls === Dur ? localMoment(vm, { ...lmNat(self), v: lmNat(self).v - o.nat.v }) : duration(vm, Math.abs(lmNat(self).v - o.nat.v));
    },
    compare: (_vm, self, a) => lmNat(self).v - (A(a, 0) as MObj).nat.v,
    greaterThan: (_vm, self, a) => lmNat(self).v > (A(a, 0) as MObj).nat.v,
    lessThan: (_vm, self, a) => lmNat(self).v < (A(a, 0) as MObj).nat.v,
  });

  const Att = vm.nativeModule("Toybox.Attention");
  const tones = sim.keep({ heard: false });
  const onOffMs = (profiles: Value) => {
    const pattern: number[] = [];
    for (const p of Array.isArray(profiles) ? profiles : []) {
      const { a: duty, b: length } = ((p as MObj).nat ?? {}) as { a?: Value; b?: Value }, off = Number(duty) > 0 ? 0 : 1;
      if (pattern.length % 2 === off) pattern.push(Number(length) || 0);
      else if (pattern.length) pattern[pattern.length - 1]! += Number(length) || 0;
      else pattern.push(0, Number(length) || 0);
    }
    return pattern;
  };
  vm.defFns(Att, {
    playTone: (vm, _s, a) => {
      const t = A(a, 0);
      const muted = deviceSettings(sim).tones === false;
      const audible = tones.heard ? (t instanceof MDict ? "Attention.playTone.audibleProfile" : "Attention.playTone.audible") : "Attention.playTone.audibleFirst";
      const key = muted ? "Attention.playTone" : audible;
      sim.charge(key, sim.cost(key));
      tones.heard ||= !muted;
      sim.sounds.push({ atUs: sim.now(), kind: "tone", notes: toneNotes(sim, vm, t), muted });
      sim.note(`[tone] ${t instanceof MDict ? "profile" : vm.str(t)}${muted ? " (silent: the watch's tones setting is off)" : ""}`);
      return null;
    },
    vibrate: (_vm, _s, a) => {
      sim.charge("Attention.vibrate", sim.cost("Attention.vibrate"));
      sim.onVibrate?.(onOffMs(A(a, 0)));
      return null;
    },
    backlight: (_vm, _s, a) => {
      sim.backlightOn = A(a, 0) !== false;
      return null;
    },
  });
  for (const n of ["ToneProfile", "VibeProfile"]) {
    vm.defFns(vm.nativeClass("Toybox.Attention." + n), {
      initialize: (_vm, self, a) => {
        (self as MObj).nat = { a: A(a, 0), b: A(a, 1) };
        return null;
      },
    });
  }

  const S = vm.nativeModule("Toybox.Sensor");
  const sensorEvents = sim.keep({ run: 0 });
  sim.defineEvent("sensor event", ({ run, at, listener }: { run: number; at: number; listener: Value }) => {
    if (run !== sensorEvents.run) return;
    sim.callback("onSensor", () => vm.callValue(listener, [sensorInfo(vm)]));
    const next = at + SENSOR_EVENT_US;
    sim.scheduleKind("sensor event", next, "sensor event", { run, at: next, listener }, listener);
  });
  const sensorInfo = (vm: VM) => {
    const o = vm.newObject(vm.nativeClass("Toybox.Sensor.Info"));
    const set = (k: string, v: Value) => {
      const id = vm.idOf(k);
      if (id >= 0) vm.setMember(o, id, v);
    };
    const acc = sim.accelAt(sim.now());
    set("accel", [acc[0], acc[1], acc[2]]);
    set("mag", [...sim.sensor.mag]);
    set("heading", F(sim.heading));
    set("heartRate", sim.watch.heartRate);
    set("altitude", F(sim.watch.altitude));
    set("pressure", F(sim.watch.pressure));
    set("temperature", F(sim.watch.temperature));
    set("speed", F(sim.watch.speed));
    set("cadence", null);
    set("power", null);
    set("oxygenSaturation", null);
    return o;
  };
  vm.defFns(S, {
    getInfo: (vm) => {
      sim.requirePermission("Sensor", "Sensor.getInfo");
      sim.charge("Sensor.getInfo", sim.cost("Sensor.getInfo"));
      return sensorInfo(vm);
    },
    setEnabledSensors: (_vm, _s, a) => {
      sim.sensor.enabled = ((A(a, 0) as Value[]) ?? []).map((v) => toNum(v));
      return null;
    },
    enableSensorEvents: (vm, _s, a) => {
      sim.requirePermission("Sensor", "Sensor.enableSensorEvents");
      const listener = A(a, 0), run = ++sensorEvents.run;
      if (listener === null) return null;
      sim.scheduleKind("sensor event", sim.now(), "sensor event", { run, at: sim.now(), listener }, listener);
      return null;
    },
    enableSensorType: () => true,
    disableSensorType: () => null,
    registerSensorDataListener: (vm, _s, a) => {
      sim.requirePermission("Sensor", "Sensor.registerSensorDataListener");
      const o = A(a, 1) as MDict;
      const get = (k: string) => (o instanceof MDict ? o.get(vm.sym(vm.idOf(k))) : null);
      const per = get("period");
      const period = per === null ? 1 : toNum(per);
      if (sim.sensor.listener) {
        vm.throwException("Toybox.Lang.OperationNotAllowedException", "More than one instance of data listener not allowed");
      }
      if (period === 0) {
        if (!sim.profile.facts?.listenerPeriod0Delivers) {
          sim.warn("sensor", "registerSensorDataListener :period 0 is accepted but never calls back (Garmin simulator)");
          sim.sensor.listener = { cb: A(a, 0), period: 0, rate: 25, next: Number.MAX_SAFE_INTEGER };
          return null;
        }
        // Measured on the watch: period 0 delivers like period 1. Garmin's
        // simulator never calls back, so code that relies on it can't be
        // tested there.
        sim.warn("sensor", "registerSensorDataListener :period 0: the watch delivers 1 s batches, Garmin's simulator never calls back. Use :period => 1");
      }
      if (period !== 0 && period < sim.profile.sensor.minListenerPeriodS) {
        sim.warn("sensor", `registerSensorDataListener :period ${period}s refused: the fenix 9 Pro only delivers batches once a second (measured)`);
        vm.throwException("Toybox.Lang.InvalidValueException", `period ${period} below ${sim.profile.sensor.minListenerPeriodS}s`);
      }
      const accel = get("accelerometer");
      let rate = 25;
      if (accel instanceof MDict) {
        const r = accel.get(vm.sym(vm.idOf("sampleRate")));
        if (r !== null) rate = toNum(r);
      }
      for (const name of ["gyroscope", "magnetometer"]) {
        const asked = get(name);
        if (asked instanceof MDict && asked.get(vm.sym(vm.idOf("enabled"))) === true) sim.warn("sensor", `registerSensorDataListener :${name}: mj has no ${name}, so its data is null`);
      }
      const hbi = get("heartBeatIntervals");
      const heartBeatIntervals = hbi instanceof MDict && hbi.get(vm.sym(vm.idOf("enabled"))) === true;
      const p = Math.max(1, period);
      sim.sensor.listener = { cb: A(a, 0), period: p * 1e6, rate, next: sim.now() + p * 1e6, heartBeatIntervals };
      return null;
    },
    unregisterSensorDataListener: () => {
      sim.sensor.listener = null;
      return null;
    },
    getMaxSampleRate: () => sim.profile.sensor.maxAccelRate,
  });
  vm.nativeClass("Toybox.Sensor.Info");
  vm.nativeClass("Toybox.Sensor.SensorData");
  vm.nativeClass("Toybox.Sensor.AccelerometerData");
  vm.nativeClass("Toybox.Sensor.HeartRateData");

  const Act = vm.nativeModule("Toybox.Activity");
  vm.defFns(Act, {
    getActivityInfo: (vm) => {
      sim.charge("Sensor.getInfo.noAccel", sim.cost("Sensor.getInfo.noAccel"));
      const o = vm.newObject(vm.nativeClass("Toybox.Activity.Info"));
      const set = (k: string, v: Value) => {
        const id = vm.idOf(k);
        if (id >= 0) vm.setMember(o, id, v);
      };
      const act = sim.activity;
      const timerState = act.state === "running" ? 3 : act.state === "paused" ? 2 : act.timerMs > 0 ? 1 : 0;
      const avgSpeed = act.timerMs > 0 ? act.distanceM / (act.timerMs / 1000) : 0;
      set("currentHeading", F(sim.heading));
      set("track", F(sim.heading));
      set("currentHeartRate", sim.watch.heartRate);
      set("elapsedTime", Math.floor(act.used ? act.elapsedMs : sim.nowMs()));
      set("timerTime", Math.floor(act.timerMs));
      set("timerState", timerState);
      set("elapsedDistance", F(act.distanceM));
      set("currentSpeed", F(sim.watch.speed));
      set("averageSpeed", F(avgSpeed));
      set("altitude", F(sim.watch.altitude));
      set("ambientPressure", F(sim.watch.pressure));
      set("currentCadence", act.cadence);
      set("currentPower", act.power);
      set("currentLocation", sim.watch.gps ? makeLocation(vm, ...sim.watch.location) : null);
      return o;
    },
  });

  vm.defFns(Act, {
    getProfileInfo: (vm) => {
      const o = vm.newObject(vm.nativeClass("Toybox.Activity.ProfileInfo"));
      const set = (k: string, v: Value) => {
        const id = vm.idOf(k);
        if (id >= 0) vm.setMember(o, id, v);
      };
      set("sport", SPORT_RUNNING);
      set("subSport", SUB_SPORT_GENERIC);
      set("name", "Run");
      set("uniqueIdentifier", new MLong(BigInt(RUN_PROFILE_ID)));
      return o;
    },
  });

  const Au = vm.nativeModule("Toybox.Audio");
  const Out = vm.nativeModule("Toybox.Audio.Output");
  const notifyAudio = (state: number) => {
    const h = sim.audio.handler;
    if (h) sim.callback("audioState", () => sim.vm.callValue(h, [state]));
  };
  const sound = sim.keep({ stopping: null as typeof sim.audio.playing });
  const startSound = (vm: VM, res: Value, posMs: number) => {
    sim.requirePermission("AudioOutput", "Audio.Output.play");
    if (res === null) vm.throwException("Toybox.Lang.UnexpectedTypeException", "Expected an object of type Toybox.Audio.AudioSource");
    const r = res as MObj;
    const midFile = posMs > 0;
    // The fenix 9 Pro's audio output goes cold after facts.audioColdAfterMs of
    // silence, and the next play pays Audio.play.first again (WristDoom's watch log).
    const was = sim.audio.playing;
    const quietSince = was && sim.now() >= was.startedAt + was.lenUs - was.fromMs * 1000 ? was.startedAt + was.lenUs - was.fromMs * 1000 : was ? null : sim.audio.quietSinceUs;
    const coldAfterMs = sim.profile.facts?.audioColdAfterMs;
    const warm = (!!was && quietSince === null) || (quietSince !== null && (typeof coldAfterMs !== "number" || sim.now() - quietSince <= coldAfterMs * 1000));
    const first = !warm && !!sim.profile.costs["Audio.play.first"];
    // Warm plays on the fenix 9 Pro (firmware 7.22) cost less over a playing
    // clip and soon after one ended (Audio.play.cutIn, Audio.play.soon up to facts.audioSoonUpToMs).
    const soonMs = sim.profile.facts?.audioSoonUpToMs;
    const cutIn = !!was && quietSince === null;
    const soon = !cutIn && quietSince !== null && typeof soonMs === "number" && sim.now() - quietSince <= soonMs * 1000;
    const has = (k: string) => !!sim.profile.costs[k];
    const key = midFile ? "Audio.playMidFile" : first ? "Audio.play.first" : cutIn && has("Audio.play.cutIn") ? "Audio.play.cutIn" : soon && has("Audio.play.soon") ? "Audio.play.soon" : "Audio.play";
    sim.charge("Audio.play", sim.cost(key), true);
    const opus = r?.nat?.opus === true || (r?.nat?.audio !== undefined && sim.res.isOpus(r.nat.audio));
    const prior = cutIn ? was : sound.stopping;
    sound.stopping = null;
    if (opus && midFile && prior?.opus && prior.id !== r.nat.audio) {
      sim.charge("Audio.play.switchOpus", sim.cost("Audio.play.switchOpus"), true);
    } else if (opus && (!cutIn || (was?.opus && was.id !== r.nat.audio))) {
      sim.charge("Audio.play.opus", sim.cost("Audio.play.opus"), true);
    }
    const bytes = r?.nat?.bytes ?? 0;
    const lenUs = r?.nat?.durUs ?? Math.max(200_000, (bytes / PCM16_MONO_16KHZ_BYTES_PER_SEC) * 1e6);
    const prev = sim.audio.playing;
    const facts = sim.profile.facts;
    const stillPlaying = quietSince === null;
    if (prev && prev.clip === r && posMs === 0 && facts?.audioReplayStops === true && stillPlaying) {
      sim.warn("audio", `Audio.Output.play(clip, 0) of the clip that is playing stops it on the ${sim.profile.name} instead of restarting it (${String(facts.audioReplayStopsFrom ?? "")})`);
      sim.setPlaying(null);
      sim.sounds.push({ atUs: sim.now(), kind: "halt" });
      sim.schedule(sim.now(), "audio stopped", () => notifyAudio(PLAYBACK_STOPPED));
      return null;
    }
    if (prev) sim.note(`[audio] stop ${prev.id} (one source at a time)`);
    const rec = { id: r?.nat?.audio ?? 0, startedAt: sim.now(), lenUs, fromMs: posMs, clip: r, opus };
    sim.audio.paused = null;
    sim.setPlaying(rec);
    sim.sounds.push({ atUs: sim.now(), kind: "clip", sym: rec.id, fromMs: posMs });
    sim.scheduleKind("audio playing", sim.now(), "audio playing", {});
    sim.scheduleKind("audio ended", sim.now() + lenUs - posMs * 1000, "audio stopped", { rec });
    sim.note(`[audio] play ${r?.nat?.audio ?? "?"}${posMs ? ` from ${posMs} ms` : ""}`);
    return null;
  };
  sim.defineEvent("audio playing", () => notifyAudio(PLAYBACK_PLAYING));
  sim.defineEvent("audio ended", ({ rec }: { rec: object }) => {
    if (sim.audio.playing !== rec) return;
    sim.audio.playing = null;
    sim.audio.quietSinceUs = sim.now();
    notifyAudio(PLAYBACK_STOPPED);
  });
  const io = installAudioIo(vm, sim, { notify: notifyAudio, startClip: (src) => startSound(vm, src, 0) });
  vm.defFns(Out, {
    play: (vm, _s, a) => (io.play(A(a, 0)) ? null : startSound(vm, A(a, 0), A(a, 1) === null ? 0 : N(a, 1))),
    stop: () => {
      const was = sim.audio.playing;
      sim.setPlaying(null);
      sim.audio.paused = null;
      sim.sounds.push({ atUs: sim.now(), kind: "halt" });
      if (was) {
        sound.stopping = was;
        sim.schedule(sim.now(), "audio stopped", () => {
          if (sound.stopping === was) sound.stopping = null;
          notifyAudio(PLAYBACK_STOPPED);
        });
      }
      return null;
    },
    pause: () => {
      const was = sim.audio.playing;
      if (!was) return null;
      sim.audio.paused = { id: was.id, atMs: io.pausedAtMs(was.clip) ?? was.fromMs + (sim.now() - was.startedAt) / 1000, clip: was.clip };
      sim.setPlaying(null);
      sim.sounds.push({ atUs: sim.now(), kind: "halt" });
      sim.schedule(sim.now(), "audio paused", () => notifyAudio(PLAYBACK_PAUSED));
      return null;
    },
    resume: (vm) => {
      const p = sim.audio.paused;
      if (!p) return null;
      return io.resume(p) ? null : startSound(vm, p.clip as MObj, Math.round(p.atMs));
    },
    getState: () => (sim.soundIsOn() ? 1 : 0),
    getPosition: () => {
      const facts = sim.profile.facts;
      if (facts?.audioPositionReadsZero === true) {
        sim.warn("audio", `Audio.Output.getPosition() reads 0 on the ${sim.profile.name}, even mid-play (${String(facts.audioPositionReadsZeroFrom ?? "")})`);
        return 0;
      }
      return sim.audio.playing ? sim.audio.playing.fromMs + Math.floor((sim.now() - sim.audio.playing.startedAt) / 1000) : 0;
    },
    getError: () => 0,
    registerStateChangeHandler: (_vm, _s, a) => {
      sim.requirePermission("AudioOutput", "Audio.Output.registerStateChangeHandler");
      sim.audio.handler = A(a, 0);
      return null;
    },
  });
  void Au;
  vm.nativeClass("Toybox.Media.AudioResource");

  const Pos = vm.nativeModule("Toybox.Position");
  const locationEvents = sim.keep({ run: 0 });
  const positionInfo = (vm: VM) => {
    const o = vm.newObject(vm.nativeClass("Toybox.Position.Info"));
    const set = (k: string, v: Value) => {
      const id = vm.idOf(k);
      if (id >= 0) vm.setMember(o, id, v);
    };
    const w = sim.watch;
    set("position", w.gps ? makeLocation(vm, ...w.location) : null);
    set("altitude", w.gps ? F(w.altitude) : null);
    set("speed", w.gps ? F(w.speed) : null);
    set("when", w.gps ? makeMoment(vm, Math.floor(watchNowS(sim))) : null);
    set("accuracy", w.gps ? QUALITY_GOOD : QUALITY_NOT_AVAILABLE);
    set("heading", F(sim.heading));
    return o;
  };
  sim.defineEvent("position", (asked: { run: number; type: number; listener: Value }) => {
    const { run, type, listener } = asked;
    if (run !== locationEvents.run) return;
    if (sim.watch.gps) {
      sim.callback("onPosition", () => vm.callValue(listener, [positionInfo(vm)]));
      if (type === LOCATION_ONE_SHOT) return;
    }
    sim.scheduleKind("position", sim.now() + GPS_PERIOD_US, "position", asked, listener);
  });
  vm.defFns(Pos, {
    enableLocationEvents: (_vm, _s, a) => {
      const opts = A(a, 0), listener = A(a, 1);
      const type = toNum(opts instanceof MDict ? opts.get(vm.sym(vm.idOf("acquisitionType"))) : opts);
      const run = ++locationEvents.run;
      if (type === LOCATION_DISABLE || listener === null) return null;
      sim.scheduleKind("position", sim.now() + GPS_PERIOD_US, "position", { run, type, listener }, listener);
      return null;
    },
    getInfo: (vm) => positionInfo(vm),
  });
}
