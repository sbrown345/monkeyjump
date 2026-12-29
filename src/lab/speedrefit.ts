import type { LoopResult } from "../probe/fit.ts";
import type { Cost, Profile } from "../sim/profile.ts";
import { probeBuild } from "../tools/probe.ts";
import { tapeLoops } from "./looptape.ts";
import type { SpeedPlan } from "./speed.ts";
import { descend, fitSpeed, frameError, HELD_OUT, NUMBER_GLYPHS, NUMBER_TEXT, observeCell, predict, REPRICED_CALLS, TURNED_TEXT, type FirstDraw, type FitCell, type SpeedFit } from "./speedfit.ts";
import type { Tape } from "./speedtape.ts";
import { imagesOf, KIND, REFERENCE, SPACED_FONTS } from "./speedparts.ts";
import type { Replay, SpeedLog } from "./speedread.ts";

export interface MeasuredProfile { measuredOn?: { firmware: string; build?: string }; raw?: { loops?: LoopResult[] } }

const FITTED_SCENES = "scenes fitted", LOADS = "loads";
const FEWEST_SCENES = 60, FEWEST_OF_A_SWEEP = 0.9;
const SMALL_PIXELS = 50 * 50;

function groupCells(plan: Pick<SpeedPlan, "cells">, usable: (cell: number) => boolean): { group: string; cells: number[]; planned: number }[] {
  const groups = new Map<string, { cells: number[]; planned: number }>();
  const seen = new Set<number>();
  plan.cells.forEach((c, cell) => {
    if (c.music || c.part === REFERENCE) return;
    let group = c.part;
    if ("seed" in c.draws) {
      const { seed } = c.draws;
      group = seed % 2 ? HELD_OUT : FITTED_SCENES;
      if (seen.has(seed)) return;
      if (usable(cell)) seen.add(seed);
    }
    if (!groups.has(group)) groups.set(group, { cells: [], planned: 0 });
    const g = groups.get(group)!;
    g.planned++;
    if (usable(cell)) g.cells.push(cell);
  });
  return [...groups].map(([group, g]) => ({ group, ...g }));
}

function tooFew(plan: Pick<SpeedPlan, "cells">, parts: readonly string[], usable: (cell: number) => boolean): string | null {
  const groups = groupCells(plan, usable);
  const short = [HELD_OUT, FITTED_SCENES, ...parts].flatMap((name) => {
    const { cells, planned } = groups.find((g) => g.group === name) ?? { cells: [], planned: 0 };
    const enough = name === HELD_OUT || name === FITTED_SCENES ? FEWEST_SCENES : Math.max(1, Math.ceil(FEWEST_OF_A_SWEEP * planned));
    return cells.length < enough ? [`${name} ${cells.length} of the ${enough} it takes`] : [];
  });
  return short.length ? `too few cells for a refit (${short.join(", ")}): open MJ Speed again to finish the run, built without --from` : null;
}

const SWEEPS = ["present", LOADS, "sprites", "alpha", "layers", "calls"];

export function whyNotFit(log: Pick<SpeedLog, "firmware">, prof: Pick<Profile, "id" | "costsFrom" | "boost">, saved: MeasuredProfile | null): string | null {
  const on = saved?.measuredOn;
  if (!on || prof.costsFrom !== prof.id) return "this watch has no profile yet. Run and read MJ Probe first, then read this again";
  if (!log.firmware) return "the log doesn't say which firmware it ran on";
  if (log.firmware !== on.firmware) return `MJ Speed ran on firmware ${log.firmware}, the profile is from ${on.firmware}. Run and read MJ Probe first, then read this again`;
  return prof.boost ? "MJ_BOOST is set" : null;
}

export function whyNotRefit(plan: Pick<SpeedPlan, "cells">, log: SpeedLog, prof: Pick<Profile, "id" | "costsFrom" | "boost">, saved: MeasuredProfile | null): string | null {
  const why = whyNotFit(log, prof, saved);
  if (why) return why;
  const on = saved!.measuredOn!;
  const few = tooFew(plan, SWEEPS, (cell) => log.cells.has(cell));
  if (few) return few;
  if (!on.build || !probeBuild(on.build)) return `the profile's loops are from MJ Probe build ${on.build ?? "?"}, which isn't on this machine. Run mj probe build (from the commit that was installed), then read this again`;
  return null;
}

