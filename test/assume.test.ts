import { beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { parseAssumptions, Session } from "../src/session.ts";
import type { Assumption } from "../src/sim/assume.ts";
import { FrameTrace } from "../src/sim/frame-trace.ts";
import { captureProfile } from "../src/tools/prof.ts";
import { runSuite } from "../src/tools/perf-suite.ts";

const ROOT = join(import.meta.dir, "..");
const dir = join(ROOT, "fixtures", "assume");
const prg = join(dir, "bin", "Assume.prg");

beforeAll(() => {
  const newest = Math.max(...["source", "resources"].flatMap((d) => readdirSync(join(dir, d), { recursive: true, encoding: "utf8" }).map((p) => statSync(join(dir, d, p)).mtimeMs)), statSync(join(dir, "manifest.xml")).mtimeMs);
  if (existsSync(prg) && statSync(prg).mtimeMs >= newest) return;
  const r = buildCold(dir, { out: prg });
  if (!r.ok) throw new Error(r.raw);
}, 120_000);

const session = (assume?: Assumption[]) => new Session(prg, { assume }).start();

function callUs(step: string, assume?: Assumption[]) {
  const s = session(assume);
  const t0 = s.sim.clock;
  s.run(step);
  expect(s.sim.crash).toBeNull();
  return s.sim.clock - t0;
}

test("--assume parses Fn=TIME lists and rejects bad ones", () => {
  expect(parseAssumptions("A.b=1ms, C=0")).toEqual([{ fn: "A.b", us: 1000 }, { fn: "C", us: 0 }]);
  expect(parseAssumptions({ "A.b": "0.5ms" })).toEqual([{ fn: "A.b", us: 500 }]);
  for (const bad of ["A.b", "A.b=-1ms", "A.b=soon", "A=1ms,A=2ms", ""]) expect(() => parseAssumptions(bad)).toThrow();
});

describe("an assumed function", () => {
  test("costs exactly its fixed time per call, whatever work it does", () => {
    const real = callUs("call view.logic 5000");
    const big = callUs("call view.logic 5000", [{ fn: "AssumeView.logic", us: 2000 }]);
    const small = callUs("call view.logic 10", [{ fn: "AssumeView.logic", us: 2000 }]);
    const free = callUs("call view.logic 5000", [{ fn: "AssumeView.logic", us: 0 }]);
    expect(real).toBeGreaterThan(10_000);
    expect(big).toBeCloseTo(small, 6);
    expect(big - free).toBeCloseTo(2000, 6);
  });

  test("charges once for the outermost call when it recurses or calls other assumed functions", () => {
    const rec = (us: number) => callUs("call view.rec 40", [{ fn: "AssumeView.rec", us }]);
    expect(rec(1000) - rec(0)).toBeCloseTo(1000, 6);
    const all = [{ fn: "AssumeView.outer", us: 1000 }, { fn: "AssumeView.inner", us: 1000 }, { fn: "AssumeView.logic", us: 1000 }];
    expect(callUs("call view.outer", all)).toBeCloseTo(1000, 6);
    const s = session(all);
    s.run("call view.outer");
    expect(s.sim.assumptions()).toEqual([
      { fn: "AssumeView.outer", us: 1000, calls: 1, nested: 0 },
      { fn: "AssumeView.inner", us: 1000, calls: 0, nested: 2 },
      { fn: "AssumeView.logic", us: 1000, calls: 0, nested: 2 },
    ]);
  });

  test("still charges its fixed time when an exception leaves it", () => {
    const boom = (us: number) => callUs("call view.catcher", [{ fn: "AssumeView.boom", us }]);
    expect(boom(1000) - boom(0)).toBeCloseTo(1000, 6);
  });

  test("still runs: the app logs and draws the same", () => {
    const plain = session();
    const assumed = session([{ fn: "AssumeView.logic", us: 100 }]);
    for (const s of [plain, assumed]) s.run("set view.work 3000; frames 20");
    expect(assumed.sim.log.map((l) => l.text)).toEqual(plain.sim.log.map((l) => l.text));
    expect(assumed.sim.screenshot().px).toEqual(plain.sim.screenshot().px);
    expect(assumed.sim.clock).toBeLessThan(plain.sim.clock);
  });

  test("lets frames fall to the frame floor when it was the bottleneck", () => {
    const plain = session();
    const assumed = session([{ fn: "AssumeView.logic", us: 0 }]);
    for (const s of [plain, assumed]) s.run("set view.work 3000; frames 20");
    const floor = plain.sim.cost("frameMin");
    const frames = (s: Session) => s.sim.frames.slice(-15).map((f) => f.us);
    expect(Math.min(...frames(plain))).toBeGreaterThan(floor);
    for (const us of frames(assumed)) expect(us).toBeCloseTo(floor, 6);
  });
});

test("every timing output says it is hypothetical", () => {
  const folder = mkdtempSync(join(tmpdir(), "mj-assume-"));
  try {
    const trace = new FrameTrace(2);
    const s = new Session(prg, { frameTrace: trace, assume: [{ fn: "AssumeView.logic", us: 500 }, { fn: "AssumeView.rec", us: 1 }] }).start();
    const report = captureProfile(s, { script: "set view.work 3000", frames: 4 })("fn");
    expect(report.assumed?.map((a) => [a.fn, a.calls])).toEqual([["AssumeView.logic", 4], ["AssumeView.rec", 0]]);
    expect(report.rows.find((r) => r.key === "assumed AssumeView.logic")?.totalMs).toBeCloseTo(0.5, 9);
    expect(report.rows.some((r) => r.key === "AssumeView.logic")).toBe(false);
    expect(s.sim.perf().assumed?.[0]?.fn).toBe("AssumeView.logic");
    const file = join(folder, "t.json");
    expect(trace.write(file, s.sim.profile, s.sim.assumptions()).assumed?.length).toBe(2);
    const json = JSON.parse(readFileSync(file, "utf8")) as { metadata: { assumed: Assumption[] }; traceEvents: { name: string; args?: { name?: string } }[] };
    expect(json.metadata.assumed.map((a) => a.fn)).toEqual(["AssumeView.logic", "AssumeView.rec"]);
    expect(json.traceEvents.find((e) => e.name === "process_name")?.args?.name).toContain("hypothetical");

    const cli = Bun.spawnSync(["bun", join(ROOT, "src", "cli.ts"), "perf", prg, "frames 3", "--quiet", "--assume", "AssumeView.logic=1ms", "--assume", "AssumeView.rec=0"]);
    expect(cli.exitCode).toBe(0);
    expect(cli.stdout.toString()).toContain("hypothetical: AssumeView.logic = 1 ms a call (");
    expect(cli.stdout.toString()).toContain("AssumeView.rec = 0 ms a call (never called, so it changed nothing)");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("an unknown name fails and lists near names; every name prof prints is accepted", () => {
  expect(() => session([{ fn: "AssumeView.logik", us: 0 }])).toThrow(/no function AssumeView\.logik.*AssumeView\.logic/);
  const report = captureProfile(session(), { script: "set view.work 10; call view.outer; call view.rec 3; call view.catcher; frames 2" })("fn");
  const keys = report.rows.map((r) => r.key).filter((k) => !k.startsWith("("));
  expect(keys.length).toBeGreaterThan(5);
  for (const fn of keys) expect(() => session([{ fn, us: 0 }])).not.toThrow();
});

describe("an assumed run never writes a baseline", () => {
  test("mj prof refuses a ratchet", () => {
    const folder = mkdtempSync(join(tmpdir(), "mj-assume-"));
    const file = join(folder, "ratchet.json");
    try {
      const r = Bun.spawnSync(["bun", join(ROOT, "src", "cli.ts"), "prof", prg, "--frames", "1", "--assume", "AssumeView.logic=0", "--ratchet", file, "--write-ratchet"]);
      expect(r.exitCode).toBe(1);
      expect(r.stderr.toString()).toContain("hypothetical");
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  test("mj perf-suite refuses --write and reports an assumed scenario without checking it", async () => {
    const folder = mkdtempSync(join(tmpdir(), "mj-assume-"));
    const suite = join(folder, "suite.json");
    try {
      writeFileSync(suite, JSON.stringify({ prg, baselines: "perf", scenarios: [{ name: "free-logic", script: "set view.work 3000", frames: 3, assume: { "AssumeView.logic": "0" } }] }));
      await expect(runSuite(suite, { write: true, jobs: 1 })).rejects.toThrow(/hypothetical/);
      expect(existsSync(join(folder, "perf"))).toBe(false);
      const checked = await runSuite(suite, { jobs: 1 });
      expect(checked.ok).toBe(true);
      expect(checked.results[0]?.status).toBe("assumed");
      expect(checked.results[0]?.profile?.assumed?.[0]).toMatchObject({ fn: "AssumeView.logic", us: 0, calls: 3 });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
