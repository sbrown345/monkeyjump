import { expect, test } from "bun:test";
import { Canvas } from "../src/gfx/canvas.ts";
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

test("changing a picture waits for the draws that read it, and changing another one doesn't", () => {
  const gpu = new Gpu(), shown = new Canvas(8, 8, true), other = new Canvas(8, 8, true);
  gpu.begin(1000);
  gpu.record(0, { us: 500, share: 0.1 });
  gpu.reads(shown);
  expect(gpu.waitToChange(100, other)).toBe(0);
  expect(gpu.waitToChange(100, shown)).toBe(1500);
  expect(gpu.waitToChange(1600, shown)).toBe(0);
  expect(gpu.finish(2000)).toBe(0);
});

test("a frame's first change to any buffer waits for the draws before it and costs more, once a frame", () => {
  const gpu = new Gpu(), buffer = new Canvas(8, 8, true);
  expect(gpu.waitToChange(0, buffer, 700)).toBe(0);
  gpu.begin(1000);
  expect(gpu.waitToChange(100, buffer, 700)).toBe(1700);
  expect(gpu.waitToChange(1800, buffer, 700)).toBe(0);
  expect(gpu.end(1800)).toBe(0);
  gpu.begin(1000);
  gpu.end(0);
  expect(gpu.waitToChange(0, buffer, 700)).toBe(0);
  gpu.begin(1000);
  expect(gpu.waitToChange(0, buffer)).toBe(0);
});
