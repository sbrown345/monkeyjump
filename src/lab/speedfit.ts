import { pricesIn } from "../sim/gpu.ts";
import { solve } from "../probe/fit.ts";
import type { Cost } from "../sim/profile.ts";
import { loopUsPerDraw, type TapedLoop } from "./looptape.ts";
import { replayFrame, type Tape } from "./speedtape.ts";

type Costs = Record<string, Cost>;
type Field = "us" | "perPixel" | "perRow" | "perChar" | "perGlyphPixel" | "perByte" | "perList";

export const SPEED_COSTS: Record<string, { fields: Field[]; what: string }> = {
  framePresent: { fields: ["us"], what: "the push itself, without the GPU's time for the frame (Gpu.*)" },
  "Gpu.frameStart": { fields: ["us"], what: "the firmware's own work before the app's first draw, about one full-screen fill" },
  "Gpu.rect": { fields: ["perPixel", "perRow", "perList"], what: "per pixel and row of the bounding box" },
  "Gpu.curve": { fields: ["perPixel", "perRow", "perList"], what: "fillCircle and fillEllipse, by the bounding box" },
  "Gpu.curve.aa": { fields: ["perPixel", "perRow", "perList"], what: "anti-aliased fillCircle, by the bounding box" },
  "Gpu.polygon": { fields: ["perPixel", "perRow", "perList"], what: "by the bounding box" },
  "Gpu.polygon.aa": { fields: ["perPixel", "perRow", "perList"], what: "anti-aliased fillPolygon, by the bounding box" },
  "Gpu.line": { fields: ["perPixel", "perRow", "perList"], what: "by the bounding box" },
  "Gpu.outline": { fields: ["perPixel", "perRow", "perList"], what: "drawCircle, drawEllipse, drawArc and drawRoundedRectangle, by the bounding box, from MJ Probe's loops alone. Arcs shorter than a full circle are cheaper than this" },
  "Gpu.glyph": { fields: ["perPixel", "perList"], what: "per pixel of the glyphs" },
  "Gpu.image": { fields: ["us", "perList"], what: "any bitmap; perList from MJ Probe's loops alone" },
  "Gpu.image.resource": { fields: ["perPixel"], what: "per pixel of the destination, transparent ones too" },
  "Gpu.image.buffer": { fields: ["perPixel"], what: "per pixel of the destination, transparent ones too" },
  "Gpu.image.paletted": { fields: ["perPixel"], what: "per pixel of the destination, transparent ones too" },
  "Gpu.image.rotation": { fields: ["perPixel"], what: "added per pixel times the absolute sine of the angle" },
  "Gpu.image.bilinear": { fields: ["perPixel"], what: "per pixel of a scaled or turned bitmap, combined with its other per-pixel costs as the root of the sum of squares" },
  "Dc.drawBitmap.resource.inApp": { fields: ["us"], what: "what a resource draw takes in a whole app beyond the same draw in MJ Probe's loops (Dc.drawBitmap.resource)" },
  "Dc.drawRadialText": { fields: ["perChar"], what: "per glyph" },
  "Dc.drawAngledText": { fields: ["perChar"], what: "per glyph" },
  "Dc.setStroke": { fields: ["us"], what: "one call" },
  "Graphics.createBufferedBitmap": { fields: ["us", "perByte"], what: "by the surface's bytes" },
  "Resource.decodeSmall": { fields: ["us", "perPixel"], what: "a raw or paletted bitmap's first draw costs this when it is less than its packing's own cost" },
};
const SMALL_DECODE = "Resource.decodeSmall";
const IN_EVERY_FRAME = ["framePresent", "Gpu.frameStart"];
export const REPRICED_CALLS: ReadonlySet<string> = new Set(Object.keys(SPEED_COSTS).filter((k) => k !== "framePresent" && !k.startsWith("Gpu.") && k !== SMALL_DECODE));

export const NUMBER_TEXT = "Dc.drawText.number", NUMBER_GLYPHS = "Gpu.glyph.number";
export const TURNED_TEXT = { angled: "Dc.drawAngledText", radial: "Dc.drawRadialText" } as const;
export const RECORDED_CALLS: ReadonlySet<string> = new Set([...REPRICED_CALLS, NUMBER_TEXT]);

export interface Timing { workMs: number; gapMs: number }
export interface FitCell { group: string; tapes: Tape[]; watch: Timing }
export const HELD_OUT = "scenes held out";

