// `mj diff`: run the same PRG in Garmin's simulator (via monkeydo) and in
// monkeyjump, and compare what the app printed. Garmin's simulator is the
// reference for *language/API behaviour* (not timing): a line that differs
// points at a VM or native bug here.

import { Database } from "bun:sqlite";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Session } from "../session.ts";
import { sdkPath } from "../sim/profile.ts";
import type { Simulator } from "../sim/sim.ts";
import { ensureGarminSim, stopGarminSim } from "./garmin-sim.ts";

// Garmin's simulator runs one app at a time for the whole user, so every
// checkout of mj shares one lock. It is the operating system's lock on a
// SQLite file, which goes when its holder dies. The directory beside it names
// the holder, and keeps out a checkout whose mj knows only that directory.
const LOCK = process.env.MJ_GARMIN_LOCK ?? join(homedir(), ".monkeyjump", "garmin.lock");
const LOCK_PID = join(LOCK, "pid");
const LOCK_SQLITE_PID = join(LOCK, "sqlite-pid");
const PIDLESS_LOCK_STALE_MS = 10_000;

function lockFile(): Database | null {
  const db = new Database(`${LOCK}.sqlite`, { create: true });
  try {
    db.run("PRAGMA busy_timeout = 0");
    db.run("BEGIN EXCLUSIVE");
    return db;
  } catch (e) {
    db.close();
    if ((e as { code?: string }).code !== "SQLITE_BUSY") throw e;
    return null;
  }
}

const pidIn = (file: string) => { try { return Number(readFileSync(file, "utf8")) || 0; } catch { return 0; } };

function startedAfter(pid: number, ms: number): boolean {
  const started = Date.parse(spawnSync("ps", ["-o", "lstart=", "-p", String(pid)], { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } }).stdout ?? "");
  return started > ms;
}

function heldByOlderMj(): boolean {
  const pid = pidIn(LOCK_PID);
  if (pid && pid === pidIn(LOCK_SQLITE_PID)) return false;
  let writtenMs: number;
  try { writtenMs = statSync(pid ? LOCK_PID : LOCK).mtimeMs; } catch { return false; }
  if (!pid) return Date.now() - writtenMs <= PIDLESS_LOCK_STALE_MS;
  try { process.kill(pid, 0); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "EPERM") return false; }
  return !startedAfter(pid, writtenMs);
}

function tryLockDirectory(): boolean {
  if (heldByOlderMj()) return false;
  rmSync(LOCK, { recursive: true, force: true });
  try {
    mkdirSync(LOCK);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    return false;
  }
  writeFileSync(LOCK_SQLITE_PID, String(process.pid));
  writeFileSync(LOCK_PID, String(process.pid));
  return true;
}

async function untilLocked<T>(tryIt: () => T | null | false): Promise<T> {
  for (let i = 0; ; i++) {
    const got = tryIt();
    if (got) return got;
    if (i % 50 === 10) console.error(`waiting for Garmin's simulator (in use by pid ${pidIn(LOCK_PID) || "?"})`);
    await Bun.sleep(200);
  }
}

export async function withGarmin<T>(fn: () => Promise<T>): Promise<T> {
  mkdirSync(join(LOCK, ".."), { recursive: true, mode: 0o700 });
  const file = await untilLocked(lockFile);
  try {
    await untilLocked(tryLockDirectory);
    try {
      return await fn();
    } finally {
      if (pidIn(LOCK_PID) === process.pid) rmSync(LOCK, { recursive: true, force: true });
    }
  } finally {
    file.close();
  }
}

// Garmin's console writes a printed " as \" (and a backslash as itself).
export const printedLines = (out: string) => out.split("\n").map((l) => l.replace(/\r$/, "").replaceAll('\\"', '"'));

const LONGEST_MONKEYDO_PUSH_MS = 12_000;

export async function runInGarmin(prg: string, device: string, secs: number, until?: RegExp): Promise<string[]> {
  return withGarmin(() => runInGarminUnlocked(prg, device, secs, until));
}

