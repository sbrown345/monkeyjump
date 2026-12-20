import { describe, expect, test } from "bun:test";
import { sunEventUtc } from "../src/toybox/weather.ts";

// Weather.getSunrise and getSunset from Garmin's simulator (SDK 9.3.0), for
// the moment's UTC date: [place, lat, lon, moment, sunrise, sunset].
const GARMIN: [string, number, number, string, number, number][] = [
  ["London Jan", 51.5, -0.12, "2026-01-15T12:00Z", 1768463967, 1768493997],
  ["London Jul", 51.5, -0.12, "2026-07-15T12:00Z", 1784088037, 1784146336],
  ["Sydney Jan", -33.8568, 151.2153, "2026-01-15T12:00Z", 1768503602, 1768468140],
  ["Tokyo Jul", 35.68, 139.69, "2026-07-15T12:00Z", 1784144213, 1784109456],
  ["Pacific Jan", 0, -140, "2026-01-15T12:00Z", 1768490726, 1768447964],
  ["Helsinki Jun 21", 60.17, 24.94, "2026-06-21T12:00Z", 1782003249, 1782071387],
  ["Ushuaia Dec 21", -54.8, -68.3, "2026-12-21T12:00Z", 1797839469, 1797815441],
  ["0,0 Mar 20", 0, 0, "2026-03-20T12:00Z", 1773986652, 1774030260],
  ["Mexico City Oct", 19.43, -99.13, "2026-10-05T12:00Z", 1791203278, 1791159740],
  ["Reykjavik Dec 21", 64.13, -21.9, "2026-12-21T12:00Z", 1797851990, 1797867055],
  ["Tokyo Apr", 35.68, 139.69, "2026-04-10T00:01Z", 1775852108, 1775812202],
  ["Los Angeles Aug", 34.05, -118.24, "2026-08-01T20:00Z", 1785589426, 1785552898],
  ["London 2000", 51.5, -0.12, "2000-01-01T12:00Z", 946713961, 946742463],
  ["Wellington Jun", -41.29, 174.78, "2026-06-01T12:00Z", 1780342623, 1780290026],
  ["dateline west", 10, -179.9, "2026-02-02T12:00Z", 1770056514, 1770012264],
  ["dateline east", 10, 179.9, "2026-02-02T12:00Z", 1770056558, 1770012332],
];

describe("sunrise and sunset", () => {
  for (const [place, lat, lon, at, rise, set] of GARMIN) {
    test(`${place} is within two minutes of Garmin's simulator`, () => {
      const m = Date.parse(at) / 1000;
      expect(Math.abs(sunEventUtc(lat, lon, m, true)! - rise)).toBeLessThan(120);
      expect(Math.abs(sunEventUtc(lat, lon, m, false)! - set)).toBeLessThan(120);
    });
  }

  test("polar night and midnight sun have no sunrise or sunset", () => {
    for (const at of ["2026-01-15T12:00Z", "2026-07-15T12:00Z"]) {
      expect(sunEventUtc(89.9, 0, Date.parse(at) / 1000, true)).toBeNull();
      expect(sunEventUtc(89.9, 0, Date.parse(at) / 1000, false)).toBeNull();
    }
  });
});
