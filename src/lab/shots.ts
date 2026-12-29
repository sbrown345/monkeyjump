import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deviceRun } from "../device/mtp.ts";
import { readBmp } from "../gfx/bmp.ts";
import { joinDots, readDots, RUN_LINE, type Dotted, type Pixels } from "./dots.ts";

const SHOTS_DIR = "GARMIN/ScreenShot";
const NEWEST_SHOTS = 100;
const APPS = {
  MJPROBE: { name: "MJ Probe", letter: "P", begin: "#I start", done: "#I done" },
  MJSPEED: { name: "MJ Speed", letter: "S", begin: "#S begin", done: "#S done" },
} as const;
export type DottedApp = keyof typeof APPS;

const linesOf = (log: string) => log.split("\n").map((l) => l.trim()).filter(Boolean);

export function isWholeLog(log: string, app: DottedApp): boolean {
  const lines = linesOf(log), begin = lines.findLastIndex((l) => l.startsWith(APPS[app].begin));
  return begin >= 0 && lines.lastIndexOf(APPS[app].done) > begin;
}

interface Shot { page?: Dotted; damage?: string }

export async function logFromShots(app: DottedApp, shotsNewestFirst: Iterable<Shot> | AsyncIterable<Shot>, shortLog: string): Promise<string> {
  const { name, letter } = APPS[app], retake = `Open ${name} again and wait for its dots. Take a screenshot of each page, plug the watch back in and run this again`;
  const said = linesOf(shortLog).findLast((l) => l.startsWith(RUN_LINE));
  if (!said) throw new Error(`the watch's log doesn't say which run of ${name} was the last. ${retake}`);
  const run = Number(said.slice(RUN_LINE.length)), pages = new Map<number, Dotted>(), damaged: string[] = [];
  let earlier = false;
  for await (const { page, damage } of shotsNewestFirst) {
    if (damage) damaged.push(damage);
    if (page?.app !== letter) continue;
    if (page.run !== run) { earlier = true; continue; }
    if (!pages.has(page.page)) pages.set(page.page, page);
    if (pages.size === page.pages) return joinDots([...pages.values()]);
  }
  const why = damaged.length ? ` (${damaged.join("; ")})` : "", first = [...pages.values()][0];
  if (!first) throw new Error(`${name}'s results are in the screenshots of its dots, and the newest ${NEWEST_SHOTS} on the watch have none from its last run${earlier ? ", only from an earlier one" : ""}${why}. ${retake}`);
  const missing = Array.from({ length: first.pages }, (_, i) => i).filter((i) => !pages.has(i)).map((i) => i + 1);
  throw new Error(`${name}'s dots have ${first.pages} pages, and the screenshots lack page ${missing.join(", ")}${why}. ${retake}`);
}

const seen = new Map<string, Shot>();

function readShot(name: string, picture: Pixels | null): Shot {
  try {
    return { page: (picture && readDots(picture)) ?? undefined };
  } catch (e) {
    return { damage: `${name}: ${(e as Error).message}` };
  }
}

async function copyPicture(name: string): Promise<Pixels | null> {
  const dir = mkdtempSync(join(tmpdir(), "mj-shots-")), local = join(dir, "shot.bmp");
  try {
    const got = await deviceRun(["pull", `${SHOTS_DIR}/${name}`, local]);
    if (!got.ok) throw new Error(`could not copy the screenshot ${name} from the watch: ${got.error}`);
    try { return readBmp(readFileSync(local)); } catch { return null; }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function* shotsOnWatch(names: string[]): AsyncGenerator<Shot> {
  for (const name of names) {
    const shot = seen.get(name) ?? readShot(name, await copyPicture(name));
    seen.set(name, shot);
    yield shot;
  }
}

async function newestNames(most: number): Promise<string[]> {
  const listed = await deviceRun(["ls", SHOTS_DIR]);
  if (!listed.ok) throw new Error(`could not list the screenshots on the watch (${SHOTS_DIR}): ${listed.error}`);
  const names = (listed.entries as { name: string; folder: boolean }[]).filter((e) => !e.folder && /\.bmp$/i.test(e.name)).map((e) => e.name);
  return names.sort((a, b) => b.localeCompare(a, "en", { numeric: true })).slice(0, most);
}

export async function* newestPictures(most: number): AsyncGenerator<{ name: string; picture: Pixels | null }> {
  for (const name of await newestNames(most)) yield { name, picture: await copyPicture(name) };
}

export async function wholeLog(app: DottedApp, short: string): Promise<string> {
  if (isWholeLog(short, app)) return short;
  const log = await logFromShots(app, shotsOnWatch(await newestNames(NEWEST_SHOTS)), short);
  console.log(`read ${APPS[app].name}'s whole log, ${linesOf(log).length} lines, from the screenshots of its dots`);
  return log;
}
