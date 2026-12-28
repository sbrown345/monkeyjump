import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sharedPrg } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..");
const TSC = join(ROOT, "node_modules", ".bin", "tsc");

function run(cmd: string[], cwd: string, env: Record<string, string | undefined>) {
  const out = Bun.spawnSync(cmd, { cwd, env, stdout: "pipe", stderr: "pipe" });
  if (out.exitCode !== 0) {
    throw new Error(`${cmd.join(" ")} failed (${out.exitCode}):\n${out.stdout.toString()}\n${out.stderr.toString()}`);
  }
  return out.stdout.toString();
}

test("external project links monkeyjump, typechecks, and drives a PRG via the scripting API", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-scripting-"));
  const bunHome = join(dir, "bunhome");
  const appDir = join(dir, "app");
  const env = { ...process.env, BUN_INSTALL: bunHome };
  try {
    const prg = sharedPrg("fixtures/basic");
    run(["bun", "link"], ROOT, env);
    Bun.spawnSync(["mkdir", "-p", appDir]);
    writeFileSync(join(appDir, "bunfig.toml"), `[install]\nauto = "disable"\nexact = true\nlinker = "isolated"\nignoreScripts = true\n`);
    writeFileSync(join(appDir, "package.json"), JSON.stringify({
      name: "external-script-test",
      private: true,
      type: "module",
      devDependencies: {
        monkeyjump: "link:monkeyjump",
      },
    }, null, 2));
    writeFileSync(join(appDir, "tsconfig.json"), JSON.stringify({
      compilerOptions: {
        target: "ESNext",
        module: "ESNext",
        moduleResolution: "bundler",
        strict: true,
        noUncheckedIndexedAccess: true,
        skipLibCheck: true,
        types: ["bun-types"],
        typeRoots: [join(ROOT, "node_modules")],
        allowImportingTsExtensions: true,
        noEmit: true,
      },
      include: ["drive.ts"],
    }, null, 2));
    writeFileSync(join(appDir, "drive.ts"), `import {
  Canvas,
  MDict,
  MDouble,
  MFloat,
  MObj,
  Overdraw,
  Session,
  codeRows,
  encodeWav,
  liveApp,
  readAppTabs,
  render,
  resolvePath,
  setPath,
  valueToJson,
  type Simulator,
  type Value,
} from "monkeyjump";

const prg = process.argv[2]!;
const session = new Session(prg, { randomSeed: 7 }).start();
const sim: Simulator = session.sim;
const profile = sim.startCodeProfile();
session.run("wait 200ms");
const rows = codeRows(sim.prg, profile, "fn", 1000);
const view: Value = resolvePath(sim, "view");
const rendered = render(sim.vm, view, 0);
const wav = encodeWav(new Float32Array([0, 0.5, -0.5, 0]), 16000);
const canvas = new Canvas(4, 4, false);
const overdraw = new Overdraw(canvas, false);
const f = new MFloat(1.5);
const d = new MDouble(2.5);
console.log(JSON.stringify({
  crashed: sim.crash,
  frames: sim.frameCount,
  hasRows: rows.length >= 0,
  renderedNonEmpty: rendered.length > 0,
  wavBytes: wav.byteLength,
  hasOverdraw: typeof overdraw.stop === "function",
  isMObj: view instanceof MObj,
  isDictCtor: typeof MDict === "function",
  hasSetPath: typeof setPath === "function",
  hasLiveApp: typeof liveApp === "function",
  hasReadAppTabs: typeof readAppTabs === "function",
  jsonFloat: valueToJson(f),
  doubleVal: d.v,
}));
`);
    run(["bun", "install"], appDir, env);
    run(["bun", "install", "--frozen-lockfile"], appDir, env);
    const lock = readFileSync(join(appDir, "bun.lock"), "utf8");
    expect(lock).toContain("monkeyjump@link:monkeyjump");
    expect(lock).not.toContain(ROOT);

    run(["bun", TSC, "--noEmit", "-p", join(appDir, "tsconfig.json")], appDir, env);
    const stdout = run(["bun", join(appDir, "drive.ts"), prg], appDir, env);
    const report = JSON.parse(stdout.trim()) as Record<string, unknown>;
    expect(report).toEqual({
      crashed: null,
      frames: expect.any(Number),
      hasRows: true,
      renderedNonEmpty: true,
      wavBytes: 52,
      hasOverdraw: true,
      isMObj: true,
      isDictCtor: true,
      hasSetPath: true,
      hasLiveApp: true,
      hasReadAppTabs: true,
      jsonFloat: { $f: 1.5 },
      doubleVal: 2.5,
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
