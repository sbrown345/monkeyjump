// Warm monkeyc: a long-lived JVM (MonkeycDaemon.java) that keeps Garmin's
// compiler loaded between builds. A cold monkeyc spends ~2 s starting Java;
// a warm build of Rift Runner takes ~0.6 s and writes the same bytes.
//
// One daemon per SDK, shared by every mj process (other agents' too) via
// a Unix socket in .cache/ (in /tmp/mj-<uid>/ when that path is too long for
// a socket, as in a deeply nested worktree). It builds one project at a time with separate
// output capture. A client whose turn hasn't come in QUEUE_TIMEOUT_MS builds cold
// instead; once its build starts, it waits for as long as the compiler takes.
// It is started on demand and exits after 15 idle minutes.
// If anything goes wrong the caller falls back to a cold monkeyc. That includes
// an app too big for MAX_HEAP_MB: a cold build has Java's own, larger limit.
// MJ_WARM=0 turns it off.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync } from "node:fs";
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
const QUEUE_TIMEOUT_MS = 60_000;
const STARTED = 1;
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

/** Socket path for this SDK and this daemon source, so an SDK or daemon update gets a fresh JVM. */
export function socketPath(sdk: string): string {
  const h = createHash("sha1").update(sdk).update(readFileSync(SOURCE)).update(JVM_FLAGS.join(" ")).digest("hex").slice(0, 10);
  const name = `mc-${h}.sock`;
  const inCache = join(CACHE, "sock", name);
  if (inCache.length <= MAX_SOCKET_PATH) return inCache;
  const runtime = process.env.XDG_RUNTIME_DIR;
  if (runtime) {
    const inRuntime = join(runtime, "mj", name);
    if (inRuntime.length <= MAX_SOCKET_PATH) return inRuntime;
  }
  return join("/tmp", `mj-${process.getuid?.() ?? "user"}`, name);
}

/** Ask the daemon to run monkeyc with these (absolute-path) arguments. null = no daemon / failed; build cold instead. */
export async function monkeycWarm(sdk: string, args: string[], queueTimeoutMs = QUEUE_TIMEOUT_MS): Promise<{ status: number; out: string } | null> {
  if (!warmEnabled() || args.some((a) => a.includes("\0"))) return null;
  const sock = socketPath(sdk);
  if (sock.length > MAX_SOCKET_PATH) return null;
  if (!ensurePrivateDir(dirname(sock))) return null;
  const r = existsSync(sock) ? await request(sock, args, queueTimeoutMs) : null;
  if (r === null) startDaemon(sdk, sock);
  return r;
}

function request(sock: string, args: string[], queueTimeoutMs: number): Promise<{ status: number; out: string } | null> {
  const payload = Buffer.from(args.map((a) => `${a}\0`).join("") + "\0", "utf8");
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let gaveUp = false, close = () => {};
    const queued = setTimeout(() => { gaveUp = true; close(); resolve(null); }, queueTimeoutMs);
    const finish = (v: { status: number; out: string } | null) => {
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
        data(_s, d) {
          clearTimeout(queued);
          chunks.push(Buffer.from(d));
        },
        close() {
          const all = Buffer.concat(chunks);
          const m = /\0(-?\d+)\n$/.exec(all.toString("utf8", 1));
          finish(all[0] === STARTED && m ? { status: Number(m[1]), out: all.toString("utf8", 1).slice(0, m.index) } : null);
        },
        error() { finish(null); },
        connectError() { finish(null); },
      },
    }).catch(() => finish(null));
  });
}

const DAEMON_ENV_KEYS = ["PATH", "HOME", "TMPDIR", "LANG", "LC_ALL", "LC_CTYPE", "JAVA_HOME", "JDK_JAVA_OPTIONS", "CIQ_SDK", "CIQ_KEY", "XDG_RUNTIME_DIR"];

function daemonEnv(): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const k of DAEMON_ENV_KEYS) if (process.env[k] !== undefined) out[k] = process.env[k];
  return out;
}

function startDaemon(sdk: string, sock: string): void {
  try {
    mkdirSync(CACHE, { recursive: true, mode: 0o700 });
    if (!ensurePrivateDir(dirname(sock))) return;
    // A dead daemon can leave its socket behind. The new one deletes it once it
    // holds the lock; if a live daemon has the lock, the new JVM just exits.
    const log = openSync(join(CACHE, "monkeyc-daemon.log"), "a");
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
