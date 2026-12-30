import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { appCrashes, deviceRun } from "../device/mtp.ts";
import { buildAsync } from "../build/build.ts";
import { runInGarmin } from "../tools/diff.ts";
import { CHUNK, describeCase, expectedLine, readCalibration, readUnsafe, readWatchCases, writeHunt, writeUnsafe, writeWatchBench, writeWatchCases } from "../tools/fuzzwatch.ts";
import { LAB_NEEDS_CIQ, PROBE_DIR, ROOT } from "../probe/gen.ts";
import { AUDIO_APP_DIR, writeAudioApp } from "../probe/audioapp.ts";
import { buildSizeApps, readPrgBytes, readSizeLog, SIZE_APPS, SIZE_DIR, sizeAppName, sizeLogName } from "./size.ts";
import { BURST_CELL_MS, BURST_CELLS } from "../probe/burst.ts";
import { mjPagesLines, PAGES_APP_DIR, PAGES_LOG, readPages, writePagesApp } from "./pages.ts";
import { fitPool, POOL_APP_DIR, POOL_LOG, readPool, writePoolApp } from "./pool.ts";
import { FILM_APP, FILM_APP_DIR, FILM_LOG, filmReport, fitDecode, parseFilmLog, simFilmLog, storedBitmaps, writeFilmApp } from "./film.ts";
import { buildSpeedApp, readSpeed, speedIsBuilt, builtSpeedNeedsDots, speedMinutes, speedNeedsDots, SPEED_LOG, SPEED_PRG } from "./speed.ts";
import { parsePrg } from "../prg/reader.ts";
import { fitAudioWarmth, parseProbeLog } from "../probe/fit.ts";
import { LOOPS } from "../probe/suites.ts";
import { Session } from "../session.ts";
import { seenFirmware } from "../device/firmware.ts";
import { apiHas, cmpVersion, loadApi } from "../api/apimir.ts";
import { DEFAULT_DEVICE, keepsLongLogs, loadProfile, MEASURED_DEVICE, type Cost, type Profile } from "../sim/profile.ts";
import { printProbeCompare, otherFirmware, probeBuild, probeCli, pullLog, pullLongLog, withoutOldLabels } from "../tools/probe.ts";
import { BENCHES, type Bench } from "./benches.ts";
import { fitCadence } from "./cadence.ts";
import { fitJsonLoads } from "./loads.ts";
import { fitFinger } from "./finger.ts";
import { MEMORY_LOG, memoryReport, mjMemoryRun, savedGarminMemory, writeMemoryApp } from "./memory.ts";
import { mjSystemRun, SYSTEM_LOG, systemReport } from "./system.ts";
import { LIMITS_LOG, limitsReport, mjLimitsRun, mjWorkWithoutWatchdog, writeLimitsApp } from "./limits.ts";
import { buildCallsApp, CALLS_LOG, compareCalls, fitCalls, mjCallsRun, readCalls, TIMED_CALLS } from "../probe/calls.ts";
import type { Pixels } from "./dots.ts";
import { encodePNG } from "../gfx/canvas.ts";
import { edgeCases, edgePage, EDGES_LOG, edgesReport, textCases } from "./edges.ts";
import { fractionPage, fractionPages, FRACTIONS_LOG, fractionsReport } from "./fractions.ts";
import { newestPictures } from "./shots.ts";
import { GLOW_DIR, GLOW_LOG, parseGlowLog } from "./glow.ts";
import { DRAG_DIR, DRAG_LOG, dragReport, dragRows, fitDrag, simDragRows } from "./drag.ts";

interface LabBuild { prg: string; report?: string }

interface Experiment {
  id: string;
  title: string;
  crashes?: boolean;
  /** the probe build or the date of the DEFAULT_DEVICE run that answered it: left out of the default batch */
  measuredIn?: string;
  isMeasured?(profile: Pick<Profile, "id" | "costs" | "costsFrom" | "facts">, firmware: string | undefined): boolean;
  requiresApi?: [string, string];
  needsCiq?: string;
  showsLogAsDots?: boolean | ((device: string, from?: string) => boolean);
  minutes: number;
  watchInstructions: string | ((device: string, from?: string) => string);
  build?(device: string, from?: string): Promise<LabBuild>;
  push?(device: string, from?: string): Promise<string>;
  read(device: string, offline: boolean): Promise<string>;
}

const labDir = (device: string) => join(ROOT, "out", "lab", device);
const PROBE_PRG = join(PROBE_DIR, "bin", "MJProbe.prg");
const PROBE_LOG = join(ROOT, "out", "device-logs", "MJPROBE.TXT");
const FINGER_DIR = join(ROOT, "lab", "finger");
const FINGER_LOG = "MJFINGER";
const FEEL_DIR = join(ROOT, "lab", "feel");
const FEEL_LOG = "MJFEEL";
const HOLD_DIR = join(ROOT, "lab", "hold");
const MIX_DIR = join(ROOT, "lab", "mix");
const FONTSHEET_DIR = join(ROOT, "fixtures", "fontsheet");
const TURNED_DIR = join(ROOT, "fixtures", "turnedtext");
const PICTURES_TO_TRY = 40;
const EDGES_DIR = join(ROOT, "fixtures", "edges");
const FRACTIONS_DIR = join(ROOT, "fixtures", "fractions");
const SYSTEM_DIR = join(ROOT, "lab", "system");
const LOG_DIR = join(ROOT, "out", "device-logs");
const screenshotHow = (device: string) =>
  device === DEFAULT_DEVICE
    ? "BACK + LIGHT"
    : "your screenshot Hot Key (assign one once in Settings > System > Hot Keys, e.g. START + DOWN; never hold LIGHT)";
export const instructionsFor = (e: Experiment, device: string, from?: string) => {
  const dots = typeof e.showsLogAsDots === "function" ? e.showsLogAsDots(device, from) : e.showsLogAsDots && !keepsLongLogs(device);
  const how = typeof e.watchInstructions === "function" ? e.watchInstructions(device, from) : e.watchInstructions;
  return dots ? `${how} This watch's log is too short for the results, so at the end it draws them as pages of coloured dots. When it says SCREENSHOT, take one of each page with ${screenshotHow(device)}; DOWN turns the page. \`mj lab read\` then finds them on the watch by itself.` : how;
};

// MJ Hold's "#S" lines and MJ Probe's launch, show and hide lines in watch
// uptime order: on the fenix 9 Pro System.getTimer() runs from the watch's start
// (MJ Probe logged "show at 17073084"), so both apps share one clock.
export function holdTimeline(hold: string, probe: string): string[] {
  const at = (l: string) => Number(/\bt=(\d+)/.exec(l)?.[1] ?? /^#I (?:show|hide) at (\d+)/.exec(l)?.[1] ?? NaN);
  const lines = [
    ...hold.split("\n").filter((l) => l.startsWith("#S ")).map((l) => ({ t: at(l), l: `hold   ${l.slice(3)}` })),
    ...probe.split("\n").filter((l) => /^#I (launch|show at|hide at)/.test(l)).map((l) => ({ t: at(l), l: `probe  ${l.slice(3)}` })),
  ];
  const holdTimes = lines.filter((x) => x.l.startsWith("hold") && !Number.isNaN(x.t)).map((x) => x.t);
  const [first, last] = [Math.min(...holdTimes), Math.max(...holdTimes)];
  return lines.filter((x) => x.t >= first && x.t <= last).sort((a, b) => a.t - b.t).map((x) => x.l);
}

// "#B k=v k=v" lines: one record per line that has the bench's key.
function benchLines(text: string, key: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    if (!l.startsWith("#B ")) continue;
    const kv: Record<string, string> = {};
    for (const m of l.slice(3).matchAll(/(\w+)=(\S+)/g)) kv[m[1]!] = m[2]!;
    if (kv[key] !== undefined) out.push(kv);
  }
  return out;
}

// The lines of a bench's last complete run in a log: from the last
// "#B begin <id>" that a "#B done" follows, up to that "#B done".
function benchRun(text: string, id: string): string | null {
  const lines = text.split("\n").map((l) => l.trim());
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i] !== `#B begin ${id}`) continue;
    const end = lines.indexOf("#B done", i);
    if (end > i) return lines.slice(i + 1, end).join("\n");
  }
  return null;
}

interface ProbeSim {
  text: string;
  stopped: string | null;
}

function simulateProbeRun(prg: string, device: string): ProbeSim {
  const s = new Session(prg, { deviceId: device });
  s.start();
  const t0 = performance.now();
  let at = 0;
  const waitFor = (line: string) => {
    s.sim.runUntil(s.sim.clock + 1800e6, () => {
      for (; at < s.sim.log.length; at++) if (s.sim.log[at]!.text === line) return true;
      return false;
    });
    at++;
  };
  const progress = (what: string) => console.log(`# simulated ${what} (${Math.round((performance.now() - t0) / 1000)} s)`);
  const runBench = (b: Bench) => {
    waitFor(`#B begin ${b.id}`);
    if (b.input) s.run(b.input);
    waitFor("#B done");
    progress(b.id);
  };
  console.log(`# simulating MJ Probe and its benches once, for the compare table and every bench`);
  for (const b of firstBenches) runBench(b);
  waitFor("#I done");
  progress("the probe");
  for (const b of laterBenches) runBench(b);
  return { text: s.sim.log.map((l) => l.text).join("\n"), stopped: s.sim.crash ? `${s.sim.crash.kind}: ${s.sim.crash.detail}` : null };
}

