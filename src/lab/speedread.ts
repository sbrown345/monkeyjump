import { Session } from "../session.ts";
import { loadProfile, type Profile } from "../sim/profile.ts";
import type { SpeedPlan } from "./speed.ts";
import { STORAGE } from "./speedapp.ts";
import { Recorder, type Tape } from "./speedtape.ts";
import { BUFFER_SHAPES, FLAG, imagesOf, KIND, KIND_NAMES, REFERENCE, type Ingredient, type SpeedImage } from "./speedparts.ts";

export interface Spread { median: number; p90: number; max: number }
export interface SpeedRow { work: Spread & { sum: number }; gap: Spread & { sum: number }; frame: Spread; loadMs: number; firstDraws: number[]; hash: string }
export interface SpeedStats { cell: number; ms: number; battery: number; charging: boolean }
export interface SpeedLog {
  build: string | null;
  firmware: string | null;
  cells: Map<number, SpeedRow>;
  errors: Map<number, string>;
  stats: SpeedStats[];
  launches: string[];
  closed: boolean;
  done: boolean;
  startLost: boolean;
}

const spread = (s: string): Spread => {
  const [median, p90, max] = s.split(",").map(Number) as [number, number, number];
  return { median, p90, max };
};
const summed = (s: string) => ({ sum: Number(s.split(",")[0]), ...spread(s.slice(s.indexOf(",") + 1)) });