async function runInGarminUnlocked(prg: string, device: string, secs: number, until?: RegExp): Promise<string[]> {
  await ensureGarminSim();
  const p = spawn(join(sdkPath(), "bin", "monkeydo"), [prg, device], { stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  p.stdout.on("data", (d) => (out += d));
  p.stderr.on("data", (d) => (out += d));
  let deadline = Date.now() + LONGEST_MONKEYDO_PUSH_MS + secs * 1000;
  while (Date.now() < deadline && p.exitCode === null) {
    if (/Encountered an app crash/.test(out) || (until && until.test(out))) break;
    if (out) deadline = Math.min(deadline, Date.now() + secs * 1000);
    await Bun.sleep(200);
  }
  p.kill();
  killMonkeydo();
  return printedLines(out).filter((l) => l.trim() !== "");
}

// monkeydo is a shell script around a JVM; killing the script leaves the JVM.
export function killMonkeydo() {
  spawnSync("pkill", ["-f", "MonkeyDo[D]eux"]);
}

// Garmin's simulator sometimes stops accepting pushes and prints nothing;
// restart it once and retry.
export async function restartGarminSim() {
  await stopGarminSim();
  await ensureGarminSim();
}

function readSavedGarmin(path: string): string[] {
  const text = readFileSync(path, "utf8");
  try {
    const j = JSON.parse(text) as { garmin?: unknown };
    if (Array.isArray(j?.garmin) && j.garmin.every((x) => typeof x === "string")) return j.garmin as string[];
  } catch {}
  return text.split("\n").map((l) => l.replace(/\r$/, "")).filter((l) => l.trim() !== "");
}

// The known watch-vs-Garmin differences the app met before each line it printed, by the line's place in the log.
export function knownDifferences(sim: Simulator): Map<number, string[]> {
  const known = new Map<number, string[]>();
  let pending: string[] = [];
  sim.onDiffers = (k) => pending.push(k);
  sim.onPrint = () => {
    if (pending.length) known.set(sim.log.length - 1, pending);
    pending = [];
  };
  return known;
}

// Garmin's simulator on an Intel or AMD computer prints some NaNs as -nan, where the watch and mj print nan.
const NAN_AND_ITS_PADDING = /\s*[-+]?nan/gi;
export function differsOnlyInNanSign(garmin: string, mj: string): boolean {
  const plain = (s: string) => s.replace(NAN_AND_ITS_PADDING, " nan");
  return garmin !== mj && /-nan/i.test(garmin) && !/-nan/i.test(mj) && plain(garmin) === plain(mj);
}

// The simulator ends its output with Error:, Details:, Stack: and a line per call. An app can print lines like the first two by itself.
export function withoutCrashReport(garmin: string[]): string[] {
  let end = garmin.length;
  const before = (line: RegExp) => line.test(garmin[end - 1] ?? "") && end-- > 0;
  while (before(/^(\s*|Encountered an app crash.*)$/));
  while (before(/^  - /));
  if (!before(/^Stack:/)) return garmin;
  before(/^Details:/);
  return /^Error: /.test(garmin[end - 1] ?? "") ? garmin.slice(0, end) : garmin;
}

export async function diffWithGarmin(prg: string, o: { device: string; secs: number; garminFrom?: string; script?: string }) {
  let garmin: string[];
  if (o.garminFrom) {
    garmin = readSavedGarmin(o.garminFrom);
  } else {
    garmin = await runInGarmin(prg, o.device, o.secs);
    if (garmin.length === 0) {
      await restartGarminSim();
      garmin = await runInGarmin(prg, o.device, o.secs);
    }
  }
  const s = new Session(prg, { deviceId: o.device });
  const known = knownDifferences(s.sim);
  s.start();
  if (o.script) s.run(o.script);
  else s.sim.runFor(o.secs * 1000);
  const { log, crash } = s.sim, oLines = log.map((l) => l.text);
  if (crash) oLines.splice(oLines.length - 1 - crash.stack.length, Infinity, `Error: ${crash.kind}`);
  const gLines = withoutCrashReport(garmin);
  const n = Math.min(gLines.length, oLines.length);
  const diffs: string[] = [];
  let knownN = 0;
  for (let i = 0; i < n; i++) {
    if (gLines[i] === oLines[i]) continue;
    const k = known.get(i) ?? (differsOnlyInNanSign(gLines[i]!, oLines[i]!) ? ["nanSign"] : undefined);
    if (k) { knownN++; diffs.push(`line ${i + 1} (known: the watch differs from Garmin's simulator here: ${k.join(", ")})\n  garmin: ${gLines[i]}\n  mj:     ${oLines[i]}`); continue; }
    diffs.push(`line ${i + 1}\n  garmin: ${gLines[i]}\n  mj:     ${oLines[i]}`);
  }
  const unknownN = diffs.length - knownN;
  // identical: same lines, same count. prefix-match: no mismatches, but one
  // side printed more (timing-dependent output, or one side stopped early:
  // check the tail). differ: a line mismatched. no-garmin-output: Garmin's
  // simulator printed nothing even after a restart, so nothing was checked.
  const outcome: "identical" | "prefix-match" | "differ" | "no-garmin-output" =
    gLines.length === 0 ? "no-garmin-output" : unknownN ? "differ" : gLines.length !== oLines.length ? "prefix-match" : "identical";
  const same = outcome === "identical";
  const tail =
    outcome === "prefix-match"
      ? ` (${gLines.length > oLines.length ? "garmin" : "mj"} printed ${Math.abs(gLines.length - oLines.length)} more lines; next: "${(gLines.length > oLines.length ? gLines : oLines)[n]}")`
      : "";
  const summary =
    outcome === "no-garmin-output"
      ? "Garmin's simulator printed nothing (even after a restart): nothing compared"
      : `${n} lines compared (garmin ${gLines.length}, mj ${oLines.length}): ${outcome}${unknownN ? `, ${unknownN} differ` : ""}${knownN ? ` (${knownN} where the watch differs from Garmin's simulator, as known)` : ""}${tail}`;
  return { same, outcome, summary, diffs, garmin: gLines, mj: oLines };
}
