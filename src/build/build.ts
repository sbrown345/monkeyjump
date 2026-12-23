// `mj build`: run monkeyc for a project directory with sensible defaults
// and return compact, parseable diagnostics.

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { builtForFile, manifestPath } from "../app/project.ts";
import { basename, join, resolve } from "node:path";
import { parsePrg, SECTION } from "../prg/reader.ts";
import { DEFAULT_DEVICE, requireDevice, sdkPath } from "../sim/profile.ts";
import { ensureDevKey } from "./keys.ts";
import { JAVA_STACK, monkeycWarm } from "./warm.ts";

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
  tryDevice?: boolean;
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
  cleanup?: () => void;
}

function tryOverlay(dir: string, jungle: string, device: string): { jungle: string; cleanup: () => void } | null {
  const mf = manifestPath(dir, jungle);
  if (!existsSync(mf)) return null;
  const xml = readFileSync(mf, "utf8");
  if (new RegExp(`<iq:product\\b[^>]*\\bid=["']${device}["']`).test(xml)) return null;
  const tmp = mkdtempSync(join(tmpdir(), "mj-try-"));
  const patchedXml = xml.replace(/<\/iq:products>/, `            <iq:product id="${device}"/>\n        </iq:products>`);
  const tmpMf = join(tmp, "manifest.xml");
  writeFileSync(tmpMf, patchedXml);
  const baseJungle = existsSync(jungle) ? readFileSync(jungle, "utf8") : "";
  const tmpJungle = join(tmp, "try.jungle");
  const replaced = /^\s*project\.manifest\s*=/m.test(baseJungle)
    ? baseJungle.replace(/^\s*project\.manifest\s*=\s*\S+/m, `project.manifest = ${tmpMf}`)
    : `project.manifest = ${tmpMf}\n${baseJungle}`;
  const withAbsPaths = replaced.replace(/^(\s*[\w.]+\.(?:sourcePath|resourcePath|barrelPath)\s*=\s*)(.+)$/gm, (_, pre: string, rhs: string) =>
    pre + rhs.split(";").map((p) => {
      const t = p.trim();
      return !t || t.startsWith("$(") || t.startsWith("/") ? t : resolve(dir, t);
    }).join(";"),
  );
  const defaults = !/^\s*base\.sourcePath\s*=/m.test(withAbsPaths) ? `\nbase.sourcePath = ${join(dir, "source")}\nbase.resourcePath = ${join(dir, "resources")}\n` : "";
  writeFileSync(tmpJungle, `${withAbsPaths}${defaults}`);
  return { jungle: tmpJungle, cleanup: () => rmSync(tmp, { recursive: true, force: true }) };
}

