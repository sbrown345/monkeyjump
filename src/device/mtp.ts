// `mj device`: talk to the real watch over USB (MTP) through tools/mtp.py.
//
// Lessons from the Rift Runner / Sprite Lab sessions baked in here:
// - folder ids shift between connections, so everything goes by path;
// - the stock mtp-sendfile failed on this watch, so we send with libmtp
//   directly and read the file back to verify it;
// - libmtp comes from Homebrew or nix on macOS (nix's is garbage-collectable: fetched on demand),
//   from the OS on Linux, or GVFS's mount stands in for it;
// - println output only reaches GARMIN/Apps/LOGS/<APP>.TXT if that file
//   already exists on the watch.

import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { z } from "zod";
import { appDir, chooseDevice, staleSource } from "../app/project.ts";
import { describeSource } from "../app/source-state.ts";
import { findingLine, lintReport } from "../lint/lint.ts";
import { fullStoreSpaceNote } from "../lint/store-size.ts";
import { enrichPrg } from "../prg/debugxml.ts";
import { isReleaseBuild, parsePrg, signerOf } from "../prg/reader.ts";
import { stringResource } from "../sim/resources.ts";
import { deviceInstalled, loadProfile, timingsFrom, WATCH_LOG_FILE_KB, type Profile } from "../sim/profile.ts";
import { connectedWatch, firmwareNotice, recordFirmware, type ConnectedWatch } from "./firmware.ts";
import { gvfsStorage, linuxUsbHasGarmin } from "./gvfs.ts";
import { readInstalledApps, type WatchApp } from "./installed.ts";
import { describePush, logWrittenBy, lostBy, pushOf, type BuildKind, type WaitingPrg } from "./pushed-build.ts";

const MTP = join(import.meta.dir, "..", "..", "tools", "mtp.py");
const GVFS = join(import.meta.dir, "gvfs.ts");
const TOOL_ENV_KEYS = ["PATH", "HOME", "TMPDIR", "LANG", "LC_ALL", "XDG_RUNTIME_DIR", "MJ_LIBMTP", "MJ_GVFS_ROOT", "DBUS_SESSION_BUS_ADDRESS"];

function toolEnv(): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const k of TOOL_ENV_KEYS) if (process.env[k] !== undefined) out[k] = process.env[k];
  return out;
}

const LOGS_DIR = "out/device-logs";
const MTP_TIMEOUT_MS = 120_000;
// Copying and reading back a big app (MJ Size goes to 24 MB) outlasts the base timeout.
const MTP_MS_PER_MB = 30_000;

export function mtp(...args: string[]): any {
  return mtpFor(MTP_TIMEOUT_MS, ...args);
}

function mtpFor(timeoutMs: number, ...args: string[]) {
  if (process.platform === "linux" && gvfsStorage() !== null) return runTool(timeoutMs, "GVFS", [process.execPath, "--no-env-file", GVFS, ...args]);
  const cmd = ["/usr/bin/python3", "-I", MTP, ...args];
  const r = runTool(timeoutMs, "MTP", cmd);
  if (r.libmtpMissing && process.platform === "darwin") {
    return { ok: false, error: "libmtp not found: run `brew install libmtp` (or `nix build nixpkgs#libmtp --no-link`)" };
  }
  return r;
}