// Compare a bench's watch run with the same probe PRG in the simulator.
// Traces: the bench's standalone app in Garmin's simulator as a third opinion.
async function garminLines(device: string, b: Bench): Promise<Record<string, string>[]> {
  if (!b.project) return [];
  const prg = join(labDir(device), `${b.id}-garmin.prg`);
  const r = await buildAsync(join(ROOT, b.project), { device, out: prg });
  if (!r.ok) return [];
  const lines = await runInGarmin(prg, device, b.approxWatchSeconds * 3 + 10);
  return benchLines(lines.join("\n"), b.key);
}

async function readTextBench(device: string, b: Bench, text: string, sim: ProbeSim): Promise<string> {
  const run = benchRun(text, b.id);
  const watch = run ? benchLines(run, b.key) : [];
  if (!watch.length) return `${b.id}: no complete run in ${PROBE_LOG} yet (MJ Probe runs it after the probe; look for "#B done")`;
  const simRun = benchRun(sim.text, b.id);
  const simRows = simRun ? benchLines(simRun, b.key) : [];
  console.log(`# ${b.id}: running its app in Garmin's simulator`);
  const garmin = await garminLines(device, b);
  const before = (i: number, name: string) => watch.slice(0, i).filter((x) => x[b.key] === name).length;
  const nth = (rows: Record<string, string>[], name: string, i: number) => rows.filter((x) => x[b.key] === name)[before(i, name)]; // MJ Life runs some scenarios twice
  const rows = watch.map((w, i) => {
    const m = nth(simRows, w[b.key]!, i), g = nth(garmin, w[b.key]!, i);
    return { [b.key]: w[b.key], ...Object.fromEntries(b.metrics.map((k) => [k, { watch: w[k], sim: m?.[k] ?? null, garmin: g?.[k] ?? null }])) };
  });
  writeFileSync(join(labDir(device), `${b.id}.json`), JSON.stringify(rows, null, 2));
  const out = [`${b.title}: watch / simulator / Garmin's simulator`];
  for (const r of rows) for (const k of b.metrics) {
    const v = r[k] as any;
    const mark = v.sim === v.watch ? "same" : "DIFF";
    out.push(`  ${b.key}=${r[b.key]} ${mark}\n    watch:  ${v.watch}${v.sim !== v.watch ? `\n    mj:     ${v.sim}` : ""}${v.garmin !== null && v.garmin !== v.watch ? `\n    garmin: ${v.garmin}` : ""}`);
  }
  return out.join("\n");
}

