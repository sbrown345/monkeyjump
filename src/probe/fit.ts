// Turns a probe log from the watch into cost-table entries.

import type { Cost } from "../sim/profile.ts";
import { costOf, curveAt } from "../sim/profile.ts";
import { OP_CLASSES } from "../sim/op-class.ts";
import { GRID_CASE_NAMES, LOOPS, NUMBER_FONTS, NUMBER_TEXTS, sparseGrid } from "./suites.ts";
import { DUR_MS } from "./gen.ts";
import { FRAME_COUNT } from "./frames.ts";

export interface LoopResult {
  name: string;
  n: number;
  ms: number;
  usPerUnit: number;
}

export interface ProbeLog {
  info: string[];
  crashed: string[];
  loops: LoopResult[];
  once: Record<string, string[]>; // #Q <name> rest -> lines
  async: Record<string, string[]>;
  cards: string[];
  skipped: string[];
  risky: string[];
  complete: boolean; // the last run reached "#I done"
  lostStart: boolean;
  firmware?: WatchFirmware;
  partNumber?: string;
  launch?: LaunchRoom;
  rejected: string[]; // #P rows too short to time (or empty)
  order: string[]; // loop names in the order the last run printed them
  runs: number; // complete runs of the same build merged into loops
  noisy: { name: string; spread: number }[]; // loops whose runs disagree by >20%
}

// Opaque pixels the probe's bitmaps draw (see gen.ts).
const SPRITE_PX = (() => {
  let n = 0;
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (Math.hypot(x - 15.5, y - 15.5) < 15) n++;
  return n;
})();
const WIDE_PX = 156 * 48;
const SHEET_SRC_PX = 144 * 16, ATLAS_SRC_PX = 256 * 104;

// A loop timed for less than this is mostly getTimer rounding (1 ms ticks).
export const MIN_LOOP_MS = 20;

export interface WatchFirmware { firmware: string; ciq: string }
const DEVICE_LINE = /^#I device \S+ fw \[(\d+), (\d+)\] ciq \[([\d, ]+)\]/gm;
// MJ Probe prints "#I device" at launch, before "#I start": a run's firmware is the last one printed before its start.
function firmwareBefore(text: string, at: number): WatchFirmware | undefined {
  const m = [...text.slice(0, at).matchAll(DEVICE_LINE)].pop();
  return m ? { firmware: `${m[1]}.${m[2]!.padStart(2, "0")}`, ciq: m[3]!.split(", ").join(".") } : undefined;
}
export interface LaunchRoom { totalMemory: number; freeMemory: number; poolAlive: number; poolTried: number; poolSide: number }
const LAUNCH_LINE = /^#I launch t=\d+ total=(\d+) used=\d+ free=(\d+) pool=(\d+)\/(\d+)x(\d+)/gm;
function launchBefore(text: string, at: number): LaunchRoom | undefined {
  const m = [...text.slice(0, at).matchAll(LAUNCH_LINE)].pop();
  return m ? { totalMemory: Number(m[1]), freeMemory: Number(m[2]), poolAlive: Number(m[3]), poolTried: Number(m[4]), poolSide: Number(m[5]) } : undefined;
}
export const sameFirmware = (a?: WatchFirmware, b?: WatchFirmware) => a?.firmware === b?.firmware && a?.ciq === b?.ciq;

