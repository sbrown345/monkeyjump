import type { WatchFaceConfigTable } from "../prg/watchface-config.ts";
import type { Simulator } from "../sim/sim.ts";
import { activityHistoryText, setWatch, watchNowS, zoneOffsetS } from "../sim/watch.ts";
import { COMPLICATION_TYPES, complicationKey, complicationName } from "../toybox/complications.ts";
import { HISTORY_NAMES, PROFILE, type HistoryName } from "../toybox/device.ts";
import { defaultFace } from "../toybox/watchfaceconfig.ts";

export type Control =
  | { kind: "range"; min: number; max: number; step?: number; unit?: string }
  | { kind: "switch" }
  | { kind: "choice"; choices: Record<string, string> }
  | { kind: "time" }
  | { kind: "text"; example: string }
  | { kind: "place" };

export interface Setting {
  group: "Watch" | "Watch face" | "Body" | "User profile" | "History, newest first" | "Position" | "Weather" | "Forecast" | "Complications";
  label: string;
  control: Control;
}
interface Knob extends Setting {
  calls: RegExp;
  fields?: string[];
  complication?: true;
}

const FULL_CIRCLE_DEG = 360;
const METRES_PER_DEGREE = 111_320;
const SKIES = { 0: "Clear", 1: "Partly cloudy", 2: "Mostly cloudy", 3: "Rain", 4: "Snow", 5: "Windy", 6: "Thunderstorms", 8: "Fog", 10: "Hail", 14: "Light rain", 15: "Heavy rain", 20: "Cloudy", 25: "Showers", 32: "Tornado", 53: "Unknown" };
const MOVING = /^(Position|Activity|Sensor)\./;

const range = (min: number, max: number, unit = "", step = 1): Control => ({ kind: "range", min, max, step, unit });
const on: Control = { kind: "switch" };
const text = (example: string): Control => ({ kind: "text", example });
const clockOf = (s: number) => [s / 3600, (s % 3600) / 60].map((n) => String(Math.floor(n)).padStart(2, "0")).join(":");
const profile = (label: string, control: Control, field: string): Knob => ({ group: "User profile", label, control, calls: /^UserProfile\.getProfile$/, fields: [field] });
const HISTORY: Record<HistoryName, string> = { heartRate: "Heart rate", stress: "Stress", bodyBattery: "Body Battery", temperature: "Temperature", elevation: "Elevation", pressure: "Air pressure", oxygenSaturation: "Blood oxygen" };
const historyCall = (name: HistoryName) => `SensorHistory.get${name[0]!.toUpperCase()}${name.slice(1)}History`;
const histories = Object.fromEntries(HISTORY_NAMES.map((name): [string, Knob] => [`history.${name}`, { group: "History, newest first", label: HISTORY[name], control: text("150, 140, 120, or none"), calls: new RegExp(`^${historyCall(name)}$`) }]));
const forecast = (label: string, field: string, by: "Hourly" | "Daily"): Knob => ({ group: "Forecast", label: `${label}, ${by === "Daily" ? "by day" : "by hour"}`, control: text("12, 14, 13"), calls: new RegExp(`^Weather\\.get${by}Forecast$`), fields: [field] });
const weather = (label: string, control: Control, field: string): Knob => ({ group: "Weather", label, control, calls: /^Weather\./, fields: [field] });

