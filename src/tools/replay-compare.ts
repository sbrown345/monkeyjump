import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { Canvas } from "../gfx/canvas.ts";
import { FramePacer, type HeldTimes, type PacedFrame } from "../sim/frame-pacer.ts";
import { frameTimesMs } from "../sim/perf-trace.ts";
import type { CrashInfo, Simulator } from "../sim/sim.ts";
import { Session } from "../session.ts";
import { type Entry, frameTimesIn } from "../web/tape.ts";
import { compareValues, type ValueComparison } from "./compare-values.ts";
import { onBuild, player, readReport } from "./replay.ts";

const GAP_PX = 8;
const LINES_LISTED = 20;
const MOST_CHARS = 100;
const FRAMES_TIMED = 60;

interface FrameCost { frames: number; typicalMs: number; slowest5PercentMs: number }
interface PixelChange { changed: number; box?: { x: number; y: number; w: number; h: number } }
interface Run { sim: Simulator; frames: PacedFrame[] }
interface Ended { build: string | null; ms: number; frame: number; closed: boolean; crash: CrashInfo | null }
interface Pairing {
  pairs: [PacedFrame, PacedFrame][];
  onlyLeft: number;
  onlyRight: number;
  partedAt: { ms: number; frame: number; left: string[]; right: string[] } | null;
}

export interface Comparison {
  app: string;
  device: string;
  image: string;
  askedMs: number;
  left: Ended;
  right: Ended;
  recording: { matchesPage: boolean; builtAgain: number; crash: CrashInfo | null };
  values: ValueComparison | null;
  whyNoValues: "ended" | "no names" | null;
  pixels: PixelChange;
  frames: { paired: number; onlyLeft: number; onlyRight: number; partedAt: Pairing["partedAt"] };
  pairedCost: { left: FrameCost; right: FrameCost };
  timesRanOutMs: { left: number | null; right: number | null };
  freely: FrameCost & { drawn: number; crash: CrashInfo | null; valuesUnlikeHeld: { differ: number; compared: number } | null };
}

function costOf(frames: PacedFrame[]): FrameCost {
  const timed = frames.slice(-FRAMES_TIMED), { p50, p95 } = frameTimesMs(timed.map((f) => f.endUs - f.startUs));
  return { frames: timed.length, typicalMs: p50, slowest5PercentMs: p95 };
}

export function pairFrames(left: PacedFrame[], right: PacedFrame[]): Pairing {
  const byPlace = (frames: PacedFrame[]) => new Map(frames.flatMap((f) => (f.recorded === null ? [] : [[f.recorded, f] as const])));
  const lefts = byPlace(left), rights = byPlace(right), places = [...new Set([...lefts.keys(), ...rights.keys()])].sort((a, b) => a - b);
  const out: Pairing = { pairs: [], onlyLeft: 0, onlyRight: 0, partedAt: null };
  let ranLeft: string[] = [], ranRight: string[] = [];
  for (const place of places) {
    const l = lefts.get(place), r = rights.get(place);
    if (l) ranLeft.push(...l.callbacksSinceLastFrame);
    if (r) ranRight.push(...r.callbacksSinceLastFrame);
    if (!l || !r) {
      if (l) out.onlyLeft++;
      else out.onlyRight++;
      continue;
    }
    const without = (ran: string[]) => ran.filter((what) => what !== "onUpdate");
    if (!out.partedAt && without(ranLeft).join() !== without(ranRight).join()) out.partedAt = { ms: l.startUs / 1000, frame: place + 1, left: without(ranLeft), right: without(ranRight) };
    if (!out.partedAt) out.pairs.push([l, r]);
    [ranLeft, ranRight] = [[], []];
  }
  return out;
}

function pixelChange(before: Canvas, after: Canvas): PixelChange {
  let changed = 0, left = before.w, top = before.h, right = -1, bottom = -1;
  for (let i = 0; i < before.px.length; i++) {
    if ((before.px[i]! & 0xffffff) === (after.px[i]! & 0xffffff)) continue;
    const x = i % before.w, y = Math.floor(i / before.w);
    changed++;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = y;
  }
  return { changed, ...(changed && { box: { x: left, y: top, w: right - left + 1, h: bottom - top + 1 } }) };
}

function sideBySide(before: Canvas, after: Canvas): Uint8Array {
  const out = new Canvas(before.w + GAP_PX + after.w, before.h);
  for (const [shot, atX] of [[before, 0], [after, before.w + GAP_PX]] as const) {
    for (let y = 0; y < shot.h; y++) out.px.set(shot.px.subarray(y * shot.w, (y + 1) * shot.w), y * out.w + atX);
  }
  return out.toPNG();
}

