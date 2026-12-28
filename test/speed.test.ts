import { beforeAll, expect, test } from "bun:test";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { partsFrom, speedNeedsDots, speedPlan, writeSpeedApp, type SpeedPlan } from "../src/lab/speed.ts";
import { STORAGE } from "../src/lab/speedapp.ts";
import { FLAG, imagesOf, KIND, REFERENCE, REFERENCE_SEEDS, type Ingredient } from "../src/lab/speedparts.ts";
import { findCauses, parseSpeedLog, replaySpeed, speedReport, type Replay } from "../src/lab/speedread.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { otherMeasuredWatches } from "./other-watches.ts";

const dir = join(import.meta.dir, "..", "out", "test", "speed-app");
const prg = join(dir, "bin", "MJSpeed.prg");
let plan: SpeedPlan | undefined;
function callsApp(): SpeedPlan {
  if (plan) return plan;
  plan = writeSpeedApp(DEFAULT_DEVICE, { only: ["calls"], dir });
  const r = buildCold(dir, { out: prg, device: DEFAULT_DEVICE, release: true });
  if (!r.ok) throw new Error(r.raw);
  return plan;
}
beforeAll(() => { callsApp(); }, 120_000);

const open = (at?: [string, number, boolean]) => new Session(prg, { deviceId: DEFAULT_DEVICE, ...(at ? { storage: { [STORAGE.at]: at } } : {}) }).start();
const texts = (s: Session) => s.sim.log.map((l) => l.text);
const runTo = (s: Session, line: string) => s.sim.runUntil(s.sim.clock + 60e6, () => s.sim.crash !== null || texts(s).some((l) => l.startsWith(line)));

test("MJ Speed covers each question, repeats scenes, and spreads the reference scenes through the run", () => {
  const p = speedPlan();
  const seeds = p.cells.flatMap((c) => ("seed" in c.draws ? [c.draws.seed] : []));
  expect(new Set(seeds).size).toBeGreaterThan(250);
  const silent = p.cells.flatMap((c) => ("seed" in c.draws && !c.music && c.part !== REFERENCE ? [c.draws.seed] : []));
  const repeats = silent.length - new Set(silent).size;
  expect(repeats).toBeGreaterThanOrEqual(20);
  const references = p.cells.flatMap((c, i) => (c.stats ? [i] : []));
  expect(references[0]).toBe(0);
  expect(references.at(-1)).toBe(p.cells.length - REFERENCE_SEEDS.length);
  expect(references.length).toBeGreaterThan(8);
  for (const c of p.cells) if (!("seed" in c.draws)) for (const d of c.draws) {
    expect(imagesOf(d).every((i) => p.images[i] !== undefined)).toBe(true);
    // drawBitmap2 throws on a palette.
    if (d[0] === KIND.xform) expect(p.images[d[2]]!.packing).not.toBe("pal");
  }
});

test("an app made from one part carries only the images that part and the scenes draw", () => {
  const one = callsApp(), whole = speedPlan();
  expect(new Set(one.cells.map((c) => c.part))).toEqual(new Set([REFERENCE, "calls"]));
  expect(one.images.length).toBeLessThan(whole.images.length);
  expect(one.build).not.toBe(whole.build);
});

test("a run can start at a part, and an unknown part names the ones there are", () => {
  const rest = speedPlan(DEFAULT_DEVICE, partsFrom("music"));
  expect(rest.parts.map((p) => p.id)).toEqual(["music", "buffers"]);
  expect(partsFrom("calls")).toEqual(["calls", "scenesAgain", "music", "buffers"]);
  expect(partsFrom()).toBeUndefined();
  expect(() => partsFrom("musik")).toThrow("no MJ Speed part musik (have: present, loads,");
});

test("a seed makes the same scene, and the same timings to the timer's millisecond, wherever the run starts", () => {
  const p = callsApp();
  const start = replaySpeed(prg, p, { count: 4 });
  const end = replaySpeed(prg, p, { from: p.cells.length - REFERENCE_SEEDS.length });
  expect(start.sim.crash).toBeNull();
  expect(end.log.done).toBe(true);
  for (let i = 0; i < REFERENCE_SEEDS.length; i++) {
    const last = p.cells.length - REFERENCE_SEEDS.length + i;
    expect(start.draws.get(i)!.length).toBeGreaterThan(2);
    expect(end.draws.get(last)).toEqual(start.draws.get(i)!);
    expect(end.log.cells.get(last)!.hash).toBe(start.log.cells.get(i)!.hash);
    expect(Math.abs(end.log.cells.get(last)!.work.sum - start.log.cells.get(i)!.work.sum)).toBeLessThan(p.cells[i]!.frames);
  }
  const whole = speedPlan();
  const drawnFirst = new Set([0, 1, 2].flatMap((i) => start.draws.get(i)!.flatMap(imagesOf).map((im) => p.images[im]!.id)));
  const loaded = whole.cells.flatMap((c) => (c.part === "loads" && !("seed" in c.draws) ? c.draws.flatMap(imagesOf).map((im) => whole.images[im]!.id) : []));
  expect(loaded.filter((id) => drawnFirst.has(id))).toEqual([]);
  expect(start.log.stats[0]).toMatchObject({ cell: 0, charging: false });
  expect(start.draws.get(0)).not.toEqual(start.draws.get(1));
  expect(start.drawing.get(0)!.pixels).toBeGreaterThan(0);
});