export const KNOBS: Record<string, Knob> = {
  time: { group: "Watch", label: "Time", control: { kind: "time" }, calls: /^(Time\.|System\.getClockTime$)/ },
  timezone: { group: "Watch", label: "Time zone", control: text("Europe/London"), calls: /^(Time\.|System\.getClockTime$)/ },
  is24Hour: { group: "Watch", label: "24-hour clock", control: on, calls: /^System\./, fields: ["is24Hour"] },
  battery: { group: "Watch", label: "Battery", control: range(0, 100, "%"), calls: /^System\.getSystemStats$/, fields: ["battery"], complication: true },
  batteryInDays: { group: "Watch", label: "Battery left", control: range(0, 30, "days"), calls: /^System\.getSystemStats$/, fields: ["batteryInDays"] },
  charging: { group: "Watch", label: "Charging", control: on, calls: /^System\.getSystemStats$/, fields: ["charging"] },
  notifications: { group: "Watch", label: "Notifications", control: range(0, 20), calls: /^System\./, fields: ["notificationCount"], complication: true },
  heartRate: { group: "Body", label: "Heart rate", control: range(40, 200, "bpm"), calls: /^(Sensor|Activity)\./, fields: ["heartRate", "currentHeartRate", "heartRateData"], complication: true },
  steps: { group: "Body", label: "Steps", control: range(0, 30_000, "", 100), calls: /^ActivityMonitor\./, fields: ["steps"], complication: true },
  calories: { group: "Body", label: "Calories", control: range(0, 5000, "kcal", 10), calls: /^ActivityMonitor\./, fields: ["calories"], complication: true },
  floorsClimbed: { group: "Body", label: "Floors climbed", control: range(0, 50), calls: /^ActivityMonitor\./, fields: ["floorsClimbed"], complication: true },
  stress: { group: "Body", label: "Stress", control: range(0, 100), calls: /^ActivityMonitor\./, fields: ["stressScore"], complication: true },
  respirationRate: { group: "Body", label: "Breathing", control: range(4, 40, "/min"), calls: /^ActivityMonitor\./, fields: ["respirationRate"], complication: true },
  bodyBattery: { group: "Body", label: "Body Battery", control: range(0, 100), calls: /^Complications\./, complication: true },
  "profile.weight": profile("Weight", range(30_000, 200_000, "g", 500), "weight"),
  "profile.height": profile("Height", range(100, 220, "cm"), "height"),
  "profile.gender": profile("Gender", { kind: "choice", choices: { 0: "Female", 1: "Male", 2: "Not given" } }, "gender"),
  "profile.birthYear": profile("Year of birth", range(1920, 2020), "birthYear"),
  "profile.restingHeartRate": profile("Resting heart rate", range(30, 100, "bpm"), "restingHeartRate"),
  "profile.averageRestingHeartRate": profile("Average resting heart rate", range(30, 100, "bpm"), "averageRestingHeartRate"),
  "profile.activityClass": profile("Activity class", range(0, 100), "activityClass"),
  "profile.sleepTime": profile("Usual bedtime", text(clockOf(PROFILE.sleepTime!)), "sleepTime"),
  "profile.wakeTime": profile("Usual wake time", text(clockOf(PROFILE.wakeTime!)), "wakeTime"),
  "profile.upcomingSleepTime": profile("Next bedtime", text("23:15 or none"), "upcomingSleepTime"),
  "profile.upcomingWakeTime": profile("Next wake time", text("06:45 or none"), "upcomingWakeTime"),
  "profile.walkingStepLength": profile("Walking step", range(300, 1500, "mm", 10), "walkingStepLength"),
  "profile.runningStepLength": profile("Running step", range(500, 2500, "mm", 10), "runningStepLength"),
  "profile.vo2maxRunning": { ...profile("VO2 max, running", range(20, 90), "vo2maxRunning"), complication: true },
  "profile.vo2maxCycling": { ...profile("VO2 max, cycling", range(20, 90), "vo2maxCycling"), complication: true },
  heartRateZones: { group: "User profile", label: "Heart rate zones", control: text("90, 110, 130, 150, 170, 185"), calls: /^UserProfile\.getHeartRateZones$/ },
  ...histories,
  activityHistory: { group: "User profile", label: "Past activities", control: text("running 5000 1800 2026-12-20T07:00:00, or none"), calls: /^UserProfile\.getUserActivityHistory$/ },
  installedApps: { group: "Watch", label: "Other installed apps", control: text("manifest-id://2c8f3d4e-5a6b-47c8-b9d0-e1f2a3b4c5d6, or none"), calls: /^System\.isAppInstalled$/ },
  gps: { group: "Position", label: "GPS", control: on, calls: MOVING, fields: ["position", "currentLocation", "accuracy", "currentLocationAccuracy"] },
  location: { group: "Position", label: "Location", control: { kind: "place" }, calls: MOVING, fields: ["position", "currentLocation"] },
  speed: { group: "Position", label: "Speed", control: range(0, 20, "m/s", 0.1), calls: MOVING, fields: ["speed", "currentSpeed", "averageSpeed", "maxSpeed", "elapsedDistance"] },
  heading: { group: "Position", label: "Heading", control: range(0, FULL_CIRCLE_DEG - 1, "°"), calls: MOVING, fields: ["heading", "currentHeading", "track"] },
  altitude: { group: "Position", label: "Altitude", control: range(-100, 5000, "m", 10), calls: MOVING, fields: ["altitude"], complication: true },
  pressure: { group: "Position", label: "Air pressure", control: range(50_000, 108_000, "Pa", 100), calls: MOVING, fields: ["pressure", "ambientPressure"], complication: true },
  temperature: { group: "Position", label: "Temperature at the watch", control: range(-20, 50, "°C"), calls: /^Sensor\./, fields: ["temperature"] },
  weather: { group: "Weather", label: "Forecast available", control: on, calls: /^Weather\./, complication: true },
  "weather.condition": { ...weather("Sky", { kind: "choice", choices: SKIES }, "condition"), complication: true },
  "weather.temperature": { ...weather("Temperature", range(-30, 50, "°C"), "temperature"), complication: true },
  "weather.feelsLikeTemperature": weather("Feels like", range(-30, 50, "°C"), "feelsLikeTemperature"),
  "weather.highTemperature": weather("High", range(-30, 50, "°C"), "highTemperature"),
  "weather.lowTemperature": weather("Low", range(-30, 50, "°C"), "lowTemperature"),
  "weather.precipitationChance": weather("Chance of rain", range(0, 100, "%"), "precipitationChance"),
  "weather.windSpeed": weather("Wind", range(0, 40, "m/s"), "windSpeed"),
  "weather.windBearing": weather("Wind from", range(0, FULL_CIRCLE_DEG - 1, "°"), "windBearing"),
  "weather.relativeHumidity": weather("Humidity", range(0, 100, "%"), "relativeHumidity"),
  "weather.uvIndex": weather("UV index", range(0, 12), "uvIndex"),
  "hourly.temperature": forecast("Temperature", "temperature", "Hourly"),
  "hourly.precipitationChance": forecast("Chance of rain", "precipitationChance", "Hourly"),
  "daily.highTemperature": forecast("High", "highTemperature", "Daily"),
  "daily.lowTemperature": forecast("Low", "lowTemperature", "Daily"),
  "daily.precipitationChance": forecast("Chance of rain", "precipitationChance", "Daily"),
  "daily.condition": { ...forecast("Sky", "condition", "Daily"), label: "Sky, every day", control: { kind: "choice", choices: SKIES } },
  complications: { group: "Complications", label: "Others", control: text("sleepScore 80, recoveryTime 120"), calls: /^Complications\./ },
};

