import { join } from "node:path";
import { buildAsync } from "../build/build.ts";
import { ROOT } from "../probe/gen.ts";
import { Session } from "../session.ts";

export const GLOW_DIR = join(ROOT, "lab", "glow");
export const GLOW_LOG = "MJGLOW";
export const GLOW_PRG = join(GLOW_DIR, "bin", "MJGlow.prg");

export interface GlowStep {
  name: string;
  atMs: number;
  discGrey: number;
  discPercent: number;
  aroundRgb: number;
  aroundPercent: number;
}

export interface GlowRun {
  steps: GlowStep[];
  stepMs: number;
  gapRadiusInDiscs: number;
}

export interface Film {
  width: number;
  height: number;
  fps: number;
  lumaFrames: Uint8Array[];
}

const STEP = /^#G step (\w+) t=(\d+) disc=(\d+) discPct=([\d.]+) around=([0-9A-F]{6}) aroundPct=([\d.]+)/gm;

export function parseGlowLog(log: string): GlowRun | null {
  const runs = log.split("#G begin ").slice(1).filter((r) => r.includes("#G done"));
  const run = runs.at(-1);
  const head = run && /stepMs=(\d+) gap=([\d.]+)/.exec(run);
  if (!head) return null;
  const steps = [...run.matchAll(STEP)].map((m) => ({
    name: m[1]!, atMs: Number(m[2]), discGrey: Number(m[3]), discPercent: Number(m[4]), aroundRgb: parseInt(m[5]!, 16), aroundPercent: Number(m[6]),
  }));
  return { steps, stepMs: Number(head[1]), gapRadiusInDiscs: Number(head[2]) };
}

export async function simGlowLog(device: string): Promise<string> {
  const b = await buildAsync(GLOW_DIR, { device, out: GLOW_PRG, release: true, tryDevice: true });
  if (!b.ok) throw new Error(`MJ Glow didn't compile: ${b.errors.map((e) => e.message).join("; ") || b.raw}`);
  const s = new Session(GLOW_PRG, { deviceId: device }).start();
  s.run("wait 500ms; press enter; until /#G done/ 60s");
  return s.sim.log.map((l) => l.text).join("\n");
}

const mean = (xs: ArrayLike<number>) => {
  let sum = 0;
  for (let i = 0; i < xs.length; i++) sum += xs[i]!;
  return sum / xs.length;
};

function correlation(xs: number[], ys: number[]): number {
  const mx = mean(xs), my = mean(ys);
  let xy = 0, xx = 0, yy = 0;
  xs.forEach((x, i) => {
    const dx = x - mx, dy = ys[i]! - my;
    xy += dx * dy;
    xx += dx * dx;
    yy += dy * dy;
  });
  return xx && yy ? xy / Math.sqrt(xx * yy) : 0;
}

const luma = (rgb: number) => (0.299 * (rgb >> 16) + 0.587 * ((rgb >> 8) & 255) + 0.114 * (rgb & 255)) / 255;
const expectedLight = (s: GlowStep) => (s.discPercent * s.discGrey) / 255 + s.aroundPercent * luma(s.aroundRgb);

function runStartMs(film: Film, run: GlowRun): { startMs: number; match: number } {
  const light = film.lumaFrames.map(mean);
  const perFrame = 1000 / film.fps;
  const runFrames = Math.floor((run.steps.at(-1)!.atMs + run.stepMs) / perFrame);
  const expected = Array.from({ length: runFrames }, (_, i) => expectedLight(run.steps.findLast((s) => s.atMs <= i * perFrame) ?? run.steps[0]!));
  let best = { startMs: 0, match: -1 };
  for (let from = 0; from + runFrames <= light.length; from++) {
    const match = correlation(expected, light.slice(from, from + runFrames));
    if (match > best.match) best = { startMs: from * perFrame, match };
  }
  return best;
}

const SETTLED_FROM = 0.5;
const SETTLED_TO = 0.9;

function settledPicture(film: Film, startMs: number, step: GlowStep, stepMs: number): Float64Array {
  const frameAt = (part: number) => Math.round(((startMs + step.atMs + part * stepMs) * film.fps) / 1000);
  const frames = film.lumaFrames.slice(frameAt(SETTLED_FROM), frameAt(SETTLED_TO) + 1);
  const sum = new Float64Array(film.width * film.height);
  for (const f of frames) for (let i = 0; i < sum.length; i++) sum[i]! += f[i]! / frames.length;
  return sum;
}

interface Disc { x: number; y: number; radius: number }

function findDisc(film: Film, lit: Float64Array, dark: Float64Array): Disc {
  const added = lit.map((v, i) => v - dark[i]!);
  const half = added.reduce((a, b) => Math.max(a, b), 0) / 2;
  let n = 0, x = 0, y = 0;
  added.forEach((v, i) => {
    if (v < half) return;
    n++;
    x += i % film.width;
    y += Math.floor(i / film.width);
  });
  return { x: x / n, y: y / n, radius: Math.sqrt(n / Math.PI) };
}

