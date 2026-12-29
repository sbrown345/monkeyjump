import { averageSpeed, type Lap, maxSpeed, newRecording, type OwnField, type Recording } from "../sim/activity-recording.ts";
import { fitNumbers, fitText } from "../sim/fit.ts";
import type { Simulator } from "../sim/sim.ts";
import { toNum, VmError, type VM } from "../vm/vm.ts";
import { isStr, MDict, MDouble, MFloat, MLong, MObj, type Value } from "../vm/values.ts";
import { makeMoment } from "./system.ts";

interface SessionState { recording: Recording; loggedMs: number; logger: MObj | null }

const ACCEL_HZ = 25;
const DATA_TYPE_STRING = 7, MESG_TYPE_RECORD = 20;
const NUMBER_TYPES = { 1: "sint8", 2: "uint8", 3: "sint16", 4: "uint16", 5: "sint32", 6: "uint32", 8: "float32", 9: "float64" } as const;
// Counted with the 0 that ends them, as in Garmin's simulator (SDK 9.3.0). It allows only the units to be tried to the byte.
const NAME_BYTES = 64, UNITS_BYTES = 16, FIELD_BYTES = 256;
const TIMER_START = 0, TIMER_STOP = 1, TIMER_LAP = 4;

export function installRecording(vm: VM, sim: Simulator) {
  const R = "Toybox.ActivityRecording.";
  const M = vm.nativeModule("Toybox.ActivityRecording");
  const Session = vm.nativeClass(R + "Session");
  const Field = vm.nativeClass("Toybox.FitContributor.Field");
  const sessions: SessionState[] = sim.keep([]);
  const st = (self: Value) => {
    const s = (self as MObj).nat as SessionState;
    if (s.recording.ended) throw new VmError("System Error", "a class method was invoked on a Session that is no longer valid");
    return s;
  };
  const option = (o: Value, name: string): Value => (o instanceof MDict ? o.get(vm.sym(vm.idOf(name))) : null);
  const oneOf = (scope: string, prefix: string, v: Value) => {
    if (v === null) return;
    const known = Object.entries(sim.api.scopes[scope] ?? {}).some(([name, m]) => name.startsWith(prefix) && m.value === v);
    if (!known) throw new VmError("Invalid Value", `${vm.str(v)} is none of ${scope}.${prefix}*`);
  };
  const textBytes = (text: Value) => new TextEncoder().encode(String(text)).length + 1;

  const createField = (recording: Recording, a: Value[]): Value => {
    const [name = null, id = null, type = null, options = null] = a;
    if (!isStr(name)) return vm.typeMismatch("String", name);
    if (!(options instanceof MDict)) throw new VmError("Unexpected Type Error", "createField needs its options");
    const units = option(options, "units"), message = option(options, "mesgType"), count = option(options, "count"), nativeNum = option(options, "nativeNum");
    if (units !== null && !isStr(units)) return vm.typeMismatch("String", units);
    oneOf("Toybox.FitContributor", "DATA_TYPE_", type ?? 0);
    oneOf("Toybox.FitContributor", "MESG_TYPE_", message);
    if (type === DATA_TYPE_STRING && (message ?? MESG_TYPE_RECORD) === MESG_TYPE_RECORD) throw new VmError("Invalid Value", "STRING data types can not be used with the RECORD FIT message type!");
    if (textBytes(name) > NAME_BYTES) throw new VmError("System Error", `createField's name takes ${NAME_BYTES - 1} bytes at most: "${vm.str(name)}"`);
    if (units !== null && textBytes(units) > UNITS_BYTES) throw new VmError("System Error", `createField's :units take ${UNITS_BYTES - 1} bytes at most: "${vm.str(units)}"`);
    if (recording.stoppedS !== null) throw new VmError("System Error", "createField after stop(): make every field before start(), or while recording");
    const fitType = type === DATA_TYPE_STRING ? "string" : NUMBER_TYPES[type as keyof typeof NUMBER_TYPES], elements = count === null ? 1 : toNum(count);
    if (elements < 1) throw new VmError("System Error", "createField's :count is 1 or more");
    if (elements * (fitType === "string" ? 1 : fitNumbers(fitType, [0]).length) > FIELD_BYTES) throw new VmError("Out Of Memory Error", `New Field out of memory for FIT data: a field takes ${FIELD_BYTES} bytes at most`);
    const field = vm.newObject(Field);
    recording.fields.push(field.nat = {
      id: toNum(id) & 0xff, name: String(name), units: units === null ? null : String(units), type: fitType, count: elements,
      message: message === null ? MESG_TYPE_RECORD : toNum(message), nativeNum: nativeNum === null ? null : toNum(nativeNum), data: null,
    } satisfies OwnField);
    return field;
  };
  vm.defFns(M, {
    createSession: (_vm, _self, a) => {
      sim.requirePermission("ActivityRecording", "ActivityRecording.createSession");
      const o = a[0] ?? null;
      if (!(o instanceof MDict)) throw new VmError("Unexpected Type Error", "createSession needs its options");
      const sport = option(o, "sport"), subSport = option(o, "subSport");
      oneOf("Toybox.Activity", "SPORT_", sport);
      oneOf("Toybox.Activity", "SUB_SPORT_", subSport);
      const name = option(o, "name");
      if (name === null) throw new VmError("System Error", "New ActivityRecording session :name option is required");
      if (!isStr(name)) vm.typeMismatch("String", name);
      if (sim.recording && sim.activity.state === "running") throw new VmError("System Error", "Cannot create a new session while recording is active");
      const logger = option(o, "sensorLogger");
      if (logger !== null) sim.warn("approx", "ActivityRecording.createSession's :sensorLogger only counts samples in mj: the FIT file doesn't have the raw sensor data");
      if (option(o, "autoLap") !== null) sim.warn("approx", "ActivityRecording.createSession's :autoLap makes no laps in mj: only Session.addLap does");
      // The docs say an unsaved session comes back. The watch (MJ System, firmware 8.26) and Garmin's simulator (SDK 9.3.0) save it and make a new one.
      if (sim.recording && sim.recording.startS !== null) for (const call of ["Session.save", "ActivityRecording.createSession"]) sim.charge(call, sim.cost(call));
      sim.endRecording(true);
      const s = vm.newObject(Session);
      sim.recording = newRecording(String(name), sport === null ? 0 : toNum(sport), subSport === null ? 0 : toNum(subSport));
      sessions.push(s.nat = { recording: sim.recording, loggedMs: 0, logger: logger instanceof MObj ? logger : null } satisfies SessionState);
      return s;
    },
  });

  const loggedMs = (s: SessionState) => (sim.recording === s.recording ? (s.loggedMs = sim.advanceActivity().timerMs) : s.loggedMs);
  sim.defineEvent("activity timer event", ({ recording, event, lap }: { recording: Recording; event: number; lap: Lap | null }) => {
    if (recording.ended || recording.listener === null) return;
    const data = lap && new MDict();
    if (data) {
      const values: Record<string, Value> = {
        elapsedDistance: new MFloat(lap.distanceM), averageSpeed: new MFloat(averageSpeed(lap)), maxSpeed: new MFloat(maxSpeed(lap.readings)),
        startTime: makeMoment(vm, Math.floor(lap.startS)), elapsedTime: Math.round(lap.elapsedMs), timerTime: Math.round(lap.timerMs),
      };
      for (const [name, value] of Object.entries(values)) if (vm.idOf(name) >= 0) data.put(vm.sym(vm.idOf(name)), value);
    }
    sim.callback("activity timer event", () => vm.callValue(recording.listener, [event, data]));
  });
  const tell = (recording: Recording, event: number, lap: Lap | null = null) => {
    if (recording.listener !== null) sim.scheduleKind("activity timer event", sim.now(), "activity timer event", { recording, event, lap }, recording.listener);
  };
  const end = (self: Value, save: boolean) => {
    loggedMs(st(self));
    sim.endRecording(save);
    return true;
  };
  vm.defFns(Session, {
    start: (_vm, self) => {
      const { recording } = st(self);
      if (sim.activity.state === "running" && recording.startS !== null) return false;
      if (recording.startS === null) sim.beginActivity();
      sim.changeTimer("start");
      tell(recording, TIMER_START);
      return true;
    },
    stop: (_vm, self) => {
      const { recording } = st(self);
      if (sim.activity.state !== "running" || recording.startS === null) return false;
      sim.changeTimer("stop");
      tell(recording, TIMER_STOP);
      return true;
    },
    isRecording: (_vm, self) => st(self).recording.startS !== null && sim.activity.state === "running",
    save: (_vm, self) => end(self, true),
    discard: (_vm, self) => end(self, false),
    addLap: (_vm, self) => {
      const { recording } = st(self);
      if (recording.startS === null) return false;
      sim.advanceActivity();
      const lap = sim.recordLap();
      if (lap) tell(recording, TIMER_LAP, lap);
      return lap !== null;
    },
    setTimerEventListener: (_vm, self, a) => {
      st(self).recording.listener = a[0] ?? null;
      return null;
    },
    createField: (_vm, self, a) => createField(st(self).recording, a),
  });
  vm.defFns(Field, {
    setData: (_vm, self, a) => {
      const field = (self as MObj).nat as OwnField, { type, count } = field, data = a[0] ?? null;
      if (type === "string") {
        if (!isStr(data)) return vm.typeMismatch("String", data);
        if (textBytes(data) > count) throw new VmError("System Error", "setData string too long for allocated space");
        field.data = fitText(String(data), count);
        return null;
      }
      if (Array.isArray(data) && data.length > count) throw new VmError("System Error", "setData input array too long for allocated space");
      const numbers = (Array.isArray(data) ? data : [data]).map((v) => {
        if (typeof v === "number") return v;
        if (v instanceof MFloat || v instanceof MLong || v instanceof MDouble) return v.v;
        throw new VmError("Invalid Value", `Cannot convert object to ${type === "float32" ? "Float" : type === "float64" ? "Double" : "Long"}`);
      });
      field.data = fitNumbers(type as (typeof NUMBER_TYPES)[keyof typeof NUMBER_TYPES], numbers, count);
      return null;
    },
  });
  for (const n of ["DataField", "SimpleDataField"]) vm.defFns(vm.nativeClass("Toybox.WatchUi." + n), { createField: (_vm, _self, a) => createField(sim.fieldRecording(), a) });

  const Logging = "Toybox.SensorLogging.";
  vm.nativeModule("Toybox.SensorLogging");
  const Logger = vm.nativeClass(Logging + "SensorLogger");
  const Stats = vm.nativeClass(Logging + "SensorLoggingStats");
  const stats = (self: Value) => {
    const s = sessions.find((x) => x.logger === self);
    const secs = s ? loggedMs(s) / 1000 : 0;
    const o = vm.newObject(Stats);
    for (const [k, v] of [["sampleCount", Math.floor(secs * ACCEL_HZ)], ["samplePeriod", Math.floor(secs)]] as const) if (vm.idOf(k) >= 0) o.f.set(vm.idOf(k), v);
    return o;
  };
  vm.defFns(Logger, { initialize: () => null, getStats: (_vm, self) => stats(self), getStats2: (_vm, self) => stats(self) });
  vm.defFns(Stats, { initialize: () => null });
}