export function fitCells(plan: SpeedPlan, watch: SpeedLog, replay: Replay): { cells: FitCell[]; firstDraws: FirstDraw[]; tooFew: string | null } {
  const sameScene = (cell: number) => replay.log.cells.has(cell) && watch.cells.get(cell)?.hash === replay.log.cells.get(cell)!.hash;
  const groups = groupCells(plan, sameScene);
  const cells = groups.filter((g) => g.group !== LOADS).flatMap(({ group, cells }) => cells.map((cell): FitCell => {
    const w = watch.cells.get(cell)!, { frames } = plan.cells[cell]!;
    return { group, tapes: replay.tapes.get(cell)!, watch: { workMs: w.work.sum / frames, gapMs: w.gap.sum / frames } };
  }));
  const firstDraws = (groups.find((g) => g.group === LOADS)?.cells ?? []).flatMap((cell): FirstDraw[] => {
    const ids = [...new Set(replay.draws.get(cell)!.flatMap(imagesOf))], image = plan.images[ids[0]!]!;
    if (ids.length !== 1 || image.packing === "png" || image.w * image.h > SMALL_PIXELS) return [];
    return [{ pixels: image.w * image.h, watchMs: watch.cells.get(cell)!.firstDraws[0]!, warmMs: replay.log.cells.get(cell)!.firstDraws[0]! - replay.firstDrawsDecodeMs.get(cell)! }];
  });
  return { cells, firstDraws, tooFew: tooFew(plan, SWEEPS, sameScene) };
}

const MOST_TAPE_ERROR = 0.01;

// The tapes leave out whatever the recorder doesn't know about, and a fit on such tapes would put it into the costs.
function checkTapes(plan: SpeedPlan, replay: Replay, costs: Profile["costs"]) {
  let off = 0, total = 0;
  for (const [cell, tapes] of replay.tapes) {
    const mj = replay.log.cells.get(cell);
    if (!mj || plan.cells[cell]!.music) continue;
    const p = predict(tapes, costs), frameMs = (mj.work.sum + mj.gap.sum) / plan.cells[cell]!.frames;
    off += Math.abs(p.workMs + p.gapMs - frameMs);
    total += frameMs;
  }
  if (off > MOST_TAPE_ERROR * total) throw new Error(`the recorded draws give frames ${((100 * off) / total).toFixed(1)}% off mj's own: the recorder (src/lab/speedtape.ts) misses something the simulator charges`);
}

const withDigitsOnTheGpu = (tape: Tape): Tape => tape.map((step) => {
  const glyphPixels = step.calls.find((c) => c.key === NUMBER_TEXT)?.size?.glyphPixels;
  return step.draw && glyphPixels !== undefined ? { ...step, draw: { ...step.draw, key: NUMBER_GLYPHS, pixels: glyphPixels } } : step;
});

export interface TextFit { costs: Record<string, Cost>; report: string }

