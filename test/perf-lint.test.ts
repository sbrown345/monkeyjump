import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { buildCold } from "../src/build/build.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";

const cli = join(import.meta.dir, "../src/cli.ts");
const fixture = join(import.meta.dir, "../fixtures/perflint");
const temp = mkdtempSync(join(tmpdir(), "mj-perf-lint-"));
const prg = join(temp, "PerfLint.prg");

beforeAll(() => {
  const build = buildCold(fixture, { out: prg, release: true });
  if (!build.ok) throw new Error(build.raw);
}, 120_000);

afterAll(() => rmSync(temp, { recursive: true, force: true }));

function mj(command: string, ...args: string[]) {
  const result = Bun.spawnSync([process.execPath, cli, command, prg, ...args], { cwd: temp });
  return { stdout: result.stdout.toString(), stderr: result.stderr.toString(), exitCode: result.exitCode };
}

test("release builds and lint flag the timer and nested logger, leaving the unused logger alone", () => {
  const build = Bun.spawnSync([process.execPath, cli, "build", fixture, "--release", "--out", join(temp, "Release.prg")]);
  expect(build.exitCode).toBe(0);
  for (const report of [build.stdout.toString(), mj("lint").stdout]) {
    const lines = report.split("\n").filter((line) => line.includes("release-println"));
    expect(lines).toHaveLength(2);
    expect(lines.join("\n")).toContain("PerfLintApp.mc:39");
    expect(lines.join("\n")).toContain("PerfLintApp.mc:201");
  }
  const debug = join(temp, "Debug.prg");
  const built = Bun.spawnSync([process.execPath, cli, "build", fixture, "--out", debug]);
  expect(built.exitCode).toBe(0);
  expect(built.stdout.toString()).not.toContain("release-println");
  const lint = Bun.spawnSync([process.execPath, cli, "lint", debug]);
  expect(lint.exitCode).toBe(0);
  expect(lint.stdout.toString()).not.toContain("release-println");
});

test("slow frame calls include helpers but exclude onShow", () => {
  const lines = mj("lint").stdout.split("\n").filter((line) => line.includes("slow-frame-call"));
  expect(lines).toHaveLength(3);
  expect(lines.join("\n")).toMatch(/PerfLintApp.mc:87 .*Storage.getValue/);
  expect(lines.join("\n")).toMatch(/PerfLintApp.mc:92 .*onUpdate -> bridge .*Storage.setValue/);
  expect(lines.join("\n")).toMatch(/PerfLintApp.mc:92 .*onUpdate -> bridge .*System.getDeviceSettings/);
});

test("lint recovers frames across self and module calls and shows recursion, timers and unknown edges", () => {
  const lint = mj("lint", "--stack-report");
  expect(lint.exitCode).toBe(0);
  expect(lint.stdout).toMatch(/error stack-depth .*PerfLintView\.onUpdate \(5\) -> PerfLintView\.bridge \(4\) -> globals\/Launch\.start \(4\).*Launch\.level5 \(47\): 252 of 246 slots/);
  expect(lint.stdout).toMatch(/warn  stack-depth .*PerfLintDelegate\.onKey .*244 of 246 slots/);
  expect(lint.stdout).toMatch(/warn  stack-recursion .*Unbounded.*recurseA -> .*recurseB -> .*recurseA/);
  expect(lint.stdout).toMatch(/info  stack-depth .*PerfLintView\.tick \(4\) -> PerfLintView\.patterns/);
  expect(lint.stdout).toMatch(/stack-unknown +[1-9]\d* unresolved call sites/);

  const run = mj("run", "wait 1s");
  expect(run.exitCode).toBe(2);
  expect(run.stdout).toContain("call depth 9, ~252 stack slots of 246");
});

test("lint groups loop hazards by line, costs operations and tracks nesting", () => {
  const lint = mj("lint");
  expect(lint.exitCode).toBe(0);
  expect(lint.stdout).toMatch(/perf-field-read +source\/PerfLintApp\.mc:\d+  PerfLintView.patterns: field-read :fixed, 2 ×, ~[\d.]+ µs\/iteration \(loop depth 1\)/);
  expect(lint.stdout).not.toMatch(/field-read :(changing|indirect)\b/);
  expect(lint.stdout).toMatch(/perf-method-lookup .*method-lookup :read/);
  expect(lint.stdout).toMatch(/perf-loop-condition .*loop-condition :size/);
  expect(lint.stdout).toMatch(/perf-loop-condition .*loop-condition :stillRunning/);
  for (const opcode of ["newarray", "pusharray", "newdict", "newobject"]) {
    expect(lint.stdout).toContain(`allocation ${opcode}, 1 ×`);
  }
  expect(lint.stdout).toMatch(/perf-conversion .*conversion :toNumber/);
  expect(lint.stdout).toMatch(/perf-conversion .*conversion :toFloat/);
  expect(lint.stdout).toMatch(/perf-string-concat .*String \+, 1 ×, ~[\d.]+ µs\/iteration \(loop depth 2\)/);
  expect(lint.stdout).toMatch(/perf-dictionary-write .*Dictionary\.put/);
  expect(lint.stdout.match(/perf-dictionary-write/g)).toHaveLength(4);
});

test("perf baseline can be written, checked, and rejects counts or cost increases", async () => {
  const path = join(temp, "perf-lint.json");
  const result = mj("lint", "--write-perf-baseline");
  expect(result.exitCode).toBe(0);
  expect(result.stdout).toContain("wrote perf-lint.json");
  const baseline = z.object({
    version: z.literal(1),
    device: z.literal(DEFAULT_DEVICE),
    functions: z.record(z.string(), z.object({ findings: z.number(), sites: z.number(), weightedUs: z.number() })),
  }).parse(await Bun.file(path).json());
  const fn = "PerfLintView.patterns";
  const original = baseline.functions[fn];
  expect(original?.weightedUs).toBeGreaterThan(0);
  expect(mj("lint", "--perf-baseline", path).exitCode).toBe(0);

  if (!original) throw new Error(`missing ${fn} in baseline`);
  baseline.functions[fn] = { ...original, weightedUs: 0 };
  await Bun.write(path, JSON.stringify(baseline));
  const cost = mj("lint", "--perf-baseline", path, "--json");
  expect(cost.exitCode).toBe(1);
  expect(cost.stdout).toContain('"rule": "perf-baseline"');
  expect(cost.stdout).toContain(`findings ${original.findings} -> ${original.findings}`);
  expect(cost.stdout).toContain(`depth-weighted µs 0 -> ${original.weightedUs}`);

  baseline.functions[fn] = { ...original, findings: original.findings - 1, weightedUs: original.weightedUs + 1 };
  await Bun.write(path, JSON.stringify(baseline));
  const count = mj("lint", "--perf-baseline", path);
  expect(count.exitCode).toBe(1);
  expect(count.stdout).toContain(`findings ${original.findings - 1} -> ${original.findings}`);

  baseline.functions[fn].findings = original.findings + 1;
  await Bun.write(path, JSON.stringify(baseline));
  expect(mj("lint", "--perf-baseline", path).exitCode).toBe(0);

  const other = join(temp, "custom-baseline.json");
  expect(mj("lint", "--perf-baseline", other, "--write-perf-baseline").exitCode).toBe(0);
  expect(mj("lint", "--perf-baseline", other).exitCode).toBe(0);
});
