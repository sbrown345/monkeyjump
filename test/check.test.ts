import { afterAll, beforeAll, expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isReleaseBuild } from "../src/prg/reader.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { check, formatCheck, type CheckReport } from "../src/tools/check.ts";

const CLI = join(import.meta.dir, "..", "src", "cli.ts");
const app = mkdtempSync(join(tmpdir(), "mj-check-"));
const statuses = (r: CheckReport) => Object.fromEntries(r.steps.map((s) => [s.name, s.status]));
let view = "", source = "";

beforeAll(() => {
  Bun.spawnSync(["bun", CLI, "new", app, "--name", "Check"]);
  view = join(app, "source", "CheckView.mc");
  source = readFileSync(view, "utf8");
});
afterAll(() => rmSync(app, { recursive: true, force: true }));

const checked = (text: string) => {
  writeFileSync(view, text);
  return check(app, { device: DEFAULT_DEVICE });
};

test("a new app passes, and says it has no tests", async () => {
  const r = await checked(source);
  expect(r.ok).toBe(true);
  expect(statuses(r)).toEqual({ build: "ok", lint: "ok", run: "ok", tests: "none" });
}, 120_000);

test("a build that fails stops there, with its hint", async () => {
  const r = await checked(source.replace("dc.clear();", "dc.clear(); mPreses = 1;"));
  expect(statuses(r)).toEqual({ build: "FAIL" });
  expect(formatCheck(r, false)).toContain("your app has mPresses");
}, 120_000);

test("a crash at launch and a failing test are both reported", async () => {
  const r = await checked(`${source.replace("dc.clear();", "dc.clear(); dc.setPenWidth(System.getTimer() * 0);")}\n(:test)\nfunction testNo(logger as Toybox.Test.Logger) as Lang.Boolean { return false; }\n`);
  expect(r.ok).toBe(false);
  expect(statuses(r)).toEqual({ build: "ok", lint: "ok", run: "FAIL", tests: "FAIL" });
  const text = formatCheck(r, false);
  expect(text).toContain("Invalid Value");
  expect(text).toContain("FAIL testNo: returned false");
}, 120_000);

test("a failing test fails the check on its own, however it is annotated", async () => {
  const r = await checked(`${source}\n(:test, :slow)\nfunction testNo(logger as Toybox.Test.Logger) as Lang.Boolean { return false; }\n`);
  expect(r.ok).toBe(false);
  expect(statuses(r)).toEqual({ build: "ok", lint: "ok", run: "ok", tests: "FAIL" });
}, 120_000);

test("tests the jungle leaves out don't count, and ones in a folder it names through a variable do", async () => {
  const jungle = join(app, "monkey.jungle"), was = readFileSync(jungle, "utf8");
  mkdirSync(join(app, "specs"));
  writeFileSync(join(app, "specs", "Bad.mc"), "(:test) function testNo(logger as Toybox.Test.Logger) as Toybox.Lang.Boolean { return false; }\n");
  try {
    writeFileSync(jungle, `${was}\nbase.sourcePath = source\n`);
    expect(statuses(await checked(source)).tests).toBe("none");
    writeFileSync(jungle, `${was}\nmine = specs\nbase.sourcePath = source;$(mine)\n`);
    expect(statuses(await checked(source)).tests).toBe("FAIL");
  } finally {
    writeFileSync(jungle, was);
    rmSync(join(app, "specs"), { recursive: true });
  }
}, 120_000);

test("--full searches the debug build and leaves it in place, and names what it couldn't compare", async () => {
  const single = mkdtempSync(join(tmpdir(), "mj-check-full-"));
  try {
    cpSync(app, single, { recursive: true });
    rmSync(join(single, "release.jungle"));
    writeFileSync(join(single, "source", "Trap.mc"), "(:debug) const TRAP = true;\n(:release) const TRAP = false;\n");
    writeFileSync(join(single, "source", "CheckView.mc"), source.replace("mPresses += 1;", "mPresses += 1; if (TRAP) { var a = [1] as Lang.Array; a[mPresses + 9] = 0; }"));
    writeFileSync(join(single, "invariants.ts"), "");
    const refused = await check(single, { device: DEFAULT_DEVICE, full: true });
    expect(refused.steps.find((s) => s.name === "verify")).toMatchObject({ status: "FAIL", details: [expect.stringContaining("--spec")] });
    expect(refused.steps.map((s) => s.name)).toContain("tests");
    rmSync(join(single, "invariants.ts"));
    const r = await check(single, { device: DEFAULT_DEVICE, full: true });
    expect(statuses(r)).toMatchObject({ run: "ok", verify: "FAIL", release: "ok" });
    const debug = new Session(join(single, "bin", "Check.prg"), { deviceId: DEFAULT_DEVICE, logFile: false }).start();
    expect(isReleaseBuild(debug.sim.prg)).toBe(false);
  } finally {
    rmSync(single, { recursive: true, force: true });
  }
}, 240_000);

test("the command takes a folder, and exits 1 for anything else", () => {
  const r = Bun.spawnSync(["bun", CLI, "check", join(app, "monkey.jungle")]);
  expect(r.exitCode).toBe(1);
  expect(r.stderr.toString()).toContain("takes the app's folder");
}, 60_000);
