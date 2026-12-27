import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8 } from "fflate";
import { parsePrg } from "../prg/reader.ts";
import { Session } from "../session.ts";
import { useFontDir } from "../toybox/graphics.ts";
import { UNPACKED_AT_MOST, unpackApp, unpackAppBytes, unzipWithin, type WebApp } from "../web/bundle.ts";
import { Recorder } from "../web/debug/recorder.ts";
import { frameText, type SavedTape, type Spot } from "../web/debug/report.ts";
import { OPEN_FONT, packWebApp } from "../web/export.ts";
import { bundledApi, launcher } from "../web/launch.ts";
import { RECORDING_FILE, type Recording, REPORT_NAME, watchTimeAt } from "../web/recording.ts";
import { Deck, type DeckHooks, type Moment, validateTape } from "../web/tape.ts";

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

export function readZip(path: string): Record<string, Uint8Array> {
  try {
    if (statSync(path).size > UNPACKED_AT_MOST) throw new Error(`it is larger than ${UNPACKED_AT_MOST >> 20} MB`);
    return unzipWithin(new Uint8Array(readFileSync(path)));
  } catch (e) {
    throw new Error(`${path} isn't a report from an mj web page: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export function readReport(path: string, files = readZip(path)): { app: WebApp; packed: Uint8Array; saved: SavedTape } {
  const tape = files["tape.json"], app = files["app.zip"];
  if (!tape || !app) throw new Error(`${path} isn't a report from an mj web page: it has no ${tape ? "app.zip" : "tape.json"}`);
  const saved = JSON.parse(strFromU8(tape)) as SavedTape;
  if (saved.mj !== 1) throw new Error(`${path} was written by a newer mj`);
  const report = { app: unpackAppBytes(app), packed: app, saved };
  checkNames(path, report);
  return report;
}

// A report can come from a stranger. The page only ever writes plain names, and replies that hold their own bytes.
function checkNames(path: string, { app: { info, fonts }, saved }: { app: WebApp; saved: SavedTape }) {
  const names = [info.profile.id, ...Object.keys(fonts), ...info.profile.fonts.map((f) => f.file)], odd = names.find((name) => !/^[\w -][\w .-]*$/.test(name));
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
  return { ...fresh, micWav: old.micWav, info: { ...fresh.info, profile: { ...info.profile, fonts: fresh.info.profile.fonts } } };
}

export function player(app: WebApp, saved: SavedTape, dir: string, atMs?: number) {
  const fontDir = join(dir, "fonts");
  mkdirSync(fontDir, { recursive: true });
  const launch = launcher(app, fontDir, writeFileSync);
  const end: Moment = atMs === undefined ? saved.end : { entries: 0, ticks: 0, clockUs: atMs * 1000, frame: 0 };
  const tape = atMs === undefined ? saved.tape : saved.tape.filter(([, , clockUs], i) => i === openingStampedByTheLaunchBefore || clockUs <= atMs * 1000);
  const play = (opened: DeckHooks["opened"], turn: (deck: Deck) => void = () => {}) => {
    useFontDir(fontDir);
    const deck = new Deck(launch, { opened }, false);
    for (const _ of deck.replay(tape, end, () => { turn(deck); return false; }));
    return deck;
  };
  return { play, end };
}

export function replayReport(path: string, { app: newer, atMs, draws, spot = null, onPrint }: ReplayOptions = {}): Replayed {
  const { app: recorded, saved } = readReport(path);
  const prgPath = newer && Session.resolvePrg(newer), app = prgPath ? otherBuild(recorded, prgPath) : recorded;
  const dir = mkdtempSync(join(tmpdir(), "mj-replay-")), ownPrg = join(dir, "app.prg");
  const dispose = () => rmSync(dir, { recursive: true, force: true });
  try {
    writeFileSync(ownPrg, app.prg);
    const { play, end } = player(app, saved, dir, atMs);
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
    const session = new Session(prgPath ?? ownPrg, options, sim);
    for (const other of others) session.peers.push(new Session(prgPath ?? ownPrg, options, other));
    for (const { sim: played } of [session, ...session.peers]) played.onPrint = undefined;
    session.logCursor = sim.log.length;
    const { marks } = deck, other = marks.find((m) => !m.same);
    return {
      session, saved, dispose,
      build: prgPath ? prgPath : "the report's",
      checks: prgPath ? null : { same: marks.filter((m) => m.same).length, of: marks.length, ...(other && { firstOtherMs: other.clockUs / 1000 }) },
      reachedMs: sim.nowMs(), stoppedAtMs: end.clockUs / 1000,
      ...(draws && { draws: shot ? frameText(sim, shot, spot) : "No frame was drawn." }),
    };
  } catch (e) {
    dispose();
    throw e;
  }
}

