import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { writeSpeedApp } from "../src/lab/speed.ts";
import { loopUsPerDraw, type TapedLoop } from "../src/lab/looptape.ts";
import { fitSpeed, frameError, HELD_OUT, loopError, predict, RECORDED_CALLS, type FitCell, type SpeedFitInput } from "../src/lab/speedfit.ts";
import { replaySpeed, type SpeedLog } from "../src/lab/speedread.ts";
import { refitText, whyNotRefit } from "../src/lab/speedrefit.ts";
import type { Tape } from "../src/lab/speedtape.ts";
import { DUR_MS } from "../src/probe/gen.ts";
import { borrowedGpuCosts, costOf, DEFAULT_DEVICE, loadProfile, type Cost } from "../src/sim/profile.ts";
import { speedCosts } from "../src/tools/probe.ts";
import { otherMeasuredWatches } from "./other-watches.ts";

type Costs = Record<string, Cost>;

const watchCost = (numbers: Partial<Cost>): Cost => ({ us: 0, source: "watch", note: "made up", ...numbers });
const TRUTH: Costs = {
  framePresent: watchCost({ us: 3000 }),
  "Gpu.frameStart": watchCost({ us: 2000 }),
  "Gpu.rect": watchCost({ perPixel: 0.01, perRow: 1, perList: 12 }),
  "Gpu.polygon": watchCost({ perPixel: 0.02, perRow: 3, perList: 6 }),
};
const scaled = (costs: Costs, times: number): Costs =>
  Object.fromEntries(Object.entries(costs).map(([k, c]) => [k, k.startsWith("Gpu.") ? { ...c, us: c.us * times, ...(c.perPixel && { perPixel: c.perPixel * times, perRow: c.perRow! * times, perList: c.perList! * times }) } : c]));

const shapes = (key: string, count: number, side: number): Tape => Array.from({ length: count }, () => ({ plainUs: 60, calls: [], draw: { key, pixels: side * side, rows: side, count: 1 } }));
const cell = (group: string, tape: Tape): FitCell => ({ group, tapes: [tape], watch: predict([tape], TRUTH) });
const scene = (group: string, seed: number) => cell(group, [...shapes("Gpu.rect", 5 + ((seed * 7) % 40), 20 + ((seed * 31) % 150)), ...shapes("Gpu.polygon", 3 + ((seed * 11) % 25), 15 + ((seed * 17) % 110)), { plainUs: 300, calls: [] }]);
const cells = [
  ...["Gpu.rect", "Gpu.polygon"].flatMap((key) => [1, 8, 40].flatMap((count) => [10, 60, 200].map((side) => cell("sprites", shapes(key, count, side))))),
  ...Array.from({ length: 40 }, (_, seed) => scene(seed % 2 ? HELD_OUT : "scenes fitted", seed)),
];
const input = (costs: Costs): SpeedFitInput => ({ cells, loops: [], firstDraws: [], costs, from: { speedBuild: "5beed", probeBuild: "b01d", firmware: "9.99", date: "2026-01-02" } });

test("the refit finds the costs the frames were made with, from costs that are off by half", () => {
  const wrong = { ...scaled(TRUTH, 1.5), "Gpu.rect": { ...scaled(TRUTH, 1.5)["Gpu.rect"]!, olderFirmware: "9.00" }, "Dc.setStroke": watchCost({ us: 12 }) };
  const fit = fitSpeed(input(wrong));
  expect(fit.heldOut.before).toBeGreaterThan(0.1);
  expect(fit.heldOut.after).toBeLessThan(0.01);
  expect(fit.better).toBe(true);
  expect(fit.costs["Gpu.rect"]!.perPixel! / TRUTH["Gpu.rect"]!.perPixel!).toBeCloseTo(1, 1);
  expect(fit.costs["Gpu.polygon"]!.perPixel! / TRUTH["Gpu.polygon"]!.perPixel!).toBeCloseTo(1, 1);
  expect(fit.costs["Gpu.rect"]).toMatchObject({ source: "watch", note: expect.stringMatching(/build 5beed, firmware 9\.99, 2026-01-02.*build b01d/) });
  expect(Object.values(fit.costs).filter((c) => c.olderFirmware)).toEqual([]);
  expect(Object.keys(fit.costs).sort()).toEqual(Object.keys(TRUTH).sort());
});

