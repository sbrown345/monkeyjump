import { beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Session } from "../src/session.ts";
import { detectFindings, type Finding, type FindingKind } from "../src/sim/findings.ts";
import { FrameTrace } from "../src/sim/frame-trace.ts";
import { PerfTrace } from "../src/sim/perf-trace.ts";
import { sharedPrg } from "./fixtures.ts";

let prg = "";
beforeAll(() => { prg = sharedPrg("fixtures/findings"); });

function run(script: string, opts: { perfTrace?: PerfTrace; frameTrace?: FrameTrace } = { perfTrace: new PerfTrace() }) {
  const s = new Session(prg, opts);
  s.start();
  s.run(script);
  return s;
}

function findings(script: string): Finding[] {
  const s = run(script);
  return detectFindings(s.sim.perfTrace!.view({ run: s.sim.traceRun }), s.sim.profile);
}

const CASES: { kind: FindingKind; fires: string; quiet: string; check: (f: Finding) => void }[] = [
  {
    kind: "unchangedFrames", fires: "wait 1s", quiet: "set view.animate true; wait 1s",
    check: (f) => {
      expect(f.where).toMatch(/^requestUpdate at .*Findings\.mc:\d+$/);
      expect(f.count).toBeGreaterThan(15);
      expect(f.msPerFrame).toBeGreaterThan(20);
    },
  },
  {
    kind: "droppedTicks", fires: "set view.spin 10000; wait 2s", quiet: "wait 1s",
    check: (f) => {
      expect(f.where).toMatch(/Findings\.mc:\d+ tick$/);
      expect(f.count).toBeGreaterThan(5);
    },
  },
  {
    kind: "inputLatency", fires: "set view.spin 10000; wait 500ms; press enter; wait 500ms", quiet: "set view.animate true; wait 500ms; press enter; wait 500ms",
    check: (f) => {
      expect(f.stats!.deliveredMaxMs).toBeGreaterThan(22);
      expect(f.stats!.shownMaxMs).toBeGreaterThan(f.stats!.deliveredMaxMs!);
    },
  },
  {
    kind: "redrawnBuffers", fires: "set view.animate true; set view.buffer 1; wait 1s", quiet: "set view.animate true; set view.buffer 2; wait 1s",
    check: (f) => {
      expect(f.where).toMatch(/Findings\.mc:\d+$/);
      expect(f.detail).toContain("64x64 buffer");
      expect(f.count).toBeGreaterThan(15);
      expect(f.msPerFrame).toBeGreaterThan(0);
    },
  },
  {
    kind: "repeatedText", fires: "set view.animate true; set view.label true; set view.spin 10000; wait 2s", quiet: "set view.animate true; set view.label true; wait 2s",
    check: (f) => {
      expect(f.detail).toContain('"Score 99"');
      expect(f.count).toBeGreaterThan(10);
      expect(f.msPerFrame).toBeGreaterThan(0.5);
    },
  },
  {
    kind: "watchdogHeadroom", fires: "set view.animate true; set view.spin 15000; wait 500ms", quiet: "set view.animate true; set view.spin 10000; wait 500ms",
    check: (f) => {
      expect(f.where).toMatch(/^onUpdate at /);
      expect(f.detail).toMatch(/\d+% of the 240000/);
    },
  },
  {
    kind: "gpuBound", fires: "set view.animate true; set view.picture 1; wait 1s", quiet: "set view.animate true; set view.picture 3; wait 1s",
    check: (f) => {
      expect(f.where).toMatch(/Findings\.mc:\d+$/);
      expect(f.detail).toContain("longest on drawScaledBitmap at");
      expect(f.msPerFrame).toBeGreaterThan(10);
    },
  },
  {
    kind: "gpuStalls", fires: "set view.animate true; set view.spin 10000; set view.buffer 1; wait 1s", quiet: "set view.animate true; set view.buffer 1; wait 1s",
    check: (f) => expect(f.detail).toStartWith("changing a buffer made the app wait"),
  },
  {
    kind: "smoothedBitmaps", fires: "set view.animate true; set view.picture 1; wait 1s", quiet: "set view.animate true; set view.spin 10000; set view.picture 3; wait 1s",
    check: (f) => expect(f.msPerFrame).toBeGreaterThan(5),
  },
  {
    kind: "uncopiedResources", fires: "set view.animate true; set view.spin 10000; set view.picture 2; wait 1s", quiet: "set view.animate true; set view.picture 2; wait 1s",
    check: (f) => expect(f.msPerFrame).toBeGreaterThan(1),
  },
  {
    kind: "offScreenDraws", fires: "set view.animate true; set view.spin 10000; set view.picture 4; wait 1s", quiet: "set view.animate true; set view.spin 10000; set view.picture 5; wait 1s",
    check: (f) => expect(f.msPerFrame).toBeGreaterThan(0.3),
  },
];

