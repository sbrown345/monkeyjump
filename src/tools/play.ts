import { createHash } from "node:crypto";
import { lstatSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import { UNPACKED_AT_MOST } from "../web/bundle.ts";
import type { SavedTape } from "../web/debug/report.ts";
import { browserScript, escapeHtml, inlineScript, LICENCES } from "../web/export.ts";
import { clockTime, type Comment, type PlayData, type Recording, RECORDING_FILE, REPORT_NAME, VOICE_FILE } from "../web/recording.ts";
import { colorVariables } from "../web/theme.ts";
import { readReport, readZip } from "./replay.ts";

const time = z.number().finite().nonnegative();
const recordingShape = z.object({
  mj: z.literal(1), app: z.string(), device: z.string(), voiceMs: time.positive(),
  launches: z.array(z.object({ report: z.string().regex(REPORT_NAME), clock: z.array(z.tuple([time, time])).min(1) })).min(1),
  talkedOver: z.literal(true).optional(),
});
const commentsShape = z.array(z.object({ id: z.string(), at: z.string(), atMs: time, text: z.string(), replay: z.string().optional() }));
const editShape = z.union([z.object({ add: z.object({ atMs: time, text: z.string().trim().min(1).max(4000) }) }), z.object({ remove: z.string() })]);

interface Playable { recording: Recording; tapes: Record<string, SavedTape>; app: Uint8Array; earlier: Record<string, Uint8Array>; voice?: Uint8Array; width: number; height: number }

const MOST_SCREEN_PX = 4096;
const screenShape = z.object({ width: z.int().min(1).max(MOST_SCREEN_PX), height: z.int().min(1).max(MOST_SCREEN_PX) });

const isFolder = (path: string) => !!statSync(path, { throwIfNoEntry: false })?.isDirectory();
const commentsFile = (path: string) => (isFolder(path) ? join(path, "comments.json") : `${path}.comments.json`);

function ownFile(path: string): string | undefined {
  const found = lstatSync(path, { throwIfNoEntry: false });
  if (!found) return undefined;
  if (!found.isFile()) throw new Error(`${path} can't be trusted: it is a link or a folder, not a file`);
  if (found.size > UNPACKED_AT_MOST) throw new Error(`${path} is larger than ${UNPACKED_AT_MOST >> 20} MB`);
  return path;
}

function readVoice(folder: string): Uint8Array | undefined {
  const file = ownFile(join(folder, VOICE_FILE)), voice = file && readFileSync(file);
  if (voice && (voice.toString("latin1", 0, 4) !== "RIFF" || voice.toString("latin1", 8, 12) !== "WAVE")) throw new Error(`${file} isn't a WAV recording`);
  return voice || undefined;
}

function readRecording(folder: string): Recording {
  const file = ownFile(join(folder, RECORDING_FILE));
  if (!file) throw new Error(`${folder} isn't a recording: it has no ${RECORDING_FILE}`);
  const read = recordingShape.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!read.success) throw new Error(`${file} isn't a recording this mj can play: ${z.prettifyError(read.error)}`);
  return read.data;
}

function sizeOf({ app: { info } }: ReturnType<typeof readReport>) {
  const size = screenShape.safeParse(info.profile);
  if (!size.success) throw new Error("this recording can't be trusted: its watch has no real screen size");
  return size.data;
}

const earlierIn = ({ saved, builds }: ReturnType<typeof readReport>): Record<string, Uint8Array> => builds?.forReport(saved.tape).files ?? {};

