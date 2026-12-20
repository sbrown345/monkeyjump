import type { Simulator } from "../sim/sim.ts";
import { toNum, type VM } from "../vm/vm.ts";
import { f32, MFloat, MObj, type Value } from "../vm/values.ts";
import { locationDegrees, makeLocation } from "./position.ts";
import { makeMoment } from "./system.ts";

const RAD = Math.PI / 180;
const DAY_S = 86400;
const SUN_ZENITH_DEG = 90.833;

function solarPosition(jd: number) {
  const t = (jd - 2451545) / 36525;
  const l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c = Math.sin(m * RAD) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * m * RAD) * (0.019993 - 0.000101 * t) + Math.sin(3 * m * RAD) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const apparent = l0 + c - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const obliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(obliquity * RAD) * Math.sin(apparent * RAD));
  const y = Math.tan((obliquity / 2) * RAD) ** 2;
  const eqTimeMin = (4 / RAD) * (y * Math.sin(2 * l0 * RAD) - 2 * e * Math.sin(m * RAD) + 4 * e * y * Math.sin(m * RAD) * Math.cos(2 * l0 * RAD) - 0.5 * y * y * Math.sin(4 * l0 * RAD) - 1.25 * e * e * Math.sin(2 * m * RAD));
  return { decl, eqTimeMin };
}

// Garmin's simulator gives the event that falls on the moment's UTC date, so
// east of Greenwich the "sunrise" can be the next local morning. NOAA's
// formula lands within about two minutes of it (test/weather.test.ts).
export function sunEventUtc(latDeg: number, lonDeg: number, momentS: number, rise: boolean): number | null {
  const day0 = Math.floor(momentS / DAY_S) * DAY_S;
  const { decl, eqTimeMin } = solarPosition(day0 / DAY_S + 2440587.5);
  const cosH = Math.cos(SUN_ZENITH_DEG * RAD) / (Math.cos(latDeg * RAD) * Math.cos(decl)) - Math.tan(latDeg * RAD) * Math.tan(decl);
  if (cosH > 1 || cosH < -1) return null;
  const hourAngleDeg = Math.acos(cosH) / RAD;
  const minutes = 720 - 4 * (lonDeg + (rise ? hourAngleDeg : -hourAngleDeg)) - eqTimeMin;
  return day0 + Math.round((((minutes % 1440) + 1440) % 1440) * 60);
}

const F = (x: number) => new MFloat(f32(x));

// Garmin's simulator's default weather, read from its output.
export const CURRENT = {
  temperature: 16, feelsLikeTemperature: 16.715458, highTemperature: 22, lowTemperature: 16, condition: 1, windBearing: 16, windSpeed: 1,
  relativeHumidity: 68, precipitationChance: 11, cloudCover: 31, dewPoint: 9.6, uvIndex: 6, visibility: 92040.515625, pressure: 108309.03125,
};
const HOUR_FIELDS = ["temperature", "condition", "precipitationChance", "windSpeed", "windBearing", "relativeHumidity", "cloudCover", "uvIndex", "dewPoint"];
const HOURS = [
  [16, 1, 9, 1.0, 16, 68, 31, 6.0, 9.6],
  [17, 1, 9, 1.1, 7, 67, 32, 6.0, 10.4],
  [19, 1, 9, 1.5, 14, 66, 34, 6.415999, 12.2],
  [20, 1, 8, 1.9, 20, 65, 35, 6.744234, 13.0],
  [21, 1, 8, 2.1, 30, 65, 37, 8.189554, 14.0],
  [21, 1, 9, 2.2, 22, 67, 39, 8.189554, 14.4],
  [22, 1, 8, 2.1, 17, 67, 43, 7.703037, 15.4],
  [21, 1, 11, 2.5, 9, 67, 47, 7.703037, 14.4],
  [21, 1, 9, 2.4, 5, 69, 47, 7.20233, 14.8],
  [20, 1, 9, 2.1, 14, 69, 49, 7.302497, 13.8],
  [18, 1, 7, 2.3, 21, 68, 50, 8.170745, 11.6],
  [17, 1, 10, 2.5, 26, 70, 50, 8.170745, 11.0],
];
const DAY_FIELDS = ["highTemperature", "lowTemperature", "condition", "precipitationChance"];
const DAYS = [
  [22, 16, 1, 11],
  [23, 17, 1, 11],
  [25, 21, 1, 11],
  [25, 20, 1, 11],
  [24, 20, 1, 11],
];
const rows = (fields: string[], table: number[][]) => table.map((r) => Object.fromEntries(fields.map((f, i) => [f, r[i]!])));
export const HOURLY = rows(HOUR_FIELDS, HOURS);
export const DAILY = rows(DAY_FIELDS, DAYS);

const FLOATS = new Set(["temperature", "feelsLikeTemperature", "highTemperature", "lowTemperature", "windSpeed", "dewPoint", "uvIndex", "visibility", "pressure"]);

export function installWeather(vm: VM, sim: Simulator) {
  const W = vm.nativeModule("Toybox.Weather");
  const nowS = () => Math.floor(sim.epochS + sim.nowMs() / 1000);
  const fill = (cls: string, fields: Record<string, number | Value>) => {
    const o = vm.newObject(vm.nativeClass("Toybox.Weather." + cls));
    for (const [k, v] of Object.entries(fields)) {
      const id = vm.idOf(k);
      if (id >= 0) vm.setMember(o, id, typeof v === "number" && FLOATS.has(k) ? F(v) : v);
    }
    return o;
  };
  const sun = (rise: boolean) => (_vm: VM, _self: Value, a: Value[]) => {
    const [lat, lon] = locationDegrees(a[0] ?? null);
    const t = sunEventUtc(lat, lon, toNum(((a[1] ?? null) as MObj).nat.v), rise);
    return t === null ? null : makeMoment(vm, t | 0);
  };
  vm.defFns(W, {
    getCurrentConditions: () => {
      if (!sim.watch.weatherOn) return null;
      const obs = Math.floor(nowS() / 900) * 900;
      return fill("CurrentConditions", { ...sim.watch.weather, observationTime: makeMoment(vm, obs), observationLocationName: null, observationLocationPosition: sim.hasPermission("Positioning") ? makeLocation(vm, ...sim.watch.location) : null });
    },
    getHourlyForecast: () => {
      if (!sim.watch.weatherOn) return null;
      const first = Math.floor(nowS() / 3600) * 3600 + 3600;
      return sim.watch.hourly.map((row, i) => fill("HourlyForecast", { forecastTime: makeMoment(vm, first + i * 3600), ...row }));
    },
    getDailyForecast: () => {
      if (!sim.watch.weatherOn) return null;
      const today = Math.floor(nowS() / DAY_S) * DAY_S;
      return sim.watch.daily.map((row, i) => fill("DailyForecast", { forecastTime: makeMoment(vm, today + i * DAY_S), ...row }));
    },
    getSunrise: sun(true),
    getSunset: sun(false),
  });
}
