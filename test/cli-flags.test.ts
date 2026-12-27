import { afterAll, beforeAll, expect, test } from "bun:test";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sharedPrg } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..");
const CLI = join(ROOT, "src", "cli.ts");
const tmp = mkdtempSync(join(tmpdir(), "mj-cli-flags-"));

function mj(...args: string[]) {
  const r = Bun.spawnSync(["bun", CLI, ...args], { cwd: ROOT });
  return { code: r.exitCode, text: r.stdout.toString() + r.stderr.toString() };
}

beforeAll(() => {
  sharedPrg("fixtures/basic");
  sharedPrg("fixtures/processes");
}, 120_000);

afterAll(() => rmSync(tmp, { recursive: true, force: true }));

test("--help after any command prints the help and does nothing else", () => {
  for (const args of [["lab", "push", "--help"], ["device", "push", "-h"], ["build", "fixtures/processes", "--help"]]) {
    const r = mj(...args);
    expect(r.code).toBe(0);
    const path = args[0] === "build" ? ["build"] : args.slice(0, 2);
    expect(r.text).toStartWith("mj " + path.join(" ") + " - ");
    expect(r.text).toBe(mj("help", ...path).text);
  }
});

test("record requires an integer MP4 frame rate of 1 to 240", () => {
  for (const value of [[], ["0"], ["59.94"], ["241"]]) {
    const r = mj("record", "fixtures/processes", join(tmp, "bad.mp4"), "--fps", ...value);
    expect(r.code).toBe(1);
    expect(r.text).toContain("--fps takes");
  }
});

test("record writes no file when --from leaves nothing to show, or when the script opens the app again", () => {
  const out = join(tmp, "nothing.png");
  for (const [args, why] of [
    [["wait 1s", "--from", "9s"], "--from 9s"],
    [["wait 5s", "--frames", "1", "--from", "4s"], "raise --frames"],
    [["wait 1s; relaunch 1s; wait 1s"], "one launch"],
    [["wait 1s; close; open 1s"], "one launch"],
    [["checkpoint a; wait 1s; restore a"], "one launch"],
  ] as const) {
    const r = mj("record", "fixtures/basic", out, ...args);
    expect(r.code).toBe(1);
    expect(r.text).toContain(why);
    expect(existsSync(out)).toBe(false);
  }
});

test.skipIf(!Bun.which("ffmpeg") || !Bun.which("ffprobe"))("record passes --fps to the MP4 encoder", () => {
  const out = join(tmp, "run.mp4");
  const r = mj("record", "fixtures/processes", out, "wait 250ms", "--fps", "60");
  expect(r.code).toBe(0);
  const probe = Bun.spawnSync(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=avg_frame_rate", "-of", "csv=p=0", out]);
  expect(probe.stdout.toString().trim()).toBe("60/1");
});

test("build --jungle and --out pick the jungle file and where the PRG goes", () => {
  const out = join(tmp, "release", "Basic.prg");
  const r = mj("build", "fixtures/basic", "--release", "--jungle", "fixtures/basic/monkey.jungle", "--out", out);
  expect(r.code).toBe(0);
  expect(existsSync(out)).toBe(true);
}, 120_000);

test("prof runs the app with the same storage flags as run", () => {
  const storage = join(tmp, "storage.json");
  const r = mj("prof", "fixtures/processes", "wait 2s; notification select later; close; wait 10m; open", "--storage", storage);
  expect(r.code).toBe(0);
  expect(JSON.parse(readFileSync(storage, "utf8"))).toEqual({ runs: 2 });
}, 120_000);

test("run --storage saves the first watch's storage, not a --peer's", () => {
  const storage = join(tmp, "peer-storage.json");
  const r = mj("run", "fixtures/processes", "wait 1s; 2: storage set runs 99", "--peer", "fixtures/processes", "--storage", storage);
  expect(r.code).toBe(0);
  expect(JSON.parse(readFileSync(storage, "utf8"))).toEqual({ runs: 1 });
}, 120_000);

test("a crash in a --peer watch's glance fails the run, as it does on its own", () => {
  const steps = (watch: string) => `wait 100ms; ${watch}storage set mode "unmarked"; ${watch}glance ${join(tmp, "glance.png")}`;
  const alone = mj("run", "fixtures/processes", steps("")), peer = mj("run", "fixtures/processes", steps("2: "), "--peer", "fixtures/processes");
  expect([alone.code, peer.code]).toEqual([2, 2]);
  expect(peer.text).toContain("In the glance process on watch 2:");
}, 120_000);

test("--build --release builds the release before timing it", () => {
  const app = join(tmp, "basic");
  cpSync(join(ROOT, "fixtures", "basic"), app, { recursive: true, filter: (src) => !src.includes("/bin") });
  const r = mj("perf", app, "wait 1s", "--build", "--release");
  expect(r.code).toBe(0);
  expect(r.text).toContain("warning [release]");
}, 120_000);

test("mj web --release finds a release build of an app without a release.jungle, and not its debug build", () => {
  const app = join(tmp, "one-jungle"), page = join(tmp, "one-jungle.html");
  cpSync(join(ROOT, "fixtures", "basic"), app, { recursive: true, filter: (src) => !src.includes("/bin") });
  expect(mj("build", app).code).toBe(0);
  const refused = mj("web", app, page, "--release");
  expect(refused.code).toBe(1);
  expect(refused.text).toContain("no release .prg");
  expect(mj("build", app, "--release").code).toBe(0);
  expect(mj("web", app, page, "--release").code).toBe(0);
  expect(existsSync(page)).toBe(true);
}, 120_000);

test("a flag or word a command can't use is refused, not ignored", () => {
  const app = "fixtures/processes";
  const cases: [args: string[], says: string][] = [
    [["run", app, "--secs", "10"], "mj run takes no --secs"],
    [["build", app, "-r"], "unknown flag -r"],
    [["run", app, "--build", "--jungle", "fixtures/basic/monkey.jungle"], "mj run takes no --jungle"],
    [["run", app, "--build", "--try"], "mj run takes no --try"],
    [["run", app, "wait 100ms", "--seed"], "--seed takes a value"],
    [["perf", app, "--release"], "--release needs --build"],
    [["lint", app, "fixtures/basic"], 'mj lint doesn\'t take "fixtures/basic"'],
    [["run", app, "wait 2 s"], 'wait: doesn\'t take "s"'],
    [["run", app, "2: press enter 1s 2s", "--peer", app], 'press: doesn\'t take "2s"'],
  ];
  const got = cases.map(([args]) => mj(...args));
  expect(got.map(({ code, text }, i) => [code, text.includes(cases[i]![1]) ? cases[i]![1] : text.slice(0, 200)])).toEqual(cases.map(([, says]) => [1, says]));
}, 60_000);