test("the refit calls itself worse when the scenes it didn't see get worse", () => {
  const odd = cells.map((c) => (c.group === HELD_OUT ? c : { ...c, watch: { workMs: c.watch.workMs * 2, gapMs: c.watch.gapMs * 2 } }));
  const fit = fitSpeed({ ...input(TRUTH), cells: odd });
  expect(frameError(cells.filter((c) => c.group === HELD_OUT), TRUTH)).toBe(0);
  expect(fit.heldOut.before).toBe(0);
  expect(fit.better).toBe(false);
});

test("costs from an older firmware that still predict every kind of scene lose their mark, and ones that don't keep it", () => {
  const older = Object.fromEntries(Object.entries(TRUTH).map(([k, c]) => [k, { ...c, olderFirmware: "9.00" }]));
  const noisy = (by: number) => cells.map((c, i) => (c.group === HELD_OUT ? c : { ...c, watch: { workMs: c.watch.workMs * (1 + (i % 2 ? by : -by)), gapMs: c.watch.gapMs } }));
  const kept = fitSpeed({ ...input(older), cells: noisy(0.004) });
  expect(kept.better).toBe(false);
  expect(Object.keys(kept.recheckedOlder).sort()).toEqual(Object.keys(TRUTH).sort());
  expect(kept.recheckedOlder["Gpu.rect"]).toEqual({ ...TRUTH["Gpu.rect"]!, note: expect.stringMatching(/fitted on firmware 9\.00, and as good as a refit to MJ Speed build 5beed, firmware 9\.99/) });
  const slower = fitSpeed({ ...input(older), cells: cells.map((c) => (c.group === HELD_OUT ? c : { ...c, watch: { workMs: c.watch.workMs * 2, gapMs: c.watch.gapMs * 2 } })) });
  expect(slower.better).toBe(false);
  expect(slower.recheckedOlder).toEqual({});
  expect(fitSpeed({ ...input(TRUTH), cells: noisy(0.004) }).recheckedOlder).toEqual({});
});

test("a cost that no scene draws comes from MJ Probe's loops", () => {
  const truth = { ...TRUTH, "Gpu.outline": watchCost({ perPixel: 0.02, perRow: 2, perList: 8 }) };
  const loops = [10, 40, 80, 160].map((side): TapedLoop => {
    const loop = { name: `Dc.circle.r${side}`, pass: shapes("Gpu.outline", 1, side), perPass: 1, watch: { n: 1000, ms: DUR_MS } };
    return { ...loop, watch: { n: (DUR_MS * 1000) / loopUsPerDraw(loop, truth), ms: DUR_MS } };
  });
  const wrong = scaled(truth, 1.5);
  const fit = fitSpeed({ ...input(wrong), loops });
  expect(loopError(loops, wrong)).toBeGreaterThan(0.1);
  expect(loopError(loops, { ...wrong, ...fit.costs })).toBeLessThan(0.02);
  expect(Object.keys(fit.costs)).toContain("Gpu.outline");
});

test("a log that can't refit this profile says why", () => {
  const plan = { cells: ["present", "loads", "sprites", "alpha", "layers", "calls"].map((part) => ({ part, frames: 1, draws: [], music: false, burst: false, stats: false, note: "" })) };
  const log = (firmware: string | null): SpeedLog => ({ build: "5beed", firmware, cells: new Map(), errors: new Map(), stats: [], launches: [], closed: false, done: true, startLost: false });
  const prof = { id: DEFAULT_DEVICE, costsFrom: DEFAULT_DEVICE };
  const saved = { measuredOn: { firmware: "9.99", build: "b01d" } };
  expect(whyNotRefit(plan, log("9.99"), prof, null)).toContain("Run and read MJ Probe first");
  expect(whyNotRefit(plan, log("10.00"), prof, saved)).toMatch(/firmware 10\.00, the profile is from 9\.99\. Run and read MJ Probe first/);
  expect(whyNotRefit(plan, log("9.99"), prof, saved)).toMatch(/too few cells.*scenes held out 0 of the 60/);
});

