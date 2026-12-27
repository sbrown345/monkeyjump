import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const SRC = join(ROOT, "src");

function walk(dir: string, rel = ""): { path: string; text: string }[] {
  const out: { path: string; text: string }[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const sub = rel ? `${rel}/${entry.name}` : entry.name;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, sub));
    else if (/\.(ts|js|html|java)$/.test(entry.name)) out.push({ path: `src/${sub}`, text: readFileSync(full, "utf8") });
  }
  return out;
}

const files = walk(SRC);
const matching = (re: RegExp) => files.filter((f) => re.test(f.text)).map((f) => f.path).sort();

test("package.json has no install lifecycle scripts or trustedDependencies, and bunfig.toml locks down installs", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { scripts?: Record<string, string>; trustedDependencies?: string[] };
  const forbidden = ["preinstall", "install", "postinstall", "prepare", "prepublish", "prepublishOnly"];
  expect(Object.keys(pkg.scripts ?? {}).filter((k) => forbidden.includes(k))).toEqual([]);
  expect(pkg.trustedDependencies ?? []).toEqual([]);
  const bunfig = readFileSync(join(ROOT, "bunfig.toml"), "utf8");
  expect(bunfig).toMatch(/^auto\s*=\s*"disable"$/m);
  expect(bunfig).toMatch(/^linker\s*=\s*"isolated"$/m);
  expect(bunfig).toMatch(/^ignoreScripts\s*=\s*true$/m);
  expect(bunfig).toMatch(/^minimumReleaseAge\s*=\s*\d+$/m);
});

test("src/ contains no eval, new Function, shell exec, or raw network modules", () => {
  expect(matching(/\beval\s*\(|new\s+Function\s*\(/)).toEqual([]);
  expect(matching(/node:(http|https|net|tls|dgram)\b/)).toEqual([]);
  expect(matching(/import\s*\{[^}]*\bexec(?:Sync)?\b[^}]*\}\s*from\s*["']node:child_process["']/)).toEqual([]);
});

test("outbound fetch, sockets, dynamic imports, and subprocesses stay within the documented allowlist", () => {
  expect(matching(/new\s+WebSocket\s*\(/)).toEqual(["src/web/live-tab.ts"]);
  expect(matching(/\bBun\.serve\s*\(/)).toEqual(["src/web/bridge.ts"]);
  expect(matching(/(?<![\w.])(?<!(?:async|private|public|protected)\s)fetch\s*\(/)).toEqual([
    "src/sim/phone.ts",
    "src/web/live.ts",
    "src/web/page.html",
    "src/web/play-page.ts",
    "src/web/serve.ts",
    "src/web/talk.ts",
    "src/web/voice.ts",
  ]);
  expect(matching(/\bBun\.connect\s*\(/)).toEqual([
    "src/build/warm.ts",
    "src/tools/garmin-sim.ts",
  ]);
  expect(
    files
      .filter((f) => /\bimport\s*\(/.test(f.text.replace(/(?:typeof\s+)?import\s*\(["'][^"']+["']\)\s*\.\s*[A-Za-z_$]\w*(?!\s*\()/g, "")))
      .map((f) => f.path)
      .sort(),
  ).toEqual([
    "src/cli.ts",
    "src/tools/verify-worker.ts",
    "src/web/debug/app-tabs.ts",
  ]);
  expect(matching(/node:child_process|Bun\.spawn(?:Sync)?\s*\(/)).toEqual([
    "src/app/doctor.ts",
    "src/app/source-state.ts",
    "src/app/store.ts",
    "src/app/update.ts",
    "src/build/build.ts",
    "src/build/warm.ts",
    "src/cli.ts",
    "src/device/controller.ts",
    "src/device/gvfs.ts",
    "src/device/mtp.ts",
    "src/lab/film.ts",
    "src/prg/debugxml.ts",
    "src/sim/phone.ts",
    "src/sim/record.ts",
    "src/tools/diff.ts",
    "src/tools/fuzz.ts",
    "src/tools/garmin-sim.ts",
    "src/toybox/comm.ts",
    "src/web/note-desk.ts",
    "src/web/serve.ts",
  ]);
});

test("dynamic imports in src/cli.ts only load static relative modules", () => {
  const cli = readFileSync(join(SRC, "cli.ts"), "utf8");
  const bad = [...cli.matchAll(/\bimport\s*\(([^)]+)\)/g)]
    .map((m) => m[1]!.trim())
    .filter((arg) => !/^["']\.\/[a-z0-9/_-]+\.ts["']$/.test(arg));
  expect(bad).toEqual([]);
});

test("no compiled binaries are tracked in git", () => {
  const r = Bun.spawnSync(["git", "ls-files"], { cwd: ROOT });
  expect(r.exitCode).toBe(0);
  const bins = r.stdout.toString().split("\n").filter((f) => /\.(exe|dll|so|dylib|wasm|jar|class|node)$/i.test(f));
  expect(bins).toEqual([]);
});