for (const c of CASES) {
  test(`${c.kind} fires on "${c.fires}"`, () => {
    const found = findings(c.fires).filter((f) => f.kind === c.kind);
    expect(found.length).toBe(1);
    c.check(found[0]!);
  });
  test(`${c.kind} stays quiet on "${c.quiet}"`, () => {
    expect(findings(c.quiet).filter((f) => f.kind === c.kind)).toEqual([]);
  });
}

test("recording findings changes nothing the app or the watch time sees", () => {
  const script = "set view.buffer 1; set view.label true; set view.spin 2000; wait 500ms; press enter; wait 500ms";
  const plain = run(script, {});
  const traced = run(script, { frameTrace: new FrameTrace(4) });
  expect(traced.sim.clock).toBe(plain.sim.clock);
  expect(traced.sim.frames).toEqual(plain.sim.frames);
  expect(traced.sim.screenshot().px).toEqual(plain.sim.screenshot().px);
});

test("a trace marks each dropped tick on the callbacks lane", () => {
  const folder = mkdtempSync(join(tmpdir(), "mj-findings-"));
  try {
    const trace = new FrameTrace(2);
    const s = run("set view.spin 10000; wait 1s", { frameTrace: trace });
    trace.write(join(folder, "t.json"), s.sim.profile);
    const { traceEvents } = JSON.parse(readFileSync(join(folder, "t.json"), "utf8")) as { traceEvents: { ph: string; name: string; tid: number; args?: { missed?: number } }[] };
    const drops = traceEvents.filter((e) => e.ph === "i" && e.name.startsWith("dropped "));
    expect(drops.length).toBeGreaterThan(0);
    expect(drops.every((e) => e.tid === 4 && /Findings\.mc:\d+ tick$/.test(e.name))).toBe(true);
    expect(drops.reduce((n, e) => n + e.args!.missed!, 0)).toBe(s.sim.perfTrace!.drops.reduce((n, d) => n + d.missed, 0));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("the perf step reports findings over every frame since launch, only for kinds that fired", () => {
  const out = run("set view.spin 10000; wait 1s").run("perf 5")[0]!.output as { frames: number; findings: { frames: number; found: Finding[] } };
  expect(out.frames).toBe(5);
  expect(out.findings.frames).toBeGreaterThan(5);
  expect(out.findings.found.map((f) => f.kind)).toEqual(["unchangedFrames", "droppedTicks"]);
  expect((run("wait 1s", {}).run("perf")[0]!.output as { findings?: unknown }).findings).toBeUndefined();
});

test("draws whose function --assume prices have nothing to save", () => {
  const s = new Session(prg, { perfTrace: new PerfTrace(), assume: [{ fn: "FindingsView.drawPictures", us: 0 }] }).start();
  s.run("set view.animate true; set view.picture 1; set view.spin 10000; wait 1s");
  const found = detectFindings(s.sim.perfTrace!.view({ run: s.sim.traceRun }), s.sim.profile).map((f) => f.kind);
  expect(found).not.toContain("smoothedBitmaps");
  expect(found).not.toContain("gpuBound");
});

test("two calls on a line count as one frame", () => {
  const s = run("set view.animate true; set view.picture 1; wait 1s"), view = s.sim.perfTrace!.view(), three = new Set(view.frames.slice(-3).map((f) => f.n));
  const draws = view.draws.filter((d) => three.has(d.frame) && d.smoothed.count), smoothed = (v: typeof draws) => detectFindings({ ...view, draws: v }, s.sim.profile).filter((f) => f.kind === "smoothedBitmaps");
  expect(smoothed([...draws, ...draws])).toEqual([]);
  const [once] = smoothed(view.draws), [twice] = smoothed([...view.draws, ...view.draws]);
  expect(twice!.msPerFrame!).toBeCloseTo(once!.msPerFrame! * 2, 1);
});

test("a trace that keeps some frames stays small when timers run and nothing draws", () => {
  const trace = new PerfTrace(10);
  for (let i = 0; i < 10_000; i++) { trace.callback(0, "tick", i, 1, 1); trace.dropped(0, i, "tick", 1); trace.input(0, "enter", i, i); }
  for (const kept of [trace.callbacks, trace.drops, trace.inputs]) expect(kept.length).toBeLessThan(200);
  expect(trace.callbacks.at(-1)!.startUs).toBe(9999);
});