const FACE = "watchFace.", NONE = { none: "None" };
const hex = (rgb: number) => `#${rgb.toString(16).padStart(6, "0")}`;

// What someone can change by holding a finger on this watch face.
function faceSettings({ styles, accentColors, complicationColors, complications }: WatchFaceConfigTable): Record<string, Setting> {
  const colour = (label: string, colours: number[]): Setting => ({ group: "Watch face", label, control: colours.length ? { kind: "choice", choices: Object.fromEntries(colours.map((c) => [String(c), hex(c)])) } : text("0xFF8800") });
  return {
    ...(styles.length && { [`${FACE}styleId`]: { group: "Watch face", label: "Style", control: { kind: "choice", choices: Object.fromEntries(styles.map((id) => [String(id), `Style ${id}`])) } } satisfies Setting }),
    [`${FACE}accentColor`]: colour("Accent colour", accentColors),
    [`${FACE}complicationColor`]: colour("Complication colour", complicationColors),
    ...Object.fromEntries(complications.map(({ id, types }): [string, Setting] => [`${FACE}complication.${id}`, { group: "Watch face", label: `Complication ${id}`, control: { kind: "choice", choices: { ...NONE, ...Object.fromEntries((types.length ? types : COMPLICATION_TYPES).map((type) => [String(type), complicationName(type)])) } } }])),
  };
}

export const faceKnobs = (table: WatchFaceConfigTable | undefined) => (table ? Object.keys(faceSettings(table)) : []);
export const settingOf = (key: string, table: WatchFaceConfigTable | undefined): Setting => KNOBS[key] ?? faceSettings(table!)[key]!;

function readFace({ prg, watch }: Simulator, field: string): string {
  const table = prg.watchFaceConfig!, now = watch.watchFace ?? defaultFace(table);
  const value = field.startsWith("complication.") ? now.complications[table.complications.findIndex((c) => c.id === Number(field.split(".")[1]))] : now[field as "styleId"];
  return String(value ?? "none");
}