test("MJ Speed skips the cell that stopped it, repeats one it was closed in, and starts over for another build", () => {
  const { build } = callsApp();
  const first = (at: [string, number, boolean]) => { const s = open(at); runTo(s, "#C"); return texts(s).map((l) => l.split(" ").slice(0, 4).join(" ")).slice(0, 2).join(" / "); };
  expect(first([build, 10, false])).toStartWith(`#S resume build=${build} at=11 / #C 11 `);
  expect(first([build, 10, true])).toStartWith(`#S resume build=${build} at=10 / #C 10 `);
  expect(open(["0", 10, true]).sim.log[0]!.text).toStartWith(`#S begin build=${build} `);
  const s = open([build, 10, true]);
  runTo(s, "#C 10");
  s.relaunch();
  expect(texts(s)[0]).toBe(`#S resume build=${build} at=11 closed`);
});

test.each([DEFAULT_DEVICE, ...otherMeasuredWatches()])("the buffers part runs to its end on the %s, times each thing apart, keeps its log short and closes itself", (device) => {
  const own = join(import.meta.dir, "..", "out", "test", `speed-buffers-${device}`), out = join(own, "bin", "MJSpeed.prg");
  const buffers = writeSpeedApp(device, { only: ["buffers"], dir: own }), built = buildCold(own, { out, device, release: true });
  expect([built.ok, built.raw]).toEqual([true, built.raw]);
  const { log, logBytes, sim } = replaySpeed(out, buffers);
  expect([sim.crash, log.done, [...log.errors]]).toEqual([null, true, []]);
  expect(speedNeedsDots(device, "buffers")).toBe(false);
  expect(logBytes).toBeLessThan(5 * 1024);
  const work = (note: RegExp) => log.cells.get(buffers.cells.findIndex((c) => note.test(c.note)))!.work.sum;
  for (const [more, less] of [
    [/^circle \d+ into .*x10$/, /^circle \d+ into .*x2$/], [/^6 digits in NUMBER_HOT x12/, /^6 digits in NUMBER_HOT x1$/],
    [/^2 letters and 20 spaces, tiles without/, /^2 letters and 0 spaces, tiles without/], [/^2 letters and 20 spaces, tiles with a/, /^2 letters and 0 spaces, tiles with a/],
  ] as const) expect(work(more)).toBeGreaterThan(work(less) + 20);
  sim.runUntil(sim.clock + 15e6, () => sim.exited);
  expect(sim.exited).toBe(true);
}, 60_000);

test("a log says whether its run finished, was closed or crashed, and an accidental second opening doesn't hide a finished one", () => {
  const p = speedPlan(DEFAULT_DEVICE, partsFrom("buffers"));
  const begin = `#S begin build=${p.build} cells=${p.cells.length} fw=[7, 22]`, row = (i: number) => `#C ${i} 40,40,41,42 11,11,12,13 51,52,53 0: ab`;
  const said = (...lines: string[]) => {
    const watch = parseSpeedLog(lines.join("\n"));
    return { watch, text: speedReport(p, watch, { log: watch, draws: new Map(), drawing: new Map(), seconds: new Map(), logBytes: 0 } as unknown as Replay).text };
  };
  expect(said(begin, row(0), "#S hide 1", "#S stop 1").text).toContain("it was closed in cell 1");
  expect(said(begin, row(0), row(1)).text).toContain("the app crashed, or was still running, in cell 2");
  const again = said(begin, row(0), row(1), "#S done", "#S stop 2", begin, row(0), "#S stop 1");
  expect([again.watch.done, again.watch.cells.size]).toEqual([true, 2]);
  expect(again.text).not.toContain("DIDN'T FINISH");
});

test("touch does nothing, and START starts the run again only once it is done", () => {
  const { build, cells } = callsApp();
  const s = open([build, cells.length - 1, true]);
  s.run("wait 500ms; press enter; tap 200 200; swipe right");
  expect(texts(s).filter((l) => l.startsWith("#S"))).toEqual([expect.stringContaining("#S resume")]);
  runTo(s, "#S done");
  s.run("wait 500ms; tap 200 200; wait 200ms");
  expect(texts(s).at(-1)).toBe("#S done");
  s.run("press enter; wait 200ms");
  expect(texts(s).filter((l) => l.startsWith("#S")).at(-1)).toStartWith("#S begin");
  expect(s.sim.exited).toBe(false);
});