export function parseSpeedLog(text: string): SpeedLog {
  const lines = text.split(/\r?\n/).map((l) => l.slice(Math.max(0, l.search(/#[SCRD] /))).trim());
  const begins = lines.flatMap((l, i) => (l.startsWith("#S begin ") ? [i] : [])), newest = begins.at(-1) ?? -1;
  const buildOf = (i: number) => /build=(\w+)/.exec(lines[i] ?? "")?.[1];
  const finished = begins.findLastIndex((at, k) => buildOf(at) === buildOf(newest) && lines.slice(at, begins[k + 1]).includes("#S done"));
  const begin = finished < 0 ? newest : begins[finished]!;
  const out: SpeedLog = { build: null, firmware: null, cells: new Map(), errors: new Map(), stats: [], launches: [], closed: false, done: false, startLost: begin < 0 };
  for (const l of lines.slice(Math.max(0, begin), finished < 0 ? undefined : begins[finished + 1])) {
    let m: RegExpExecArray | null;
    if ((m = /^#C (\d+) ([\d,]+) ([\d,]+) ([\d,]+) (\d+):([\d,]*) ([0-9a-f]+)$/.exec(l))) {
      out.cells.set(Number(m[1]), { work: summed(m[2]!), gap: summed(m[3]!), frame: spread(m[4]!), loadMs: Number(m[5]), firstDraws: m[6] ? m[6].split(",").map(Number) : [], hash: m[7]! });
    } else if ((m = /^#C (\d+) E (.*)$/.exec(l))) out.errors.set(Number(m[1]), m[2]!);
    else if ((m = /^#R (\d+) t=(\d+) bat=([\d.]+) chg=(\d)/.exec(l))) out.stats.push({ cell: Number(m[1]), ms: Number(m[2]), battery: Number(m[3]), charging: m[4] === "1" });
    else if ((m = /^#S (begin|resume) build=(\w+)/.exec(l))) {
      out.build = m[2]!;
      const fw = /fw=\[(\d+), (\d+)\]/.exec(l);
      if (fw) out.firmware = `${fw[1]}.${fw[2]!.padStart(2, "0")}`;
      if (m[1] === "resume") out.launches.push(l.slice(3));
      out.closed = false;
    } else if (/^#S (hide|stop|music)/.test(l)) {
      out.launches.push(l.slice(3));
      if (l.startsWith("#S stop")) out.closed = true;
    }
    else if (l === "#S done") out.done = true;
  }
  return out;
}

export interface CellDrawing { pixels: number; gpuUs: number }
const NOTHING_DRAWN: CellDrawing = { pixels: 0, gpuUs: 0 };
export interface Replay {
  log: SpeedLog;
  /** What each cell drew, as the app itself says when asked: the scenes exist nowhere else. */
  draws: Map<number, Ingredient[]>;
  drawing: Map<number, CellDrawing>;
  tapes: Map<number, Tape[]>;
  firstDrawsDecodeMs: Map<number, number>;
  seconds: Map<number, number>;
  logBytes: number;
  sim: Session["sim"];
}

const REPLAY_LIMIT_US = 3600e6;
const TAPED_FRAMES = 5;
const spaced = <T>(all: T[], n: number) => (all.length <= n ? all : Array.from({ length: n }, (_, i) => all[Math.floor(((i + 0.5) * all.length) / n)]!));

export function replaySpeed(prg: string, plan: Pick<SpeedPlan, "device" | "build" | "cells">, o: { from?: number; count?: number; profile?: Profile; repriced?: ReadonlySet<string> } = {}): Replay {
  const from = o.from ?? 0, last = Math.min(plan.cells.length, from + (o.count ?? Infinity)) - 1;
  const session = new Session(prg, { deviceId: plan.device, ...(o.profile ? { profile: o.profile } : {}), storage: { [STORAGE.say]: true, ...(from ? { [STORAGE.at]: [plan.build, from, true] } : {}) } });
  const { sim } = session;
  const draws = new Map<number, Ingredient[]>(), drawing = new Map<number, CellDrawing>(), tapes = new Map<number, Tape[]>(), firstDrawsDecodeMs = new Map<number, number>(), seconds = new Map<number, number>();
  const recorder = o.repriced && new Recorder(sim, o.repriced);
  const lines: string[] = [];
  let frames: (CellDrawing & { tape?: Tape; decodeUs: number })[] = [], drawn = 0, startedUs = 0, finished = false;
  sim.onFrame = (start, end) => {
    const { nativeUs } = sim.frames.at(-1)!;
    const presented = (nativeUs.framePresent ?? 0) + (nativeUs["Gpu.afterUpdate"] ?? 0);
    const decodeUs = Object.entries(nativeUs).reduce((s, [k, us]) => s + (k.startsWith("Resource.decode") ? us : 0), 0);
    frames.push({ pixels: sim.pixelsDrawn - drawn, gpuUs: sim.gpu.frameUs, tape: recorder?.takeSteps(start, end - presented), decodeUs });
    drawn = sim.pixelsDrawn;
  };
  const seen = sim.onPrint;
  sim.onPrint = (entry) => {
    seen?.(entry);
    const line = entry.text;
    const said = /^#D (\d+) (.*)$/.exec(line);
    if (said) {
      draws.set(Number(said[1]), JSON.parse(said[2]!) as Ingredient[]);
      startedUs = sim.clock;
      frames = [];
      return;
    }
    lines.push(line);
    const at = Number(/^#C (\d+) /.exec(line)?.[1] ?? NaN);
    if (line === "#S done" || at === last) finished = true;
    if (Number.isNaN(at)) return;
    const timed = frames.slice(-plan.cells[at]!.frames);
    tapes.set(at, spaced(timed, TAPED_FRAMES).flatMap((f) => (f.tape ? [f.tape] : [])));
    firstDrawsDecodeMs.set(at, frames.reduce((s, f) => s + f.decodeUs, 0) / 1000);
    const mean = (k: keyof CellDrawing) => timed.reduce((s, f) => s + f[k], 0) / Math.max(1, timed.length);
    drawing.set(at, { pixels: mean("pixels"), gpuUs: mean("gpuUs") });
    seconds.set(at, (sim.clock - startedUs) / 1e6);
  };
  session.start();
  const whole = last === plan.cells.length - 1;
  sim.runUntil(sim.clock + REPLAY_LIMIT_US, () => sim.crash !== null || (whole ? lines.at(-1) === "#S done" : finished));
  const text = lines.join("\n") + "\n";
  return { log: parseSpeedLog(text), draws, drawing, tapes, firstDrawsDecodeMs, seconds, logBytes: text.length, sim };
}

interface Feature { name: string; unit: string; of(d: Ingredient, image: (i: number) => SpeedImage): number }
const isResource = (d: Ingredient) => d[0] >= KIND.bitmap && d[0] <= KIND.layers && !(d[5] & FLAG.buffer);
const isBuffer = (d: Ingredient) => d[0] >= KIND.bitmap && d[0] <= KIND.layers && !!(d[5] & FLAG.buffer);
const simple = (d: Ingredient) => d[0] === KIND.bitmap || d[0] === KIND.layers;
const when = (yes: boolean, n: number) => (yes ? n : 0);
const megapixels = (d: Ingredient, image: (i: number) => SpeedImage) => {
  const im = image(d[2]);
  const side = d[5] & FLAG.sheet ? (im.w === im.h ? im.w / 8 : im.w / 4) : 0;
  const scale = simple(d) ? 1 : d[3] / 100;
  return (d[1] * (side ? side * side : im.w * im.h) * scale * scale) / 1e6;
};
const FEATURES: Feature[] = [
  { name: "Monkey C work", unit: "100 loop passes", of: (d) => when(d[0] === KIND.work, d[1] / 100) },
  { name: "fillRectangle", unit: "call", of: (d) => when(d[0] === KIND.rect, d[1]) },
  { name: "fillCircle", unit: "call", of: (d) => when(d[0] === KIND.circle, d[1]) },
  { name: "fillPolygon", unit: "call", of: (d) => when(d[0] === KIND.poly && !(d[5] & FLAG.aa), d[1]) },
  { name: "fillPolygon, anti-aliased", unit: "call", of: (d) => when(d[0] === KIND.poly && !!(d[5] & FLAG.aa), d[1]) },
  { name: "drawLine", unit: "call", of: (d) => when(d[0] === KIND.line, d[1]) },
  { name: "drawText", unit: "character", of: (d) => when(d[0] === KIND.text, d[1] * d[4]) },
  { name: "drawBitmap of a resource", unit: "call", of: (d) => when(simple(d) && isResource(d), d[1]) },
  { name: "drawBitmap of a buffer", unit: "call", of: (d) => when(simple(d) && isBuffer(d), d[1]) },
  { name: "drawScaledBitmap", unit: "call", of: (d) => when(d[0] === KIND.scaled, d[1]) },
  { name: "drawBitmap2 of a sheet", unit: "call", of: (d) => when(d[0] === KIND.xform && !!(d[5] & FLAG.sheet), d[1]) },
  { name: "drawBitmap2 of a resource with a transform", unit: "call", of: (d) => when(d[0] === KIND.xform && isResource(d) && !(d[5] & FLAG.sheet), d[1]) },
  { name: "drawBitmap2 of a buffer with a transform", unit: "call", of: (d) => when(d[0] === KIND.xform && isBuffer(d), d[1]) },
  { name: "blended bitmaps", unit: "call", of: (d) => when(!!(d[5] & (FLAG.additive | FLAG.multiply | FLAG.source)), d[1]) },
  { name: "opaque resource pixels", unit: "megapixel", of: (d, im) => (isResource(d) && im(d[2]).alpha === "opaque" ? megapixels(d, im) : 0) },
  { name: "see-through resource pixels", unit: "megapixel", of: (d, im) => (isResource(d) && im(d[2]).alpha !== "opaque" ? megapixels(d, im) : 0) },
];

function invertMatrix(m: number[][]): number[][] | null {
  const n = m.length;
  const a = m.map((r, i) => [...r, ...r.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[best]![c]!)) best = r;
    [a[c], a[best]] = [a[best]!, a[c]!];
    const pivot = a[c]![c]!;
    if (Math.abs(pivot) < 1e-9) return null;
    a[c] = a[c]!.map((v) => v / pivot);
    for (let r = 0; r < n; r++) if (r !== c) { const f = a[r]![c]!; if (f) a[r] = a[r]!.map((v, j) => v - f * a[c]![j]!); }
  }
  return a.map((r) => r.slice(n));
}

interface Fit { weights: number[]; errors: number[]; rss: number }
function leastSquares(columns: number[][], y: number[]): Fit | null {
  const scale = columns.map((c) => Math.sqrt(c.reduce((s, v) => s + v * v, 0)) || 1);
  const x = columns.map((c, i) => c.map((v) => v / scale[i]!));
  const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i]!, 0);
  const inverse = invertMatrix(x.map((a) => x.map((b) => dot(a, b))));
  if (!inverse) return null;
  const xy = x.map((a) => dot(a, y));
  const w = inverse.map((r) => dot(r, xy));
  const rss = y.reduce((s, v, i) => s + (v - x.reduce((t, c, j) => t + c[i]! * w[j]!, 0)) ** 2, 0);
  const variance = rss / Math.max(1, y.length - columns.length);
  return { weights: w.map((v, i) => v / scale[i]!), errors: inverse.map((r, i) => Math.sqrt(Math.max(0, r[i]! * variance)) / scale[i]!), rss };
}

export interface Cause { name: string; unit: string; msPerUnit: number; plusMinus: number; meanMsPerScene: number; verdict: "sure" | "likely" | "weak" }
const MIN_ERROR_MS = 0.3, MOST_CAUSES = 6, MIN_SCENES_WITH = 8;

/** Which ingredients mj's error (watch ms less mj ms) goes with: they are added one at a time while each still explains more than its share of noise (BIC). */
export function findCauses(rows: { error: number; mjMs: number; draws: Ingredient[]; drawing: CellDrawing }[], images: readonly SpeedImage[]): { causes: Cause[]; explained: number; rms: number; constantMs: number } {
  const n = rows.length;
  const y = rows.map((r) => r.error);
  const rms = Math.sqrt(y.reduce((s, v) => s + v * v, 0) / Math.max(1, n));
  if (n < 20 || rms < MIN_ERROR_MS) return { causes: [], explained: 0, rms, constantMs: 0 };
  const image = (i: number) => images[i]!;
  const all = [
    { name: "everything mj charges the callback", unit: "ms of it", values: rows.map((r) => r.mjMs) },
    ...FEATURES.map((f) => ({ name: f.name, unit: f.unit, values: rows.map((r) => r.draws.reduce((s, d) => s + f.of(d, image), 0)) })),
    { name: "everything mj charges the GPU", unit: "ms of it", values: rows.map((r) => r.drawing.gpuUs / 1000) },
  ].filter((f) => f.values.filter((v) => v > 0).length >= MIN_SCENES_WITH);
  const ones = new Array<number>(n).fill(1);
  const fitOf = (chosen: typeof all, keep: (i: number) => boolean = () => true) => leastSquares([ones, ...chosen.map((f) => f.values)].map((c) => c.filter((_, i) => keep(i))), y.filter((_, i) => keep(i)));
  const bic = (rss: number, k: number) => n * Math.log(Math.max(rss, 1e-9) / n) + 2 * k * Math.log(n);
  const chosen: typeof all = [];
  let fit = fitOf([])!;
  const constantOnly = fit.rss;
  while (chosen.length < MOST_CAUSES) {
    const next = all.filter((f) => !chosen.includes(f)).flatMap((f) => { const t = fitOf([...chosen, f]); return t ? [{ f, t }] : []; }).sort((a, b) => a.t.rss - b.t.rss)[0];
    if (!next || bic(next.t.rss, chosen.length + 2) >= bic(fit.rss, chosen.length + 1)) break;
    chosen.push(next.f);
    fit = next.t;
  }
  const halves = [0, 1].map((h) => fitOf(chosen, (i) => i % 2 === h));
  const causes = chosen.map((f, i): Cause => {
    const w = fit.weights[i + 1]!, se = fit.errors[i + 1]!;
    const bothHalvesAgree = halves.every((h) => h && h.weights[i + 1]! / w > 0.5 && h.weights[i + 1]! / w < 2);
    const t = Math.abs(w) / Math.max(se, 1e-9);
    return { name: f.name, unit: f.unit, msPerUnit: w, plusMinus: 2 * se, meanMsPerScene: (w * f.values.reduce((s, v) => s + v, 0)) / n, verdict: t > 5 && bothHalvesAgree ? "sure" : t > 3 ? "likely" : "weak" };
  });
  return { causes: causes.sort((a, b) => Math.abs(b.meanMsPerScene) - Math.abs(a.meanMsPerScene)), explained: constantOnly > 0 ? 1 - fit.rss / constantOnly : 0, rms, constantMs: fit.weights[0]! };
}

const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
const quantile = (xs: number[], q: number) => (xs.length ? sorted(xs)[Math.min(xs.length - 1, Math.floor(q * xs.length))]! : NaN);
const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN);
const f1 = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : "-");
const signed = (x: number, digits = 1) => `${x >= 0 ? "+" : ""}${x.toFixed(digits)}`;

const KIND_WORDS: Partial<Record<number, (d: Ingredient) => string>> = {
  [KIND.work]: (d) => `work ${d[1]}`,
  [KIND.poly]: (d) => `${d[1]} polygons r${d[3]} with ${d[4]} corners`,
  [KIND.text]: (d) => `${d[1]} texts of ${d[4]}`,
  [KIND.rect]: (d) => `${d[1]} rectangles ${d[3]}x${d[4]}`,
  [KIND.circle]: (d) => `${d[1]} circles r${d[3]}`,
  [KIND.intoBuffer]: (d) => `${d[1]} ${BUFFER_SHAPES[d[2]]} ${d[3]} into a ${d[4]} px buffer`,
};
export function describe(draws: readonly Ingredient[], images: readonly SpeedImage[]): string {
  return draws.map((d) => {
    const flags = Object.entries(FLAG).filter(([k, v]) => d[5] & v && k !== "stack").map(([k]) => k);
    const words = KIND_WORDS[d[0]]?.(d) ?? (imagesOf(d).length ? `${d[1]} ${KIND_NAMES[d[0]]} ${images[d[2]]!.id}${d[0] === KIND.xform || d[0] === KIND.scaled ? ` ${d[3]}%${d[4] ? ` ${d[4]}°` : ""}` : ""}` : `${d[1]} ${KIND_NAMES[d[0]]}`);
    return flags.length ? `${words} (${flags.join(", ")})` : words;
  }).join("; ");
}

type Metric = "frame" | "work" | "gap";
interface Pair { cell: number; part: string; note: string; seed: number | null; music: boolean; frames: number; draws: Ingredient[]; drawing: CellDrawing; watch: SpeedRow; mj: SpeedRow; ms: Record<Metric, { watch: number; mj: number }> }

function pairs(plan: SpeedPlan, watch: SpeedLog, replay: Replay): Pair[] {
  return plan.cells.flatMap((c, cell) => {
    const w = watch.cells.get(cell), m = replay.log.cells.get(cell);
    if (!w || !m) return [];
    const of = (k: "work" | "gap") => ({ watch: w[k].sum / c.frames, mj: m[k].sum / c.frames });
    const work = of("work"), gap = of("gap");
    return [{ cell, part: c.part, note: c.note, seed: "seed" in c.draws ? c.draws.seed : null, music: c.music, frames: c.frames, draws: replay.draws.get(cell) ?? [], drawing: replay.drawing.get(cell) ?? NOTHING_DRAWN, watch: w, mj: m, ms: { work, gap, frame: { watch: work.watch + gap.watch, mj: work.mj + gap.mj } } }];
  });
}

function errorLine(name: string, ps: Pair[], k: Metric): string {
  const off = ps.map((p) => p.ms[k].mj - p.ms[k].watch);
  const pct = ps.map((p) => (100 * (p.ms[k].mj - p.ms[k].watch)) / Math.max(1, p.ms[k].watch));
  return `  ${name.padEnd(9)} watch ${f1(mean(ps.map((p) => p.ms[k].watch)))} ms, mj ${f1(mean(ps.map((p) => p.ms[k].mj)))} ms on average; mj off by ${signed(quantile(pct, 0.5))}% (median), ${f1(mean(pct.map(Math.abs)))}% on average, ${f1(quantile(pct.map(Math.abs), 0.9))}% at the 90th percentile, ${f1(Math.max(...off.map(Math.abs)))} ms at most`;
}

export function speedReport(plan: SpeedPlan, watch: SpeedLog, replay: Replay): { text: string; json: Record<string, unknown> } {
  const ps = pairs(plan, watch, replay);
  const out: string[] = [];
  const image = (i: number) => plan.images[i]!;
  const tail = watch.done ? "" : `, PARTIAL: ${watch.cells.size + watch.errors.size} of ${plan.cells.length} cells`;
  out.push(`MJ Speed build ${watch.build ?? "?"}, firmware ${watch.firmware ?? "?"}${tail}${watch.startLost ? " (the log's start is lost)" : ""}`);
  const reached = Math.max(-1, ...watch.cells.keys(), ...watch.errors.keys()) + 1;
  if (!watch.done) out.push(`  THE RUN DIDN'T FINISH: ${watch.closed ? "it was closed" : "the app crashed, or was still running,"} in cell ${reached} (${plan.cells[reached]?.note ?? "the end"}). Open MJ Speed again and it carries on ${watch.closed ? "from there" : "after it"}, then read it again`);
  for (const l of watch.launches) out.push(`  ${l.startsWith("resume") && l.endsWith("stopped") ? "THE APP STOPPED: " : ""}${l}`);
  for (const [i, e] of watch.errors) out.push(`  cell ${i} (${plan.cells[i]?.note}) threw: ${e}`);
  const changed = ps.filter((p) => p.watch.hash !== p.mj.hash);
  if (changed.length) out.push(`  ${changed.length} CELLS DREW SOMETHING ELSE IN MJ (first: ${changed[0]!.cell}), left out below: the generator must give the same scene on both`);
  const same = ps.filter((p) => p.watch.hash === p.mj.hash);

  const unique = new Set<string>();
  const firstOfSeed = (p: Pair) => { const k = `${p.seed}${p.music}`; if (unique.has(k)) return false; unique.add(k); return true; };
  const scenes = same.filter((p) => p.seed !== null && p.part !== REFERENCE && firstOfSeed(p));
  const causes: Record<string, ReturnType<typeof findCauses>> = {};
  for (const [title, mine] of [["silent", scenes.filter((p) => !p.music)], ["with music", scenes.filter((p) => p.music)]] as const) {
    if (!mine.length) continue;
    out.push("", `${mine.length} random scenes ${title}:`, errorLine("frame", mine, "frame"), errorLine("callback", mine, "work"), errorLine("gap", mine, "gap"));
    const spreadOf = (side: "watch" | "mj", k: "median" | "p90" | "max") => f1(mean(mine.map((p) => p[side].gap[k])));
    out.push(`  gap from onUpdate returning to the next one, watch|mj: median ${spreadOf("watch", "median")}|${spreadOf("mj", "median")}, 90th percentile ${spreadOf("watch", "p90")}|${spreadOf("mj", "p90")}, longest ${spreadOf("watch", "max")}|${spreadOf("mj", "max")} ms`);
    for (const k of ["work", "gap"] as const) {
      const found = findCauses(mine.map((p) => ({ error: p.ms[k].watch - p.ms[k].mj, mjMs: p.ms.work.mj, draws: p.draws, drawing: p.drawing })), plan.images);
      causes[`${k} ${title}`] = found;
      const what = k === "work" ? "callback" : "gap";
      if (!found.causes.length) { out.push(`  ${what} error: ${found.rms < MIN_ERROR_MS ? "nothing to explain" : `${f1(found.rms)} ms rms, and no ingredient goes with it`}`); continue; }
      out.push(`  ${what} error goes with (together ${Math.round(100 * found.explained)}% of how it varies, ${signed(found.constantMs)} ms in every scene; + is slower on the watch):`);
      for (const c of found.causes) out.push(`    ${c.name.padEnd(44)} ${signed(c.msPerUnit, 3)} ±${c.plusMinus.toFixed(3)} ms per ${c.unit}, ${signed(c.meanMsPerScene)} ms a scene (${c.verdict})`);
    }
  }
  const worst = [...scenes].sort((a, b) => Math.abs(b.ms.frame.watch - b.ms.frame.mj) - Math.abs(a.ms.frame.watch - a.ms.frame.mj)).slice(0, 10);
  if (worst.length) out.push("", "Worst scenes (frame ms, watch|mj; callback; gap):");
  for (const p of worst) out.push(`  ${p.note}${p.music ? " with music" : ""}: ${f1(p.ms.frame.watch)}|${f1(p.ms.frame.mj)}; ${f1(p.ms.work.watch)}|${f1(p.ms.work.mj)}; ${f1(p.ms.gap.watch)}|${f1(p.ms.gap.mj)}: ${describe(p.draws, plan.images)}`);

  const twice = new Map<string, Pair[]>();
  for (const p of same) if (p.seed !== null && p.part !== REFERENCE) twice.set(`${p.seed}${p.music}`, [...(twice.get(`${p.seed}${p.music}`) ?? []), p]);
  const repeats = [...twice.values()].filter((r) => r.length > 1);
  if (repeats.length) {
    const moved = (side: "watch" | "mj") => repeats.map(([a, b]) => Math.abs(100 * (b!.ms.frame[side] / a!.ms.frame[side] - 1)));
    out.push("", `${repeats.length} scenes run twice, minutes apart: frame time moved ${f1(mean(moved("watch")))}% on average and ${f1(Math.max(...moved("watch")))}% at most on the watch (mj ${f1(mean(moved("mj")))}%, ${f1(Math.max(...moved("mj")))}%). mj can't be closer than that.`);
  }
  const references = same.filter((p) => p.part === REFERENCE);
  if (references.length) {
    out.push("", "The same three scenes through the run (frame ms, watch|mj):");
    for (const s of watch.stats) {
      const mine = references.filter((p) => p.cell >= s.cell && p.cell < s.cell + 3);
      out.push(`  ${f1(s.ms / 60000).padStart(5)} min, battery ${s.battery.toFixed(1)}%${s.charging ? " charging" : ""}${mine[0]?.music ? ", music" : ""}: ${mine.map((p) => `${f1(p.ms.frame.watch)}|${f1(p.ms.frame.mj)}`).join("  ") || "end of the run"}`);
    }
  }

  const draws = same.filter((p) => p.seed === null);
  const gapText = (p: Pair) => `${p.note.padEnd(34)} gap ${p.watch.gap.median}/${p.watch.gap.p90}/${p.watch.gap.max} | ${p.mj.gap.median}/${p.mj.gap.p90}/${p.mj.gap.max}, callback ${f1(p.ms.work.watch)} | ${f1(p.ms.work.mj)}`;
  const present = draws.filter((p) => p.part === "present" || p.part === "music");
  if (present.length) out.push("", "Presentation, ms (gap as median/90th percentile/longest, watch | mj):", ...present.map((p) => `  ${p.music ? "music  " : "silent "}${gapText(p)}`));
  const loads = draws.filter((p) => p.part === "loads");
  if (loads.length) {
    out.push("", "First draws, ms each (watch | mj; a load before them takes a few more):");
    const groups = new Map<string, Pair[]>();
    for (const p of loads) { const k = p.note.replace(/n?\d+$/, ""); groups.set(k, [...(groups.get(k) ?? []), p]); }
    for (const [k, g] of groups) out.push(`  ${k.padEnd(34)} ${g.flatMap((p) => p.watch.firstDraws).join(",")} | ${g.flatMap((p) => p.mj.firstDraws).join(",")}`);
  }
  for (const part of plan.parts.map((p) => p.id).filter((id) => !["present", "music", "loads"].includes(id))) {
    const mine = draws.filter((p) => p.part === part);
    if (!mine.length) continue;
    const rows = mine.sort((a, b) => Math.abs(b.ms.frame.watch - b.ms.frame.mj) - Math.abs(a.ms.frame.watch - a.ms.frame.mj));
    out.push("", `${part}: ${mine.length} cells, mj off by ${f1(mean(mine.map((p) => Math.abs((100 * (p.ms.frame.mj - p.ms.frame.watch)) / p.ms.frame.watch))))}% a frame on average. ${plan.parts.length === 1 ? "All" : "Furthest off"}:`, ...rows.slice(0, plan.parts.length === 1 ? undefined : 8).map((p) => `  ${gapText(p)}`));
  }
  const prof = loadProfile(plan.device);
  const seenImages = new Set<number>();
  const json = {
    device: plan.device, build: watch.build, firmware: watch.firmware, done: watch.done, launches: watch.launches, stats: watch.stats, causes,
    costs: Object.fromEntries(Object.entries(prof.costs).filter(([k]) => k === "framePresent" || k.startsWith("Gpu."))),
    cells: ps.map((p) => {
      const ids = [...new Set(p.draws.flatMap(imagesOf))];
      const firstDraws = ids.map((id, k) => { const first = !seenImages.has(id); seenImages.add(id); const im = image(id); return { image: im.id, w: im.w, h: im.h, packing: im.packing, alpha: im.alpha, firstInRun: first, watch: p.watch.firstDraws[k], mj: p.mj.firstDraws[k] }; });
      return { cell: p.cell, part: p.part, note: p.note, seed: p.seed, music: p.music, frames: p.frames, says: describe(p.draws, plan.images), draws: p.draws, sameScene: p.watch.hash === p.mj.hash, pixelsPerFrame: p.drawing.pixels, gpuUsPerFrame: p.drawing.gpuUs, watch: p.watch, mj: p.mj, firstDraws };
    }),
  };
  return { text: out.join("\n"), json };
}
