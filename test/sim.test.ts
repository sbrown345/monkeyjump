// End-to-end tests. Fixtures are compiled with the installed Connect IQ SDK
// on first run (needs monkeyc + java).

import { beforeAll, describe, expect, test } from "bun:test";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { newApp } from "../src/app/new.ts";
import { buildAsync, buildCold } from "../src/build/build.ts";
import { decodePNG, Canvas } from "../src/gfx/canvas.ts";
import { BLEND, blit, Raster, type Paint } from "../src/gfx/raster.ts";
import { lint } from "../src/lint/lint.ts";
import { enrichPrg } from "../src/prg/debugxml.ts";
import { parsePrg } from "../src/prg/reader.ts";
import { speedPlan } from "../src/lab/speed.ts";
import { Session } from "../src/session.ts";
import { stringResource } from "../src/sim/resources.ts";
import { Recorder } from "../src/sim/record.ts";
import { FrameTrace, type DrawDetails } from "../src/sim/frame-trace.ts";
import { PerfTrace } from "../src/sim/perf-trace.ts";
import { decodeWav, mixSoundtrack, type Pcm } from "../src/sim/sound.ts";
import { ciqHome, DEFAULT_DEVICE, GET_FONTS, installedDevices, loadProfile, MEASURED_DEVICE, MISSING_FONT, timingsFrom, type Cost } from "../src/sim/profile.ts";
import { unpackApp } from "../src/web/bundle.ts";
import { DcState } from "../src/toybox/graphics.ts";
import { sprintf } from "../src/toybox/lang.ts";
import { opClass } from "../src/sim/op-class.ts";
import { BENCHES } from "../src/lab/benches.ts";
import { benchSources, genProbeSource, probeBuildId } from "../src/probe/gen.ts";
import { mustFinish } from "../src/tools/probe.ts";
import { probeSuite } from "../src/probe/suites.ts";
import { codeRows } from "../src/sim/prof.ts";
import { captureProfile, readProfile } from "../src/tools/prof.ts";
import { OP, OP_GETFIELDK_PRIM, VM } from "../src/vm/vm.ts";
import { type Fn, MDict, MFloat, MMethod, MObj, type Value } from "../src/vm/values.ts";
import { sharedPrg, type SharedApp } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..");
const fx = (name: string) => join(ROOT, "fixtures", name);
const prgOf = (name: string) => sharedPrg((name.includes("/") ? name : `fixtures/${name}`) as SharedApp);

beforeAll(() => {
  for (const fixture of ["basic", "hazards", "semantics"]) prgOf(fixture);
});

