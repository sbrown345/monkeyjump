import { toNum, VmError, type VM } from "../vm/vm.ts";
import { MDict, MDouble, MObj, MSym, type Value } from "../vm/values.ts";

type Semicircles = number & { readonly __semicircles: unique symbol };
interface LocationState { lat: Semicircles; lon: Semicircles }

const SEMI_PER_DEG = 2 ** 31 / 180;
const SEMI_PER_RAD = 2 ** 31 / Math.PI;
const EARTH_RADIUS_M = 6378137;

// Garmin keeps a Location as 32-bit semicircles, truncated toward zero and
// saturated (a longitude of 200 degrees reads back as 180). How the watch
// saturates was only measured for a Float converted to a Number.
function semicircles(vm: VM, v: number): Semicircles {
  if (v >= 2 ** 31) {
    vm.host?.differs?.("locationTo32", `a Location at ${v / SEMI_PER_DEG} degrees at ${vm.where()}: it reads back as 180 if the watch converts it as it does a Float to a Number, and as -180 in Garmin's simulator on an Intel or AMD computer`);
  }
  return Math.max(-(2 ** 31), Math.min(2 ** 31 - 1, Math.trunc(v))) as Semicircles;
}
const toSemicircles = (vm: VM, deg: number) => semicircles(vm, deg * SEMI_PER_DEG);
const toDeg = (s: Semicircles) => s / SEMI_PER_DEG;
const toRadians = (s: Semicircles) => s / SEMI_PER_RAD;

// Garmin writes the degree sign as U+E0B0, which its watch fonts draw as a degree sign.
const DEGREE = "\uE0B0";

function hemisphere(deg: number, pos: string, neg: string) {
  return deg < 0 ? neg : pos;
}

function degreesText(deg: number, pos: string, neg: string): string {
  return hemisphere(deg, pos, neg) + Math.abs(deg).toFixed(6).padStart(10) + DEGREE;
}

function degMinText(deg: number, pos: string, neg: string): string {
  const tenThousandths = Math.round(Math.abs(deg) * 60 * 1e4);
  const d = Math.floor(tenThousandths / 60e4);
  const min = (tenThousandths - d * 60e4) / 1e4;
  return hemisphere(deg, pos, neg) + String(d).padStart(3) + DEGREE + min.toFixed(4).padStart(7) + "'";
}

function degMinSecText(deg: number, pos: string, neg: string): string {
  const hundredths = Math.round(Math.abs(deg) * 3600 * 100);
  const d = Math.floor(hundredths / 360000);
  const min = Math.floor((hundredths - d * 360000) / 6000);
  const sec = (hundredths - d * 360000 - min * 6000) / 100;
  return hemisphere(deg, pos, neg) + String(d).padStart(3) + DEGREE + String(min).padStart(2) + "'" + sec.toFixed(2).padStart(5) + '"';
}

function mgrsText(latDeg: number, lonDeg: number): string {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996;
  const zone = Math.min(60, Math.floor((lonDeg + 180) / 6) + 1);
  const lon0 = ((zone - 1) * 6 - 180 + 3) * (Math.PI / 180);
  const phi = latDeg * (Math.PI / 180), lam = lonDeg * (Math.PI / 180) - lon0;
  const n = f / (2 - f);
  const A = (a / (1 + n)) * (1 + n * n / 4 + n ** 4 / 64);
  const alpha = [n / 2 - (2 / 3) * n * n + (5 / 16) * n ** 3, (13 / 48) * n * n - (3 / 5) * n ** 3, (61 / 240) * n ** 3];
  const e = Math.sqrt(f * (2 - f));
  const t = Math.sinh(Math.atanh(Math.sin(phi)) - e * Math.atanh(e * Math.sin(phi)));
  const xi = Math.atan2(t, Math.cos(lam));
  const eta = Math.atanh(Math.sin(lam) / Math.sqrt(1 + t * t));
  let x = eta, y = xi;
  alpha.forEach((al, i) => {
    const j = 2 * (i + 1);
    x += al * Math.cos(j * xi) * Math.sinh(j * eta);
    y += al * Math.sin(j * xi) * Math.cosh(j * eta);
  });
  const easting = Math.round(500000 + k0 * A * x);
  const northing = Math.round(k0 * A * y + (latDeg < 0 ? 10000000 : 0));
  const band = "CDEFGHJKLMNPQRSTUVWX"[Math.max(0, Math.min(19, Math.floor((latDeg + 80) / 8)))]!;
  const column = ["STUVWXYZ", "ABCDEFGH", "JKLMNPQR"][zone % 3]![Math.floor(easting / 100000) - 1] ?? "?";
  const row = "ABCDEFGHJKLMNPQRSTUV"[(Math.floor(northing / 100000) + (zone % 2 === 0 ? 5 : 0)) % 20]!;
  const digits = (v: number) => String(v % 100000).padStart(5, "0");
  return `${zone}${band} ${column}${row} ${digits(easting)}${digits(northing)}`;
}

