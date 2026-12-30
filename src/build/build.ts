// `mj build`: run monkeyc for a project directory with sensible defaults
// and return compact, parseable diagnostics.

import { spawn, spawnSync } from "node:child_process";
import { acquireSlot, acquireSlotSync } from "./slots.ts";
import { claimFolder, claimFolderSync, packedResources, type OutputFolder } from "./folder.ts";
import { shareResources } from "./resources.ts";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { builtForFile, manifestPath } from "../app/project.ts";
import { readSourceState } from "../app/source-state.ts";
import { basename, dirname, join, resolve } from "node:path";
import { DEFAULT_DEVICE, requireDevice, sdkPath } from "../sim/profile.ts";
import { loadApi } from "../api/apimir.ts";
import { errorHint } from "../api/hints.ts";
import { ensureDevKey } from "./keys.ts";
import { misnumberedEnumsIn } from "./enums.ts";
import { compiledFiles, findBigFunctions, slowBuildWarning, withoutCommentsAndStrings } from "./slow.ts";
import { COMPILER_LOCALE, JAVA_FLAGS, monkeycWarm } from "./warm.ts";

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
  hint?: string;
}

export interface BuildOptions {
  device?: string;
  release?: boolean;
  profile?: boolean;
  out?: string;
  jungle?: string;
  typecheck?: number;
  optimize?: string;
  extraArgs?: string[];
  /** JVM heap for a cold build, e.g. "16g": monkeyc runs out of its default on very large apps. */
  javaHeap?: string;
  tryDevice?: boolean;
}

const TRY_PREFIX = ".mj-try-";
export const isTemporaryCopy = (file: string) => /^\.mj-(?:try|beta)-/.test(file);

export function findJungle(dir: string): string {
  const j = join(dir, "monkey.jungle");
  if (existsSync(j)) return j;
  const any = readdirSync(dir).find((f) => f.endsWith(".jungle") && !isTemporaryCopy(f));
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
  jungle: string;
  device: string;
  out: string;
  args: string[];
  resources?: ReturnType<typeof shareResources>;
  cleanup?: () => void;
}

function tryOverlay(dir: string, jungle: string, device: string): { jungle: string; cleanup: () => void } | null {
  const mf = manifestPath(dir, jungle);
  if (!existsSync(mf)) return null;
  const xml = readFileSync(mf, "utf8");
  if (new RegExp(`<iq:product\\b[^>]*\\bid=["']${device}["']`).test(xml)) return null;
  const patchedXml = xml.replace(/<\/iq:products>/, `            <iq:product id="${device}"/>\n        </iq:products>`);
  // Beside the app's own jungle, because monkeyc looks for source, resources and resources-<device> from the jungle's folder and drops spaces from a path written in it.
  const at = dirname(jungle), name = `${TRY_PREFIX}${crypto.randomUUID().slice(0, 8)}`;
  const tryManifest = join(at, `${name}.xml`), tryJungle = join(at, `${name}.jungle`);
  const cleanup = () => { for (const f of [tryManifest, tryJungle]) rmSync(f, { force: true }); };
  const withoutManifest = readFileSync(jungle, "utf8").replace(/^\s*project\.manifest\s*=.*$/m, "");
  try {
    writeFileSync(tryManifest, patchedXml);
    writeFileSync(tryJungle, `project.manifest = ${name}.xml\n${withoutManifest}`);
  } catch (e) {
    cleanup();
    throw e;
  }
  return { jungle: tryJungle, cleanup };
}

function target(dir: string, o: BuildOptions) {
  dir = resolve(dir);
  const releaseJungle = join(dir, "release.jungle");
  const splitRelease = o.release && !o.jungle && existsSync(releaseJungle);
  const jungle = resolve(o.jungle ?? (splitRelease ? releaseJungle : findJungle(dir)));
  const device = o.device ?? DEFAULT_DEVICE;
  requireDevice(device);
  const out = resolve(o.out ?? join(dir, "bin", ...(splitRelease ? ["release"] : []), `${appName(dir)}.prg`));
  return { dir, jungle, device, out };
}