export function refitText(plan: SpeedPlan, watch: SpeedLog, replay: Replay, costs: Profile["costs"]): TextFit | null {
  const source = `MJ Speed build ${plan.build}, firmware ${watch.firmware}, ${new Date().toISOString().slice(0, 10)}`;
  const timed = plan.cells.flatMap((c, cell) => {
    const w = watch.cells.get(cell), [draw, ...more] = (replay.draws.get(cell) ?? []).filter((d) => d[0] !== KIND.work);
    return c.part === "buffers" && draw && !more.length && w && w.hash === replay.log.cells.get(cell)?.hash ? [{ cell, draw, frames: c.frames, w, tapes: replay.tapes.get(cell)! }] : [];
  });
  const out: Record<string, Cost> = {}, report: string[] = [];
  const planned = plan.cells.filter((c) => c.part === "buffers" && /digits in/.test(c.note)).length;
  const digits = timed.filter((t) => t.draw[0] === KIND.digits).map(({ frames, w, tapes }): FitCell => ({ group: "digits", tapes: tapes.map(withDigitsOnTheGpu), watch: { workMs: w.work.sum / frames, gapMs: w.gap.sum / frames } }));
  if (costs[NUMBER_TEXT] && planned && digits.length === planned) {
    const knobs = [{ key: NUMBER_TEXT, field: "perChar" }, { key: NUMBER_TEXT, field: "perGlyphPixel" }, { key: NUMBER_GLYPHS, field: "perPixel" }] as const;
    const now = descend(digits.map(observeCell), { ...costs, [NUMBER_GLYPHS]: costs[NUMBER_GLYPHS] ?? { us: 0, perPixel: 0.1, source: "estimate" } }, [...knobs]);
    const asBefore = digits.map((d, i) => ({ ...d, tapes: timed.filter((t) => t.draw[0] === KIND.digits)[i]!.tapes }));
    const before = frameError(asBefore, costs), after = frameError(digits, now);
    const percent = (x: number) => `${(100 * x).toFixed(1)}%`;
    report.push(`  number fonts: ${digits.length} kinds of frame, off by ${percent(before)} with the profile's costs and ${percent(after)} with the refitted ones${after < before ? "" : ": kept the profile's"}`);
    if (after < before) {
      const { us, perChar, perGlyphPixel } = now[NUMBER_TEXT]!;
      out[NUMBER_TEXT] = { us, perChar, perGlyphPixel, source: "watch", note: `the four number fonts: the call from MJ Probe's loops, each digit and glyph pixel from ${source}, ${digits.length} kinds of frame` };
      out[NUMBER_GLYPHS] = { us: 0, perPixel: now[NUMBER_GLYPHS]!.perPixel!, source: "watch", note: `per pixel of a number font's glyphs; ${source}, ${digits.length} kinds of frame` };
    }
  }
  for (const [font, key] of Object.entries(TURNED_TEXT)) {
    const mine = timed.filter((t) => t.draw[0] === KIND.spaces && t.draw[2] === SPACED_FONTS.indexOf(font as (typeof SPACED_FONTS)[number]));
    const none = mine.find((t) => t.draw[3] === 0), some = mine.find((t) => t.draw[3] > 0);
    if (!none || !some) continue;
    const ms = (t: typeof none) => t.w.work.sum / t.frames;
    const perSpace = Math.max(0, Math.round((100000 * (ms(some) - ms(none))) / (some.draw[1] * some.draw[3])) / 100);
    const letters = 2 * none.draw[1], beyondMj = ms(none) - replay.log.cells.get(none.cell)!.work.sum / none.frames;
    const call: Cost = costs[key] ?? { us: 0, perChar: Math.max(0, Math.round((1000 * beyondMj) / letters)), source: "estimate", note: "per glyph, from one kind of frame until the whole of MJ Speed runs" };
    out[key] = { ...call, perSpace, note: `${(call.note ?? "").replace(/; a space: .*$/, "")}; a space: ${source}` };
    report.push(`  a space in ${key.slice(3)}: ${perSpace} µs`);
  }
  return Object.keys(out).length ? { costs: out, report: report.join("\n") } : null;
}

export function refitSpeed(plan: SpeedPlan, watch: SpeedLog, replay: Replay, prof: Profile, saved: MeasuredProfile): SpeedFit | string {
  checkTapes(plan, replay, prof.costs);
  const { cells, firstDraws, tooFew: few } = fitCells(plan, watch, replay);
  if (few) return `after leaving out the cells that drew something else in mj, ${few}`;
  const build = saved.measuredOn!.build!, probe = probeBuild(build)!;
  const loops = tapeLoops(probe.prg, probe.loops, plan.device, saved.raw?.loops ?? [], REPRICED_CALLS).filter((l) => l.pass.every((s) => !s.calls.length));
  return fitSpeed({ cells, loops, firstDraws, costs: prof.costs, from: { speedBuild: plan.build, probeBuild: build, firmware: watch.firmware!, date: new Date().toISOString().slice(0, 10) } });
}
