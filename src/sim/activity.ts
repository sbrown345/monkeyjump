import { readFileSync } from "node:fs";

export interface ActivitySample {
  t: number;
  speed?: number;
  distance?: number;
  heartRate?: number;
  altitude?: number;
  cadence?: number;
  power?: number;
  lat?: number;
  lon?: number;
  lap?: boolean;
}

export type TimerState = "stopped" | "running" | "paused";

export interface ActivityState {
  state: TimerState;
  used: boolean;
  timerMs: number;
  elapsedMs: number;
  distanceM: number;
  cadence: number | null;
  power: number | null;
  samples: ActivitySample[] | null;
  sampleIdx: number;
  lastTickUs: number;
  startS: number | null;
}

export function defaultActivity(samples: ActivitySample[] | null = null): ActivityState {
  return {
    state: samples?.length ? "running" : "stopped",
    used: !!samples?.length,
    timerMs: 0,
    elapsedMs: 0,
    distanceM: 0,
    cadence: null,
    power: null,
    samples,
    sampleIdx: 0,
    lastTickUs: 0,
    startS: null,
  };
}

function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseGpx(text: string): ActivitySample[] {
  const out: ActivitySample[] = [];
  let t0: number | null = null;
  let dist = 0;
  let prev: { lat: number; lon: number; t: number } | null = null;
  for (const m of text.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/gi)) {
    const attrs = m[1]!;
    const body = m[2]!;
    const lat = Number(/\blat=["']([^"']+)["']/i.exec(attrs)?.[1]);
    const lon = Number(/\blon=["']([^"']+)["']/i.exec(attrs)?.[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const timeStr = /<time>([^<]+)<\/time>/i.exec(body)?.[1]?.trim();
    const epochS = timeStr ? Date.parse(timeStr) / 1000 : NaN, untimedT: number = prev ? prev.t + 1 : 0;
    if (t0 === null && Number.isFinite(epochS)) t0 = epochS - untimedT;
    const t: number = Number.isFinite(epochS) ? Math.max(prev?.t ?? 0, epochS - t0!) : untimedT;
    let speed: number | undefined;
    if (prev) {
      const seg = haversineM(prev.lat, prev.lon, lat, lon);
      dist += seg;
      const dt = t - prev.t;
      speed = dt > 0 ? seg / dt : 0;
    }
    const eleStr = /<ele>([^<]+)<\/ele>/i.exec(body)?.[1];
    const hrStr = /<(?:[\w-]+:)?hr>([^<]+)<\/(?:[\w-]+:)?hr>/i.exec(body)?.[1];
    const cadStr = /<(?:[\w-]+:)?cad>([^<]+)<\/(?:[\w-]+:)?cad>/i.exec(body)?.[1];
    const pwrStr = /<(?:[\w-]+:)?power>([^<]+)<\/(?:[\w-]+:)?power>/i.exec(body)?.[1];
    out.push({
      t,
      lat,
      lon,
      distance: dist,
      ...(speed !== undefined ? { speed } : {}),
      ...(eleStr !== undefined && Number.isFinite(Number(eleStr)) ? { altitude: Number(eleStr) } : {}),
      ...(hrStr !== undefined && Number.isFinite(Number(hrStr)) ? { heartRate: Number(hrStr) } : {}),
      ...(cadStr !== undefined && Number.isFinite(Number(cadStr)) ? { cadence: Number(cadStr) } : {}),
      ...(pwrStr !== undefined && Number.isFinite(Number(pwrStr)) ? { power: Number(pwrStr) } : {}),
    });
    prev = { lat, lon, t };
  }
  if (!out.length) throw new Error("activity GPX has no <trkpt> elements");
  return out;
}

function parseCsv(text: string): ActivitySample[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (lines.length < 2) throw new Error("activity CSV needs a header row and at least one data row");
  const cols = lines[0]!.split(",").map((c) => c.trim().toLowerCase());
  const idx = (...names: string[]) => cols.findIndex((c) => names.includes(c));
  const iT = idx("t", "time", "seconds", "sec");
  const iSpeed = idx("speed", "speed_mps", "mps");
  const iDist = idx("distance", "dist", "distance_m", "elapseddistance");
  const iHr = idx("heartrate", "hr", "bpm");
  const iAlt = idx("altitude", "alt", "ele", "elevation");
  const iCad = idx("cadence", "cad");
  const iPwr = idx("power", "watts", "pwr");
  const iLat = idx("lat", "latitude");
  const iLon = idx("lon", "lng", "longitude");
  const iLap = idx("lap");
  const out: ActivitySample[] = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i]!.split(",").map((p) => p.trim());
    const num = (k: number) => (k >= 0 && parts[k] && Number.isFinite(Number(parts[k])) ? Number(parts[k]) : undefined);
    const t = num(iT) ?? (parts[iT] ? undefined : i - 1);
    if (t === undefined) continue;
    const lapRaw = iLap >= 0 ? (parts[iLap] ?? "").toLowerCase() : "";
    out.push({
      t,
      ...(num(iSpeed) !== undefined ? { speed: num(iSpeed) } : {}),
      ...(num(iDist) !== undefined ? { distance: num(iDist) } : {}),
      ...(num(iHr) !== undefined ? { heartRate: num(iHr) } : {}),
      ...(num(iAlt) !== undefined ? { altitude: num(iAlt) } : {}),
      ...(num(iCad) !== undefined ? { cadence: num(iCad) } : {}),
      ...(num(iPwr) !== undefined ? { power: num(iPwr) } : {}),
      ...(num(iLat) !== undefined ? { lat: num(iLat) } : {}),
      ...(num(iLon) !== undefined ? { lon: num(iLon) } : {}),
      ...(lapRaw === "1" || lapRaw === "true" || lapRaw === "yes" ? { lap: true } : {}),
    });
  }
  if (!out.length) throw new Error("activity CSV has no valid rows");
  return out;
}

export const parseActivity = (text: string): ActivitySample[] => (/<gpx\b/i.test(text) ? parseGpx(text) : parseCsv(text));

export function loadActivityFile(path: string): ActivitySample[] {
  const text = readFileSync(path, "utf8");
  return /\.gpx$/i.test(path) ? parseGpx(text) : parseActivity(text);
}

export function sampleAt(samples: ActivitySample[], tSec: number): ActivitySample {
  if (tSec <= samples[0]!.t) return samples[0]!;
  const last = samples[samples.length - 1]!;
  if (tSec >= last.t) return last;
  let lo = 0, hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid]!.t <= tSec) lo = mid;
    else hi = mid;
  }
  const a = samples[lo]!, b = samples[hi]!;
  const f = (tSec - a.t) / (b.t - a.t || 1);
  const lerp = (x?: number, y?: number) => (x !== undefined && y !== undefined ? x + (y - x) * f : x ?? y);
  return {
    t: tSec,
    speed: lerp(a.speed, b.speed),
    distance: lerp(a.distance, b.distance),
    heartRate: lerp(a.heartRate, b.heartRate),
    altitude: lerp(a.altitude, b.altitude),
    cadence: lerp(a.cadence, b.cadence),
    power: lerp(a.power, b.power),
    lat: lerp(a.lat, b.lat),
    lon: lerp(a.lon, b.lon),
  };
}