export function predict(tapes: Tape[], costs: Costs): Timing {
  let work = 0, gap = 0;
  for (const t of tapes) {
    const f = replayFrame(t, costs);
    work += f.workUs;
    gap += f.gapUs;
  }
  return { workMs: work / tapes.length / 1000, gapMs: gap / tapes.length / 1000 };
}

const frameMs = (t: Timing) => t.workMs + t.gapMs;
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);

export const frameError = (cells: FitCell[], costs: Costs) => mean(cells.map((c) => Math.abs(frameMs(predict(c.tapes, costs)) / frameMs(c.watch) - 1)));

export function keysIn(tapes: Tape[]): Set<string> {
  const keys = new Set(IN_EVERY_FRAME);
  for (const { calls, draw } of tapes.flat()) {
    for (const c of calls) keys.add(c.key);
    if (!draw) continue;
    keys.add(draw.key);
    if (!draw.image) continue;
    keys.add(draw.image.key);
    if (draw.image.sine) keys.add("Gpu.image.rotation");
    if (draw.image.bilinear) keys.add("Gpu.image.bilinear");
  }
  return keys;
}

const NUDGE: Record<Field, number> = { us: 20, perPixel: 0.0005, perRow: 0.1, perChar: 5, perGlyphPixel: 0.005, perByte: 0.0005, perList: 1 };
const NUDGE_SHARE = 0.05;
// The search can stop at costs that only look best from where it began, so it begins at multiples of the profile's too.
const START_FROM = [1, 0.7, 1.4];
const MOST_STEPS = 30, MOST_SEARCHES = 8, WORTH_ANOTHER = 0.0005;
const DAMPING = { first: 0.01, least: 1e-4, most: 100, change: 5 };
const CLOSE_ENOUGH = 0.005;
// Lists fill in whole draws, so the error has steps in it that a slope doesn't see.
const LEAPS = [0.4, 0.55, 0.7, 0.85, 0.95, 1.05, 1.2, 1.5, 2, 3];
const rounded = (v: number) => Number(v.toPrecision(4));

export interface Knob { key: string; field: Field }

export interface Observation { group: string; keys: Set<string>; off(costs: Costs): number[] }

export const observeCell = ({ group, tapes, watch }: FitCell): Observation => ({
  group, keys: keysIn(tapes),
  off(costs) {
    const p = predict(tapes, costs);
    return [p.workMs - watch.workMs, p.gapMs - watch.gapMs, frameMs(p) - frameMs(watch)].map((ms) => ms / frameMs(watch));
  },
});

export function descend(seen: Observation[], start: Costs, knobs: Knob[]): Costs {
  const found = START_FROM.map((times) => descendFrom(seen, start, times, knobs));
  return found.reduce((best, f) => (f.off < best.off ? f : best)).costs;
}

