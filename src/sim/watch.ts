import { readFileSync } from "node:fs";
import tzLookup from "tz-lookup";
import { complicationType } from "../toybox/complications.ts";
import { defaultHistory, FLOORS_GOAL, HEART_RATE_ZONES, HISTORY_NAMES, PROFILE, STEP_GOAL, type HistoryName } from "../toybox/device.ts";
import { CURRENT, DAILY, HOURLY } from "../toybox/weather.ts";
import type { WatchFaceSettings } from "../toybox/watchfaceconfig.ts";
import { serviceEvent } from "./processes.ts";
import type { Simulator } from "./sim.ts";

const DISPLAY_MODES = ["high", "low", "off"] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];
export const displayModeValue = (mode: DisplayMode) => DISPLAY_MODES.indexOf(mode);

export interface PastActivity { sport: number | null; distanceM: number | null; durationS: number | null; startS: number | null }

// Garmin's simulator's values (its weather position, complications and
// sensors), so a run matches it until a script changes them.
export function defaultWatch() {
  return {
    location: [38.85542, -94.79938] as [latDeg: number, lonDeg: number],
    timezone: "UTC",
    gps: false,
    is24Hour: true,
    battery: 87,
    batteryInDays: 12,
    charging: false,
    display: "high" as DisplayMode,
    heartRate: 70,
    altitude: 120,
    pressure: 101325,
    temperature: 22,
    speed: 0,
    steps: 0,
    calories: 0,
    floorsClimbed: 0,
    stress: 89,
    respirationRate: 10,
    notifications: 0,
    bodyBattery: 63,
    weatherOn: true,
    weather: { ...CURRENT } as Record<string, number>,
    hourly: HOURLY.map((r) => ({ ...r })),
    daily: DAILY.map((r) => ({ ...r })),
    profile: { ...PROFILE },
    scheduledTimes: { upcomingSleepTime: null as number | null, upcomingWakeTime: null as number | null },
    heartRateZones: [...HEART_RATE_ZONES],
    history: defaultHistory(),
    activityHistory: [] as PastActivity[],
    installedApps: [] as string[],
    watchFace: null as WatchFaceSettings | null,
    complications: new Map<number, string>(),
  };
}
export type WatchState = ReturnType<typeof defaultWatch>;

// ServiceDelegate.onSteps' docs.
const STEPS_PER_EVENT = 1000;
const NUMBER_KEYS = ["battery", "batteryInDays", "heartRate", "altitude", "pressure", "temperature", "speed", "steps", "calories", "floorsClimbed", "stress", "respirationRate", "notifications", "bodyBattery"] as const;
const BOOLEAN_KEYS = ["gps", "charging", "is24Hour"] as const;
export const WATCH_KEYS = ["time", "timezone", "location", "display", ...BOOLEAN_KEYS, ...NUMBER_KEYS, "weather", "weather.<field>", "hourly.[<hour>.]<field>", "daily.[<day>.]<field>", "profile.<field>", "heartRateZones", "history.<sensor>", "activityHistory", "installedApps", "complication.<name>", "watchFace.<setting>"];

const offsetFormats = new Map<string, Intl.DateTimeFormat>();
export function zoneOffsetS(zone: string, secs: number): number {
  let f = offsetFormats.get(zone);
  if (!f) offsetFormats.set(zone, (f = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" })));
  const name = f.formatToParts(new Date(secs * 1000)).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = /GMT([+-])(\d\d):(\d\d)/.exec(name);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 3600 + Number(m[3]) * 60) : 0;
}

export function standardOffsetS(zone: string, secs: number): number {
  const year = new Date(secs * 1000).getUTCFullYear();
  return Math.min(zoneOffsetS(zone, Date.UTC(year, 0, 1) / 1000), zoneOffsetS(zone, Date.UTC(year, 6, 1) / 1000));
}

const YEAR_5000_S = 95_617_584_000;
export const isWatchDate = (s: unknown): s is number => typeof s === "number" && s >= 0 && s <= YEAR_5000_S;

export const watchNowS = (sim: Simulator) => sim.epochS + sim.nowMs() / 1000;

function number(key: string, raw: string): number {
  const n = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(n)) throw new Error(`state ${key}: expected a number, got ${JSON.stringify(raw)}`);
  return n;
}

function secondsOfDay(key: string, raw: string): number {
  const clock = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(raw);
  if (clock) return Number(clock[1]) * 3600 + Number(clock[2]) * 60;
  const seconds = Number(raw);
  if (raw.trim() && Number.isInteger(seconds) && seconds >= 0 && seconds < 86400) return seconds;
  throw new Error(`state ${key}: expected HH:MM or seconds since midnight (0-86399), got ${JSON.stringify(raw)}`);
}

function onOff(key: string, raw: string): boolean {
  const on = /^(on|true|1|yes)$/i.test(raw), off = /^(off|false|0|no)$/i.test(raw);
  if (!on && !off) throw new Error(`state ${key}: expected on or off, got ${JSON.stringify(raw)}`);
  return on;
}

