// Warm monkeyc: a long-lived JVM (MonkeycDaemon.java) that keeps Garmin's
// compiler loaded between builds. A cold monkeyc spends ~2 s starting Java;
// a warm build of Rift Runner takes ~0.6 s and writes the same bytes.
//
// One daemon per SDK, shared by every mj process and every checkout with the
// same daemon source (other agents' too) via a Unix socket in the user's runtime
// folder, or /tmp/mj-<uid>/ without one. It holds about 0.6 GB even when idle,
// so one per worktree adds up. It builds one project at a time with separate
// output capture. A client whose turn hasn't come in QUEUE_TIMEOUT_MS builds cold
// instead; once its build starts, it waits for as long as the compiler takes.
// It is started on demand and exits after 15 idle minutes.
// If anything goes wrong the caller falls back to a cold monkeyc. That includes
// an app too big for MAX_HEAP_MB: a cold build has Java's own, larger limit.
// MJ_WARM=0 turns it off.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { accessSync, chmodSync, constants, existsSync, lstatSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { availableParallelism, totalmem } from "node:os";
import { dirname, join } from "node:path";

const CACHE = join(import.meta.dir, "..", "..", ".cache");
const SOURCE = join(import.meta.dir, "MonkeycDaemon.java");
// monkeyc recurses down a long expression, and Java's 1 MB default overflows on the largest apps.
const JAVA_STACK = "-Xss64m";
// Java won't start with two collectors named, so one chosen in the environment wins.
const choosesCollector = [process.env.JDK_JAVA_OPTIONS, process.env.JAVA_TOOL_OPTIONS].some((o) => /-XX:\+Use\w+GC\b/.test(o ?? ""));
const COLLECTOR = choosesCollector ? [] : ["-XX:+UseSerialGC"];
const MIN_HEAP_LIMIT_MB = 1024;
const JAVA_DEFAULT_HEAP_MB = Math.floor(totalmem() / 4 / 2 ** 20);
const MAX_HEAP_MB = Math.max(MIN_HEAP_LIMIT_MB, Math.min(6 * 1024, JAVA_DEFAULT_HEAP_MB));
export const JAVA_FLAGS = [JAVA_STACK, `-XX:ActiveProcessorCount=${Math.min(4, availableParallelism())}`, ...COLLECTOR];
const JVM_FLAGS = [...JAVA_FLAGS, "-Xms64m", `-Xmx${MAX_HEAP_MB}m`];
const QUEUE_TIMEOUT_MS = 10_000;
const YOUR_TURN = 1, STILL_WAITING = 2;
// A socket path must fit sun_path: 104 bytes on macOS, 108 on Linux.
const MAX_SOCKET_PATH = 100;

export function warmEnabled(): boolean {
  return process.env.MJ_WARM !== "0";
}

function isPrivateDir(dir: string): boolean {
  try {
    const st = lstatSync(dir);
    if (!st.isDirectory()) return false;
    const uid = process.getuid?.();
    if (uid !== undefined && st.uid !== uid) return false;
    return (st.mode & 0o077) === 0;
  } catch {
    return false;
  }
}

function ensurePrivateDir(dir: string): boolean {
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (isPrivateDir(dir)) return true;
    const st = lstatSync(dir);
    const uid = process.getuid?.();
    if (!st.isDirectory() || (uid !== undefined && st.uid !== uid)) return false;
    chmodSync(dir, 0o700);
    return isPrivateDir(dir);
  } catch {
    return false;
  }
}