function prepare(dir: string, o: BuildOptions): Prepared {
  dir = resolve(dir);
  const releaseJungle = join(dir, "release.jungle");
  const splitRelease = o.release && !o.jungle && existsSync(releaseJungle);
  let jungle = resolve(o.jungle ?? (splitRelease ? releaseJungle : findJungle(dir)));
  const device = o.device ?? DEFAULT_DEVICE;
  requireDevice(device);
  const overlay = o.tryDevice ? tryOverlay(dir, jungle, device) : null;
  if (overlay) jungle = overlay.jungle;
  const out = resolve(o.out ?? join(dir, "bin", ...(splitRelease ? ["release"] : []), `${appName(dir)}.prg`));
  const args = ["-f", jungle, "-d", device, "-o", out, "-y", resolve(ensureDevKey()), "-w"];
  if (o.release) args.push("-r");
  if (o.optimize) args.push("-O", o.optimize);
  if (o.typecheck !== undefined) args.push("-l", String(o.typecheck));
  if (o.extraArgs) args.push(...o.extraArgs);
  return { dir, device, out, args, cleanup: overlay?.cleanup };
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
// `new X({ :k => v }) has :m`, whether or not X declares m; through a local it compiles.
function newHasSites(dir: string): Diag[] {
  const found: Diag[] = [];
  for (const rel of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    if (!rel.endsWith(".mc") || rel.split("/")[0] === "bin") continue;
    readFileSync(join(dir, rel), "utf8").split("\n").forEach((text, i) => {
      if (/\bnew\s+[\w.]+\s*\([^;]*=>[^;]*\)\s*has\s+:\w+/.test(text)) {
        found.push({ file: rel, line: i + 1, message: "Garmin's compiler crashes on `new X({ :key => value }) has :member` (a dictionary literal passed to the constructor). Put the object in a local first." });
      }
    });
  }
  return found;
}

function coldCommand(p: Prepared, javaHeap?: string) {
  const env = { ...process.env, JDK_JAVA_OPTIONS: `${JAVA_STACK} ${process.env.JDK_JAVA_OPTIONS ?? ""}`.trim(), ...(javaHeap && { JAVA_TOOL_OPTIONS: `${process.env.JAVA_TOOL_OPTIONS ?? ""} -Xmx${javaHeap}`.trim() }) };
  return { monkeyc: join(sdkPath(), "bin", "monkeyc"), options: { cwd: p.dir, env } };
}

function cold(p: Prepared, javaHeap?: string): { status: number | null; raw: string } {
  const { monkeyc, options } = coldCommand(p, javaHeap);
  const r = spawnSync(monkeyc, p.args, { ...options, encoding: "utf8", maxBuffer: 256 * 2 ** 20 });
  return { status: r.status, raw: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

function coldAsync(p: Prepared, javaHeap?: string): Promise<{ status: number | null; raw: string }> {
  const { monkeyc, options } = coldCommand(p, javaHeap);
  return new Promise((done) => {
    const child = spawn(monkeyc, p.args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
    const out: Buffer[] = [], err: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", (e) => done({ status: null, raw: String(e) }));
    child.on("close", (status) => done({ status, raw: Buffer.concat([...out, ...err]).toString("utf8") }));
  });
}

const SLOW_BUILD_MS = 60_000;
const MUCH_EXTENDED_CODE_BYTES = 512 * 1024;
const MANY_BRANCHES = 5_000;
const TABLES_AS_DATA = "Garmin's compiler is slow on a lot of branching (:extendedCode), such as lookup tables written as functions. As jsonData resources they build much faster, but use app memory while loaded and take time to load on the watch. Weigh the two first: \"When a build takes minutes\" in mj's skills/monkeyjump/perf.md";

export function slowBuildWarning(ms: number, extendedCodeBytes: number): string | undefined {
  if (ms < SLOW_BUILD_MS || extendedCodeBytes < MUCH_EXTENDED_CODE_BYTES) return undefined;
  return `[slow-build] this build took ${Math.round(ms / 1000)} s and holds ${Math.round(extendedCodeBytes / 1024)} KB of (:extendedCode). ${TABLES_AS_DATA}`;
}

export function branchesNearExtendedCode(dir: string): number {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".mc") && f.split("/")[0] !== "bin")
    .map((f) => readFileSync(join(dir, f), "utf8"))
    .filter((source) => source.includes("(:extendedCode)"))
    .reduce((sum, source) => sum + (source.match(/\bif\s*\(/g)?.length ?? 0), 0);
}

function warnWhileSlow(dir: string): () => void {
  const timer = setTimeout(() => {
    const branches = branchesNearExtendedCode(dir);
    if (branches >= MANY_BRANCHES) console.error(`warning [slow-build] still building after ${SLOW_BUILD_MS / 1000} s. The files that use (:extendedCode) hold ${branches} ifs. ${TABLES_AS_DATA}`);
  }, SLOW_BUILD_MS);
  return () => clearTimeout(timer);
}

function warnIfSlow(r: BuildResult): BuildResult {
  if (!r.ok || r.ms < SLOW_BUILD_MS) return r;
  const extended = parsePrg(readFileSync(r.prg)).sections.filter((s) => s.sentinel === SECTION.EXTENDED_CODE).reduce((sum, s) => sum + s.length, 0);
  const warning = slowBuildWarning(r.ms, extended);
  if (warning) console.error(`warning ${warning}`);
  return r;
}

export function buildCold(dir: string, o: BuildOptions = {}): BuildResult {
  const t0 = performance.now();
  const p = prepare(dir, o);
  try {
    const r = cold(p, o.javaHeap);
    return result(p, r.status, r.raw, t0, false);
  } finally {
    p.cleanup?.();
  }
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
  const stopWarning = warnWhileSlow(p.dir);
  try {
    if (!o.cold) {
      const w = await monkeycWarm(sdkPath(), p.args);
      if (w) return warnIfSlow(result(p, w.status, w.out, t0, true));
    }
    const r = await coldAsync(p, o.javaHeap);
    return warnIfSlow(result(p, r.status, r.raw, t0, false));
  } finally {
    stopWarning();
    p.cleanup?.();
  }
}