test("a watch that has only run the short test keeps its own GPU cost and borrows the rest as estimates", () => {
  const own = watchCost({ perPixel: 0.321 }), borrowed = borrowedGpuCosts({ "Gpu.glyph.number": own }, { ...TRUTH, "Gpu.glyph.number": watchCost({ perPixel: 0.09 }) });
  expect(Object.keys(borrowed).sort()).toEqual(["Gpu.frameStart", "Gpu.polygon", "Gpu.rect"]);
  expect(borrowed["Gpu.rect"]).toEqual({ ...TRUTH["Gpu.rect"]!, source: "estimate" });
});

test("reading MJ Probe again keeps MJ Speed's costs while the firmware is the same", () => {
  const costs = { "Gpu.rect": TRUTH["Gpu.rect"]!, "Dc.clear": watchCost({ us: 5 }) };
  expect(Object.keys(speedCosts({ costs, facts: { speedFirmware: "9.99" } }, "9.99"))).toEqual(["Gpu.rect"]);
  expect(speedCosts({ costs, facts: { speedFirmware: "9.99" } }, "10.00")).toEqual({});
});

test.each([DEFAULT_DEVICE, ...otherMeasuredWatches()])("on the %s, the short run of MJ Speed finds what number fonts and spaces cost, and the next read of MJ Probe keeps it", (device) => {
  const own = join(import.meta.dir, "..", "out", "test", `speed-text-${device}`), out = join(own, "bin", "MJSpeed.prg");
  const plan = writeSpeedApp(device, { only: ["buffers"], dir: own });
  expect(buildCold(own, { out, device, release: true }).ok).toBe(true);
  const { firmware } = JSON.parse(readFileSync(join(import.meta.dir, "..", "profiles", `${device}.json`), "utf8")).measuredOn;
  const profile = loadProfile(device), number = profile.costs["Dc.drawText.number"]!;
  const truth = { ...profile.costs, "Dc.drawText.number": { ...number, perChar: 200, perGlyphPixel: 0.02 }, "Gpu.glyph.number": watchCost({ perPixel: 0.12 }), "Dc.drawAngledText": { ...profile.costs["Dc.drawAngledText"]!, perSpace: 60 } };
  const watch = { ...replaySpeed(out, plan, { profile: { ...profile, costs: truth } }).log, firmware };
  const guess: Costs = { ...profile.costs, "Dc.drawText.number": { ...number, perChar: 120, perGlyphPixel: 0.08 } };
  delete guess["Gpu.glyph.number"];
  const found = refitText(plan, watch, replaySpeed(out, plan, { profile: { ...profile, costs: guess }, repriced: RECORDED_CALLS }), guess)!.costs;
  for (const [chars, glyphPixels] of [[2, 1500], [6, 5000]] as const) {
    const price = (costs: Costs) => costOf(costs["Dc.drawText.number"]!, { chars, glyphPixels });
    expect(Math.abs(price(found) / price(truth) - 1)).toBeLessThan(0.15);
  }
  expect(Math.abs(found["Gpu.glyph.number"]!.perPixel! / 0.12 - 1)).toBeLessThan(0.15);
  expect(Math.abs(found["Dc.drawAngledText"]!.perSpace! / 60 - 1)).toBeLessThan(0.1);
  const kept = speedCosts({ costs: { ...guess, ...found }, facts: { speedTextFirmware: { "Dc.drawText.number": firmware, "Dc.drawAngledText": "1.00" } } }, firmware);
  expect(Object.keys(kept)).toEqual(["Dc.drawText.number"]);
  const { "Dc.drawAngledText": _, "Dc.drawRadialText": __, ...untimed } = guess;
  const fresh = refitText(plan, watch, replaySpeed(out, plan, { profile: { ...profile, costs: untimed }, repriced: RECORDED_CALLS }), untimed)!.costs["Dc.drawAngledText"]!;
  expect(fresh.source).toBe("estimate");
  expect(Math.abs(fresh.perSpace! / 60 - 1)).toBeLessThan(0.1);
  expect(Math.abs(fresh.perChar! - truth["Dc.drawAngledText"].perChar!)).toBeLessThan(40);
  const cutShort = { ...watch, cells: new Map([...watch.cells].slice(0, 30)) };
  expect(refitText(plan, cutShort, replaySpeed(out, plan, { count: 30, profile: { ...profile, costs: guess }, repriced: RECORDED_CALLS }), guess)?.costs["Dc.drawText.number"]).toBeUndefined();
}, 90_000);
