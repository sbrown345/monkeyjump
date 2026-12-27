import { stubWarning } from "../api/stubs.ts";
import type { Simulator } from "../sim/sim.ts";
import { toNum, VmError, type VM } from "../vm/vm.ts";
import { isStr, MDict, MDouble, MFloat, MLong, MObj, type Value } from "../vm/values.ts";

interface SessionState {
  recording: boolean;
  ended: boolean;
  recordedUs: number;
  sinceUs: number;
  logger: MObj | null;
}

interface FieldState { type: number; count: number }

const ACCEL_HZ = 25;
const DATA_TYPE_STRING = 7, DATA_TYPE_FLOAT = 8, DATA_TYPE_DOUBLE = 9, MESG_TYPE_RECORD = 20;

export function installRecording(vm: VM, sim: Simulator) {
  const R = "Toybox.ActivityRecording.";
  const M = vm.nativeModule("Toybox.ActivityRecording");
  const Session = vm.nativeClass(R + "Session");
  const Field = vm.nativeClass("Toybox.FitContributor.Field");
  const sessions: SessionState[] = sim.keep([]);
  const recordedUs = (s: SessionState) => s.recordedUs + (s.recording ? sim.now() - s.sinceUs : 0);
  const st = (self: Value) => {
    const s = (self as MObj).nat as SessionState;
    if (s.ended) throw new VmError("System Error", "a class method was invoked on a Session that is no longer valid");
    return s;
  };
  const current = sim.keep({ session: null as SessionState | null });
  const option = (o: Value, name: string): Value => (o instanceof MDict ? o.get(vm.sym(vm.idOf(name))) : null);
  const oneOf = (scope: string, prefix: string, v: Value) => {
    if (v === null) return;
    const known = Object.entries(sim.api.scopes[scope] ?? {}).some(([name, m]) => name.startsWith(prefix) && m.value === v);
    if (!known) throw new VmError("Invalid Value", `${vm.str(v)} is none of ${scope}.${prefix}*`);
  };
  const told = sim.keep({ warned: false });

  const createField = (a: Value[]): Value => {
    const [name = null, , type = null, options = null] = a;
    if (!isStr(name)) return vm.typeMismatch("String", name);
    if (!(options instanceof MDict)) throw new VmError("Unexpected Type Error", "createField needs its options");
    const units = option(options, "units"), message = option(options, "mesgType"), count = option(options, "count");
    if (units !== null && !isStr(units)) return vm.typeMismatch("String", units);
    oneOf("Toybox.FitContributor", "DATA_TYPE_", type ?? 0);
    oneOf("Toybox.FitContributor", "MESG_TYPE_", message);
    if (type === DATA_TYPE_STRING && (message ?? MESG_TYPE_RECORD) === MESG_TYPE_RECORD) throw new VmError("Invalid Value", "STRING data types can not be used with the RECORD FIT message type!");
    const field = vm.newObject(Field);
    field.nat = { type: type as number, count: count === null ? 1 : toNum(count) } satisfies FieldState;
    return field;
  };
  vm.defFns(M, {
    createSession: (_vm, _self, a) => {
      sim.requirePermission("ActivityRecording", "ActivityRecording.createSession");
      if (!told.warned) {
        told.warned = true;
        sim.warn("data", "ActivityRecording: sessions record no FIT file in mj; save() returns true and keeps nothing");
      }
      const o = a[0] ?? null;
      if (!(o instanceof MDict)) throw new VmError("Unexpected Type Error", "createSession needs its options");
      oneOf("Toybox.Activity", "SPORT_", option(o, "sport"));
      oneOf("Toybox.Activity", "SUB_SPORT_", option(o, "subSport"));
      const name = option(o, "name");
      if (name === null) throw new VmError("System Error", "New ActivityRecording session :name option is required");
      if (!isStr(name)) vm.typeMismatch("String", name);
      if (current.session?.recording) throw new VmError("System Error", "Cannot create a new session while recording is active");
      const logger = option(o, "sensorLogger");
      const s = vm.newObject(Session);
      if (current.session) current.session.ended = true;
      current.session = s.nat = { recording: false, ended: false, recordedUs: 0, sinceUs: 0, logger: logger instanceof MObj ? logger : null } satisfies SessionState;
      sessions.push(s.nat);
      return s;
    },
  });
  const end = (self: Value) => {
    const s = st(self);
    s.recordedUs = recordedUs(s);
    s.recording = false;
    s.ended = true;
    return true;
  };
  vm.defFns(Session, {
    start: (_vm, self) => {
      const s = st(self);
      if (s.recording) return false;
      s.recording = true;
      s.sinceUs = sim.now();
      return true;
    },
    stop: (_vm, self) => {
      const s = st(self);
      if (!s.recording) return false;
      s.recordedUs = recordedUs(s);
      s.recording = false;
      return true;
    },
    isRecording: (_vm, self) => st(self).recording,
    save: (_vm, self) => end(self),
    discard: (_vm, self) => end(self),
    addLap: (_vm, self) => {
      stubWarning(sim, "Toybox.ActivityRecording.Session.addLap");
      return st(self).recording;
    },
    setTimerEventListener: () => {
      stubWarning(sim, "Toybox.ActivityRecording.Session.setTimerEventListener");
      return null;
    },
    createField: (_vm, self, a) => {
      st(self);
      return createField(a);
    },
  });
  vm.defFns(Field, {
    setData: (_vm, self, a) => {
      const { type, count } = (self as MObj).nat as FieldState, data = a[0] ?? null;
      if (type === DATA_TYPE_STRING) {
        if (!isStr(data)) return vm.typeMismatch("String", data);
        if (new TextEncoder().encode(String(data)).length >= count) throw new VmError("System Error", "setData string too long for allocated space");
        return null;
      }
      if (Array.isArray(data) && data.length > count) throw new VmError("System Error", "setData input array too long for allocated space");
      for (const v of Array.isArray(data) ? data : [data]) {
        if (typeof v !== "number" && !(v instanceof MFloat) && !(v instanceof MLong) && !(v instanceof MDouble)) throw new VmError("Invalid Value", `Cannot convert object to ${type === DATA_TYPE_FLOAT ? "Float" : type === DATA_TYPE_DOUBLE ? "Double" : "Long"}`);
      }
      return null;
    },
  });
  for (const n of ["DataField", "SimpleDataField"]) vm.defFns(vm.nativeClass("Toybox.WatchUi." + n), { createField: (_vm, _self, a) => createField(a) });

  const Logging = "Toybox.SensorLogging.";
  vm.nativeModule("Toybox.SensorLogging");
  const Logger = vm.nativeClass(Logging + "SensorLogger");
  const Stats = vm.nativeClass(Logging + "SensorLoggingStats");
  const stats = (self: Value) => {
    const s = sessions.find((x) => x.logger === self);
    const secs = s ? recordedUs(s) / 1e6 : 0;
    const o = vm.newObject(Stats);
    for (const [k, v] of [["sampleCount", Math.floor(secs * ACCEL_HZ)], ["samplePeriod", Math.floor(secs)]] as const) if (vm.idOf(k) >= 0) o.f.set(vm.idOf(k), v);
    return o;
  };
  vm.defFns(Logger, { initialize: () => null, getStats: (_vm, self) => stats(self), getStats2: (_vm, self) => stats(self) });
  vm.defFns(Stats, { initialize: () => null });
}