function descendFrom(seen: Observation[], start: Costs, times: number, knobs: Knob[]): { costs: Costs; off: number } {
  const costs: Costs = { ...start };
  const dials = knobs.map((k) => ({ ...k, touched: seen.flatMap((o, i) => (o.keys.has(k.key) ? [i] : [])) })).filter((k) => k.touched.length);
  for (const { key, field } of dials) costs[key] = { ...(costs[key] ?? { us: 0, source: "watch" }), [field]: (costs[key]?.[field] ?? 0) * times };
  const groupSize = new Map<string, number>();
  for (const o of seen) groupSize.set(o.group, (groupSize.get(o.group) ?? 0) + 1);
  const offs = (o: Observation) => o.off(costs).map((r) => r / Math.sqrt(groupSize.get(o.group)!));
  const total = (rs: number[][]) => rs.reduce((s, r) => s + r.reduce((t, v) => t + Math.abs(v), 0), 0);
  const read = (k: Knob) => costs[k.key]![k.field]!;
  const turn = (k: Knob, v: number) => { costs[k.key]![k.field] = Math.max(k.field === "perList" ? 1 : 0, v); };
  let now = seen.map(offs), damping = DAMPING.first;

  // One damped least-squares step in all the costs at once. Weighing each error by its inverse makes the squares sum like plain errors.
  const step = (): boolean => {
    const slopes = dials.map((k) => {
      const was = read(k), by = Math.max(was * NUDGE_SHARE, NUDGE[k.field]);
      turn(k, was + by);
      const slope = new Map(k.touched.map((i) => [i, offs(seen[i]!).map((r, j) => ((r - now[i]![j]!) / by) * (was || NUDGE[k.field]))]));
      turn(k, was);
      return slope;
    });
    const weights = now.map((rs, i) => rs.map((r) => 1 / Math.max(Math.abs(r), CLOSE_ENOUGH / Math.sqrt(groupSize.get(seen[i]!.group)!))));
    const dot = (a: Map<number, number[]>, b: (i: number) => number[] | undefined) => {
      let s = 0;
      for (const [i, rs] of a) { const other = b(i); if (other) rs.forEach((r, j) => (s += r * other[j]! * weights[i]![j]!)); }
      return s;
    };
    const square = slopes.map((a) => slopes.map((b) => dot(a, (i) => b.get(i))));
    const down = slopes.map((a) => -dot(a, (i) => now[i]));
    const was = dials.map(read);
    for (; damping <= DAMPING.most; damping *= DAMPING.change) {
      const move = solve(square.map((r, i) => r.map((v, j) => (i === j ? v * (1 + damping) + 1e-9 : v))), down);
      dials.forEach((k, i) => turn(k, was[i]! + move[i]! * (was[i]! || NUDGE[k.field])));
      const then = seen.map(offs);
      if (total(then) < total(now) * (1 - WORTH_ANOTHER)) {
        now = then;
        damping = Math.max(DAMPING.least, damping / DAMPING.change);
        return true;
      }
    }
    dials.forEach((k, i) => turn(k, was[i]!));
    damping = DAMPING.first;
    return false;
  };
  const leap = (k: (typeof dials)[number]) => {
    for (const by of LEAPS) {
      const was = read(k);
      turn(k, was * by);
      const then = k.touched.map((i) => offs(seen[i]!));
      if (total(then) < total(k.touched.map((i) => now[i]!))) k.touched.forEach((i, j) => (now[i] = then[j]!));
      else turn(k, was);
    }
  };
  for (let search = 0, best = Infinity; search < MOST_SEARCHES && total(now) < best * (1 - WORTH_ANOTHER); search++) {
    best = total(now);
    for (let i = 0; i < MOST_STEPS && step(); i++);
    dials.forEach(leap);
  }
  for (const k of dials) costs[k.key]![k.field] = rounded(read(k));
  return { costs, off: total(now) };
}

export const speedKnobs = (): Knob[] => Object.entries(SPEED_COSTS).flatMap(([key, { fields }]) => fields.map((field) => ({ key, field })));

const SHAPE_LOOPS = /^Dc\.(rect\.w|clear$|fillRectangle\.(small|half)|circle\.|ellipse\.|roundRect\.draw|aa\.|poly\.w|line\.|baked\.full|drawBitmap\.(sq|half)|drawScaledBitmap\.buf|text\.small\.len|drawText\.(small|large|xtiny|long)|offPoly\..*inside)/;
const MOST_LOOP_ERROR = 0.6;
const watchUs = ({ watch }: TapedLoop) => (watch.ms * 1000) / watch.n;
const observeLoop = (l: TapedLoop): Observation => ({ group: "MJ Probe's loops", keys: keysIn([l.pass]), off: (costs) => [Math.max(-MOST_LOOP_ERROR, Math.min(MOST_LOOP_ERROR, Math.log(loopUsPerDraw(l, costs) / watchUs(l))))] });
export const loopError = (loops: TapedLoop[], costs: Costs) => mean(loops.map((l) => Math.abs(loopUsPerDraw(l, costs) / watchUs(l) - 1)));

// The watch runs long stretches of Monkey C slower than the op.* costs say. The fit gives them a factor of their own, so
// that this doesn't end up in the costs of whatever is drawn next to them. The simulator has no such factor, so neither has the check.
const APP_CODE = "app code", LONG_STRETCH_US = 1500;
const withAppCodeApart = (c: FitCell): FitCell => ({
  ...c, tapes: c.tapes.map((t) => t.map((s) => (s.plainUs > LONG_STRETCH_US ? { ...s, plainUs: 0, calls: [...s.calls, { key: APP_CODE, size: { bytes: s.plainUs } }] } : s))),
});

export interface FirstDraw { pixels: number; watchMs: number; warmMs: number }

const firstDrawMs = (d: FirstDraw, costs: Costs) => d.warmMs + pricesIn(costs)(SMALL_DECODE, { pixels: d.pixels }) / 1000;
const observeFirstDraw = (d: FirstDraw): Observation => ({ group: "first draws", keys: new Set([SMALL_DECODE]), off: (costs) => [Math.log(firstDrawMs(d, costs) / d.watchMs)] });
const firstDrawError = (draws: FirstDraw[], costs: Costs) => mean(draws.map((d) => Math.abs(firstDrawMs(d, costs) / d.watchMs - 1)));

