import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, type Unzipped } from "fflate";
import { parsePrg } from "../prg/reader.ts";
import { Session } from "../session.ts";
import { Builds } from "../web/builds.ts";
import { appFiles, UNPACKED_AT_MOST, unpackApp, unpackAppBytes, unzipWithin, type WebApp } from "../web/bundle.ts";
import { Recorder } from "../web/debug/recorder.ts";
import { frameText, type SavedTape, type Spot } from "../web/debug/report.ts";
import { OPEN_FONT, packWebApp } from "../web/export.ts";
import { bundledApi, launcher } from "../web/launch.ts";
import { RECORDING_FILE, type Recording, REPORT_NAME, watchTimeAt } from "../web/recording.ts";
import { buildsIn, Deck, type DeckHooks, type Moment, onOneBuild, validateTape } from "../web/tape.ts";

const openingStampedByTheLaunchBefore = 0;

export interface ReplayOptions {
  app?: string; // a newer build to give the same inputs
  atMs?: number;
  draws?: boolean;
  spot?: Spot | null; // with draws: also what painted this pixel
  onPrint?(watch: number, ms: number, text: string): void;
}

export interface Replayed {
  session: Session;
  saved: SavedTape;
  build: string;
  checks: { same: number; of: number; firstOtherMs?: number } | null;
  builtAgainAtMs: number[];
  reachedMs: number;
  stoppedAtMs: number;
  draws?: string;
  dispose(): void;
}

export function voiceMoment(folder: string, voiceMs: number): { path: string; atMs: number } {
  let recording: Recording;
  try { recording = JSON.parse(readFileSync(join(folder, RECORDING_FILE), "utf8")) as Recording; }
  catch { throw new Error(`${folder} isn't a recording from mj serve: it has no ${RECORDING_FILE}`); }
  if (recording.mj !== 1) throw new Error(`${folder} was written by a newer mj`);
  const { report, watchMs } = watchTimeAt(recording, voiceMs);
  if (!REPORT_NAME.test(report)) throw new Error(`${folder} can't be trusted: it names the file ${JSON.stringify(report)}`);
  return { path: join(folder, report), atMs: watchMs };
}

