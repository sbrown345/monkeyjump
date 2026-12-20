import { expect, test } from "bun:test";
import { clippedArea, Gpu } from "../src/sim/gpu.ts";

test("the GPU starts on a list when it is full or the frame ends, and draws while the app goes on", () => {
  const gpu = new Gpu();
  gpu.begin(1000);
  expect(gpu.record(5000, { us: 500, share: 0.5 })).toBe(0);
  expect(gpu.finish(6000)).toBe(1500);
  gpu.begin(1000);
  gpu.record(5000, { us: 500, share: 1 });
  gpu.record(5100, { us: 200, share: 0.5 });
  expect(gpu.finish(6000)).toBe(800);
  expect(gpu.frameUs).toBe(1700);
});

test("a third full list waits until the GPU has finished the first", () => {
  const gpu = new Gpu();
  gpu.begin(0);
  const waits = [1, 2, 3, 4, 5].map(() => gpu.record(0, { us: 1000, share: 1 }));
  expect(waits).toEqual([0, 0, 0, 1000, 2000]);
  expect(gpu.finish(2000)).toBe(3000);
});

test("clippedArea measures a turned image's part inside the clip", () => {
  const clip = { x0: 0, y0: 0, xEnd: 10, yEnd: 10 };
  expect(clippedArea([[-5, -5], [5, -5], [5, 5], [-5, 5]], clip)).toBeCloseTo(25, 9);
  expect(clippedArea([[5, -5], [15, 5], [5, 15], [-5, 5]], clip)).toBeCloseTo(100, 9);
  expect(clippedArea([[5, 0], [10, 5], [5, 10], [0, 5]], clip)).toBeCloseTo(50, 9);
  expect(clippedArea([[20, 20], [30, 20], [30, 30], [20, 30]], clip)).toBe(0);
});
