import type { Simulator } from "../sim/sim.ts";
import { setWatch, watchNowS, zoneOffsetS } from "../sim/watch.ts";

export type Control =
  | { kind: "range"; min: number; max: number; step?: number; unit?: string }
  | { kind: "switch" }
  | { kind: "choice"; choices: Record<string, string> }
  | { kind: "time" }
  | { kind: "place" };

interface Knob {
  group: "Watch" | "Body" | "Position" | "Weather";
  label: string;
  control: Control;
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
const weather = (label: string, control: Control, field: string): Knob => ({ group: "Weather", label, control, calls: /^Weather\./, fields: [field] });

export const KNOBS: Record<string, Knob> = {
  time: { group: "Watch", label: "Time", control: { kind: "time" }, calls: /^(Time\.|System\.getClockTime$)/ },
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
};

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
  if (key.startsWith("weather.")) return String(watch.weather[key.slice("weather.".length)]);
  return String(watch[key as "battery"]);
}

export function turnKnob(sim: Simulator, key: string, value: string) {
  if (key === "heading") sim.sensor.heading = (Number(value) * 2 * Math.PI) / FULL_CIRCLE_DEG;
  else setWatch(sim, key, value);
}

export function travel(sim: Simulator, seconds: number) {
  const { watch, sensor } = sim;
  if (!watch.gps || !watch.speed) return;
  const [lat, lon] = watch.location, metres = watch.speed * seconds;
  const north = (metres * Math.cos(sensor.heading)) / METRES_PER_DEGREE;
  const east = (metres * Math.sin(sensor.heading)) / (METRES_PER_DEGREE * Math.max(0.01, Math.cos((lat * Math.PI) / 180)));
  watch.location = [Math.max(-90, Math.min(90, lat + north)), ((lon + east + 540) % 360) - 180];
}
