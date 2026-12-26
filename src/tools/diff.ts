// `mj diff`: run the same PRG in Garmin's simulator (via monkeydo) and in
// monkeyjump, and compare what the app printed. Garmin's simulator is the
// reference for *language/API behaviour* (not timing): a line that differs
// points at a VM or native bug here.

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Session } from "../session.ts";
import { sdkPath } from "../sim/profile.ts";
import type { Simulator } from "../sim/sim.ts";
import { ensureGarminSim, stopGarminSim } from "./garmin-sim.ts";

// Garmin's simulator runs one app at a time for the whole user, so every
// checkout of mj shares one lock: a directory holding the holder's pid. A
// dead holder's lock is taken over by whoever first creates its
// takeover-<pid> marker, so two waiters can't both take it.
const LOCK = process.env.MJ_GARMIN_LOCK ?? join(homedir(), ".monkeyjump", "garmin.lock");
const LOCK_PID = join(LOCK, "pid");
const PIDLESS_LOCK_STALE_MS = 10_000;

function writeLockPid() {
  const tmp = `${LOCK_PID}.${process.pid}`;
  writeFileSync(tmp, String(process.pid));
  renameSync(tmp, LOCK_PID);
}

function lockHolder(): { pid: number; dead: boolean; key: string } | null {
  let pid = 0;
  try { pid = Number(readFileSync(LOCK_PID, "utf8")); } catch {}
  if (pid > 0) {
    let alive = false;
    try { process.kill(pid, 0); alive = true; } catch (e) { alive = (e as NodeJS.ErrnoException).code === "EPERM"; }
    return { pid, dead: !alive, key: String(pid) };
  }
  try {
    const age = Date.now() - statSync(LOCK).mtimeMs;
    return { pid: 0, dead: age > PIDLESS_LOCK_STALE_MS, key: `nopid-${Math.round(statSync(LOCK).mtimeMs)}` };
  } catch {
    return null;
  }
}

function tryLock(): boolean {
  try {
    mkdirSync(LOCK);
    writeLockPid();
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  }
  const h = lockHolder();
  if (!h?.dead) return false;
  try {
    mkdirSync(join(LOCK, `takeover-${h.key}`));
  } catch {
    return false;
  }
  writeLockPid();
  return true;
}

export async function withGarmin<T>(fn: () => Promise<T>): Promise<T> {
  mkdirSync(join(LOCK, ".."), { recursive: true, mode: 0o700 });
  for (let i = 0; !tryLock(); i++) {
    if (i % 50 === 10) console.error(`waiting for Garmin's simulator (in use by pid ${lockHolder()?.pid ?? "?"})`);
    await Bun.sleep(200);
  }
  try {
    return await fn();
  } finally {
    let mine = false;
    try { mine = Number(readFileSync(LOCK_PID, "utf8")) === process.pid; } catch {}
    if (mine) rmSync(LOCK, { recursive: true, force: true });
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
  const ours = s.sim.log.map((l) => l.text);
  if (s.sim.crash) ours.push(`Error: ${s.sim.crash.kind}`);
  const gLines = garmin.filter((l) => !/^(Stack:|  - |Details:|Encountered an app crash)/.test(l));
  const kept = ours.map((text, at) => ({ text, at })).filter(({ text }) => !/^  at /.test(text) && !/^[A-Z][\w ]+(Error|Exception): /.test(text));
  const oLines = kept.map((l) => l.text);
  const n = Math.min(gLines.length, oLines.length);
  const diffs: string[] = [];
  let knownN = 0;
  for (let i = 0; i < n; i++) {
    if (gLines[i] === oLines[i]) continue;
    const k = known.get(kept[i]!.at) ?? (differsOnlyInNanSign(gLines[i]!, oLines[i]!) ? ["nanSign"] : undefined);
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
