// `mj build`: run monkeyc for a project directory with sensible defaults
// and return compact, parseable diagnostics.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { builtForFile } from "../app/project.ts";
import { basename, join, resolve } from "node:path";
import { DEFAULT_DEVICE, requireDevice, sdkPath } from "../sim/profile.ts";
import { ensureDevKey } from "./keys.ts";
import { monkeycWarm } from "./warm.ts";

export type BuildResult = ({ ok: true; prg: string } | { ok: false; prg?: undefined }) & {
  ms: number;
  errors: Diag[];
  warnings: Diag[];
  raw: string;
  /** built by the warm compiler daemon */
  warm?: boolean;
};

export interface Diag {
  file?: string;
  line?: number;
  col?: number;
  message: string;
}

export interface BuildOptions {
  device?: string;
  release?: boolean;
  out?: string;
  jungle?: string;
  typecheck?: number;
  optimize?: string;
  extraArgs?: string[];
  /** JVM heap for a cold build, e.g. "16g": monkeyc runs out of its default on very large apps. */
  javaHeap?: string;
}

export function findJungle(dir: string): string {
  const j = join(dir, "monkey.jungle");
  if (existsSync(j)) return j;
  const any = readdirSync(dir).find((f) => f.endsWith(".jungle"));
  if (!any) throw new Error(`no .jungle file in ${dir}`);
  return join(dir, any);
}

function appName(dir: string): string {
  // Reuse the name of an existing build so we replace it, not add a second.
  const bin = join(dir, "bin");
  if (existsSync(bin)) {
    const prgs = readdirSync(bin)
      .filter((f) => f.endsWith(".prg"))
      .sort((a, b) => statSync(join(bin, b)).mtimeMs - statSync(join(bin, a)).mtimeMs);
    if (prgs.length) return prgs[0]!.replace(/\.prg$/, "");
  }
  try {
    const m = readFileSync(join(dir, "manifest.xml"), "utf8");
    const entry = /entry="([^"]+)"/.exec(m)?.[1];
    if (entry) return entry.replace(/App$/, "") || entry;
  } catch {}
  return basename(resolve(dir));
}

interface Prepared {
  dir: string;
  device: string;
  out: string;
  args: string[];
}

function prepare(dir: string, o: BuildOptions): Prepared {
  dir = resolve(dir);
  const releaseJungle = join(dir, "release.jungle");
  const splitRelease = o.release && !o.jungle && existsSync(releaseJungle);
  const jungle = resolve(o.jungle ?? (splitRelease ? releaseJungle : findJungle(dir)));
  const device = o.device ?? DEFAULT_DEVICE;
  requireDevice(device);
  const out = resolve(o.out ?? join(dir, "bin", ...(splitRelease ? ["release"] : []), `${appName(dir)}.prg`));
  const args = ["-f", jungle, "-d", device, "-o", out, "-y", resolve(ensureDevKey()), "-w"];
  if (o.release) args.push("-r");
  if (o.optimize) args.push("-O", o.optimize);
  if (o.typecheck !== undefined) args.push("-l", String(o.typecheck));
  if (o.extraArgs) args.push(...o.extraArgs);
  return { dir, device, out, args };
}

function result(p: Prepared, status: number | null, raw: string, t0: number, warm: boolean): BuildResult {
  const errors: Diag[] = [], warnings: Diag[] = [];
  for (const line of raw.split("\n")) {
    const m = /^(ERROR|WARNING): (?:[\w.]+: )?(.*?):(\d+)(?:,(\d+))?: (.*)$/.exec(line);
    if (m) {
      const d = { file: m[2], line: Number(m[3]), col: m[4] ? Number(m[4]) : undefined, message: m[5]! };
      (m[1] === "ERROR" ? errors : warnings).push(d);
    } else if (/^ERROR: /.test(line)) errors.push({ message: line.replace(/^ERROR: /, "") });
  }
  if (status !== 0 && /A critical error has occurred/.test(raw)) errors.push(...newHasSites(p.dir));
  const out = p.out;
  const ok = status === 0 && existsSync(out) && statSync(out).mtimeMs >= Date.now() - (performance.now() - t0) - 5000;
  const rest = { ms: Math.round(performance.now() - t0), errors, warnings, raw, warm };
  if (ok) writeFileSync(builtForFile(out), `${JSON.stringify({ device: p.device })}\n`);
  return ok ? { ok, prg: out, ...rest } : { ok, ...rest };
}

// monkeyc 9.x stops with "A critical error has occurred" on
// `new X(...) has :m` when X doesn't declare m; through a local it compiles.
function newHasSites(dir: string): Diag[] {
  const found: Diag[] = [];
  for (const rel of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    if (!rel.endsWith(".mc") || rel.split("/")[0] === "bin") continue;
    readFileSync(join(dir, rel), "utf8").split("\n").forEach((text, i) => {
      if (/\bnew\s+[\w.]+\s*\([^;]*\)\s*has\s+:\w+/.test(text)) {
        found.push({ file: rel, line: i + 1, message: "Garmin's compiler crashes on `new X(...) has :member` when X doesn't declare member. Put the object in a local first." });
      }
    });
  }
  return found;
}

function cold(p: Prepared, javaHeap?: string): { status: number | null; raw: string } {
  const env = javaHeap ? { ...process.env, JAVA_TOOL_OPTIONS: `${process.env.JAVA_TOOL_OPTIONS ?? ""} -Xmx${javaHeap}`.trim() } : process.env;
  const r = spawnSync(join(sdkPath(), "bin", "monkeyc"), p.args, { cwd: p.dir, encoding: "utf8", env, maxBuffer: 256 * 2 ** 20 });
  return { status: r.status, raw: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

export function buildCold(dir: string, o: BuildOptions = {}): BuildResult {
  const t0 = performance.now();
  const p = prepare(dir, o);
  const r = cold(p, o.javaHeap);
  return result(p, r.status, r.raw, t0, false);
}

/**
 * Same as buildCold(), through the warm compiler daemon when one is running
 * (src/build/warm.ts). The first call starts the daemon and builds cold;
 * later calls skip JVM start-up. Falls back to a cold build on any daemon
 * failure. Extra args must not be relative paths: the daemon runs in "/".
 */
export async function buildAsync(dir: string, o: BuildOptions & { cold?: boolean } = {}): Promise<BuildResult> {
  const t0 = performance.now();
  const p = prepare(dir, o);
  if (!o.cold) {
    const w = await monkeycWarm(sdkPath(), p.args);
    if (w) return result(p, w.status, w.out, t0, true);
  }
  const r = cold(p, o.javaHeap);
  return result(p, r.status, r.raw, t0, false);
}
