// Debugging steps: timeline and watches, call and inspect, checkpoints,
// breakpoints. All on the basic fixture.

import { beforeAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Session, splitSteps, StepError } from "../src/session.ts";
import { pathCondition } from "../src/sim/debug.ts";
import { MDouble, MFloat, MLong, type MObj, type Value } from "../src/vm/values.ts";
import { sharedPrg } from "./fixtures.ts";

let prg = "";
beforeAll(() => { prg = sharedPrg("fixtures/basic"); }, 60_000);
const basic = () => new Session(prg).start();

test("two runs in one process print the same object text", () => {
  // println(obj) and hashCode() show an object's id; a replay must match.
  const a = basic(), b = basic();
  a.run("wait 500ms");
  b.run("wait 500ms");
  expect(b.sim.vm.str(b.sim.views[0]!.view)).toBe(a.sim.vm.str(a.sim.views[0]!.view));
}, 60_000);

const entries = (s: Session, kind: string) => s.debug!.entries.filter((e) => e.kind === kind) as any[];

test("a watched field's changes appear on the timeline with their watch times", () => {
  const s = basic();
  s.run("timeline on; watch view.frames; wait 350ms");
  const w = entries(s, "watch");
  // BasicView.tick adds one to frames on a 100 ms timer.
  expect(w.map((e) => e.value)).toEqual(["0", "1", "2", "3"]);
  for (let i = 2; i < w.length; i++) expect(w[i].t - w[i - 1].t).toBeCloseTo(100, 0);
  expect(entries(s, "frame").length).toBe(4);
  expect(entries(s, "callback").some((e) => e.label === "timer" && e.ops > 0)).toBe(true);
  // Nothing is recorded once the timeline is off.
  const n = s.debug!.entries.length;
  s.run("timeline off; wait 300ms");
  expect(s.debug!.entries.length).toBe(n);
}, 60_000);

test("a timeline on from launch shows view changes, callbacks and log lines", () => {
  const s = new Session(prg);
  s.debugger().recording = true;
  s.start();
  const v = entries(s, "view").map((e) => `${e.op} ${e.view} ${e.depth}`);
  expect(v).toEqual(["push BasicView 1", "show BasicView 1"]);
  expect(entries(s, "log").map((e) => e.text)).toContain("DONE");
  expect(entries(s, "callback").map((e) => e.label).slice(0, 3)).toEqual(["load", "AppBase.initialize", "onStart"]);
}, 60_000);