export function readZip(path: string): Unzipped {
  try {
    if (statSync(path).size > UNPACKED_AT_MOST) throw new Error(`it is larger than ${UNPACKED_AT_MOST >> 20} MB`);
    return unzipWithin(new Uint8Array(readFileSync(path)));
  } catch (e) {
    throw new Error(`${path} isn't a report from an mj web page: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export interface Report { app: WebApp; packed: Uint8Array; saved: SavedTape; builds?: Builds }

export function readReport(path: string, files = readZip(path)): Report {
  const tape = files["tape.json"], app = files["app.zip"];
  if (!tape || !app) throw new Error(`${path} isn't a report from an mj web page: it has no ${tape ? "app.zip" : "tape.json"}`);
  const saved = JSON.parse(strFromU8(tape)) as SavedTape;
  if (saved.mj !== 1 && saved.mj !== 2) throw new Error(`${path} was written by a newer mj`);
  const report: Report = { app: unpackAppBytes(app), packed: app, saved };
  checkNames(path, report);
  if (saved.mj === 2) {
    if (typeof saved.build !== "string") throw new Error(`${path} can't be trusted: it doesn't say which build it holds`);
    report.builds = new Builds(saved.build, appFiles(report.app));
    report.builds.takeIn(files, saved);
    for (const id of buildsIn(saved.tape)) if (report.builds.has(id)) checkNames(path, { app: report.builds.app(id), saved });
  }
  return report;
}

// A report can come from a stranger. The page only ever writes plain names, and replies that hold their own bytes.
function checkNames(path: string, { app: { info, fonts }, saved }: { app: WebApp; saved: SavedTape }) {
  const names = [info.profile.id, ...Object.keys(fonts), ...info.profile.fonts.map((f) => f.file), ...Object.values(info.profile.faces ?? {})], odd = names.find((name) => !/^[\w -][\w .-]*$/.test(name));
  if (odd !== undefined) throw new Error(`${path} can't be trusted: it names the file ${JSON.stringify(odd)}`);
  validateTape(saved.tape, saved.end, path);
  if (info.link?.routesDir !== undefined || info.link?.routes?.some((r) => r.file !== undefined)) throw new Error(`${path} can't be trusted: it answers a web request with a file from your disk`);
  if ((info.watch ?? []).some(([k, v]) => k.startsWith("history.") && /\.(csv|txt)$/i.test(v.trim()))) {
    throw new Error(`${path} can't be trusted: it reads a history file from your disk`);
  }
}

// The new build is packed as mj web would pack it, so it gets the same stand-in fonts as the page.
export function otherBuild(old: WebApp, prgPath: string): WebApp {
  const { info } = old, { sim } = new Session(prgPath, { deviceId: info.profile.id, ciq: info.ciq, logFile: false });
  const was = parsePrg(old.prg).entryPoints[0]?.uuid, is = sim.prg.entryPoints[0]?.uuid;
  if (was !== is) throw new Error(`${prgPath} is another app: its id is ${is}, and the report's is ${was}`);
  const garminFonts = Object.keys(old.fonts).some((name) => !OPEN_FONT.test(name));
  const fresh = unpackApp(packWebApp(sim, { title: info.title, debug: true, garminFonts, ciq: info.ciq, storage: info.storage, watch: info.watch, squeeze: 0 }).app);
  return { ...fresh, micWav: old.micWav, info: { ...fresh.info, profile: { ...info.profile, fonts: fresh.info.profile.fonts, faces: fresh.info.profile.faces } } };
}

export const onBuild = ({ app, packed, saved }: Report, prgPath: string): Report => ({ app: otherBuild(app, prgPath), packed, saved: { ...saved, tape: onOneBuild(saved.tape) } });

export function player({ app, saved, builds }: Report, dir: string, atMs?: number) {
  const missing = buildsIn(saved.tape).find((id) => !builds?.has(id));
  if (missing) throw new Error(`the recording was played on a build (${missing}) that isn't in the report, so only another build can play it: pass --app`);
  const fontDir = join(dir, "fonts");
  mkdirSync(fontDir, { recursive: true });
  const own = launcher(app, fontDir, writeFileSync), launch = builds?.launch(own, (earlier) => launcher(earlier, fontDir, writeFileSync)) ?? own;
  const end: Moment = atMs === undefined ? saved.end : { entries: 0, ticks: 0, clockUs: atMs * 1000, frame: 0 };
  const tape = atMs === undefined ? saved.tape : saved.tape.filter(([, , clockUs], i) => i === openingStampedByTheLaunchBefore || clockUs <= atMs * 1000);
  const play = (opened: DeckHooks["opened"], turn: (deck: Deck) => void = () => {}) => {
    const deck = new Deck(launch, { opened, builds }, false);
    for (const _ of deck.replay(tape, end, () => { turn(deck); return false; }));
    return deck;
  };
  return { play, end };
}

export function replayReport(path: string, { app: newer, atMs, draws, spot = null, onPrint }: ReplayOptions = {}): Replayed {
  const recorded = readReport(path), { saved } = recorded;
  const prgPath = newer && Session.resolvePrg(newer), report = prgPath ? onBuild(recorded, prgPath) : recorded, { app } = report;
  const dir = mkdtempSync(join(tmpdir(), "mj-replay-")), ownPrg = join(dir, "app.prg");
  const dispose = () => rmSync(dir, { recursive: true, force: true });
  try {
    const { play, end } = player(report, dir, atMs);
    let deck = play((sim, seat) => { sim.onPrint = (l) => onPrint?.(seat, l.ms, l.text); }), recorder: Recorder | undefined;
    const last = deck.sim(0)?.frameCount ?? 0;
    if (draws && last > 0) deck = play(undefined, (now) => {
      const sim = now.sim(0);
      if (!recorder && sim && sim.frameCount >= last - 1) recorder = new Recorder(sim, new Map(), () => true);
    });
    const shot = recorder?.latest;
    recorder?.detach();
    const [sim, ...others] = deck.sims;
    if (!sim) throw new Error(`${path} holds no recording`);
    const options = { profile: sim.profile, ...bundledApi(app.info), ciq: app.info.ciq, logFile: false };
    writeFileSync(ownPrg, sim.runsFrom);
    const session = new Session(prgPath ?? ownPrg, options, sim);
    for (const other of others) session.peers.push(new Session(prgPath ?? ownPrg, options, other));
    for (const { sim: played } of [session, ...session.peers]) played.onPrint = undefined;
    session.logCursor = sim.log.length;
    const { marks } = deck, other = marks.find((m) => !m.same);
    return {
      session, saved, dispose,
      build: prgPath ? prgPath : "the report's",
      checks: prgPath ? null : { same: marks.filter((m) => m.same).length, of: marks.length, ...(other && { firstOtherMs: other.clockUs / 1000 }) },
      builtAgainAtMs: prgPath ? [] : saved.tape.flatMap((e) => (e[3] === "swap" && e[2] <= end.clockUs ? [e[2] / 1000] : [])),
      reachedMs: sim.nowMs(), stoppedAtMs: end.clockUs / 1000,
      ...(draws && { draws: shot ? frameText(sim, shot, spot) : "No frame was drawn." }),
    };
  } catch (e) {
    dispose();
    throw e;
  }
}