function isUsableDir(dir: string): boolean {
  if (!ensurePrivateDir(dir)) return false;
  try {
    accessSync(dir, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/** Socket path for this SDK and this daemon source, so an SDK or daemon update gets a fresh JVM. A sandbox that can write only to its checkout gets one there. */
export function socketPath(sdk: string): string {
  const h = createHash("sha1").update(sdk).update(readFileSync(SOURCE)).update(JVM_FLAGS.join(" ")).digest("hex").slice(0, 10);
  const name = `mc-${h}.sock`;
  const runtime = process.env.XDG_RUNTIME_DIR;
  const shared = join("/tmp", `mj-${process.getuid?.() ?? "user"}`);
  const dirs = [...(runtime ? [join(runtime, "mj")] : []), shared, join(CACHE, "sock")];
  return join(dirs.find((dir) => join(dir, name).length <= MAX_SOCKET_PATH && isUsableDir(dir)) ?? shared, name);
}

type WarmAnswer = { status: number; out: string } | "died" | null;

/** Ask the daemon to run monkeyc with these (absolute-path) arguments. null = it never started this build. "died" = it stopped partway, and may have left damaged files. */
export async function monkeycWarm(sdk: string, args: string[], queueTimeoutMs = QUEUE_TIMEOUT_MS): Promise<WarmAnswer> {
  if (!warmEnabled() || args.some((a) => a.includes("\0"))) return null;
  const sock = socketPath(sdk);
  if (sock.length > MAX_SOCKET_PATH) return null;
  if (!ensurePrivateDir(dirname(sock))) return null;
  const r = existsSync(sock) ? await request(sock, args, queueTimeoutMs) : null;
  if (r === null || r === "died") startDaemon(sdk, sock);
  return r;
}

function request(sock: string, args: string[], queueTimeoutMs: number): Promise<WarmAnswer> {
  const payload = Buffer.from(args.map((a) => `${a}\0`).join("") + "\0", "utf8");
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let gaveUp = false, close = () => {};
    const queued = setTimeout(() => { gaveUp = true; close(); resolve(null); }, queueTimeoutMs);
    const finish = (v: WarmAnswer) => {
      clearTimeout(queued);
      resolve(v);
    };
    Bun.connect({
      unix: sock,
      socket: {
        open(s) {
          close = () => s.terminate();
          if (gaveUp) close();
          else s.write(payload);
        },
        data(s, d) {
          if (gaveUp) return;
          if (!chunks.length) {
            clearTimeout(queued);
            s.write(Uint8Array.of(STILL_WAITING));
          }
          chunks.push(Buffer.from(d));
        },
        close() {
          const all = Buffer.concat(chunks);
          const m = /\0(-?\d+)\n$/.exec(all.toString("utf8", 1));
          finish(all[0] !== YOUR_TURN ? null : m ? { status: Number(m[1]), out: all.toString("utf8", 1).slice(0, m.index) } : "died");
        },
        error() { finish(chunks.length ? "died" : null); },
        connectError() { finish(null); },
      },
    }).catch(() => finish(null));
  });
}

const DAEMON_ENV_KEYS = ["PATH", "HOME", "TMPDIR", "JAVA_HOME", "JDK_JAVA_OPTIONS", "CIQ_SDK", "CIQ_KEY", "XDG_RUNTIME_DIR"];

// Java opens files by the locale's encoding: in the plain C locale it can't find a path with an é in it.
export const COMPILER_LOCALE = { LC_ALL: process.platform === "darwin" ? "en_US.UTF-8" : "C.UTF-8" };

function daemonEnv(): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = { ...COMPILER_LOCALE };
  for (const k of DAEMON_ENV_KEYS) if (process.env[k] !== undefined) out[k] = process.env[k];
  return out;
}

function startDaemon(sdk: string, sock: string): void {
  try {
    if (!ensurePrivateDir(dirname(sock))) return;
    // A dead daemon can leave its socket behind. The new one deletes it once it
    // holds the lock; if a live daemon has the lock, the new JVM just exits.
    const log = openSync(join(dirname(sock), "monkeyc-daemon.log"), "a");
    const child = spawn(
      "java",
      [
        ...JVM_FLAGS,
        "-Dfile.encoding=UTF-8",
        "-Dapple.awt.UIElement=true",
        "-Djava.security.manager=allow",
        "-cp",
        join(sdk, "bin", "monkeybrains.jar"),
        SOURCE,
        sock,
      ],
      // cwd "/" so a build never depends on where the daemon happened to start.
      { cwd: "/", detached: true, env: daemonEnv(), stdio: ["ignore", log, log] },
    );
    child.on("error", () => {});
    child.unref();
  } catch {}
}
