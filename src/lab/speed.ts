import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { apiHas, loadApi } from "../api/apimir.ts";
import { buildAsync } from "../build/build.ts";
import { encodePNG } from "../gfx/canvas.ts";
import { OPUS_ASSETS, OPUS_DIR } from "../probe/audio.ts";
import { manifest, ROOT, TILE_GLYPHS, writeTileFont } from "../probe/gen.ts";
import { dotsSource } from "./dots.ts";
import { surfaceBytes } from "../sim/pool.ts";
import { DEFAULT_DEVICE, keepsLongLogs, loadProfile, MEASURED_DEVICE, WATCH_LOG_KB } from "../sim/profile.ts";
import { storedBitmaps } from "./film.ts";
import { FLAG, imagesOf, KIND, PARTS, schedule, speedImages, speedPixels, type SpeedCell, type SpeedImage, type SpeedPacking, type SpeedPart } from "./speedparts.ts";
import { CELL_FLAG, speedSource } from "./speedapp.ts";
import { RECORDED_CALLS, type SpeedFit } from "./speedfit.ts";
import { parseSpeedLog, replaySpeed, speedReport } from "./speedread.ts";
import { refitSpeed, refitText, whyNotFit, whyNotRefit, type MeasuredProfile, type TextFit } from "./speedrefit.ts";

export const SPEED_LOG = "MJSPEED";
export const SPEED_APP = "MJSpeed";
export const SPEED_APP_DIR = join(ROOT, "out", "lab", "speed-app");
export const SPEED_PRG = join(SPEED_APP_DIR, "bin", `${SPEED_APP}.prg`);

const LOG_BUDGET_KB = 96;
const SHORTEST_LOG_FILE_KB = 5, MOST_BYTES_A_CELL = 90;
const MAX_MINUTES = 20, MAX_PRG_MB = 12;
const WATCHDOG_SHARE = 0.6;
// What scenes may hold, leaving the rest of the pool to images decoded for the cells around them.
const SCENE_POOL_SHARE = 0.7;
const SPACE_TILE_FONTS = [{ id: "TilesNoSpace", file: "tilesnospace", px: 16, glyphs: TILE_GLYPHS }, { id: "TilesSpace", file: "tilesspace", px: 16, glyphs: `${TILE_GLYPHS} ` }];
const MUSIC = OPUS_ASSETS.find((a) => a.id === "MusicOpus")!;
const ART_VERSION = 2;

const XML: Record<SpeedPacking, string> = {
  raw: 'automaticPalette="false" dithering="none"',
  pal: 'automaticPalette="true" dithering="none"',
  png: 'packingFormat="png"',
};

const needsDots = (device: string, cells: number) => !keepsLongLogs(device) && cells * MOST_BYTES_A_CELL > SHORTEST_LOG_FILE_KB * 1024;
export const speedNeedsDots = (device: string, from?: string) => needsDots(device, speedPlan(device, partsFrom(from)).cells.length);
const decodedBits = (im: SpeedImage, screenBits: number) => (im.packing === "pal" ? 8 : screenBits);
export const decodedKb = (im: SpeedImage, screenBits: number) => Math.ceil(surfaceBytes(im.w, im.h, decodedBits(im, screenBits)) / 1024);

export interface SpeedPlan { device: string; build: string; images: SpeedImage[]; cells: SpeedCell[]; parts: Omit<SpeedPart, "cells">[]; scenePoolKb: number }

function partsFor(device: string, only?: readonly string[]): readonly SpeedPart[] {
  const unknown = (only ?? []).filter((id) => !PARTS.some((p) => p.id === id));
  if (unknown.length) throw new Error(`no MJ Speed part ${unknown.join(", ")} (have: ${PARTS.map((p) => p.id).join(", ")})`);
  const audio = apiHas(loadApi(), "Toybox", "Audio", loadProfile(device).ciqVersion);
  return PARTS.filter((p) => (!only || only.includes(p.id)) && (audio || !p.needs.audio));
}

export function partsFrom(from?: string): string[] | undefined {
  if (from === undefined) return undefined;
  const at = PARTS.findIndex((p) => p.id === from);
  if (at < 0) throw new Error(`no MJ Speed part ${from} (have: ${PARTS.map((p) => p.id).join(", ")})`);
  return PARTS.slice(at).map((p) => p.id);
}

