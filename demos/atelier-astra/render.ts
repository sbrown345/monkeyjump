import { readFileSync } from "node:fs";
import { decodePNG } from "../../src/gfx/canvas";
import { type Vec, sub, dot, unit, cross, tau } from "./model";
import { court, destinations, tapWidth, previewWidth } from "./court";

const { round, floor, atan2, hypot } = Math;
export const cache = "out/astra/";
export function read<T>(file: string): T {
  return JSON.parse(readFileSync(cache + file + ".json", "utf8"));
}

type Camera = { eye: Vec; aim: number; f: number; yaw: number };
export const { cameras, arc, path, lights } = read<{ cameras: Camera[]; arc: number; path: Vec[]; lights: Vec[] }>(
  "route",
);

export function view(key: number) {
  const cam = cameras[key % cameras.length]!;
  const { f, eye, aim } = cam;
  const forward = unit(sub([0, 0, aim], eye));
  const right = unit(cross(forward, [0, 0, 1]));
  const up = cross(right, forward);
  const depth = new Float32Array(Uint8Array.from(readFileSync(cache + "z" + key)).buffer);
  const water = readFileSync(cache + "water" + key);
  const n = Math.sqrt(depth.length);

  function project(p: Vec): Vec {
    const d = sub(p, eye),
      z = dot(d, forward);
    return [round(233 + (dot(d, right) * f) / z), round(233 - (dot(d, up) * f) / z), z];
  }
  function at(x: number, y: number) {
    return x < 0 || x >= 466 || y < 0 || y >= 466 ? -1 : floor((y * n) / 466) * n + floor((x * n) / 466);
  }
  const ground = depth.map(
    (z, i) => eye[2] + z * (forward[2] + ((n / 2 - floor(i / n) - 0.5) * up[2] * 466) / (n * f)),
  );
  const floorMask = ground.map((z, i) => Number(!water[i] && z >= -0.15 && z <= 0.02));

  function largestFloorRect(x: number, y: number, width: number, height: number) {
    const rx = Math.min(63, Math.ceil(width * 0.68)), ry = Math.min(63, Math.ceil(height * 0.68));
    const left = Math.max(0, x - rx), right = Math.min(466, x + rx);
    const top = Math.max(0, y - ry), bottom = Math.min(466, y + ry);
    if (right <= left || bottom <= top) return 0;
    const heights = new Uint8Array(right - left + 1);
    const stack: number[] = [];
    let best = 0, clip = 0;
    for (let j = top; j < bottom; j++) {
      stack.length = 0;
      for (let i = 0; i <= right - left; i++) {
        heights[i] = i < right - left && floorMask[at(left + i, j)] ? heights[i]! + 1 : 0;
        while (stack.length && heights[stack.at(-1)!]! > heights[i]!) {
          const h = heights[stack.pop()!]!;
          const start = (stack.at(-1) ?? -1) + 1;
          const w = i - start;
          if (w * h > best) {
            best = w * h;
            clip = left + start + ((j + 1 - h) << 9) + (w << 18) + (h << 25);
          }
        }
        stack.push(i);
      }
    }
    return clip;
  }
  const targets: Vec[] = [];
  const stop = key % arc === 0;
  function pose(foot: Vec, t: number) {
    const center: Vec = [foot[0], foot[1], 0.84];
    const [x, y, d] = project(center);
    const [fx, fy] = project(foot);
    const size = round((2.1 * f) / d);
    const left = x - (size >> 1),
      top = y - (size >> 1);
    if (hypot(x - 233, y - 233) > 234 + size) return [0, 0, 0];
    const delta = sub(eye, center);
    const elevation = atan2(delta[2], hypot(delta[0], delta[1]));
    const pitch = elevation < (tau * 24) / 360 ? 0 : elevation < (tau * 55) / 360 ? 1 : 2;
    let clip = 0;
    for (let j = 0; j < 4; j++) {
      let lo = 0,
        len = 0,
        run = 0;
      for (let i = 0; i < 15; i++) {
        let hits = 0;
        for (let k = 0; k < 5; k++) {
          const fraction = (j + (k + 0.5) / 5) / 4;
          const m = at(left + ((i + 0.5) * size) / 15, top + size * fraction);
          const z = d + 2.1 * (0.5 - fraction) * forward[2] * Math.cos(elevation);
          if (m < 0 || water[m] || ground[m]! < 0.06 || depth[m]! > z - 0.23) hits++;
        }
        run = hits >= 3 ? run + 1 : 0;
        if (run > len) {
          lo = i - run + 1;
          len = run;
        }
      }
      if (len) clip |= (lo + ((lo + len) << 4)) << (8 * j);
    }
    if (!clip) return [0, 0, 0];
    const torso = (clip >> 8) & 255;
    if ((torso & 15) <= 6 && (torso >> 4) >= 9 && floorMask[at(fx, fy)] &&
        hypot(fx - 233, fy - 233) <= 224 && hypot(x - 233, y - 233) < 226) {
      targets.push([fx, fy, t]);
    }
    const [rx, ry] = project([foot[0], foot[1], -1.94]);
    const start = ry - (size >> 1);
    let first = -1,
      ref = 0;
    if (rx >= 0 && rx < 466 && start >= 0 && start < 466 && pitch !== 2) {
      for (let j = 0; j <= Math.min(127, size); j++) {
        const wet = j < size && j < 127 && [-0.33, 0, 0.33].every((a) => water[at(rx + size * a, start + j)]);
        if (first < 0 && wet) first = j;
        if (first >= 0 && !wet) {
          if (j - first > 4) ref = rx + (start << 9) + (first << 18) + ((j - first) << 25);
          break;
        }
      }
    }
    const width = round(size * 0.52);
    const height = round(width * eye[2] / hypot(...sub(eye, foot)));
    const shadow = largestFloorRect(fx, fy, width, height);
    return [clip, ref, shadow];
  }
  const track = court.map(pose);
  const base = decodePNG(readFileSync(import.meta.dir + "/resources/drawables/View" + key + ".png"));
  const ripples: number[] = [],
    sources: number[] = [];
  for (let i = 0; i < 3000 && ripples.length < 12; i++) {
    const x = 20 + ((i * 149) % 425),
      y = 110 + ((i * 71) % 334);
    if ([x - 10, x, x + 10].every((u) => water[at(u, y)])) ripples.push(x + (y << 9));
  }
  for (let y = 70; y < 385 && sources.length < 4; y += 3) {
    for (let x = 75; x < 390 && sources.length < 4; x += 3) {
      const c = base.get(floor((x * base.w) / 466), floor((y * base.h) / 466));
      if (
        ((c >> 16) & 255) > 238 &&
        ((c >> 8) & 255) > 155 &&
        (c & 255) < 190 &&
        sources.every((q) => hypot((q & 511) - x, (q >> 9) - y) > 58)
      )
        sources.push(x + (y << 9));
    }
  }
  return { track, taps: destinations(targets, stop ? tapWidth : previewWidth), fx: [sources.length, ...sources, ...ripples] };
}