function prepare({ dir, jungle, device, out }: ReturnType<typeof target>, o: BuildOptions): Prepared {
  const key = resolve(ensureDevKey());
  const overlay = o.tryDevice ? tryOverlay(dir, jungle, device) : null;
  if (overlay) jungle = overlay.jungle;
  const flags = ["-w"];
  if (o.release) flags.push("-r");
  if (o.profile) flags.push("-k");
  if (o.optimize) flags.push("-O", o.optimize);
  if (o.typecheck !== undefined) flags.push("-l", String(o.typecheck));
  if (o.extraArgs) flags.push(...o.extraArgs);
  const resources = shareResources(jungle, device, out);
  const args = ["-f", resources?.overlay ?? jungle, "-d", device, "-o", out, "-y", key, ...flags];
  return { dir, jungle, device, out, args, resources, cleanup() { resources?.cleanup(); overlay?.cleanup(); } };
}

const DECLARED_NAME = /\b(?:function|var|const|class|module|enum)\s+(\w+)|(\w+)\s+as\b/g;

function addHints(errors: Diag[], p: Prepared) {
  if (!errors.length) return;
  let api = loadApi, missing: string | undefined;
  try {
    loadApi();
  } catch (e) {
    missing = `mj can't look up the SDK's names: ${(e as Error).message}`;
    api = () => ({ scopes: {}, extends: {}, types: {} });
  }
  const text = (file: string) => readFileSync(file, "utf8");
  const declared = new Map(compiledFiles(p.dir, p.jungle).map((file) => [file, [...withoutCommentsAndStrings(text(file)).matchAll(DECLARED_NAME)].map((m) => m[1] ?? m[2]!)]));
  for (const e of errors) {
    const file = e.file && resolve(p.dir, e.file), line = file && e.line && existsSync(file) ? text(file).split("\n")[e.line - 1] : undefined;
    const appNames = new Set([...(declared.get(file ?? "") ?? []), ...[...declared.values()].flat()]);
    e.hint = errorHint(e.message, { appNames, line }, api);
  }
  if (missing) errors[0]!.hint = [errors[0]!.hint, missing].filter(Boolean).join(". ");
}

export function diagnostics(raw: string, status: number | null): { errors: Diag[]; warnings: Diag[]; noMemory: boolean } {
  const errors: Diag[] = [], warnings: Diag[] = [];
  for (const line of raw.split("\n")) {
    const m = /^(ERROR|WARNING): (?:[\w.]+: )?(.*?):(\d+)(?:,(\d+))?: (.*)$/.exec(line);
    if (m) {
      const d = { file: m[2], line: Number(m[3]), col: m[4] ? Number(m[4]) : undefined, message: m[5]! };
      (m[1] === "ERROR" ? errors : warnings).push(d);
    } else if (/^ERROR: /.test(line)) errors.push({ message: line.replace(/^ERROR: /, "") });
  }
  const noMemory = status !== 0 && ranOutOfMemory(raw);
  if (noMemory) errors.push({ message: "Garmin's compiler ran out of memory. Close other programs, or give it more, for example JAVA_TOOL_OPTIONS=-Xmx8g mj build ." });
  return { errors, warnings, noMemory };
}