const listOf = (values: number[]) => (values.length ? values.map((v) => Math.round(v * 10) / 10).join(", ") : "none");

// Many apps have a field of their own called speed or position, so a field counts only beside a call to its module.
export function knobsFor(calls: string[], fields: Set<string>): string[] {
  const complications = calls.some((c) => c.startsWith("Complications."));
  return Object.entries(KNOBS).filter(([, k]) => (k.complication && complications) || (calls.some((c) => k.calls.test(c)) && (!k.fields || k.fields.some((f) => fields.has(f))))).map(([key]) => key);
}

export function readKnob(sim: Simulator, key: string): string {
  const { watch } = sim;
  if (key === "time") {
    const now = watchNowS(sim);
    return new Date((Math.floor(now) + zoneOffsetS(watch.timezone, now)) * 1000).toISOString().slice(0, 19);
  }
  if (key === "heading") return String(Math.round((sim.sensor.heading * FULL_CIRCLE_DEG) / (2 * Math.PI) + FULL_CIRCLE_DEG) % FULL_CIRCLE_DEG);
  if (key === "location") return watch.location.map((deg) => deg.toFixed(5)).join(", ");
  if (key === "weather") return String(watch.weatherOn);
  if (key.startsWith(FACE)) return readFace(sim, key.slice(FACE.length));
  if (key === "daily.condition") return String(watch.daily[0]!.condition);
  const [group, field = ""] = key.split(".");
  if (group === "hourly" || group === "daily") return listOf((watch[group] as Record<string, number>[]).map((row) => row[field]!));
  if (field === "sleepTime" || field === "wakeTime") return clockOf(watch.profile[field]!);
  if (field === "upcomingSleepTime" || field === "upcomingWakeTime") {
    const seconds = watch.scheduledTimes[field];
    return seconds === null ? "none" : clockOf(seconds);
  }
  if (group === "profile") return String(watch.profile[field]);
  if (group === "history") return listOf(watch.history[field as HistoryName]);
  if (key === "heartRateZones") return listOf(watch.heartRateZones);
  if (key === "activityHistory") return activityHistoryText(sim);
  if (key === "installedApps") return watch.installedApps.join(", ") || "none";
  if (key === "complications") return [...watch.complications].map(([type, value]) => `${complicationKey(type)} ${value}`).join(", ");
  if (key.startsWith("weather.")) return String(watch.weather[key.slice("weather.".length)]);
  return String(watch[key as "battery"]);
}

export function turnKnob(sim: Simulator, key: string, value: string) {
  if (key === "heading") sim.sensor.heading = (Number(value) * 2 * Math.PI) / FULL_CIRCLE_DEG;
  else if (key === "complications") setComplications(sim, value);
  else if (/^(hourly|daily)\./.test(key) && value.includes(",")) {
    const [rows, field] = key.split(".");
    for (const [i, one] of value.split(",").entries()) setWatch(sim, `${rows}.${i}.${field}`, one.trim(), false);
  } else setWatch(sim, key, value, false);
}

function setComplications(sim: Simulator, value: string) {
  const pairs = value.split(",").map((pair) => pair.trim()).filter(Boolean).map((pair) => /^(\w+)[\s=:]+(.+)$/.exec(pair) ?? [pair, pair, ""]);
  const before = new Map(sim.watch.complications);
  sim.watch.complications.clear();
  try {
    for (const [, name, shown] of pairs) setWatch(sim, `complication.${name}`, shown!, false);
  } catch (e) {
    sim.watch.complications = before;
    throw e;
  }
  sim.watchListeners.forEach((f) => f());
}

export function travel(sim: Simulator, seconds: number) {
  const { watch, sensor } = sim;
  if (!watch.gps || !watch.speed) return;
  const [lat, lon] = watch.location, metres = watch.speed * seconds;
  const north = (metres * Math.cos(sensor.heading)) / METRES_PER_DEGREE;
  const east = (metres * Math.sin(sensor.heading)) / (METRES_PER_DEGREE * Math.max(0.01, Math.cos((lat * Math.PI) / 180)));
  watch.location = [Math.max(-90, Math.min(90, lat + north)), ((lon + east + 540) % 360) - 180];
}