function setField(key: string, rows: Record<string, number>[], field: string, raw: string) {
  const fields = Object.keys(rows[0] ?? {});
  if (!fields.includes(field)) throw new Error(`state ${key}: no field ${field} (fields: ${fields.join(", ")})`);
  const v = number(key, raw);
  for (const r of rows) r[field] = v;
}

const listed = (raw: string) => (raw.trim() === "none" ? [] : raw.split(",").map((one) => one.trim()).filter(Boolean));

const sports = (sim: Simulator) => Object.entries(sim.api.scopes["Toybox.Activity"] ?? {}).flatMap(([name, m]): [string, number][] => (name.startsWith("SPORT_") && typeof m.value === "number" ? [[name.slice(6).toLowerCase(), m.value]] : []));

const UNKNOWN = "-";
function pastActivity(sim: Simulator, raw: string): PastActivity {
  const words = raw.split(/\s+/), [sport, distance, duration, start] = words as [string, string, string, string];
  if (words.length !== 4) throw new Error(`state activityHistory: expected SPORT METRES SECONDS START, like running 5000 1800 2026-12-20T07:00 (${UNKNOWN} for a value the watch doesn't know), got ${JSON.stringify(raw)}`);
  const unless = <T>(word: string, read: (word: string) => T) => (word === UNKNOWN ? null : read(word));
  return {
    sport: unless(sport, (s) => sports(sim).find(([name, n]) => name === s.toLowerCase() || String(n) === s)?.[1] ?? fail(`state activityHistory: no Activity.SPORT_${s.toUpperCase()}`)),
    distanceM: unless(distance, (s) => Math.round(number("activityHistory", s))),
    durationS: unless(duration, (s) => Math.round(number("activityHistory", s))),
    startS: unless(start, (s) => parseTime(sim, s)),
  };
}
function fail(why: string): never { throw new Error(why); }

export function activityHistoryText(sim: Simulator): string {
  const { activityHistory, timezone } = sim.watch, local = (s: number) => new Date((s + zoneOffsetS(timezone, s)) * 1000).toISOString().slice(0, 19);
  return activityHistory.map(({ sport, distanceM, durationS, startS }) =>
    [sports(sim).find(([, n]) => n === sport)?.[0] ?? sport ?? UNKNOWN, distanceM ?? UNKNOWN, durationS ?? UNKNOWN, startS === null ? UNKNOWN : local(startS)].join(" ")).join(", ") || "none";
}

const APP_URI = /^(manifest-id|store-id):\/\/([\da-f-]{32,36})$/i;
const appKey = (uri: string) => uri.toLowerCase().replaceAll("-", "");
export const appInstalled = ({ prg, watch }: Simulator, uri: string) =>
  [`manifest-id://${prg.entryPoints[0]?.uuid}`, ...watch.installedApps].some((app) => appKey(app) === appKey(uri));

function parseTime(sim: Simulator, raw: string): number {
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  const zoned = /([zZ]|[+-]\d\d:?\d\d)$/.test(raw);
  const ms = Date.parse(zoned ? raw : raw + "Z");
  if (!Number.isFinite(ms)) throw new Error(`state time: expected an ISO date like 2026-03-29T00:59 or 2026-03-29T00:59Z, or epoch seconds, got ${JSON.stringify(raw)}`);
  const s = ms / 1000;
  return zoned ? s : s - zoneOffsetS(sim.watch.timezone, s - zoneOffsetS(sim.watch.timezone, s));
}