export function runTool(timeoutMs: number, via: string, cmd: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "mj-tool-")), said = join(dir, "stdout");
  let r: SpawnSyncReturns<string>, stdout: string;
  try {
    // A pipe closes when the time limit stops the tool, and what it says after that, such as where the old file is, would be lost.
    const fd = openSync(said, "w");
    try {
      r = spawnSync(cmd[0]!, cmd.slice(1), { encoding: "utf8", env: toolEnv(), timeout: Math.ceil(timeoutMs), stdio: ["ignore", fd, "pipe"] });
    } finally {
      closeSync(fd);
    }
    stdout = readFileSync(said, "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // libmtp prints its own lines too ("Device 0 (...) is a Garmin Euduro 2."
  // after the result on a fenix 7X), so take the last line that is JSON.
  for (const line of stdout.trim().split("\n").reverse()) {
    try {
      return JSON.parse(line);
    } catch {}
  }
  if (r.error) return { ok: false, error: `${via} command timed out or failed: ${r.error.message}` };
  return { ok: false, error: (r.stderr || stdout || "mtp.py failed").trim() };
}

function usbHasGarmin(): boolean {
  if (process.platform === "linux") return linuxUsbHasGarmin();
  const r = spawnSync("ioreg", ["-p", "IOUSB", "-l", "-w0"], { encoding: "utf8" });
  return /"idVendor" = 2334\b/.test(r.stdout ?? "") || /Garmin/i.test(r.stdout ?? "");
}

export async function waitForWatch(timeoutS = 60): Promise<any> {
  const t0 = Date.now();
  let sawUsb = false;
  while (Date.now() - t0 < timeoutS * 1000) {
    const p = mtp("probe");
    if (p.ok) return p;
    sawUsb ||= usbHasGarmin();
    await Bun.sleep(2000);
  }
  const mac = process.platform === "darwin";
  return {
    ok: false,
    error: sawUsb
      ? mac
        ? "The Mac sees a Garmin USB device but not as MTP. Exit the app on the watch to the watch face, check for a macOS 'Allow accessory to connect' prompt, and reseat the cable."
        : "Linux sees a Garmin USB device but mj can't open it. If GVFS or KDE handles MTP, mount the watch (open it in the file manager, or `gio mount mtp://<host>/`) and mj uses that mount; otherwise stop the program holding it, exit the app on the watch to the watch face, and reseat the cable."
      : `No watch on USB. Plug it in (data cable) and unlock it${mac ? ", and approve any macOS 'Allow accessory to connect' prompt" : ""}.`,
  };
}

export function buildNote(file: string): { build?: BuildKind; note?: string } {
  try {
    if (isReleaseBuild(parsePrg(readFileSync(file)))) return { build: "release" };
  } catch {
    return {};
  }
  return { build: "debug", note: "Debug build: use it to collect logs, and push a release build to play (skills/monkeyjump/release-build.md in the monkeyjump repo)." };
}

export function lintBeforePush(file: string): string[] {
  const { device } = chooseDevice(file, undefined, { prg: file });
  try {
    const prg = parsePrg(readFileSync(file)), profile = loadProfile(device);
    enrichPrg(prg, file, device);
    const { findings } = lintReport(prg, { ciq: profile.ciqVersion, profile });
    return findings.filter((f) => f.severity !== "info" && !f.rule.startsWith("perf-")).map(findingLine);
  } catch (error) {
    return [`not checked by mj lint: ${error instanceof Error ? error.message : String(error)}`];
  }
}

let connected: ConnectedWatch | null | undefined;

// On stderr, so a command's JSON on stdout stays JSON.
function noteWatch(): ConnectedWatch | null {
  if (connected !== undefined) return connected;
  connected = connectedWatch((path, local) => mtp("get", path, local));
  if (!connected) {
    console.error("could not read the watch's firmware (GARMIN/GarminDevice.xml), so mj can't tell whether its timings still fit");
    return connected;
  }
  recordFirmware(connected.device, connected.firmware);
  const profile = deviceInstalled(connected.device) ? loadProfile(connected.device) : null;
  console.error(`watch: ${connected.device}, firmware ${connected.firmware}${profile ? `; mj's timings are from ${timingsFrom(profile)}` : ""}`);
  const notice = profile && firmwareNotice(profile);
  if (notice) console.error(notice);
  return connected;
}

function watchProfile(): Profile | null {
  const watch = noteWatch();
  return watch && deviceInstalled(watch.device) ? loadProfile(watch.device) : null;
}

const SAYS_WATCH = new Set(["wait", "push", "installed", "logs", "crashes"]);

export async function deviceRun(args: string[]): Promise<any> {
  const r = await runCommand(args);
  const reached = args[0] === "logs" ? Object.values(r).some((v) => typeof v === "object") : r.ok;
  if (!reached || !SAYS_WATCH.has(args[0] ?? "")) return r;
  const watch = noteWatch();
  if (watch && args[0] === "logs") writeFileSync(join(resolve(args[2] ?? LOGS_DIR), "watch.json"), JSON.stringify({ ...watch, logsPulled: new Date().toISOString() }, null, 2) + "\n");
  return r;
}

async function runCommand(args: string[]) {
  const [cmd, ...a] = args;
  switch (cmd) {
    case "wait":
      return waitForWatch(Number(a[0] ?? 60));
    case "ls":
      return mtp("ls", a[0] ?? "GARMIN/Apps");
    case "push": {
      // Install a .prg: GARMIN/Apps/<NAME>.PRG, verified by read-back. Also
      // creates LOGS/<NAME>.TXT so System.println output is kept on the watch.
      const file = resolve(a[0]!);
      const name = basename(file).toUpperCase();
      const bytes = statSync(file).size;
      const app = appIdentity(file);
      const clash = signerClash(readPushes(), app);
      if (clash && !a.includes("--new-signer")) return { ok: false, error: clash };
      const built = buildNote(file), pushes = readPushes(), installed = watchApps();
      const folder: Listing & { error?: string } = mtp("ls", "GARMIN/Apps");
      if (!folder.ok) return folder;
      const waiting = waitingPrgs(folder).map((w): WaitingPrg => ({ ...w, push: pushOf(pushes, w) }));
      const inTheWay = waiting.find((w) => w.prg === name);
      if (inTheWay && !inTheWay.push) inTheWay.push = identifyWaiting(inTheWay);
      const lost = lostBy({ ...app, prg: name, build: built.build }, pushes, waiting, (id) => !installed || installed.some((i) => i.appId === id));
      if (lost && !a.includes("--replace")) return { ok: false, error: lost };
      const push: Push = { prg: name, label: app.label, bytes, at: new Date().toISOString(), logBytes: null, appId: app.appId, signer: app.signer, build: built.build, source: describeSource(file) ?? undefined };
      const pushed = describePush(push);
      console.error(`copying the ${pushed}`);
      const r = mtpFor(MTP_TIMEOUT_MS + (bytes / 2 ** 20) * MTP_MS_PER_MB, "put", file, "GARMIN/Apps", name);
      if (!r.ok) return r;
      const log = name.replace(/\.PRG$/, ".TXT");
      const l = mtp("ls", "GARMIN/Apps/LOGS");
      const logEntry = entryIn(l, log);
      if (l.ok && !logEntry) r.logFile = mtp("touch", "GARMIN/Apps/LOGS", log);
      try {
        const sizes = l.ok ? { logBytes: logEntry?.size ?? 0, rotatedBytes: entryIn(l, name.replace(/\.PRG$/, ".BAK"))?.size || null } : {};
        recordPush({ ...push, ...sizes });
      } catch (error) {
        r.trackingError = error instanceof Error ? error.message : String(error);
      }
      const others = waiting.filter((w) => w.prg !== name);
      return {
        pushed, ...r, ...built, label: app.label, bytes,
        ...installNotes(app, name, bytes, installed, others.map((o) => ({ prg: o.prg, bytes: o.bytes, appId: o.push?.appId ?? null })), watchProfile()),
        alsoWaiting: others.length ? others.map((o) => (o.push ? describePush(o.push) : o.prg)) : undefined,
      };
    }
    case "installed":
      return installedReport();
    case "put": {
      const file = resolve(a[0]!);
      return mtpFor(MTP_TIMEOUT_MS + (statSync(file).size / 2 ** 20) * MTP_MS_PER_MB, "put", file, a[1]!, a[2] ?? basename(file));
    }
    case "get":
    case "pull":
      return mtp("get", a[0]!, resolve(a[1] ?? basename(a[0]!)));
    case "logs": {
      // Pull the app's println log plus the watch's crash logs.
      const outDir = resolve(a[1] ?? LOGS_DIR);
      mkdirSync(outDir, { recursive: true });
      const app = (a[0] ?? "").toUpperCase().replace(/\.PRG$/, "");
      const res: Record<string, unknown> = {};
      const files = [app ? `GARMIN/Apps/LOGS/${app}.TXT` : null, "GARMIN/Apps/LOGS/CIQ_LOG.YML", "GARMIN/Apps/LOGS/CIQ_LOG.BAK", "GARMIN/Apps/LOGS/CIQ_LOG.TXT", "GARMIN/Apps/LOGS/ERR_LOG.TXT"].filter(Boolean) as string[];
      for (const f of files) {
        const local = join(outDir, basename(f));
        // Never lose an earlier pull: keep a timestamped copy of any
        // non-empty local file before overwriting it.
        if (existsSync(local) && statSync(local).size > 0) {
          const stamp = statSync(local).mtime.toISOString().replace(/[:.]/g, "-");
          copyFileSync(local, join(outDir, `${basename(f, extname(f))}.${stamp}${extname(f)}`));
        }
        const r = mtp("get", f, local);
        res[f] = r.ok ? { local, size: r.size, tail: readFileSync(local, "utf8").split("\n").slice(-40).join("\n") } : r.error;
      }
      if (app) {
        const from = `GARMIN/Apps/LOGS/${app}.PRF`, fresh = join(outDir, `${app}.PRF.new`), local = join(outDir, `${app}.PRF`);
        const r = mtp("get", from, fresh);
        if (r.ok) {
          if (existsSync(local) && !readFileSync(local).equals(readFileSync(fresh))) {
            renameSync(local, join(outDir, `${app}.${statSync(local).mtime.toISOString().replace(/[:.]/g, "-")}.PRF`));
          }
          renameSync(fresh, local);
          res[from] = { local, size: r.size, tail: "the watch's own times for each function (mj build --profile)" };
        }
      }
      // The watch rotates an app's log mid-run: <APP>.TXT becomes
      // <APP>.BAK and a new .TXT starts. The .BAK holds the
      // lines just before the .TXT, so put them back in front.
      const pulled = res[`GARMIN/Apps/LOGS/${app}.TXT`] as { local?: string; size: number } | undefined;
      let rotated: number | null = null, rotatedKnown = true;
      if (app && pulled?.local) {
        const bak = join(outDir, `${app}.BAK`);
        const rb = mtp("get", `GARMIN/Apps/LOGS/${app}.BAK`, bak);
        rotatedKnown = rb.ok || String(rb.error).startsWith("missing");
        if (rb.ok && existsSync(bak) && statSync(bak).size > 0) {
          const local = join(outDir, `${app}.TXT`);
          const b = readFileSync(bak, "utf8");
          writeFileSync(local, b + (b.endsWith("\n") ? "" : "\n") + readFileSync(local, "utf8"));
          rotated = rb.size;
          res[`GARMIN/Apps/LOGS/${app}.BAK`] = { local: bak, size: rb.size, tail: `joined in front of ${app}.TXT (the watch rotates logs at ~${WATCH_LOG_FILE_KB} KB)` };
        }
        const push = readPushes().findLast((p) => p.prg === `${app}.PRG`);
        if (push) res["written by"] = logWrittenBy(push, pushState(push, mtp("ls", "GARMIN/Apps"), watchApps()), { log: pulled.size, rotated: rotatedKnown ? rotated : undefined }, readFileSync(pulled.local));
      }
      return res;
    }
    case "crashes": {
      // The firmware's own crash records (a crash that takes the watch down
      // writes nothing to CIQ_LOG): GARMIN/Debug/Uploads/Error/err_log(N).txt,
      // JSON with the time, cause, RTL error number, registers and backtrace.
      // (GARMIN/Debug/dump/RAM*.zip are encrypted RAM dumps meant for Garmin.)
      const outDir = resolve(a[0] ?? "out/device-logs/firmware");
      mkdirSync(outDir, { recursive: true });
      // The latest report can also sit in GARMIN/Debug as err_log.txt/.bak
      // (WristDoom's RTL trap of 2026-11-23 was only there).
      const dirs = ["GARMIN/Debug/Uploads/Error", "GARMIN/Debug"];
      const listed = dirs.map((d) => ({ d, l: mtp("ls", d) }));
      if (!listed.some((x) => x.l.ok)) return listed[0]!.l;
      const crashes: FirmwareCrash[] = [];
      const seen = new Set<string>();
      for (const { d, l } of listed) {
        if (!l.ok) continue;
        for (const e of l.entries) {
          const safeName = basename(e.name);
          if (e.folder || !/^err_log/i.test(safeName)) continue;
          const local = join(outDir, `${d === "GARMIN/Debug" ? "debug-" : ""}${safeName.replace(/[()]/g, "_")}`);
          const r = mtp("get", `${d}/${safeName}`, local);
          if (!r.ok) continue;
          for (const c of parseErrLog(readFileSync(local, "utf8"), e.name)) {
            const key = `${c.ms} ${c.cause}`;
            if (!seen.has(key)) crashes.push(c);
            seen.add(key);
          }
        }
      }
      crashes.sort((x, y) => x.ms - y.ms);
      return { ok: true, dir: outDir, crashes };
    }
    case "touch":
      return mtp("touch", a[0]!, a[1]!);
    case "del":
      return mtp("del", a[0]!);
    default:
      return { ok: false, error: "usage: device wait|ls [path]|push app.prg|put <file> <dir> [name]|installed|pull <path> [local]|logs <APP> [dir]|crashes [dir]|touch <dir> <name>|del <path>" };
  }
}

// A verified copy is not an install. After unplugging, the fenix 9 Pro checks
// apps and maps, installs each PRG and deletes it from GARMIN/Apps, success or
// not; an app it drops leaves no log anywhere (WATCH-PERF.md, "How big a PRG").
// One record per user, not per checkout: every worktree pushes to the same watch.
const PUSHES = join(homedir(), ".monkeyjump", "device-pushes.json");
const BIG_APP_BYTES = 8 * 2 ** 20;
const LARGEST_OBSERVED_INSTALL_MB = 210;

interface Listing { ok: boolean; entries?: { name: string; size: number }[] }
const waitingPrgs = (dir: Listing): { prg: string; bytes: number }[] => (dir.entries ?? []).flatMap((e) => (/\.PRG$/i.test(e.name) ? [{ prg: e.name.toUpperCase(), bytes: e.size }] : []));
const entryIn = (dir: Listing, upperName: string) => dir.ok ? dir.entries?.find((e) => e.name.toUpperCase() === upperName) : undefined;

const pushHistory = z.array(z.object({
  prg: z.string(), label: z.string().nullable(), bytes: z.number(), at: z.string(), logBytes: z.number().nullable(),
  appId: z.string().nullable().optional(), signer: z.string().nullable().optional(),
  replaced: z.boolean().optional(),
  build: z.enum(["debug", "release"]).optional(), source: z.string().optional(),
  // The size of the log the watch rotated out, <APP>.BAK, or null when there was none.
  rotatedBytes: z.number().nullable().optional(),
}));
export type Push = z.infer<typeof pushHistory>[number];

export interface AppIdentity { label: string | null; appId: string | null; signer: string | null }

export function appIdentity(file: string): AppIdentity {
  const app: AppIdentity = { label: null, appId: null, signer: null };
  try {
    const prg = parsePrg(readFileSync(file)), ep = prg.entryPoints[0];
    app.appId = ep?.uuid ?? null;
    app.signer = signerOf(prg);
    // A release PRG doesn't name its resource tables.
    enrichPrg(prg, file, chooseDevice(file, undefined, { prg: file }).device);
    app.label = ep ? stringResource(prg, ep.labelSym) : null;
  } catch {}
  return app;
}

// The watch keeps an app's Application.Storage only for the key that signed
// it: an app lost its stored key to an update signed by another (2026-12-06).
export function signerClash(pushes: Push[], app: AppIdentity): string | null {
  if (!app.appId || !app.signer) return null;
  const last = pushes.findLast((p) => p.appId === app.appId && p.signer);
  if (!last || last.signer === app.signer) return null;
  return `${app.label ?? last.prg} was pushed on ${last.at} signed by key ${last.signer}, and this build is signed by ${app.signer}. The watch would drop the app's storage (keys, settings, saved data). Build with the key that signed it before (CIQ_KEY, or copy it to ~/.monkeyjump/developer_key.der), or pass --new-signer to start the app over.`;
}

function readPushes(): Push[] {
  return existsSync(PUSHES) ? pushHistory.parse(JSON.parse(readFileSync(PUSHES, "utf8"))) : [];
}

export function withPush(pushes: Push[], p: Push): Push[] {
  const kept = pushes.flatMap((q) => {
    const sameApp = !!p.appId && q.appId === p.appId;
    if (!sameApp && q.prg !== p.prg) return [q];
    const onlyRecordOfItsSigner = q.appId && q.signer && !(sameApp && p.signer);
    return onlyRecordOfItsSigner ? [{ ...q, replaced: true }] : [];
  });
  return [...kept, p];
}

function recordPush(p: Push) {
  mkdirSync(dirname(PUSHES), { recursive: true, mode: 0o700 });
  const pushes = withPush(readPushes(), p);
  const temporary = `${PUSHES}.${process.pid}.tmp`;
  try {
    writeFileSync(temporary, JSON.stringify(pushes, null, 2) + "\n");
    renameSync(temporary, PUSHES);
  } finally {
    rmSync(temporary, { force: true });
  }
}

export function installNotes(app: AppIdentity, prg: string, bytes: number, installed: WatchApp[] | null, waiting: { prg: string; bytes: number; appId: string | null }[] = [], watch: Profile | null = null) {
  const { label, appId } = app;
  const growthOf = (p: { prg: string; bytes: number; appId: string | null }) => p.bytes - (installed?.find((a) => p.appId ? a.appId === p.appId : a.prg === p.prg)?.bytes ?? 0);
  const growth = growthOf({ prg, bytes, appId }), waitingGrowth = waiting.reduce((sum, w) => sum + growthOf(w), 0);
  const installedBytes = installed?.reduce((sum, a) => sum + a.bytes, 0);
  const total = installedBytes === undefined ? undefined : installedBytes + growth + waitingGrowth;
  const totalMb = total === undefined ? undefined : total / 2 ** 20;
  let size: string | undefined;
  if (growth > 0 && totalMb !== undefined && totalMb > LARGEST_OBSERVED_INSTALL_MB) {
    size = `Installed apps${waiting.length ? ", the ones waiting" : ""} plus this build would total ${totalMb.toFixed(1)} MB. The largest total observed on the fenix 9 Pro was ${LARGEST_OBSERVED_INSTALL_MB} MB. The actual limit is unknown.`;
  } else if (bytes > BIG_APP_BYTES) {
    size = `This build is ${(bytes / 2 ** 20).toFixed(1)} MB.`;
  }
  const look = label ? `look for "${label}" in the apps list` : "look for the app in the apps list";
  return {
    next: `Copied, not installed yet. Unplug: the watch checks apps, installs the PRG and removes it from GARMIN/Apps (normal). Then ${look}. Next plug-in, \`mj device installed\` says whether the watch installed it.`,
    warning: size && `${size} The watch silently drops apps that do not fit. Check \`mj device installed\` after reconnecting.`,
    storeSpace: total !== undefined && watch ? fullStoreSpaceNote(total, watch) : undefined,
  };
}

/** Reads a PRG that waits on the watch and isn't in this computer's record, so mj knows what a push would replace. */
function identifyWaiting(w: WaitingPrg): Push | undefined {
  const dir = mkdtempSync(join(tmpdir(), "mj-waiting-"));
  try {
    const local = join(dir, w.prg);
    if (!mtpFor(MTP_TIMEOUT_MS + (w.bytes / 2 ** 20) * MTP_MS_PER_MB, "get", `GARMIN/Apps/${w.prg}`, local).ok) return undefined;
    const app = appIdentity(local);
    return app.appId ? { ...app, prg: w.prg, bytes: w.bytes, at: "", logBytes: null, build: buildNote(local).build } : undefined;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function watchApps(): WatchApp[] | null {
  const dir = mkdtempSync(join(tmpdir(), "mj-apps-"));
  try {
    const local = join(dir, "OUT.BIN");
    const apps = mtp("get", "GARMIN/Apps/OUT.BIN", local).ok ? readInstalledApps(readFileSync(local)) : [];
    return apps.length ? apps : null;
  } catch (error) {
    console.error(`could not read the watch's list of installed apps: ${error instanceof Error ? error.message : error}`);
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function installState(p: Push, apps: WatchApp[]): string {
  const app = apps.find((a) => p.appId ? a.appId === p.appId : a.prg === p.prg);
  if (!app) return "not installed: dropped by the watch, or deleted on it";
  return app.bytes === p.bytes ? "installed: the build last pushed" : `installed, but another build: ${app.bytes} bytes, and the last push was ${p.bytes}`;
}

function pushState(p: Push, apps: Listing, onWatch: WatchApp[] | null): string {
  if (entryIn(apps, p.prg)) return "waiting: copied, the watch hasn't installed it yet (unplug)";
  return onWatch ? installState(p, onWatch) : "unknown: the watch's list of installed apps couldn't be read";
}

function installedReport() {
  const apps: Listing = mtp("ls", "GARMIN/Apps");
  if (!apps.ok) return apps;
  const logs: Listing = mtp("ls", "GARMIN/Apps/LOGS");
  const size = (dir: Listing, n: string) => entryIn(dir, n)?.size;
  const pushes = readPushes().filter((p) => !p.replaced);
  const mb = (bytes: number) => +(bytes / 2 ** 20).toFixed(2);
  const onWatch = watchApps();
  const pushed = pushes.map((p) => {
    const logNow = size(logs, p.prg.replace(/\.PRG$/, ".TXT"));
    const state = pushState(p, apps, onWatch);
    const loggedSince = !logs.ok || p.logBytes === null || logNow === undefined ? null : logNow !== p.logBytes;
    return { label: p.label ?? onWatch?.find((a) => a.appId === p.appId)?.label ?? null, prg: p.prg, build: p.build, source: p.source, mb: mb(p.bytes), pushed: p.at, state, loggedSince };
  });
  if (!onWatch) return { ok: true, pushed };
  const total = onWatch.reduce((t, a) => t + a.bytes, 0), watch = watchProfile();
  return {
    ok: true,
    pushed,
    onWatch: onWatch.map((a) => ({ label: a.label, prg: a.prg, mb: mb(a.bytes) })),
    onWatchMb: mb(total),
    storeSpace: watch ? fullStoreSpaceNote(total, watch) : undefined,
  };
}

export interface FirmwareCrash { file: string; ms: number; time: string; cause: string; rtl?: string; reason?: string; pc?: string; firmware: string; text: string[] }

// Words in registers and the backtrace that are really text (memory written
// with string bytes is a sign of corruption; Connect IQ crash-report words
// such as "Stac", "glob", "- pc" mean the firmware died writing an app's
// crash report).
function asciiWords(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(/0x([0-9a-f]{8})/gi)) {
    const v = parseInt(m[1]!, 16);
    const b = [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    if (b.every((c) => c >= 32 && c < 127)) out.push(String.fromCharCode(...b));
  }
  return [...new Set(out)];
}

export function parseErrLog(text: string, file: string): FirmwareCrash[] {
  let j: any[];
  try { j = JSON.parse(text); } catch { return []; }
  return (Array.isArray(j) ? j : [j]).filter((e) => e && typeof e === "object").map((e) => {
    const p = e.proprietary_info ?? {};
    return {
      file,
      ms: Number(e.ms_since_epoch ?? 0),
      time: p.Time ?? p.TIME ?? new Date(Number(e.ms_since_epoch ?? 0)).toISOString(),
      cause: e.error_cause ?? "?",
      rtl: p["RTL Error Number"],
      reason: p.reason,
      pc: p.programCounter,
      firmware: e.system_version ?? "?",
      text: asciiWords(`${e.backtrace ?? ""} ${p.rtl_reg ?? ""}`),
    };
  });
}

export interface AppCrash { time: string; app: string; file: string; error: string; at: string; firmware: string }

export function appCrashes(crashLogs: string[]): AppCrash[] {
  const found = new Map<string, AppCrash>();
  for (const block of crashLogs.flatMap((log) => log.split(/^---\s*$/m))) {
    const field = (name: string) => new RegExp(`^${name}: *(.*?)\\s*$`, "m").exec(block)?.[1]?.replace(/^'(.*)'$/, "$1") ?? "";
    const file = field("Filename"), time = field("Time");
    if (!file || !time) continue;
    const top = /File: '?([^'\n]*)'?\s+Line: (\d+)\s+Function: (.*)/.exec(block);
    const pc = /- pc: (0x[0-9a-f]+)/i.exec(block)?.[1];
    const at = top ? `${basename(top[1]!)}:${top[2]} in ${top[3]!.trim()}` : pc ? `pc ${pc}` : "no stack";
    found.set(`${time} ${file} ${at}`, { time, app: field("Appname"), file, error: field("Error"), at, firmware: field("Firmware-Version") });
  }
  return [...found.values()].sort((a, b) => a.time.localeCompare(b.time));
}

const CRASHES_SHOWN = 5;
export function crashAdvice(crashes: AppCrash[], app: string): string[] {
  const name = app.toUpperCase().replace(/\.PRG$/, "");
  const mine = crashes.filter((c) => !name || c.file.toUpperCase() === name);
  if (!mine.length) return [];
  const older = mine.length - CRASHES_SHOWN;
  return [
    "",
    `WATCH CRASHES: ${mine.length}${name ? ` of ${name}` : ""} in the watch's crash logs${older > 0 ? `, the last ${CRASHES_SHOWN} of them` : ""}`,
    ...mine.slice(-CRASHES_SHOWN).map((c) => `  ${c.time}  ${c.app || c.file}  ${c.error}  at ${c.at}  (firmware ${c.firmware})`),
    "Play the same steps on the same build in mj. If mj doesn't stop at the same line, mj has a bug: mj is ordinary code, not a fixed reference. Fix mj in the same turn, with a test, then the app (skills/monkeyjump/watch.md, \"When the watch and mj differ\").",
  ];
}

export async function deviceCli(pos: string[], flags: Record<string, string | boolean>) {
  if (pos[0] === "push" && pos[1]) for (const line of lintBeforePush(resolve(pos[1]))) console.error(line);
  const stale = pos[0] === "push" && pos[1] && existsSync(pos[1]) ? staleSource(appDir(pos[1]) ?? "", pos[1]) : null;
  if (stale) console.error(`warning [stale] ${stale} is newer than ${pos[1]}: this copies the old build (mj build)`);
  const r = await deviceRun([...pos, ...["new-signer", "replace"].filter((f) => flags[f]).map((f) => `--${f}`)]);
  if (pos[0] === "crashes" && r?.ok) {
    for (const c of r.crashes as FirmwareCrash[]) {
      console.log(`${c.time}  ${c.cause}${c.rtl ? ` ${c.rtl}` : ""}${c.reason ? ` (${c.reason})` : ""}  firmware ${c.firmware}${c.text.length ? `  text in registers: ${c.text.map((t) => JSON.stringify(t)).join(" ")}` : ""}`);
    }
    console.log(`(${r.crashes.length} firmware crash records, copies in ${r.dir})`);
    return;
  }
  if (pos[0] === "logs" && r && typeof r === "object") {
    for (const [k, v] of Object.entries(r)) {
      console.log(`== ${k}`);
      console.log(typeof v === "string" ? v : (v as any).tail);
    }
    const crashLogs = Object.entries(r).flatMap(([k, v]) => (k.includes("CIQ_LOG") && v && typeof v === "object" ? [readFileSync((v as { local: string }).local, "utf8")] : []));
    for (const line of crashAdvice(appCrashes(crashLogs), pos[1] ?? "")) console.log(line);
    return;
  }
  console.log(JSON.stringify(r, null, 2));
  if (r && r.ok === false) process.exit(1);
}