test("call runs a method and returns its result; inspect sees the change", () => {
  const s = basic();
  // selfTest ran Util.bump(2) and Util.bump(3): counter is 5, SCALE 3.
  expect(s.step("inspect Util.counter")).toBe("5");
  expect(s.step("call Util.bump 2")).toMatchObject({ result: "21" });
  expect(s.step("inspect Util.counter")).toBe("7");
  expect(s.step("call app.helper 5")).toMatchObject({ result: "55" });
  expect(s.step("inspect view")).toMatch(/^BasicView\{.*frames=\d+.*lastKey="none"/);
  expect(() => s.step("call Util.bump")).toThrow("takes 1 argument");
  expect(() => s.step("inspect view.nope")).toThrow("has no nope");
  expect(s.sim.crash).toBeNull();
}, 60_000);

test("restore reproduces the log, screen and state of the checkpoint", () => {
  const s = basic();
  s.run("press enter; tap 100 200; break BasicApp.mc:67 if self.frames >= 2; until break; call Util.bump 4; wait 300ms");
  const viewId = s.step("call view.hashCode");
  const at = { log: s.sim.log.map((l) => `${l.ms} ${l.text}`), png: s.sim.screenshot().toPNG(), clock: s.sim.clock };
  s.step("checkpoint a");
  const file = join(import.meta.dir, "..", "out", "test-checkpoint.json");
  s.step(`checkpoint b ${file}`);
  // Go somewhere else, and run another app instance in this process meanwhile.
  s.run("press up; wait 1s; call Util.bump 9");
  basic().run("wait 1s");
  s.step("restore a");
  expect(s.sim.log.map((l) => `${l.ms} ${l.text}`)).toEqual(at.log);
  expect(Buffer.compare(Buffer.from(s.sim.screenshot().toPNG()), Buffer.from(at.png))).toBe(0);
  expect(s.sim.clock).toBe(at.clock);
  expect(s.step("inspect Util.counter")).toBe("9");
  // From the file, in a new session.
  const t = basic();
  t.step(`restore ${file}`);
  expect(t.sim.log.map((l) => `${l.ms} ${l.text}`)).toEqual(at.log);
  expect(t.sim.clock).toBe(at.clock);
  expect(t.step("call view.hashCode")).toMatchObject({ result: (viewId as any).result });
}, 60_000);

test("restore refuses a checkpoint made with other run options, and takes one made with the same", () => {
  basic();
  const assume = [{ fn: "Util.bump", us: 1000 }];
  const s = new Session(prg, { assume }).start();
  s.run("press enter; wait 300ms");
  const cp = s.checkpoint();
  expect(cp.settings).toEqual({ assume: "Util.bump=1000us" });
  expect(() => new Session(prg).start().restore(cp)).toThrow(/other assume/);
  const same = new Session(prg, { assume }).start();
  same.restore(cp);
  expect(same.sim.clock).toBe(s.sim.clock);
  expect(same.sim.warnings).toEqual([]);
  const changed = new Session(prg, { assume }).start();
  changed.restore({ ...cp, build: "another" });
  expect(changed.sim.warnings.map((w) => w.text)).toEqual([expect.stringContaining("the app has changed")]);
  const { settings: _, ...older } = cp;
  expect(() => new Session(prg).start().restore(older)).not.toThrow();
}, 60_000);

test("restore brings back the watch, its background events and its notifications from before a relaunch, and replays glance and burnin", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-checkpoint-")), file = join(dir, "a.json"), glance = join(dir, "glance.png");
  const app = () => new Session(sharedPrg("fixtures/processes")).start();
  const seen = (s: Session) => structuredClone({ watch: s.step("state"), notifications: s.step("notifications"), temporal: s.sim.sys.nextTemporalS, runs: s.sim.sys.runs.length, published: [...s.sim.sys.published], storage: s.step("storage"), clock: s.sim.clock, log: s.sim.log.map((l) => l.text) });
  try {
    const s = app();
    s.run(`state battery 42; state complication.sleepScore 81; background; close; notification select later; glance ${glance} 2s; burnin 2m; checkpoint a ${file}`);
    const at = seen(s);
    expect(at).toMatchObject({ watch: { battery: 42 }, runs: 2, published: [[0, { shortLabel: "RUNS" }]] });
    expect(at.log[0]).toBe("start from notification later");
    rmSync(glance);
    s.run("state battery 5; wait 11m; restore a");
    expect(seen(s)).toEqual(at);
    const t = app();
    t.step(`restore ${file}`);
    expect(seen(t)).toEqual(at);
    expect(existsSync(glance)).toBe(false);

    const { carried: _, ...older } = JSON.parse(readFileSync(file, "utf8"));
    writeFileSync(file, JSON.stringify(older));
    const u = app();
    u.step(`restore ${file}`);
    expect(u.sim.warnings.map((w) => w.kind)).toContain("checkpoint");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60_000);

test("a breakpoint records its line, the call stack and named locals", () => {
  const s = basic();
  // selfTest runs from onStart; relaunch to run it again under the breakpoint.
  s.run("break BasicApp.mc:144; relaunch 100ms");
  const hits = entries(s, "break");
  // The for loop's body runs once per shape.
  expect(hits.map((h) => h.hit)).toEqual([1, 2]);
  expect(hits[0].at).toBe("source/BasicApp.mc:144");
  expect(hits[0].stack).toEqual(["source/BasicApp.mc:144 BasicApp.selfTest", "source/BasicApp.mc:109 BasicApp.onStart"]);
  expect(hits.map((h) => h.locals.i)).toEqual(["0", "1"]);
  expect(hits[0].locals).toMatchObject({ a: "7", b: "3", s: '"Hello, World"', self: "BasicApp{}" });
  expect(hits[0].locals.shapes).toMatch(/^\[Rect\{.*w=3.*\}, Circle\{.*r=2\.0.*\}\]$/);
  expect(s.step("break")).toEqual([{ at: "source/BasicApp.mc:144", hits: 2 }]);
  expect(() => s.step("break BasicApp.mc:145")).toThrow("no code starts at source/BasicApp.mc:145");
}, 60_000);

test("until break stops at the first hit whose condition holds", () => {
  const s = basic();
  s.run("break BasicApp.mc:67 if self.frames >= 2");
  const r = s.step("until break 2s") as any;
  expect(r.hit).toBe(1);
  expect(r.locals.self).toContain("frames=2");
  expect(r.stack[0]).toBe("source/BasicApp.mc:67 BasicView.tick");
  expect(s.step("unbreak BasicApp.mc:93")).toEqual({ cleared: [] });
  expect(s.step("unbreak all")).toEqual({ cleared: ["source/BasicApp.mc:67"] });
  s.step("break BasicApp.mc:67 if self.frames < 0");
  const t0 = s.sim.clock;
  expect(s.step("until break 300ms")).toEqual({ hit: false });
  expect(s.sim.clock - t0).toBe(300_000);
}, 60_000);

test("after restore the timeline shows the restored run, not the one before it", () => {
  const s = basic();
  s.run("timeline on; break BasicApp.mc:67; wait 500ms");
  const atCheckpoint = entries(s, "break").length;
  expect(atCheckpoint).toBeGreaterThan(0);
  s.run("checkpoint a; wait 1s");
  expect(entries(s, "break").length).toBeGreaterThan(atCheckpoint);
  const t = s.sim.clock / 1000;
  s.step("restore a");
  const hits = entries(s, "break");
  expect(hits.map((h) => h.hit)).toEqual(Array.from({ length: atCheckpoint }, (_, i) => i + 1));
  expect(s.debug!.entries.every((e) => e.t <= t - 1000 + 1)).toBe(true);
  expect(s.step("break")).toEqual([{ at: "source/BasicApp.mc:67", hits: atCheckpoint }]);
}, 60_000);

test("a failed step keeps the results of the steps before it", () => {
  const s = basic();
  let err: unknown;
  try {
    s.run("wait 100ms; inspect Util; break BasicApp.mc:145; wait 1s");
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(StepError);
  const e = err as StepError;
  expect(e.step).toBe("break BasicApp.mc:145");
  expect(e.results.map((r) => r.step)).toEqual(["wait 100ms", "inspect Util"]);
  expect(e.message).toContain("no code starts at source/BasicApp.mc:145");
}, 60_000);

test("a ';' inside a quoted argument doesn't split the step", () => {
  expect(splitSteps('call view.say "a;b" 2; wait 1s\n# note\npress up')).toEqual(['call view.say "a;b" 2', "wait 1s", "press up"]);
  expect(splitSteps('wait 1s\n# press the 2" button\npress up; # 3" too; press down')).toEqual(["wait 1s", "press up", "press down"]);
  expect(() => splitSteps('wait 1s; type "hello; press up\npress down')).toThrow('type "hello; press up');
  expect(() => splitSteps('type "hello')).toThrow("never closed");
  expect(splitSteps('expect /5\\" wide/; wait 1s')).toEqual(['expect /5\\" wide/', "wait 1s"]);
  expect(splitSteps('call f "say \\"hi;\\""; wait 1s')).toEqual(['call f "say \\"hi;\\""', "wait 1s"]);
});

test("set writes a field, an element and a whole array, and goes in a checkpoint", () => {
  const s = basic();
  expect(s.step("set view.frames 40")).toMatchObject({ set: "view.frames = 40" });
  s.run("wait 100ms");
  expect(s.step("inspect view.frames")).toBe("41");
  s.run("set view.lastKey [1, 2, 3]; set view.lastKey[1] 9");
  expect(s.step("inspect view.lastKey")).toBe("[1, 9, 3]");
  expect(s.step("set view.lastKey[*] 0")).toMatchObject({ set: "view.lastKey[*] = 0 (3 elements)" });
  expect(s.step("inspect view.lastKey")).toBe("[0, 0, 0]");
  expect(() => s.step("set view.lastKey[3] 1")).toThrow(/out of range/);
  expect(() => s.step("set view.nope 1")).toThrow(/has no nope/);
  s.run("checkpoint c; restore c");
  expect(s.step("inspect view.lastKey")).toBe("[0, 0, 0]");
}, 60_000);

test("set changes what the app saved, under the key the app reads", () => {
  const file = join(mkdtempSync(join(tmpdir(), "mj-set-storage-")), "saved.json"), s = new Session(prg, { storageFile: file }).start();
  expect(s.step('set storage["k"] 99')).toEqual({ set: 'storage["k"] = 99' });
  s.run('set storage["list"] [1, 2]; set storage["list"][0] 5; set storage[3] true; set storage["3"] "text"');
  expect(s.step("storage k")).toBe("99");
  expect(s.step("inspect storage")).toBe('{"k"=>99, "list"=>[5, 2], "3"=>"text", 3=>true}');
  expect([...s.sim.storage.keys()]).toEqual(["k", "list", "#3", "3"]);
  expect(JSON.parse(readFileSync(file, "utf8"))).toMatchObject({ k: 99, list: [5, 2] });
  s.run("checkpoint c; restore c");
  expect(s.step('inspect storage["k"]')).toBe("99");
  expect(() => s.step("set storage[:frames] 1")).toThrow("can't be a key");
  expect(() => s.step('set storage["k"] [:frames]')).toThrow("can't be saved");
  const before = readFileSync(file, "utf8");
  for (const index of ["1,2", "true", "9007199254740993l", '"k",1']) expect(() => s.step(`set storage[${index}] 7`)).toThrow("isn't one index");
  expect(readFileSync(file, "utf8")).toBe(before);
  expect(() => s.step("storage delete k extra")).toThrow('doesn\'t take "extra"');
  expect(s.step("storage k")).toBe("99");
  expect(s.step("storage delete k")).toEqual({ delete: "k" });
}, 60_000);

test("a Long typed in full keeps every digit", () => {
  const s = basic();
  expect(s.step("set view.lastKey [9007199254740993l, -9223372036854775808l, 7l]")).toEqual({ set: "view.lastKey = [9007199254740993l, -9223372036854775808l, 7l]" });
  expect(() => s.step("set view.lastKey 9223372036854775808l")).toThrow("doesn't fit a Long");
}, 60_000);

test("conditions on nan and on a Number beside a Float agree with the app's own operators", () => {
  const s = basic(), view = s.sim.views[0]!.view as MObj, held = (x: Value) => view.f.set(s.sim.vm.idOf("frames"), x);
  const holding = (value: string) => ["==", "!=", "<", "<=", ">", ">="].filter((op) => pathCondition(s.sim, `view.frames ${op} ${value}`)!());
  for (const nan of [new MFloat(NaN), new MDouble(NaN)]) {
    held(nan);
    expect(holding("5")).toEqual(["!=", "<=", ">="]);
    expect(holding("5.0")).toEqual(["!=", "<=", ">="]);
    expect(() => s.step("expect view.frames > 5")).toThrow();
    s.step("expect view.frames >= 5");
    expect(s.step("until view.frames < 5 1ms")).toMatchObject({ matched: false });
  }
  held(16777217);
  expect(holding("16777216.0")).toEqual(["==", "<=", ">="]);
  held(new MLong(9007199254740993n));
  expect(holding("4l")).toEqual(["!=", ">", ">="]);
  held(4);
  expect(holding("5")).toEqual(["!=", "<", "<="]);
  held("b");
  expect(holding('"a"')).toEqual(["!=", ">", ">="]);
  held(null);
  expect(holding("null")).toEqual(["=="]);
}, 60_000);

test("until PATH OP VALUE stops when the value compares true and reports the watch time", () => {
  const s = basic();
  const start = Number(s.step("inspect view.frames"));
  expect(s.step(`until view.frames >= ${start + 3} 5s`)).toMatchObject({ matched: true });
  expect(Number(s.step("inspect view.frames"))).toBe(start + 3);
  expect(s.step("until view.frames == -1 300ms")).toEqual({ matched: false, watchMs: 300 });
}, 60_000);