// A time without a zone is the watch's own local time.
export function setWatch(sim: Simulator, key: string, raw: string, allowFiles = true): Record<string, unknown> {
  const w = sim.watch;
  if (key === "time") {
    const timeS = parseTime(sim, raw);
    if (!isWatchDate(timeS)) throw new Error(`state time: expected a date from 1970 to 5000, got ${JSON.stringify(raw)}`);
    sim.epochS = timeS - sim.nowMs() / 1000;
    sim.armClockEvents();
    return { time: new Date(watchNowS(sim) * 1000).toISOString() };
  } else if (key === "timezone") {
    try {
      zoneOffsetS(raw, 0);
    } catch {
      throw new Error(`state timezone: unknown zone ${JSON.stringify(raw)} (an IANA name like Europe/London, or UTC)`);
    }
    w.timezone = raw;
    sim.armClockEvents();
  } else if (key === "location") {
    const m = /^\s*(-?[\d.]+)\s*[, ]\s*(-?[\d.]+)\s*$/.exec(raw);
    const lat = Number(m?.[1]), lon = Number(m?.[2]);
    if (!m || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) throw new Error(`state location: expected lat,lon in degrees, got ${JSON.stringify(raw)}`);
    w.location = [lat, lon];
    w.timezone = tzLookup(lat, lon);
    sim.armClockEvents();
    sim.watchListeners.forEach((f) => f());
    return { location: w.location, timezone: w.timezone };
  } else if (key === "display") {
    const mode = DISPLAY_MODES.find((m) => m === raw);
    if (!mode) throw new Error(`state display: expected ${DISPLAY_MODES.join(", ")}, got ${JSON.stringify(raw)}`);
    if (mode !== w.display) {
      w.display = mode;
      if (sim.app) sim.callback("onDisplayModeChanged", () => sim.invoke(sim.app!, "onDisplayModeChanged", []));
    }
  } else if ((BOOLEAN_KEYS as readonly string[]).includes(key)) {
    w[key as (typeof BOOLEAN_KEYS)[number]] = onOff(key, raw);
  } else if ((NUMBER_KEYS as readonly string[]).includes(key)) {
    const before = w.steps, floorsBefore = w.floorsClimbed;
    w[key as (typeof NUMBER_KEYS)[number]] = number(key, raw);
    if (Math.floor(w.steps / STEPS_PER_EVENT) > Math.floor(before / STEPS_PER_EVENT)) serviceEvent(sim, { name: "steps" });
    if (before < STEP_GOAL && w.steps >= STEP_GOAL) serviceEvent(sim, { name: "goal", goal: "steps" });
    if (floorsBefore < FLOORS_GOAL && w.floorsClimbed >= FLOORS_GOAL) serviceEvent(sim, { name: "goal", goal: "floors" });
  } else if (key === "weather") {
    w.weatherOn = onOff(key, raw);
  } else if (key.startsWith("weather.")) {
    setField(key, [w.weather], key.slice(8), raw);
  } else if (/^(hourly|daily)\./.test(key)) {
    const table = key.startsWith("hourly") ? w.hourly : w.daily;
    const m = /^\w+\.(?:(\d+)\.)?(\w+)$/.exec(key);
    const i = m?.[1] === undefined ? undefined : Number(m[1]);
    if (!m || (i !== undefined && i >= table.length)) throw new Error(`state ${key}: expected ${key.split(".")[0]}.FIELD for every row, or ${key.split(".")[0]}.N.FIELD with N from 0 to ${table.length - 1}`);
    setField(key, i === undefined ? table : [table[i]!], m[2]!, raw);
  } else if (key.startsWith("profile.")) {
    const field = key.slice(8);
    if (field === "upcomingSleepTime" || field === "upcomingWakeTime") {
      w.scheduledTimes[field] = raw === "none" ? null : secondsOfDay(key, raw);
    } else if (field === "sleepTime" || field === "wakeTime") {
      w.profile[field] = secondsOfDay(key, raw);
      sim.armClockEvents();
    } else {
      setField(key, [w.profile], field, raw);
    }
  } else if (key.startsWith("watchFace.")) {
    if (!sim.editWatchFace) throw new Error("state watchFace: WatchFaceConfig isn't installed");
    sim.editWatchFace(key.slice(10), raw.trim());
    return { [key]: raw, watchFace: w.watchFace };
  } else if (key.startsWith("history.")) {
    const name = key.slice(8) as HistoryName;
    if (!HISTORY_NAMES.includes(name)) throw new Error(`state ${key}: no such history (${HISTORY_NAMES.join(", ")})`);
    const trimmed = raw.trim();
    const isFile = /\.(csv|txt)$/i.test(trimmed);
    if (isFile && !allowFiles) throw new Error(`state ${key}: reading a file isn't allowed here`);
    const list = isFile ? readFileSync(trimmed, "utf8") : raw;
    w.history[name] = trimmed === "none" ? [] : list.split(/[,\s]+/).filter(Boolean).map((v) => number(key, v));
  } else if (key === "activityHistory") {
    w.activityHistory = listed(raw).map((one) => pastActivity(sim, one));
  } else if (key === "installedApps") {
    const apps = listed(raw), wrong = apps.find((app) => !APP_URI.test(app));
    if (wrong) throw new Error(`state installedApps: expected manifest-id://ID or store-id://ID, got ${JSON.stringify(wrong)}`);
    w.installedApps = apps;
  } else if (key === "heartRateZones") {
    const zones = raw.split(/[,\s]+/).map((z) => number(key, z));
    if (zones.length !== 6) throw new Error(`state heartRateZones: expected six numbers (the minimum of zone 1, then the maximum of zones 1 to 5), got ${zones.length}`);
    w.heartRateZones = zones;
  } else if (key.startsWith("complication.")) {
    const type = complicationType(key.slice(13));
    if (type === undefined) throw new Error(`state ${key}: no such complication (a type number, or its label without spaces, like sleepScore)`);
    w.complications.set(type, raw);
  } else throw new Error(`state: unknown key ${JSON.stringify(key)} (keys: ${WATCH_KEYS.join(", ")})`);
  sim.watchListeners.forEach((f) => f());
  return { [key]: key === "weather" ? w.weatherOn : key.includes(".") ? raw : w[key as keyof WatchState] };
}

export function watchJson(sim: Simulator) {
  const { complications, history, ...rest } = sim.watch;
  const span = (v: number[]) => (v.length ? `${v.length} samples, newest ${+v[0]!.toFixed(2)}, min ${+Math.min(...v).toFixed(2)}, max ${+Math.max(...v).toFixed(2)}` : "none");
  return { time: new Date(watchNowS(sim) * 1000).toISOString(), ...rest, activityHistory: activityHistoryText(sim), history: Object.fromEntries(Object.entries(history).map(([k, v]) => [k, span(v)])), complications: Object.fromEntries(complications) };
}