export function waterBands(key: number) {
  const { f, eye, aim } = cameras[key % cameras.length]!;
  const forward = unit(sub([0, 0, aim], eye));
  const upZ = hypot(forward[0], forward[1]);
  const water = readFileSync(cache + "water" + key);
  const base = decodePNG(readFileSync(cache + "base" + key + ".png"));
  const candidates: { x: number; y: number; w: number; h: number; scale: number; score: number }[] = [];
  for (let y = 0; y < 466; y++) {
    const scale = ((y - 232.5) * upZ - f * forward[2]) / (eye[2] + 0.55);
    const h = Math.max(2, Math.min(5, round(scale / 12)));
    if (scale <= 0 || y + h * 3 > 466) continue;
    let start = 0,
      score = 0;
    for (let x = 0; x <= 466; x++) {
      let clean = x < 466;
      for (let j = y; clean && j < y + h * 3; j++) clean = !!water[j * 466 + x];
      if (!clean) {
        if (x - start >= 28 && score > 0) candidates.push({ x: start + 4, y, w: x - start - 8, h, scale, score });
        start = x + 1;
        score = 0;
      } else if (x >= start + 4 && hypot(x - 232.5, y + h * 1.5 - 232.5) < 230) {
        for (let j = y; j < y + h * 3; j++) {
          const a = base.get(x, j),
            b = base.get(x - 2, j);
          score += 4 + Math.abs(((a >> 8) & 255) - ((b >> 8) & 255));
        }
      }
    }
  }
  const selected: typeof candidates = [];
  for (const band of candidates.sort((a, b) => b.score - a.score)) {
    if (
      selected.some(
        (s) =>
          s.y < band.y + 3 * band.h + 4 &&
          band.y < s.y + 3 * s.h + 4 &&
          s.x < band.x + band.w + 8 &&
          band.x < s.x + s.w + 8,
      )
    )
      continue;
    selected.push(band);
    if (selected.length === 3) break;
  }
  return selected.flatMap(({ x, y, w, h, scale }) => {
    const amplitude = Math.max(1, Math.min(3, round(scale / 16)));
    return [0, 1, 2].flatMap((i) => [
      x | ((y + i * h) << 9) | (w << 18) | (h << 27),
      (amplitude << 8) | ((round((f / scale) * 160) - i * 32) & 255),
    ]);
  });
}
