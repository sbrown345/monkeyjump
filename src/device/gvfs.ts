import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

// On Linux, GVFS (GNOME, or an automounter built on Gio) claims the watch's USB interface as soon as it
// appears, and libmtp then fails with "device is busy". The same watch is reachable through GVFS's FUSE
// mount, so `mj device` works on files there instead. Results match tools/mtp.py's JSON.

const GARMIN_VENDOR = "091e";

export interface MtpEntry { name: string; size: number; folder: boolean }
export type MtpResult = { ok: boolean; error?: string; [key: string]: unknown };

function gvfsRoot(): string {
  if (process.env.MJ_GVFS_ROOT) return process.env.MJ_GVFS_ROOT;
  const runtime = process.env.XDG_RUNTIME_DIR ?? `/run/user/${process.getuid?.() ?? 1000}`;
  return join(runtime, "gvfs");
}

export function gvfsStorage(): string | null {
  const root = gvfsRoot();
  if (!existsSync(root)) return null;
  for (const mount of readdirSync(root)) {
    if (!new RegExp(`^mtp:host=${GARMIN_VENDOR}_`, "i").test(mount)) continue;
    const dir = join(root, mount);
    let storages: string[];
    try { storages = readdirSync(dir); } catch { continue; }
    for (const s of storages) {
      try {
        if (readdirSync(join(dir, s)).some((n) => n.toLowerCase() === "garmin")) return join(dir, s);
      } catch {}
    }
  }
  return null;
}

function resolvePath(storage: string, path: string): string | null {
  let cur = storage;
  for (const part of path.split("/").filter(Boolean)) {
    let names: string[];
    try { names = readdirSync(cur); } catch { return null; }
    const hit = names.find((n) => n.toLowerCase() === part.toLowerCase());
    if (hit === undefined) return null;
    cur = join(cur, hit);
  }
  return cur;
}

