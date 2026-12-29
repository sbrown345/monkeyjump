import type { Value } from "../vm/values.ts";
import { baseTypeId, DEVELOPER_DATA_INDEX, type DeveloperField, type FitField, fitNumbers, fitText, type FitType, FitWriter } from "./fit.ts";

export interface Reading { distanceM: number; speed: number | null; altitude: number | null; heartRate: number | null; cadence: number | null; power: number | null; place: [latDeg: number, lonDeg: number] | null }

export interface OwnField { id: number; name: string; units: string | null; type: FitType; count: number; message: number; nativeNum: number | null; data: Uint8Array | null }

interface Times { elapsedMs: number; timerMs: number; distanceM: number }
export interface Lap extends Times { atS: number; startS: number; byApp: boolean; readings: Reading[]; own: DeveloperField[] }

type Entry =
  | { kind: "timer"; atS: number; running: boolean }
  | { kind: "record"; atS: number; reading: Reading; own: DeveloperField[] }
  | { kind: "lap"; lap: Lap };

export interface Recording {
  name: string;
  sport: number;
  subSport: number;
  startS: number | null;
  // When the lap that runs began. Null between a stop and the next start.
  lapStartS: number | null;
  stoppedS: number | null;
  lapFrom: Times;
  readings: Reading[];
  fields: OwnField[];
  entries: Entry[];
  ended: boolean;
  // Recorded by the watch around a data field, and not by the app.
  byWatch: boolean;
  listener: Value;
}

export interface SavedActivity { name: string; bytes: Uint8Array }

export const MESSAGE = { session: 18, lap: 19, record: 20 } as const;
const [FILE_ID, SPORT, EVENT, ACTIVITY, FIELD_DESCRIPTION, DEVELOPER_DATA_ID] = [0, 12, 21, 34, 206, 207];
const FILE_ACTIVITY = 4, MANUFACTURER_DEVELOPMENT = 255, EVENT_TIMER = 0, EVENT_LAP = 9, EVENT_ACTIVITY = 26, TYPE_START = 0, TYPE_STOP = 1, TYPE_STOP_ALL = 4;
const LAP_MANUAL = 0, LAP_SESSION_END = 7;
const FIT_EPOCH_S = 631_065_600;
const NOTHING: Times = { elapsedMs: 0, timerMs: 0, distanceM: 0 };

export const newRecording = (name: string, sport = 0, subSport = 0): Recording => ({ name, sport, subSport, startS: null, lapStartS: null, stoppedS: null, lapFrom: NOTHING, readings: [], fields: [], entries: [], ended: false, byWatch: false, listener: null });

const ownData = (recording: Recording, message: number): DeveloperField[] => recording.fields.flatMap(({ id, message: goesIn, data }) => (goesIn === message && data ? [{ id, data }] : []));

export const timesOf = ({ elapsedMs, timerMs, distanceM }: Times): Times => ({ elapsedMs, timerMs, distanceM });

