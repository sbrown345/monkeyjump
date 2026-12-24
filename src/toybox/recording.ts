import { stubWarning } from "../api/stubs.ts";
import type { Simulator } from "../sim/sim.ts";
import type { VM } from "../vm/vm.ts";
import { MDict, MObj, type Value } from "../vm/values.ts";

interface SessionState {
  recording: boolean;
  recordedUs: number;
  sinceUs: number;
  logger: MObj | null;
}

const ACCEL_HZ = 25;

export function installRecording(vm: VM, sim: Simulator) {
  const R = "Toybox.ActivityRecording.";
  const M = vm.nativeModule("Toybox.ActivityRecording");
  const Session = vm.nativeClass(R + "Session");
  const Field = vm.nativeClass("Toybox.FitContributor.Field");
  const sessions: SessionState[] = sim.keep([]);
  const recordedUs = (s: SessionState) => s.recordedUs + (s.recording ? sim.now() - s.sinceUs : 0);
  const st = (self: Value) => (self as MObj).nat as SessionState;
  const told = sim.keep({ warned: false });

  vm.defFns(M, {
    createSession: (_vm, _self, a) => {
      sim.requirePermission("ActivityRecording", "ActivityRecording.createSession");
      if (!told.warned) {
        told.warned = true;
        sim.warn("data", "ActivityRecording: sessions record no FIT file in mj; save() returns true and keeps nothing");
      }
      const o = a[0] ?? null;
      const logger = o instanceof MDict ? o.get(vm.sym(vm.idOf("sensorLogger"))) : null;
      const s = vm.newObject(Session);
      s.nat = { recording: false, recordedUs: 0, sinceUs: 0, logger: logger instanceof MObj ? logger : null } satisfies SessionState;
      sessions.push(s.nat);
      return s;
    },
  });
  vm.defFns(Session, {
    start: (_vm, self) => {
      const s = st(self);
      if (!s.recording) (s.recording = true), (s.sinceUs = sim.now());
      return true;
    },
    stop: (_vm, self) => {
      const s = st(self);
      if (s.recording) (s.recordedUs = recordedUs(s)), (s.recording = false);
      return true;
    },
    isRecording: (_vm, self) => st(self).recording,
    save: (_vm, self) => ((st(self).recording = false), true),
    discard: (_vm, self) => ((st(self).recording = false), true),
    addLap: () => {
      stubWarning(sim, "Toybox.ActivityRecording.Session.addLap");
      return null;
    },
    setTimerEventListener: () => {
      stubWarning(sim, "Toybox.ActivityRecording.Session.setTimerEventListener");
      return null;
    },
    createField: () => vm.newObject(Field),
  });
  vm.defFns(Field, { setData: () => null });
  for (const n of ["DataField", "SimpleDataField"]) vm.defFns(vm.nativeClass("Toybox.WatchUi." + n), { createField: () => vm.newObject(Field) });

  const Logging = "Toybox.SensorLogging.";
  vm.nativeModule("Toybox.SensorLogging");
  const Logger = vm.nativeClass(Logging + "SensorLogger");
  const Stats = vm.nativeClass(Logging + "SensorLoggingStats");
  const stats = (self: Value) => {
    const s = sessions.find((x) => x.logger === self);
    if (!s) return null;
    const secs = recordedUs(s) / 1e6;
    const o = vm.newObject(Stats);
    for (const [k, v] of [["sampleCount", Math.floor(secs * ACCEL_HZ)], ["samplePeriod", Math.floor(secs)]] as const) if (vm.idOf(k) >= 0) o.f.set(vm.idOf(k), v);
    return o;
  };
  vm.defFns(Logger, { initialize: () => null, getStats: (_vm, self) => stats(self), getStats2: (_vm, self) => stats(self) });
  vm.defFns(Stats, { initialize: () => null });
}
