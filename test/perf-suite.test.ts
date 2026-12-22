// mj perf-suite: scenarios run in parallel workers, each against its own baseline file.

import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { readSuite, runSuite } from "../src/tools/perf-suite.ts";

const dir = join(import.meta.dir, "..", "fixtures", "basic");
const prg = join(dir, "bin", "Basic.prg");

function suite() {
  if (!existsSync(prg)) {
    const r = buildCold(dir, { out: prg });
    if (!r.ok) throw new Error(r.raw);
  }
  const tmp = mkdtempSync(join(tmpdir(), "mj-suite-"));
  const file = join(tmp, "suite.json");
  writeFileSync(file, JSON.stringify({
    prg, baselines: "base",
    scenarios: [
      { name: "frames", script: "wait 200ms", frames: 3 },
      { name: "elapsed", script: "wait 100ms", measure: "until view.frames >= 6 5s", watchMs: true },
    ],
  }));
  return { file, base: join(tmp, "base") };
}

test("a written suite passes against itself and fails when a baseline was faster", async () => {
  const { file, base } = suite();
  const missing = await runSuite(file, { jobs: 2 });
  expect(missing.results.map((r) => r.status)).toEqual(["no baseline", "no baseline"]);
  expect(missing.ok).toBe(false);

  const written = await runSuite(file, { jobs: 2, write: true });
  expect(written.results.map((r) => r.status)).toEqual(["written", "written"]);
  expect(written.workers).toBe(2);

  const same = await runSuite(file, { jobs: 2 });
  expect(same.ok).toBe(true);
  const elapsed = same.results.find((r) => r.name === "elapsed")!.profile!;
  expect(elapsed.watchMs).toBeGreaterThan(300);
  expect(elapsed.watchMs).toBeLessThan(600);

  const path = join(base, "elapsed.json");
  const faster = JSON.parse(readFileSync(path, "utf8"));
  faster.watchMs /= 2;
  writeFileSync(path, JSON.stringify(faster));
  const slower = await runSuite(file, { jobs: 1, only: "^elapsed$" });
  expect(slower.ok).toBe(false);
  expect(slower.results).toHaveLength(1);
  expect(slower.results[0]!.regressions.map((g) => g.key)).toEqual(["watch time"]);
}, 120_000);

test("the frame ratchet catches slower presentation with unchanged function costs and accepts old reports", async () => {
  const { file, base } = suite();
  const pick = { only: "^frames$" };
  const written = await runSuite(file, { ...pick, write: true });
  const path = join(base, "frames.json");
  const report = JSON.parse(readFileSync(path, "utf8"));
  expect(report.frameP95Ms).toBeGreaterThan(0);
  expect(report.frameP95Ms).toBe(written.results[0]!.profile!.frameP95Ms);
  report.frameP95Ms /= 2;
  writeFileSync(path, JSON.stringify(report));
  const slower = await runSuite(file, pick);
  expect(slower.ok).toBe(false);
  expect(slower.results[0]!.regressions.map(r => r.key)).toEqual(["frame p95"]);
  delete report.frameP95Ms;
  writeFileSync(path, JSON.stringify(report));
  expect((await runSuite(file, pick)).ok).toBe(true);
});

test("a scenario that fails reports its error and fails the suite", async () => {
  const { file } = suite();
  writeFileSync(file, JSON.stringify({ prg, baselines: "base", scenarios: [{ name: "bad", script: "set view.nope 1", frames: 1 }] }));
  const r = await runSuite(file, { write: true });
  expect(r.ok).toBe(false);
  expect(r.results[0]!.status).toBe("error");
  expect(r.results[0]!.error).toContain("has no nope");
}, 60_000);

test("a new unchangedFrames finding fails the suite, and a baseline written before findings isn't checked for them", async () => {
  const fdir = join(import.meta.dir, "..", "fixtures", "findings");
  const fprg = join(fdir, "bin", "Findings.prg");
  if (!existsSync(fprg)) {
    const r = buildCold(fdir, { out: fprg });
    if (!r.ok) throw new Error(r.raw);
  }
  const tmp = mkdtempSync(join(tmpdir(), "mj-suite-"));
  const file = join(tmp, "suite.json");
  writeFileSync(file, JSON.stringify({ prg: fprg, baselines: "base", scenarios: [{ name: "static", script: "wait 200ms", frames: 6 }] }));
  await runSuite(file, { write: true });
  const path = join(tmp, "base", "static.json");
  const saved = JSON.parse(readFileSync(path, "utf8"));
  expect(saved.findings.map((f: { kind: string; count: number }) => [f.kind, f.count])).toEqual([["unchangedFrames", 6]]);
  expect((await runSuite(file)).ok).toBe(true);

  writeFileSync(path, JSON.stringify({ ...saved, findings: [] }));
  const regressed = await runSuite(file);
  expect(regressed.ok).toBe(false);
  expect(regressed.results[0]!.regressions).toEqual([{ key: "unchangedFrames", baseline: 0, current: 6, limit: 0, unit: "findings" }]);

  const { findings: _, ...old } = saved;
  writeFileSync(path, JSON.stringify(old));
  expect((await runSuite(file)).ok).toBe(true);
}, 120_000);

test("readSuite rejects file I/O steps and baselines outside the suite folder", () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-suite-safe-"));
  const badStep = join(tmp, "bad-step.json");
  writeFileSync(badStep, JSON.stringify({ prg, baselines: "base", scenarios: [{ name: "shot", script: "shot /tmp/x.png" }] }));
  expect(() => readSuite(badStep)).toThrow('step "shot" isn\'t allowed');

  const badBase = join(tmp, "bad-base.json");
  writeFileSync(badBase, JSON.stringify({ prg, baselines: "../outside", scenarios: [{ name: "ok", script: "wait 100ms" }] }));
  expect(() => readSuite(badBase)).toThrow("baselines folder ../outside is outside");

  const outside = mkdtempSync(join(tmpdir(), "mj-suite-outside-"));
  symlinkSync(outside, join(tmp, "linked-base"));
  const badLink = join(tmp, "bad-link.json");
  writeFileSync(badLink, JSON.stringify({ prg, baselines: "linked-base", scenarios: [{ name: "ok", script: "wait 100ms" }] }));
  expect(() => readSuite(badLink)).toThrow("escapes");
});