test("frame trace times every eligible frame and keeps call and draw spans for the slowest", () => {
  const folder = mkdtempSync(join(tmpdir(), "mj-frame-trace-"));
  try {
    const trace = new FrameTrace(2, 200_000);
    const recorded = new Session(prgOf("basic"), { frameTrace: trace });
    const plain = new Session(prgOf("basic"));
    for (const session of [recorded, plain]) {
      session.start();
      session.run("wait 500ms; press enter; wait 500ms");
    }
    expect(recorded.sim.frames).toEqual(plain.sim.frames);
    expect(recorded.sim.clock).toBe(plain.sim.clock);
    expect(recorded.sim.log).toEqual(plain.sim.log);
    expect(recorded.sim.screenshot().px).toEqual(plain.sim.screenshot().px);

    const file = join(folder, "trace.json");
    const written = trace.write(file, recorded.sim.profile);
    expect(written.kept).toBe(2);
    const events: { traceEvents: { name: string; ph: string; tid: number; ts: number; dur: number; cat?: string;
      args?: { draws?: Record<string, number>; pixels?: number; target?: string; costKeys?: string[]; workUs?: number; presentUs?: number; floorWaitUs?: number; bound?: string } }[] } =
      JSON.parse(readFileSync(file, "utf8"));
    const spans = events.traceEvents.filter((e) => e.ph === "X");
    const frames = spans.filter((e) => e.tid === 0 && e.name.startsWith("Frame "));
    const eligible = recorded.sim.frames.filter((f) => f.startUs >= 200_000);
    expect(frames.map((f) => [f.name, f.ts, f.dur])).toEqual(eligible.map((f) => [`Frame ${f.n}`, f.startUs, f.us]));
    for (const f of frames) {
      expect(f.args!.workUs! + f.args!.presentUs! + f.args!.floorWaitUs!).toBe(f.dur);
      expect(f.args!.bound).toBe(f.args!.floorWaitUs! > 0 ? "floor" : "work");
    }
    const expected = eligible.slice().sort((a, b) => b.us - a.us || a.n - b.n).slice(0, 2).sort((a, b) => a.startUs - b.startUs);
    const within = (e: { ts: number; dur: number }, frame: { ts: number; dur: number }) => e.ts >= frame.ts && e.ts + e.dur <= frame.ts + frame.dur;
    const withCalls = frames.filter((frame) => spans.some((e) => e.tid === 1 && within(e, frame)));
    expect(withCalls.map((f) => f.name)).toEqual(expected.map((f) => `Frame ${f.n}`));
    for (const frame of withCalls) {
      const inside = spans.filter((e) => within(e, frame));
      expect(inside.some((e) => e.tid === 1 && e.name.endsWith(".onUpdate"))).toBe(true);
      const lines = inside.filter((e) => e.tid === 2 && e.name === "Dc.drawLine");
      expect(lines.length).toBe(1);
      expect(lines[0]?.args?.target).toBe("screen");
      expect(lines[0]?.args?.pixels).toBeGreaterThan(0);
      expect(lines[0]?.args?.costKeys).toContain("Dc.drawLine");
      expect(["measured", "estimate"]).toContain(lines[0]!.cat!);
      expect(frame.args?.draws?.["Dc.drawLine"]).toBe(lines.length);
    }
    expect(written.pngs.map((p) => p.split("/").pop())).toEqual(expected.map((f) => `${f.n}.png`));
    expect(decodePNG(new Uint8Array(readFileSync(written.pngs[0]!))).w).toBe(recorded.sim.profile.width);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("the trace locates scaled images in screen space", () => {
  const folder = mkdtempSync(join(tmpdir(), "mj-scaled-"));
  try {
    const trace = new FrameTrace(4);
    const game = new Session(prgOf("aa"), { frameTrace: trace }).start();
    game.run("wait 200ms");
    const file = join(folder, "trace.json");
    trace.write(file, game.sim.profile);
    const events: { name: string; args?: DrawDetails }[] = JSON.parse(readFileSync(file, "utf8")).traceEvents;
    const draw = events.find(e => e.name === "Dc.drawScaledBitmap" && e.args?.destination?.x === 260)?.args;
    expect(draw?.destination).toEqual({ x: 260, y: 40 });
    expect(draw?.transform).toEqual([40 / draw!.source!.width, 0, 0, 0, 40 / draw!.source!.height, 0]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("a trace is Chrome trace JSON: typed events, time order per track, flows, a filmstrip, and the same bytes on a rerun", () => {
  const folder = mkdtempSync(join(tmpdir(), "mj-frame-trace-"));
  try {
    const traceOnce = (name: string) => {
      const trace = new FrameTrace(4);
      const s = new Session(prgOf("basic"), { frameTrace: trace });
      s.start();
      s.run("wait 300ms; press enter; wait 300ms");
      trace.write(join(folder, name), s.sim.profile);
      return readFileSync(join(folder, name), "utf8");
    };
    const text = traceOnce("a.json");
    expect(traceOnce("b.json")).toBe(text);
    const { traceEvents } = JSON.parse(text) as { traceEvents: { ph: string; name: string; pid: number; tid: number; ts?: number; dur?: number; id?: number | string; args?: { snapshot?: string } }[] };
    expect(Array.isArray(traceEvents)).toBe(true);
    const last = new Map<string, number>();
    for (const e of traceEvents) {
      expect(["M", "X", "i", "s", "t", "f", "O"]).toContain(e.ph);
      expect(typeof e.name).toBe("string");
      if (e.ph === "M") continue;
      expect(Number.isFinite(e.ts)).toBe(true);
      if (e.ph === "X") expect(e.dur!).toBeGreaterThanOrEqual(0);
      const track = `${e.pid}:${e.tid}`;
      expect(e.ts!).toBeGreaterThanOrEqual(last.get(track) ?? -Infinity);
      last.set(track, e.ts!);
    }
    const names = new Set(traceEvents.map((e) => e.name));
    for (const n of ["pressed: press enter", "delivered: press enter", "pressed: release enter", "work", "present"]) expect(names).toContain(n);
    const flows = traceEvents.filter((e) => e.ph === "s" || e.ph === "f");
    for (const name of ["input", "requestUpdate"]) {
      const starts = flows.filter((e) => e.ph === "s" && e.name === name).map((e) => e.id);
      expect(starts.length).toBeGreaterThan(0);
      expect(flows.filter((e) => e.ph === "f" && e.name === name).map((e) => e.id).every((id) => starts.includes(id))).toBe(true);
    }
    const shots = traceEvents.filter((e) => e.name === "Screenshot");
    expect(shots.length).toBeGreaterThan(0);
    const shot = decodePNG(new Uint8Array(Buffer.from(shots[0]!.args!.snapshot!, "base64")));
    expect(shot.w).toBe(loadProfile(DEFAULT_DEVICE).width >> 1);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("a trace attached to a running session starts at the step it was attached before", () => {
  const folder = mkdtempSync(join(tmpdir(), "mj-frame-trace-"));
  try {
    const s = new Session(prgOf("basic"), { perfTrace: new PerfTrace() });
    s.start();
    s.run("wait 500ms");
    const from = s.sim.clock;
    const trace = new FrameTrace(3, from, s.sim.perfTrace);
    s.trace(trace);
    s.run("press enter; wait 300ms");
    s.trace(undefined);
    const written = trace.write(join(folder, "t.json"), s.sim.profile);
    const timed = s.sim.frames.filter((f) => f.startUs >= from);
    expect(timed.length).toBeLessThan(s.sim.frames.length);
    expect(written.frames).toBe(timed.length);
    expect(written.kept).toBe(3);
    expect(s.sim.frameTrace).toBeUndefined();
    expect(s.sim.perfTrace!.frames.length).toBe(s.sim.frames.length);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

describe("mj prof", () => {
  test("prices every loop iteration and attributes reentrant native work to its call instruction", () => {
    const sim = new Session(prgOf("basic")).sim;
    const setup = [OP.RESERVE, 1, OP.PUSHINT8, 3, OP.SETLOCAL, 2];
    const loop = [
      OP.GETLOCAL, 1, OP.CALLSELF0, OP.POP,
      OP.GETLOCAL, 2, OP.PUSHINT8, 1, OP.SUB, OP.DUP, 0, OP.SETLOCAL, 2,
      OP.IFTRUE, 0xff, 0xf0,
    ];
    const body = [...setup, ...loop, OP.RETURN];
    const childPc = body.length;
    const prg = {
      ...sim.prg,
      code: Uint8Array.from([...body, OP.PUSHINT0, OP.RETURN]),
      lines: [
        { pc: 0, file: "loop.mc", line: 1, symbol: "loop" },
        { pc: setup.length + 3, file: "loop.mc", line: 2, symbol: "loop" },
        { pc: childPc, file: "loop.mc", line: 3, symbol: "child" },
      ],
    };
    sim.prg = prg;
    sim.vm = new VM(prg);
    sim.vm.host = sim;
    const measured = sim.startCodeProfile();
    let calls = 0;
    const native = new MMethod({
      name: "native",
      owner: null,
      pc: -1,
      native: () => {
        sim.vm.call({ name: "child", owner: null, pc: childPc }, null, []);
        sim.charge("test.native", 100);
        if (++calls === 1) sim.setPlaying({ id: 1, startedAt: sim.clock, lenUs: 5e6, fromMs: 0 });
        return null;
      },
    }, null);
    sim.callback("test", () => sim.vm.call({ name: "loop", owner: null, pc: 0 }, null, [native]));
    expect(sim.crash).toBeNull();
    expect(calls).toBe(3);
    const us = (...ops: number[]) => ops.reduce((sum, op) => sum + sim.cost(`op.${opClass(op)}`), 0);
    const scale = Number(sim.profile.facts?.musicSlowdown);
    const childUs = us(OP.PUSHINT0, OP.RETURN);
    const before = us(OP.RESERVE, OP.PUSHINT8, OP.SETLOCAL, OP.GETLOCAL, OP.CALLSELF0) + childUs;
    const unscaled = us(OP.RESERVE, OP.PUSHINT8, OP.SETLOCAL, OP.RETURN) + 3 * (
      us(OP.GETLOCAL, OP.CALLSELF0, OP.POP, OP.GETLOCAL, OP.PUSHINT8, OP.SUB, OP.DUP, OP.SETLOCAL, OP.IFTRUE) + childUs
    );
    const expectedBytecode = before + (unscaled - before) * scale + sim.cost("op.callArg");
    const nativeScale = Number(sim.profile.facts?.playSlowdownDraw ?? scale);
    const expectedNative = 100 * (1 + 2 * nativeScale);
    for (const by of ["fn", "line", "op"] as const) {
      const rows = codeRows(prg, measured, by, 1000);
      expect(rows.reduce((n, r) => n + r.bytecodeMs, 0)).toBeCloseTo(expectedBytecode / 1000, 10);
      expect(rows.reduce((n, r) => n + r.nativeMs, 0)).toBeCloseTo(expectedNative / 1000, 10);
    }
    expect(sim.clock).toBeCloseTo(expectedBytecode + expectedNative, 10);
    expect(codeRows(prg, measured, "line", 1000).filter((r) => r.nativeMs > 0).map((r) => r.key)).toEqual(["loop.mc:1 loop"]);
    expect(codeRows(prg, measured, "op", 1000).filter((r) => r.nativeMs > 0).map((r) => r.key)).toEqual(["callself0"]);
  });

  test("uses the simulator's primitive lookup prices and splits drawing costs by source line", () => {
    const s = new Session(prgOf("basic")).start();
    const h0 = s.sim.vm.opHist.slice();
    const dynamic = () => [...s.sim.profNative].filter(([key]) => key.startsWith("op.")).reduce((sum, [, cost]) => sum + cost.us, 0);
    const dynamic0 = dynamic();
    const summarize = captureProfile(s, { script: "call app.selfTest; frames 1" });
    const report = summarize("line");
    const h = s.sim.vm.opHist;
    expect(h[OP_GETFIELDK_PRIM]!).toBeGreaterThan(h0[OP_GETFIELDK_PRIM]!);
    const opUs = h.reduce((sum, hits, op) => sum + (hits - h0[op]!) * s.sim.cost(`op.${opClass(op)}`), 0);
    expect(report.totals.bytecodeMs).toBeCloseTo((opUs + dynamic() - dynamic0) / 1000, 10);
    const src = readFileSync(join(fx("basic"), "source", "BasicApp.mc"), "utf8");
    const clearLine = src.split("\n").findIndex((line) => line.includes("dc.clear()")) + 1;
    const clear = report.rows.find(({ key }) => key.endsWith(`BasicApp.mc:${clearLine} BasicView.onUpdate`));
    expect(clear?.nativeMs).toBeCloseTo(s.sim.profile.costs["Dc.clear"]!.us / 1000, 5);
    const frame = s.sim.frames[0]!;
    const frameCosts = Object.entries(frame.nativeUs).filter(([key]) => key !== "framePresent" && key !== "Gpu.afterUpdate").reduce((sum, [, us]) => sum + us, frame.bytecodeUs);
    const draw = summarize("fn").rows.find(({ key }) => key === "BasicView.onUpdate")!;
    expect(draw.totalMs).toBeCloseTo((frameCosts - s.sim.cost("op.callArg")) / 1000, 10);
  });

  test("perf --budget exits 1 when frame p95 is over it", () => {
    const perf = (...args: string[]) => Bun.spawnSync(["bun", join(ROOT, "src", "cli.ts"), "perf", prgOf("basic"), "frames 5", "--json", ...args]);
    const p95 = (JSON.parse(perf().stdout.toString()) as { perf: { frameMs: { p95: number } } }).perf.frameMs.p95;
    expect(p95).toBeGreaterThan(0);
    const within = perf("--budget", String(p95));
    expect(within.exitCode).toBe(0);
    expect(JSON.parse(within.stdout.toString()).budget).toEqual({ ms: p95, p95, ok: true });
    const over = perf("--budget", String(p95 / 2));
    expect(over.exitCode).toBe(1);
    expect(JSON.parse(over.stdout.toString()).budget.ok).toBe(false);
    expect(perf("--budget", "0").exitCode).not.toBe(0);
  });

  test("writes a complete function baseline, passes identical runs and fails on new or slower functions", () => {
    const dir = mkdtempSync(join(tmpdir(), "mj-prof-"));
    const file = join(dir, "baseline.json");
    const run = (...args: string[]) => Bun.spawnSync(["bun", join(ROOT, "src", "cli.ts"), "prof", prgOf("basic"), ...args]);
    try {
      const written = run("--frames", "1", "--by", "line", "--ratchet", file, "--write-ratchet");
      expect(written.exitCode).toBe(0);
      const base = readProfile(file, "fn");
      expect(base.rows.some(({ key }) => key === "BasicView.onUpdate")).toBe(true);

      const same = run("--frames", "1", "--ratchet", file, "--compare", file, "--json", "--top", "1");
      expect(same.exitCode).toBe(0);
      expect(same.stdout.toString()).toContain('"totalMs": 0');
      expect(run("--frames", "1", "--ratchet", file, "--compare", file, "--json", "--top", "1").stdout.toString()).toBe(same.stdout.toString());
      const newFunction = run("press enter; frames 1", "--ratchet", file);
      expect(newFunction.exitCode).toBe(1);
      expect(newFunction.stdout.toString()).toMatch(/BasicDelegate\.onKey.*new function/);

      expect(run("press enter; frames 1", "--top", "1", "--no-log-file", "--ratchet", file, "--write-ratchet").exitCode).toBe(0);
      expect(readProfile(file, "fn").rows.length).toBeGreaterThan(1);
      const slower = run("press enter; frames 1", "--ratchet", file);
      expect(slower.exitCode).toBe(1);
      expect(slower.stdout.toString()).toMatch(/BasicDelegate\.onKey.*was /);
      expect(run("press enter; frames 1", "--ratchet", file, "--tolerance-ms", "10").exitCode).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("mj test (unit tests)", () => {
  // Verdicts as Garmin's runner (monkeydo -t) gives them for this fixture:
  // FAILED (passed=2, failed=1, errors=4).
  test("runs (:test) functions with Garmin's verdicts", async () => {
    const { runUnitTests } = await import("../src/tools/test.ts");
    const r = await runUnitTests(fx("unittests"));
    expect(r.setupError).toBeUndefined();
    expect(Object.fromEntries(r.results.map((t) => [t.name, t.status]))).toEqual({
      testPass: "PASS",
      testAssertEqualFails: "ERROR",
      testAssertMessageFails: "ERROR",
      testReturnsFalse: "FAIL",
      testCrashes: "ERROR",
      testTypesDiffer: "ERROR",
      testAppInitRan: "PASS",
    });
    expect([r.passed, r.failed, r.errors]).toEqual([2, 1, 4]);
    expect(r.results.find((t) => t.name === "testAssertMessageFails")!.detail).toBe("ASSERTION FAILED: one is not more than two");
    // Logger lines carry the watch clock (10:00 at launch), not the Mac's, so reruns print the same.
    expect(r.results.find((t) => t.name === "testPass")!.log).toContain("DEBUG (10:00): adding");
  });

  const onWatches = (run: (list: (...ids: string[]) => void, mj: (...args: string[]) => { code: number; out: string; err: string }) => void, extra = "") => () => {
    const dir = mkdtempSync(join(tmpdir(), "mj-all-watches-")), app = join(dir, "app");
    try {
      cpSync(fx("unittests"), app, { recursive: true, filter: (p) => !/bin$/.test(p) });
      writeFileSync(join(app, "source", "Wide.mc"), "import Toybox.Lang;\nimport Toybox.System;\nimport Toybox.Test;\n(:test) function testWide(logger as Logger) as Boolean { return System.getDeviceSettings().screenWidth > 300; }\n" + extra);
      const xml = readFileSync(join(app, "manifest.xml"), "utf8").replace(/minApiLevel="[^"]*"/, 'minApiLevel="3.1.0"');
      run((...ids) => writeFileSync(join(app, "manifest.xml"), xml.replace(/<iq:product id=[^>]*>/, ids.map((id) => `<iq:product id="${id}"/>`).join(""))), (...args) => {
        const r = Bun.spawnSync(["bun", join(ROOT, "src", "cli.ts"), "test", app, ...args]);
        return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  test("--device all tests every watch in the manifest", onWatches((list, mj) => {
    list("venu3s", "fenix7x");
    const both = mj("--device", "all", "--filter", "testWide|testPass", "--json");
    expect(both.code).toBe(1);
    const { watches } = JSON.parse(both.out) as { watches: { device: string; ok: boolean; results: { name: string; status: string }[] }[] };
    expect(watches.map((w) => [w.device, w.ok, w.results.map((t) => `${t.name} ${t.status}`).sort()])).toEqual([
      ["venu3s", true, ["testPass PASS", "testWide PASS"]],
      ["fenix7x", false, ["testPass PASS", "testWide FAIL"]],
    ]);
  }));

  test("a test's share of the watchdog is of its own watch's limit", onWatches((list, mj) => {
    const small = installedDevices().find((id) => loadProfile(id).watchdogCount < loadProfile(DEFAULT_DEVICE).watchdogCount && Number.parseInt(loadProfile(id).ciqVersion) >= 3)!;
    list(small, DEFAULT_DEVICE);
    const out = mj("--device", "all", "--filter", "testEndless").out + mj("--device", small, "--filter", "testEndless").out;
    expect([...out.matchAll(/\d+% of the watchdog/g)].map(String)).toEqual(Array(3).fill("100% of the watchdog"));
  }, "(:test) function testEndless(logger as Logger) as Boolean { while (true) {} return true; }\n"));

  test("--device takes a list of watches", onWatches((list, mj) => {
    list("venu3s", "fenix7x");
    expect(mj("--device", "venu3s,fenix7x", "--filter", "testPass")).toMatchObject({ code: 0, out: expect.stringContaining("PASSED on 2 watches (passed=2, failed=0, not run=0)") });
  }));

  test("--device all names the watch a bug shows on and the watch it couldn't run", onWatches((list, mj) => {
    list("fenix7x", "nosuchwatch");
    const missing = mj("--device", "all", "--filter", "testWide");
    expect(missing.code).toBe(1);
    expect(missing.out).toContain("FAIL  testWide on fenix7x\n");
    expect(missing.out).toMatch(/^NOT RUN {2}nosuchwatch {2}no device files for "nosuchwatch"/m);
    expect(missing.out).toContain("FAILED on 2 watches (passed=0, failed=1, not run=1)");
    list("../Devices/venu3s");
    expect(mj("--device", "all")).toMatchObject({ code: 1, out: expect.stringContaining('no device files for "../Devices/venu3s"') });
    list();
    expect(mj("--device", "all")).toMatchObject({ code: 1, err: expect.stringContaining("lists no watches") });
  }));
});

describe("semantics fixture", () => {
  // Edge cases from the Connect IQ docs (substring/slice indices, toNumber
  // parsing, format, equals, sort, weak, exceptions from ByteArray, Storage,
  // AffineTransform, drawBitmap2, Selectable), checked against Garmin's
  // simulator output.
  test("matches Garmin's simulator line for line", () => {
    const s = new Session(prgOf("semantics"));
    s.start();
    s.sim.runFor(1000);
    const expected = readFileSync(join(fx("semantics"), "expected-garmin.txt"), "utf8").trim().split("\n");
    expect(s.sim.log.map((l) => l.text)).toEqual(expected);
    expect(s.sim.crash).toBeNull();
  });

  test("a field whose stored type mj doesn't know stops the app instead of reading as null", () => {
    const s = new Session(prgOf("semantics"));
    const long = [...s.sim.prg.classdefs.values()].flatMap((c) => c.fields).find((f) => s.sim.prg.symbols.get(f.sym) === "longFive")!;
    long.type = 13 as typeof long.type;
    s.start();
    expect(s.sim.crash?.detail).toContain("field type 13");
  });

  test("a throw from a call that ends its try range is still caught", () => {
    const s = new Session(prgOf("semantics"));
    const { code, exceptions } = s.sim.prg;
    let pushSym = -1;
    for (let pc = 0; pc < code.length - 9; pc++) if (code[pc] === OP.PUSHSYM && code[pc + 5] === OP.PUSHINT8 && code[pc + 7] === OP.CALL && s.sim.prg.symbols.get(new DataView(code.buffer, code.byteOffset).getUint32(pc + 1)) === "sym") pushSym = pc;
    const callEnd = pushSym + 9;
    const range = exceptions.find((e) => pushSym >= e.tryBegin && callEnd < e.tryEnd)!;
    expect(range).toBeDefined();
    range.tryEnd = callEnd;
    s.start();
    s.sim.runFor(1000);
    expect(s.sim.crash).toBeNull();
    expect(s.sim.log.map((l) => l.text)).toContain("storage.symKey = UnexpectedTypeException");
  });
});

describe("complications fixture", () => {
  test("a watch face's complications match Garmin's simulator line for line", () => {
    const s = new Session(prgOf("complications"));
    s.start();
    s.sim.runFor(1000);
    const expected = readFileSync(join(fx("complications"), "expected-garmin.txt"), "utf8").trim().split("\n");
    expect(s.sim.log.map((l) => l.text)).toEqual(expected);
    expect(s.sim.crash).toBeNull();
  });

  function profileTimes(s: Session) {
    const { vm } = s.sim, module = vm.nativeModule("Toybox.UserProfile");
    const profile = (module.members.get(vm.idOf("getProfile")) as Fn).native!(vm, module, []);
    const time = (field: string) => vm.getMember(profile, vm.idOf(field)) as MObj | null;
    const upcoming = ["upcomingSleepTime", "upcomingWakeTime"].map((field) => {
      const moment = time(field);
      return moment === null ? null : new Date(moment.nat.v * 1000).toISOString();
    });
    return { typical: [time("sleepTime")!.nat.v, time("wakeTime")!.nat.v], upcoming };
  }

  test("typical sleep and wake hours leave both upcoming times null in Garmin's simulator", () => {
    const s = new Session(prgOf("complications")).start();
    expect(profileTimes(s)).toEqual({ typical: [79200, 28800], upcoming: [null, null] });
    s.run("state profile.sleepTime 17:00; state profile.wakeTime 06:00");
    expect(profileTimes(s)).toEqual({ typical: [61200, 21600], upcoming: [null, null] });
    s.step("state profile.wakeTime 28800");
    expect(profileTimes(s)).toEqual({ typical: [61200, 28800], upcoming: [null, null] });
  });

  test("each scripted upcoming time can be set and cleared independently of typical hours", () => {
    const s = new Session(prgOf("complications")).start();
    s.run("state time 2026-03-28T21:00; state profile.upcomingSleepTime 00:00");
    expect(profileTimes(s)).toEqual({ typical: [79200, 28800], upcoming: ["2026-03-29T00:00:00.000Z", null] });
    s.run("state profile.upcomingWakeTime 21601; state profile.upcomingSleepTime none");
    expect(profileTimes(s)).toEqual({ typical: [79200, 28800], upcoming: [null, "2026-03-29T06:00:01.000Z"] });
    s.step("state profile.wakeTime 09:00");
    expect(profileTimes(s)).toEqual({ typical: [79200, 32400], upcoming: [null, "2026-03-29T06:00:01.000Z"] });
    s.step("state profile.upcomingWakeTime none");
    expect(profileTimes(s).upcoming).toEqual([null, null]);
  });

  test("profile clocks reject times outside a local day", () => {
    const s = new Session(prgOf("complications")).start();
    expect(() => s.step("state profile.upcomingSleepTime 23:60")).toThrow("HH:MM");
    expect(() => s.step("state profile.upcomingWakeTime 86400")).toThrow("seconds since midnight");
  });

  test("a relaunch checkpoint keeps one scheduled time, and older checkpoints always had both", () => {
    const s = new Session(prgOf("complications")).start();
    s.run("state time 2026-03-28T21:00; state profile.sleepTime 22:30; state profile.wakeTime 07:00; state profile.upcomingSleepTime 22:15; relaunch");
    const cp = structuredClone(s.checkpoint());
    s.step("state profile.upcomingWakeTime 06:30");
    s.restore(cp);
    expect(profileTimes(s).upcoming).toEqual(["2026-03-28T22:15:00.000Z", null]);
    delete cp.carried!.watch.scheduledTimes;
    s.restore(cp);
    expect(profileTimes(s).upcoming).toEqual(["2026-03-28T22:30:00.000Z", "2026-03-29T07:00:00.000Z"]);
  });

  test("scripted upcoming sleep and wake times follow the watch's local clock over a clock change", () => {
    const s = new Session(prgOf("complications")).start();
    s.step("state profile.upcomingSleepTime 22:30");
    s.step("state profile.upcomingWakeTime 07:00");
    s.step("state timezone Europe/London");
    s.step("state time 2026-03-28T21:00");
    expect(profileTimes(s).upcoming).toEqual(["2026-03-28T22:30:00.000Z", "2026-03-29T06:00:00.000Z"]);
    s.step("state time 2026-03-28T23:00");
    expect(profileTimes(s).upcoming).toEqual(["2026-03-29T21:30:00.000Z", "2026-03-29T06:00:00.000Z"]);
  });

  test("--state and the state step set the watch's state, and a subscribed complication hears of a change", () => {
    const s = new Session(prgOf("complications"), { watch: [["battery", "12.5"]] });
    s.start();
    s.sim.runFor(1000);
    const from = s.sim.log.length;
    for (const step of ["state location 51.5,-0.12", "state time 2026-03-29T00:59:50Z", "state steps 4321", "state complication.sleepScore 80", "state weather.temperature -3", "state gps on", "state heartRate 150", "state hourly.temperature 5", "state hourly.5.temperature 30", "state daily.1.highTemperature 40", "state daily.2.condition 3", "state profile.weight 82000", "state profile.sleepTime 23:15", "state heartRateZones 90,110,130,150,170,185", "state profile.vo2maxRunning 55", "state history.heartRate 150,140,120,100", "wait 200ms", "call view.report", "state weather off", "state history.heartRate none", "wait 15s", "call view.report"]) s.step(step);
    expect(s.sim.log.slice(from).map((l) => l.text)).toEqual([
      "clock = 0:59:50 off 0 dst 0",
      "info = 2026-3-29 0:59 today 29 0:0",
      "stats = 12.500000 false",
      "activity = 150 120.000000 51.50",
      "monitor = 4321 89",
      "weather = -3.000000 1",
      "forecast = 12 5.000000 30.000000 40.000000 3",
      "history = 140 150 120 24.000000",
      "profile = 82000 1990 83700 185",
      "cx = 13 4321 24201 Mar 29 80 -3.000000 1 72/61 55",
      "callbacks = 5",
      "clock = 2:0:5 off 3600 dst 3600",
      "info = 2026-3-29 2:0 today 29 0:0",
      "stats = 12.500000 false",
      "activity = 150 120.000000 51.50",
      "monitor = 4321 89",
      "weather = none",
      "forecast = none",
      "history = none 24.000000",
      "profile = 82000 1990 83700 185",
      "cx = 13 4321 24201 Mar 29 80 null null null 55",
      "callbacks = 5",
    ]);
    expect(() => s.step("state shoeSize 9")).toThrow(/unknown key "shoeSize"/);
    expect(() => s.step("state complication.golfHandicap 3")).toThrow(/no such complication/);
    expect(() => s.step("state daily.9.condition 3")).toThrow(/N from 0 to 4/);
    expect(() => s.step("state profile.shoeSize 9")).toThrow(/no field shoeSize/);
  });

  test("the state step edits a watch face's settings within its config table, and its delegate hears of it", () => {
    const s = new Session(prgOf("complications"));
    s.start();
    s.sim.runFor(1000);
    const from = s.sim.log.length;
    for (const step of ["call view.config", "state watchFace.styleId 1", "state watchFace.accentColor 0x00FF00", "state watchFace.complication.2 heartRate", "wait 100ms", "call view.config"]) s.step(step);
    expect(s.sim.log.slice(from).map((l) => l.text)).toEqual([
      "config = 0 3 null 16777215 2",
      "config.bad = Invalid style id.",
      "edited = 0 true",
      "edited = 2 true",
      "edited = 1 true",
      "config = 1 1 65280 16777215 18",
      "config.bad = Invalid style id.",
    ]);
    expect(() => s.step("state watchFace.styleId 7")).toThrow(/style/);
    expect(() => s.step("state watchFace.complicationColor 0x123456")).toThrow(/colou?r/);
  });

  test("subscribing to a complication the watch doesn't have throws, as asking for it does", () => {
    const s = new Session(prgOf("complications")).start();
    s.run("wait 1s");
    const from = s.sim.log.length, WHEELCHAIR_PUSHES = 40, STRESS = 22;
    s.run(`call view.subscribe ${WHEELCHAIR_PUSHES}; call view.subscribe ${STRESS}`);
    expect(s.sim.log.slice(from).map((l) => l.text)).toEqual(["sub.notFound = true", "sub = true"]);
  });

  test("a layer draws over the view where the layer has paint, and nowhere else", () => {
    const s = new Session(prgOf("complications"));
    s.start();
    s.sim.runFor(1000);
    const shot = s.sim.screenshot();
    expect((shot.get(110, 110) >>> 16) & 255).toBeGreaterThan(200);
    expect(shot.get(110, 110) & 255).toBeLessThan(50);
    expect(shot.get(145, 110) & 0xffffff).toBe(0);
    expect(shot.get(90, 110) & 0xffffff).toBe(0);
  });
});

describe("ANT between watches", () => {
  const lines = (s: Session) => s.sim.log.map((l) => l.text);
  const gameLines = (s: Session) => lines(s).filter((l) => !/^(open|sent|missed|radio event|heard id) /.test(l));

  test("a peer redraw changes the right side of the recording while the first watch is idle", async () => {
    const prg = prgOf("demos/tictactoe");
    const s = new Session(prg);
    s.addPeer(prg);
    const rec = new Recorder(s.sim).attach();
    s.start();
    s.run("wait 500ms");
    const before = s.groupScreenshot();
    const idle = s.sim.frameCount;
    s.run("2: press down; wait 500ms");
    rec.detach();
    expect(s.sim.frameCount).toBe(idle);
    expect(rec.frames).toHaveLength(2);
    expect(rec.frames[0]!.px).toEqual(before.px);
    const after = rec.frames[1]!;
    expect(after.px.some((v, i) => i % before.w > before.w / 2 && v !== before.px[i])).toBe(true);
    rec.startAt(after.atUs);
    const dir = mkdtempSync(join(tmpdir(), "mj-peer-"));
    try {
      const out = join(dir, "pair.png");
      await rec.write(out);
      const sheet = rec.writeSheet(join(dir, "sheet.png"));
      expect(sheet.frames).toBe(1);
      const frame = decodePNG(readFileSync(out));
      expect([frame.w, frame.h]).toEqual([before.w, before.h]);
      expect(frame.px).toEqual(s.groupScreenshot().px);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("two watches play tic-tac-toe over ANT, and the guest notices when the host leaves", () => {
    const prg = prgOf("demos/tictactoe");
    const s = new Session(prg);
    const guest = s.addPeer(prg);
    s.start();
    s.run("wait 500ms; press enter; 2: press down; wait 1s; tap 232 243; wait 600ms; 2: tap 163 174; wait 600ms; tap 301 174; wait 600ms; 2: tap 232 174; wait 600ms; tap 163 312; wait 600ms");
    expect(gameLines(s)).toEqual(["hosting", "O joined", "X takes 4", "O takes 0", "X takes 2", "O takes 1", "X takes 6, X wins"]);
    expect(gameLines(guest)).toEqual(["joining", "joined X", "O asks for 0", expect.stringMatching(/^on X's board after \d+ ms$/), "O asks for 1", expect.stringMatching(/^on X's board/)]);
    const shot = s.groupScreenshot();
    expect(shot.w).toBeGreaterThan(2 * s.sim.profile.width);
    s.run("press back; wait 3s");
    expect(s.sim.exited).toBe(true);
    expect(gameLines(guest).at(-1)).toBe("lost X, looking again");
    expect(guest.sim.crash).toBeNull();
  });

  test("releasing a channel twice leaves the others alone", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mj-ant-"));
    try {
      newApp(dir, { name: "Radio", devices: [DEFAULT_DEVICE] });
      for (const name of ["manifest.xml", "manifest-debug.xml"]) {
        const file = join(dir, name);
        writeFileSync(file, readFileSync(file, "utf8").replace("<iq:permissions/>", '<iq:permissions><iq:uses-permission id="Ant"/></iq:permissions>'));
      }
      writeFileSync(join(dir, "source", "RadioView.mc"), `import Toybox.Ant;
import Toybox.Lang;
import Toybox.WatchUi;
class RadioView extends WatchUi.View {
    var mMaster as Ant.GenericChannel;
    var mSpare as Ant.GenericChannel;
    var mSlave as Ant.GenericChannel;
    var mHeard as Number = 0;
    function initialize() {
        View.initialize();
        mMaster = new Ant.GenericChannel(method(:ignore), new Ant.ChannelAssignment(Ant.CHANNEL_TYPE_TX_NOT_RX, Ant.NETWORK_PUBLIC));
        mSpare = new Ant.GenericChannel(method(:ignore), new Ant.ChannelAssignment(Ant.CHANNEL_TYPE_RX_NOT_TX, Ant.NETWORK_PUBLIC));
        mSlave = new Ant.GenericChannel(method(:hear), new Ant.ChannelAssignment(Ant.CHANNEL_TYPE_RX_NOT_TX, Ant.NETWORK_PUBLIC));
    }
    function press() as Void {}
    function ignore(msg as Ant.Message) as Void {}
    function hear(msg as Ant.Message) as Void { mHeard += 1; }
    function release() as Void { mSpare.release(); }
    function open() as Void { mSlave.open(); mMaster.open(); }
}
`);
      const built = await buildAsync(dir, {});
      if (!built.ok) throw new Error(built.raw);
      const heard = (releases: number) => {
        const s = new Session(built.prg).start();
        s.run(`${"call view.release; ".repeat(releases)}call view.open; wait 1s`);
        return Number(s.step("inspect view.mHeard"));
      };
      const once = heard(1);
      expect(once).toBeGreaterThan(0);
      expect(heard(2)).toBe(once);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a step that would unlink one of two linked watches is refused, and both keep running together", () => {
    const prg = prgOf("fixtures/processes");
    for (const [setup, step] of [["wait 1s", "2: relaunch"], ["close", "open"], ["2: close", "2: open 2s"], ["2: checkpoint a", "2: restore a"], ["background; close", "notification open"], ["2: background; 2: close", "2: notification select later"]] as const) {
      const s = new Session(prg), peer = s.addPeer(prg);
      s.start();
      expect(() => s.run(`${setup}; ${step}`)).toThrow("doesn't work in a run with --peer watches");
      const before = peer.sim.clock;
      s.run("wait 1s");
      expect((peer.sim.clock - before) / 1000).toBeWithin(990, 1050);
    }
  });

  test("a guest whose join was lost sends it again", () => {
    const EVENT_TRANSFER_TX_FAILED = 6;
    const prg = prgOf("demos/tictactoe");
    const s = new Session(prg);
    const guest = s.addPeer(prg);
    s.start();
    s.run("wait 500ms; press enter; 2: press down; wait 1s");
    s.sim.views.at(-1)!.view.f.set(s.sim.vm.idOf("mLinked"), false);
    guest.sim.invoke(guest.sim.views.at(-1)!.view, "onRadioEvent", [EVENT_TRANSFER_TX_FAILED]);
    s.run("wait 600ms");
    expect(gameLines(s)).toEqual(["hosting", "O joined", "O joined"]);
  });

  test("a host whose radio reports nothing asks about airplane mode", () => {
    const s = new Session(prgOf("demos/tictactoe"));
    s.start();
    s.run("wait 500ms; press enter");
    const view = s.sim.views.at(-1)!.view, field = (name: string) => s.sim.vm.idOf(name);
    const channel = view.f.get(field("mChannel")) as typeof view;
    channel.f.set(field("mStopped"), true);
    s.run("wait 2900ms");
    expect(view.f.get(field("mRadioOff"))).toBe(true);
    expect(lines(s)).toContain("radio silent, try 2");
    s.run("wait 2s");
    expect(view.f.get(field("mRadioOff"))).toBe(false);
  });

  test("a guest with no host gives up when its search times out", () => {
    const s = new Session(prgOf("demos/tictactoe"));
    s.start();
    s.run("wait 500ms; press down; wait 9s");
    expect(gameLines(s)).toEqual(["joining"]);
    s.run("wait 2s");
    expect(gameLines(s)).toEqual(["joining", "no game found"]);
    expect(() => s.step("2: press down")).toThrow(/no watch 2/);
  });
});

describe("basic fixture", () => {
  let s: Session;
  beforeAll(() => {
    s = new Session(prgOf("basic"));
    s.start();
    s.sim.runFor(1000);
  });

  test("println output matches Garmin's simulator line for line", () => {
    const expected = readFileSync(join(fx("basic"), "expected-garmin.txt"), "utf8").trim().split("\n");
    expect(s.sim.log.map((l) => l.text).slice(0, expected.length)).toEqual(expected);
    expect(s.sim.crash).toBeNull();
  });

  test("draws frames and handles input", () => {
    expect(s.sim.frameCount).toBeGreaterThan(5);
    s.run("press enter; tap 100 200");
    expect(s.sim.log.map((l) => l.text)).toContain("KEY 4");
    expect(s.sim.log.map((l) => l.text)).toContain("TAP 100,200");
    const shot = s.sim.screenshot();
    // Red circle at the centre, green bar below it.
    expect((shot.get(233, 233) >>> 16) & 255).toBeGreaterThan(200);
    expect((shot.get(233, 320) >>> 8) & 255).toBeGreaterThan(200);
  });

  test("a drag through several points is one touch passing each of them", () => {
    const sim = s.sim as unknown as { dispatch(h: [string, unknown[]][]): boolean };
    const real = sim.dispatch.bind(sim);
    const drags: { coords: number[]; type: number }[] = [];
    sim.dispatch = (h) => {
      const [name, args] = h[0]!;
      if (name === "onDrag") drags.push((args[0] as { nat: { coords: number[]; type: number } }).nat);
      return real(h);
    };
    try {
      s.run("drag 300 233 120 233 300 233 600");
    } finally {
      sim.dispatch = real;
    }
    const moveUs = s.sim.profile.costs["drag.moveInterval"]!.us;
    expect(drags.map((d) => d.type)).toEqual([0, ...Array<number>(drags.length - 2).fill(1), 2]);
    expect(drags.length).toBe(Math.ceil(600_000 / moveUs) + 1);
    expect(drags[0]!.coords).toEqual([300, 233]);
    expect(Math.min(...drags.map((d) => d.coords[0]!))).toBeLessThanOrEqual(120 + Math.ceil((180 * moveUs) / 300_000));
    expect(drags.at(-1)!.coords).toEqual([300, 233]);
    expect(() => s.run("drag 300 233 600")).toThrow(/two x y points/);
  });

  test("relaunch keeps storage", () => {
    s.relaunch();
    s.sim.runFor(100);
    expect(s.sim.vm.str(s.sim.storage.get("k") ?? null)).toBe("42");
  });
});

// The simulator is built for more watches than the one it is measured on:
// screen, colours and fonts come from each device's SDK folder, and a device
// without its own probe runs borrows DEFAULT_DEVICE's costs and says so.
describe("devices", () => {
  const sdkDisplay = (id: string) => JSON.parse(readFileSync(join(ciqHome(), "Devices", id, "simulator.json"), "utf8")).display.location;

  test("the default device runs on its own measured costs", () => {
    const s = new Session(prgOf("basic")).start();
    s.sim.runFor(500);
    expect(s.sim.perf().costsFrom).toBe(DEFAULT_DEVICE);
    const { measuredOn } = JSON.parse(readFileSync(join(import.meta.dir, "..", "profiles", `${DEFAULT_DEVICE}.json`), "utf8"));
    expect(timingsFrom(s.sim.perf())).toMatch(new RegExp(`^${DEFAULT_DEVICE}, firmware ${measuredOn.firmware} \\(Connect IQ ${measuredOn.ciq}\\), measured 20\\d\\d-`));
    expect(s.sim.warnings.filter((w) => w.kind === "device")).toEqual([]);
  });

  test("a timing kept from an older firmware says so", () => {
    const { measuredOn, costs } = JSON.parse(readFileSync(join(import.meta.dir, "..", "profiles", `${DEFAULT_DEVICE}.json`), "utf8")) as { measuredOn: { firmware: string }; costs: Record<string, Cost> };
    const costsOn = (firmware: string) => (JSON.parse(readFileSync(join(import.meta.dir, "..", "profiles", `${DEFAULT_DEVICE}.firmware-${firmware}.json`), "utf8")) as { costs: Record<string, Cost> }).costs;
    const bare = (cost: Cost | undefined) => {
      const { olderFirmware: _, ...rest } = cost ?? ({} as Cost);
      return JSON.stringify(rest);
    };
    const kept = Object.entries(costs).filter(([, cost]) => cost.olderFirmware);
    expect(kept.length).toBeGreaterThan(0);
    for (const [key, cost] of kept) {
      expect(cost.olderFirmware).not.toBe(measuredOn.firmware);
      expect([key, bare(cost)]).toEqual([key, bare(costsOn(cost.olderFirmware!)[key])]);
    }
  });

  test("another AMOLED watch gets its own screen, Garmin's output, and timings labelled as borrowed", () => {
    const s = new Session(prgOf("basic"), { deviceId: "fenix843mm" }).start();
    s.sim.runFor(1000);
    const shot = s.sim.screenshot();
    expect([shot.w, shot.h]).toEqual([sdkDisplay("fenix843mm").width, sdkDisplay("fenix843mm").height]);
    expect(shot.w).not.toBe(loadProfile().width);
    // Garmin's output recorded on the default device; only the screen line differs.
    const expected = readFileSync(join(fx("basic"), "expected-garmin.txt"), "utf8").trim().split("\n")
      .map((l) => l.replace(/^DEVICE \d+x\d+/, `DEVICE ${shot.w}x${shot.h}`));
    expect(s.sim.log.map((l) => l.text).slice(0, expected.length)).toEqual(expected);
    expect(s.sim.crash).toBeNull();
    const p = s.sim.perf();
    expect(p.costsFrom).toBe(MEASURED_DEVICE);
    expect(p.estimatedShare).toBe(1);
    expect(s.sim.warnings.some((w) => w.kind === "device" && w.text.includes("no measured profile"))).toBe(true);
  });

  test("a watch whose graphics pool size the SDK leaves out says so", () => {
    const saysSo = (id: string) => loadProfile(id).gaps.some((g) => g.includes("graphics pool"));
    for (const id of readdirSync(join(ciqHome(), "Devices"))) {
      const p = loadProfile(id);
      const hasPool = Number(p.ciqVersion.split(".")[0]) >= 4;
      expect([id, saysSo(id)]).toEqual([id, hasPool && !p.graphicsPool]);
    }
    if (existsSync(join(ciqHome(), "Devices", "fenix7pronowifi"))) expect(saysSo("fenix7pronowifi")).toBe(true);
  });

  test("a 64-colour MIP watch (fenix 7X) draws 2-bit colours and .cft bitmap system fonts", () => {
    const s = new Session(prgOf("basic"), { deviceId: "fenix7x" }).start();
    s.sim.runFor(1000);
    const shot = s.sim.screenshot();
    expect([shot.w, shot.h]).toEqual([sdkDisplay("fenix7x").width, sdkDisplay("fenix7x").height]);
    const levels = new Set<number>();
    for (const v of shot.px) for (const sh of [16, 8, 0]) levels.add((v >>> sh) & 255);
    expect([...levels].every((l) => [0, 85, 170, 255].includes(l))).toBe(true);
    expect(s.sim.crash).toBeNull();
    expect(s.sim.warnings.some((w) => w.kind === "device" && /bitmap font|missing system font/.test(w.text))).toBe(false);
    const q = new Canvas(4, 1);
    q.px.set([0xff220000, 0xff330000, 0xffcc0000, 0xffdd0000]);
    expect([...q.quantised(s.sim.profile.channelBits).px]).toEqual([0xff000000, 0xff550000, 0xffaa0000, 0xffff0000]);
  });

  test("an app for a watch from 2015 finds its resources and makes its view, as in Garmin's simulator", () => {
    const out = mkdtempSync(join(tmpdir(), "mj-oldwatch-")), prg = join(out, "OldWatch.prg"), device = "fenix3";
    try {
      const built = buildCold(fx("oldwatch"), { out: prg, device });
      if (!built.ok) throw new Error(built.raw);
      const s = new Session(prg, { deviceId: device }).start();
      expect(s.sim.log.map((l) => l.text)).toEqual(readFileSync(join(fx("oldwatch"), "expected-garmin.txt"), "utf8").trim().split("\n"));
      const touch = new Session(prg, { deviceId: "vivoactive_hr" }).start();
      expect(touch.sim.profile.touch).toBe(true);
      touch.sim.dragPath([[20, 100], [120, 100]], 200);
      touch.sim.runFor(500);
      touch.sim.swipe("up");
      touch.sim.runFor(500);
      expect(touch.sim.crash).toBeNull();
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test("text in a system font that isn't on this computer says which watch to download", () => {
    const s = new Session(prgOf("basic"));
    for (const font of s.sim.profile.fonts) font.file = join(ciqHome(), "Fonts", "FNT_NOT_HERE.cft");
    s.start();
    s.sim.runFor(1000);
    expect(s.sim.crash).toMatchObject({ kind: MISSING_FONT, detail: `FNT_NOT_HERE, one of the ${s.sim.profile.name}'s own fonts, isn't on this computer. ${GET_FONTS}` });
  });

  test("a buffer deeper than the screen's colours is refused, as in Garmin's simulator", () => {
    const fill = (deviceId: string) => {
      const s = new Session(sharedPrg("fixtures/packing"), { deviceId }).start();
      s.run("wait 100ms; call app.fillPool 1 64");
      return s.sim.crash?.detail ?? s.sim.log.at(-1)?.text;
    };
    expect(fill(DEFAULT_DEVICE)).toBe("held 1 none");
    expect(fill("fenix7x")).toBe("InvalidPaletteException: Color depth cannot exceed the system palette size");
  });

  test("a 64-colour watch blends an image's four levels of alpha, and keeps the colours of an image's own palette", () => {
    const out = mkdtempSync(join(tmpdir(), "mj-seethrough-"));
    try {
      const prg = join(out, "SeeThrough.prg");
      const built = buildCold(fx("seethrough"), { out: prg, device: "fenix7x" });
      if (!built.ok) throw new Error(built.raw);
      const s = new Session(prg, { deviceId: "fenix7x" }).start();
      s.sim.runFor(500);
      const { px, w } = s.sim.screenshot();
      const row = (y: number) => [0, 10, 20, 30, 40, 62].map((x) => (px[y * w + 100 + x]! & 0xffffff).toString(16));
      expect(row(108)).toEqual(["ffffff", "ffaaaa", "ffaa55", "ff5500", "ff5500", "ffffff"]);
      expect(row(148)).toEqual(["ffffff", "ff5500", "ff5500", "ff5500", "ff5500", "ffffff"]);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test("a 64-colour watch blends see-through fills and bitmaps as the fenix 7X did", () => {
    const red = 0x80ff0000, white = 0xffffffff, blue = 0xff0055aa;
    const src = new Canvas(1, 1, true);
    src.px[0] = red;
    const drawn = (draw: (r: Raster) => void) => [white, blue].map((under) => {
      const cv = new Canvas(1, 1);
      cv.px[0] = under;
      const r = new Raster(cv);
      r.quant = [2, 2, 2];
      r.argb2222 = true;
      draw(r);
      return (cv.px[0]! & 0xffffff).toString(16).padStart(6, "0");
    });
    const square = [[0, 0, 1, 0, 1, 1, 0, 1]];
    expect(drawn((r) => r.fillRect(0, 0, 1, 1, { color: red }))).toEqual(["ffaaaa", "aa0055"]);
    expect(drawn((r) => r.fill(square, { color: red }))).toEqual(["ffaaaa", "aa0055"]);
    expect(drawn((r) => r.fill(square, { color: 0, tex: { bmp: src, ox: 0, oy: 0 } }))).toEqual(["ff5555", "aa0000"]);
    expect(drawn((r) => blit(r, src, 0, 0))).toEqual(["ff5555", "aa0000"]);
    expect(drawn((r) => blit(r, src, 0, 0, { m: [2, 0, 0, 2, 0, 0] }))).toEqual(["ff5555", "aa0000"]);
    expect(drawn((r) => { r.bitmapBlend = BLEND.MULTIPLY; blit(r, src, 0, 0); })).toEqual(["ff5555", "000000"]);
    const outlined = (paint: Paint) => drawn((r) => { r.fill(square, paint); r.outline2222(square[0]!, paint); });
    expect(outlined({ color: red })).toEqual(["ff5555", "ff0000"]);
    expect(outlined({ color: 0, tex: { bmp: src, ox: 0, oy: 0 } })).toEqual(["ff0000", "ff0000"]);
  });

  test("a 64-colour watch smooths edges with four sample points, as the fenix 7X did", () => {
    const covered = (points: number) => {
      const cv = new Canvas(1, 1);
      cv.px[0] = 0xff000000;
      const r = new Raster(cv);
      r.quant = [2, 2, 2];
      r.argb2222 = true;
      const upTo = (x: number, top: number, bottom: number) => [0, top, x, top, x, bottom, 0, bottom];
      r.fill([[], [upTo(0.5, 0, 0.5)], [upTo(1, 0, 0.5)], [upTo(1, 0, 0.5), upTo(0.5, 0.5, 1)], [upTo(1, 0, 1)]][points]!, { color: 0xffffffff }, true);
      return cv.px[0]! & 255;
    };
    expect([1, 2, 3, 4].map(covered)).toEqual([0x55, 0xaa, 0xaa, 0xff]);
  });

  test("the fenix 7X shows nothing of a 4-bit buffer with drawBitmap2, and wrong colours with drawBitmap", () => {
    const out = mkdtempSync(join(tmpdir(), "mj-buffers-"));
    try {
      const prg = join(out, "Buffers.prg");
      const built = buildCold(fx("buffers"), { out: prg, device: "fenix7x" });
      if (!built.ok) throw new Error(built.raw);
      const s = new Session(prg, { deviceId: "fenix7x" }).start();
      s.sim.runFor(500);
      const { px, w } = s.sim.screenshot();
      const at = (x: number, y: number) => (px[y * w + x]! & 0xffffff).toString(16).padStart(6, "0");
      expect([at(100, 60), at(101, 60), at(108, 60), at(109, 60)]).toEqual(["000000", "00ffff", "000000", "00ffff"]);
      expect([at(100, 65), at(101, 65)]).toEqual(["0055aa", "00ffaa"]);
      expect(at(101, 100)).toBe("000000");
      expect(s.sim.warnings.some((warning) => warning.kind === "device" && warning.text.includes("4-bit BufferedBitmap"))).toBe(true);
      expect([at(101, 140), at(101, 146), at(101, 152)]).toEqual(["555500", "aa5555", "000000"]);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test("a watch with a short log warns at its own size, and names itself", () => {
    const s = new Session(prgOf("packing"), { deviceId: "fenix7x" }).start();
    s.run("wait 200ms; press down");
    const { logFileKb, name } = s.sim.profile;
    expect(logFileKb).toBe(5);
    expect(s.sim.warnings.find((w) => w.kind === "log-budget")?.text).toContain(`The ${name} keeps only the last 10 KB`);
  });

  test("the watch experiments fit a 64-colour watch: no 16-bit buffers, and only apps its Connect IQ can run", () => {
    const depths = (deviceId: string) => new Set(speedPlan(deviceId).cells.flatMap((c) => /^createBufferedBitmap \S+ (\S+)/.exec(c.note)?.[1] ?? []));
    expect(depths(DEFAULT_DEVICE)).toEqual(new Set(["default", "16-bit", "8-bit"]));
    expect(depths("fenix7x")).toEqual(new Set(["default", "8-bit"]));
    const plan = (deviceId: string) => Bun.spawnSync(["bun", join(ROOT, "src", "cli.ts"), "lab", "plan", "--device", deviceId]).stdout.toString();
    expect(plan(DEFAULT_DEVICE)).toContain("MJ Feel:");
    expect(plan("fenix7x")).toContain("MJ Speed:");
    expect(plan("fenix7x")).not.toContain("MJ Feel:");
  });

  test("devices at CIQ 5.2.0 (fenix 7X) hide CIQ 6.0.0 APIs such as ScanCode", () => {
    const s = new Session(prgOf("semantics"), { deviceId: "fenix7x" }).start();
    s.sim.runFor(1000);
    expect(s.sim.crash?.kind).toBe("Symbol Not Found Error");
    expect(s.sim.crash?.detail).toContain("6.0.0");
  });

  test("fenix 7X font metrics match the watch's own (all but GLANCE, w=90,156,53 there), and every font sheet page draws", () => {
    const s = new Session(prgOf("fontsheet"), { deviceId: "fenix7x" }).start();
    s.sim.runFor(500);
    const metrics = s.sim.log.map((l) => l.text).filter((l) => l.startsWith("FONT "));
    expect(metrics.slice(0, 20)).toEqual([
      "FONT XTINY h=19/19 asc=15 desc=4 w=80,136,46 dim=25x41",
      "FONT TINY h=31/31 asc=25 desc=6 w=130,216,72 dim=39x65",
      "FONT SMALL h=34/34 asc=27 desc=7 w=140,239,80 dim=43x71",
      "FONT MEDIUM h=40/40 asc=32 desc=8 w=170,283,96 dim=50x83",
      "FONT LARGE h=43/43 asc=34 desc=9 w=180,306,103 dim=55x89",
      "FONT NUM_MILD h=64/64 asc=47 desc=17 w=240,264,154 dim=36x131",
      "FONT NUM_MED h=78/78 asc=57 desc=21 w=290,312,187 dim=42x159",
      "FONT NUM_HOT h=107/107 asc=78 desc=29 w=430,424,254 dim=54x217",
      "FONT NUM_THAI h=122/122 asc=89 desc=33 w=490,490,290 dim=63x247",
      "FONT SYS_XTINY h=19/19 asc=15 desc=4 w=80,136,46 dim=25x41",
      "FONT SYS_TINY h=31/31 asc=25 desc=6 w=130,216,72 dim=39x65",
      "FONT SYS_SMALL h=34/34 asc=27 desc=7 w=140,239,80 dim=43x71",
      "FONT SYS_MEDIUM h=40/40 asc=32 desc=8 w=170,283,96 dim=50x83",
      "FONT SYS_LARGE h=43/43 asc=34 desc=9 w=180,306,103 dim=55x89",
      "FONT SYS_NUM_MILD h=64/64 asc=47 desc=17 w=240,264,154 dim=36x131",
      "FONT SYS_NUM_MED h=78/78 asc=57 desc=21 w=290,312,187 dim=42x159",
      "FONT SYS_NUM_HOT h=107/107 asc=78 desc=29 w=430,424,254 dim=54x217",
      "FONT SYS_NUM_THAI h=122/122 asc=89 desc=33 w=490,490,290 dim=63x247",
      "FONT GLANCE h=22/22 asc=17 desc=5 w=90,146,50 dim=25x47",
      "FONT GLANCE_NUM h=37/37 asc=27 desc=10 w=140,140,86 dim=18x77",
    ]);
    for (let page = 0; page < 8; page++) {
      if (page > 0) s.run("press down; wait 300ms");
      const shot = s.sim.screenshot();
      const nonBlack = shot.px.filter((p) => (p & 0xffffff) !== 0).length;
      expect(nonBlack).toBeGreaterThan(2000);
    }
    expect(s.sim.crash).toBeNull();
  });

  test("a built-in menu lays out for the screen it is on: rows are a fifth of its height", () => {
    for (const deviceId of [undefined, "fenix843mm", "venux1"]) {
      const s = new Session(prgOf("textpicker"), { deviceId }).start();
      s.run(`wait 500ms; ${deviceId === "venux1" ? "press menu" : "hold up 1s"}; wait 300ms`);
      const shot = s.sim.screenshot();
      const x = Math.floor(shot.w * 0.9), highlight = shot.px[Math.floor(shot.h / 2) * shot.w + x];
      expect(highlight).not.toBe(shot.px[x]);
      const band = Array.from({ length: shot.h }, (_, y) => y).filter((y) => shot.px[y * shot.w + x] === highlight);
      const rowH = Math.round(shot.h / 5);
      expect(band.length).toBeGreaterThan(rowH * 0.9);
      expect(band.length).toBeLessThanOrEqual(rowH);
    }
  });

  test("an app whose manifest lists only another watch builds and runs on that watch without --device", () => {
    const app = mkdtempSync(join(tmpdir(), "mj-other-watch-"));
    try {
      const mj = (...args: string[]) => {
        const r = Bun.spawnSync(["bun", join(ROOT, "src", "cli.ts"), ...args], { cwd: app });
        return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
      };
      expect(mj("new", ".", "--name", "Other", "--device", "fenix843mm").code).toBe(0);
      const built = mj("build", ".");
      expect(built.code).toBe(0);
      expect(built.err).toContain("[device] fenix843mm, the first watch in manifest-debug.xml");
      const ran = mj("run", ".", "wait 1s; press enter; wait 500ms; expect view.mPresses == 1", "--json");
      expect(ran.code).toBe(0);
      expect(JSON.parse(ran.out).warnings.map((w: { text: string }) => w.text).join("\n")).toContain("fenix843mm");
      expect(mj("build", ".", "--device", DEFAULT_DEVICE).out).toContain("not enabled in the application manifest");
    } finally {
      rmSync(app, { recursive: true, force: true });
    }
  });

  test("a run uses the watch its PRG was built for, not the manifest's first, and says when --device differs", () => {
    const app = mkdtempSync(join(tmpdir(), "mj-built-watch-"));
    try {
      const mj = (...args: string[]) => {
        const r = Bun.spawnSync(["bun", join(ROOT, "src", "cli.ts"), ...args], { cwd: app });
        return { code: r.exitCode, err: r.stderr.toString() };
      };
      expect(mj("new", ".", "--name", "Two", "--device", `fenix843mm,${DEFAULT_DEVICE}`).code).toBe(0);
      expect(mj("build", ".", "--device", DEFAULT_DEVICE).code).toBe(0);
      expect(mj("shot", ".", "out/built.png", "wait 1s").code).toBe(0);
      expect(decodePNG(readFileSync(join(app, "out", "built.png"))).w).toBe(loadProfile().width);
      expect(mj("run", ".", "wait 1s", "--device", "fenix843mm").err).toContain(`[device] fenix843mm, but this PRG was built for ${DEFAULT_DEVICE}`);
      writeFileSync(join(app, "manifest.xml"), readFileSync(join(app, "manifest.xml"), "utf8").replace(/\s*<iq:product id="fenix843mm"\/>/, ""));
      const release = mj("build", ".", "--release");
      expect(release.code).toBe(0);
      expect(JSON.parse(readFileSync(join(app, "bin", "release", "Two.prg.mj.json"), "utf8")).device).toBe(DEFAULT_DEVICE);
    } finally {
      rmSync(app, { recursive: true, force: true });
    }
  });

  test("probe suite lays out from the device screen size and CIQ level without changing the default device build", () => {
    const defSrc = genProbeSource(new Map(), DEFAULT_DEVICE);
    expect(probeBuildId(defSrc)).toBe("3c25898247");
    const s7 = probeSuite("fenix7x");
    expect([s7.width, s7.height, s7.hasAudio, s7.hasScanCode]).toEqual([280, 280, false, false]);
    const src7 = genProbeSource(new Map(), "fenix7x");
    expect(src7).not.toContain("import Toybox.ScanCode;");
    expect(src7).not.toContain("dc.fillRectangle(0, 0, 466, 466)");
    expect(src7).toContain("dc.fillRectangle(0, 0, 280, 280)");
    expect(src7).toContain("dc.drawText(140,");
    expect(s7.loops.some((l) => l.name.startsWith("scancode."))).toBe(false);
    expect(s7.async.some((a) => a.name.startsWith("audio"))).toBe(false);
  });

  test("a watch without Math.abs finishes the fuzz stage, and says which cases it couldn't run", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mj-fuzz-stage-")), device = "fenix7x", project = join(ROOT, "lab", "fuzzwatch"), fuzz = BENCHES.find((b) => b.id === "fuzz")!;
    try {
      cpSync(project, dir, { recursive: true, filter: (path) => !path.startsWith(join(project, "bin")) });
      writeFileSync(join(dir, "manifest.xml"), readFileSync(join(dir, "manifest.xml"), "utf8").replace(/product id="\w+"/, `product id="${device}"`));
      writeFileSync(join(dir, "source", "FuzzWatch.mc"), benchSources(fuzz, device)[0]!);
      const built = await buildAsync(dir, { device, out: join(dir, "bin", "FuzzWatch.prg") });
      if (!built.ok) throw new Error(built.raw);
      const { sim } = new Session(built.prg!, { deviceId: device, logFile: false }).start();
      sim.runUntil(sim.clock + 120e6, () => sim.log.some((l) => l.text === "#B done"));
      mustFinish(sim, "#B done", "the fuzz stage");
      expect(sim.log.filter((l) => l.text.endsWith("String <nohas>") && Number(l.text.split(" ")[1]) >= 7440)).toHaveLength(8);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("MJ Speed draws the same scenes at another watch's screen size, and leaves music out where the watch can't play it", () => {
    const amoled = speedPlan("fenix843mm"), mip = speedPlan("fenix7x"), here = speedPlan();
    expect(amoled.images[0]).toMatchObject({ id: "Full0", w: sdkDisplay("fenix843mm").width });
    expect(amoled.cells.map((c) => c.part)).toEqual(here.cells.map((c) => c.part));
    expect(mip.parts.map((p) => p.id)).toEqual(here.parts.map((p) => p.id).filter((id) => id !== "music"));
  });

  test("two-button watches refuse missing buttons, profile shows buttons and WristBench scaling, similar finds proxies, and build --try overrides the manifest", () => {
    const pVenu = loadProfile("venu3");
    expect(pVenu.timingTier).toBe("same-generation");
    expect(pVenu.buttons.map((b) => b.id)).toEqual(["enter", "menu", "esc"]);
    const p8 = loadProfile("fenix843mm");
    expect(p8.costsScale).toMatchObject({ source: "WristBench", logic: 1.18 });
    expect(timingsFrom(p8)).toContain("WristBench");
    expect(loadProfile(DEFAULT_DEVICE).costsScale).toBeUndefined();
    const own = loadProfile(DEFAULT_DEVICE).costs;
    for (const [key, part] of [["Math.mode", "perItem"], ["op.newArray", "perItem"], ["String.join", "perItemSquared"], ["Cryptography.Hash.update.md5", "perByte"]] as const) expect(p8.costs[key]![part]! / own[key]![part]!).toBeCloseTo(1.18, 2);

    const app = mkdtempSync(join(tmpdir(), "mj-venu-"));
    try {
      const cli = join(ROOT, "src", "cli.ts");
      const mj = (...args: string[]) => {
        const r = Bun.spawnSync(["bun", cli, ...args], { cwd: app });
        return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
      };
      expect(mj("new", ".", "--name", "TwoBtn", "--device", "venu3").code).toBe(0);
      expect(mj("build", ".").code).toBe(0);
      const badPress = mj("run", ".", "press up");
      expect(badPress.code).toBe(1);
      expect(badPress.err).toContain('venu3 has no "up" button');
      expect(mj("run", ".", "press enter; expect view.mPresses == 1").code).toBe(0);

      const tried = mj("build", ".", "--device", "fenix843mm", "--try", "--out", join(app, "bin", "proxy.prg"));
      expect(tried.code).toBe(0);
      expect(existsSync(join(app, "bin", "proxy.prg"))).toBe(true);

      const sim = mj("similar", "fr265", "--json");
      expect(sim.code).toBe(0);
      const simJson = JSON.parse(sim.out) as { target: { id: string; width: number }; matches: { id: string }[] };
      expect(simJson.target).toMatchObject({ id: "fr265", width: 416 });
      expect(simJson.matches.length).toBeGreaterThan(0);

      const profOut = mj("profile", "--device", "venu3");
      expect(profOut.code).toBe(0);
      expect(profOut.out).toContain("AMOLED, touch");
      expect(profOut.out).toContain("buttons: enter, back (hold back: menu)");
    } finally {
      rmSync(app, { recursive: true, force: true });
    }
  });

  test("mj web puts a build for each watch in one page, each with its own screen and saved data", () => {
    const dir = mkdtempSync(join(tmpdir(), "mj-watches-")), app = join(dir, "Two");
    try {
      const mj = (...args: string[]) => {
        const r = Bun.spawnSync(["bun", join(ROOT, "src", "cli.ts"), ...args], { cwd: dir });
        return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
      };
      expect(mj("new", app, "--device", "venu3s,fenix7x").code).toBe(0);
      const missing = mj("web", app, "x.html", "--device", "venu3s,fenix843mm");
      expect([missing.code, missing.err]).toEqual([1, expect.stringContaining("didn't build for fenix843mm")]);
      const made = mj("web", app, "two.html", "--device", "venu3s, fenix7x,fenix843mm", "--try", "--controls", "up=Jump", "--json");
      expect((JSON.parse(made.out) as { devices: { id: string }[] }).devices.map((d) => d.id)).toEqual(["venu3s", "fenix7x", "fenix843mm"]);
      const builds = [...readFileSync(join(dir, "two.html"), "utf8").matchAll(/<script id="mj-app[^"]*" class="mj-app" data-device="(\w+)"[^>]*>([^<]+)</g)].map(([, id, app]) => ({ id, info: unpackApp(app!).info }));
      expect(builds.map(({ id, info }) => [id, info.profile.id, info.profile.width, info.controls.up])).toEqual([["venu3s", "venu3s", 390, undefined], ["fenix7x", "fenix7x", 280, "Jump"], ["fenix843mm", "fenix843mm", 416, "Jump"]]);
      expect(new Set(builds.map((b) => b.info.storageKey)).size).toBe(3);
      expect(existsSync(join(app, "bin"))).toBe(false);
      const prg = mj("web", join(ROOT, "fixtures", "basic", "bin", "Basic.prg"), "x.html", "--device", "venu3s,fenix7x");
      expect(prg.err).toContain("a PRG is built for one watch");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("no SDK device id is written into the code: defaults go through DEFAULT_DEVICE", () => {
    const ids = readdirSync(join(ciqHome(), "Devices"));
    const files = ["src", "tools", "test"].flatMap((d) =>
      readdirSync(join(ROOT, d), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts")).map((f) => join(d, f)),
    );
    const hits: string[] = [];
    for (const f of files) {
      if (f === join("src", "sim", "profile.ts")) continue;
      const text = readFileSync(join(ROOT, f), "utf8");
      for (const id of ids) if (new RegExp(`["'\`]${id}["'\`]`).test(text)) hits.push(`${f}: "${id}"`);
    }
    expect(hits.filter((h) => !h.startsWith(join("test", "sim.test.ts")))).toEqual([]);
  });
});

test("only seeking into a different Opus track during Opus playback incurs the switch stall", () => {
  const s = new Session(prgOf("sound")).start();
  const seek = (track: number, offset: number) => Number((s.run(`call view.seek ${track} ${offset}`)[0]!.output as { ms: number }).ms);
  seek(1, 0);
  const same = seek(1, 2300);
  const extra = s.sim.cost("Audio.play.switchOpus") / 1000;
  expect(extra).toBeGreaterThan(0);
  expect(seek(2, 3000) - same).toBeCloseTo(extra, 0);
  const zero = seek(1, 0);
  expect(zero).toBeGreaterThanOrEqual(s.sim.cost("Audio.play.opus") / 1000);
  expect(zero).toBeLessThan(extra);
  expect(seek(0, 5)).toBeCloseTo(same, 0);
  expect(seek(2, 1200)).toBeCloseTo(same, 0);
  expect(s.sim.profNative.get("Audio.play.switchOpus")?.calls).toBe(1);
});

test("an immediate stop and seek retains the estimated switch cost until the stop callback", () => {
  const s = new Session(prgOf("sound")).start();
  const switches = () => s.sim.profNative.get("Audio.play.switchOpus")?.calls ?? 0;
  s.run("call view.seek 1 0; call view.stopSeek 2 1200");
  expect(switches()).toBe(1);
  s.run("call view.stopSeek 2 3500; call view.stopSeek 1 0; call view.stopSeek 0 5; call view.stopSeek 2 1000");
  expect(switches()).toBe(1);
  s.run("call view.silence; wait 10ms; call view.seek 1 3000");
  expect(switches()).toBe(1);
});

test("matched frame work prices Opus separately from WAV and stops at the seek-adjusted end", () => {
  const profile = loadProfile();
  profile.costs["Audio.opusWorkMs"] = { us: 170, source: "estimate" };
  const s = new Session(prgOf("sound"), { profile }).start();
  s.run("call view.seek 1 5000");
  expect(s.sim.slowdown()).toBeCloseTo(1.17, 6);
  expect(s.sim.slowdown("native")).toBeCloseTo(1.17, 6);
  s.run("call view.seek 0 0");
  expect(s.sim.slowdown()).toBe(Number(profile.facts?.musicSlowdown));
  expect(s.sim.slowdown("native")).toBe(Number(profile.facts?.playSlowdownDraw));
  s.run("call view.seek 2 8000");
  const clip = s.sim.audio.playing!;
  s.sim.clock = clip.startedAt + clip.lenUs - clip.fromMs * 1000;
  expect(s.sim.slowdown()).toBe(1);
});

test("the GPU's time for what a frame drew, clipped, follows onUpdate and shares the frame floor", () => {
  const pt = new PerfTrace();
  const s = new Session(prgOf("aa"), { perfTrace: pt }).start();
  s.run("call view.sample 1; frames 1; call view.sample 2; frames 1");
  const [draw, empty] = pt.view().frames;
  const { sim } = s;
  const clip = { pixels: 100 };
  const call = sim.cost("Gpu.image"), plain = sim.cost("Gpu.image.buffer", clip), smooth = sim.cost("Gpu.image.bilinear", clip);
  const turned = Math.hypot(plain + sim.cost("Gpu.image.rotation", clip), smooth), scaled = Math.hypot(plain, smooth);
  const { width, height } = sim.profile;
  const blank = sim.cost("framePresent") + sim.cost("Gpu.frameStart") + sim.cost("Gpu.rect", { pixels: width * height, rows: height });
  expect(empty!.presentUs).toBeCloseTo(blank, 7);
  const started = blank - sim.cost("framePresent");
  expect(draw!.presentUs).toBeCloseTo(blank - started + 5 * call + turned + scaled + 2 * plain, 7);
  expect(sim.profNative.get("Gpu.wait")!.us).toBeCloseTo(started + sim.cost("Gpu.firstChange"), 7);
  expect(draw!.workUs + draw!.presentUs + draw!.floorWaitUs).toBeCloseTo(sim.cost("frameMin"), 7);
  const slow = loadProfile();
  slow.costs["Gpu.image"] = { ...slow.costs["Gpu.image"]!, us: 10000 };
  const slowTrace = new PerfTrace();
  const other = new Session(prgOf("aa"), { profile: slow, perfTrace: slowTrace }).start();
  other.run("call view.sample 1; frames 1");
  const frame = slowTrace.view().frames[0]!;
  expect(frame.workUs).toBe(draw!.workUs);
  expect(frame.floorWaitUs).toBe(0);
  expect(frame.presentUs).toBeCloseTo(draw!.presentUs + 5 * (10000 - call), 7);
  const rec = other.sim.frames[0]!;
  expect(rec.bytecodeUs + Object.values(rec.nativeUs).reduce((a, b) => a + b, 0)).toBeCloseTo(rec.us, 7);
});

test("on the fenix 9 Pro, playing the clip that is playing stops it, another load of it plays, and getPosition reads 0", () => {
  const s = new Session(prgOf("sound")).start();
  expect(s.sim.profile.facts?.audioReplayStops).toBe(true);
  const call = (c: string) => Number((s.run(`call ${c}`)[0]?.output as { result?: unknown }).result);
  call("view.playHum false");
  s.run("wait 100ms");
  expect(call("view.position")).toBe(0);
  expect(call("view.playHum true")).toBe(0);
  expect(call("view.playHum false")).toBe(1);
  expect(s.sim.warnings.filter((w) => w.kind === "audio").map((w) => w.text.split(" (")[0])).toEqual([
    `Audio.Output.getPosition() reads 0 on the ${s.sim.profile.name}, even mid-play`,
    `Audio.Output.play(clip, 0) of the clip that is playing stops it on the ${s.sim.profile.name} instead of restarting it`,
  ]);
});

test("playing the same clip again after it has run out starts it again", () => {
  const s = new Session(prgOf("sound")).start();
  const call = (c: string) => Number((s.run(`call ${c}`)[0]?.output as { result?: unknown }).result);
  s.run("wait 2s");
  expect(call("view.playHum false")).toBe(1);
  s.run("wait 1s");
  expect(call("view.playHum true")).toBe(1);
  expect(s.sim.warnings.some((w) => w.text.includes("instead of restarting it"))).toBe(false);
});

test("an app hears its clip run out when it was busy at that moment and a timer is due first", () => {
  const s = new Session(prgOf("sound")).start();
  s.run("wait 2s; call view.listen; call view.playHum false; call view.work 400; wait 200ms");
  expect(s.step("inspect view.mStops")).toBe("1");
});

test("a warm play costs what the fenix 9 Pro measured for the silence before it: cut-in, soon after a clip, or later", () => {
  const s = new Session(prgOf("sound")).start();
  const costMs = (k: string) => s.sim.profile.costs[k]!.us / 1000;
  const soonMs = Number(s.sim.profile.facts?.audioSoonUpToMs);
  const playMs = (again: boolean) => Number((s.run(`call view.playHum ${again}`)[0]?.output as { ms?: number }).ms);
  // After the fixture's own clip (500 ms) and tone (1500 ms).
  s.run("wait 2s");
  playMs(false);
  s.run(`wait ${300 + soonMs / 2}ms`);
  const soon = playMs(true);
  s.run(`wait ${300 + soonMs * 4}ms`);
  const later = playMs(true);
  const loadMs = costMs("WatchUi.loadResource");
  const cutIn = playMs(false) - loadMs;
  expect(soon).toBeCloseTo(costMs("Audio.play.soon"), 0);
  expect(later).toBeCloseTo(costMs("Audio.play"), 0);
  expect(cutIn).toBeCloseTo(costMs("Audio.play.cutIn"), 0);
});

describe("recording with sound", () => {
  test.skipIf(!Bun.which("ffmpeg"))("MP4 preserves every change at 60 fps and defaults to 30 fps", async () => {
    const profile = { ...loadProfile(), width: 16, height: 16 };
    const { sim } = new Session(prgOf("basic"), { profile });
    const rec = new Recorder(sim);
    const startUs = 9_000_000;
    const pixels = [0xff000000, 0xffffffff].map((color) => new Uint32Array(profile.width * profile.height).fill(color));
    for (let i = 0; i < 120; i++) rec.frames.push({ px: pixels[i % 2]!, atUs: startUs + i * (1e6 / 60) });
    sim.clock = startUs + 2_000_000;
    const dir = mkdtempSync(join(tmpdir(), "mj-mp4-"));
    try {
      const out = join(dir, "pattern.mp4");
      const decode = () => {
        const r = Bun.spawnSync(["ffmpeg", "-loglevel", "error", "-i", out, "-vf", "scale=1:1", "-pix_fmt", "gray", "-fps_mode", "passthrough", "-f", "rawvideo", "-"]);
        if (r.exitCode !== 0) throw new Error(r.stderr.toString());
        return Array.from(r.stdout, (value) => Number(value > 127));
      };
      await rec.write(out, { fps: 60 });
      expect(decode()).toEqual(Array.from({ length: 120 }, (_, i) => i % 2));
      await rec.write(out);
      expect(decode()).toEqual(Array(60).fill(0));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  const rms = (pcm: Pcm, fromMs: number, toMs: number) => {
    const a = Math.round((fromMs / 1000) * pcm.rate), b = Math.round((toMs / 1000) * pcm.rate);
    let sum = 0;
    for (let i = a; i < b; i++) sum += pcm.samples[i]! ** 2;
    return Math.sqrt(sum / Math.max(1, b - a));
  };

  test("the soundtrack carries the app's clip when it played; a tone stays silent while the watch's tones setting is off", async () => {
    const p = loadProfile();
    const profile = { ...p, facts: { ...p.facts, deviceSettings: { ...(p.facts?.deviceSettings as object), tones: false } } };
    const s = new Session(prgOf("sound"), { profile }).start();
    const rec = new Recorder(s.sim).attach();
    s.run("wait 2s");
    rec.detach();
    const dir = mkdtempSync(join(tmpdir(), "mj-sound-"));
    try {
      const r = await rec.write(join(dir, "run.png"), { audio: true });
      expect(r.sound).toEqual({ clips: 1, tones: 1, mutedTones: 1, undecoded: 0 });
      const pcm = decodeWav(new Uint8Array(readFileSync(join(dir, "run.wav"))))!;
      const startMs = rec.frames[0]!.atUs / 1000;
      const clipMs = s.sim.sounds.find((e) => e.kind === "clip")!.atUs / 1000 - startMs;
      const toneMs = s.sim.sounds.find((e) => e.kind === "tone")!.atUs / 1000 - startMs;
      expect(rms(pcm, clipMs + 20, clipMs + 280)).toBeGreaterThan(0.2);
      expect(rms(pcm, 0, clipMs - 20)).toBe(0);
      expect(rms(pcm, toneMs, toneMs + 200)).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a recording that reaches --frames ends at its last frame, sound and all", async () => {
    const s = new Session(prgOf("sound")).start();
    const dir = mkdtempSync(join(tmpdir(), "mj-cap-"));
    const rec = new Recorder(s.sim, 5, dir).attach();
    s.run("wait 2s");
    rec.detach();
    try {
      const r = await rec.write(join(dir, "run.png"), { audio: true });
      expect(r.capped).toBe(true);
      expect(r.frames).toBe(5);
      expect(readdirSync(dir).sort()).toEqual(["run.html", "run.png", "run.wav"]);
      const ranMs = (s.sim.clock - rec.frames[0]!.atUs) / 1000;
      expect(r.watchMs).toBeGreaterThan((rec.frames.at(-1)!.atUs - rec.frames[0]!.atUs) / 1000);
      expect(r.watchMs).toBeLessThan(ranMs - 500);
      const pcm = decodeWav(new Uint8Array(readFileSync(join(dir, "run.wav"))))!;
      expect(pcm.samples.length / pcm.rate * 1000).toBeCloseTo(r.watchMs, -2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a picture that stays still for over a minute keeps its whole length in an animated PNG", async () => {
    const profile = { ...loadProfile(), width: 16, height: 16 }, { sim } = new Session(prgOf("basic"), { profile }), dir = mkdtempSync(join(tmpdir(), "mj-still-")), rec = new Recorder(sim, 600, dir);
    rec.frames.push({ px: new Uint32Array(16 * 16).fill(0xff000000), atUs: 0 }, { px: new Uint32Array(16 * 16).fill(0xffffffff), atUs: 150_000_000 });
    sim.clock = 151_000_000;
    try {
      const { watchMs } = await rec.write(join(dir, "run.png")), png = readFileSync(join(dir, "run.png"));
      let shownMs = 0;
      for (let at = png.indexOf("fcTL"); at > 0; at = png.indexOf("fcTL", at + 4)) shownMs += (png.readUInt16BE(at + 24) * 1000) / png.readUInt16BE(at + 26);
      expect([watchMs, shownMs]).toEqual([151_000, 151_000]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a new clip cuts off the one playing, and a tone sounds when tones are on", () => {
    const hum: Pcm = { rate: 1000, samples: new Float32Array(1000).fill(0.5) };
    const pcm: Pcm = {
      rate: 1000,
      samples: mixSoundtrack(
        [
          { atUs: 0, kind: "clip", sym: 1, fromMs: 0 },
          { atUs: 200_000, kind: "clip", sym: 2, fromMs: 0 },
          { atUs: 500_000, kind: "tone", notes: [{ hz: 100, ms: 100 }], muted: false },
        ],
        0, 1_000_000, (sym) => (sym === 1 ? hum : null), 1000,
      ),
    };
    expect(rms(pcm, 0, 190)).toBeCloseTo(0.5, 2);
    expect(rms(pcm, 210, 490)).toBe(0);
    expect(rms(pcm, 500, 600)).toBeGreaterThan(0.2);
    expect(rms(pcm, 610, 1000)).toBe(0);
  });
});

test("a Garmin-packed JPEG draws its colours and transparency at the requested scale", () => {
  const s = new Session(prgOf("aa")).start();
  s.run("wait 200ms");
  const shot = s.sim.screen;
  const pixel = shot.get(205, 60);
  expect((pixel >>> 16) & 255).toBeLessThan(24);
  expect((pixel >>> 8) & 255).toBeGreaterThan(132);
  expect(pixel & 255).toBeGreaterThan(120);
  const blended = shot.get(220, 60);
  expect((blended >>> 16) & 255).toBeWithin(110, 140);
  expect((blended >>> 8) & 255).toBeWithin(175, 210);
  expect(shot.get(235, 60)).toBe(shot.get(240, 60));
  expect(shot.get(241, 60)).toBe(0xff000000);
  expect((shot.get(280, 60) >>> 8) & 255).toBeGreaterThan(132);
});

test("fresh JPEG draws use their own profile entry", () => {
  const profile = loadProfile();
  profile.costs["Resource.decodeJpeg"] = { us: 1234, source: "estimate" };
  const s = new Session(prgOf("aa"), { profile }).start();
  s.run("wait 200ms");
  expect(s.sim.frames[0]?.nativeUs["Resource.decodeJpeg"]).toBe(3 * 1234);
});

test("packed JPEGs draw at native size for a 321x27 opaque image and a 39x267 image with alpha", () => {
  const s = new Session(prgOf("aa")).start();
  s.run("wait 200ms");
  const shot = s.sim.screen;
  expect(s.sim.warnings.filter((w) => w.kind === "resource")).toEqual([]);

  expect((shot.get(72, 100) >>> 8) & 255).toBeGreaterThan(132);
  expect((shot.get(392, 126) >>> 16) & 255).toBeGreaterThan(230);
  expect(shot.get(393, 126)).toBe(0xff000000);
  expect(shot.get(392, 127)).toBe(0xff000000);

  expect((shot.get(105, 396) >>> 8) & 255).toBeGreaterThan(132);
  expect((shot.get(119, 396) >>> 8) & 255).toBeWithin(60, 90);
  expect(shot.get(134, 396)).toBe(0xff000000);
  expect(shot.get(105, 397)).toBe(0xff000000);
});

test("run and perf warn once with the final UTF-8 log size, excluding the simulator's timestamps", () => {
  const s = new Session(prgOf("packing")).start();
  s.run("wait 200ms; press down; expect no warning /log-budget/; press down; press down; perf");
  const bytes = s.sim.log.reduce((n, l) => n + Buffer.byteLength(l.text) + (l.text.startsWith("é") ? 0 : 1), 0);
  expect(bytes).toBeGreaterThan(192 * 1024);
  const warnings = s.sim.warnings.filter((w) => w.kind === "log-budget");
  expect(warnings).toHaveLength(1);
  expect(warnings[0]?.text).toContain(`${bytes} bytes`);
  expect(warnings[0]?.text).toContain("128 KB");
  expect(warnings[0]?.text).toContain("start");
  const noFile = new Session(prgOf("packing"), { logFile: false }).start();
  noFile.run("press down; press down; press down; expect no warning /log-budget/");
});

test("YUV-packed bitmaps draw their colours and transparency; a compressed one draws a warned grey placeholder", () => {
  const s = new Session(prgOf("packing")).start();
  s.run("wait 200ms");
  expect(s.sim.crash).toBeNull();
  expect(s.sim.log.map((l) => l.text).filter((t) => t.startsWith("bitmap"))).toEqual(["bitmap 0 64x48", "bitmap 1 20x10", "bitmap 2 16x8", "bitmap 3 64x48"]);
  const shot = s.sim.screen;
  const photo = decodePNG(new Uint8Array(readFileSync(join(fx("packing"), "resources", "drawables", "photo.png"))));
  let error = 0;
  for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) {
    const a = shot.get(100 + x, 100 + y), b = photo.px[y * 64 + x]!;
    for (const shift of [16, 8, 0]) error += Math.abs(((a >>> shift) & 255) - ((b >>> shift) & 255));
  }
  expect(error / (64 * 48 * 3)).toBeLessThan(8);
  const red = shot.get(105, 165);
  expect([(red >>> 16) & 255, (red >>> 8) & 255, red & 255].map((c, i) => Math.abs(c - [0xc0, 0x40, 0x20][i]!))).toSatisfy((d) => d.every((x) => x < 16));
  expect(shot.get(115, 165)).toBe(shot.get(300, 300));
  const grey = shot.get(130, 290);
  expect([(grey >>> 16) & 255, (grey >>> 8) & 255, grey & 255]).toSatisfy((c) => c.every((x) => Math.abs(x - 0x80) < 8));
  const said = s.sim.warnings.filter((w) => w.kind === "resource").map((w) => w.text).join("\n");
  expect(said).toContain("compressed bitmaps are drawn as grey placeholders");
  expect(said).toContain("inflates short of its size");
});

test("a has-check on an API class mj can't construct answers false and warns", () => {
  const s = new Session(prgOf("packing")).start();
  s.run("wait 200ms");
  expect(s.sim.log.map((l) => l.text)).toContain("animation layer false");
  expect(s.sim.warnings.find((w) => w.kind === "api")?.text).toContain("has :AnimationLayer answered false");
});

describe("anti-aliased polygons", () => {
  test("polygons sharing a horizontal edge leave no seam and their top edge is hard, as on the watch; slanted edges still blend", () => {
    const s = new Session(prgOf("aa")).start();
    s.run("wait 200ms");
    const shot = s.sim.screen;
    const fill = shot.get(225, 175);
    expect(fill).not.toBe(0xff000000);
    expect([199, 200].map((y) => shot.get(225, y))).toEqual([fill, fill]);
    expect([shot.get(225, 149), shot.get(225, 150)]).toEqual([0xff000000, fill]);
    const slanted = Array.from({ length: 12 }, (_, i) => shot.get(354 + i, 200));
    expect(slanted.some((c) => c !== fill && c !== 0xff000000)).toBe(true);
    const eighths = Array.from({ length: 9 }, (_, n) => Math.floor((140 * n) / 8));
    expect(slanted.every((c) => eighths.includes((c >>> 16) & 255))).toBe(true);
  });

  test("colour with alpha on the screen: setColor fills solid, setFill's top byte is alpha, fills ignore blend modes", () => {
    const s = new Session(prgOf("aa")).start();
    s.run("wait 200ms");
    const shot = s.sim.screen;
    expect(shot.get(170, 310)).toBe(0xffff0000);
    expect(shot.get(220, 310)).toBe(0xff000000);
    expect(s.sim.warnings.some((w) => w.text.includes("setFill/setStroke(0xff0000)"))).toBe(true);
    expect(shot.get(270, 310)).not.toBe(0xff000000);
    expect(shot.get(320, 310)).toBe(shot.get(270, 310));
  });
  test("blend modes apply to bitmap draws only, and drawBitmap2 has no :blendMode", () => {
    const s = new Session(prgOf("aa")).start();
    s.run("wait 200ms");
    const shot = s.sim.screen;
    const plain = shot.get(170, 350);
    expect(plain & 0xffffff).not.toBe(0xffffff);
    expect(shot.get(220, 350) & 0xff00).toBeGreaterThan(0xf000);
    expect(shot.get(270, 350)).toBe(plain);
    expect(s.sim.warnings.some((w) => w.text.includes(":blendMode"))).toBe(true);
    expect((shot.get(320, 350) >>> 8) & 255).toBeLessThan(0x70);
    expect(shot.get(320, 390)).toBe(plain);
    expect(s.sim.warnings.some((w) => w.text.includes("drawScaledBitmap") && w.text.includes("ignores setBlendMode"))).toBe(true);
  });
  test("source and multiply bitmaps on the screen leave premultiplied colour, and a buffer's white stays full white", () => {
    const s = new Session(prgOf("aa")).start();
    s.run("wait 200ms");
    const shot = s.sim.screen.quantised(s.sim.profile.channelBits);
    expect(shot.get(170, 390)).toBe(0xff840000);
    expect(shot.get(220, 390)).toBe(0xff840000);
    expect(shot.get(270, 390)).toBe(0xffffffff);
  });
});

describe("outlines thinner than twice the pen", () => {
  const { sim } = new Session(prgOf("aa"), { logFile: false });
  const pixels = (pen: number, name: string, args: number[]) => {
    const canvas = new Canvas(60, 60, false), dc = new DcState(sim, canvas, false).obj();
    canvas.px.fill(0xff000000);
    sim.invoke(dc, "setColor", [0xffffff, 0x000000]);
    sim.invoke(dc, "setPenWidth", [pen]);
    sim.invoke(dc, name, args);
    return Array.from(canvas.px.keys()).filter((i) => canvas.px[i] === 0xffffffff);
  };

  test("a rectangle's outline fills it, plain or rounded", () => {
    for (const [pen, w, h] of [[1, 1, 30], [1, 30, 1], [1, 2, 30], [5, 6, 20], [5, 20, 6], [5, 4, 20]] as const) {
      const at = [10, 10, w, h], outside = (pen - 1) / 2, whole = [10 - outside, 10 - outside, w + 2 * outside, h + 2 * outside];
      expect(pixels(pen, "drawRectangle", at), `pen ${pen}, ${w}x${h}`).toEqual(pixels(pen, "fillRectangle", whole));
      expect(pixels(pen, "drawRoundedRectangle", [...at, 2]), `rounded, pen ${pen}, ${w}x${h}`).toEqual(expect.arrayContaining(pixels(pen, "fillRoundedRectangle", [...whole, 2 + Math.ceil(pen / 2)])));
    }
  });

  test("half of a thick pen falls outside the rectangle", () => {
    expect(pixels(3, "drawRectangle", [10, 10, 10, 20]).length).toBe(12 * 22 - 6 * 16);
  });

  test("a circle's and an ellipse's outline fills it", () => {
    for (const [pen, rx, ry] of [[4, 1, 1], [6, 2, 2], [4, 1, 15], [4, 15, 1], [6, 2, 12]] as const) {
      const whole = pixels(pen, "fillEllipse", [30, 30, rx + pen / 2, ry + pen / 2]);
      expect(pixels(pen, "drawEllipse", [30, 30, rx, ry]), `pen ${pen}, ${rx}x${ry}`).toEqual(whole);
      if (rx === ry) expect(pixels(pen, "drawCircle", [30, 30, rx])).toEqual(whole);
    }
  });
});

test("a one-pixel line shows on the screen however far away it starts", () => {
  const { sim } = new Session(prgOf("aa"), { logFile: false });
  const drawn = (atLeast: number, line: number[]) => {
    const canvas = new Canvas(60, 60, false);
    sim.invoke(new DcState(sim, canvas, false).obj(), "drawLine", line);
    return [...canvas.px.keys()].filter((i) => (canvas.px[i]! & 255) >= atLeast).map((i) => [i % 60, Math.floor(i / 60)]);
  };
  const lit = (...line: number[]) => drawn(255, line);
  const across = Array.from({ length: 60 }, (_, x) => [x, 30]);
  expect(lit(-6000, 30, 100, 30)).toEqual(across);
  expect(lit(1_000_000, 30, -1_000_000, 30)).toEqual(across);
  expect(lit(20, -5000, 20, 5000)).toEqual(Array.from({ length: 60 }, (_, y) => [20, y]));
  expect(lit(-5000, -5000, 5000, 5000)).toEqual(Array.from({ length: 60 }, (_, n) => [n, n]));
  expect(drawn(128, [-6000, -2990, 120, 70])).toEqual(expect.arrayContaining(Array.from({ length: 60 }, (_, x) => [x, Math.floor((x + 21) / 2)])));
  expect(lit(-6000, 100, 100, 100)).toEqual([]);
});

test("an arc that sweeps past a full turn draws the whole circle", () => {
  const { sim } = new Session(prgOf("aa"), { logFile: false });
  const [COUNTER_CLOCKWISE, CLOCKWISE] = [0, 1];
  const drawn = (...arc: number[]) => {
    const canvas = new Canvas(60, 60, false), dc = new DcState(sim, canvas, false).obj();
    sim.invoke(dc, "setPenWidth", [3]);
    sim.invoke(dc, "drawArc", [30, 30, 20, ...arc]);
    return [...canvas.px.keys()].filter((i) => canvas.px[i] === 0xffffffff);
  };
  const circle = drawn(COUNTER_CLOCKWISE, 0, 360);
  expect(circle.length).toBeGreaterThan(250);
  expect(drawn(COUNTER_CLOCKWISE, 0, 450)).toEqual(circle);
  expect(drawn(COUNTER_CLOCKWISE, 0, 720)).toEqual(circle);
  expect(drawn(CLOCKWISE, 720, 0)).toEqual(circle);
  expect(drawn(COUNTER_CLOCKWISE, 0, 90).length).toBeLessThan(circle.length / 3);
});

describe("textures, palettes and the Dc's settings", () => {
  const { sim } = new Session(prgOf("aa"), { logFile: false });
  const [red, green, blue] = [0xff0000, 0x00ff00, 0x0000ff];
  const asDict = (options: Record<string, Value>) => {
    const dict = new MDict();
    for (const [key, value] of Object.entries(options)) dict.put(sim.vm.sym(sim.vm.idOf(key)), value);
    return dict;
  };
  const make = (cls: string, options: Record<string, Value>) => {
    const object = sim.vm.newObject(sim.vm.nativeClass(`Toybox.Graphics.${cls}`));
    sim.invoke(object, "initialize", [asDict(options)]);
    return object;
  };
  const buffer = (width: Value, height: Value, palette: number[] | null = null) =>
    sim.invoke(sim.invoke(sim.vm.nativeModule("Toybox.Graphics"), "createBufferedBitmap", [asDict({ width, height, palette })]), "get", []);
  const dcOf = (bitmap: Value) => sim.invoke(bitmap, "getDc", []);
  const screenDc = () => {
    const canvas = new Canvas(60, 60, false);
    return { dc: new DcState(sim, canvas, true).obj(), at: (x: number, y: number) => canvas.get(x, y) & 0xffffff };
  };
  const paint = (dc: Value, color: number, ...rect: number[]) => {
    sim.invoke(dc, "setColor", [color, color]);
    sim.invoke(dc, "fillRectangle", rect);
  };
  const stripes = () => {
    const bitmap = buffer(8, 8);
    paint(dcOf(bitmap), blue, 0, 0, 8, 8);
    paint(dcOf(bitmap), red, 2, 0, 1, 8);
    return bitmap;
  };

  test("a texture's offset moves it the same way with and without anti-aliasing", () => {
    const { dc, at } = screenDc();
    sim.invoke(dc, "setFill", [make("BitmapTexture", { bitmap: stripes(), offsetX: 2 })]);
    const redColumns = (antiAlias: boolean, y: number) => {
      sim.invoke(dc, "setAntiAlias", [antiAlias]);
      sim.invoke(dc, "fillPolygon", [[[10, y], [26, y], [26, y + 16], [10, y + 16]]]);
      return Array.from({ length: 16 }, (_, x) => x).filter((x) => at(10 + x, y + 5) === red);
    };
    expect(redColumns(false, 10)).toEqual([0, 8]);
    expect(redColumns(true, 30)).toEqual([0, 8]);
  });

  test("turning a buffer into another costs by its pixels and row changes, and a paletted buffer on the screen by its own rate", () => {
    const usOf = (name: string, draw: () => unknown) => {
      const before = sim.profNative.get(name)?.us ?? 0;
      draw();
      return sim.profNative.get(name)!.us - before;
    };
    const map = buffer(400, 400), into = dcOf(buffer(200, 200));
    const turned = (degrees: number, scale: number, rows = 200) => {
      const r = degrees * Math.PI / 180, c = Math.cos(r) * scale, s = Math.sin(r) * scale;
      const transform = sim.vm.newObject(sim.vm.nativeClass("Toybox.Graphics.AffineTransform"));
      sim.invoke(transform, "initialize", []);
      sim.invoke(transform, "setMatrix", [[c, s, 100 - 200 * (c + s), -s, c, 100 + 200 * (s - c)]]);
      sim.invoke(into, "setClip", [0, 100 - rows / 2, 200, rows]);
      return usOf("Dc.drawBitmap2", () => sim.invoke(into, "drawBitmap2", [0, 0, map, asDict({ transform })]));
    };
    const rowChange = sim.cost("Dc.drawBitmap2.rowChange", { items: 40_000 });
    expect(turned(90, 1) - turned(90, 1, 100)).toBeGreaterThan(rowChange / 2);
    expect(turned(90, 2)).toBeLessThan(turned(90, 1));
    expect(turned(0, 1)).toBeLessThan(turned(90, 1) - rowChange / 2);
    expect(turned(0, 0.5)).toBeGreaterThan(turned(0, 1));
    const keys: string[] = [], { queueOnGpu } = sim;
    sim.queueOnGpu = (draw) => void keys.push(draw.image!.key);
    const { dc } = screenDc();
    for (const palette of [null, [0, red]]) sim.invoke(dc, "drawBitmap", [0, 0, buffer(8, 8, palette)]);
    sim.queueOnGpu = queueOnGpu;
    expect(keys).toEqual(["Gpu.image.buffer", "Gpu.image.paletted"]);
  });

  test("a slice is priced where it lands, and a filter adds to a turned copy's row changes", () => {
    const { dc } = screenDc(), map = buffer(400, 400), turnedMap = dcOf(buffer(200, 200));
    const quarterTurn = sim.vm.newObject(sim.vm.nativeClass("Toybox.Graphics.AffineTransform"));
    sim.invoke(quarterTurn, "initialize", []);
    sim.invoke(quarterTurn, "setMatrix", [[0, -1, 400, 1, 0, -200]]);
    const slice = { bitmapX: 200, bitmapY: 200, bitmapWidth: 200, bitmapHeight: 200 };
    const pixels: number[] = [], { queueOnGpu } = sim;
    sim.queueOnGpu = (draw) => void pixels.push(draw.image!.pixels);
    for (const [at, options] of [[-200, slice], [0, { ...slice, transform: quarterTurn }], [300, slice]] as const) sim.invoke(dc, "drawBitmap2", [at, at, map, asDict(options)]);
    sim.queueOnGpu = queueOnGpu;
    const screen = dc.nat.cv.w * dc.nat.cv.h;
    expect(pixels).toEqual([screen, screen, 0]);
    const usOf = (filterMode: number) => {
      const before = sim.profNative.get("Dc.drawBitmap2")!.us;
      sim.invoke(turnedMap, "drawBitmap2", [0, 0, map, asDict({ ...slice, transform: quarterTurn, filterMode })]);
      return sim.profNative.get("Dc.drawBitmap2")!.us - before;
    };
    expect(usOf(1) - usOf(0)).toBeGreaterThanOrEqual(sim.cost("Dc.drawBitmap2.rowChange.bilinear", { items: 40_000 }) - 1);
  });

  test("a picture the buffer's palette can't take throws, and the warning says how to change it", () => {
    const into = dcOf(buffer(8, 8, [0, red]));
    expect(() => sim.invoke(into, "drawBitmap", [0, 0, stripes()])).toThrow();
    expect(sim.warnings.at(-1)!.text).toContain('give it <palette disableTransparency="true">');
    expect(() => sim.invoke(into, "drawBitmap", [0, 0, buffer(8, 8, [0, blue])])).toThrow();
    expect(sim.warnings.at(-1)!.text).toContain("has no 0x0000ff");
    sim.invoke(into, "drawBitmap", [0, 0, buffer(8, 8, [red, 0])]);
  });

  test("setPalette and slice cost more for a longer list, whatever the bitmap's size", () => {
    const list = (n: number) => Array.from({ length: n }, (_, i) => i * 0x010101);
    const took = (run: () => void) => { const spent = sim as unknown as { cbNative: number }, before = spent.cbNative; run(); return spent.cbNative - before; };
    const recolour = (side: number, n: number) => { const bitmap = buffer(side, side, list(n)); return took(() => sim.invoke(bitmap, "setPalette", [list(n).reverse()])); };
    expect(recolour(64, 256) - recolour(64, 16)).toBeCloseTo(240 * sim.profile.costs["BufferedBitmap.setPalette"]!.perItem!, 0);
    expect(recolour(200, 256)).toBeCloseTo(recolour(64, 256), 0);
    const joined = (held: number, added: number) => took(() => sim.invoke(list(held), "addAll", [list(added)]));
    expect(joined(0, 256) - joined(0, 0)).toBeCloseTo(256 * sim.profile.costs["Array.addAll"]!.perItem!, 0);
    expect(joined(256, 8)).toBeGreaterThan(joined(0, 8));
    const sliced = (n: number) => took(() => sim.invoke(list(256), "slice", [0, n]));
    expect(sliced(256) - sliced(16)).toBeCloseTo(240 * sim.profile.costs["Array.slice"]!.perItem!, 0);
  });

  test("copying a picture into a buffer costs by its size, and most into a palette", () => {
    const spent = sim as unknown as { cbNative: number };
    const took = (run: () => void) => { const before = spent.cbNative; run(); return spent.cbNative - before; };
    const colours = Array.from({ length: 256 }, (_, i) => i * 0x010101);
    const copy = (side: number, palette: number[] | null) => { const from = buffer(side, side, palette), into = dcOf(buffer(side, side, palette)); return took(() => sim.invoke(into, "drawBitmap", [0, 0, from])) / 1000; };
    const watchMs = [[64, null, 0.73], [233, null, 2.95], [466, null, 9.75], [233, colours, 9.15], [466, colours, 30.75]] as const;
    for (const [side, palette, ms] of watchMs) expect(Math.abs(copy(side, palette && [...palette]) / ms - 1)).toBeLessThan(0.12);
  });

  test("a paletted buffer keeps the picture under a palette of one colour, except where it is drawn on", () => {
    const greys = [0x000000, 0x555555, 0xaaaaaa, 0xffffff], colours = [0x000000, red, green, blue];
    const faded = (drawOver: (into: Value) => void) => {
      const bitmap = buffer(40, 10, greys), { dc, at } = screenDc();
      for (const [i, grey] of greys.entries()) paint(dcOf(bitmap), grey, i * 10, 0, 10, 10);
      sim.invoke(bitmap, "setPalette", [[0, 0, 0, 0]]);
      drawOver(dcOf(bitmap));
      sim.invoke(dc, "drawBitmap", [0, 0, bitmap]);
      expect([5, 15, 25, 35].map((x) => at(x, 5))).toEqual([0, 0, 0, 0]);
      sim.invoke(bitmap, "setPalette", [colours]);
      sim.invoke(dc, "drawBitmap", [0, 0, bitmap]);
      return [5, 15, 25, 35].map((x) => at(x, 5));
    };
    expect(faded(() => {})).toEqual(colours);
    expect(faded((into) => paint(into, 0, 0, 0, 1, 1))).toEqual(colours);
    expect(faded((into) => paint(into, 0, 10, 0, 10, 10))).toEqual([0, 0, green, blue]);
    expect(faded((into) => sim.invoke(into, "clear", []))).toEqual([0, 0, 0, 0]);
  });

  test("a buffer's size is cut to whole pixels, as in Garmin's simulator", () => {
    const bitmap = buffer(new MFloat(10.9), new MFloat(10.5)), { dc, at } = screenDc();
    expect([sim.invoke(bitmap, "getWidth", []), sim.invoke(bitmap, "getHeight", [])]).toEqual([10, 10]);
    sim.invoke(dcOf(bitmap), "setColor", [red, 0]);
    sim.invoke(dcOf(bitmap), "drawLine", [2, 0, 2, 9]);
    sim.invoke(dc, "drawBitmap", [0, 0, bitmap]);
    expect(Array.from({ length: 10 }, (_, y) => at(2, y))).toEqual(Array(10).fill(red));
  });

  test("a texture made from a paletted buffer shows only the palette's colours", () => {
    const bitmap = buffer(8, 8, [0x000000, red]), { dc, at } = screenDc();
    const texture = make("BitmapTexture", { bitmap });
    sim.invoke(dc, "setFill", [texture]);
    sim.invoke(dc, "setStroke", [texture]);
    const shown = (y: number, call: string, ...args: Value[]) => {
      paint(dcOf(bitmap), 0x808000, 0, 0, 8, 8);
      sim.invoke(dc, call, args);
      return [call, at(4, y)];
    };
    expect(shown(4, "fillRectangle", 0, 0, 8, 8)).toEqual(["fillRectangle", red]);
    expect(shown(14, "fillPolygon", [[0, 10], [8, 10], [8, 18], [0, 18]])).toEqual(["fillPolygon", red]);
    expect(shown(20, "drawLine", 0, 20, 8, 20)).toEqual(["drawLine", red]);
    expect(shown(24, "drawPoint", 4, 24)).toEqual(["drawPoint", red]);
  });

  test("a line one pixel wide shows the texture it is drawn with, as a wider one does", () => {
    const { dc, at } = screenDc();
    sim.invoke(dc, "setStroke", [make("BitmapTexture", { bitmap: stripes() })]);
    const line = (pen: number, y: number) => {
      sim.invoke(dc, "setPenWidth", [pen]);
      sim.invoke(dc, "drawLine", [30, y, 10, y]);
      return Array.from({ length: 20 }, (_, x) => at(10 + x, y));
    };
    const pattern = Array.from({ length: 20 }, (_, x) => (x % 8 === 2 ? red : blue));
    expect(line(3, 20)).toEqual(pattern);
    expect(line(1, 10)).toEqual(pattern);
  });

  test("a blend mode lasts until the end of the frame", () => {
    const bitmap = buffer(10, 10), { dc, at } = screenDc();
    paint(dcOf(bitmap), blue, 0, 0, 10, 10);
    const bitmapOverRed = () => {
      paint(dc, red, 0, 0, 10, 10);
      sim.invoke(dc, "drawBitmap", [0, 0, bitmap]);
      return at(5, 5);
    };
    sim.invoke(dc, "setBlendMode", [BLEND.ADDITIVE]);
    expect(bitmapOverRed()).toBe(0xff00ff);
    ((dc as MObj).nat as DcState).reset();
    expect(bitmapOverRed()).toBe(blue);
  });
});

describe("hazards fixture", () => {
  test("Sensor.getInfo per frame costs what the profile says (78-110 ms on the watch)", () => {
    const s = new Session(prgOf("hazards")).start();
    s.sim.runFor(1000);
    const p = s.sim.perf();
    const want = s.sim.profile.costs["Sensor.getInfo"]!.us / 1000;
    expect(want).toBeGreaterThan(70);
    expect(p.msPerFrame["Sensor.getInfo"]).toBeCloseTo(want, 0);
    expect(p.fps).toBeLessThan(13);
    expect(s.sim.warnings.some((w) => w.kind === "timer")).toBe(true);
  });

  test("a frame that leaves the screen undrawn shows black and warns, on a watch that keeps nothing between updates", () => {
    const s = new Session(prgOf("web")).start();
    expect(s.sim.profile.screenKept).toBe(false);
    s.run("wait 1s");
    expect(s.sim.warnings.some((w) => w.kind === "screen" && w.text.includes("100% of the screen undrawn"))).toBe(true);
    expect(s.sim.screen.get(233, 233)).toBe(0xff000000);
  });

  test("app memory: a kept BufferedBitmap and a BufferedBitmapReference cost what Garmin's simulator charges", () => {
    const s = new Session(prgOf("basic")).start();
    const bytes = (keepRef: boolean) => Number((s.run(`call app.bufferedBitmapBytes ${keepRef}`)[0]?.output as { result?: unknown }).result);
    expect(Math.abs(bytes(false) - 148)).toBeLessThan(15);
    expect(Math.abs(bytes(true) - 448)).toBeLessThan(15);
    let told = 0;
    const total = s.sim.heapWalk((_holder, _kind, bytes) => { told += bytes; });
    expect(told).toBe(total);
  });

  test("graphics pool capacity agrees with Garmin's simulator for narrow, full-alpha and indexed rows", () => {
    const s = new Session(prgOf("basic")).start();
    for (const [options, capacity] of [
      ["192 192 0 -1 0", 21], ["193 192 0 -1 0", 19], ["192 192 0 1 0", 42],
      ["193 192 16 -1 0", 36], ["192 192 16 0 0", 21], ["70 44 0 1 0", 366],
      ["192 192 0 -1 2", 253], ["181 110 0 -1 16", 220], ["181 110 0 -1 64", 145],
    ] as const) {
      s.run(`call app.poolDrop; call app.poolSurface ${options}`);
      expect(Math.floor(s.sim.profile.sdkGraphicsPool / s.sim.graphicsPoolLive()), options).toBe(capacity);
    }
    const mip = new Session(prgOf("basic"), { deviceId: "fenix7x" }).start();
    mip.run("call app.poolSurface 181 110 0 -1 0");
    expect(Math.floor(mip.sim.profile.sdkGraphicsPool / mip.sim.graphicsPoolLive())).toBe(49);
  });

  test("two handles share one decoded image for the frame that draws them", () => {
    const s = new Session(prgOf("basic")).start();
    s.run("call app.poolIcons");
    expect(s.sim.graphicsPoolPeak).toBe(0);
    s.run("frames 1");
    expect(s.sim.graphicsPoolPeak).toBe(12616);
    expect(s.sim.graphicsPoolLive()).toBe(0);
  });

  test("the graphics pool counts buffers while the app can reach them", () => {
    const s = new Session(prgOf("basic")).start();
    const poolWarnings = () => s.sim.warnings.filter((w) => w.text.startsWith("graphics pool"));
    const buffer = 400 * 400 * 4 + 136;
    s.run("call app.poolChurn 0");
    expect(poolWarnings()).toEqual([]);
    expect(s.sim.graphicsPoolLive()).toBe(0);
    // The loop's local still holds the last buffer while the next one is made.
    expect(s.sim.graphicsPoolPeak).toBe(2 * buffer);
    s.run("call app.poolChurn 10");
    expect(s.sim.graphicsPoolLive()).toBe(10 * buffer);
    expect(poolWarnings()).toEqual([]);
    s.run("call app.poolChurn 10");
    expect(s.sim.graphicsPoolLive()).toBe(20 * buffer);
    expect(poolWarnings().length).toBeGreaterThan(0);
    s.run("call app.poolDrop");
    expect(s.sim.graphicsPoolLive()).toBe(0);
  });

  test("(:extendedCode) runs from the PRG's extended code pages, which app memory doesn't charge", () => {
    const s = new Session(prgOf("extcode")).start();
    s.sim.runFor(1000);
    const expected = readFileSync(join(fx("extcode"), "expected-garmin.txt"), "utf8").trim().split("\n");
    expect(s.sim.log.map((l) => l.text)).toEqual(expected);
    const prg = s.sim.prg;
    expect(prg.code.length - prg.extCodeBase!).toBeGreaterThan(8000);
    expect(s.sim.memoryUsed()).toBe(prg.extCodeBase! + prg.data.length + s.sim.systemHeap() + s.sim.heapWalk());
    try { s.run("call app.crash"); } catch {}
    const src = readFileSync(join(fx("extcode"), "source", "ExtApp.mc"), "utf8").split("\n");
    const top = s.sim.crash?.stack[0] ?? "";
    expect(top).toContain("crashHere");
    expect(src[Number(/:(\d+)\)/.exec(top)?.[1]) - 1]?.trim()).toBe("return a[x];");
  });

  test("setting a field the class doesn't declare stops the app, as on the watch", () => {
    const s = new Session(prgOf("hazards")).start();
    try { s.run("call setUndeclaredField"); } catch {}
    expect(s.sim.crash?.kind).toBe("Symbol Not Found Error");
    expect(s.sim.crash?.detail).toContain("mUndeclared");
  });

  test("a hidden member is visible to its class and subclasses; reading, writing or calling it from outside stops the app, as on the watch", () => {
    const ok = new Session(prgOf("hazards")).start();
    expect(ok.run("call hiddenAllowed")[0]?.output).toMatchObject({ result: "[17, 7, 17, 1]" });
    for (const fn of ["readHiddenField", "writeHiddenField", "callHiddenMethod"]) {
      const s = new Session(prgOf("hazards")).start();
      try { s.run(`call ${fn}`); } catch {}
      expect(s.sim.crash?.kind).toBe("Symbol Not Found Error");
      expect(s.sim.crash?.detail).toContain(fn === "callHiddenMethod" ? "secretFn" : "mSecret");
    }
  });

  const stopOf = (fn: string) => {
    const s = new Session(prgOf("hazards")).start();
    try { s.run(`call ${fn}`); } catch {}
    return s.sim.crash?.kind;
  };

  test.each(["nullKeyGet", "nullKeyIndex", "nullKeyHas", "nullKeyPut", "nullKeySet", "nullKeyRemove"])("a null Dictionary key stops the app, as in Garmin's simulator: %s", (fn) => {
    expect(stopOf(fn)).toBe("Unexpected Type Error");
  });

  test.each(["hourOf24", "minuteOf60", "secondOf60", "minuteBelow0"])("Gregorian.moment refuses a time that isn't on a clock, as Garmin's simulator does: %s", (fn) => {
    expect(stopOf(fn)).toBe("Invalid Value");
  });

  test.each(["formatLoneDollar", "formatNamed", "formatThreeDollars"])("Lang.format refuses a $ that is no placeholder, as Garmin's simulator does: %s", (fn) => {
    expect(stopOf(fn)).toBe("Invalid Value");
  });

  test("an array of a size below 0 stops the app with Invalid Value, as in Garmin's simulator", () => {
    expect(stopOf("arrayBelow0")).toBe("Invalid Value");
  });

  test("object[:name] can't read a function or, from outside, a hidden member", () => {
    expect(stopOf("functionByIndex")).toBe("Unexpected Type Error");
    expect(stopOf("hiddenByIndex")).toBe("Symbol Not Found Error");
  });

  test("warns when a buffer is copied out, cleared and copied back in one callback, and only then", () => {
    const warned = (steps: string) => {
      const s = new Session(prgOf("hazards")).start();
      s.run(steps);
      return s.sim.warnings.filter((w) => w.kind === "hazard" && w.text.includes("came out empty")).map((w) => w.text);
    };
    const text = warned("call shiftGround true true; call shiftGround true true");
    expect(text).toHaveLength(1);
    const lines = readFileSync(join(fx("hazards"), "source", "HazardApp.mc"), "utf8").split("\n");
    const named = [...text[0]!.matchAll(/HazardApp\.mc:(\d+)/g)].map((m) => lines[Number(m[1]) - 1]!.trim());
    expect(named).toEqual(["spare.getDc().drawBitmap(0, 0, ground);", "if (clearBetween) { groundDc.clear(); }", "if (copyBack) { groundDc.drawBitmap(4, 0, spare); }"]);
    for (const harmless of ["false true", "true false"]) expect(warned(`call shiftGround ${harmless}`)).toEqual([]);
  });

  test("warns once at the array allocation site in a drawing loop", () => {
    const s = new Session(prgOf("hazards")).start();
    const warnings = () => s.sim.warnings.filter((w) => w.kind === "perf" && w.text.includes("Array allocation"));
    s.run("press down; wait 400ms");
    expect(warnings()).toHaveLength(0);
    s.run("press down; wait 500ms");
    expect(warnings()).toHaveLength(1);
    expect(warnings()[0]!.text).toMatch(/HazardApp\.mc:\d+.*ran 30 times in one drawing callback \(onUpdate\)/);
  });

  test("runaway loop trips the watchdog with a source line", () => {
    const s = new Session(prgOf("hazards")).start();
    s.run("wait 300ms; press up; wait 1s");
    expect(s.sim.crash?.kind).toBe("Watchdog Tripped Error");
    expect(s.sim.crash?.stack[0]).toContain("HazardApp.mc");
  });

  test("a saved setting that crashes is caught on relaunch, texture hazard flagged", () => {
    const s = new Session(prgOf("hazards")).start();
    const r = s.run("wait 500ms; press enter; wait 500ms; relaunch 300ms");
    const last = r[r.length - 1]!.output as any;
    expect(last.crashedAgain).toContain("divide by zero");
    expect(s.sim.warnings.some((w) => w.kind === "hazard")).toBe(true);
  });

  test("the app's launcher name comes from its PRG, as device push reports it", () => {
    const prg = parsePrg(new Uint8Array(readFileSync(prgOf("basic"))));
    expect(stringResource(prg, prg.entryPoints[0]!.labelSym)).toBe("Basic");
  });

  test("lint warns that dragging costs the watch whatever onDrag does, only for an app that handles it", () => {
    const rules = (name: string) => {
      const path = prgOf(name);
      const prg = parsePrg(new Uint8Array(readFileSync(path)));
      enrichPrg(prg, path, DEFAULT_DEVICE);
      return lint(prg, { ciq: "6.0.3" });
    };
    const drag = rules("lab/drag").find((f) => f.rule === "drag-cost");
    expect(drag?.severity).toBe("warn");
    expect(drag?.at).toContain("Drag.mc");
    expect(rules("basic").map((f) => f.rule)).not.toContain("drag-cost");
  });

  test("lint flags the planted problems", () => {
    const path = prgOf("hazards");
    const prg = parsePrg(new Uint8Array(readFileSync(path)));
    enrichPrg(prg, path, DEFAULT_DEVICE);
    const rules = lint(prg, { ciq: "6.0.3" }).map((f) => f.rule);
    expect(rules).toContain("slow-sensor-read");
    expect(rules).toContain("texture-fill");
    expect(rules).toContain("timer-period");
  });

  test("lint reports a hidden member where code reaches it, not where code only names its Symbol", () => {
    const path = prgOf("hazards");
    const prg = parsePrg(new Uint8Array(readFileSync(path)));
    enrichPrg(prg, path, DEFAULT_DEVICE);
    const source = readFileSync(join(fx("hazards"), "source/HazardApp.mc"), "utf8").split("\n");
    const reached = lint(prg, { ciq: "6.0.3" }).filter((f) => f.rule === "hidden-member" && f.severity === "error").map((f) => source[Number(f.at!.split(":")[1]) - 1]!.trim().split("(")[0]);
    expect(reached).toContain("function writeHidden");
    expect(reached).toContain("function callHiddenOn");
    expect(reached).not.toContain("function fillDictionary");
    expect(reached).not.toContain("function choose");
    expect(reached).not.toContain("function chooseThenRead");
  });

  test("a watch face config cut short in the middle of a number is refused", () => {
    const prg = new Uint8Array(readFileSync(prgOf("basic")));
    const cut = new Uint8Array([0xfa, 0xce, 0x00, 0xff, 0, 0, 0, 2, 0x08, 0x80]);
    expect(() => parsePrg(new Uint8Array([...cut, ...prg]))).toThrow("the section ends in the middle of a number");
  });
});

describe("a finger on the screen", () => {
  test("a moving finger stretches a busy app's frames with the firmware's time per event; a still one barely does", () => {
    const s = new Session(prgOf("lab/drag")).start();
    const cx = s.sim.profile.width / 2, cy = s.sim.profile.height / 2;
    s.run("until /#D go off h=inputFull l=heavy lp=ru/ 30s; wait 800ms");
    const frameMs = (step: string) => {
      const from = s.sim.clock;
      s.run(step);
      const fr = s.sim.frames.filter((f) => f.startUs >= from);
      return (fr.at(-1)!.startUs - fr[0]!.startUs) / (fr.length - 1) / 1000;
    };
    const off = frameMs("wait 1500ms");
    const circle = Array.from({ length: 31 }, (_, i) => `${Math.round(cx + 80 * Math.sin(i / 5))} ${Math.round(cy + 60 * Math.cos(i / 5))}`).join(" ");
    const moving = frameMs(`drag ${circle} 1500`);
    const perf = s.sim.perf(8);
    const still = frameMs(`drag ${cx} ${cy} ${cx} ${cy} 1500`);
    expect(off).toBeGreaterThan(30);
    expect(moving).toBeGreaterThan(off * 2.5);
    expect(still).toBeLessThan(off * 1.15);
    expect(perf.msPerFrame["drag.event"]).toBeGreaterThan(off);
    expect(s.sim.crash).toBeNull();
  });

  test("a Selectable hears a finger land and lift, and keeps the tap to itself", () => {
    const s = new Session(prgOf("zones")).start();
    const heard = (steps: string) => {
      const from = s.sim.log.length;
      s.run(`${steps}; wait 300ms`);
      return s.sim.log.slice(from).map((l) => l.text);
    };
    expect(heard("tap 150 200")).toEqual(["left plain>lit", "left lit>chosen", "left chosen>plain"]);
    expect(heard("tap 250 200")).toEqual(["button plain>lit", "nextPage", "button chosen>plain"]);
    expect(heard("tap 350 200")).toEqual([]);
    expect(heard("tap 100 200")).toEqual(["select", "tap"]);
    expect(heard("tap 101 200")).toEqual(["left plain>lit", "left lit>chosen", "left chosen>plain"]);
    expect(heard("drag 150 200 150 200 600")).toEqual(["left plain>lit", "drag0", "drag2", "left lit>chosen", "left chosen>plain"]);
    expect(heard("drag 150 200 350 200 600")).toEqual(["left plain>lit", "drag0", "drag2", "left lit>plain"]);
    expect(heard("tap 233 50")).toEqual(["select", "tap", "off"]);
    expect(heard("tap 150 200")).toEqual(["select", "tap"]);
    expect(s.sim.crash).toBeNull();
  });

  test("a landing and a lift each cost a watch time for themselves and for each Selectable in the layout", () => {
    const s = new Session(prgOf("zones")).start();
    Object.assign(s.sim.profile.costs, { "touch.tap": { us: 1000, source: "estimate" }, "touch.zone": { us: 1_000_000, source: "estimate" } });
    const tapMs = () => {
      const from = s.sim.clock;
      s.run("tap 100 200");
      return (s.sim.clock - from) / 1000;
    };
    const three = tapMs();
    s.run("tap 233 50; wait 300ms");
    const none = tapMs(), oneFrame = 50;
    expect(Math.abs(three - none - 3000)).toBeLessThan(oneFrame);
  });

  test("configureTouchEvents stops the events, and a finger still down when it is switched on again stays unheard", () => {
    const s = new Session(prgOf("lab/finger")).start();
    const p = s.sim.profile;
    const circles = Array.from({ length: 720 }, (_, i) => `${Math.round(p.width / 2 + 75 * Math.sin(i * 0.6))} ${Math.round(p.height * 0.67 + 75 * Math.cos(i * 0.6))}`).join(" ");
    s.run(`wait 500ms; drag ${circles} 72s`);
    const events = (part: string) => {
      const line = s.sim.log.find((l) => l.text.startsWith(`#F ${part} `))!.text;
      return Number(/ ev=\d+\/(\d+)\//.exec(line)![1]);
    };
    expect(events("off")).toBe(0);
    expect(events("on1")).toBeGreaterThan(100);
    expect(events("event100")).toBeLessThan(10);
    expect(events("event50")).toBe(0);
    expect(s.sim.warnings.some((w) => w.kind === "touch")).toBe(true);
    expect(s.sim.crash).toBeNull();
  });

  test("a finger that landed while touch was off is not heard when touch comes back on before it lifts", () => {
    const { sim } = new Session(prgOf("cases"), { storage: { case: "old menu" } }).start();
    const x = sim.profile.width / 2, y = sim.profile.height / 2;
    const touch = (isOnAtLanding: boolean, movedY: number) => {
      const from = sim.log.length;
      sim.switchTouch(isOnAtLanding);
      const finger = sim.touchDown(x, y);
      sim.runFor(50);
      sim.switchTouch(true);
      if (movedY) finger.move(x, y + movedY);
      sim.runFor(50);
      finger.lift();
      sim.runFor(300);
      return sim.log.slice(from).map((l) => l.text).filter((l) => /select|page|chosen/.test(l));
    };
    sim.runFor(500);
    expect(touch(false, 0)).toEqual([]);
    expect(touch(false, -150)).toEqual([]);
    expect(touch(true, -150)).toEqual(["next page"]);
    expect(touch(true, 0)).toEqual(["select"]);
    expect(sim.menuState()).not.toBeNull();
    expect(touch(false, 0)).toEqual([]);
    expect(touch(true, 0)).toEqual(["runs chosen"]);
  });
});

describe("units", () => {
  test("sprintf", () => {
    const vm: any = { str: (v: unknown) => String(v) };
    expect(sprintf(vm, "%02X|%.2f|%5d|%+d|", [255, 3.14159, 42, 7] as any)).toBe("FF|3.14|   42|+7|");
    expect(() => sprintf(vm, "%d%%", [1] as any)).toThrow();
    // Garmin rejects these (Invalid Value): the "-" flag, %s, a bare "%"
    expect(() => sprintf(vm, "%-3d", [1] as any)).toThrow();
    expect(() => sprintf(vm, "%s", [1] as any)).toThrow();
    expect(() => sprintf(vm, "%", [1] as any)).toThrow();
  });
  test("PNG round trip", () => {
    const c = new Canvas(5, 4, true);
    c.px[7] = 0x80ff8000;
    const d = decodePNG(c.toPNG());
    expect(d.px[7]).toBe(0x80ff8000);
    expect(d.w).toBe(5);
  });
  describe("PNGs as other programs write them", () => {
    const [wide, high] = [5, 9], [GREY, RGB, INDEXED, GREY_ALPHA, RGB_ALPHA] = [0, 2, 3, 4, 6];
    const spots = (x0 = 0, y0 = 0, dx = 1, dy = 1) => Array.from({ length: Math.ceil((high - y0) / dy) }, (_, j) => Array.from({ length: Math.ceil((wide - x0) / dx) }, (_, i) => [x0 + i * dx, y0 + j * dy] as const));
    const INTERLACED = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]].map((pass) => spots(...pass));
    const png = (type: number, depth: number, interlaced: boolean, samples: (x: number, y: number) => number[], extra: [string, number[]][] = []) => {
      const chunk = (name: string, data: Uint8Array | number[]) => {
        const length = Buffer.alloc(4);
        length.writeUInt32BE(data.length);
        return Buffer.concat([length, Buffer.from(name), Buffer.from(data), Buffer.alloc(4)]);
      };
      const rows = (interlaced ? INTERLACED : [spots()]).flat().filter((row) => row.length).map((row) => {
        const bits = row.flatMap(([x, y]) => samples(x, y)).map((v) => v.toString(2).padStart(depth, "0")).join("");
        return [0, ...(bits.match(/.{1,8}/g) ?? []).map((byte) => parseInt(byte.padEnd(8, "0"), 2))];
      });
      const header = [0, 0, 0, wide, 0, 0, 0, high, depth, type, 0, 0, interlaced ? 1 : 0];
      return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), ...extra.map(([name, data]) => chunk(name, data)), chunk("IDAT", deflateSync(Buffer.from(rows.flat()))), chunk("IEND", [])]);
    };
    const picture = (at: (x: number, y: number) => number) => spots().flat().map(([x, y]) => at(x, y) >>> 0);
    const [r, g, b, a] = [(x: number) => x * 60, (_: number, y: number) => y * 30, 200, 128];

    test("16 bits a channel, and interlaced", () => {
      const colour = (x: number, y: number) => 0xff000000 + r(x) * 65536 + g(x, y) * 256 + b;
      for (const interlaced of [false, true]) {
        expect([...decodePNG(png(RGB, 8, interlaced, (x, y) => [r(x), g(x, y), b])).px], `8-bit, ${interlaced}`).toEqual(picture(colour));
        expect([...decodePNG(png(RGB, 16, interlaced, (x, y) => [r(x), g(x, y), b].map((v) => v * 257))).px], `16-bit, ${interlaced}`).toEqual(picture(colour));
        expect([...decodePNG(png(RGB_ALPHA, 16, interlaced, (x, y) => [r(x), g(x, y), b, a].map((v) => v * 257))).px]).toEqual(picture((x, y) => colour(x, y) - 0x7f000000));
        expect([...decodePNG(png(GREY_ALPHA, 16, interlaced, (x) => [r(x), a].map((v) => v * 257))).px]).toEqual(picture((x) => 0x80000000 + r(x) * 0x010101));
        expect([...decodePNG(png(GREY, 16, interlaced, (x) => [r(x) * 257])).px]).toEqual(picture((x) => 0xff000000 + r(x) * 0x010101));
        expect([...decodePNG(png(GREY, 2, interlaced, (x) => [x % 4])).px]).toEqual(picture((x) => 0xff000000 + (x % 4) * 0x555555));
        expect([...decodePNG(png(INDEXED, 4, interlaced, (x) => [x % 2], [["PLTE", [255, 0, 0, 0, 0, 255]]])).px]).toEqual(picture((x) => (x % 2 ? 0xff0000ff : 0xffff0000)));
      }
    });

    test("one colour named as see-through", () => {
      const clearAt = (image: Canvas) => spots().flat().filter(([x, y]) => image.get(x, y) >>> 24 === 0).map(([x]) => x);
      const column = (x: number) => spots().map(() => x);
      for (const depth of [8, 16]) {
        const image = decodePNG(png(RGB, depth, false, (x) => [r(x), 10, b], [["tRNS", [0, r(2), 0, 10, 0, b]]]));
        expect(clearAt(image), `${depth}-bit`).toEqual(column(2));
        expect(image.hasAlpha).toBe(true);
      }
      expect(clearAt(decodePNG(png(GREY, 2, true, (x) => [Math.min(x, 3)], [["tRNS", [0, 1]]])))).toEqual(column(1));
    });

    test("one of no known kind is refused, not drawn wrong", () => {
      expect(() => decodePNG(png(RGB, 4, false, () => [0, 0, 0]))).toThrow("colour type 2 with 4 bits");
    });
  });
});

const rift = join(ROOT, "..", "fenix3d", "bin", "RiftRunner.prg");
describe.skipIf(!existsSync(rift))("Rift Runner (external)", () => {
  test("title screen renders and the options menu opens", () => {
    const s = new Session(rift).start();
    s.run("wait 2s; hold up 1s; wait 300ms");
    expect(s.sim.crash).toBeNull();
    expect(s.sim.menuState()?.title).toBe("Options");
  });
});

describe("another app opened over this one", () => {
  test("suspends it as the fenix 9 Pro does: onHide only, timers run, no onUpdate, the same instance comes back", () => {
    const s = new Session(prgOf("lab/hold")).start();
    s.run("wait 2s; suspend 6s; wait 1s");
    const lines = s.newLog().map((l) => l.text.split(" ").slice(0, 2).join(" "));
    expect(lines.slice(lines.indexOf("#S onHide"))).toEqual(["#S onHide", "#S onShow", "#S resumed", "#S back", "#S update"]);
    const resumed = s.sim.log.find((l) => l.text.startsWith("#S resumed"))!.text;
    expect(resumed).toMatch(/ticks=(\d+) expectTicks=\1 heapOk=true bufsAlive=8 updatesWhileHidden=0/);
    s.run("press back");
    expect(s.newLog().map((l) => l.text.split(" ").slice(0, 2).join(" "))).toEqual(["#S exit", "#S onHide", "#S onStop"]);
  });
});

describe("audio output warmth", () => {
  test("a play after more than audioColdAfterMs of silence pays the first-play cost again", () => {
    const playMs = (coldAfterMs: number) => {
      const p = loadProfile();
      const s = new Session(prgOf("lab/mix"), { profile: { ...p, facts: { ...p.facts, audioColdAfterMs: coldAfterMs } } }).start();
      s.run("wait 3.5s");
      return s.sim.log.filter((l) => l.text.startsWith("#M play")).map((l) => Number(/ms=(\d+)/.exec(l.text)![1]));
    };
    const warm = playMs(2500), cold = playMs(100);
    expect(warm.length).toBe(3);
    expect(warm[0]).toBeGreaterThan(warm[1]! * 3);
    expect(warm[2]).toBe(warm[1]!);
    expect(cold).toEqual([warm[0]!, warm[0]!, warm[0]!]);
  });
});

test("a batch of accelerometer samples holds the tilts of its second, not only the last", () => {
  const { sim } = new Session(prgOf("basic"), { logFile: false }).start(), startUs = sim.clock;
  sim.sensor.listener = { cb: null, period: 1e6, seconds: 1, rate: 25, since: 0, next: Number.MAX_SAFE_INTEGER };
  const tiltAfter = (ms: number, x: number) => { sim.clock = startUs + ms * 1000; sim.tiltTo([x, 0, -1000]); };
  tiltAfter(200, 100);
  tiltAfter(600, 300);
  tiltAfter(900, 0);
  expect([0, 300, 700, 1000].map((ms) => sim.accelAt(startUs + ms * 1000)[0])).toEqual([0, 100, 300, 0]);
  tiltAfter(5000, 50);
  expect(sim.sensor.moves.map((m) => m.accel[0])).toEqual([0, 50]);
});