const random = (seed: number) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >>> 12) / (0x7fffffff >>> 12); };

test("the reader names the ingredient an error goes with, and finds none in a perfect prediction", () => {
  const r = random(7), n = (most: number) => Math.round(r() * most);
  const images = speedPlan().images;
  const drawing = { pixels: 0, gpuUs: 0 };
  const sheet = images.findIndex((i) => i.id === "Sheet32"), full = images.findIndex((i) => i.id === "Full0");
  const scenes = Array.from({ length: 120 }, (): { draws: Ingredient[]; sheets: number } => {
    const sheets = r() < 0.5 ? n(60) : 0;
    const draws: Ingredient[] = [[KIND.work, n(900), 0, 0, 0, 0], [KIND.text, n(6), 0, 1, 3 + n(8), 0], [KIND.bitmap, n(3), full, 0, 1, FLAG.stack]];
    return { sheets, draws: sheets ? [...draws, [KIND.xform, sheets, sheet, 100, 0, FLAG.sheet | FLAG.animate]] : draws };
  });
  const found = findCauses(scenes.map((s) => ({ draws: s.draws, drawing, mjMs: 20 + s.sheets, error: 0.3 * s.sheets + (r() - 0.5) * 2 })), images);
  expect(found.causes[0]).toMatchObject({ name: "drawBitmap2 of a sheet", verdict: "sure" });
  const onScreen = scenes.map((s) => ({ draws: s.draws, mjMs: 20, drawing: { pixels: 0, gpuUs: 1000 * n(400) } }));
  expect(findCauses(onScreen.map((s) => ({ ...s, error: (0.5 * s.drawing.gpuUs) / 1000 + (r() - 0.5) / 2 })), images).causes).toMatchObject([{ name: "everything mj charges the GPU", verdict: "sure" }]);
  expect(found.causes[0]!.msPerUnit).toBeCloseTo(0.3, 1);
  expect(found.explained).toBeGreaterThan(0.95);
  expect(findCauses(scenes.map((s) => ({ draws: s.draws, drawing, mjMs: 20, error: 0 })), images).causes).toEqual([]);
  expect(findCauses(scenes.map((s) => ({ draws: s.draws, drawing, mjMs: 20, error: (r() - 0.5) * 6 })), images).causes.filter((c) => c.verdict === "sure")).toEqual([]);
});

test("the report pairs a partial watch log with mj's replay and says what stopped, threw or drew differently", () => {
  const p = speedPlan();
  const line = (i: number, work: number, gap: number, hash = "ab") => `#C ${i} ${work * p.cells[i]!.frames},${work},${work + 1},${work + 2} ${gap * p.cells[i]!.frames},${gap},${gap + 3},${gap + 6} ${work + gap},${work + gap},${work + gap} 3:35,2 ${hash}`;
  const begin = `#S begin build=${p.build} cells=${p.cells.length} fw=[7, 22]`;
  const scene = p.cells.findIndex((c) => c.part === "scenes"), work = p.cells.findIndex((c) => c.part === "present");
  const watch = parseSpeedLog([begin, line(scene, 99, 99), begin, "#R 0 t=1000 bat=80.50 chg=0 used=1", line(scene, 40, 11), `#S resume build=${p.build} at=${scene + 2} stopped`, line(scene + 2, 30, 10, "cd"), `#C ${scene + 3} E Out Of Memory Error`, line(work, 5, 17)].join("\r\n"));
  expect(watch.cells.size).toBe(3);
  expect(watch.cells.get(scene)!.work).toEqual({ sum: 40 * p.cells[scene]!.frames, median: 40, p90: 41, max: 42 });
  const mj = parseSpeedLog([begin, line(scene, 35, 8), line(scene + 2, 30, 10), line(work, 5, 17), "#S done"].join("\n"));
  const draws = new Map<number, Ingredient[]>([[scene, [[KIND.rect, 3, 0, 8, 8, 0]]]]);
  const { text } = speedReport(p, watch, { log: mj, draws, drawing: new Map(), seconds: new Map(), logBytes: 0 } as unknown as Replay);
  expect(text).toContain("firmware 7.22, PARTIAL");
  expect(text).toContain("THE APP STOPPED");
  expect(text).toContain("THE RUN DIDN'T FINISH: the app crashed");
  expect(text).toContain("threw: Out Of Memory Error");
  expect(text).toContain("1 CELLS DREW SOMETHING ELSE IN MJ");
  expect(text).toContain("51.0|43.0; 40.0|35.0; 11.0|8.0: 3 rectangles 8x8");
  expect(text).toContain("gap 17/20/23 | 17/20/23, callback 5.0 | 5.0");
});