function sha(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function entries(dir: string): MtpEntry[] {
  return readdirSync(dir).map((name) => {
    const st = statSync(join(dir, name));
    return { name, size: st.size, folder: st.isDirectory() };
  });
}

// copyFileSync on GVFS's FUSE mount fails with ENOTSUP (measured with a fenix 9 Pro); `gio copy` writes
// through the same backend.
function copyIn(local: string, dest: string): boolean {
  try {
    copyFileSync(local, dest);
    return true;
  } catch {
    return spawnSync("gio", ["copy", local, dest], { encoding: "utf8" }).status === 0;
  }
}

// The new file goes in under a temporary name and replaces the old one only once it is complete (and
// verified), so a failed or interrupted copy leaves the old file. The temporary name keeps the real
// extension: the watch refuses to create a file with an extension it doesn't expect there ("Could not send
// object info" for `.part`; measured with a fenix 9 Pro).
function writeFile(storage: string, local: string, dirpath: string, name: string, verify: boolean): MtpResult {
  if (!name || name === "." || name === ".." || /[/\\]/.test(name)) return { ok: false, error: "bad file name " + name };
  if (!statSync(local).isFile()) return { ok: false, error: "not a file: " + local };
  const dir = resolvePath(storage, dirpath);
  if (dir === null) return { ok: false, error: "missing folder " + dirpath };
  if (named(dir, name).some((n) => statSync(join(dir, n)).isDirectory())) return { ok: false, error: `${dirpath}/${name} is a folder` };
  const tmp = join(dir, `mj-tmp-${name}`);
  drop(tmp);
  if (!copyIn(local, tmp)) {
    drop(tmp);
    return { ok: false, error: "send failed" };
  }
  const out: MtpResult = { ok: true, name, folder: dirpath, via: "gvfs" };
  if (verify) {
    out.verified = sha(tmp) === sha(local);
    if (!out.verified) {
      drop(tmp);
      return { ...out, ok: false, error: "read-back differs" };
    }
  }
  const error = swapIn(dir, dirpath, tmp, name);
  return error === undefined ? out : { ...out, ok: false, error };
}

const drop = (p: string) => { try { unlinkSync(p); } catch {} };
const PARKED = "mj-old-";
const STOP_SIGNALS = ["SIGTERM", "SIGINT", "SIGHUP"] as const;
const named = (dir: string, name: string) => readdirSync(dir).filter((n) => n.toLowerCase() === name.toLowerCase());

function swapIn(dir: string, dirpath: string, tmp: string, name: string): string | undefined {
  const finishFirst = () => {};
  for (const s of STOP_SIGNALS) process.on(s, finishFirst);
  const moved: string[] = [];
  try {
    for (const old of named(dir, name)) {
      renameSync(join(dir, old), join(dir, PARKED + old));
      moved.push(old);
    }
    renameSync(tmp, join(dir, name));
  } catch (e) {
    drop(tmp);
    const why = e instanceof Error ? e.message : String(e);
    const stuck = moved.filter((old) => {
      try {
        renameSync(join(dir, PARKED + old), join(dir, old));
        return false;
      } catch {
        return true;
      }
    });
    let there: string[] = [], parkedBefore: string[] = [];
    try { [there, parkedBefore] = [named(dir, name), named(dir, PARKED + name)]; } catch {}
    const only = stuck.length ? stuck.map((old) => PARKED + old) : there.length ? [] : parkedBefore;
    if (only.length) return `${why}. The old ${name} could not be put back. The only copy is ${only.map((n) => `${dirpath}/${n}`).join(" and ")} on the watch: fetch it with mj device pull before you unplug`;
    return there.length ? `${why}: the old ${name} is back on the watch` : why;
  } finally {
    for (const s of STOP_SIGNALS) process.off(s, finishFirst);
  }
  for (const parked of named(dir, PARKED + name)) {
    try {
      unlinkSync(join(dir, parked));
    } catch {
      return `the new ${name} is on the watch, but the old one is still there as ${dirpath}/${parked}: remove it with mj device del before you unplug, or the watch may install both`;
    }
  }
  return undefined;
}

export function gvfsRun(storage: string, args: string[], tmpEmpty: () => string): MtpResult {
  const [cmd, ...a] = args;
  try {
    if (cmd === "probe") return { ok: true, root: readdirSync(storage), via: "gvfs" };
    if (cmd === "ls") {
      const dir = resolvePath(storage, a[0] ?? "");
      return dir === null ? { ok: false, error: "missing " + a[0] } : { ok: true, entries: entries(dir) };
    }
    if (cmd === "get") {
      const src = resolvePath(storage, a[0]!);
      if (src === null) return { ok: false, error: "missing " + a[0] };
      copyFileSync(src, a[1]!);
      return { ok: true, size: statSync(src).size, path: a[1] };
    }
    if (cmd === "put") return writeFile(storage, a[0]!, a[1]!, a[2]!, true);
    if (cmd === "touch") {
      const dir = resolvePath(storage, a[0]!);
      if (dir !== null && readdirSync(dir).some((n) => n.toLowerCase() === a[1]!.toLowerCase())) return { ok: true, name: a[1], folder: a[0], existed: true, via: "gvfs" };
      const local = tmpEmpty();
      writeFileSync(local, "");
      try {
        return writeFile(storage, local, a[0]!, a[1]!, false);
      } finally {
        try { unlinkSync(local); } catch {}
      }
    }
    if (cmd === "del") {
      const p = resolvePath(storage, a[0]!);
      if (p === null) return { ok: false, error: "missing " + a[0] };
      if (statSync(p).isDirectory()) return { ok: false, error: `is a folder: del removes one file (${a[0]})` };
      unlinkSync(p);
      return { ok: true };
    }
    return { ok: false, error: "unknown command " + cmd };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export function linuxUsbHasGarmin(): boolean {
  const root = "/sys/bus/usb/devices";
  if (!existsSync(root)) return false;
  return readdirSync(root).some((d) => {
    try { return readFileSync(join(root, d, "idVendor"), "utf8").trim().toLowerCase() === GARMIN_VENDOR; } catch { return false; }
  });
}

if (import.meta.main) {
  const storage = gvfsStorage();
  if (storage === null) {
    console.log(JSON.stringify({ ok: false, error: "no GVFS mount" }));
  } else {
    const tmp = mkdtempSync(join(tmpdir(), "mj-touch-"));
    try {
      console.log(JSON.stringify(gvfsRun(storage, process.argv.slice(2), () => join(tmp, "empty"))));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
}