const caseLinesById = (run: string) => new Map([...run.matchAll(/^#Z (\d+) (.*)$/gm)].map((m) => [Number(m[1]), `${m[1]} ${m[2]}`]));

// The fuzz stage: chunk checksums against Garmin's (built in at calibration),
// then the cases of every chunk where the watch or this simulator differs.
function readDigestBench(device: string, b: Bench, text: string, sim: ProbeSim): string {
  // A run that died part way (the app closed) still has every chunk up
  // to the one that killed it: read those.
  let run = benchRun(text, b.id);
  let partial = "";
  let firstUnrunId = Infinity;
  if (!run) {
    const at = text.lastIndexOf(`#B begin ${b.id}`);
    if (at >= 0) {
      run = text.slice(at + `#B begin ${b.id}`.length);
      const last = [...run.matchAll(/^#B c=(\d+)/gm)].pop();
      firstUnrunId = last ? (Number(last[1]) + 1) * 64 : 0;
      partial = ` (partial: the run stopped after chunk ${last?.[1] ?? "?"}; the next one, cases ${firstUnrunId}+, never reported)`;
    }
  }
  const cal = readCalibration();
  if (!run) return `${b.id}: no complete run in ${PROBE_LOG} yet`;
  if (!cal) return `${b.id}: no calibration (run mj fuzz watch)`;
  const watch = benchLines(run, b.key), wz = caseLinesById(run);
  const simRun = benchRun(sim.text, b.id) ?? "";
  const mz = caseLinesById(simRun);
  const known = readWatchCases();
  const garmin = (id: number) => cal.garmin[id] ?? null;
  // Both print a chunk's lines only where it differs from what the bench expects: the watch's last known lines.
  const expected = (id: number) => expectedLine(cal, known, id) ?? null;
  const mine = (id: number) => mz.get(id) ?? expected(id);
  const changedChunks = new Set([...wz.keys()].map((id) => Math.floor(id / CHUNK)));
  const ids = new Set([...wz.keys(), ...mz.keys(), ...Object.keys(known).map(Number)]);
  const rows: { id: number; what: string; watch: string | null; garmin: string | null; mj: string | null }[] = [];
  for (const id of [...ids].filter((id) => id < firstUnrunId).sort((x, y) => x - y)) {
    const w = wz.get(id) ?? (changedChunks.has(Math.floor(id / CHUNK)) ? garmin(id) : expected(id)), g = garmin(id), m = mine(id);
    if (w !== g || m !== w) rows.push({ id, what: describeCase(id), watch: w, garmin: g, mj: m });
  }
  writeFileSync(join(labDir(device), `${b.id}.json`), JSON.stringify(rows, null, 2));
  const nowKnown = { ...known };
  for (const id of Object.keys(nowKnown)) if (changedChunks.has(Math.floor(Number(id) / CHUNK))) delete nowKnown[id];
  for (const r of rows) if (r.watch !== null && r.watch !== r.garmin) nowKnown[r.id] = r.watch;
  if (device === MEASURED_DEVICE) writeWatchCases(nowKnown);
  const badW = new Set(rows.filter((r) => r.watch !== r.garmin).map((r) => Math.floor(r.id / CHUNK))).size;
  const vsW = rows.filter((r) => r.mj !== r.watch), gvsW = rows.filter((r) => r.garmin !== r.watch);
  const out = [`${b.title}${partial}: ${watch.length} chunks, ${changedChunks.size} changed since the last read; the watch differs from Garmin's simulator in ${badW}; ${gvsW.length} cases differ watch/Garmin, ${vsW.length} watch/mj`];
  for (const r of vsW.slice(0, 40)) out.push(`  #${r.id} ${r.what}\n    watch:  ${r.watch}\n    mj:     ${r.mj}${r.garmin !== r.watch ? `\n    garmin: ${r.garmin}` : ""}`);
  return out.join("\n");
}

function readBench(device: string, b: Bench, text: string, probeSim: ProbeSim): string {
  const run = benchRun(text, b.id);
  const watch = run ? benchLines(run, b.key) : [];
  if (!watch.length) return `${b.id}: no complete run in ${PROBE_LOG} yet (MJ Probe runs it after the probe; look for "#B done")`;
  const simRun = benchRun(probeSim.text, b.id);
  if (!simRun) return `${b.id}: the simulator did not finish the bench (${probeSim.stopped ?? "timed out"})`;
  const sim = benchLines(simRun, b.key);
  const rows = watch.map((w) => {
    const m = sim.find((x) => x[b.key] === w[b.key]);
    return { [b.key]: w[b.key], ...Object.fromEntries(b.metrics.map((k) => [k, { watch: Number(w[k]), sim: m ? Number(m[k]) : null, ratio: m ? Math.round((Number(m[k]) / Number(w[k])) * 100) / 100 : null }])) };
  });
  writeFileSync(join(labDir(device), `${b.id}.json`), JSON.stringify(rows, null, 2));
  const lines = rows.map((r) => `  ${b.key}=${r[b.key]}  ` + b.metrics.map((k) => { const v = r[k] as any; return `${k} watch ${v.watch} sim ${v.sim ?? "-"} (${v.ratio ?? "-"}x)`; }).join("  "));
  return [`${b.title}: simulator / watch`, ...lines].join("\n");
}

// MJ Persist's first answer (1 UP: the stripes stayed, 2 DOWN: black) goes into the profile, which the simulator follows.
function recordScreenKept(device: string, text: string): string | null {
  const m = [...text.matchAll(/^#B s=stripes a=(\d)/gm)].pop();
  if (!m || (m[1] !== "1" && m[1] !== "2")) return null;
  const file = join(ROOT, "profiles", `${device}.json`);
  if (!existsSync(file)) return null;
  const p = JSON.parse(readFileSync(file, "utf8"));
  const kept = m[1] === "1";
  p.facts = { ...(p.facts ?? {}), screenKeptBetweenUpdates: kept, screenKeptBetweenUpdatesFrom: `MJ Persist, read ${new Date().toISOString().slice(0, 10)}` };
  writeFileSync(file, JSON.stringify(p, null, 2));
  return `MJ Persist: the screen ${kept ? "keeps" : "does not keep"} the last frame between updates (profiles/${device}.json facts.screenKeptBetweenUpdates)`;
}

const firstBenches = BENCHES.filter((b) => b.runsBeforeProbe);
const laterBenches = BENCHES.filter((b) => !b.runsBeforeProbe);
const benchMinutes = Math.ceil(BENCHES.reduce((s, b) => s + b.approxWatchSeconds, 0) / 60);
const SIMULATED_SECONDS_PER_LOOP_TEST = 0.33;
const PROBE_FIXED_SECONDS = 60;
const probeMinutes = Math.ceil((LOOPS.length * SIMULATED_SECONDS_PER_LOOP_TEST + PROBE_FIXED_SECONDS) / 60);

function writeCosts(path: string, fit: Record<string, Cost>): string {
  const profile = JSON.parse(readFileSync(path, "utf8"));
  Object.assign(profile.costs, fit);
  writeFileSync(path, JSON.stringify(profile, null, 2));
  return `wrote ${Object.entries(fit).map(([k, c]) => `${k} = ${c.us} µs`).join(", ")} to ${path}`;
}

const pulledCrashes = () => appCrashes(["CIQ_LOG.BAK", "CIQ_LOG.YML", "CIQ_LOG.TXT"].map((f) => join(LOG_DIR, f)).filter((f) => existsSync(f)).map((f) => readFileSync(f, "utf8")));

async function buildDemo(device: string, dir: string, name: string, jungle?: string): Promise<LabBuild> {
  const prg = join(dir, "bin", `${name}.prg`);
  const b = await buildAsync(dir, { device, jungle, out: prg, release: true, tryDevice: true });
  if (!b.ok) throw new Error(`${name} didn't compile: ${b.errors.map((e) => e.message).join("; ") || b.raw}`);
  return { prg };
}

async function install(e: Experiment, device: string, from?: string): Promise<string> {
  if (e.push) return e.push(device, from);
  const { prg, report } = await e.build!(device, from);
  const r = await deviceRun(["push", prg]);
  if (!r.ok) throw new Error(`install failed: ${r.error}`);
  return `${report ? `${report}\n` : ""}installed ${basename(prg, ".prg")}`;
}

// The watch keeps an app's log only where its .TXT exists.
function stageForWatch(device: string, prg: string): string {
  const apps = join(labDir(device), "GARMIN", "Apps"), name = basename(prg, ".prg").toUpperCase();
  mkdirSync(join(apps, "LOGS"), { recursive: true });
  copyFileSync(prg, join(apps, `${name}.PRG`));
  writeFileSync(join(apps, "LOGS", `${name}.TXT`), "");
  return join(apps, `${name}.PRG`);
}

export function mjFractionPages(prg: string, device: string) {
  const s = new Session(prg, { deviceId: device }).start(), pages = [];
  for (s.sim.runFor(1000); !s.sim.exited; s.run("press enter; wait 1s")) {
    const { w, h, px } = s.sim.screen.quantised(s.sim.profile.channelBits);
    pages.push({ w, h, px: px.slice() });
  }
  return pages;
}

export const edgePicture = (device: string, page: number) => join(EDGES_DIR, "watch", `${device}-page${page + 1}.png`);

function pagesOf(prg: string, device: string) {
  const s = new Session(prg, { deviceId: device }).start(), pages: Pixels[] = [];
  for (s.sim.runFor(1000); !s.sim.exited; s.run("press enter; wait 1s")) {
    if (s.sim.crash) throw new Error(`the app crashed on its page ${pages.length + 1} in mj: ${s.sim.crash.kind}`);
    const { w, h, px } = s.sim.screen.quantised(s.sim.profile.channelBits);
    pages.push({ w, h, px: px.slice() });
  }
  return { pages, log: s.sim.log.map((l) => l.text) };
}

export function mjEdges(prg: string, device: string) {
  const { pages, log } = pagesOf(prg, device);
  return { pages, cases: edgeCases(log) };
}

export const fontPicture = (device: string, page: number) => join(FONTSHEET_DIR, "watch", `${device}-page${page + 1}.png`);

export const fontSizes = (device: string) => join(FONTSHEET_DIR, "watch", `${device}-sizes.txt`);

export function mjFontSheet(prg: string, device: string) {
  const { pages, log } = pagesOf(prg, device);
  return { pages, cases: textCases(log), metrics: log.filter((l) => l.startsWith("FONT ")) };
}

function keepPictures(watch: Map<number, Pixels>, file: (page: number) => string) {
  mkdirSync(dirname(file(0)), { recursive: true });
  for (const [page, { w, h, px }] of watch) writeFileSync(file(page), encodePNG(w, h, px, false));
}

async function newestPages(mj: Pixels[], pageOf: (shot: Pixels) => number | undefined): Promise<Map<number, Pixels>> {
  const watch = new Map<number, Pixels>();
  for await (const { picture } of newestPictures(PICTURES_TO_TRY)) {
    const page = picture && picture.w === mj[0]!.w && picture.h === mj[0]!.h ? pageOf(picture) : undefined;
    if (picture && page !== undefined && !watch.has(page)) watch.set(page, picture);
    if (watch.size === mj.length) break;
  }
  return watch;
}

export const EXPERIMENTS: Experiment[] = [
  {
    id: "fontsheet",
    needsCiq: "5.0.0",
    isMeasured: ({ id }) => existsSync(fontPicture(id, 0)),
    title: "FontSheet: does every font have the watch's size and pixels: system and number fonts, accents, and each getVectorFont face at many sizes?",
    minutes: 2,
    watchInstructions: (device) =>
      `Needs you, about 2 minutes. Open FontSheet and take a screenshot with ${screenshotHow(device)}, then press START for the next page. The white squares at the top count the pages, and after the last one it closes by itself.`,
    build: (device) => buildDemo(device, FONTSHEET_DIR, "FontSheet"),
    async read(device, offline) {
      await pullLog("FONTSHEET", LOG_DIR, offline);
      const file = join(LOG_DIR, "FONTSHEET.TXT");
      if (!existsSync(file)) return "no FontSheet log yet";
      const sizes = new Map(readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.startsWith("FONT ")).map((l) => [l.split(" ")[1]!, l]));
      if (!sizes.size) return "no FONT metric lines in FONTSHEET.TXT yet";
      const { prg } = await buildDemo(device, FONTSHEET_DIR, "FontSheet"), { pages, cases, metrics } = mjFontSheet(prg, device);
      const inMj = new Map(metrics.map((l) => [l.split(" ")[1]!, l])), apart = [...new Set([...sizes.keys(), ...inMj.keys()])].filter((name) => sizes.get(name) !== inMj.get(name));
      const out = [`FontSheet: ${sizes.size} font metric lines, ${apart.length} differ from mj`, ...apart.map((name) => `  watch: ${sizes.get(name) ?? "-"}\n  mj:    ${inMj.get(name) ?? "-"}`)];
      if (offline) return [...out, "its letters are in its screenshots: read them with the watch plugged in"].join("\n");
      const watch = await newestPages(pages, (shot) => edgePage(shot, pages.length));
      if (!watch.size) return [...out, `none of the newest ${PICTURES_TO_TRY} screenshots shows FontSheet`].join("\n");
      out.push(edgesReport(watch, pages, cases, "FontSheet's pictures", "texts"));
      if (watch.size < pages.length) return out.join("\n");
      keepPictures(watch, (page) => fontPicture(device, page));
      writeFileSync(fontSizes(device), `${[...sizes.values()].join("\n")}\n`);
      return [...out, "kept this watch's pictures and sizes in fixtures/fontsheet/watch: test/fontsheet.test.ts now holds mj to them"].join("\n");
    },
  },
  {
    id: "turned",
    needsCiq: "5.0.0",
    title: "MJ Turned Text: does the watch put turned and curved letters where Garmin's simulator does?",
    measuredIn: "2026-12-28",
    minutes: 2,
    watchInstructions: (device) =>
      `Needs you, about 2 minutes. Open MJ Turned Text and take a screenshot with ${screenshotHow(device)}. Press DOWN for the next page and screenshot that too, until it says All done (7 pages). Press BACK.`,
    build: (device) => buildDemo(device, TURNED_DIR, "TurnedText", join(TURNED_DIR, "watch.jungle")),
    async read(_device, offline) {
      await pullLog("TURNEDTEXT", LOG_DIR, offline);
      const file = join(LOG_DIR, "TURNEDTEXT.TXT");
      if (!existsSync(file)) return "no MJ Turned Text log yet";
      return `${readFileSync(file, "utf8").trim()}\nThe letters are in the screenshots: pull them with \`mj device pull\`.`;
    },
  },
  {
    id: "fractions",
    needsCiq: "4.0.0",
    title: "MJ Fractions: does the watch drop fractions of a pixel in every drawing call, as Garmin's simulator does?",
    measuredIn: "2026-12-29",
    minutes: 1,
    watchInstructions: (device) => {
      const { width, height } = loadProfile(device);
      return `Needs you, about a minute. Open MJ Fractions and take a screenshot with ${screenshotHow(device)}, then press START for the next page. After ${fractionPages(width, height)} pages it closes by itself.`;
    },
    build: (device) => buildDemo(device, FRACTIONS_DIR, "Fractions"),
    async read(device, offline) {
      if (offline) return "MJ Fractions' results are in its screenshots: read them with the watch plugged in";
      await pullLog(FRACTIONS_LOG, LOG_DIR, offline);
      if (!existsSync(join(LOG_DIR, `${FRACTIONS_LOG}.TXT`))) return "MJ Fractions hasn't run on the watch yet";
      const { prg } = await buildDemo(device, FRACTIONS_DIR, "Fractions"), mj = mjFractionPages(prg, device), watch = await newestPages(mj, fractionPage);
      return watch.size ? fractionsReport(watch, mj) : `none of the newest ${PICTURES_TO_TRY} screenshots shows MJ Fractions`;
    },
  },
  {
    id: "edges",
    needsCiq: "4.0.0",
    isMeasured: ({ id }) => existsSync(edgePicture(id, 0)),
    title: "MJ Edges: which pixels does the watch paint for circles of every size, thick and slanted lines, see-through and textured shapes, and small text?",
    minutes: 1,
    watchInstructions: (device) =>
      `Needs you, about a minute. Open MJ Edges and take a screenshot with ${screenshotHow(device)}, then press START for the next page. The white squares at the top count the pages, and after the last one it closes by itself.`,
    build: (device) => buildDemo(device, EDGES_DIR, "Edges"),
    async read(device, offline) {
      if (offline) return "MJ Edges' results are in its screenshots: read them with the watch plugged in";
      await pullLog(EDGES_LOG, LOG_DIR, offline);
      if (!existsSync(join(LOG_DIR, `${EDGES_LOG}.TXT`))) return "MJ Edges hasn't run on the watch yet";
      const { prg } = await buildDemo(device, EDGES_DIR, "Edges"), { pages, cases } = mjEdges(prg, device), watch = await newestPages(pages, (shot) => edgePage(shot, pages.length));
      if (!watch.size) return `none of the newest ${PICTURES_TO_TRY} screenshots shows MJ Edges`;
      const report = edgesReport(watch, pages, cases);
      if (watch.size < pages.length) return report;
      keepPictures(watch, (page) => edgePicture(device, page));
      return `${report}\nkept this watch's pictures in fixtures/edges/watch: test/edges.test.ts now holds mj to them`;
    },
  },
  {
    id: "size",
    title: "MJ Size: does a PRG of 4 to 24 MB install and run, with the size in extended code, in resources, or both?",
    requiresApi: ["Toybox", "Audio"],
    measuredIn: "2026-11-29",
    minutes: 10,
    watchInstructions: `Needs you, about 10 minutes. After unplugging, open the apps list and note which of the ${SIZE_APPS.length} 'MJ Size' apps are there (${SIZE_APPS.map((a) => `${a.kind} ${a.mb}`).join(", ")} MB). Open each one that is, wait until it says 'done' (a few seconds), and press BACK. Tell Claude which were missing, refused to open, or showed an error.`,
    async push(device) {
      const apps = buildSizeApps(device);
      const out: string[] = [];
      for (const a of apps) {
        const r = await deviceRun(["push", a.prg]);
        out.push(`${sizeAppName(a.kind, a.mb)}: ${r.ok ? "installed" : `install failed: ${r.error}`}`);
      }
      return out.join("\n");
    },
    async read(_device, offline) {
      const out = ["kind  MB   PRG MB  init->frame  used at start  code first/last/middle ms  resource first/last/middle ms"];
      for (const { kind, mb } of SIZE_APPS) {
          const name = sizeLogName(kind, mb);
          try {
            await pullLog(name, LOG_DIR, offline);
          } catch (err) {
            out.push(`${kind.padEnd(5)} ${String(mb).padStart(2)}  ${(err as Error).message}`);
            continue;
          }
          const file = join(LOG_DIR, `${name}.TXT`);
          const prgMb = (readPrgBytes(join(SIZE_DIR, sizeAppName(kind, mb), "bin", `${sizeAppName(kind, mb)}.prg`)) / 2 ** 20).toFixed(1);
          if (!existsSync(file) || !readFileSync(file, "utf8").includes("#Z init")) {
            out.push(`${kind.padEnd(5)} ${String(mb).padStart(2)}  ${prgMb.padStart(6)}  never ran`);
            continue;
          }
          const z = readSizeLog(readFileSync(file, "utf8"));
          const ms = (k: string) => /ms=(\d+)/.exec(z[`call ${k}`] ?? "")?.[1] ?? (z[`call ${k}`] ? "err" : "-");
          out.push(`${kind.padEnd(5)} ${String(mb).padStart(2)}  ${prgMb.padStart(6)}  ${(/sinceInit=(\d+)/.exec(z.firstUpdate ?? "")?.[1] ?? "-").padStart(8)} ms  ${(/used=(\d+)/.exec(z.start ?? "")?.[1] ?? "-").padStart(10)}  ${ms("first")}/${ms("last")}/${ms("middle")}  ${ms("resFirst")}/${ms("resLast")}/${ms("resMiddle")}${z.done ? "" : "  (no done)"}`);
      }
      return out.join("\n");
    },
  },
  {
    id: "audio",
    title: "MJ Audio: when the audio output goes cold, what a warm play costs after each silence, Opus against WAV, replaying a clip",
    requiresApi: ["Toybox", "Audio"],
    measuredIn: "2026-11-23",
    minutes: 4,
    watchInstructions: "Needs nobody: open MJ Audio and leave it about 4 minutes, until it says 'done'. It plays short beeps many times and a tune several times.",
    async build(device) {
      writeAudioApp(device);
      return buildDemo(device, AUDIO_APP_DIR, "MJAudio");
    },
    async read(device, offline) {
      await pullLog("MJAUDIO", LOG_DIR, offline);
      const file = join(LOG_DIR, "MJAUDIO.TXT");
      if (!existsSync(file)) return "no MJ Audio log yet";
      const log = parseProbeLog(readFileSync(file, "utf8"));
      const out = Object.entries(log.async).flatMap(([test, lines]) => lines.map((l) => `  ${test} ${l}`));
      if (!log.complete) return ["MJ Audio didn't finish (no '#I done'): profile not changed", ...out].join("\n");
      const path = join(ROOT, "profiles", `${device}.json`);
      const profile = JSON.parse(readFileSync(path, "utf8"));
      const moved = otherFirmware("MJ Audio", log.firmware?.firmware, profile);
      if (moved) return [moved, ...out].join("\n");
      const report: string[] = [];
      fitAudioWarmth(log.async, profile.costs, (profile.facts ??= {}), report);
      writeFileSync(path, JSON.stringify(profile, null, 2));
      return [`MJ Audio: wrote facts.audioColdAfterMs = ${profile.facts.audioColdAfterMs} and the Opus results to ${path}`, ...report, ...out].join("\n");
    },
  },
  {
    id: "pool",
    title: "MJ Pool: how big the graphics pool is in 16-bit and default buffers, what a load past it does, when dropped bitmaps come back and which go first, whether one resource loaded twice shares a copy, and how a held set of frames bigger than the pool plays",
    minutes: 2,
    watchInstructions: "Needs nobody: open MJ Pool and leave it until it says 'done' (about 2 minutes). If it closes by itself, open it again: it carries on after the step that stopped it.",
    async build(device) {
      writePoolApp(device);
      return buildDemo(device, POOL_APP_DIR, "MJPool");
    },
    async read(device, offline) {
      await pullLog(POOL_LOG, LOG_DIR, offline);
      const log = join(LOG_DIR, `${POOL_LOG}.TXT`);
      if (!existsSync(log)) return "no MJ Pool log yet";
      const text = readFileSync(log, "utf8");
      const fit = fitPool(text);
      const path = join(ROOT, "profiles", `${device}.json`);
      if (!fit || !existsSync(path)) return `${readPool(text)}\n(profile not changed: ${fit ? "this watch has none yet" : "the run doesn't bound the pool"})`;
      const profile = JSON.parse(readFileSync(path, "utf8"));
      (profile.limits ??= {}).graphicsPool = fit.bytes;
      profile.olderFirmware = withoutOldLabels(profile, { graphicsPool: fit.bytes });
      (profile.facts ??= {}).graphicsPool = `at least ${fit.atLeast}, less than ${fit.below} bytes (MJ Pool)`;
      writeFileSync(path, JSON.stringify(profile, null, 2));
      return `${readPool(text)}\nwrote limits.graphicsPool = ${fit.bytes} to ${path}`;
    },
  },
  {
    id: "film",
    title: "MJ Film: what loading and first drawing a film frame costs by packing, size and content, with the pool empty or full and with and without music, and how fast Monkey Motion plays",
    minutes: 6,
    watchInstructions: "Needs nobody: open MJ Film, lay the watch face up and leave it until it says 'done' (about 5 minutes; a tune plays twice). If it closes by itself, open it again: it carries on after the step that stopped it.",
    async build(device) {
      writeFilmApp(device);
      return buildDemo(device, FILM_APP_DIR, FILM_APP);
    },
    async read(device, offline) {
      await pullLog(FILM_LOG, LOG_DIR, offline);
      const log = join(LOG_DIR, `${FILM_LOG}.TXT`);
      if (!existsSync(log)) return "no MJ Film log yet";
      const watch = parseFilmLog(readFileSync(log, "utf8"));
      if (!watch) return "no '#F begin' in the MJ Film log yet";
      const prg = join(FILM_APP_DIR, "bin", `${FILM_APP}.prg`);
      if (!existsSync(prg)) return "MJ Film log found, but not the build it came from (run mj lab push film first)";
      const stored = storedBitmaps(prg, device);
      const path = join(ROOT, "profiles", `${device}.json`);
      const profile = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
      const firmware: string | undefined = watch.firmware ?? profile?.measuredOn?.firmware;
      const moved = profile && otherFirmware("MJ Film", firmware, profile);
      const fit = profile && firmware && !moved ? fitDecode(device, watch, stored, firmware) : null;
      const head = [moved || "MJ Film has no complete silent pass, or this watch has no profile yet: profile not changed"];
      if (fit) {
        Object.assign(profile.costs, fit.costs);
        (profile.facts ??= {}).decodeFirmware = firmware;
        writeFileSync(path, JSON.stringify(profile, null, 2));
        head.splice(0, 1, `decode costs, written to ${path}:`, ...fit.report.map((l) => `  ${l}`));
      }
      const r = filmReport(device, watch, simFilmLog(prg, device), stored);
      writeFileSync(join(labDir(device), "film.json"), JSON.stringify(r.json, null, 2));
      return [...head, r.text].join("\n");
    },
  },
  {
    id: "speed",
    showsLogAsDots: speedNeedsDots,
    title: "MJ Speed: times several hundred random scenes and sweeps presentation, transparency, small sprites, layers, first draws, drawing into buffers and the calls mj guesses",
    minutes: 18,
    watchInstructions: (device, from) => {
      const whole = from === undefined, ends = speedNeedsDots(device, from) ? "until it says 'done'" : "to close by itself";
      return `Needs nobody: turn on Do Not Disturb, open MJ Speed once, lay the watch face up and leave it ${ends} (about ${speedMinutes(device, from)} min${whole ? "; a tune plays near the end" : ""}).${whole ? " The most useful parts run first, so stopping early with BACK still helps." : ""} Then plug the watch in: \`mj lab read speed\` says whether it finished, and whether to open it again to carry on.`;
    },
    build: async (device, from) => ({ prg: SPEED_PRG, report: speedIsBuilt(device, from) ? "already built and checked" : (await buildSpeedApp(device, from)).report }),
    async read(device, offline) {
      await pullLongLog("MJSPEED", LOG_DIR, device, offline, undefined, builtSpeedNeedsDots(device));
      const log = join(LOG_DIR, `${SPEED_LOG}.TXT`);
      if (!existsSync(log)) return "no MJ Speed log yet";
      const path = join(ROOT, "profiles", `${device}.json`);
      const saved = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
      const { text, json, refit, textFit } = readSpeed(readFileSync(log, "utf8"), device, saved);
      const file = join(labDir(device), "speed.json");
      writeFileSync(file, JSON.stringify({ ...json, refit }));
      const out = [text, "", `Every cell, with its pixels and first draws: ${file}`, ""];
      const save = () => {
        if (!textFit) return [];
        Object.assign(saved.costs, textFit.costs);
        const { firmware } = saved.measuredOn, facts = (saved.facts ??= {});
        facts.speedTextFirmware = { ...facts.speedTextFirmware, ...Object.fromEntries(Object.keys(textFit.costs).map((key) => [key, firmware])) };
        writeFileSync(path, JSON.stringify(saved, null, 2));
        return [`costs of text, written to ${path}:`, textFit.report];
      };
      if (typeof refit === "string") return [...out, ...save(), `other costs not changed: ${refit}`].join("\n");
      const { before, after } = refit.heldOut, percent = (x: number) => `${(100 * x).toFixed(2)}%`;
      const errors = `on the scenes left out of the fit, the refitted costs are off by ${percent(after)} and the profile's by ${percent(before)}`;
      out.push(...refit.report);
      const changed = refit.better ? refit.costs : refit.recheckedOlder;
      if (!Object.keys(changed).length) return [...out, ...save(), `other costs not changed: ${errors}`].join("\n");
      Object.assign(saved.costs, changed);
      (saved.facts ??= {}).speedFirmware = saved.measuredOn.firmware;
      writeFileSync(path, JSON.stringify(saved, null, 2));
      return [...out, ...save(), refit.better ? `costs written to ${path}: ${errors}` : `kept the costs from the older firmware and marked them as checked on ${saved.measuredOn.firmware} in ${path}: ${errors}`].join("\n");
    },
  },
  {
    id: "pages",
    needsCiq: "5.1.0",
    title: "MJ Pages: is (:extendedCode) charged to app memory, and what does running from its pages cost?",
    minutes: 1,
    watchInstructions: "Needs nobody: open MJ Pages and leave it until it says 'done' (under a minute).",
    async build(device) {
      writePagesApp(device);
      return buildDemo(device, PAGES_APP_DIR, "MJPages");
    },
    async read(device, offline) {
      await pullLog(PAGES_LOG, LOG_DIR, offline);
      const log = join(LOG_DIR, `${PAGES_LOG}.TXT`);
      if (!existsSync(log)) return "no MJ Pages log yet";
      const prg = join(PAGES_APP_DIR, "bin", "MJPages.prg");
      if (!existsSync(prg)) return "MJ Pages log found, but not the build it came from (run mj lab push pages first)";
      const p = parsePrg(new Uint8Array(readFileSync(prg)));
      return readPages(readFileSync(log, "utf8"), mjPagesLines(prg, device), p.code.length - (p.extCodeBase ?? p.code.length));
    },
  },
  {
    id: "mix",
    title: "MJ Mix: does the watch's music player keep playing over an app's sound effects?",
    requiresApi: ["Toybox", "Audio"],
    measuredIn: "2026-11-23",
    minutes: 2,
    watchInstructions: "Needs you, and a track in the watch's music player (skip it if the watch has no music). Start a track in the music player, then open MJ Mix. It beeps every second; after about 8 s it asks what the music did (UP kept playing, DOWN stopped, START got quieter). It then stops the beeps and asks again. Press BACK to leave MJ Mix and tell Claude whether the music came back by itself.",
    build: (device) => buildDemo(device, MIX_DIR, "MJMix"),
    async read(_device, offline) {
      await pullLog("MJMIX", LOG_DIR, offline);
      const log = join(LOG_DIR, "MJMIX.TXT");
      if (!existsSync(log)) return "no MJ Mix log yet";
      const lines = readFileSync(log, "utf8").split("\n").filter((l) => l.startsWith("#M "));
      const answers = ["none", "UP", "DOWN", "START"];
      const said = lines.filter((l) => /^#M q=/.test(l)).map((l) => { const m = /q=(\d) a=(\d)/.exec(l)!; return `  ${m[1] === "0" ? "during the beeps" : "after the beeps"}: ${answers[Number(m[2])]}`; });
      const plays = lines.filter((l) => l.startsWith("#M play")).map((l) => Number(/ms=(\d+)/.exec(l)?.[1]));
      return [`MJ Mix: ${plays.length} beeps, play() ${Math.min(...plays)}-${Math.max(...plays)} ms`, ...said].join("\n");
    },
  },
  {
    id: "drag",
    title: "MJ Drag: what a finger dragging on the screen costs an app's frames, by frame length, draw kind, loop style and finger",
    isMeasured: ({ id, costs, costsFrom }) => costsFrom === id && costs["drag.event"]?.source === "watch",
    minutes: 6,
    watchInstructions: "Needs you, about 5 minutes, with the watch on a table. Open MJ Drag and follow the prompt at the top of the screen, with your finger in the lower half; each one changes with a buzz. HANDS OFF: lift your finger. FAST CIRCLES: big fast circles, about two a second. WIGGLE: short quick left-right wiggles, a few times a second, like steering hard. STEER: slow left-right sweeps across the screen, about one a second, like steering a gentle bend. HOLD STILL: rest a finger on the screen without moving it. Keep a moving finger moving for the whole prompt. It shows 'done' after 65 prompts. Press BACK.",
    build: (device) => buildDemo(device, DRAG_DIR, "MJDrag"),
    async read(device, offline) {
      await pullLog(DRAG_LOG, LOG_DIR, offline);
      const log = join(LOG_DIR, `${DRAG_LOG}.TXT`);
      if (!existsSync(log)) return "no MJ Drag log yet";
      const latest = readFileSync(log, "utf8").split("#D begin").at(-1) ?? "";
      const watch = dragRows(latest);
      if (!watch.length) return "no #D lines in MJDRAG.TXT yet";
      const fit = latest.includes("#D done") ? fitDrag(watch, loadProfile(device).costs.frameMin!.us / 1000) : null;
      const path = join(ROOT, "profiles", `${device}.json`);
      const head: string[] = [];
      if (!fit) head.push("MJ Drag didn't finish, or counted no drag events: profile not changed");
      else if (existsSync(path)) {
        head.push(writeCosts(path, fit));
      }
      const prg = join(DRAG_DIR, "bin", "MJDrag.prg");
      const b = await buildAsync(DRAG_DIR, { device, out: prg, release: true });
      const sim = b.ok ? simDragRows(prg, device, watch) : [];
      writeFileSync(join(labDir(device), "drag.json"), JSON.stringify({ watch, sim }, null, 2));
      return [...head, dragReport(watch, sim)].join("\n");
    },
  },
  {
    id: "finger",
    title: "MJ Finger: can an app read a moving finger, the wrist or a breath without the cost of drag events?",
    measuredIn: "2026-12-18",
    requiresApi: ["Toybox", "Audio"],
    needsCiq: "6.0.3",
    minutes: 4,
    watchInstructions: "Needs you, about 3.5 minutes. Open MJ Finger and do the one thing written at the top of the screen; it buzzes when that changes. Keep drawing circles until the first buzz. The green ring shows how far it is.",
    build: (device) => buildDemo(device, FINGER_DIR, "MJFinger"),
    async read(device, offline) {
      await pullLog(FINGER_LOG, LOG_DIR, offline);
      const log = join(LOG_DIR, `${FINGER_LOG}.TXT`);
      if (!existsSync(log)) return "no MJ Finger log yet";
      const lines = readFileSync(log, "utf8").split("#F begin").at(-1)!.split(/\r?\n/).filter((l) => /^#[FPWMN] /.test(l) && !l.startsWith("#F go "));
      if (!lines.length) return "MJ Finger was opened, but no finger moved";
      const fit = fitFinger(lines.join("\n"));
      const path = join(ROOT, "profiles", `${device}.json`);
      return [...(fit && existsSync(path) ? [writeCosts(path, fit)] : []), ...lines].join("\n");
    },
  },
  {
    id: "feel",
    needsCiq: "6.0.3",
    title: "MJ Feel: steering by touch, by compass and by breath, and whether a busy app or music freezes the compass",
    requiresApi: ["Toybox", "Audio"],
    minutes: 3,
    watchInstructions: "Needs you, about 3 minutes. Open MJ Feel. START or DOWN goes to the next screen, UP goes back, BACK leaves. 1. Hold the left or right side of the screen: the view turns while you hold. 2. Keep turning the watch slowly until it says which parts froze, 24 seconds. 3. Turn around slowly: the view follows; tap to make the way you hold the watch the middle. 4. Blow on the watch.",
    build: (device) => buildDemo(device, FEEL_DIR, "MJFeel"),
    async read(_device, offline) {
      await pullLog(FEEL_LOG, LOG_DIR, offline);
      const log = join(LOG_DIR, `${FEEL_LOG}.TXT`);
      if (!existsSync(log)) return "no MJ Feel log yet";
      const lines = readFileSync(log, "utf8").split("#V begin").at(-1)!.split(/\r?\n/).filter((l) => /^#[VHBC] /.test(l));
      return lines.join("\n") || "MJ Feel was opened, but no screen was used";
    },
  },
  {
    id: "glow",
    title: "MJ Glow: does the screen drive a small bright shape harder than a full bright screen?",
    minutes: 3,
    watchInstructions: "Needs you, a phone and a dark room, about 3 minutes. On the watch, turn auto brightness off and set a middle brightness. Prop the phone so it can't move, with the watch filling most of the picture. Turn HDR video off, open MJ Glow, press DOWN once for the white circle, and lock focus and exposure on it with the exposure turned down until the white isn't blown out. Start filming, press START, keep still until it says 'done' (37 seconds), then stop filming. UP and DOWN turn the pages to look at by eye: small and full white, pure and softer green, colours, circles without and with a painted glow, greys. Copy the film to the Mac and run `bun tools/glow.ts FILM`.",
    build: (device) => buildDemo(device, GLOW_DIR, "MJGlow"),
    async read(device, offline) {
      await pullLog(GLOW_LOG, LOG_DIR, offline);
      const log = join(LOG_DIR, `${GLOW_LOG}.TXT`);
      if (!existsSync(log)) return "no MJ Glow log yet";
      const run = parseGlowLog(readFileSync(log, "utf8"));
      if (!run) return "MJ Glow has no finished film run in its log";
      return `MJ Glow finished a film run of ${run.steps.length} steps. The result is in the film: bun tools/glow.ts FILM --log ${log} --device ${device}`;
    },
  },
  {
    id: "memory",
    title: "MJ Memory: the app memory each kind of value takes, and what a growing array needs",
    minutes: 1,
    watchInstructions: "Open MJ Memory and wait for 'done' (about 10 seconds). Then press START for the last test, which should crash the app (an IQ! screen, not a restart). Skip it if you don't want that.",
    build: (device) => buildDemo(device, writeMemoryApp(device), "MJMemory"),
    async read(device, offline) {
      await pullLog(MEMORY_LOG, LOG_DIR, offline);
      const log = join(LOG_DIR, `${MEMORY_LOG}.TXT`);
      if (!existsSync(log)) return "no MJ Memory log yet";
      const watch = readFileSync(log, "utf8");
      if (!watch.includes("#M done")) return "MJ Memory has no finished run in its log";
      const { prg } = await buildDemo(device, writeMemoryApp(device), "MJMemory");
      return `MJ Memory on ${device}: ${memoryReport(watch, savedGarminMemory(), mjMemoryRun(prg, device))}`;
    },
  },
  {
    id: "calls",
    title: `MJ Calls, MJ Probe's second part: times ${TIMED_CALLS.filter((c) => c.op).length} Toybox functions by size, so mj charges each its own cost`,
    minutes: 3,
    watchInstructions: "Open MJ Calls. After about 3 minutes it closes by itself: plug the watch back in.",
    isMeasured: ({ facts }, firmware) => !!firmware && facts?.callsFirmware === firmware,
    async build(device) {
      const { prg, lacking } = await buildCallsApp(device);
      return { prg, report: lacking.length ? `the ${device} doesn't have ${lacking.length} of the functions, so they are left out: ${lacking.join(", ")}` : undefined };
    },
    async read(device, offline) {
      await pullLog(CALLS_LOG, LOG_DIR, offline);
      const log = join(LOG_DIR, `${CALLS_LOG}.TXT`);
      if (!existsSync(log)) return "no MJ Calls log yet";
      const watch = readCalls(readFileSync(log, "utf8"), pulledCrashes());
      const { prg, build } = await buildCallsApp(device);
      const path = join(ROOT, "profiles", `${device}.json`);
      const profile = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
      const moved = profile && otherFirmware("MJ Calls", watch.firmware, profile);
      const head = `MJ Calls on ${device}, firmware ${watch.firmware ?? "unknown"}: ${watch.ended}`;
      const other = watch.build !== build;
      if (other) return `${head}. The watch ran build ${watch.build ?? "unknown"} and this checkout makes ${build}: read it from the commit it was pushed from. Profile not changed`;
      const why = moved || (!watch.whole ? "the run isn't whole: profile not changed" : !profile || !watch.firmware ? "this watch has no profile yet, or the log no firmware: profile not changed" : null);
      if (why) return [head, why, ...compareCalls(watch, readCalls(mjCallsRun(prg, device)))].join("\n");
      const fit = fitCalls(prg, device, watch, `MJ Calls ${watch.ranOn}, firmware ${watch.firmware}`);
      Object.assign(profile.costs, fit.costs);
      (profile.facts ??= {}).callsFirmware = watch.firmware;
      const apart = watch.batches.length > 1 ? (watch.batches.at(-1)! - watch.batches[0]!) / (watch.batches.length - 1) : null;
      if (apart) profile.facts.sensorBatchMs = Math.round(apart * 10) / 10;
      writeFileSync(path, JSON.stringify(profile, null, 2));
      return [head, `${Object.keys(fit.costs).length} costs written to ${path}`, ...fit.report].join("\n");
    },
  },
  {
    id: "limits",
    title: "MJ Limits: when the backlight refuses and accepts again, and what trips the watchdog (closes itself a few times)",
    crashes: true,
    requiresApi: ["Toybox.Attention", "backlight"],
    measuredIn: "2026-12-28",
    minutes: 2,
    watchInstructions: "Open MJ Limits. After about a minute it closes by itself: plug the watch back in.",
    build: (device) => buildDemo(device, writeLimitsApp(device), "MJLimits"),
    async read(device, offline) {
      await pullLog(LIMITS_LOG, LOG_DIR, offline);
      const log = join(LOG_DIR, `${LIMITS_LOG}.TXT`);
      if (!existsSync(log)) return "no MJ Limits log yet";
      const { prg } = await buildDemo(device, writeLimitsApp(device), "MJLimits");
      return `MJ Limits on ${device}:\n${limitsReport(readFileSync(log, "utf8"), mjLimitsRun(prg, device).log, mjWorkWithoutWatchdog(prg, device).bytecodesPerPass, pulledCrashes())}`;
    },
  },
  {
    id: "system",
    title: "MJ System: what the watch does around an app (a sync, activities nobody saves, animations, past activities)",
    measuredIn: "2026-12-29",
    minutes: 2,
    watchInstructions: "Open MJ System and leave it alone. The watch may show a sync first. After about 40 seconds the app stops with a crash screen, as planned. Leave that with BACK, wait one minute more, then plug the watch in. Up to three activities of a few seconds may appear in your history: they are the test's, so delete them.",
    build: (device) => buildDemo(device, SYSTEM_DIR, "MJSystem"),
    async read(device, offline) {
      await pullLog(SYSTEM_LOG, LOG_DIR, offline);
      const log = join(LOG_DIR, `${SYSTEM_LOG}.TXT`);
      if (!existsSync(log)) return "no MJ System log yet";
      const { prg } = await buildDemo(device, SYSTEM_DIR, "MJSystem");
      return `MJ System on ${device}:\n${systemReport(readFileSync(log, "utf8"), mjSystemRun(prg, device), pulledCrashes())}`;
    },
  },
  {
    id: "hold",
    title: "MJ Hold: does the watch keep an app suspended while another runs?",
    minutes: 3,
    watchInstructions: "Needs you, before MJ Probe's run. Open every app the same way (hold the apps shortcut key, as you open WristDoom). 1. Open MJ Hold; it says NEW START. 2. Open MJ Probe and press UP within 5 s. 3. Open MJ Hold again: does it say NEW START or CAME BACK? Take a screenshot (BACK + LIGHT). 4. Press BACK in MJ Hold to exit it. 5. Open MJ Probe, press UP within 5 s. 6. Open MJ Hold again (it should say NEW START now) and press BACK.",
    measuredIn: "f51d88cf3d",
    build: (device) => buildDemo(device, HOLD_DIR, "MJHold"),
    async read(_device, offline) {
      await pullLog("MJHOLD", LOG_DIR, offline);
      await pullLog("MJPROBE", LOG_DIR, offline);
      const holdLog = join(LOG_DIR, "MJHOLD.TXT");
      if (!existsSync(holdLog)) return "no MJ Hold log yet";
      const probe = existsSync(PROBE_LOG) ? readFileSync(PROBE_LOG, "utf8") : "";
      return ["MJ Hold and MJ Probe, in watch uptime order:", ...holdTimeline(readFileSync(holdLog, "utf8"), probe).map((l) => `  ${l}`)].join("\n");
    },
  },
  {
    id: "probe",
    showsLogAsDots: true,
    title: `MJ Probe: per-call costs, frames, JPEG playback, sounds, sensors, fonts${BENCHES.length ? `, then ${BENCHES.map((b) => b.id).join(", ")}` : ""}`,
    minutes: probeMinutes + benchMinutes,
    watchInstructions: (device) => `First the part that needs you (about 5 minutes; skip the pages a run already covered): open MJ Probe and press UP within 5 s. That opens the look pages without the run; UP and DOWN turn them, and page 1 comes back round to 22. Take a screenshot of each with ${screenshotHow(device)}: 7 colour charts (drawn directly on top, through one buffer format below), stripes drawn once (do they stay?), anti-aliased floor and ceiling (faint lines?), 3 input pages (press DOWN 5 times on each, about a second apart; the page turns by itself after the fifth; no screenshot needed), 2 pages of 4-bit strips at three widths, 4 pages of see-through red over stripes (pages 15-18), white anti-aliased triangles (page 20, three UPs from page 0), blend modes inside buffers and on bitmap draws (page 21, two UPs from page 0), and colour ramps (page 22, one UP from page 0, for bun tools/dither.ts). Page 19 plays every built-in tone for the Mac's microphone: put the watch next to the Mac, start \`bun tools/tones.ts record --write\` there, then press START on the watch (about a minute, in a quiet room). The watch's tones setting has to be on for it; with it off the page shows 'tones OFF', and a run then checks that playTone stays silent. Press BACK to leave. Then the run, which needs nobody: turn on Do Not Disturb (an alert or the hourly chime lands in the middle of a timing) and open MJ Probe again.${firstBenches.length ? ` It starts with ${firstBenches.map((b) => b.title).join(", ")}: answer its questions on the watch (UP, DOWN or START; about a minute). Then take the watch off and lay it face up, so turning your wrist can't dim or pause it. It` : " Take the watch off and lay it face up, so turning your wrist can't dim or pause it. It"} starts by itself after 5 s, beeps and vibrates, shows test cards and says 'done'${laterBenches.length ? `; then it runs ${laterBenches.map((b) => b.id).join(", ")} by itself until it says 'ALL DONE' in green` : ""}. Don't touch it until then.`,
    async build(device) {
      await probeCli(["build"], { device });
      return { prg: PROBE_PRG };
    },
    async push(device) {
      await probeCli(["push"], { device }); // throws if the copy failed
      const build = existsSync(PROBE_PRG + ".build") ? readFileSync(PROBE_PRG + ".build", "utf8").trim() : "?";
      return `MJ Probe build ${build} is on the watch${BENCHES.length ? `, with ${BENCHES.map((b) => b.id).join(", ")}` : ""}`;
    },
    async read(device, offline) {
      await pullLongLog("MJPROBE", LOG_DIR, device, offline);
      if (!existsSync(PROBE_LOG)) return `no probe log at ${PROBE_LOG}`;
      const out: string[] = [];
      let fitError: Error | undefined;
      try {
        await probeCli(["read", PROBE_LOG], { device });
      } catch (err) {
        fitError = err as Error;
        out.push(`probe: ${fitError.message}`);
      }
      const text = readFileSync(PROBE_LOG, "utf8");
      const ran = [...text.matchAll(/^#I start .*build ([0-9a-f]+)/gm)].pop()?.[1];
      const sim = simulateProbeRun((ran && probeBuild(ran)?.prg) || PROBE_PRG, device);
      if (!fitError) {
        printProbeCompare(text, sim.text, device);
        out.push(`fitted profiles/${device}.json (see the compare table above)`);
      }
      const kept = recordScreenKept(device, text);
      if (kept) out.push(kept);
      for (const b of BENCHES) out.push(b.compare === "text" ? await readTextBench(device, b, text, sim) : b.compare === "digest" ? readDigestBench(device, b, text, sim) : readBench(device, b, text, sim));
      if (fitError) throw new Error(`the probe fit failed, so this run isn't marked read:\n${out.join("\n")}`);
      return out.join("\n");
    },
  },
  {
    id: "hunt",
    title: "MJ Hunt: fuzz cases left out of MJ Probe, one at a time",
    crashes: true,
    minutes: 2,
    watchInstructions: "When a crash is OK: open MJ Hunt and leave it until 'hunt done'. If it stops early, open it again: it carries on with the next case.",
    async push(device) {
      const prg = await writeHunt(device);
      const r = await deviceRun(["push", prg]);
      if (!r.ok) throw new Error(`install failed: ${r.error}`);
      return `installed MJ Hunt (${readUnsafe().ids.length} cases)`;
    },
    async read(device, offline) {
      const dir = join(ROOT, "out", "device-logs");
      await pullLog("MJHUNT", dir, offline);
      const f = join(dir, "MJHUNT.TXT");
      if (!existsSync(f)) return "no MJ Hunt log yet";
      const text = readFileSync(f, "utf8");
      const cal = readCalibration();
      const u = readUnsafe();
      const crashed = [...text.matchAll(/^#H crashed (\d+)/gm)].map((m) => Number(m[1]));
      const ok = new Map([...text.matchAll(/^#H ok (\d+) (.*)$/gm)].map((m) => [Number(m[1]), `${m[1]} ${m[2]}`]));
      // a try with no ok and no later restart: the run that's still in that case
      const tries = [...text.matchAll(/^#H try (\d+)/gm)].map((m) => Number(m[1]));
      const lastTry = tries[tries.length - 1];
      const hanging = lastTry !== undefined && !ok.has(lastTry) && !crashed.includes(lastTry) ? [lastTry] : [];
      const bad = [...new Set([...crashed, ...hanging])];
      u.crashed = [...new Set([...u.crashed, ...bad])].sort((a, b) => a - b);
      u.ids = u.ids.filter((id) => !ok.has(id) && !bad.includes(id));
      writeUnsafe(u);
      const out = [`MJ Hunt: ${ok.size} cases ran, ${bad.length} did not finish${u.ids.length ? `, ${u.ids.length} still untried` : ""}`];
      for (const id of bad) out.push(`  CRASH #${id} ${describeCase(id)} (Garmin's simulator: ${cal?.garmin[id] ?? "?"})`);
      for (const [id, line] of ok) {
        const g = cal?.garmin[id];
        if (g && g !== line) out.push(`  #${id} ${describeCase(id)}\n    watch:  ${line}\n    garmin: ${g}`);
      }
      await writeWatchBench(device);
      out.push("rebuilt the fuzz stage without the crashing cases: rebuild MJ Probe (mj probe build) to carry it");
      return out.join("\n");
    },
  },
  {
    id: "risky",
    title: "MJ Risk: watchdog, timers, stack, memory limits, sound bursts (crashes on purpose)",
    crashes: true,
    minutes: 5 + Math.round((BURST_CELLS.length * BURST_CELL_MS) / 60000),
    watchInstructions: `When a crash is OK: open MJ Risk, press START for each test; reopen it after each crash. If the watch freezes, restart it from the controls menu's power button (never hold LIGHT: it starts an SOS). Its last test, audioBurst, plays bursts of sound in ${BURST_CELLS.length} settings of ${BURST_CELL_MS / 1000} s each (about ${Math.round((BURST_CELLS.length * BURST_CELL_MS) / 60000)} minutes) and needs nobody: lay the watch down and leave it until MJ Risk says "audioBurst survived". If the watch crashes or restarts, open MJ Risk again and press START: it carries on from the setting after the one that crashed.`,
    async push(device) {
      await probeCli(["risky", "push"], { device });
      return "installed MJ Risk";
    },
    async read(device, offline) {
      await pullLog("MJRISK", LOG_DIR, offline);
      await probeCli(["read-risky", join(LOG_DIR, "MJRISK.TXT")], { device });
      return `limits written to profiles/${device}.json`;
    },
  },
];

const noteFirmwareNow = () => deviceRun(["installed"]);

export function pick(ids: string[], crash: boolean, device: string): Experiment[] {
  if (ids.length && ids[0] !== "all") {
    const out = ids.map((id) => EXPERIMENTS.find((e) => e.id === id) ?? (() => { throw new Error(`no experiment ${id} (have: ${EXPERIMENTS.map((e) => e.id).join(", ")})`); })());
    return out;
  }
  const prof = loadProfile(device), firmware = seenFirmware()[device]?.firmware ?? prof.measuredOn?.firmware;
  return EXPERIMENTS.filter((e) => (crash || !e.crashes) && !e.measuredIn && !e.isMeasured?.(prof, firmware) && runsOn(e, prof));
}

export const runsOn = (e: Experiment, { ciqVersion }: Pick<Profile, "ciqVersion">) =>
  cmpVersion(ciqVersion, e.needsCiq ?? LAB_NEEDS_CIQ) >= 0 && (!e.requiresApi || apiHas(loadApi(), e.requiresApi[0], e.requiresApi[1], ciqVersion));

export function onlyMeasuredElsewhere(device: string): string[] {
  const prof = loadProfile(device);
  return device === DEFAULT_DEVICE ? [] : EXPERIMENTS.filter((e) => e.measuredIn && runsOn(e, prof)).map((e) => e.id);
}

export async function labCli(pos: string[], flags: Record<string, string | boolean>) {
  const device = (flags.device as string) ?? DEFAULT_DEVICE;
  const sub = pos[0] ?? "plan";
  if (sub === "read" && (pos[1] === "cadence" || pos[1] === "loads")) {
    if (pos.length !== 2 || typeof flags.from !== "string") throw new Error(`usage: mj lab read ${pos[1]} --from FILE [--write] [--device ID]`);
    const path = join(ROOT, "profiles", `${device}.json`);
    const profile = JSON.parse(readFileSync(path, "utf8"));
    if (profile.device !== device || !profile.measuredOn?.firmware) throw new Error(`${pos[1]} requires a measured profile for this device`);
    const data: unknown = JSON.parse(readFileSync(flags.from, "utf8"));
    const costs = (pos[1] === "cadence" ? fitCadence : fitJsonLoads)(data, device, profile.measuredOn.firmware, profile.costs);
    if (flags.write) {
      Object.assign(profile.costs, costs);
      writeFileSync(path, JSON.stringify(profile, null, 2));
    }
    console.log(JSON.stringify(costs, null, 2));
    return;
  }
  const { name, ciqVersion } = loadProfile(device);
  if (sub !== "read" && cmpVersion(ciqVersion, LAB_NEEDS_CIQ) < 0) throw new Error(`mj's watch tests need Connect IQ ${LAB_NEEDS_CIQ}, and the ${name} has ${ciqVersion}: it can't be measured yet`);
  if (sub === "push") await noteFirmwareNow();
  const list = pick(pos.slice(1), !!flags.crash, device);
  const from = typeof flags.from === "string" ? flags.from : undefined;
  if (from !== undefined && list.some((e) => e.id !== "speed")) throw new Error("--from PART is for MJ Speed: mj lab build|push speed --from PART");
  mkdirSync(labDir(device), { recursive: true });
  const statePath = join(labDir(device), "state.json");
  const state: Record<string, { pushed?: string; read?: string }> = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : {};
  const save = () => writeFileSync(statePath, JSON.stringify(state, null, 2));
  switch (sub) {
    case "plan": {
      const devFlag = device === DEFAULT_DEVICE ? "" : ` --device ${device}`;
      console.log(`On the ${device}, after \`mj lab push${devFlag}${flags.crash ? " --crash" : ""}\`:`);
      list.forEach((e, i) => console.log(`${i + 1}. ${e.title} (~${e.minutes} min)${e.crashes ? " [crashes the watch]" : ""}\n   ${instructionsFor(e, device, from)}${state[e.id]?.pushed ? `\n   installed ${state[e.id]!.pushed}` : ""}`));
      const others = pos.length > 1 ? [] : onlyMeasuredElsewhere(device);
      if (others.length) console.log(`Left out, as only the ${DEFAULT_DEVICE} has run them: ${others.join(", ")}. Add one with mj lab push <id>${devFlag}`);
      console.log(`Then plug in and run: mj lab read${pos.length > 1 ? " " + pos.slice(1).join(" ") : ""} --device ${device}`);
      return;
    }
    case "build": {
      const failed: string[] = [];
      for (const e of list) {
        console.log(`== ${e.id}`);
        if (!e.build) { console.log("built by mj lab push"); continue; }
        try {
          const { prg, report } = await e.build(device, from);
          console.log(`${report ? `${report}\n` : ""}built ${stageForWatch(device, prg)}`);
        } catch (err) {
          console.log(`FAILED: ${(err as Error).message}`);
          failed.push(e.id);
        }
      }
      if (failed.length) { console.log(`\nNOT BUILT: ${failed.join(", ")}`); process.exitCode = 1; }
      return;
    }
    case "push": {
      const failed: string[] = [];
      for (const e of list) {
        console.log(`== ${e.id}`);
        try {
          console.log(await install(e, device, from));
          state[e.id] = { ...state[e.id], pushed: new Date().toISOString() };
          save();
        } catch (err) {
          console.log(`FAILED: ${(err as Error).message}`);
          failed.push(e.id);
        }
      }
      if (failed.length) {
        console.log(`\nNOT INSTALLED: ${failed.join(", ")}. Don't run ${failed.length > 1 ? "them" : "it"}: the watch has the old build. Plug in (mj device wait) and push again.`);
        process.exitCode = 1;
        return;
      }
      console.log("\nOn the watch:");
      list.forEach((e, i) => console.log(`${i + 1}. ${e.title}: ${instructionsFor(e, device, from)}`));
      return;
    }
    case "read": {
      // The watch itself going down leaves no CIQ_LOG entry, only a firmware
      // record: report any since this batch was pushed.
      {
        const fc = flags.offline ? null : await deviceRun(["crashes"]);
        const since = Math.min(...list.map((e) => Date.parse(state[e.id]?.pushed ?? "") || Infinity));
        const recent = fc?.ok ? (fc.crashes as { ms: number; time: string; cause: string; rtl?: string; text: string[] }[]).filter((c) => c.ms >= since) : [];
        for (const c of recent) console.log(`THE WATCH CRASHED at ${c.time}: ${c.cause}${c.rtl ? ` ${c.rtl}` : ""}${c.text.length ? `, text in its registers: ${c.text.map((t) => JSON.stringify(t)).join(" ")}` : ""} (mj device crashes)`);
      }
      // Without the watch, every read falls back to logs pulled earlier,
      // which looks like a stale or missing run: say so up front.
      if (!flags.offline) {
        const probe = await deviceRun(["ls", "GARMIN/Apps/LOGS"]);
        if (!probe.ok) {
          console.log(`no watch connected (${probe.error}): plug it in, or wait with \`mj device wait\`. Pass --offline to process the logs pulled earlier.`);
          return;
        }
      }
      // MJ Probe's read makes the profile that the others write their costs into.
      for (const e of [...list].sort((a, b) => Number(b.id === "probe") - Number(a.id === "probe"))) {
        console.log(`== ${e.id}`);
        try {
          console.log(await e.read(device, !!flags.offline));
          state[e.id] = { ...state[e.id], read: new Date().toISOString() };
          save();
        } catch (err) {
          console.log(`failed: ${(err as Error).message}`);
        }
      }
      return;
    }
    default:
      console.log("usage: mj lab plan | build [ids] | push [ids] | read [ids] [--offline]   [--device ID] [--crash]");
  }
}