function planSpeed(device: string, only?: readonly string[]): Omit<SpeedPlan, "build"> & { source(build: string): string; data: string[] } {
  const prof = loadProfile(device);
  const { width: w, height: h } = prof;
  const parts = partsFor(device, only);
  const every = speedImages(w, h);
  const scenePoolKb = Math.floor(Math.floor(prof.graphicsPool / 1024) * SCENE_POOL_SHARE);
  const drawn = new Set(schedule(prof, every, parts).flat().flatMap((c) => ("seed" in c.draws ? [] : c.draws.flatMap(imagesOf))));
  const images = every.filter((im, i) => im.art !== "only" || drawn.has(i));
  const chunks = schedule(prof, images, parts);
  const cells = chunks.flat();
  const data = chunks.map((part) => JSON.stringify(part.map((c) => [c.frames, (c.music ? CELL_FLAG.music : 0) | (c.burst ? CELL_FLAG.burst : 0) | (c.stats ? CELL_FLAG.stats : 0), "seed" in c.draws ? c.draws.seed : c.draws])));
  const partStarts = chunks.map((_, i) => chunks.slice(0, i).reduce((s, c) => s + c.length, 0));
  const source = (build: string) => speedSource({ w, h, build, dots: needsDots(device, cells.length), images, imageKb: images.map((im) => decodedKb(im, prof.bpp)), partStarts, cellCount: cells.length, tileFonts: parts.some((p) => p.id === "buffers") ? SPACE_TILE_FONTS.map((f) => f.id) : [], audio: parts.some((p) => p.needs.audio) ? { seconds: MUSIC.seconds } : null, scenePoolKb });
  return { device, images, cells, parts: parts.map(({ cells: _, ...p }) => p), scenePoolKb, source, data };
}

const SPEED_DOTS = dotsSource({ app: "S", begin: "#S begin", resume: "#S resume", done: "#S done" });

export function speedPlan(device: string = DEFAULT_DEVICE, only?: readonly string[]): SpeedPlan {
  const { source, data, ...plan } = planSpeed(device, only);
  const build = createHash("sha256").update(JSON.stringify([ART_VERSION, device, source(""), data, ...(needsDots(device, plan.cells.length) ? [SPEED_DOTS] : [])])).digest("hex").slice(0, 8);
  return { ...plan, build };
}

