import { afterAll, beforeAll, expect, test } from "bun:test";
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { newApp } from "../src/app/new.ts";
import { buildAsync } from "../src/build/build.ts";
import type { Push } from "../src/device/mtp.ts";
import { logWrittenBy, lostBy } from "../src/device/pushed-build.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";

const tmp = mkdtempSync(join(tmpdir(), "mj-push-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const dir = join(tmp, "app"), debug = join(dir, "bin", "Game.prg"), release = join(dir, "bin", "release", "Game.prg");
const apps = join(tmp, "gvfs", "mtp:host=091e_535a_0000ffffffff", "Internal Storage", "GARMIN", "Apps");

function git(...args: string[]) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));
  const r = Bun.spawnSync(["git", "-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { env });
  if (r.exitCode !== 0) throw new Error(r.stderr.toString());
  return r.stdout.toString().trim();
}

function device(...args: string[]) {
  const r = Bun.spawnSync([process.execPath, join(import.meta.dir, "..", "src", "cli.ts"), "device", ...args], { cwd: tmp, env: { ...process.env, HOME: join(tmp, "home"), MJ_GVFS_ROOT: join(tmp, "gvfs") } });
  return { out: r.stdout.toString(), err: r.stderr.toString(), code: r.exitCode };
}

beforeAll(async () => {
  mkdirSync(join(apps, "LOGS"), { recursive: true });
  mkdirSync(join(tmp, "home"));
  if (process.platform === "linux") symlinkSync(join(homedir(), ".Garmin"), join(tmp, "home", ".Garmin"));
  newApp(dir, { name: "Game", type: "watchapp", devices: [DEFAULT_DEVICE] });
  git("init", "-q", "-b", "menus");
  writeFileSync(join(dir, ".gitignore"), "bin/\n");
  git("add", "-A");
  git("commit", "-qm", "one");
  expect((await buildAsync(dir, { release: true })).ok).toBe(true);
  appendFileSync(join(dir, "source", "GameApp.mc"), "// edited\n");
  expect((await buildAsync(dir)).ok).toBe(true);
});

test.skipIf(process.platform !== "linux")("a push names the build and its commit, lists what else waits, and won't take a waiting release's place unasked", () => {
  const commit = git("rev-parse", "HEAD").slice(0, 8);
  writeFileSync(join(apps, "OTHER.PRG"), "x");
  writeFileSync(join(apps, "GAME.PRG"), "not a PRG");
  expect(JSON.parse(device("push", release).out).error).toContain("can't tell which app it is");
  copyFileSync(debug, join(apps, "GAME.PRG"));
  expect(JSON.parse(device("push", release).out).error).toContain('GAME.PRG on the watch is the DEBUG build of "Game');
  rmSync(join(apps, "GAME.PRG"));
  const first = device("push", release);
  expect(first.err).toContain(`copying the release build of "Game" (branch menus at ${commit})\n`);
  expect(JSON.parse(first.out)).toMatchObject({ ok: true, build: "release", label: "Game", alsoWaiting: ["OTHER.PRG"] });

  const refused = device("push", debug);
  expect(refused.code).toBe(1);
  expect(JSON.parse(refused.out).error).toContain(`still waiting to install. This debug build of "Game Debug" would replace it`);
  expect(readFileSync(join(apps, "GAME.PRG"))).toEqual(readFileSync(release));

  const forced = device("push", debug, "--replace");
  expect(JSON.parse(forced.out).pushed).toBe(`DEBUG build of "Game Debug" (branch menus at ${commit} with uncommitted changes)`);
  expect(readFileSync(join(apps, "GAME.PRG"))).toEqual(readFileSync(debug));

  writeFileSync(join(apps, "LOGS", "GAME.TXT"), "old\n");
  expect(device("logs", "GAME", join(tmp, "logs")).out).toContain("waiting: copied");
});

test("a release PRG without its debug file still gives the app's name", async () => {
  const { appIdentity } = await import("../src/device/mtp.ts");
  const alone = join(tmp, "Alone.prg");
  copyFileSync(release, alone);
  const known = appIdentity(alone);
  expect(known.label).toBe("Game");
  mkdirSync(`${alone}.debug.xml`);
  expect(appIdentity(alone)).toEqual({ ...known, label: null });
});

const push = (o: Partial<Push>): Push => ({ prg: "GAME.PRG", label: "Game", bytes: 100, at: "2026-12-30T14:20:00.000Z", logBytes: 0, rotatedBytes: null, appId: "a", signer: "k", build: "release", ...o });

test("a push is only refused when it would lose a release build or another app", () => {
  const waiting = (p: Partial<Push>) => [{ prg: "GAME.PRG", bytes: 100, push: push(p) }], yes = () => true, no = () => false;
  const app = (appId: string, build: "debug" | "release") => ({ label: "Game", appId, signer: "k", prg: "GAME.PRG", build });
  expect(lostBy(app("a", "debug"), [], waiting({}), no)).toContain("still waiting");
  expect(lostBy(app("b", "release"), [], waiting({}), no)).toContain("still waiting");
  expect(lostBy(app("a", "release"), [push({})], waiting({}), yes)).toBeNull();
  expect(lostBy(app("a", "release"), [push({ build: "debug" })], waiting({ build: "debug" }), yes)).toBeNull();
  expect(lostBy(app("a", "debug"), [push({})], [], yes)).toContain("same app id");
  expect(lostBy(app("a", "debug"), [push({})], [], no)).toBeNull();
  expect(lostBy(app("b", "debug"), [push({})], [], yes)).toBeNull();
  expect(lostBy({ ...app("a", "debug"), prg: "TEST.PRG" }, [], waiting({}), no)).toContain("same app id");
  expect(lostBy({ ...app("b", "debug"), prg: "TEST.PRG" }, [], waiting({}), no)).toBeNull();
});

test("a pulled log says which lines the last pushed build wrote, also after the watch rotated it", () => {
  const log = (text: string) => new TextEncoder().encode(text), at = "installed: the build last pushed";
  expect(logWrittenBy(push({ logBytes: 4 }), at, { log: 8, rotated: null }, log("old\nnew\n"))).toContain("Lines from 2 on");
  expect(logWrittenBy(push({ logBytes: 4, rotatedBytes: 6 }), at, { log: 8, rotated: 6 }, log("older\nold\nnew\n"))).toContain("Lines from 3 on");
  expect(logWrittenBy(push({ logBytes: 4, rotatedBytes: 3 }), at, { log: 8, rotated: 3 }, log("bak\nold\nnew\n"))).toContain("Lines from 3 on");
  for (const rotated of [null, undefined]) expect(logWrittenBy(push({ logBytes: 4, rotatedBytes: 6 }), at, { log: 4, rotated }, log("old\n"))).toContain("Can't tell");
  expect(logWrittenBy(push({ logBytes: 4, rotatedBytes: null }), at, { log: 4, rotated: 8 }, log("old\nnew\nnew\n"))).toContain("Lines from 2 on");
  expect(logWrittenBy(push({ logBytes: 4 }), at, { log: 4, rotated: null }, log("old\n"))).toContain("No line is from");
  expect(logWrittenBy(push({}), at, { log: 4, rotated: null }, log("new\n"))).toContain("Every line");
  expect(logWrittenBy(push({ logBytes: 9 }), at, { log: 4, rotated: null }, log("new\n"))).toContain("shorter");
  expect(logWrittenBy(push({ rotatedBytes: undefined }), at, { log: 4, rotated: null }, log("new\n"))).toContain("Can't tell");
  expect(logWrittenBy(push({}), "not installed: dropped", { log: 4, rotated: null }, log("old\n"))).toContain("Not known to be from");
});