export function expandGridLines(text: string, gridCaseNames: Record<string, string[]> = GRID_CASE_NAMES): string {
  const errors = new Map([...text.matchAll(/^#E (\S+) (\d+) (.*)$/gm)].map((m) => [`${m[1]}:${m[2]}`, m[3]!]));
  return text.replace(/^#G (\S+) (\d+) (\S*)$/gm, (_, test: string, at: string, vals: string) =>
    vals.split(",").map((v, k) => {
      const step = Number(at) + k;
      const name = gridCaseNames[test]?.[step] ?? `step${step}`;
      if (v === "X") return `#A ${test} #${step} ${name} CRASHED`;
      if (v === "E") return `#A ${test} ${name} n=-1 ms=${errors.get(`${test}:${step}`) ?? "?"}`;
      const [n, ms] = v.split("/");
      return `#A ${test} ${name} n=${n} ms=${ms ?? DUR_MS}`;
    }).join("\n"));
}

export function parseProbeLog(log: string, gridCaseNames: Record<string, string[]> = GRID_CASE_NAMES): ProbeLog {
  const text = expandGridLines(log, gridCaseNames);
  const out: ProbeLog = { info: [], crashed: [], loops: [], once: {}, async: {}, cards: [], skipped: [], risky: [], complete: false, lostStart: !/^#I (start|resume at step) /m.test(log), rejected: [], order: [], runs: 1, noisy: [] };
  // Only the last run counts (the file accumulates across launches).
  const runs = text.split(/^#I start /m);
  const runFirmware = [undefined, ...[...text.matchAll(/^#I start /gm)].map((m) => firmwareBefore(text, m.index!))];
  out.firmware = runFirmware[runs.length - 1] ?? firmwareBefore(text, text.length);
  out.partNumber = [...text.matchAll(/^#I device (\S+)/gm)].pop()?.[1];
  out.launch = launchBefore(text, runs.length > 1 ? text.lastIndexOf("\n#I start ") + 1 : text.length);
  const last = runs.length > 1 ? "#I start " + runs[runs.length - 1] : text;
  for (const l of text.split("\n")) {
    if (l.startsWith("#X ")) out.crashed.push(l.slice(3).trim());
    if (l.startsWith("#R ") || l.startsWith("#I risky")) out.risky.push(l.trim());
  }
  const buildOf = (r: string) => /^\S.*?build (\w+)/.exec(r)?.[1];
  for (const raw of last.split("\n")) {
    const line = raw.trim();
    let m: RegExpExecArray | null;
    if (line.startsWith("#I ")) {
      out.info.push(line.slice(3));
      if (line === "#I done") out.complete = !out.lostStart;
    } else if ((m = /^#P (\S+) (\d+) (\d+)$/.exec(line))) {
      const n = Number(m[2]), ms = Number(m[3]);
      out.order.push(m[1]!);
      if (n <= 0 || ms < MIN_LOOP_MS) out.rejected.push(`${m[1]} n=${n} ms=${ms}`);
      else out.loops.push({ name: m[1]!, n, ms, usPerUnit: (ms * 1000) / n });
    } else if ((m = /^#Q (\S+) ?(.*)$/.exec(line))) (out.once[m[1]!] ??= []).push(m[2]!);
    else if ((m = /^#A (\S+) ?(.*)$/.exec(line))) (out.async[m[1]!] ??= []).push(m[2]!);
    else if ((m = /^#C (\S+)/.exec(line))) out.cards.push(m[1]!);
    else if ((m = /^#S (\S+) SKIP/.exec(line))) {
      out.skipped.push(m[1]!);
      if (LOOPS.some((l) => l.name === m![1])) out.order.push(m[1]!);
    }
  }
  // Earlier complete runs of the same build on the same firmware: take each loop's fastest run.
  // Anything else the watch does during a loop (GC, sync, notifications)
  // only adds time, so the minimum is the best estimate of the code's cost.
  const build = runs.length > 1 ? buildOf(runs[runs.length - 1]!) : undefined;
  if (build && out.complete) {
    // Every usable row from every complete run of this build: a loop too
    // short to time in the last run may still have a good row in an
    // earlier one.
    const all = new Map<string, LoopResult[]>(out.loops.map((l) => [l.name, [l]]));
    for (const [i, r] of runs.entries()) {
      if (i === 0 || i === runs.length - 1 || buildOf(r) !== build || !sameFirmware(runFirmware[i], out.firmware) || !/^#I done\s*$/m.test(r)) continue;
      out.runs++;
      for (const raw of r.split("\n")) {
        const m = /^#P (\S+) (\d+) (\d+)$/.exec(raw.trim());
        if (!m || Number(m[2]) <= 0 || Number(m[3]) < MIN_LOOP_MS) continue;
        const row = { name: m[1]!, n: Number(m[2]), ms: Number(m[3]), usPerUnit: (Number(m[3]) * 1000) / Number(m[2]) };
        const rs = all.get(row.name);
        if (rs) rs.push(row);
        else all.set(row.name, [row]);
      }
    }
    if (out.runs > 1) {
      const order = [...new Set([...out.order, ...all.keys()])];
      out.loops = order.filter((name) => all.has(name)).map((name) => {
        const rs = all.get(name)!;
        const lo = rs.reduce((a, b) => (b.usPerUnit < a.usPerUnit ? b : a));
        const hi = Math.max(...rs.map((x) => x.usPerUnit));
        if (hi > lo.usPerUnit * 1.2) out.noisy.push({ name, spread: Math.round((hi / lo.usPerUnit) * 100) / 100 });
        return lo;
      });
      out.rejected = out.rejected.filter((r) => !all.has(r.split(" ")[0]!));
    }
  }
  return out;
}

// key=value pairs from a #Q/#A line.
export function kv(line: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const m of line.matchAll(/(\w+)=(\S+)/g)) o[m[1]!] = m[2]!;
  return o;
}

export interface OpCounts {
  classes: Record<string, number>; // per unit
  strConcat: number;
  natives: number; // native calls other than getTimer, per unit
  callArgs?: number; // arguments passed to app (bytecode) functions, per unit
  scopeWalks?: number; // bare-name lookups that searched past self
  appModuleGets?: number; // findfield on an app module or globals
  pixels?: number;
  glyphPixels?: number; // pixels drawn per unit, as simulated on this device
  wideArith?: number; // Long/Double arithmetic ops, per unit
  getTimer: number;
}

// Non-negative least squares (Lawson-Hanson): min |Ax - b| with x >= 0.
// A tiny ridge keeps columns that always appear together (collinear in this
// data) from blowing up the inner solves; such columns share their total.
export function nnls(A: number[][], b: number[]): number[] {
  const n = A[0]!.length, m = A.length;
  const AtA = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => A.reduce((s, r) => s + r[i]! * r[j]!, 0)));
  const Atb = Array.from({ length: n }, (_, i) => A.reduce((s, r, k) => s + r[i]! * b[k]!, 0));
  const ridge = 1e-9 * Math.max(1e-12, AtA.reduce((s, r, i) => s + r[i]!, 0) / n);
  const lsOn = (P: number[]): number[] => {
    const out = new Array(n).fill(0);
    if (!P.length) return out;
    const M = P.map((i) => P.map((j) => AtA[i]![j]! + (i === j ? ridge : 0)));
    const sol = solve(M, P.map((i) => Atb[i]!));
    P.forEach((i, k) => (out[i] = sol[k]!));
    return out;
  };
  const grad = (x: number[]) => Atb.map((v, i) => v - AtA[i]!.reduce((s, a2, j) => s + a2 * x[j]!, 0));
  let x = new Array(n).fill(0);
  const inP = new Array(n).fill(false);
  const tol = 1e-10 * Math.max(1, Math.abs(Atb.reduce((s, v) => Math.max(s, Math.abs(v)), 0)));
  for (let outer = 0; outer < 3 * n + 3; outer++) {
    const w = grad(x);
    let j = -1;
    for (let i = 0; i < n; i++) if (!inP[i] && w[i]! > tol && (j < 0 || w[i]! > w[j]!)) j = i;
    if (j < 0) break;
    inP[j] = true;
    for (let inner = 0; inner < 3 * n + 3; inner++) {
      const P = [...Array(n).keys()].filter((i) => inP[i]);
      const z = lsOn(P);
      if (P.every((i) => z[i]! > 0)) { x = z; break; }
      let alpha = Infinity;
      for (const i of P) if (z[i]! <= 0) alpha = Math.min(alpha, x[i]! / (x[i]! - z[i]!));
      if (!Number.isFinite(alpha)) alpha = 0;
      x = x.map((xi, i) => xi + alpha * (z[i]! - xi));
      for (const i of P) if (x[i]! <= 1e-12) { inP[i] = false; x[i] = 0; }
    }
  }
  void m;
  return x.map((v) => Math.max(0, v));
}

export function solve(M: number[][], v: number[]): number[] {
  const n = v.length;
  const a = M.map((r, i) => [...r, v[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[p]![c]!)) p = r;
    [a[c], a[p]] = [a[p]!, a[c]!];
    const d = a[c]![c]! || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r]![c]! / d;
      for (let k = c; k <= n; k++) a[r]![k]! -= f * a[c]![k]!;
    }
  }
  return a.map((r, i) => r[n]! / (r[i]! || 1e-12));
}

const round = (x: number) => Math.round(x * 100) / 100;
const round4 = (x: number) => Math.round(x * 10000) / 10000;

// Bytecode tests whose loop body calls no native (besides the loop's own
// getTimer): these pin the opcode-class costs.
// Tests dominated by one native's own cost are fitted as that native below.
const OWN_NATIVE: Record<string, string> = { "bc.strFormat": "Number.format", "bc.methodInvoke": "Method.invoke", "bc.arraySize": "Array.size" };
const PURE = LOOPS.filter((t) => t.kind === "bytecode" && !OWN_NATIVE[t.name]).map((t) => t.name);

export interface Fit {
  costs: Record<string, Cost>;
  report: string[];
  facts: Record<string, unknown>;
}

// Hat-function weights for x over knots (a piecewise-linear curve from
// (0, 0) through one unknown per knot, flat past the last): the columns that
// let nnls fit a cost curve.
function hat(knots: number[], x: number): number[] {
  const w = knots.map(() => 0);
  let k0 = 0;
  for (let i = 0; i < knots.length; i++) {
    const k = knots[i]!;
    if (x <= k) {
      const f = (x - k0) / Math.max(1, k - k0);
      w[i] = f;
      if (i > 0) w[i - 1] = 1 - f;
      return w;
    }
    k0 = k;
  }
  w[knots.length - 1] = 1;
  return w;
}

type SetCost = (key: string, us: number | undefined, extra?: Partial<Cost>, why?: string, allowNegative?: boolean) => void;

interface FitContext {
  log: ProbeLog;
  by: Map<string, LoopResult>;
  counts: Map<string, OpCounts>;
  costs: Record<string, Cost>;
  report: string[];
  facts: Record<string, unknown>;
  set: SetCost;
}

function fitOpcodeClasses({ by, counts, costs, report, set }: FitContext) {
  const rows: number[][] = [], rhs: number[] = [], names: string[] = [];
  for (const name of PURE) {
    const r = by.get(name), c = counts.get(name);
    if (!r || !c) continue;
    rows.push([...OP_CLASSES.map((k) => c.classes[k] ?? 0), c.getTimer, c.strConcat, c.natives, c.callArgs ?? 0, c.wideArith ?? 0, c.scopeWalks ?? 0, c.appModuleGets ?? 0]);
    rhs.push(r.usPerUnit);
    names.push(name);
  }
  if (rows.length >= 10) {
    // Weight rows by 1/measured so every test counts by relative error.
    const x = nnls(rows.map((r, i) => r.map((v) => v / rhs[i]!)), rhs.map(() => 1));
    // A column needs a few rows that use it, or its coefficient is just
    // whatever NNLS left behind (often 0): keep the old value then.
    const support = (j: number) => rows.some((r) => r[j]! > 0);
    OP_CLASSES.forEach((k, i) => support(i) && set(`op.${k}`, x[i], {}, `µs per ${k} opcode, fit over ${rows.length} bytecode tests`));
    const K = OP_CLASSES.length;
    if (support(K)) set("System.getTimer", x[K]);
    if (support(K + 1)) set("op.strConcat", x[K + 1], {}, "extra µs per string concatenation");
    if (support(K + 2)) set("nativeCall", x[K + 2], {}, "µs per native call with no cost of its own (Number.abs, Math.sqrt, Array.size...)");
    if (support(K + 3)) set("op.callArg", x[K + 3], {}, "extra µs per argument passed to an app function");
    if (support(K + 4)) set("op.wideArith", x[K + 4], {}, "extra µs per Long/Double arithmetic op");
    if (support(K + 5)) set("op.scopeWalk", x[K + 5], {}, "extra µs per bare name found past self (in a module or globals)");
    if (support(K + 6)) set("op.appModule", x[K + 6], {}, "extra µs per findfield on an app module or globals ($.x, PM.v)");
    if (!costs["op.arrayInit"] && costs["op.array"]) set("op.arrayInit", costs["op.array"].us, {}, "not measured: same as op.array");
    const pred = rows.map((r) => r.reduce((s, v, i) => s + v * x[i]!, 0));
    rows.forEach((_, i) => {
      const e = (pred[i]! - rhs[i]!) / rhs[i]!;
      report.push(`${names[i]!.padEnd(30)} watch ${rhs[i]!.toFixed(2).padStart(8)} µs/unit  fit ${pred[i]!.toFixed(2).padStart(8)}  ${e >= 0 ? "+" : ""}${Math.round(e * 100)}%`);
    });
  }
}

export function fitAudioWarmth(async: Record<string, string[]>, costs: Record<string, Cost>, facts: Record<string, unknown>, report: string[]) {
  const a = (name: string) => (async[name] ?? []).map(kv);
  const cold = a("audioCold")[0];
  const firstUs = costs["Audio.play.first"]?.us, playUs = costs["Audio.play"]?.us;
  if (cold?.gaps && firstUs && playUs) {
    const plays = cold.gaps.split(",").filter(Boolean).map((p) => p.split(":").map(Number) as [number, number]);
    const isCold = ([, ms]: [number, number]) => ms * 1000 > (firstUs + playUs) / 2;
    const warmMax = Math.max(...plays.filter((p) => !isCold(p)).map(([gap]) => gap));
    const coldMin = Math.min(...plays.filter(isCold).map(([gap]) => gap));
    const what = `MJ Audio audioCold (gap:play ms) ${cold.gaps}`;
    if (warmMax < coldMin) {
      facts.audioColdAfterMs = Math.round((warmMax + coldMin) / 2);
      facts.audioColdAfterMsFrom = `${what}: warm after up to ${warmMax} ms of silence, cold from ${coldMin} ms`;
    } else report.push(`audioCold: warm and cold silences overlap (${what}); facts.audioColdAfterMs kept`);
  }
  for (const k of ["audioOpus", "audioOpusMusic"]) if (async[k]?.length) facts[k] = async[k];
  fitWarmPlays(async, costs, facts, report);
  const replays = a("audioReplay").filter((r) => r.state === "1");
  if (replays.length) {
    const what = `MJ Audio audioReplay: ${(async.audioReplay ?? []).join("; ")}`;
    facts.audioPositionReadsZero = replays.every((r) => r.pos1500 === "0");
    facts.audioPositionReadsZeroFrom = what;
    facts.audioReplayStops = replays.every((r) => r.state200 === "0");
    facts.audioReplayStopsFrom = what;
  }
  const warmOf = (f: RegExp) => (async.audioOpus ?? []).filter((l) => f.test(/f=(\S+)/.exec(l)?.[1] ?? "")).flatMap((l) => [...l.matchAll(/ warm=(\d+)/g)].map((m) => Number(m[1])));
  const wavWarm = warmOf(/^wav$/), opusWarm = warmOf(/^opus/);
  if (wavWarm.length && opusWarm.length) {
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    // Both measured soon after a clip ended: mj adds this to that warm play's price.
    costs["Audio.play.opus"] = { us: Math.round((mean(opusWarm) - mean(wavWarm)) * 1000), source: "watch", note: `MJ Audio audioOpus: warm plays, Opus ${opusWarm.join("/")} ms against WAV ${wavWarm.join("/")}` } as Cost;
  }
}

// A warm play's cost by what came before it: another clip playing (a cut-in),
// a short silence (Audio.play.soon, up to facts.audioSoonUpToMs), or a longer
// one (Audio.play). From MJ Audio's audioWarm sweep, or before it ran from
// audioOpus's WAV plays about 200 ms after the clip ended and audioMusic's cut-in.
function fitWarmPlays(async: Record<string, string[]>, costs: Record<string, Cost>, facts: Record<string, unknown>, report: string[]) {
  const playUs = costs["Audio.play"]?.us;
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const sweep = (async.audioWarm ?? []).map(kv).flatMap((r) => (r.plays ?? "").split(",").filter(Boolean));
  let cuts: number[], gaps: [number, number][], what: string;
  if (sweep.length) {
    cuts = sweep.filter((p) => p.startsWith("cut:")).map((p) => Number(p.slice(4)));
    gaps = sweep.filter((p) => !p.startsWith("cut:")).map((p) => p.split(":").map(Number) as [number, number]);
    what = `MJ Audio audioWarm (silence:play ms) ${(async.audioWarm ?? []).join("; ")}`;
  } else {
    const wav = (async.audioOpus ?? []).map(kv).find((r) => r.f === "wav");
    const states = [...((async.audioOpus ?? []).find((l) => /f=wav /.test(l)) ?? "").matchAll(/(\d+):([01])/g)].map((m) => [Number(m[1]), m[2]] as const);
    const silences = states.flatMap(([t, s], i) => (s === "0" && states[i + 1]?.[1] === "1" ? [states[i + 1]![0] - t] : []));
    const warm = [...((async.audioOpus ?? []).find((l) => /f=wav /.test(l)) ?? "").matchAll(/ warm=(\d+)/g)].map((m) => Number(m[1]));
    const music = (async.audioMusic ?? []).map(kv)[0];
    cuts = [wav?.cutIn, music?.cutIn].filter((x) => x !== undefined).map(Number);
    gaps = warm.length && silences.length === warm.length ? warm.map((ms, i) => [silences[i]!, ms]) : [];
    what = `MJ Audio audioOpus WAV warm plays (silence:play ms, silence from the state changes) ${gaps.map(([g, m]) => `${g}:${m}`).join(",")}, cut-ins ${cuts.join("/")} ms`;
  }
  if (cuts.length) costs["Audio.play.cutIn"] = { us: Math.round(mean(cuts) * 1000), source: "watch", note: what } as Cost;
  if (!gaps.length || !playUs) return;
  // Plays nearer this test's fastest than Audio.play count as fast.
  const fast = gaps.filter(([, ms]) => ms * 1000 < (Math.min(...gaps.map(([, m]) => m)) * 1000 + playUs) / 2);
  const slow = gaps.filter((g) => !fast.includes(g));
  if (!fast.length) return;
  const fastMax = Math.max(...fast.map(([g]) => g)), slowMin = slow.length ? Math.min(...slow.map(([g]) => g)) : Infinity;
  if (fastMax >= slowMin) {
    report.push(`warm plays: fast and slow silences overlap (${what}); Audio.play.soon kept`);
    return;
  }
  costs["Audio.play.soon"] = { us: Math.round(mean(fast.map(([, ms]) => ms)) * 1000), source: "watch", note: what } as Cost;
  facts.audioSoonUpToMs = Number.isFinite(slowMin) ? Math.round((fastMax + slowMin) / 2) : fastMax;
  facts.audioSoonUpToMsFrom = `${what}: fast after up to ${fastMax} ms of silence${Number.isFinite(slowMin) ? `, Audio.play from ${slowMin} ms` : " (nothing longer measured)"}`;
}

function fitOnceAndAsync({ log, costs, facts, set, report }: FitContext) {
  const q = (name: string) => (log.once[name] ?? []).map(kv);
  const a = (name: string) => (log.async[name] ?? []).map(kv);
  const [tones, backToBack, profile] = q("tones");
  if (tones?.each) {
    const ms = (s?: string) => (s ?? "").split(",").filter(Boolean).map(Number);
    const each = ms(tones.each);
    const what = `tones key/start/loud/success ${each.join("/")} ms, back to back ${backToBack?.backToBack ?? "?"}, profile ${profile?.profile3 ?? "?"}/${profile?.again ?? "?"}`;
    // With the tones setting on, the watch blocks while it starts the sound,
    // and the run's first tone longest (probe build f51d88cf3d); with it off
    // every call is short. Each run measures only the setting it ran with.
    if (q("device")[0]?.tones === "true") {
      set("Attention.playTone.audibleFirst", each[0]! * 1000, {}, what);
      set("Attention.playTone.audible", Math.max(...each.slice(1), ...ms(backToBack?.backToBack)) * 1000, {}, what);
      if (profile?.profile3) set("Attention.playTone.audibleProfile", Math.max(Number(profile.profile3), Number(profile.again ?? 0)) * 1000, {}, what);
    } else set("Attention.playTone", Math.max(...each) * 1000, {}, what);
    facts.tonesBackToBack = backToBack?.backToBack;
  }
  const au = a("audioEffect")[0];
  const mu = a("audioMusic")[0];
  // The probe's first Audio.play is audioEffect: it includes starting the
  // audio system. audioMusic's plays come later and are the warm cost.
  if (au?.play) set("Audio.play.first", Number(au.play) * 1000, {}, `first play in the app (load ${au.load} ms)`);
  if (mu?.play) set("Audio.play", Math.max(Number(mu.play), Number(mu.cutIn ?? mu.play)) * 1000, {}, `later plays: ${mu.play} ms, cut-in ${mu.cutIn} ms`);
  else if (au?.play) set("Audio.play", Number(au.play) * 1000, {}, `load ${au.load} ms`);
  const sf = a("sensorListenerFast")[0];
  if (sf) facts.listenerPeriod0Delivers = Number(sf.callbacks ?? 0) > 0;
  if (mu?.silent && mu.playing) {
    const ratio = Number(mu.playing) / Number(mu.silent);
    set("musicPlaying", 0, { note: `bytecode ${ratio.toFixed(2)}x slower while music played (silent ${mu.silent} µs/op, playing ${mu.playing})` } as Partial<Cost>);
    facts.musicSlowdown = round(ratio);
    if (mu.resume3000) set("Audio.playMidFile", Number(mu.resume3000) * 1000);
  }
  const ps = a("playSlowdown")[0];
  if (ps?.bcUsPerAdd && ps.aaQuadUs) {
    const [silent, hush, after, music] = ps.bcUsPerAdd.split(",").map(Number) as [number, number, number, number];
    const d = ps.aaQuadUs.split(",").map(Number) as [number, number, number, number];
    const ratio = (hush + music) / (silent + after);
    if (Number.isFinite(ratio) && ratio > 0) {
      facts.musicSlowdown = round(ratio);
      facts.playSlowdownDraw = round((d[1] + d[3]) / (d[0] + d[2]));
      set("musicPlaying", 0, { note: `bytecode ${ratio.toFixed(3)}x slower while a clip played (playSlowdown: silent ${silent}/${after}, silent WAV ${hush}, music ${music} µs per add); an anti-aliased quad ${facts.playSlowdownDraw}x` } as Partial<Cost>);
    }
  }
  fitAudioWarmth(log.async, costs, facts, report);
  const ch = a("chainedFrames")[0];
  if (ch?.mean) {
    set("framePresent", Number(ch.mean) * 1000 - (costs["Dc.clear"]?.us ?? 400), {}, `chained near-empty frames every ${ch.mean} ms`);
    facts.chainedFrameMs = Number(ch.mean);
  }
  const t50 = a("timer50")[0], t10 = a("timer10")[0];
  if (t50?.mean) facts.timer50 = t50;
  if (t10?.mean) facts.timer10 = t10;
  if (t10?.mean) facts.minTimerMs = Math.round(Number(t10.mean));
  facts.timerUnderLoad = a("timerUnderLoad")[0];
  facts.updateLatency = log.async.updateLatency?.[0];
  facts.sensorListener = log.async.sensorListener?.[0];
  facts.sensorListenerFast = log.async.sensorListenerFast?.[0];
  facts.sensorListenerTwice = log.async.sensorListenerTwice?.[0];
  facts.fonts = log.once.font;
  facts.memory = log.once.memory;
  facts.timerResolution = log.once.timerResolution?.[0];
  facts.sensors = log.once.sensors;
  facts.storage = log.once.storage;
  facts.lang = log.once.lang?.[0];
  facts.device = log.once.device;
  facts.has = log.once.has;
  facts.vibrate = log.once.vibrate?.[0];
  facts.crashed = log.crashed;
}

function jpegCurve(log: ProbeLog, screenPx: number | undefined): Cost["curve"] {
  const rows = (log.async.frameBank ?? []).map(kv).filter(r => r.format === "jpg");
  if (!log.complete || rows.length !== 3) return;
  function median(ms: string | undefined) {
    const fields = ms?.split(",");
    if (fields?.length !== FRAME_COUNT || !fields.every(v => /^\d+$/.test(v))) return NaN;
    return fields.map(Number).sort((a, b) => a - b)[Math.floor(FRAME_COUNT / 2)]!;
  }
  const curve: [number, number][] = [];
  for (const row of rows) {
    const pixels = Number(row.pixels);
    const delta = median(row.first) - median(row.repeat);
    if (!Number.isSafeInteger(pixels) || pixels <= (curve.at(-1)?.[0] ?? 0) || !Number.isSafeInteger(delta)) return;
    curve.push([pixels, 1000 * Math.max(0, delta)]);
  }
  if (screenPx !== undefined && curve.at(-1)![0] !== screenPx) return;
  return curve;
}

const BUFFER_SIDE = 233;
const side = (n: number) => Math.round(n * 0.7) + 1;
const SHAPES_INTO_BUFFER: Record<string, { test: string; w: number; h: number; vertices?: number }[]> = {
  "Dc.fillRectangle": [2, 32, 200].flatMap((w) => [1, 32, 200].map((h) => ({ test: `Buf.rect.w${w}h${h}`, w, h }))),
  "Dc.fillCircle": [8, 32, 100].map((r) => ({ test: `Buf.circle.fill.r${r}`, w: 2 * r + 1, h: 2 * r + 1 })),
  "Dc.drawLine": [8, 200].flatMap((n) => [{ test: `Buf.line.h${n}`, w: n + 1, h: 1 }, { test: `Buf.line.v${n}`, w: 1, h: n + 1 }, { test: `Buf.line.d${n}`, w: side(n), h: side(n) }]),
  "Dc.fillPolygon": [
    ...[2, 8, 32, 96, 200].flatMap((w) => [1, 3, 10, 40, 120].map((h) => ({ test: `Buf.poly.w${w}h${h}`, w, h, vertices: 4 }))),
    ...[32, 200].flatMap((w) => [1, 3, 10, 40].map((h) => ({ test: `Buf.poly.slant.w${w}h${h}`, w, h: h + Math.round(w / 3), vertices: 4 }))),
    ...[3, 5, 8, 12].map((vertices) => ({ test: `Buf.poly.v${vertices}`, w: 60, h: 58, vertices })),
  ],
};

export function fitCosts(log: ProbeLog, counts: Map<string, OpCounts>, opts: { screen?: { width: number; height: number }; device?: string } = {}): Fit {
  const screenPixels = opts.screen && opts.screen.width * opts.screen.height;
  const by = new Map(log.loops.map((r) => [r.name, r]));
  const costs: Record<string, Cost> = {};
  const report: string[] = [];
  const facts: Record<string, unknown> = {};
  const note = `${opts.device ?? "fenix 9 Pro"} probe ${new Date().toISOString().slice(0, 10)}`;
  const set = (key: string, us: number | undefined, extra: Partial<Cost> = {}, why = "", allowNegative = false) => {
    if (us === undefined || !Number.isFinite(us)) return;
    // Fresh entry: no per-pixel/per-vertex terms inherited from estimates.
    // Adjustments (".aa") may be negative; the simulator clamps each call's
    // total at zero.
    costs[key] = { us: round(allowNegative ? us : Math.max(0, us)), ...extra, source: "watch", note: why ? `${why}; ${note}` : note } as Cost;
  };

  const fit: FitContext = { log, by, counts, costs, report, facts, set };
  fitOpcodeClasses(fit);
  const support0 = (cls: string) => PURE.some((n) => by.has(n) && (counts.get(n)?.classes[cls] ?? 0) > 0);
  const opUs = (c: OpCounts) =>
    OP_CLASSES.reduce((s, k) => s + (c.classes[k] ?? 0) * (costs[`op.${k}`]?.us ?? 1.4), 0) +
    c.getTimer * (costs["System.getTimer"]?.us ?? 0) +
    c.strConcat * (costs["op.strConcat"]?.us ?? 0) +
    c.natives * (costs.nativeCall?.us ?? 0) +
    (c.callArgs ?? 0) * (costs["op.callArg"]?.us ?? 0) +
    (c.wideArith ?? 0) * (costs["op.wideArith"]?.us ?? 0) +
    (c.scopeWalks ?? 0) * (costs["op.scopeWalk"]?.us ?? 0) +
    (c.appModuleGets ?? 0) * (costs["op.appModule"]?.us ?? 0);

  // Method lookups on a Number etc.: until a bytecode test covers them, the
  // 20th vs the 1st case of a 20-case switch (each case is k.equals(x)).
  if (!support0("primMethod")) {
    const hi = by.get("dispatch.switchLast"), lo = by.get("dispatch.switchFirst");
    const ch = counts.get("dispatch.switchLast"), cl = counts.get("dispatch.switchFirst");
    if (hi && lo && ch && cl) {
      const n = (ch.classes.primMethod ?? 0) - (cl.classes.primMethod ?? 0);
      const rest = (c: OpCounts) => opUs({ ...c, classes: { ...c.classes, primMethod: 0 } });
      if (n > 0) set("op.primMethod", (hi.usPerUnit - lo.usPerUnit - (rest(ch) - rest(cl))) / n, {}, `µs per getfieldk on a Number, Float, Long, Char or Boolean (each switch case's k.equals(x)): switch to the 20th case ${hi.usPerUnit.toFixed(1)} µs, to the 1st ${lo.usPerUnit.toFixed(1)} µs`);
    }
  }

  // Constant array literals: until a bytecode test covers them, the same
  // quad drawn from inline literals vs a prebuilt array prices them (the
  // draw call is identical, so the difference is building the points).
  if (!support0("constArray")) {
    const lit = by.get("Dc.fillPolygon.v4terrain"), pre = by.get("Dc.fillPolygon.prebuilt");
    const cl = counts.get("Dc.fillPolygon.v4terrain"), cp = counts.get("Dc.fillPolygon.prebuilt");
    const n = (cl?.classes.constArray ?? 0) - (cp?.classes.constArray ?? 0);
    if (lit && pre && cl && cp && n > 0) {
      const without = (c: OpCounts) => opUs({ ...c, classes: { ...c.classes, constArray: 0 } });
      set("op.constArray", (lit.usPerUnit - pre.usPerUnit - (without(cl) - without(cp))) / n, {}, `from a quad with inline points vs prebuilt (${lit.usPerUnit.toFixed(0)} vs ${pre.usPerUnit.toFixed(0)} µs)`);
    } else if (costs["op.alloc"]) set("op.constArray", costs["op.alloc"].us, {}, "not measured: same as op.alloc");
  }

  const nat = (name: string): number | undefined => {
    const r = by.get(name), c = counts.get(name);
    if (!r) return undefined;
    // Native calls in a draw test are the draw call itself: don't also
    // charge the generic native-call cost for them.
    const bytecodeShare = c ? opUs({ ...c, natives: 0 }) : 0;
    return Math.max(0, r.usPerUnit - bytecodeShare);
  };
  // MJ_FIT_NAT=<regex> prints the native part of matching tests (for model work).
  if (process.env.MJ_FIT_NAT) {
    const re = new RegExp(process.env.MJ_FIT_NAT);
    for (const n of by.keys()) if (re.test(n)) console.error(`nat ${n.padEnd(36)} ${nat(n)?.toFixed(1).padStart(8)} µs  px ${counts.get(n)?.pixels ?? "-"}`);
  }
  const px = (test: string, fallback: number) => {
    const p = counts.get(test)?.pixels;
    return p && p > 0 ? p : fallback;
  };
  const diff = (a: string, b: string) => {
    const x = nat(a), y = nat(b);
    return x !== undefined && y !== undefined ? x - y : undefined;
  };
  const simple: [string, string][] = [
    ["Dc.setColor", "Dc.setColor"], ["Dc.setFill", "Dc.setFill"], ["Dc.setPenWidth", "Dc.setPenWidth"], ["Dc.setClip", "Dc.setClip"],
    // A loop of big shapes times the GPU (Gpu.*), so these are the smallest of each.
    ["Dc.drawRectangle", "Dc.rect.draw.w32h8"], ["Dc.fillRoundedRectangle", "Dc.roundRect.fill.w32h8"], ["Dc.drawRoundedRectangle", "Dc.roundRect.draw.w32h8"],
    ["Dc.fillEllipse", "Dc.ellipse.fill.a8b8"], ["Dc.drawEllipse", "Dc.ellipse.draw.a16b4"], ["Dc.drawCircle", "Dc.circle.draw.r8"], ["Dc.drawArc", "Dc.arc.r32span45"],
    ["Dc.drawLine", "Dc.line.h8"], ["Dc.clear", "Dc.clear.clip16"], ["Dc.drawPoint", "Dc.drawPoint"], ["Dc.getTextWidthInPixels", "Dc.getTextWidthInPixels"], ["Dc.getTextDimensions", "Dc.getTextDimensions"], ["Dc.getFontHeight", "Dc.getFontHeight"],
    ["Dc.drawBitmap.resource", "Dc.drawBitmap.res32"], ["Graphics.createBufferedBitmap", "Graphics.createBufferedBitmap"],
    ["Graphics.createColor", "Graphics.createColor"], ["Graphics.getVectorFont", "Graphics.getVectorFont"], ["Graphics.fitTextToArea", "Graphics.fitTextToArea"], ["AffineTransform.op", "AffineTransform.rotate"], ["AffineTransform.new", "AffineTransform.new"],
    ["BufferedBitmap.getDc", "Buf.getDc"], ["Sensor.getInfo", "Sensor.getInfo"], ["Sensor.getInfo.noAccel", "Activity.getActivityInfo"],
    ["System.getClockTime", "System.getClockTime"], ["System.getSystemStats", "System.getSystemStats"], ["System.getDeviceSettings", "System.getDeviceSettings"],
    ["Time.now", "Time.now"], ["Storage.getValue", "Storage.getValue"], ["Storage.setValue", "Storage.setValue"], ["WatchUi.loadResource", "WatchUi.loadResource"],
    ["WatchUi.requestUpdate", "WatchUi.requestUpdate"], ["System.println", "System.println"],
  ];
  for (const [key, test] of simple) set(key, nat(test));
  for (const [test, key] of Object.entries(OWN_NATIVE)) set(key, nat(test), {}, `from ${test}`);
  for (const [keys, small, big] of [
    [["Cryptography.Hash.update"], "crypto.sha256_1k", "crypto.sha256_8k"],
    [["Cryptography.HashBasedMessageAuthenticationCode.update"], "crypto.hmac_1k", "crypto.hmac_8k"],
    [["Cryptography.Cipher.encrypt", "Cryptography.Cipher.decrypt"], "crypto.aes_1k", "crypto.aes_8k"],
  ] as const) {
    const a = nat(small), b = nat(big);
    if (a === undefined || b === undefined) continue;
    const perByte = Math.max(0, (b - a) / 7168);
    for (const key of keys) set(key, a - perByte * 1024, { perByte: round4(perByte) }, `${small} ${a.toFixed(0)} µs, ${big} ${b.toFixed(0)} µs`);
  }
  {
    const a = nat("math.fir8_64"), b = nat("math.fir8_256");
    if (a !== undefined && b !== undefined) {
      const perTap = Math.max(0, (b - a) / (192 * 8));
      set("Math.Filter.tap", perTap, {}, `math.fir8_64 ${a.toFixed(0)} µs, math.fir8_256 ${b.toFixed(0)} µs`);
      set("Math.Filter.apply", a - perTap * 64 * 8, {}, `math.fir8_64 ${a.toFixed(0)} µs less 512 taps`);
      const iir = nat("math.iir3_64"), iirTaps = 64 * 5;
      if (iir !== undefined) set("Math.IirFilter.tap", (iir - a + perTap * 64 * 8) / iirTaps, {}, `math.iir3_64 ${iir.toFixed(0)} µs over ${iirTaps} taps`);
    }
  }
  set("FirFilter.initialize", nat("math.firNew3"), {}, "from math.firNew3");
  {
    // sortGrid: each packed case less its keys case is the sort alone, the same
    // bytecode on both sides. Fit base + per-compare over n·log2(n) compares.
    const rows = (log.async.sortGrid ?? []).map((l) => /^(\w+)\.n(\d+)\.(\w+) n=(\d+) ms=(\d+)/.exec(l)).filter((m): m is RegExpExecArray => !!m && Number(m[4]) > 0);
    const usPerCall = (kind: string, n: number, order: string) => {
      const m = rows.find((r) => r[1] === kind && Number(r[2]) === n && r[3] === order);
      return m ? (Number(m[5]) * 1000 * n) / Number(m[4]) : undefined;
    };
    const pts = [8, 32, 128].flatMap((n) => {
      const packed = usPerCall("packed", n, "random"), keys = usPerCall("keys", n, "random");
      return packed === undefined || keys === undefined ? [] : [{ x: n * Math.log2(n), y: packed - keys }];
    });
    if (pts.length >= 2) {
      const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length, my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
      const slope = Math.max(0, pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / pts.reduce((a, p) => a + (p.x - mx) ** 2, 0));
      set("Array.sort", Math.max(0, my - slope * mx), {}, `sortGrid packed less keys, random order: ${pts.map((p) => `${Math.round(p.x)} compares ${p.y.toFixed(0)} µs`).join(", ")}`);
      set("Array.sort.compare", slope, {}, "sortGrid, per n·log2(n) compares");
      const cmp = usPerCall("comparator", 32, "random"), packed = usPerCall("packed", 32, "random");
      if (cmp !== undefined && packed !== undefined) set("Array.sort.callback", Math.max(0, (cmp - packed) / 160 + slope - 4 * (costs["op.simple"]?.us ?? 0)), {}, `sortGrid comparator.n32 ${cmp.toFixed(0)} µs against packed.n32 ${packed.toFixed(0)} µs, less compare()'s four bytecodes, which mj charges as code`);
    }
  }
  set("Cryptography.randomBytes", nat("crypto.random32"));
  set("Cryptography.KeyPair", nat("crypto.keypair256"));
  set("Cryptography.KeyAgreement.generateSecret", nat("crypto.ecdh256"));
  {
    const a = nat("scancode.qr150"), b = nat("scancode.qr300");
    if (a !== undefined && b !== undefined) {
      const perPixel = Math.max(0, (b - a) / (300 * 300 - 150 * 150));
      set("ScanCode.createQrCodeImage", a - perPixel * 150 * 150, { perPixel: round4(perPixel) }, `150 px ${a.toFixed(0)} µs, 300 px ${b.toFixed(0)} µs`);
    }
  }

  // Text: per call plus per glyph and per space, fit over FONT_SMALL. The font size barely matters.
  {
    const texts = [
      { test: "Dc.drawText.oneChar", glyphs: 1, spaces: 0 },
      { test: "Dc.drawText.twoChars", glyphs: 2, spaces: 0 },
      { test: "Dc.drawText.fiveChars", glyphs: 5, spaces: 0 },
      { test: "Dc.drawText.small", glyphs: 9, spaces: 1 },
      { test: "Dc.drawText.long", glyphs: 21, spaces: 4 },
      { test: "Dc.text.small.spaces30", glyphs: 2, spaces: 28 },
    ];
    const pts = texts.flatMap((p) => { const us = nat(p.test); return us === undefined ? [] : [{ ...p, us }]; });
    const timedSpaces = pts.some((p) => p.spaces > p.glyphs), lengths = new Set(pts.filter((p) => !p.spaces).map((p) => p.glyphs));
    if (timedSpaces && lengths.size >= 2) {
      const [base, perGlyph, perSpace] = nnls(pts.map((p) => [1 / p.us, p.glyphs / p.us, p.spaces / p.us]), pts.map(() => 1)) as [number, number, number];
      set("Dc.drawText", base, { perChar: round(perGlyph), perSpace: round(perSpace) }, `glyphs+spaces: ${pts.map((p) => `${p.glyphs}+${p.spaces} ${p.us.toFixed(0)} µs`).join(", ")}`);
    }
  }
  {
    const pts = [...by.keys()].flatMap((test) => {
      const digits = /^Dc\.drawText\.num\.\w+\.(\d)$/.exec(test)?.[1] ?? { "Dc.drawText.numberHot3": 3, "Dc.drawText.numberHot1111": 4 }[test];
      const us = digits && nat(test), glyphPixels = counts.get(test)?.glyphPixels;
      return us && glyphPixels ? [{ test, us, digits: Number(digits), glyphPixels }] : [];
    });
    if (NUMBER_FONTS.every((f) => NUMBER_TEXTS.every((t) => pts.some((p) => p.test === `Dc.drawText.num.${f}.${t.length}`)))) {
      const [base, perDigit, perGlyphPixel] = nnls(pts.map((p) => [1 / p.us, p.digits / p.us, p.glyphPixels / p.us]), pts.map(() => 1)) as [number, number, number];
      const off = pts.map((p) => Math.abs((base + perDigit * p.digits + perGlyphPixel * p.glyphPixels) / p.us - 1));
      set("Dc.drawText.number", base, { perChar: round(perDigit), perGlyphPixel: round4(perGlyphPixel) }, `the four number fonts, by digits and the pixels they cover: ${pts.length} texts of 1 to 6 digits, off by ${(100 * Math.max(...off)).toFixed(0)}% at most`);
    }
  }
  {
    const pts = [...by.keys()].flatMap((test) => {
      const [, shape, digits, filled] = /^Dc\.font\.Tiles\d+\.(row|col|grid)(\d+)(?:\.fill(\d+)\.clear)?$/.exec(test) ?? [];
      const us = shape && nat(test), side = Number(digits);
      if (!us) return [];
      const chars = shape === "grid" ? side * side : side;
      const glyphs = filled ? sparseGrid(side, Number(filled)).join("").replaceAll(" ", "").length : chars;
      return [{ us, glyphs, missing: chars - glyphs, lines: shape === "row" ? 1 : side }];
    });
    const rowLengths = new Set(pts.filter((p) => p.lines === 1).map((p) => p.glyphs));
    if (rowLengths.size >= 2 && pts.some((p) => p.lines > 1 && !p.missing) && pts.some((p) => p.missing)) {
      const [base, perGlyph, perLine, perMissing] = nnls(pts.map((p) => [1 / p.us, p.glyphs / p.us, (p.lines - 1) / p.us, p.missing / p.us]), pts.map(() => 1)) as [number, number, number, number];
      const off = pts.map((p) => Math.abs((base + perGlyph * p.glyphs + perLine * (p.lines - 1) + perMissing * p.missing) / p.us - 1));
      set("Dc.drawText.custom", base, { perChar: round(perGlyph), perMissingChar: round(perMissing) }, `a font from resources, whatever its glyph size: ${pts.length} rows, columns and grids of 8 and 16 px tiles, some mostly spaces the font lacks, off by ${(100 * Math.max(...off)).toFixed(0)}% at most`);
      set("Dc.drawText.custom.line", perLine, {}, "each further line in one call");
    }
  }
  const fills = [
    { key: "Dc.fillRectangle", small: "Dc.fillRectangle.small", big: "Dc.fillRectangle.half", smallPx: px("Dc.fillRectangle.small", 100), bigPx: px("Dc.fillRectangle.half", 108578) },
    { key: "Dc.fillCircle", small: "Dc.fillCircle.small", big: "Dc.fillCircle.big", smallPx: px("Dc.fillCircle.small", 314), bigPx: px("Dc.fillCircle.big", 125600) },
  ];
  for (const { key, small, big, smallPx, bigPx } of fills) {
    const vs = nat(small), vb = nat(big);
    if (vs !== undefined) set(key, vs - (vb !== undefined ? ((vb - vs) / (bigPx - smallPx)) * smallPx : 0), vb !== undefined ? { perPixel: round4(Math.max(0, (vb - vs) / (bigPx - smallPx))) } : {});
  }
  const p3 = nat("Dc.fillPolygon.v3small"), p16 = nat("Dc.fillPolygon.v16small"), p4m = nat("Dc.fillPolygon.v4mid"), p4b = nat("Dc.fillPolygon.v4big");
  // Polygons: per call + per vertex + a curve over pixels. Up to ~7k px a
  // 4-gon costs about the same (~540 µs); past that it grows ~0.03 µs/px,
  // then more slowly (probe 84637ceaeb: r40 to r230).
  const bigPolyPx = px("Dc.fillPolygon.v4big", 105800);
  const POLY_KNOTS = [1600, 3200, 7200, 12800, 20000, 28800, 51200, 105800].map((k) => Math.round((k * bigPolyPx) / 105800));
  if (p3 !== undefined && p16 !== undefined) {
    const polys: [string, number][] = [
      ["Dc.fillPolygon.v3small", 3], ["Dc.fillPolygon.v8small", 8], ["Dc.fillPolygon.v16small", 16], ["Dc.fillPolygon.v4smallAA", -1],
      ["Dc.fillPolygon.v4terrain", 4], ["Dc.fillPolygon.prebuilt", 4], ["Dc.fillPolygon.tri3mesh", 3], ["Dc.fillPolygon.v4r40", 4],
      ["Dc.fillPolygon.v4r60", 4], ["Dc.fillPolygon.v4mid", 4], ["Dc.fillPolygon.v4r100", 4], ["Dc.fillPolygon.v4r120", 4],
      ["Dc.fillPolygon.v4r160", 4], ["Dc.fillPolygon.v4big", 4],
    ];
    const pts = polys.filter(([t, v]) => v > 0 && nat(t) !== undefined);
    const A = pts.map(([t, v]) => [1, v, ...hat(POLY_KNOTS, px(t, 0))]);
    const y = pts.map(([t]) => nat(t)!);
    const x = nnls(A.map((r, i) => r.map((c) => c / Math.max(1, y[i]!))), y.map(() => 1));
    const curve = POLY_KNOTS.map((k, i) => [k, round(x[2 + i]!)] as [number, number]);
    set("Dc.fillPolygon", x[0]!, { perVertex: round(x[1]!), curve }, `${pts.length} polygons, 130 to ${bigPolyPx.toLocaleString("en-US")} px: ${curve.map(([k, v]) => `${k} px ${v} µs`).join(", ")} (4-gon r80 ${p4m?.toFixed(0)} µs, r230 ${p4b?.toFixed(0)} µs)`);
  }
  // Anti-aliasing, per shape: on the watch it is *cheaper* than plain for
  // polygons and arcs, dearer for small circles.
  const aaBig = diff("Dc.fillPolygon.v4bigAA", "Dc.fillPolygon.v4big");
  const pSmallAA = nat("Dc.fillPolygon.v4smallAA");
  const pc = costs["Dc.fillPolygon"];
  if (aaBig !== undefined) {
    const plainSmall = pc ? costOf(pc, { vertices: 4, pixels: 200 }) : undefined;
    const dSmall = pSmallAA !== undefined && plainSmall !== undefined ? pSmallAA - plainSmall : undefined;
    const bigPx = px("Dc.fillPolygon.v4bigAA", 105800), smallPx = px("Dc.fillPolygon.v4smallAA", 200);
    const perPx = dSmall !== undefined ? (aaBig - dSmall) / (bigPx - smallPx) : aaBig / bigPx;
    const perCall = dSmall !== undefined ? dSmall - perPx * 200 : 0;
    set("Dc.fillPolygon.aa", perCall, { perPixel: round4(perPx) }, `AA vs plain: small ${dSmall?.toFixed(0)} µs, big ${aaBig.toFixed(0)} µs`, true);
  }
  set("Dc.fillCircle.aa", diff("Dc.fillCircle.smallAA", "Dc.fillCircle.small"), {}, "AA small circle vs plain", true);
  set("Dc.aa", 0, {}, "shapes without their own AA measurement: no surcharge");
  // Clipped-away pixels still cost a little.
  const fr = costs["Dc.fillRectangle"], clippedRect = nat("Dc.fillRectangle.clipped");
  if (fr && clippedRect !== undefined) {
    const painted = fr.us + (fr.perPixel ?? 0) * 400;
    const screenPx = screenPixels ?? 217156;
    set("Dc.clipDiscard", 0, { perPixel: round4(Math.max(0, (clippedRect - painted) / (screenPx - 400))) }, `full-screen rect clipped to 20x20: ${clippedRect.toFixed(0)} µs`);
  }
  const alpha = diff("Dc.fillRectangle.alphaHalf", "Dc.fillRectangle.half");
  if (alpha !== undefined) set("Dc.alphaFill", 0, { perPixel: round4(alpha / px("Dc.fillRectangle.alphaHalf", 108578)) });
  // Drawing from a BufferedBitmap (drawBitmap, drawBitmap2, textures) costs
  // by the size of the whole source bitmap, not of what is drawn: a 64x64
  // buffer drawn fully off screen costs as much as on screen, busy and plain
  // content cost the same, and a 256x16 strip costs what a 64x64 does. It
  // steps up between 64x64 and 96x96 (~+120 µs) and barely grows after
  // (probes d5e58e5f60, 84637ceaeb). Fitted as a curve over source pixels,
  // jointly with per-call and per-drawn-pixel terms.
  const S16 = 256, SRC64 = 64 * 64, SRC156 = 156 * 156, S233 = 233 * 233, S256 = 256 * 256, STEXT = 400 * 46;
  const SRC_KNOTS = [1024, 4096, 9216, 16384, 24336, 32400, 54289, 65536];
  let srcCurve: [number, number][] = [];
  const srcCost = (n: number) => (srcCurve.length ? curveAt(srcCurve, n) : 0);
  {
    const atOp = costs["AffineTransform.op"]?.us ?? 0;
    const rows: { test: string; srcPx: number; drawBitmap2?: boolean; transform?: boolean; slice?: boolean; subtract?: number }[] = [
      { test: "Dc.drawBitmap.cut16", srcPx: S16 },
      { test: "Dc.drawBitmap.sq32", srcPx: 1024 },
      { test: "Dc.drawBitmap.buf64", srcPx: SRC64 },
      { test: "Dc.drawBitmap.offscreen", srcPx: SRC64 },
      { test: "Dc.drawBitmap.wide256x16", srcPx: SRC64 },
      { test: "Dc.drawBitmap.tall16x256", srcPx: SRC64 },
      { test: "Dc.drawBitmap.sq96", srcPx: 9216 },
      { test: "Dc.drawBitmap.sq128", srcPx: 16384 },
      { test: "Dc.drawBitmap.sq128busy", srcPx: 16384 },
      { test: "Dc.drawText.textCache", srcPx: STEXT },
      { test: "Dc.drawBitmap.buf156", srcPx: SRC156 },
      { test: "Dc.drawBitmap.sq180", srcPx: 32400 },
      { test: "Dc.drawBitmap.half233", srcPx: S233 },
      { test: "Dc.drawBitmap.half233off", srcPx: S233 },
      { test: "Dc.drawBitmap2.plain", srcPx: SRC64, drawBitmap2: true },
      { test: "Dc.drawBitmap2.rot", srcPx: SRC64, drawBitmap2: true, transform: true },
      { test: "Dc.drawBitmap2.sq128", srcPx: 16384, drawBitmap2: true },
      { test: "Dc.drawBitmap2.sq128slice", srcPx: 16384, drawBitmap2: true, slice: true },
      { test: "Dc.drawBitmap2.half233", srcPx: S233, drawBitmap2: true },
      { test: "Dc.drawBitmap2.upscale3", srcPx: SRC156, drawBitmap2: true, transform: true },
      { test: "Dc.drawBitmap2.upscale2", srcPx: S233, drawBitmap2: true, transform: true },
      { test: "Dc.drawBitmap2.sliceNoXform", srcPx: SRC156, drawBitmap2: true, slice: true },
      { test: "Dc.drawBitmap2.slice", srcPx: SRC156, drawBitmap2: true, transform: true, slice: true },
      { test: "Dc.drawBitmap2.sliceOpts", srcPx: SRC156, drawBitmap2: true, transform: true, slice: true },
      { test: "Dc.drawBitmap2.sheet256Slice", srcPx: S256, drawBitmap2: true, slice: true },
      { test: "Dc.drawBitmap2.rayColumn", srcPx: SRC64, drawBitmap2: true, transform: true, slice: true, subtract: atOp }, // plus a setToScale
    ];
    const pts = rows.filter((r) => nat(r.test) !== undefined);
    if (pts.length >= 12) {
      // columns: drawBitmap call, drawBitmap2 call, per 1000 px drawn (each),
      // :transform, source rectangle, then the source curve's knots.
      // Rows weighted by 1/y, so small draws count as much as big ones.
      const A = pts.map(({ test, srcPx, drawBitmap2, transform, slice }) => {
        const two = drawBitmap2 ? 1 : 0;
        return [1 - two, two, ((1 - two) * px(test, 0)) / 1000, (two * px(test, 0)) / 1000, transform ? 1 : 0, slice ? 1 : 0, ...hat(SRC_KNOTS, srcPx)];
      });
      const y = pts.map(({ test, subtract = 0 }) => nat(test)! - subtract);
      const x = nnls(A.map((r, i) => r.map((v) => v / Math.max(1, y[i]!))), y.map(() => 1));
      const [b1, b2, out1, out2, tf, sl] = x as [number, number, number, number, number, number];
      srcCurve = SRC_KNOTS.map((k, i) => [k, round(x[6 + i]!)] as [number, number]);
      const err = Math.sqrt(A.reduce((e, r, i) => e + (r.reduce((t, v, j) => t + v * x[j]!, 0) / y[i]! - 1) ** 2, 0) / A.length);
      set("Dc.drawBitmap", b1, { perPixel: round4(out1 / 1000) }, "BufferedBitmap source: per call + per pixel drawn");
      set("Dc.drawBitmap2", b2, { perPixel: round4(out2 / 1000) }, "BufferedBitmap source: per call + per pixel drawn");
      set("Dc.bitmapSource", 0, { curve: srcCurve }, `any draw from a BufferedBitmap (bitmap or texture), by pixels of the whole source: ${srcCurve.map(([k, v]) => `${k} px ${v} µs`).join(", ")} (${pts.length} tests, RMS ${(100 * err).toFixed(0)}%)`);
      set("Dc.drawBitmap2.transform", tf, {}, "extra per call with :transform");
      set("Dc.drawBitmap2.slice", sl, {}, "extra per call with :bitmapX/Y/Width/Height");
    }
  }
  // A BufferedBitmapReference drawn as is (not .get() first) costs far more.
  set("Dc.bitmapRef", diff("Dc.drawBitmap.bufRef", "Dc.drawBitmap.buf64"), {}, "drawing a BufferedBitmapReference instead of its BufferedBitmap (64x64)");
  // A paletted BufferedBitmap: per call + per pixel on top of a full-colour one.
  {
    const d64 = diff("Dc.drawBitmap.pal64", "Dc.drawBitmap.buf64"), d233 = diff("Dc.drawBitmap.pal233", "Dc.drawBitmap.half233");
    if (d64 !== undefined && d233 !== undefined) {
      const pp = Math.max(0, (d233 - d64) / (S233 - SRC64));
      set("Dc.drawBitmap.paletted", d64 - pp * SRC64, { perPixel: round4(pp) }, `paletted vs full-colour BufferedBitmap: 64x64 +${d64.toFixed(0)} µs, 233x233 +${d233.toFixed(0)} µs (palette size doesn't matter: 4 or 16 colours)`);
    }
  }
  set("Dc.drawBitmap2.bilinear", diff("Dc.drawBitmap2.rotBilinear", "Dc.drawBitmap2.rot"), {}, "extra per call with bilinear filter");
  set("Dc.drawBitmap2.tint", diff("Dc.drawBitmap2.tint", "Dc.drawBitmap2.plain"));
  set("Dc.drawBitmap2.blend", diff("Dc.drawBitmap2.additive", "Dc.drawBitmap2.plain"));
  // Resource source vs BufferedBitmap source (sliced, same 16x16 output).
  // The buffered reference pays for its 156x156 source; a resource pays its
  // own source cost instead, so add that back.
  const sliceRef = diff("Dc.drawBitmap2.resSlice", "Dc.drawBitmap2.sliceNoXform");
  const resSlice = sliceRef === undefined ? undefined : sliceRef + srcCost(SRC156);
  if (resSlice !== undefined) set("Dc.drawBitmap2.resource", resSlice, {}, `resource vs buffered source, 16x16 slice: ${resSlice.toFixed(0)} µs; full ${nat("Dc.drawBitmap2.res")?.toFixed(0)} µs, rotated ${nat("Dc.drawBitmap2.resRot")?.toFixed(0)} µs, sliced+rotated into a buffer ${nat("Buf.drawBitmap2.resSliceRot")?.toFixed(0)} µs`, true);
  // Resource drawBitmap: two sizes give per call + per pixel. Pixel counts
  // are what the simulator draws: the 32x32 sprite's opaque disc, and the
  // fully opaque 156x48 strip.
  const r32 = nat("Dc.drawBitmap.res32"), rWide = nat("Dc.drawBitmap.resWide");
  if (r32 !== undefined && rWide !== undefined) {
    const pp = Math.max(0, (rWide - r32) / (WIDE_PX - SPRITE_PX));
    set("Dc.drawBitmap.resource", r32 - pp * SPRITE_PX, { perPixel: round4(pp) }, `resource source: 32x32 ${r32.toFixed(0)} µs, 156x48 ${rWide.toFixed(0)} µs, 156x48 half clipped ${nat("Dc.drawBitmap.resWideHalf")?.toFixed(0)} µs`);
  }
  set("Dc.drawBitmap.offscreen", diff("Buf.drawBitmap.buf64", "Dc.drawBitmap.buf64"), {}, "extra per drawBitmap of a BufferedBitmap into a BufferedBitmap", true);
  const offR32 = diff("Buf.drawBitmap.res32", "Dc.drawBitmap.res32"), offWide = diff("Buf.drawBitmap.resWide", "Dc.drawBitmap.resWide");
  if (offR32 !== undefined && offWide !== undefined) {
    const pp = (offWide - offR32) / (WIDE_PX - SPRITE_PX);
    set("Dc.drawBitmap.resource.offscreen", offR32 - pp * SPRITE_PX, { perPixel: round4(pp) }, `extra into a BufferedBitmap: 32x32 ${offR32.toFixed(0)} µs, 156x48 ${offWide.toFixed(0)} µs`, true);
  }
  // drawBitmap2 resource surcharge per pixel: the 16x16 slice (144 opaque
  // px) and the whole 156x48 strip, each over a buffered drawBitmap2.
  // The surcharge grows with the whole source bitmap, not the slice: the
  // same 16x16 slice from a 144x16 sheet and from a 256x104 atlas.
  const atlasRef = diff("Dc.drawBitmap2.atlasSlice", "Dc.drawBitmap2.sliceNoXform");
  const atlasSlice = atlasRef === undefined ? undefined : atlasRef + srcCost(SRC156);
  const b2c = costs["Dc.drawBitmap2"], r2Wide = nat("Dc.drawBitmap2.resWide");
  if (resSlice !== undefined && atlasSlice !== undefined) {
    const pp = (atlasSlice - resSlice) / (ATLAS_SRC_PX - SHEET_SRC_PX);
    const wideNote = r2Wide !== undefined && b2c ? `; whole 156x48 ${(r2Wide - (b2c.us + (b2c.perPixel ?? 0) * WIDE_PX)).toFixed(0)} µs extra` : "";
    set("Dc.drawBitmap2.resource", resSlice - pp * SHEET_SRC_PX, { perPixel: round4(pp) }, `per source-bitmap pixel: 16x16 slice of a 144x16 sheet ${resSlice.toFixed(0)} µs, of a 256x104 atlas ${atlasSlice.toFixed(0)} µs extra${wideNote}`, true);
    const png = diff("Dc.drawBitmap2.atlasPngSlice", "Dc.drawBitmap2.atlasSlice");
    if (png !== undefined) set("Dc.drawBitmap2.png", 0, { perPixel: round4(Math.max(0, png) / ATLAS_SRC_PX) }, `PNG-packed source: 16x16 slice of a 256x104 atlas ${png.toFixed(0)} µs more than raw (drawBitmap of the whole PNG atlas: ${nat("Dc.drawBitmap.atlasPng")?.toFixed(0)} µs)`);
  } else if (resSlice !== undefined && r2Wide !== undefined && b2c) {
    const extraWide = r2Wide - (b2c.us + (b2c.perPixel ?? 0) * WIDE_PX);
    const pp = (extraWide - resSlice) / (WIDE_PX - SHEET_SRC_PX);
    set("Dc.drawBitmap2.resource", resSlice - pp * SHEET_SRC_PX, { perPixel: round4(pp) }, `per source-bitmap pixel: 16x16 slice ${resSlice.toFixed(0)} µs, 156x48 ${extraWide.toFixed(0)} µs extra`, true);
  }
  // Into a buffer, a resource source costs a flat amount more than a
  // buffered one (the same rotated 16x16 slice; a PNG atlas slice costs the
  // same), unlike on screen.
  const resOff = diff("Buf.drawBitmap2.resSliceRot", "Buf.drawBitmap2.bufSliceRot");
  // Whole resources (no source rectangle): flat + per pixel drawn, over a
  // buffered drawBitmap2 of the same size.
  // Per colour, not per pixel. A log from before setPalette256 can't tell, so it leaves the cost as it was.
  {
    const c4 = nat("BufferedBitmap.setPalette64"), c4big = nat("BufferedBitmap.setPalette233"), c256 = nat("BufferedBitmap.setPalette256");
    if (c4 !== undefined && c256 !== undefined) {
      const perColour = Math.max(0, (c256 - c4) / 252);
      set("BufferedBitmap.setPalette", c4 - perColour * 4, { perItem: round4(perColour) }, `4 colours ${c4.toFixed(0)} µs${c4big === undefined ? "" : ` at 64x64 and ${c4big.toFixed(0)} at 233x233`}, 256 colours ${c256.toFixed(0)} µs`);
    }
  }
  {
    // Each test also makes its empty list; 256 onto nothing, 16 onto nothing, and 32 lists of 8 one after another (3,968 elements held in all).
    const a16 = nat("Array.addAll16"), a256 = nat("Array.addAll256"), a8x32 = nat("Array.addAll8x32"), native = costs.nativeCall?.us;
    if (a16 !== undefined && a256 !== undefined && a8x32 !== undefined && native !== undefined) {
      const added = Math.max(0, (a256 - a16) / 240), fixed = Math.max(native, a16 - added * 16);
      set("Array.addAll", fixed, { perItem: round4(added) }, `16 Numbers ${a16.toFixed(0)} µs, 256 ${a256.toFixed(0)} µs`);
      set("Array.addAll.held", 0, { perItem: round4(Math.max(0, (a8x32 - 32 * fixed - 256 * added) / 3968)) }, `32 lists of 8 ${a8x32.toFixed(0)} µs: per element already in the list`);
    }
  }
  for (const call of ["Array.slice", "Array.reverse"]) {
    const extra = diff(`${call}256`, `${call}16`), fixed = costs.nativeCall?.us;
    if (extra !== undefined && fixed !== undefined) set(call, fixed, { perItem: round4(Math.max(0, extra / 240)) }, `256 Numbers ${extra.toFixed(0)} µs more than 16; the fixed part is nativeCall's`);
  }
  // The first draw of a resource decodes it: loadBig's one drawBitmap of a
  // freshly loaded 233x233 scene, over an ordinary resource drawBitmap.
  const SCENE_PX = 233 * 233;
  {
    const curve = jpegCurve(log, screenPixels);
    if (curve) set("Resource.decodeJpeg", 0, { curve }, `fresh opaque JPEGs at quarter, half and full size, median first draw minus warm draw over ${FRAME_COUNT} frames without music`);
    const lb = log.once["loadBig"]?.[0], dr = costs["Dc.drawBitmap.resource"];
    const ms = lb ? Number(kv(lb).draw) : NaN;
    if (Number.isFinite(ms) && dr) {
      const plain = dr.us + (dr.perPixel ?? 0) * SCENE_PX;
      set("Resource.decode", 0, { perPixel: round4(Math.max(0, (ms * 1000 - plain) / SCENE_PX)) }, `first draw of a resource bitmap: 233x233 took ${ms} ms (loadBig: ${lb})`);
    }
    // A resource loaded again (a new object) after another was loaded: its
    // first draw costs ~11 ms for 233x233, not a full decode (reload test).
    const rl = log.once["reload"]?.[0];
    const rms = rl ? Number(kv(rl).drawAfterOther) : NaN;
    if (Number.isFinite(rms) && dr) set("Resource.redecode", 0, { perPixel: round4(Math.max(0, (rms * 1000 - (dr.us + (dr.perPixel ?? 0) * SCENE_PX)) / SCENE_PX)) }, `first draw of a reloaded, already decoded 233x233 resource: ${rms} ms (${rl})`);
  }
  {
    const b2 = costs["Dc.drawBitmap2"];
    const tf = costs["Dc.drawBitmap2.transform"]?.us ?? 0;
    const decPP = costs["Resource.decode"]?.perPixel ?? 0;
    // [test, extra per unit to take out]: the scaled scene pays a transform,
    // and its one decode spread over the loop's draws
    const sceneN = by.get("Dc.drawBitmap2.sceneUp2")?.n ?? 0;
    const pts = ([["Dc.drawBitmap2.opaque32", 0], ["Dc.drawBitmap2.res", 0], ["Dc.drawBitmap2.resWide", 0], ["Dc.drawBitmap2.atlasWhole", 0], ["Dc.drawBitmap2.sceneUp2", tf + (sceneN ? (decPP * SCENE_PX) / sceneN : 0)]] as [string, number][])
      .map(([t, extra]) => [px(t, 0), nat(t) === undefined ? undefined : nat(t)! - extra] as const)
      .filter((p): p is readonly [number, number] => p[1] !== undefined && p[0] > 0);
    if (b2 && pts.length >= 3) {
      const ys = pts.map(([p, y]) => y - (b2.us + (b2.perPixel ?? 0) * p));
      const [a, k] = nnls(pts.map(([p], i) => [1 / Math.max(1, ys[i]!), p / 1000 / Math.max(1, ys[i]!)]), ys.map(() => 1)) as [number, number];
      set("Dc.drawBitmap2.resourceWhole", a, { perPixel: round4(k / 1000) }, `whole resource, no source rectangle: ${pts.map(([p, y]) => `${p} px ${y.toFixed(0)} µs`).join(", ")}`);
    }
  }
  set("Dc.drawBitmap2.resource.offscreen", resOff === undefined ? undefined : resOff + srcCost(SRC64), {}, `resource vs buffered source into a BufferedBitmap; PNG atlas slice into a buffer ${nat("Buf.drawBitmap2.atlasPngSlice")?.toFixed(0)} µs`);
  // Off-screen targets (BufferedBitmap Dc).
  // Buf.drawBitmap2.slice draws from the 64x64 buffer, Dc.drawBitmap2.slice from the 156x156 one.
  const off2 = diff("Buf.drawBitmap2.slice", "Dc.drawBitmap2.slice");
  set("Dc.drawBitmap2.offscreen", off2 === undefined ? undefined : off2 + srcCost(SRC156) - srcCost(SRC64), {}, "extra per drawBitmap2 into a BufferedBitmap");
  const ds = nat("Dc.drawScaledBitmap.3x");
  if (ds !== undefined) {
    set("Dc.drawScaledBitmap", ds - srcCost(SRC156), {}, "full-screen 3x upscale of a 156x156 BufferedBitmap, less its source cost");
    const dp = nat("Dc.drawScaledBitmap.pal233x2");
    // Paletted sources: 64x64 doubled costs about what a full-colour one
    // does, 233x233 to the full screen ~0.5 ms more: per source pixel.
    const p64 = diff("Dc.drawScaledBitmap.pal64x2", "Dc.drawScaledBitmap.buf64x2");
    if (dp !== undefined) {
      const big = dp - ds + srcCost(SRC156) - srcCost(S233);
      const pp = p64 !== undefined ? Math.max(0, (big - p64) / (S233 - SRC64)) : Math.max(0, big / S233);
      set("Dc.drawScaledBitmap.paletted", p64 !== undefined ? big - pp * S233 : 0, { perPixel: round4(pp) }, `paletted source, per source pixel: 233x233 to full screen ${dp.toFixed(0)} µs (full colour 156x156: ${ds.toFixed(0)}), 64x64 doubled ${p64?.toFixed(0)} µs vs full colour`, true);
    }
  }
  const copiesOver = (width: number, height = width, tileWidth = 64, tileHeight = tileWidth) => Math.ceil(width / tileWidth) * Math.ceil(height / tileHeight);
  let perTextureCopy: number | undefined;
  if (opts.screen) {
    const { width, height } = opts.screen;
    const fills = [
      ...[8, 32, 128].flatMap((tile) => [64, width].map((side) => ({ test: `Dc.pattern.tile${tile}.rect${side}`, tileWidth: tile, tileHeight: tile, w: side, h: Math.min(side, height) }))),
      ...[[1, 64], [64, 1]].map(([tileWidth, tileHeight]) => ({ test: `Dc.gradient.texture${tileWidth}x${tileHeight}`, tileWidth: tileWidth!, tileHeight: tileHeight!, w: width, h: height })),
    ];
    const pts = fills.flatMap(({ test, w, h, tileWidth, tileHeight }) => { const us = nat(test); return us ? [{ us, pixels: w * h, copies: copiesOver(w, h, tileWidth, tileHeight) }] : []; });
    if (pts.length === fills.length) perTextureCopy = round(nnls(pts.map((p) => [1 / p.us, p.pixels / p.us, p.copies / p.us]), pts.map(() => 1))[2]!);
  }
  const ts = nat("Dc.texture.small"), tq = nat("Dc.texture.quarter");
  if (opts.screen && perTextureCopy !== undefined && ts !== undefined && tq !== undefined) {
    // Surcharge over a plain fill of the same size.
    // Per call too: a small textured fill costs more than the per-pixel
    // surcharge explains.
    const fr = costs["Dc.fillRectangle"];
    const plainPP = fr?.perPixel ?? 0;
    const pS = px("Dc.texture.small", 4096), quarter = [Math.floor(opts.screen.width / 2), Math.floor(opts.screen.height / 2)] as const, pQ = quarter[0] * quarter[1];
    const copiesQ = copiesOver(...quarter);
    const texPP = (tq - ts - perTextureCopy * (copiesQ - 1)) / (pQ - pS) - plainPP;
    // both fill from the 64x64 buffer, which pays its source cost
    const perCall = fr ? ts - (fr.us + plainPP * pS) - texPP * pS - srcCost(SRC64) - perTextureCopy : 0;
    set("Dc.texturedFill", perCall, { perPixel: round4(texPP), perTextureCopy }, `on top of the plain fill: 64x64 ${ts.toFixed(0)} µs, ${quarter.join("x")} ${tq.toFixed(0)} µs`);
    // Textured polygons cost far more per pixel than textured rectangles:
    // the extra over a plain polygon plus the rectangle's texture cost.
    const tc = costs["Dc.texturedFill"]!, poly = costs["Dc.fillPolygon"];
    const tp: [string, string][] = [["Dc.texture.polygonSmall", "Dc.fillPolygon.v4r40"], ["Dc.texture.polygon", "Dc.fillPolygon.v4mid"], ["Dc.texture.polygonR120", "Dc.fillPolygon.v4r120"]];
    const tpts = tp.map(([t, p]) => [px(t, 0), diff(t, p)] as const).filter((q): q is readonly [number, number] => q[1] !== undefined && q[0] > 0 && poly !== undefined);
    if (tpts.length >= 2) {
      const ys = tpts.map(([p, d]) => d - costOf(tc, { pixels: p, textureCopies: copiesOver(Math.sqrt(2 * p)) }) - srcCost(SRC64));
      const [a, k] = nnls(tpts.map(([p]) => [1, p / 1000]), ys) as [number, number];
      set("Dc.texturedFill.polygon", a, { perPixel: round4(k / 1000) }, `textured polygon over a textured rectangle's cost: ${tpts.map(([p, d]) => `${p} px +${d.toFixed(0)} µs`).join(", ")} over plain`);
    }
  }
  const fp = nat("framePresent");
  void fp;

  fitOnceAndAsync(fit);
  // After the texture fit: the off-screen texture surcharge sits on top of
  // the on-screen texture cost.
  // Shapes into a BufferedBitmap pay a fixed step once the buffer is bigger
  // than 64x64 (the same quad into 32x32 to 280x280 buffers), on top of each
  // shape's own surcharge measured in a 32x32 buffer.
  const ladder = [32, 64, 96, 128, 180, 233, 280]
    .map((n) => [n * n, nat(`Buf.fillPolygon.dst${n}`)] as const)
    .filter((q): q is readonly [number, number] => q[1] !== undefined);
  let targetStep = (_px: number) => 0;
  if (ladder.length >= 4) {
    const base = ladder[0]![1];
    const over = ladder.filter(([p]) => p > 4096).map(([, v]) => v - base);
    const at64 = Math.max(0, (ladder.find(([p]) => p === 4096)?.[1] ?? base) - base);
    const curve: [number, number][] = [[4096, round(at64)], [9216, round(over.reduce((a, b) => a + b, 0) / over.length)]];
    set("Dc.bufferTarget", 0, { curve }, `a shape drawn into a BufferedBitmap, by the buffer's pixels: ${ladder.map(([p, v]) => `${Math.sqrt(p)}x${Math.sqrt(p)} ${v.toFixed(0)} µs`).join(", ")}`);
    targetStep = (p) => curveAt(curve, p);
  }
  const SMALL_BUF = 32 * 32, BIG_BUF = 156 * 156;
  const surcharge = (key: string, test: string, onScreen: number | undefined) => {
    const v = nat(test);
    if (v !== undefined && onScreen !== undefined) set(`${key}.offscreen`, v - onScreen - targetStep(SMALL_BUF), {}, `${test} ${v.toFixed(0)} µs`, true);
  };
  const fc = costs["Dc.fillCircle"], dl = costs["Dc.drawLine"];
  surcharge("Dc.fillCircle", "Buf.fillCircle.dst32", fc && costOf(fc, { pixels: px("Buf.fillCircle.dst32", 81) }));
  surcharge("Dc.drawLine", "Buf.drawLine.dst32", dl && costOf(dl, {}));
  for (const [key, shapes] of Object.entries(SHAPES_INTO_BUFFER)) {
    const step = targetStep(BUFFER_SIDE ** 2);
    const pts = shapes.flatMap((p) => { const us = nat(p.test); return us ? [{ ...p, us }] : []; });
    if (pts.length < shapes.length || !costs["Dc.bufferTarget"]) continue;
    const [us, perPixel, perRow, perVertex] = nnls(pts.map((p) => [1, p.w * p.h, p.h, ...(p.vertices ? [p.vertices] : [])].map((v) => v / p.us)), pts.map((p) => Math.max(0, p.us - step) / p.us)) as [number, number, number, number?];
    const off = pts.map((p) => Math.abs((us + perPixel * p.w * p.h + perRow * p.h + (perVertex ?? 0) * (p.vertices ?? 0) + step) / p.us - 1));
    set(`${key}.intoBuffer`, us, { perPixel: round4(perPixel), perRow: round4(perRow), ...(perVertex ? { perVertex: round(perVertex) } : {}) }, `after a setColor in the same callback, by the bounding box, without Dc.bufferTarget: ${pts.length} shapes into a ${BUFFER_SIDE}x${BUFFER_SIDE} buffer, off by ${(100 * Math.max(...off)).toFixed(0)}% at most`);
  }
  {
    const text = costs["Dc.drawText"], sides = [32, 96, 233].map((side) => [side, nat(`Buf.drawText.dst${side}`)] as const);
    if (text?.perSpace && sides.every(([, us]) => us !== undefined)) {
      const onScreen = costOf(text, { chars: "Score".length });
      set("Dc.drawText.intoBuffer", 0, { curve: sides.map(([side, us]): [number, number] => [side ** 2, round(Math.max(0, us! - onScreen))]) }, `beyond the same text on the screen, after a setColor in the same callback, by the buffer's pixels: ${sides.map(([side, us]) => `${side}x${side} ${us!.toFixed(0)} µs`).join(", ")}`);
    }
    const slower = ["rect.w32h32", "rect.w200h200", "poly.quad", "poly.w96h40", "line.d200"].flatMap((shape) => {
      const plain = nat(`Buf.colour.none.${shape}`), coloured = nat(`Buf.colour.orangeOnClear.${shape}`);
      return plain && coloured ? [coloured / plain] : [];
    });
    if (slower.length === 5) facts.uncolouredBufferDrawsCostTheSame = slower.every((ratio) => ratio < 1.1);
  }
  const clear = costs["Dc.clear"];
  const clears = [32, 96, 233].map((n) => [n * n, nat(`Buf.clear.dst${n}`)] as const).filter((q): q is readonly [number, number] => q[1] !== undefined);
  if (clear && clears.length === 3) {
    const [us, perPixel] = nnls(clears.map(([p, v]) => [1 / v, p / v]), clears.map(() => 1)) as [number, number];
    set("Dc.clear.offscreen", us - clear.us, { perPixel: round4(perPixel) }, `clearing a BufferedBitmap: ${clears.map(([p, v]) => `${Math.sqrt(p)}x${Math.sqrt(p)} ${v.toFixed(0)} µs`).join(", ")}`, true);
  }
  const fr2 = costs["Dc.fillRectangle"];
  const bufRect = nat("Buf.fillRectangle.full156"), bufTex = nat("Buf.texture.full156"), smallRect = nat("Buf.fillRectangle.dst32");
  if (fr2 && bufRect !== undefined && smallRect !== undefined) {
    const us = smallRect - costOf(fr2, { pixels: 100 }) - targetStep(SMALL_BUF);
    const pp = (bufRect - costOf(fr2, { pixels: BIG_BUF }) - us - targetStep(BIG_BUF)) / BIG_BUF;
    set("Dc.fillRectangle.offscreen", us, { perPixel: round4(pp) }, `10x10 into 32x32 ${smallRect.toFixed(0)} µs, 156x156 fill ${bufRect.toFixed(0)} µs`, true);
    if (bufTex !== undefined && perTextureCopy !== undefined) {
      const texPx = costs["Dc.texturedFill"]?.perPixel ?? 0;
      set("Dc.texturedFill.offscreen", 0, { perPixel: round4(Math.max(0, (bufTex - bufRect - perTextureCopy * copiesOver(156)) / BIG_BUF - texPx)) }, `156x156 textured fill into a BufferedBitmap ${bufTex.toFixed(0)} µs`);
    }
  }
  const polyCost = costs["Dc.fillPolygon"];
  const MID_BUF = 233 * 233;
  const bp = ([["Buf.fillPolygon.dst32", 110, SMALL_BUF], ["Buf.fillPolygon.r60", 7200, BIG_BUF], ["Buf.fillPolygon.farOut", 15000, BIG_BUF],
    ...[16, 32, 64, 100].map((r) => [`Buf.fillPolygon.dst233r${r}`, 2 * r * r, MID_BUF])] as [string, number, number][])
    .map(([t, fb, buf]) => [px(t, fb), nat(t), buf] as const)
    .filter((q): q is readonly [number, number, number] => q[1] !== undefined);
  if (polyCost && bp.length >= 2) {
    const d = bp.map(([p, v, buf]) => [p, v - costOf(polyCost, { vertices: 4, pixels: p }) - targetStep(buf)] as const);
    const mx = d.reduce((a, [p]) => a + p, 0) / d.length, my = d.reduce((a, [, v]) => a + v, 0) / d.length;
    const pp = d.reduce((a, [p, v]) => a + (p - mx) * (v - my), 0) / d.reduce((a, [p]) => a + (p - mx) ** 2, 0);
    set("Dc.fillPolygon.offscreen", my - pp * mx, { perPixel: round4(pp) }, `into a BufferedBitmap: ${d.map(([p, v]) => `${p} px +${v.toFixed(0)} µs`).join(", ")}`, true);
  }
  const setColor = costs["Dc.setColor"];
  const colourLadder = [32, 96, 233]
    .map((n) => [n * n, nat(`Buf.setColor.dst${n}`)] as const)
    .filter((q): q is readonly [number, number] => q[1] !== undefined);
  if (setColor && colourLadder.length) {
    const onScreen = costOf(setColor, {});
    const curve = colourLadder.map(([p, v]) => [p, round(v - onScreen)] as [number, number]);
    set("Dc.setColor.offscreen", 0, { curve }, `setColor on a BufferedBitmap's Dc, by the buffer's pixels: ${colourLadder.map(([p, v]) => `${Math.sqrt(p)}x${Math.sqrt(p)} ${v.toFixed(0)} µs`).join(", ")}`);
  }
  return { costs, report, facts };
}