export interface SpeedFit { costs: Costs; better: boolean; recheckedOlder: Costs; heldOut: { before: number; after: number }; report: string[] }
export interface SpeedFitInput { cells: FitCell[]; loops: TapedLoop[]; firstDraws: FirstDraw[]; costs: Costs; from: { speedBuild: string; probeBuild: string; firmware: string; date: string } }

const AS_GOOD_AS_A_REFIT = 0.01;

// Costs from an older firmware that predict this one's frames as well as costs fitted to them have been measured on it.
// No whole frame times a small first draw, so nothing but the refit can speak for that cost.
function recheckOlder(costs: Costs, refitted: Costs, source: string): Costs {
  return Object.fromEntries(Object.keys(refitted).filter((key) => costs[key]?.olderFirmware).map((key) => {
    if (key === SMALL_DECODE) return [key, refitted[key]!];
    const { olderFirmware, ...cost } = costs[key]!;
    return [key, { ...cost, note: `${cost.note ?? ""}; fitted on firmware ${olderFirmware}, and as good as a refit to ${source}` }];
  }));
}

const percent = (x: number) => `${(100 * x).toFixed(1)}%`;

export function fitSpeed({ cells, loops, firstDraws, costs, from }: SpeedFitInput): SpeedFit {
  const heldOut = cells.filter((c) => c.group === HELD_OUT), fitted = cells.filter((c) => c.group !== HELD_OUT);
  const shapeLoops = loops.filter((l) => SHAPE_LOOPS.test(l.name));
  const seen = [...fitted.map(withAppCodeApart).map(observeCell), ...shapeLoops.map(observeLoop), ...firstDraws.map(observeFirstDraw)];
  const measured = Object.entries(SPEED_COSTS).filter(([key]) => seen.some((o) => o.keys.has(key)));
  const found = descend(seen, { ...costs, [APP_CODE]: { us: 0, perByte: 1, source: "estimate" } }, [...speedKnobs(), { key: APP_CODE, field: "perByte" }]);
  const source = `MJ Speed build ${from.speedBuild}, firmware ${from.firmware}, ${from.date}`;
  const wholeFrames = `${source}: fitted to the watch's callback and gap over ${fitted.length} sweeps and even-seeded scenes and to ${shapeLoops.length} loops of MJ Probe build ${from.probeBuild}, checked on ${heldOut.length} odd-seeded scenes`;
  const out: Costs = {};
  for (const [key, { what }] of measured) {
    const { olderFirmware: _, note: __, ...cost } = found[key]!;
    out[key] = { ...cost, source: "watch", note: `${what}; ${key === SMALL_DECODE ? `${source}: ${firstDraws.length} first draws less a warm one` : wholeFrames}` };
  }
  const now = { ...costs, ...out };
  const before = frameError(heldOut, costs), after = frameError(heldOut, now);
  const groups = [...new Set(cells.map((c) => c.group))].sort((a, b) => Number(b === HELD_OUT) - Number(a === HELD_OUT));
  const line = (name: string, n: number, was: number, is: number) => `  ${name.padEnd(34)} ${String(n).padStart(4)}  ${percent(was).padStart(6)} -> ${percent(is).padStart(6)}`;
  const better = after <= before;
  const holds = !better && groups.every((g) => { const mine = cells.filter((c) => c.group === g); return frameError(mine, costs) <= frameError(mine, now) + AS_GOOD_AS_A_REFIT; })
    && loopError(loops, costs) <= loopError(loops, now) + AS_GOOD_AS_A_REFIT;
  return {
    costs: out, better, recheckedOlder: holds ? recheckOlder(costs, out, source) : {}, heldOut: { before, after },
    report: [
      "mean error of a frame with the profile's costs -> with the refitted ones:",
      ...groups.map((g) => { const mine = cells.filter((c) => c.group === g); return line(g, mine.length, frameError(mine, costs), frameError(mine, now)); }),
      line("MJ Probe's drawing loops", loops.length, loopError(loops, costs), loopError(loops, now)),
      line("first draws of small bitmaps", firstDraws.length, firstDrawError(firstDraws, costs), firstDrawError(firstDraws, now)),
      "refitted costs:",
      ...measured.map(([key, { fields }]) => `  ${key.padEnd(30)} ${fields.map((f) => `${f} ${costs[key]?.[f] ?? "-"} -> ${out[key]![f] ?? 0}`).join(", ")}`),
    ],
  };
}
