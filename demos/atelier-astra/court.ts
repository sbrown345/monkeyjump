import type { Vec } from "./model";

export const extent = 24;
export const grid = 4;
export const innerRadius = 3;
export const tapWidth = 72;
export const previewWidth = 24;
export const court: Vec[] = [];
const width = 2 * extent + 1;

for (let y = -extent; y <= extent; y++) {
  for (let x = -extent; x <= extent; x++) {
    const r = Math.hypot(x, y) / grid;
    if (r >= innerRadius && (r <= 4.5 || Math.min(Math.abs(x), Math.abs(y)) <= 2)) court.push([x / grid, y / grid, 0]);
  }
}

// The view tables are cut into blocks of spots, so spots that are close together come one after another.
const tile = 6;
const tileOf = (v: number) => Math.floor((v * grid + extent) / tile);
court.sort(([ax, ay], [bx, by]) => tileOf(ay) - tileOf(by) || tileOf(ax) - tileOf(bx));

export function nearest(points: Vec[], x: number, y: number) {
  let best = -1, distance = Infinity;
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    const d = (x - p[0]) ** 2 + (y - p[1]) ** 2;
    if (d < distance) {
      best = i;
      distance = d;
    }
  }
  if (best < 0) throw new Error("No reachable ground");
  return best;
}

export const cells = Array.from({ length: width ** 2 }, (_, i) =>
  nearest(court, (i % width - extent) / grid, (Math.floor(i / width) - extent) / grid));

export function destinations(points: Vec[], resolution: number) {
  return Array.from({ length: resolution ** 2 }, (_, i) => {
    const x = ((i % resolution) + 0.5) * 466 / resolution;
    const y = (Math.floor(i / resolution) + 0.5) * 466 / resolution;
    return points[nearest(points, x, y)]![2];
  });
}
