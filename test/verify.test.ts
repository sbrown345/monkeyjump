import { beforeAll, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { specFor, verify, type VerifyReport } from "../src/tools/verify.ts";

const APP = join(import.meta.dir, "..", "fixtures", "verify");
let prg = "";
const run = (o: { actions: string[]; specFile?: string; walkLength?: number }): Promise<VerifyReport> =>
  verify({ prg, sim: { deviceId: DEFAULT_DEVICE }, device: DEFAULT_DEVICE, jobs: 2, secs: 4, ...o });

beforeAll(() => {
  const b = buildCold(APP, { device: DEFAULT_DEVICE });
  if (!b.ok) throw new Error(b.raw);
  prg = b.prg;
});

test("searches every input order until no state is new", async () => {
  const r = await run({ actions: ["press up"], walkLength: 0 });
  expect(r.search).toMatchObject({ states: 4, complete: true });
  expect(r.findings).toEqual([]);
  expect(r.ok).toBe(true);
});

test("finds the crash and its shortest script", async () => {
  const r = await run({ actions: ["press up", "press down", "wait 100ms"], walkLength: 0 });
  const crash = r.findings.find((f) => f.kind === "crash")!;
  expect(crash.where).toContain("Vault.mc");
  expect(crash.steps).toHaveLength(3);
  expect(crash.reproduced).toBe(true);
  expect(r.ok).toBe(false);
});

test("a walk's broken rule shrinks to the step that breaks it", async () => {
  const r = await run({ actions: ["press up", "swipe left", "wait 100ms"], specFile: specFor(APP, join(APP, "invariants.ts")), walkLength: 20 });
  expect(r.findings.find((f) => f.kind === "invariant")).toMatchObject({ title: "the dial shows 0 to 3", steps: ["swipe left"] });
  expect(r.ok).toBe(false);
});

test("invariants.ts is not loaded automatically without --spec", () => {
  expect(() => specFor(APP, undefined)).toThrow("invariants.ts runs as TypeScript on this machine");
});

test("memory an app can never get back fails the run", async () => {
  const leaks = buildCold(join(APP, "..", "leaks"), { device: DEFAULT_DEVICE });
  if (!leaks.ok) throw new Error(leaks.raw);
  const r = await verify({ prg: leaks.prg, sim: { deviceId: DEFAULT_DEVICE }, device: DEFAULT_DEVICE, jobs: 2, secs: 4, actions: ["wait 3s"], depth: 2, walkLength: 0 });
  expect(r.findings.some((f) => f.kind === "leak" && f.title.startsWith("Page.delegate -> PageDelegate.page -> Page"))).toBe(true);
  expect(r.ok).toBe(false);
});

test("--boost reaches the runs and the script that repeats a finding", () => {
  const r = Bun.spawnSync(["bun", join(import.meta.dir, "..", "src", "cli.ts"), "verify", prg, "--spec", join(APP, "invariants.ts"), "--boost", "pool=3M", "--secs", "3", "--jobs", "2", "--json", "--out", join(tmpdir(), "mj-verify-boost.json")]);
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
  const r = await run({ actions: ["press up", "swipe right"], walkLength: 20 });
  expect(r.findings.find((f) => f.kind === "frozen")?.steps).toEqual(["swipe right"]);
  expect(r.ok).toBe(true);
});