export function readPlayable(path: string): Playable {
  if (isFolder(path)) {
    const recording = readRecording(path), names = [...new Set(recording.launches.map((l) => l.report))], voice = readVoice(path);
    const reports = names.map((name) => readReport(ownFile(join(path, name)) ?? join(path, name))), [first] = reports;
    if (reports.some((r) => Buffer.compare(r.app.prg, first!.app.prg) !== 0)) throw new Error(`${path} holds more than one build of the app, and mj play shows one: pass one of its launch-N.zip files`);
    return { recording, tapes: Object.fromEntries(names.map((name, i) => [name, reports[i]!.saved])), app: first!.packed, earlier: Object.assign({}, ...reports.map(earlierIn)) as Playable["earlier"], ...sizeOf(first!), ...(voice && { voice }) };
  }
  if (!statSync(path, { throwIfNoEntry: false })) throw new Error(`there is no ${path}`);
  const files = readZip(path);
  if (files[RECORDING_FILE]) throw new Error(`${path} is a zipped voice recording: unzip it, then pass its folder`);
  const read = readReport(path, files), { packed, saved } = read, report = "launch-1.zip", endMs = saved.end.clockUs / 1000;
  if (!endMs) throw new Error(`${path} ends before the watch has run at all, so there is nothing to play`);
  return { recording: { mj: 1, app: saved.app, device: saved.device, voiceMs: endMs, launches: [{ report, clock: [[0, 0], [endMs, endMs]] }] }, tapes: { [report]: saved }, app: packed, earlier: earlierIn(read), ...sizeOf(read) };
}

export function readComments(path: string): Comment[] {
  const file = commentsFile(path);
  if (!ownFile(file)) return [];
  const read = commentsShape.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!read.success) throw new Error(`${file} isn't a list of comments: ${z.prettifyError(read.error)}`);
  return read.data;
}

const shellArg = (s: string) => `'${s.replaceAll("'", "'\\''")}'`;

export function changeComments(path: string, edit: unknown): Comment[] {
  const change = editShape.parse(edit), now = readComments(path), file = commentsFile(path);
  let next: Comment[];
  if ("add" in change) {
    const { atMs, text } = change.add, tenth = Math.floor(atMs / 100) / 10;
    const moment = isFolder(path) ? `--voice ${Math.floor(tenth / 60)}:${(tenth % 60).toFixed(1).padStart(4, "0")}` : `--at ${tenth}s`;
    next = [...now, { id: crypto.randomUUID(), at: clockTime(atMs), atMs, text, replay: `mj replay ${shellArg(resolve(path))} ${moment} "shot out/moment.png"` }].sort((a, b) => a.atMs - b.atMs);
    console.log(`Comment at ${clockTime(atMs)}: ${JSON.stringify(text)} (in ${file})`);
  } else next = now.filter((c) => c.id !== change.remove);
  const temporary = `${file}.${process.pid}`;
  writeFileSync(temporary, JSON.stringify(next, null, 2) + "\n", { mode: 0o600, flag: "wx" });
  renameSync(temporary, file);
  return next;
}

let script: Promise<string> | undefined;

export async function playPage(path: string, server?: PlayData["server"]): Promise<string> {
  const { recording, tapes, app, earlier, voice, width, height } = readPlayable(path);
  script ??= browserScript("play-page.ts");
  const id = createHash("sha256").update(JSON.stringify([recording, tapes])).update(app).update(voice ?? "").digest("hex");
  const data: PlayData = { id, recording, tapes, earlier: Object.fromEntries(Object.entries(earlier).map(([name, bytes]) => [name, Buffer.from(bytes).toString("base64")])), comments: readComments(path).map(({ replay: _holdsYourPath, ...comment }) => comment), hasVoice: !!voice, ...(server && { server }) };
  const values: Record<string, string> = {
    title: escapeHtml(recording.app), width: String(width), height: String(height), connect: server ? "'self'" : "'none'",
    data: JSON.stringify(data).replaceAll("<", "\\u003c"),
    voice: voice ? Buffer.from(voice).toString("base64") : "", app: Buffer.from(app).toString("base64"),
    colors: colorVariables, licences: escapeHtml(LICENCES), script: inlineScript(await script),
  };
  return readFileSync(join(import.meta.dir, "../web/play-page.html"), "utf8").replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name]!);
}

export function newestRecording(root: string): string {
  const newest = isFolder(root) ? [...new Bun.Glob(`*/${RECORDING_FILE}`).scanSync({ cwd: root })].map((f) => f.split(/[\\/]/)[0]!).sort().at(-1) : undefined;
  if (!newest) throw new Error(`there are no recordings in ${root} yet. Pass a report or a file from mj run --demo`);
  return join(root, newest);
}