export function writeSpeedApp(device: string = DEFAULT_DEVICE, o: { only?: readonly string[]; dir?: string } = {}): SpeedPlan {
  const dir = o.dir ?? SPEED_APP_DIR;
  const { source, data } = planSpeed(device, o.only);
  const plan = speedPlan(device, o.only);
  const draw = join(dir, "resources", "drawables"), json = join(dir, "resources", "jsonData"), audioDir = join(dir, "resources", "audio"), fonts = join(dir, "resources", "fonts");
  const stampFile = join(dir, "art.json"), stamp = JSON.stringify([ART_VERSION, plan.images]);
  if (!existsSync(stampFile) || readFileSync(stampFile, "utf8") !== stamp) rmSync(draw, { recursive: true, force: true });
  for (const d of [json, audioDir, fonts]) rmSync(d, { recursive: true, force: true });
  for (const d of [draw, json, join(dir, "source"), join(dir, "resources", "strings")]) mkdirSync(d, { recursive: true });
  writeFileSync(join(dir, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\n");
  const audio = plan.parts.some((p) => p.needs.audio);
  writeFileSync(join(dir, "manifest.xml"), manifest("7d1f4b92c6e84a0fb35d8e6a1c9f2047", "SpeedApp", audio ? ["AudioOutput"] : [], device));
  writeFileSync(join(dir, "resources", "strings", "strings.xml"), `<strings>\n    <string id="AppName">MJ Speed</string>\n</strings>\n`);
  copyFileSync(join(ROOT, "lab", "hold", "resources", "drawables", "icon.png"), join(draw, "icon.png"));
  plan.images.forEach((im, i) => {
    const f = join(draw, `${im.id.toLowerCase()}.png`);
    if (!existsSync(f)) writeFileSync(f, encodePNG(im.w, im.h, speedPixels(im, i + 1), im.alpha !== "opaque"));
  });
  writeFileSync(stampFile, stamp);
  writeFileSync(join(draw, "drawables.xml"), `<drawables>\n    <bitmap id="LauncherIcon" filename="icon.png" automaticPalette="false"/>\n${plan.images.map((im) => `    <bitmap id="${im.id}" filename="${im.id.toLowerCase()}.png" ${XML[im.packing]}/>`).join("\n")}\n</drawables>\n`);
  data.forEach((d, i) => writeFileSync(join(json, `part${i}.json`), d));
  writeFileSync(join(json, "parts.xml"), `<resources>\n    <jsonDataResources>\n${data.map((_, i) => `        <jsonData id="Part${i}" filename="part${i}.json"/>`).join("\n")}\n    </jsonDataResources>\n</resources>\n`);
  if (plan.parts.some((p) => p.id === "buffers")) {
    mkdirSync(fonts, { recursive: true });
    for (const f of SPACE_TILE_FONTS) writeTileFont(fonts, f, f.glyphs);
    writeFileSync(join(fonts, "fonts.xml"), `<fonts>\n${SPACE_TILE_FONTS.map((f) => `    <font id="${f.id}" filename="${f.file}.fnt" antialias="false"/>`).join("\n")}\n</fonts>\n`);
  }
  if (audio) {
    mkdirSync(audioDir, { recursive: true });
    copyFileSync(join(OPUS_DIR, MUSIC.file), join(audioDir, MUSIC.file));
    writeFileSync(join(audioDir, "audio.xml"), `<resources>\n    <audios>\n        <audio id="Music" filename="${MUSIC.file}"/>\n    </audios>\n</resources>\n`);
  }
  writeFileSync(join(dir, "source", "Speed.mc"), source(plan.build));
  rmSync(join(dir, "source", "Dots.mc"), { force: true });
  if (needsDots(device, plan.cells.length)) writeFileSync(join(dir, "source", "Dots.mc"), SPEED_DOTS);
  return plan;
}

export interface PartMeasure { id: string; seconds: number; prgKb: number; poolKb: number }

export function measureParts(plan: SpeedPlan, replay: ReturnType<typeof replaySpeed>, stored: ReturnType<typeof storedBitmaps>): PartMeasure[] {
  const prof = loadProfile(plan.device);
  const kb = plan.images.map((im) => decodedKb(im, prof.bpp));
  return plan.parts.map((p) => {
    const mine = plan.cells.flatMap((c, i) => (c.part === p.id ? [i] : []));
    const used = new Set<number>();
    let seconds = 0, poolKb = 0;
    for (const i of mine) {
      const draws = replay.draws.get(i) ?? [];
      seconds += replay.seconds.get(i) ?? 0;
      const images = new Set(draws.flatMap(imagesOf));
      const copies = new Set(draws.filter((d) => d[5] & FLAG.buffer).flatMap(imagesOf));
      images.forEach((x) => used.add(x));
      const own = draws.map((d) => (d[0] === KIND.makeBuffer ? surfaceBytes(d[3], d[4], 32) / 1024 : d[0] === KIND.intoBuffer ? surfaceBytes(d[4], d[4], 32) / 1024 : 0));
      poolKb = Math.max(poolKb, [...images].reduce((s, x) => s + kb[x]!, 0) + [...copies].reduce((s, x) => s + surfaceBytes(plan.images[x]!.w, plan.images[x]!.h, 32) / 1024, 0) + own.reduce((s, x) => s + x, 0));
    }
    return { id: p.id, seconds: Math.round(seconds), prgKb: Math.round([...used].reduce((s, x) => s + (stored.get(plan.images[x]!.id)?.bytes ?? 0), 0) / 1024), poolKb: Math.round(poolKb) };
  });
}

const PLAN_FILE = `${SPEED_PRG}.json`;
const builtPlan = (): SpeedPlan | null => (existsSync(SPEED_PRG) && existsSync(PLAN_FILE) ? (JSON.parse(readFileSync(PLAN_FILE, "utf8")) as SpeedPlan) : null);
export const speedIsBuilt = (device: string, from?: string) => { const built = builtPlan(); return built?.device === device && built.build === speedPlan(device, partsFrom(from)).build; };

export const builtSpeedNeedsDots = (device: string) => { const built = builtPlan(); return built?.device === device ? needsDots(device, built.cells.length) : !keepsLongLogs(device); };
export const speedMinutes = (device: string, from?: string) => Math.ceil(partsFor(device, partsFrom(from)).reduce((s, p) => s + p.needs.seconds, 0) / 60);

export interface SpeedReading { text: string; json: Record<string, unknown>; refit: SpeedFit | string; textFit: TextFit | null }

export function readSpeed(logText: string, device: string, saved: MeasuredProfile | null): SpeedReading {
  const log = parseSpeedLog(logText);
  if (!log.cells.size) throw new Error("no finished cell in the MJ Speed log yet");
  const plan = builtPlan();
  if (plan?.build !== log.build) throw new Error(`the log is from MJ Speed build ${log.build}, and ${SPEED_PRG} is ${plan ? `build ${plan.build}` : "missing"}: check out the commit that was installed and run mj lab build speed`);
  if (plan.device !== device) throw new Error(`MJ Speed build ${plan.build} is for ${plan.device}: pass --device ${plan.device}`);
  const prof = loadProfile(device);
  const why = whyNotRefit(plan, log, prof, saved);
  const replay = replaySpeed(SPEED_PRG, plan, { count: Math.max(...log.cells.keys()) + 1, profile: prof, repriced: RECORDED_CALLS });
  const refit = why ?? refitSpeed(plan, log, replay, prof, saved!);
  const costs = typeof refit === "string" ? prof.costs : { ...prof.costs, ...(refit.better ? refit.costs : refit.recheckedOlder) };
  return { ...speedReport(plan, log, replay), refit, textFit: whyNotFit(log, prof, saved) ? null : refitText(plan, log, replay, costs) };
}

export async function buildSpeedApp(device: string = DEFAULT_DEVICE, from?: string): Promise<{ plan: SpeedPlan; report: string }> {
  const plan = writeSpeedApp(device, { only: partsFrom(from) });
  const staged = join(SPEED_APP_DIR, "bin", "staged.prg");
  const built = await buildAsync(SPEED_APP_DIR, { device, out: staged, release: true });
  if (!built.ok) throw new Error(`${SPEED_APP} didn't compile: ${built.errors.map((e) => e.message).join("; ") || built.raw}`);
  const replay = replaySpeed(staged, plan);
  const { sim } = replay;
  if (sim.crash) throw new Error(`MJ Speed crashes in the simulator at cell ${replay.log.cells.size}: ${sim.crash.kind}: ${sim.crash.detail} (${sim.crash.stack[0]})`);
  const missing = plan.cells.findIndex((_, i) => !replay.log.cells.has(i));
  if (!replay.log.done || missing >= 0) throw new Error(`MJ Speed did not finish in the simulator (first missing cell: ${missing})`);
  const failed = [...replay.log.errors];
  if (failed.length) throw new Error(`MJ Speed cells failed in the simulator: ${failed.map(([i, e]) => `${i} ${plan.cells[i]!.note}: ${e}`).join("; ")}`);
  const minutes = sim.clock / 60e6, logKb = replay.logBytes / 1024, mb = statSync(staged).size / 2 ** 20;
  const problems: string[] = [];
  if (logKb > LOG_BUDGET_KB) problems.push(`one run prints ${logKb.toFixed(0)} KB, over the ${LOG_BUDGET_KB} KB budget (the watch keeps the last ${WATCH_LOG_KB} KB)`);
  if (!needsDots(device, plan.cells.length) && !keepsLongLogs(device) && logKb > SHORTEST_LOG_FILE_KB) problems.push(`one run prints ${logKb.toFixed(1)} KB, and a watch may keep only ${SHORTEST_LOG_FILE_KB}`);
  if (minutes > MAX_MINUTES) problems.push(`a run takes ${minutes.toFixed(1)} simulated minutes, over ${MAX_MINUTES}`);
  if (mb > MAX_PRG_MB) problems.push(`the PRG is ${mb.toFixed(1)} MB, over ${MAX_PRG_MB}`);
  if (sim.maxCb.ops > sim.profile.watchdogCount * WATCHDOG_SHARE) problems.push(`a callback uses ${sim.maxCb.ops} bytecodes of the watchdog's ${sim.profile.watchdogCount}`);
  const measured = measureParts(plan, replay, storedBitmaps(staged, device));
  for (const m of measured) {
    const needs = plan.parts.find((p) => p.id === m.id)!.needs;
    for (const k of [...(device === MEASURED_DEVICE ? ["seconds" as const] : []), "prgKb", "poolKb"] as const) if (m[k] > needs[k]) problems.push(`part ${m.id} needs ${m[k]} ${k}, and declares ${needs[k]}`);
  }
  const report = [
    `${SPEED_APP} build ${plan.build} for ${device}: ${plan.cells.length} cells, ${mb.toFixed(1)} MB, ${minutes.toFixed(1)} simulated minutes, ${logKb.toFixed(0)} KB of log (budget ${LOG_BUDGET_KB}), longest callback ${sim.maxCb.ops} bytecodes`,
    ...measured.map((m) => `  ${m.id.padEnd(12)} ${String(m.seconds).padStart(4)} s  ${String(m.prgKb).padStart(5)} KB of bitmaps  ${String(m.poolKb).padStart(5)} KB of pool`),
  ].join("\n");
  if (problems.length) throw new Error(`refusing to build MJ Speed:\n  ${problems.join("\n  ")}\n${report}`);
  copyFileSync(staged, SPEED_PRG);
  writeFileSync(PLAN_FILE, JSON.stringify(plan));
  return { plan, report };
}
