import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fitCadence } from "../src/lab/cadence.ts";
import { DEFAULT_DEVICE, type Cost } from "../src/sim/profile.ts";

const watch = (us: number): Cost => ({ us, source: "watch" });
const base = { "Dc.drawBitmap.resource": watch(500), "Audio.playMidFile": watch(3000) };
const sample = {
  device: DEFAULT_DEVICE, firmware: "test", run: "calibration",
  jpeg: { pixels: 20000, frames: 4, drawMs: 42 },
  opus: { switchMs: [98, 100, 250], steadyMs: [3, 4, 5], workMs: [[20, 23], [20, 22], [20, 45]] },
};
const fit = (input: unknown) => fitCadence(input, DEFAULT_DEVICE, "test", base);

test("paired blocks subtract the warm image draw and the ordinary seek", () => {
  const c = fit(sample);
  expect(c["Resource.decodeJpeg"]!.perPixel).toBeCloseTo(0.5, 6);
  expect(c["Audio.play.switchOpus"]!.us).toBe(93000);
  expect(c["Audio.opusWorkMs"]!.us).toBeCloseTo(150, 4);
  expect(Object.values(c).every(v => v.source === "estimate")).toBe(true);
});

test("cadence refuses mismatched data and preserves a measured JPEG curve", () => {
  expect(() => fit({ ...sample, device: "unknown" })).toThrow(/firmware/);
  expect(() => fit({ ...sample, firmware: "other" })).toThrow(/firmware/);
  expect(() => fit({ ...sample, opus: { ...sample.opus, workMs: [[10, 8], [10, 7], [10, 11]] } })).toThrow(/slowdown/);
  expect(fit({ ...sample, opus: undefined })["Audio.opusWorkMs"]).toBeUndefined();
  const costs = { ...base, "Resource.decodeJpeg": { ...watch(0), curve: [[20000, 13000] as [number, number]] } };
  expect(fitCadence(sample, DEFAULT_DEVICE, "test", costs)["Resource.decodeJpeg"]).toBeUndefined();
});

test("costs fitted on MJ Speed and the first watch run predict another app's frames", () => {
  const dir = join(import.meta.dir, "..", "profiles");
  const data = JSON.parse(readFileSync(join(dir, "samples", DEFAULT_DEVICE + "-cadence.json"), "utf8"));
  const check = JSON.parse(readFileSync(join(dir, "samples", DEFAULT_DEVICE + "-cadence-check.json"), "utf8"));
  expect(check.device).toBe(data.device);
  expect(check.firmware).toBe(data.firmware);
  expect(check.run).not.toBe(data.run);
  const profile = JSON.parse(readFileSync(join(dir, DEFAULT_DEVICE + ".json"), "utf8"));
  if (data.firmware !== profile.measuredOn.firmware) return;
  const fitted = fitCadence(data, DEFAULT_DEVICE, profile.measuredOn.firmware, profile.costs);
  const scale = 1 + (fitted["Audio.opusWorkMs"] ?? profile.costs["Audio.opusWorkMs"]).us / 1000;
  const active = check.opus.workMs as [number, number][];
  const error = (factor: number) => active.reduce((total, [silent, music]) => total + Math.abs(silent * factor - music), 0);
  expect(error(scale)).toBeLessThan(error(profile.facts.playSlowdownDraw));
  expect(error(scale)).toBeLessThan(error(profile.facts.musicSlowdown));
  const { costs } = profile;
  const idle = costs.framePresent.us + costs["Gpu.frameStart"].us;
  let before = 0, after = 0;
  for (const [n, all, linear, spin, ms] of [...data.frames, ...check.frames]) {
    const rate = costs["Gpu.image.buffer"].perPixel + (costs["Gpu.image.rotation"].perPixel * spin) / all;
    const imagesUs = (all - linear) * rate + linear * Math.hypot(rate, costs["Gpu.image.bilinear"].perPixel);
    before += Math.abs(ms * 1000 - n * idle) / n;
    after += Math.abs(ms * 1000 - n * idle - imagesUs) / n;
  }
  expect(after).toBeLessThan(before / 2.5);
});