export function locationDegrees(v: Value): [number, number] {
  const st = (v as MObj).nat as LocationState;
  return [toDeg(st.lat), toDeg(st.lon)];
}

export function makeLocation(vm: VM, latDeg: number, lonDeg: number): MObj {
  const o = vm.newObject(vm.nativeClass("Toybox.Position.Location"));
  o.nat = { lat: toSemicircles(vm, latDeg), lon: toSemicircles(vm, lonDeg) } satisfies LocationState;
  return o;
}

export function installPosition(vm: VM) {
  const Loc = vm.nativeClass("Toybox.Position.Location");
  const opt = (o: Value, k: string): Value => (o instanceof MDict ? o.get(vm.sym(vm.idOf(k))) : null);
  const state = (self: Value) => (self as MObj).nat as LocationState;
  const newLocation = (lat: Semicircles, lon: Semicircles) => {
    const o = vm.newObject(Loc);
    o.nat = { lat, lon } satisfies LocationState;
    return o;
  };

  vm.defFns(Loc, {
    initialize: (vm, self, a) => {
      const o = a[0] ?? null;
      const format = opt(o, "format");
      const lat = toNum(opt(o, "latitude")), lon = toNum(opt(o, "longitude"));
      const name = format instanceof MSym ? format.name : "";
      const asSemi =
        name === "degrees" ? (v: number) => toSemicircles(vm, v)
        : name === "radians" ? (v: number) => toSemicircles(vm, (v * 180) / Math.PI)
        : name === "semicircles" ? (v: number) => semicircles(vm, v)
        : null;
      if (!asSemi) throw new VmError("System Error", "Illegal format");
      (self as MObj).nat = { lat: asSemi(lat), lon: asSemi(lon) } satisfies LocationState;
      return null;
    },
    toDegrees: (_vm, self) => [new MDouble(toDeg(state(self).lat)), new MDouble(toDeg(state(self).lon))],
    toRadians: (_vm, self) => [new MDouble(toRadians(state(self).lat)), new MDouble(toRadians(state(self).lon))],
    toGeoString: (vm, self, a) => {
      const lat = toDeg(state(self).lat), lon = toDeg(state(self).lon);
      switch (toNum(a[0] ?? null)) {
        case 0: return degreesText(lat, "N", "S") + degreesText(lon, "E", "W");
        case 1: return degMinText(lat, "N", "S") + degMinText(lon, "E", "W");
        case 2: return degMinSecText(lat, "N", "S") + degMinSecText(lon, "E", "W");
        case 3: return mgrsText(lat, lon);
        default: return vm.throwException("Toybox.Lang.InvalidValueException", "unknown coordinate format");
      }
    },
    getProjectedLocation: (vm, self, a) => {
      const bearing = toNum(a[0] ?? null), distance = toNum(a[1] ?? null);
      const lat = toRadians(state(self).lat) + (distance * Math.cos(bearing)) / EARTH_RADIUS_M;
      const lon = toRadians(state(self).lon) + (distance * Math.sin(bearing)) / (EARTH_RADIUS_M * Math.cos(lat));
      return newLocation(semicircles(vm, lat * SEMI_PER_RAD), semicircles(vm, lon * SEMI_PER_RAD));
    },
  });
}