function result(p: Prepared, status: number | null, raw: string, t0: number, warm: boolean, folder: OutputFolder): BuildResult {
  raw = p.resources?.finish(status === 0, raw) ?? raw;
  const { errors, warnings, noMemory } = diagnostics(raw, status);
  if (status === 0 || noMemory || errors.some((e) => e.line)) folder.packedResourcesAreWhole();
  if (status !== 0 && /A critical error has occurred/.test(raw)) errors.push(...newHasSites(p.dir));
  addHints(errors, p);
  const out = p.out;
  const ok = status === 0 && existsSync(out) && statSync(out).mtimeMs >= Date.now() - (performance.now() - t0) - 5000;
  const rest = { ms: Math.round(performance.now() - t0), errors, warnings, raw, warm };
  if (ok) warnings.unshift(...misnumberedEnumsIn(p.dir, p.jungle));
  if (ok) writeFileSync(builtForFile(out), `${JSON.stringify({ device: p.device, source: readSourceState(p.dir, out) ?? undefined })}\n`);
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

type Command = Pick<Prepared, "dir" | "args">;

function coldCommand(p: Command, javaHeap?: string) {
  const env = { ...process.env, ...COMPILER_LOCALE, JDK_JAVA_OPTIONS: `${JAVA_FLAGS.join(" ")} ${process.env.JDK_JAVA_OPTIONS ?? ""}`.trim(), ...(javaHeap && { JAVA_TOOL_OPTIONS: `${process.env.JAVA_TOOL_OPTIONS ?? ""} -Xmx${javaHeap}`.trim() }) };
  return { monkeyc: join(sdkPath(), "bin", "monkeyc"), options: { cwd: p.dir, env } };
}

interface Compiled { status: number | null; raw: string }

const ranOutOfMemory = (raw: string) => raw.includes("java.lang.OutOfMemoryError");

const packedCount = (p: Prepared) => {
  const dir = packedResources(p.out);
  return existsSync(dir) ? readdirSync(dir).length : 0;
};

/**
 * Packing pictures takes most of the compiler's memory, and one that ran out leaves whole files behind:
 * 33 builds stopped with heaps from 30 MB to 2 GB, some partway through the pictures, had no damaged file (SDK 9.3.0).
 */
function packedMoreBeforeRunningOut(p: Prepared, before: number, r: Compiled): boolean {
  if (r.status === 0 || !ranOutOfMemory(r.raw) || packedCount(p) <= before) return false;
  console.error("note [build] Garmin's compiler ran out of memory. Trying once more with the pictures it has packed");
  return true;
}

function cold(p: Prepared, javaHeap?: string): Compiled {
  const { monkeyc, options } = coldCommand(p, javaHeap);
  const r = spawnSync(monkeyc, p.args, { ...options, encoding: "utf8", maxBuffer: 256 * 2 ** 20 });
  return { status: r.status, raw: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

function coldAsync(p: Command, javaHeap?: string, stop?: AbortSignal): Promise<Compiled> {
  const { monkeyc, options } = coldCommand(p, javaHeap);
  return new Promise((done) => {
    const child = spawn(monkeyc, p.args, { ...options, stdio: ["ignore", "pipe", "pipe"], detached: !!stop });
    // monkeyc is a script that starts Java, so stopping it takes its whole process group.
    const kill = () => { if (child.pid && child.exitCode === null && child.signalCode === null) process.kill(-child.pid, "SIGTERM"); };
    stop?.addEventListener("abort", kill);
    child.on("exit", () => stop?.removeEventListener("abort", kill));
    const out: Buffer[] = [], err: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", (e) => done({ status: null, raw: String(e) }));
    child.on("close", (status) => done({ status, raw: Buffer.concat([...out, ...err]).toString("utf8") }));
  });
}

export async function runMonkeyc(dir: string, args: string[], stop: AbortSignal) {
  const release = await acquireSlot(stop);
  try {
    return await coldAsync({ dir, args }, undefined, stop);
  } finally {
    release();
  }
}

const SLOW_BUILD_MS = 10_000;

function warnWhileSlow(p: Prepared): () => void {
  const timer = setTimeout(() => {
    const warning = slowBuildWarning(findBigFunctions(p.dir, p.jungle));
    if (warning) console.error(`warning ${warning}`);
  }, SLOW_BUILD_MS);
  return () => clearTimeout(timer);
}

export function buildCold(dir: string, o: BuildOptions = {}): BuildResult {
  const t0 = performance.now();
  const at = target(dir, o), folder = claimFolderSync(at.out);
  let p: Prepared | undefined, release: (() => void) | undefined;
  try {
    release = acquireSlotSync();
    p = prepare(at, o);
    const before = packedCount(p);
    let r = cold(p, o.javaHeap);
    if (packedMoreBeforeRunningOut(p, before, r)) r = cold(p, o.javaHeap);
    return result(p, r.status, r.raw, t0, false, folder);
  } finally {
    release?.();
    p?.cleanup?.();
    folder.release();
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
  const at = target(dir, o), folder = await claimFolder(at.out);
  let p: Prepared | undefined, release: (() => void) | undefined, stopWarning: (() => void) | undefined;
  try {
    release = await acquireSlot();
    p = prepare(at, o);
    stopWarning = warnWhileSlow(p);
    if (!o.cold) {
      const w = await monkeycWarm(sdkPath(), p.args);
      if (w === "died") rmSync(packedResources(p.out), { recursive: true, force: true });
      else if (w && !(w.status !== 0 && ranOutOfMemory(w.out))) return result(p, w.status, w.out, t0, true, folder);
    }
    const before = packedCount(p);
    let r = await coldAsync(p, o.javaHeap);
    if (packedMoreBeforeRunningOut(p, before, r)) r = await coldAsync(p, o.javaHeap);
    return result(p, r.status, r.raw, t0, false, folder);
  } finally {
    release?.();
    stopWarning?.();
    p?.cleanup?.();
    folder.release();
  }
}