function meanBetween(film: Film, picture: Float64Array, disc: Disc, from: number, to: number): number {
  const inside: number[] = [];
  picture.forEach((v, i) => {
    const r = Math.hypot((i % film.width) - disc.x, Math.floor(i / film.width) - disc.y) / disc.radius;
    if (r >= from && r <= to) inside.push(v);
  });
  return mean(inside);
}

export interface GlowReading {
  step: string;
  litPercent: number;
  looksLikeGrey: number;
  lightPercent: number;
}

export interface GlowResult {
  match: number;
  driftPercent: number;
  readings: GlowReading[];
}

const PANEL_GAMMA = 2.2;
const CAMERA_CLIPS_AT = 250;
const MIN_MATCH = 0.8;
const MIN_DISC_RADIUS_PX = 5;

export function analyseGlow(film: Film, run: GlowRun): GlowResult {
  const { startMs, match } = runStartMs(film, run);
  if (match < MIN_MATCH) throw new Error(`the film doesn't show a whole MJ Glow run (best match ${match.toFixed(2)}, needs ${MIN_MATCH}): start filming before START and stop after "done"`);
  const pictures = run.steps.map((s) => settledPicture(film, startMs, s, run.stepMs));
  const at = (name: string) => pictures[run.steps.findIndex((s) => s.name === name)]!;
  const disc = findDisc(film, at("grey255"), at("black"));
  if (disc.radius < MIN_DISC_RADIUS_PX) throw new Error("the watch is too small in the film: move the camera closer");
  const rawDisc = pictures.map((p) => meanBetween(film, p, disc, 0, 0.7));
  const brightest = Math.max(...rawDisc);
  if (brightest > CAMERA_CLIPS_AT) throw new Error(`the film is overexposed (white reads ${Math.round(brightest)} of 255), which hides any dimming: lower the camera's exposure and film again`);
  // The black ring around the disc shows how much of the surround's light the lens scatters onto it.
  const gapEdge = 1 + (run.gapRadiusInDiscs - 1) * 0.7;
  const light = pictures.map((p, i) => rawDisc[i]! - meanBetween(film, p, disc, 1.25, gapEdge));

  const alone = run.steps.flatMap((s, i) => (s.name === "alone" ? [i] : []));
  const aloneLight = alone.map((i) => light[i]!);
  const reference = mean(aloneLight);
  const ramp = run.steps.flatMap((s, i) => (s.name.startsWith("grey") ? [{ grey: s.discGrey, light: light[i]! }] : [])).sort((a, b) => a.grey - b.grey);
  const white = ramp.at(-1)!;
  const greyOf = (relative: number) => {
    const target = relative * white.light;
    const above = ramp.findIndex((p) => p.light >= target);
    if (above < 0) return 255;
    if (above === 0) return ramp[0]!.grey;
    const lo = ramp[above - 1]!, hi = ramp[above]!;
    return lo.grey + ((hi.grey - lo.grey) * (target - lo.light)) / (hi.light - lo.light);
  };
  const readings = run.steps.flatMap((s, i) => {
    if (!s.aroundPercent) return [];
    const neighbours = (light[i - 1]! + light[i + 1]!) / 2;
    const looksLikeGrey = greyOf(light[i]! / neighbours);
    return [{ step: s.name, litPercent: s.discPercent + s.aroundPercent, looksLikeGrey, lightPercent: 100 * (looksLikeGrey / 255) ** PANEL_GAMMA }];
  });
  return { match, driftPercent: (100 * (Math.max(...aloneLight) - Math.min(...aloneLight))) / reference, readings };
}

const STEADY_DRIFT_PERCENT = 5;
const DIMMED_BELOW_PERCENT = 90;

export function glowReport(r: GlowResult): string {
  const lines = [
    "The same white disc as more of the screen lights up around it (light is an estimate, from a panel gamma of 2.2):",
    ...r.readings.map((x) => `  ${x.step.padEnd(9)} ${x.litPercent.toFixed(0).padStart(3)}% lit: looks like grey ${Math.round(x.looksLikeGrey)}, about ${Math.round(x.lightPercent)}% of its light alone`),
    `The disc alone varied by ${r.driftPercent.toFixed(1)}% through the film.`,
  ];
  const full = r.readings.find((x) => x.step === "white100");
  if (r.driftPercent > STEADY_DRIFT_PERCENT) lines.push("NOT RELIABLE: the camera's exposure or the watch's brightness moved. Lock both and film again.");
  else if (full && full.lightPercent < DIMMED_BELOW_PERCENT) lines.push("Small shapes are brighter than a full white screen on this film. A phone's own tone mapping can fake this: check with HDR video off.");
  else lines.push("No boost for small shapes: the disc is about as bright whatever else is lit.");
  return lines.join("\n");
}