function refuseSeveralLaunches(tape: Entry[]) {
  const can = "--compare can only hold the frame times of one watch and one launch";
  if (tape.some(([seat]) => seat !== 0)) throw new Error(`${can}, and this recording has two watches`);
  if (tape.filter(([, , , action]) => action === "open").length > 1) throw new Error(`${can}, and this recording opens the app again`);
  if (tape.some(([, , , action]) => action === "glance")) throw new Error(`${can}, and this recording opens the app's glance`);
}

export function compareReplay(path: string, { app, from, atMs, image }: { app: string; from?: string; atMs?: number; image: string }): Comparison {
  const recorded = readReport(path), { saved } = recorded;
  refuseSeveralLaunches(atMs === undefined ? saved.tape : saved.tape.filter(([, , clockUs]) => clockUs <= atMs * 1000));
  const prgs = { left: from === undefined ? undefined : Session.resolvePrg(from), right: Session.resolvePrg(app) }, dir = mkdtempSync(join(tmpdir(), "mj-compare-"));
  try {
    const recordedTimes = frameTimesIn(saved.tape);
    const run = ({ play }: ReturnType<typeof player>, held: HeldTimes | null) => {
      const pacer = new FramePacer(held && held.times, held?.stoppedUs, held !== null && recordedTimes !== null), deck = play((sim) => { sim.pacer = pacer; }), sim = deck.sim(0);
      if (!sim) throw new Error(`${path} holds no recording`);
      const ranOut = held && pacer.frames.find((f) => f.recorded === null);
      return { sim, frames: pacer.frames, shot: sim.screenshot(), matchesPage: deck.marks.every((m) => m.same), ranOutMs: ranOut ? ranOut.startUs / 1000 : null };
    };
    const own = player(recorded, join(dir, "own"), atMs), recording = run(own, recordedTimes);
    Object.assign(recording, { ranOutMs: null, frames: recording.frames.map((f, recorded) => ({ ...f, recorded })) });
    const held: HeldTimes = { times: recording.frames, stoppedUs: recording.sim.clock };
    const left = prgs.left ? run(player(onBuild(recorded, prgs.left), join(dir, "left"), atMs), held) : recording;
    const mine = player(onBuild(recorded, prgs.right), join(dir, "right"), atMs), right = run(mine, held), free = run(mine, null);
    const out = resolve(image);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, sideBySide(left.shot, right.shot));
    const ended = [left, right].some(({ sim }) => sim.crash) || left.sim.exited !== right.sim.exited;
    const values = ended ? null : compareValues(left.sim, right.sim);
    const at = ({ sim }: Run, build: string | null): Ended => ({ build, ms: sim.nowMs(), frame: sim.frameCount, closed: sim.exited && !sim.crash, crash: sim.crash });
    const astray = right.sim.crash || free.sim.crash || right.sim.exited !== free.sim.exited ? null : compareValues(right.sim, free.sim);
    const oneSided = astray ? astray.onlyBefore.length + astray.onlyAfter.length : 0;
    const { pairs, ...frames } = pairFrames(left.frames, right.frames);
    return {
      app: saved.app, device: saved.device, image: out, askedMs: own.end.clockUs / 1000,
      left: at(left, prgs.left ?? null), right: at(right, prgs.right),
      recording: { matchesPage: recording.matchesPage, builtAgain: saved.tape.filter((e) => e[3] === "swap" && e[2] <= own.end.clockUs).length, crash: recording.sim.crash },
      values, whyNoValues: ended ? "ended" : values ? null : "no names",
      pixels: pixelChange(left.shot, right.shot), frames: { paired: pairs.length, ...frames },
      pairedCost: { left: costOf(pairs.map(([l]) => l)), right: costOf(pairs.map(([, r]) => r)) },
      timesRanOutMs: { left: left.ranOutMs, right: right.ranOutMs },
      freely: { ...costOf(free.frames), drawn: free.frames.length, crash: free.sim.crash, valuesUnlikeHeld: astray && { differ: astray.changed.length + oneSided, compared: astray.compared + oneSided } },
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const named = (build: string) => { const near = relative(process.cwd(), build); return near.startsWith("..") ? build : near; };
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
const clip = (text: string) => (text.length > MOST_CHARS ? `${text.slice(0, MOST_CHARS)}…` : text);
const listed = (all: string[]) => [...all.slice(0, LINES_LISTED), ...(all.length > LINES_LISTED ? [`and ${all.length - LINES_LISTED} more (--json lists them all)`] : [])];
const SIDES = ["left", "right"] as const;

function valueLines({ left, right, values, whyNoValues }: Comparison): string[] {
  if (whyNoValues === "ended") {
    const how = ({ crash, closed, ms }: Ended) => (crash ? `crashed at ${seconds(crash.atMs)}` : `${closed ? "had closed" : "was running"} at ${seconds(ms)}`);
    return [`Values: not compared, because the left ${how(left)} and the right ${how(right)}`];
  }
  if (!values) return ["Values: not compared, because a build has no field names (a release build?)"];
  const { compared, changed, onlyBefore, onlyAfter, notCompared } = values;
  return [
    `Values: ${compared - changed.length} of ${compared} are the same${changed.length ? ". Different:" : ""}`,
    ...listed(changed.map((c) => `${c.path}: ${clip(c.before)} -> ${clip(c.after)}`)).map((line) => `  ${line}`),
    ...(onlyBefore.length ? [`Only on the left: ${listed(onlyBefore).join(", ")}`] : []),
    ...(onlyAfter.length ? [`Only on the right: ${listed(onlyAfter).join(", ")}`] : []),
    ...(notCompared.length ? [`Not compared: ${notCompared.join(", ")}`] : []),
  ];
}

function frameLines({ frames: { onlyLeft, onlyRight, partedAt }, pairedCost: { left, right }, timesRanOutMs, freely }: Comparison): string[] {
  const change = (from: number, to: number) => `${from.toFixed(1)} -> ${to.toFixed(1)} ms`, ran = (what: string[]) => clip(what.join(", ")) || "nothing";
  return [
    left.frames
      ? `Frame cost, last ${count(left.frames, "frame")} that both drew: typical ${change(left.typicalMs, right.typicalMs)}, slowest 5% ${change(left.slowest5PercentMs, right.slowest5PercentMs)}`
      : "Frame cost: not compared, because no frames line up",
    ...(partedAt ? [`  Counted up to ${seconds(partedAt.ms)}. Before frame ${partedAt.frame} the left ran ${ran(partedAt.left)}, and the right ran ${ran(partedAt.right)}`] : []),
    ...(onlyLeft ? [`Drawn only on the left: ${count(onlyLeft, "recorded frame")}`] : []),
    ...(onlyRight ? [`Drawn only on the right: ${count(onlyRight, "recorded frame")}`] : []),
    ...SIDES.flatMap((side) => (timesRanOutMs[side] === null ? [] : [`The recorded frame times ran out on the ${side} at ${seconds(timesRanOutMs[side])}. Its later frames ran freely`])),
    ...(freely.frames ? [`At its own speed, the right drew ${count(freely.drawn, "frame")}. Its last ${freely.frames} took: typical ${freely.typicalMs.toFixed(1)} ms, slowest 5% ${freely.slowest5PercentMs.toFixed(1)} ms`] : []),
    ...(freely.valuesUnlikeHeld?.differ ? [`  It had other values by then (${freely.valuesUnlikeHeld.differ} unlike the run above, of ${freely.valuesUnlikeHeld.compared}), so those frames may show another part of the game. For the edit's cost, use the frame cost above`] : []),
  ];
}

export function comparisonText(c: Comparison): string {
  const { left, right, recording, pixels: { changed, box } } = c;
  return [
    `${c.app} at ${seconds(left.ms)}, frame ${left.frame}, at the recorded frame times`,
    `  left:  ${left.build ? named(left.build) : "the recording's own build"}`,
    `  right: ${named(right.build!)}${right.frame === left.frame ? "" : ` (at ${seconds(right.ms)}, frame ${right.frame})`}`,
    ...(recording.builtAgain ? [`The player's app changed builds ${count(recording.builtAgain, "time")} on the way. ${left.build ? "Both sides here" : "The left did the same, and the right"} played one build from the start`] : []),
    ...(recording.matchesPage ? [] : ["warning: the recording's own build doesn't draw what the player's page did, so this may not be the player's moment"]),
    ...(recording.crash && !left.crash ? [`The recording's own build crashed at ${seconds(recording.crash.atMs)}, so it has no frame times after that`] : []),
    box ? `Pixels changed: ${changed}, inside ${box.w}x${box.h} at ${box.x},${box.y}` : "Pixels changed: 0",
    ...valueLines(c),
    ...frameLines(c),
    ...(c.freely.crash && !right.crash ? [`At its own speed the right crashed at ${seconds(c.freely.crash.atMs)}, but not at the recorded frame times`] : []),
    `wrote ${c.image}`,
  ].join("\n");
}
