import { beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { saveFiles, specFor, verify, type VerifyReport } from "../src/tools/verify.ts";
import { sharedPrg } from "./fixtures.ts";

const APP = join(import.meta.dir, "..", "fixtures", "verify");
const CLI = join(import.meta.dir, "..", "src", "cli.ts");
const HUNG_SECS = 100;
let prg = "";
const run = (o: { actions: string[]; specFile?: string; depth?: number; walkLength?: number; maxWalks?: number }): Promise<VerifyReport> =>
  verify({ prg, sim: { deviceId: DEFAULT_DEVICE }, device: DEFAULT_DEVICE, jobs: 2, secs: HUNG_SECS, ...o });

beforeAll(() => {
  prg = sharedPrg("fixtures/verify");
});

test("searches every input order until no state is new", async () => {
  const r = await run({ actions: ["press up"], walkLength: 0 });
  expect(r.search).toMatchObject({ states: 4, complete: true });
  expect(r.findings).toEqual([]);
  expect(r.ok).toBe(true);
});

test("finds the crash and its shortest script", async () => {
  const r = await run({ actions: ["press up", "press down", "wait 100ms"], depth: 3, walkLength: 0 });
  const crash = r.findings.find((f) => f.kind === "crash")!;
  expect(crash.where).toContain("Vault.mc");
  expect(crash.steps).toHaveLength(3);
  expect(crash.reproduced).toBe(true);
  expect(r.ok).toBe(false);
});

test("finds a crash that needs a script step to change the watch first", async () => {
  const r = await run({ actions: ["state battery 5", "swipe right"], walkLength: 0 });
  expect(r.findings).toMatchObject([{ kind: "crash", steps: ["state battery 5", "swipe right"], reproduced: true }]);
  expect(r.search.complete).toBe(true);
});

test("what a step changes on the watch is a new state, and time passing isn't", async () => {
  const replay = join(mkdtempSync(join(tmpdir(), "mj-verify-")), "tilt.csv"), sim = { deviceId: DEFAULT_DEVICE, phone: {} };
  writeFileSync(replay, "0,0,0,-1000\n500,300,0,-900\n");
  const search = async (...actions: string[]) => (await verify({ prg, sim, device: DEFAULT_DEVICE, jobs: 1, secs: HUNG_SECS, actions: [...actions, "wait 1s", "suspend 1s"], walkLength: 0 })).search;
  const changes = ["state heartRate 180", "state weather.temperature -30", "state history.stress none", "state complication.steps 9", "state time 2030-01-01T00:00", "tilt 300 0 -900", "heading 1", `replay ${replay}`, "phone off", "timer start"];
  const [still, ...changed] = await Promise.all([search(), ...changes.map((step) => search(step))]);
  expect(still).toMatchObject({ states: 1, complete: true });
  expect(changed.map(({ states, complete }, i) => [changes[i], states, complete])).toEqual(changes.map((step) => [step, 2, true]));
});

test("a walk's broken rule shrinks to the step that breaks it", async () => {
  const r = await run({ actions: ["press up", "swipe left", "wait 100ms"], specFile: specFor(APP, join(APP, "invariants.ts")), depth: 0, walkLength: 20, maxWalks: 4 });
  expect(r.findings.find((f) => f.kind === "invariant")).toMatchObject({ title: "the dial shows 0 to 3", steps: ["swipe left"] });
  expect(r.ok).toBe(false);
});

test("invariants.ts is not loaded automatically without --spec", () => {
  expect(() => specFor(APP, undefined)).toThrow("invariants.ts runs as TypeScript on this machine");
});

test("memory an app can never get back fails the run", async () => {
  const r = await verify({ prg: sharedPrg("fixtures/leaks"), sim: { deviceId: DEFAULT_DEVICE }, device: DEFAULT_DEVICE, jobs: 2, secs: HUNG_SECS, actions: ["wait 3s"], depth: 2, walkLength: 0 });
  expect(r.findings.some((f) => f.kind === "leak" && f.title.startsWith("Page.delegate -> PageDelegate.page -> Page"))).toBe(true);
  expect(r.ok).toBe(false);
});

test("--boost reaches the runs and the script that repeats a finding", () => {
  const r = Bun.spawnSync(["bun", join(import.meta.dir, "..", "src", "cli.ts"), "verify", prg, "--spec", join(APP, "invariants.ts"), "--boost", "pool=3M", "--secs", String(HUNG_SECS), "--depth", "1", "--walk", "0", "--jobs", "2", "--json", "--out", join(tmpdir(), "mj-verify-boost.json")]);
  const report = JSON.parse(r.stdout.toString()) as VerifyReport;
  expect(report.boost).toBe("pool=3M");
  expect(report.peak?.poolLimit).toBe(3 * 1048576);
});

test("a rule sees an object by its class", async () => {
  const specFile = join(mkdtempSync(join(tmpdir(), "mj-verify-")), "spec.ts");
  writeFileSync(specFile, `export default { invariants: { "a view is there": (read) => read("view").$class === "VaultView" } };`);
  const r = await run({ actions: ["press up"], specFile, walkLength: 0 });
  expect(r.findings).toEqual([]);
});

test("an app that stops drawing is reported and doesn't fail the run", async () => {
  const r = await run({ actions: ["press up", "swipe right"], depth: 0, walkLength: 20, maxWalks: 4 });
  expect(r.findings.find((f) => f.kind === "frozen")?.steps).toEqual(["swipe right"]);
  expect(r.ok).toBe(true);
});

test("a held button is reported only when the script asks for one", async () => {
  const held = (r: VerifyReport) => r.findings.filter((f) => f.title.includes("holding START")).length;
  const random = await verify({ prg, sim: { deviceId: DEFAULT_DEVICE }, device: DEFAULT_DEVICE, jobs: 2, secs: HUNG_SECS, depth: 0, walkLength: 60, maxWalks: 8 });
  const asked = await run({ actions: ["hold start 1s"], depth: 1, walkLength: 0 });
  expect([held(random), held(asked)]).toEqual([0, 1]);
});

test("the same seed gives the same report", async () => {
  const once = async () => {
    const { wallMs: _, ...r } = await verify({ prg, sim: { deviceId: DEFAULT_DEVICE }, device: DEFAULT_DEVICE, jobs: 1, secs: HUNG_SECS, depth: 2, walkLength: 15, maxWalks: 6 });
    return r;
  };
  expect(await once()).toEqual(await once());
});

test("a rule that only the last checks of a walk break is confirmed with their steps", async () => {
  const specFile = join(mkdtempSync(join(tmpdir(), "mj-verify-")), "spec.ts");
  writeFileSync(specFile, `export default { invariants: { "the dial stays at 0": (read) => read("view.mDial") === 0 } };`);
  const r = await run({ actions: ["wait 100ms"], specFile, depth: 0, walkLength: 1, maxWalks: 1 });
  expect(r.findings).toMatchObject([{ kind: "invariant", steps: ["press up"], reproduced: true }]);
});

test("a warning that only the last checks of a walk give is confirmed with their steps", async () => {
  const r = await verify({ prg: sharedPrg("fixtures/leaks"), sim: { deviceId: DEFAULT_DEVICE }, device: DEFAULT_DEVICE, jobs: 1, secs: HUNG_SECS, actions: ["wait 100ms"], depth: 0, walkLength: 1, maxWalks: 1 });
  expect(r.findings.filter((f) => !f.reproduced)).toEqual([]);
  expect(r.findings.find((f) => f.title.startsWith("Page.delegate -> PageDelegate.page -> Page"))?.steps.at(-1)).toBe("press back");
});

test("a failure that playing from launch doesn't show is marked as not confirmed", () => {
  const specFile = join(mkdtempSync(join(tmpdir(), "mj-verify-")), "spec.ts"), out = join(tmpdir(), "mj-verify-unconfirmed.json");
  writeFileSync(specFile, `let asked = 0; export default { invariants: { "fails once": () => ++asked !== 3 } };`);
  const { stdout } = Bun.spawnSync(["bun", CLI, "verify", prg, "--spec", specFile, "--actions", "press up", "--secs", String(HUNG_SECS), "--walk", "0", "--jobs", "1", "--out", out]);
  expect(stdout.toString()).toContain("NOT CONFIRMED  invariant  fails once");
  expect(stdout.toString()).toContain("0 invariant");
  expect(stdout.toString()).toContain("1 not confirmed");
});

test("the output names what mj couldn't save", () => {
  const specFile = join(mkdtempSync(join(tmpdir(), "mj-verify-")), "spec.ts"), out = join(tmpdir(), "mj-verify-unsaved.json");
  writeFileSync(specFile, `export default { setup: "wait 500ms; watch view.mDial" };`);
  const r = Bun.spawnSync(["bun", CLI, "verify", prg, "--spec", specFile, "--actions", "press up", "--secs", String(HUNG_SECS), "--walk", "0", "--jobs", "1", "--out", out]);
  expect(r.stdout.toString()).toMatch(/search: 4 states .*no new states are left/);
  expect(r.stdout.toString()).toMatch(/couldn't save \d+ states.*Debugger/);
});

test("--full-pool finds the callback that doesn't survive a full graphics pool, and its script shows it again", async () => {
  const full = sharedPrg("fixtures/fullpool");
  const r = await verify({ prg: full, sim: { deviceId: DEFAULT_DEVICE }, device: DEFAULT_DEVICE, jobs: 2, secs: 4, actions: ["press enter", "wait 100ms"], depth: 2, walkLength: 0, fullPool: true });
  expect(r.fullPool).toEqual({ places: 2, tried: 2 });
  expect(r.findings.filter((f) => f.kind === "crash")).toMatchObject([{ where: expect.stringContaining("FullInput.onKey"), steps: ["press enter"], fullPoolAt: 2 }]);
  expect(r.ok).toBe(false);
  const again = Bun.spawnSync(["bun", CLI, "run", full, "--full-pool-at", "2", "wait 500ms; press enter"]);
  expect(again.exitCode).toBe(2);
  expect(again.stdout.toString()).toMatch(/graphics memory was full for BufferedBitmap 2: .*Full\.mc/);
  const never = Bun.spawnSync(["bun", CLI, "run", full, "--full-pool-at", "9", "wait 500ms"]);
  expect(never.exitCode).toBe(1);
  expect(never.stderr.toString()).toContain("the app made only 1 BufferedBitmap");
});

test("--saves starts from each saved game and names the one a finding needs", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-saves-"));
  for (const level of [1, 3]) writeFileSync(join(dir, `level${level}.json`), JSON.stringify({ level }));
  const r = await verify({ prg: sharedPrg("fixtures/fullpool"), sim: { deviceId: DEFAULT_DEVICE }, device: DEFAULT_DEVICE, jobs: 2, secs: 4, actions: ["press up"], depth: 1, walkLength: 0, saves: saveFiles(dir) });
  expect(r.findings.filter((f) => f.kind === "crash")).toMatchObject([{ steps: ["press up"], save: expect.stringContaining("level3.json") }]);
  expect(() => saveFiles(mkdtempSync(join(tmpdir(), "mj-saves-")))).toThrow("no .json files");
  expect(() => saveFiles(join(dir, "none.json"))).toThrow("no file or folder");
});

test("--full-pool doesn't report a crash that also happens with room in the pool", async () => {
  const level3 = join(mkdtempSync(join(tmpdir(), "mj-saves-")), "level3.json");
  writeFileSync(level3, JSON.stringify({ level: 3 }));
  const r = await verify({ prg: sharedPrg("fixtures/fullpool"), sim: { deviceId: DEFAULT_DEVICE }, device: DEFAULT_DEVICE, jobs: 2, secs: 4, actions: ["press up"], depth: 1, walkLength: 0, saves: [level3], fullPool: true });
  expect(r.fullPool?.tried).toBe(1);
  expect(r.findings.filter((f) => f.kind === "crash").map((f) => f.fullPoolAt)).toEqual([undefined]);
});

test("--storage starts every run from the file and never writes to it", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-storage-")), save = join(dir, "save.json"), out = join(dir, "report.json");
  const play = (app: string, saved: object, actions: string) => {
    const text = JSON.stringify(saved);
    writeFileSync(save, text);
    const { stdout } = Bun.spawnSync(["bun", CLI, "verify", app, "--storage", save, "--actions", actions, "--depth", "1", "--walk", "0", "--secs", String(HUNG_SECS), "--jobs", "1", "--out", out, "--json"]);
    expect(readFileSync(save, "utf8")).toBe(text);
    return JSON.parse(stdout.toString()) as VerifyReport;
  };
  play(sharedPrg("fixtures/processes"), { runs: 700 }, "background");
  expect(play(sharedPrg("fixtures/fullpool"), { level: 3 }, "press up").findings.filter((f) => f.kind === "crash")).toMatchObject([{ steps: ["press up"], save: expect.stringContaining("save.json") }]);
  const missing = Bun.spawnSync(["bun", CLI, "verify", prg, "--storage", join(dir, "none.json")]);
  expect(missing.exitCode).toBe(1);
  expect(missing.stderr.toString()).toContain("--storage: no file");
});

test("a rule reads what the app saved", async () => {
  const specFile = join(mkdtempSync(join(tmpdir(), "mj-verify-")), "spec.ts");
  writeFileSync(specFile, `export default { invariants: { "the level is kept": (read) => read('storage["level"]') === 1 } };`);
  const dir = mkdtempSync(join(tmpdir(), "mj-saves-"));
  writeFileSync(join(dir, "one.json"), JSON.stringify({ level: 1 }));
  const o = { prg: sharedPrg("fixtures/fullpool"), sim: { deviceId: DEFAULT_DEVICE }, device: DEFAULT_DEVICE, jobs: 1, secs: 2, actions: ["press up"], depth: 1, walkLength: 0, specFile };
  expect((await verify({ ...o, saves: saveFiles(dir) })).ok).toBe(true);
  expect((await verify(o)).ok).toBe(false);
});
