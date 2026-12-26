import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pages } from "../tools/cli-docs.ts";
import { sharedPrg } from "./fixtures.ts";

const root = join(import.meta.dir, "..");
const tmp = mkdtempSync(join(tmpdir(), "mj-help-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function mj(...args: string[]) {
  const r = Bun.spawnSync(["bun", join(root, "src/cli.ts"), ...args], { cwd: tmp });
  return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
}

test("generated references match the help topics (bun tools/cli-docs.ts)", () => {
  for (const [file, text] of Object.entries(pages)) expect(readFileSync(join(root, file), "utf8")).toBe(text);
});

test("the compact root lists commands by task and shows a runnable workflow", () => {
  const help = mj().out;
  expect(help).toBe(mj("--help").out);
  expect(help).toContain("mj help script");
  expect(help).toMatch(/Simulate .*run .*shot .*record/);
  expect(help.split("\n").length).toBeLessThan(25);
  const commands = help.split("\n").filter((line) => line.startsWith("  mj "));
  expect(commands.map((line) => line.trim().split(" ")[1])).toEqual(["new", "build", "shot", "perf"]);
  for (const line of commands) {
    const args = line.trim().match(/"[^"]*"|\S+/g)!.slice(1).map((s) => s.replaceAll('"', ""));
    const r = mj(...args);
    expect(r.code, r.err).toBe(0);
    if (args[0] === "shot") expect(existsSync(join(tmp, args[2]!))).toBe(true);
    if (args[0] === "perf") {
      expect(r.out).toContain("frame ms p50");
      expect(r.out).toContain("fps n/a (need two frames)");
    }
  }
}, 120_000);

test("help resolves nested paths and skips execution even with invalid flags", () => {
  expect(mj("help", "lab", "read", "loads").out).toContain("mj lab read loads --from FILE");
  expect(mj("lab", "read", "loads", "--write", "--help").out).toBe(mj("help", "lab", "read", "loads").out);
  expect(mj("help", "device", "push").out).toContain("mj device push <app.prg>");
  expect(mj("new", "DoNotCreate", "--bogus", "-h").out).toBe(mj("help", "new").out);
  expect(existsSync(join(tmp, "DoNotCreate"))).toBe(false);
  expect(mj("help", "record").out).toContain("--fps");
  expect(mj("help", "record").out).not.toContain("--ratchet");
  expect(mj("help", "script").out).toContain("press enter");
  const all = mj("help", "all").out;
  for (const part of ["--trace-frames", "checkpoint NAME", "--webmcp", "mj probe risky build"]) expect(all).toContain(part);
});

test("typos suggest the closest command or flag without dumping the reference", () => {
  for (const [args, suggestion] of [[["buidl"], "mj build"], [["lab", "psuh"], "mj lab push"], [["run", "--devcie"], "--device"]] as const) {
    const r = mj(...args);
    expect(r.code).toBe(1);
    expect(r.out).toBe("");
    expect(r.err).toContain(suggestion);
    expect(r.err.length).toBeLessThan(200);
  }
});

test("JSON errors keep exit codes, actionable hints and step evidence", () => {
  const prg = sharedPrg("fixtures/basic");
  for (const [args, code, hint] of [
    [["buidl"], "UNKNOWN_COMMAND", "mj help build"],
    [["run", "--devcie"], "UNKNOWN_FLAG", "mj help run"],
    [["shot"], "USAGE", "mj help shot"],
    [["run", "missing"], "COMMAND_FAILED", "mj help run"],
    [["run", prg, "select foo"], "STEP_FAILED", "mj help script"],
    [["perf", prg, "--budget", "0.1"], "BUDGET_EXCEEDED", "mj help perf"],
  ] as const) {
    const r = mj(...args, "--json");
    expect(r.code).toBe(1);
    const report = JSON.parse(r.out);
    expect(report).toMatchObject({ code, message: expect.any(String), hint: expect.stringContaining(hint) });
    if (code === "STEP_FAILED") {
      expect(report.error).toContain("no menu");
      expect(report.log.length).toBeGreaterThan(0);
    }
  }
});

test("log and trace limits preserve the tail, files, JSON and --full output", () => {
  const args = ["run", sharedPrg("fixtures/basic"), "press enter;".repeat(20)];
  const late = mj(...args, "--full-pool-at", "1");
  expect(late.code).toBe(1);
  expect(late.err).toContain("BufferedBitmap");
  expect(late.out).toMatch(/omitted[\s\S]*KEY 4/);
  const short = mj(...args, "--trace", "trace.json").out;
  const full = mj(...args, "--full", "--trace", "full.json").out;
  const json = JSON.parse(mj(...args, "--json").out);
  expect(json.code).toBeUndefined();
  expect(short).toContain(`${json.log.length - 40} log entries omitted`);
  expect(short).toMatch(/omitted[\s\S]*KEY 4/);
  expect(short).toContain("--full");
  const files = readdirSync(join(tmp, "trace.json.frames"));
  expect(short).toContain(`${files.length - 5} frame paths omitted`);
  expect(full).not.toContain("omitted");
  expect(full.match(/^  frame .*\.png$/gm)).toHaveLength(files.length);
  expect(full.match(/^\[.* ms\]/gm)).toHaveLength(json.log.length);
}, 120_000);

test("perf keeps every finding in JSON and --full", () => {
  const args = ["perf", sharedPrg("fixtures/findings"), "set view.spin 10000; wait 500ms; press enter; wait 500ms; set view.spin 15000; set view.label true; set view.buffer 1; wait 3s"];
  const findings = JSON.parse(mj(...args, "--json").out).perf.findings.found;
  expect(findings.length).toBeGreaterThan(5);
  expect(mj(...args).out).toContain("1 finding omitted");
  expect(mj(...args, "--full").out.match(/^ +fix:/gm)).toHaveLength(findings.length);
}, 120_000);