export function activityFileName({ startS, name }: Recording, utcOffsetS: number): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${new Date((startS! + utcOffsetS) * 1000).toISOString().slice(0, 19).replace(/[T:]/g, "-")}${slug && `-${slug}`}.fit`;
}

export function timerChanged(recording: Recording, atS: number, running: boolean, stopped: boolean) {
  if (running) {
    recording.startS ??= atS;
    recording.lapStartS ??= atS;
  }
  recording.stoppedS = stopped ? atS : null;
  recording.entries.push({ kind: "timer", atS, running });
}

export function addRecord(recording: Recording, atS: number, reading: Reading) {
  recording.readings.push(reading);
  recording.entries.push({ kind: "record", atS, reading, own: ownData(recording, MESSAGE.record) });
}

export function endLap(recording: Recording, atS: number, now: Times, running: boolean, byApp: boolean): Lap {
  const { lapFrom, lapStartS, startS, readings } = recording;
  const lap: Lap = {
    atS, startS: lapStartS ?? startS ?? atS, byApp, readings, own: ownData(recording, MESSAGE.lap),
    elapsedMs: now.elapsedMs - lapFrom.elapsedMs, timerMs: now.timerMs - lapFrom.timerMs, distanceM: now.distanceM - lapFrom.distanceM,
  };
  recording.entries.push({ kind: "lap", lap });
  Object.assign(recording, { lapFrom: now, lapStartS: running ? atS : null, readings: [] });
  return lap;
}

export const averageSpeed = ({ distanceM, timerMs }: Times) => (timerMs > 0 ? distanceM / (timerMs / 1000) : 0);
export const maxSpeed = (readings: Reading[]) => readings.reduce((most, r) => Math.max(most, r.speed ?? 0), 0);

const integer = (type: "enum" | "sint8" | "uint8" | "uint16" | "sint32" | "uint32", num: number, value: number): FitField => ({ num, type, data: fitNumbers(type === "enum" ? "uint8" : type, [Math.round(value)]) });
const time = (num: number, atS: number) => integer("uint32", num, Math.floor(atS) - FIT_EPOCH_S);
const text = (num: number, value: string): FitField => ({ num, type: "string", data: fitText(value) });
const known = (type: "uint8" | "uint16", num: number, value: number | null, scale = 1): FitField[] => {
  if (value === null) return [];
  const scaled = Math.round(value * scale), most = type === "uint8" ? 0xfe : 0xfffe;
  return scaled >= 0 && scaled <= most ? [integer(type, num, scaled)] : [];
};
const place = (num: number, at: Reading["place"] | undefined): FitField[] => (at ? at.map((deg, i) => integer("sint32", num + i, deg * (2 ** 31 / 180))) : []);

function summary(readings: Reading[], num: { speed: number; heartRate: number; cadence: number; power: number }, times: Times): FitField[] {
  const averageAndMost = (type: "uint8" | "uint16", at: number, of: "heartRate" | "cadence" | "power"): FitField[] => {
    const values = readings.flatMap((r) => r[of] ?? []);
    return values.length ? [...known(type, at, values.reduce((a, b) => a + b, 0) / values.length), ...known(type, at + 1, values.reduce((a, b) => Math.max(a, b)))] : [];
  };
  return [
    ...known("uint16", num.speed, averageSpeed(times), 1000), ...known("uint16", num.speed + 1, maxSpeed(readings), 1000),
    ...averageAndMost("uint8", num.heartRate, "heartRate"), ...averageAndMost("uint8", num.cadence, "cadence"), ...averageAndMost("uint16", num.power, "power"),
  ];
}
const total = (times: Times) => [integer("uint32", 7, times.elapsedMs), integer("uint32", 8, times.timerMs), integer("uint32", 9, times.distanceM * 100)];

// The messages, and their order, that Garmin's simulator (SDK 9.3.0) saves for the same calls.
export function encodeRecording(recording: Recording, { atS, now, appId, utcOffsetS }: { atS: number; now: Times; appId: string; utcOffsetS: number }): Uint8Array {
  const fit = new FitWriter(), { name, sport, subSport, fields, entries } = recording, startS = recording.startS!;
  fit.message(FILE_ID, [time(4, startS), integer("uint16", 1, MANUFACTURER_DEVELOPMENT), integer("enum", 0, FILE_ACTIVITY), text(8, "monkeyjump")]);
  fit.message(SPORT, [text(3, name), integer("enum", 0, sport), integer("enum", 1, subSport)]);
  if (fields.length) {
    fit.message(DEVELOPER_DATA_ID, [{ num: 1, type: "byte", data: Uint8Array.from(appId.match(/../g)!, (byte) => parseInt(byte, 16)) }, integer("uint8", 3, DEVELOPER_DATA_INDEX)]);
    for (const { id, name, units, type, message, nativeNum } of fields) {
      fit.message(FIELD_DESCRIPTION, [
        text(3, name), ...(units === null ? [] : [text(8, units)]), integer("uint16", 14, message), integer("uint8", 0, DEVELOPER_DATA_INDEX), integer("uint8", 1, id),
        { num: 2, type: "uint8", data: Uint8Array.of(baseTypeId(type)) }, ...(nativeNum === null ? [] : [integer("uint8", 15, nativeNum)]),
      ]);
    }
  }
  let laps = 0;
  for (const entry of entries) {
    if (entry.kind === "timer") {
      fit.message(EVENT, [time(253, entry.atS), integer("uint32", 3, 0), integer("enum", 0, EVENT_TIMER), integer("enum", 1, entry.running ? TYPE_START : TYPE_STOP_ALL), integer("uint8", 4, 0)]);
    } else if (entry.kind === "record") {
      const { reading } = entry;
      fit.message(MESSAGE.record, [
        time(253, entry.atS), ...place(0, reading.place), integer("uint32", 5, reading.distanceM * 100), ...known("uint16", 2, reading.altitude === null ? null : reading.altitude + 500, 5),
        ...known("uint16", 6, reading.speed, 1000), ...known("uint8", 3, reading.heartRate), ...known("uint8", 4, reading.cadence), ...known("uint16", 7, reading.power),
      ], entry.own);
    } else {
      const { lap } = entry, places = lap.readings.flatMap((r) => (r.place ? [r.place] : []));
      fit.message(MESSAGE.lap, [
        time(253, lap.atS), time(2, lap.startS), ...place(3, places[0]), ...place(5, places.at(-1)), ...total(lap), integer("uint16", 254, laps++),
        ...summary(lap.readings, { speed: 13, heartRate: 15, cadence: 17, power: 19 }, lap),
        integer("enum", 0, EVENT_LAP), integer("enum", 1, TYPE_STOP), integer("enum", 24, lap.byApp ? LAP_MANUAL : LAP_SESSION_END), integer("enum", 25, sport), integer("enum", 39, subSport),
      ], lap.own);
    }
  }
  const readings = entries.flatMap((e) => (e.kind === "record" ? [e.reading] : []));
  fit.message(MESSAGE.session, [
    time(253, atS), time(2, startS), ...place(3, readings.find((r) => r.place)?.place), ...total(now), text(110, name), integer("uint16", 254, 0),
    ...summary(readings, { speed: 14, heartRate: 16, cadence: 18, power: 20 }, now),
    integer("uint16", 25, 0), integer("uint16", 26, laps), integer("enum", 0, EVENT_LAP), integer("enum", 1, TYPE_STOP), integer("enum", 5, sport), integer("enum", 6, subSport), integer("enum", 28, 0),
  ], ownData(recording, MESSAGE.session));
  fit.message(ACTIVITY, [time(253, atS), integer("uint32", 0, now.timerMs), time(5, atS + utcOffsetS), integer("uint16", 1, 1), integer("enum", 2, 0), integer("enum", 3, EVENT_ACTIVITY), integer("enum", 4, TYPE_STOP)]);
  return fit.finish();
}
