import { afterAll, beforeAll, expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { lint } from "../src/lint/lint.ts";
import { Session } from "../src/session.ts";
import type { FrameRec, Simulator } from "../src/sim/sim.ts";
import { type AppInfo, unpackApp } from "../src/web/bundle.ts";
import { foldSmall, heapUse, pickedThings } from "../src/web/debug/heap.ts";
import { pixelSize, readAppTabs } from "../src/web/debug/app-tabs.ts";
import { buildConstants } from "../src/web/constants.ts";
import { liveApp } from "../src/web/debug/live-app.ts";
import { Recorder, type Span } from "../src/web/debug/recorder.ts";
import { pinOf, Stepper } from "../src/web/debug/stepper.ts";
import { around, CODE, costsAgainst, levels, slowest, Track, turns, usual } from "../src/web/debug/timeline.ts";
import { limitOf, partsOf } from "../src/web/debug/limit.ts";
import type { Said } from "../src/web/debug/report.ts";
import { evaluate, pathTo, reading, text } from "../src/web/debug/values.ts";
import { packWebApp } from "../src/web/export.ts";
import { readSettings } from "../src/web/settings.ts";
import { launcher } from "../src/web/launch.ts";
import { type Action, Deck, screenHash } from "../src/web/tape.ts";
import { MDict, MFloat, MLong, type Value } from "../src/vm/values.ts";
import type { DebugPanel, PageHooks } from "../src/web/debug/debugger.ts";
import type { Seat } from "../src/web/seat.ts";
import { FakeElement, withFakePage } from "./fake-page.ts";
import { sharedPrg } from "./fixtures.ts";

const tmp = realpathSync(mkdtempSync(join(tmpdir(), "mj-devtools-test-")));
const VISITOR = { epochS: 1_790_000_000, timezone: "Europe/London", randomSeed: 7 };
let packed = "", info: AppInfo, prg = "";

beforeAll(async () => {
  prg = sharedPrg("fixtures/basic");
  packed = packWebApp(new Session(prg, { logFile: false }).sim, { title: "basic", debug: true, garminFonts: true }).app;
  info = unpackApp(packed).info;
});

afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const lineOf = (code: string) => {
  const [file, source] = Object.entries(info.debug!.files)[0]!, line = source.split("\n").findIndex((l) => l.includes(code)) + 1;
  if (!line) throw new Error(`no line has ${code}`);
  return [file, line] as const;
};

function open(watch: (stepper: Stepper) => void = () => {}) {
  const deck = new Deck(launcher(unpackApp(packed), mkdtempSync(join(tmp, "fonts-")), writeFileSync)), track = new Track();
  let paused = 0;
  const stepper = new Stepper(() => 0, () => { paused++; });
  deck.act(0, "open", VISITOR);
  const sim = deck.sim(0)!;
  track.hear(sim, (label) => stepper.ended(sim, label));
  stepper.attach(sim);
  watch(stepper);
  deck.act(0, "start");
  const run = (ms: number) => deck.run(0, sim.clock + ms * 1000, () => stepper.paused);
  return { deck, sim, stepper, track, run, pauses: () => paused };
}

test("a breakpoint with a condition stops at the first line where it is true, and reads pinned values there", () => {
  const { sim, stepper, run } = open((s) => { s.stopAt(s.firstCodeAt(...lineOf("frames++;"))!, "frames % 4 == 3 && frames > 3"); s.pins = [pinOf("frames"), pinOf("frames * 2 + 1"), pinOf("nope")]; });
  run(3000);
  expect(stepper.paused).toBe(true);
  expect(stepper.breakpoints.values().next().value).toMatchObject({ reached: 8, wrong: "" });
  const pinned = () => [...stepper.step!.pinned.values()];
  expect(pinned()).toEqual([{ value: 7 }, { value: 15 }, { wrong: "nope is not defined here" }]);
  // The callback has ended by now, so the object itself has moved on.
  expect(evaluate(sim, "frames", stepper.scope(0))).toBe(8);
  expect(stepper.over()).toBe(true);
  expect(pinned()[0]).toEqual({ value: 8 });
  expect(stepper.back()).toBe(true);
  expect(pinned()[0]).toEqual({ value: 7 });
  expect(stepper.toBreakpoint()).toBe(false);
});

test("a condition that can't be read says so, and doesn't stop the app", () => {
  const { stepper, run, pauses } = open((s) => s.stopAt(s.firstCodeAt(...lineOf("frames++;"))!, "mGone.size() > 2"));
  run(1000);
  expect(pauses()).toBe(0);
  expect([...stepper.breakpoints.values()][0]).toMatchObject({ wrong: "mGone is not defined here" });
  for (const [when, wrong] of [["frames = 3", "use == to compare"], ["frames >", "something is missing at the end"], ["bump(2) > 1", "can't call a method"], ["(frames", "a ) is missing"]] as const) {
    expect(() => stepper.stopAt("BasicApp.mc:1", when)).toThrow(wrong);
  }
});

test("watching an app line by line changes neither its state nor its timing", () => {
  const plain = open(), watched = open((s) => { s.stopAt(s.firstCodeAt(...lineOf("frames++;"))!, "frames * 2l < 0 || frames + 0.5 < 0"); s.pins = [pinOf("frames / 3.0"), pinOf("lastKey + frames")]; });
  for (const it of [plain, watched]) { it.run(400); it.deck.act(0, "press", "enter"); it.run(100); it.deck.act(0, "release", "enter"); it.run(900); }
  expect(watched.pauses()).toBe(0);
  const state = ({ sim }: typeof plain) => [sim.clock, sim.ticks, sim.frameCount, sim.vm.ops, screenHash(sim), sim.log];
  expect(state(watched)).toEqual(state(plain));
});

test("a value is read as Monkey C would work it out", () => {
  const { sim, run } = open();
  run(350);
  const scope = new Map<string, Value>([["n", 7], ["list", [4, 5, 6]], ["none", null]]);
  const read = (source: string) => text(sim, reading(source)(sim, scope));
  expect(["n / 2", "n / 2.0", "-n + 1", "n & 3 == 3", "1 + 2 * 3", "(1 + 2) * 3", "0xff", "1 << 4", "\"n=\" + n"].map(read)).toEqual(["3", "3.5", "-6", "true", "7", "9", "255", "16", "\"n=7\""]);
  expect(["list.size()", "list[n - 5]", "list[0] == 4 and !(n < 3)", "none != null && none.x > 1", "none == null or none.x > 1", "view.lastKey.length()"].map(read)).toEqual(["3", "6", "true", "false", "true", "4"]);
  expect(read("view.frames")).toBe(read("frames"));
  expect(() => read("list[3]")).toThrow("outside its 3 items");
  expect(() => read("none.x")).toThrow("none is null");
  expect(evaluate(sim, "view.frames = n * 6", scope)).toBe(42);
  expect(evaluate(sim, "view.frames", scope)).toBe(42);
  expect(pathTo(sim, "nowhere")).toBeUndefined();
  expect(evaluate(sim, "view.frames = 9007199254740993l", scope)).toEqual(new MLong(9007199254740993n));
});

test("the console gives a method every value, whatever they hold", () => {
  const { sim } = new Session(sharedPrg("fixtures/semantics"), { logFile: false }).start(), scope = new Map<string, Value>([["list", ["x, y", 5]]]);
  const says = (source: string) => { evaluate(sim, source, scope); return sim.log.at(-1)!.text; };
  expect(says('globals.p("a", "b")')).toBe("a = b");
  expect(says('globals.p("a, (", "\\"b\\", [c")')).toBe('a, ( = "b", [c');
  expect(says('globals.p("sum", (list[1] + 2) * 3)')).toBe("sum = 21");
  expect(says('globals.p(list[0], [1, "2, 3", [4]])')).toBe("x, y = [1, 2, 3, [4]]");
});

test("the page carries what mj lint finds, with places its own files can open", () => {
  const { sim } = new Session(prg, { logFile: false }), { files, lint: found = [] } = info.debug!, told = lint(sim.prg, { ciq: sim.profile.ciqVersion, profile: sim.profile });
  expect(found.length).toBeGreaterThan(5);
  expect(found.map((f) => [f.severity, f.rule, f.message])).toEqual(told.map((f) => [f.severity, f.rule, f.message]));
  for (const { at } of found) for (const place of at?.split(", ") ?? []) expect(files).toHaveProperty([place.split(":")[0]!]);
});

test("app memory adds up by holder and leaves the app as it was, and what leaked is named", async () => {
  const { sim, run } = open();
  run(400);
  const before = [sim.clock, sim.vm.ops, screenHash(sim)], use = heapUse(sim), sum = (parts: { bytes: number }[]) => parts.reduce((t, p) => t + p.bytes, 0);
  expect([sim.clock, sim.vm.ops, screenHash(sim)]).toEqual(before);
  expect(use.used).toBe(sim.memoryUsed());
  expect(sum(use.holders)).toBe(use.used);
  const { code, data } = sim.loadedBytes();
  expect(sum(use.kinds)).toBe(use.used - code - data - sim.systemHeap());
  expect(use.holders.map((p) => p.name)).toContain("view");
  expect(pickedThings(use, { by: "holder", name: "view" }).map((t) => t.value)).toEqual([sim.views[0]!.view]);
  expect(pickedThings(use, { by: "holder", name: "code" })).toEqual([]);
  for (const { name, count } of use.kinds) expect(pickedThings(use, { by: "kind", name }).length, name).toBe(count!);

  const leaks = await buildAsync(join(import.meta.dir, "..", "fixtures", "leaks"), { out: join(tmp, "Leak.prg") });
  if (!leaks.ok) throw new Error(leaks.raw);
  const s = new Session(leaks.prg!, { logFile: false }).start();
  s.run("wait 8s");
  const after = heapUse(s.sim), leaked = after.holders.filter((p) => p.name.split(".")[0] === "leaked");
  expect(sum(leaked)).toBe(s.sim.leakedHeap);
  expect(new Set(pickedThings(after, { by: "holder", name: "leaked" }).map((t) => t.kind))).toContain("PageDelegate");
});

test("a field too small for its own row counts towards the object that holds it", () => {
  expect(foldSmall(new Map([["view", 5], ["view.a", 100], ["view.a.b", 3], ["view.a.c", 50], ["view.d", 2]]), 10)).toEqual([{ name: "view", bytes: 7 }, { name: "view.a", bytes: 103 }, { name: "view.a.c", bytes: 50 }]);
});

const frame = (n: number, startUs: number, us: number, nativeUs: Record<string, number> = {}): FrameRec => ({ n, startUs, us, end: startUs + us, bytecodeUs: us - Object.values(nativeUs).reduce((a, b) => a + b, 0), nativeUs, floorWaitUs: 0, ops: 0 });

test("the timeline counts a callback that held a frame up as part of it, and leaves one after a rest alone", () => {
  const all = turns({ frames: [frame(1, 0, 20_000), frame(2, 90_000, 20_000)], runs: [{ label: "timer", startUs: 40_000, us: 5000 }, { label: "onKey", startUs: 60_000, us: 30_000 }, { label: "timer", startUs: 110_000, us: 1000 }] });
  expect(all.map((t) => [t.frame?.n ?? 0, t.fromUs, t.us, t.runs.map((r) => r.label)])).toEqual([[1, 0, 20_000, []], [0, 40_000, 5000, ["timer"]], [2, 60_000, 50_000, ["onKey"]], [0, 110_000, 1000, ["timer"]]]);
});

test("a slow frame names what it spent over the usual", () => {
  const frames = Array.from({ length: 9 }, (_, i) => frame(i + 1, i * 100_000, i === 6 ? 70_000 : 20_000, { "Dc.drawText": i === 6 ? 52_000 : 2000, "Gpu.afterUpdate": 5000, ...(i === 6 && { "Dc.clear": 1000 }) })), all = turns({ frames, runs: [] }), normal = usual(all), [worst] = slowest(all, 1);
  expect(normal.us).toBe(20_000);
  expect(worst!.frame!.n).toBe(7);
  expect(costsAgainst(worst!, normal)).toEqual([{ what: "Dc.drawText", us: 52_000, usualUs: 2000 }, { what: "Dc.clear", us: 1000, usualUs: 0 }, { what: "waiting for the GPU", us: 5000, usualUs: 5000 }, { what: CODE, us: 12_000, usualUs: 13_000 }]);
});

test("a frame says what it spent the most on, and when no change can make it shorter", () => {
  const drew = (us: number, nativeUs: Record<string, number>, floorWaitUs = 0) => ({ runsUs: 0, frame: { ...frame(1, 0, us, nativeUs), floorWaitUs } });
  expect(limitOf(drew(40_000, { "Gpu.wait": 9000, "Gpu.afterUpdate": 8000, "Dc.clear": 4000, framePresent: 3000 }))).toEqual({ by: "the GPU", us: 17_000 });
  expect(limitOf(drew(40_000, { "Dc.drawText": 30_000, framePresent: 3000 })).by).toBe("its calls into the watch");
  expect(limitOf({ ...drew(20_000, { framePresent: 3000 }), runsUs: 30_000 }).by).toBe("other callbacks");
  const idle = drew(21_700, { framePresent: 9000 }, 6000);
  expect(limitOf(idle)).toEqual({ by: "the watch's fastest", us: 6000 });
  expect(limitOf({ ...idle, runsUs: 5000 }).by).toBe("the watch's fastest");
  expect(limitOf({ ...idle, runsUs: 50_000 })).toEqual({ by: "other callbacks", us: 50_000 });
  expect(partsOf(idle)).toEqual({ callbacks: 0, code: 12_700, calls: 0, gpu: 0, push: 3000, idle: 6000 });
});

test("a frame is compared with those around it, so a slow level after a quick menu isn't all stutters", () => {
  const all = turns({ frames: Array.from({ length: 180 }, (_, i) => frame(i + 1, i * 100_000, i < 120 ? 10_000 : i === 150 ? 90_000 : 40_000)), runs: [] });
  expect(usual(all).us).toBe(10_000);
  expect(around(all, all[150]!).us).toBe(40_000);
  const own = levels(all);
  expect([own.get(all[5]!), own.get(all[150]!), own.get(all[179]!)]).toEqual([10_000, 40_000, 40_000]);
});

test("going back keeps the frames that came later in the timeline until the app plays on", () => {
  const { deck, sim, track, run } = open();
  run(1500);
  const frames = sim.frameCount, tape = deck.tape, end = deck.now;
  track.keep(sim);
  for (const _ of deck.replay(tape, end, () => (deck.sim(0)?.frameCount ?? 0) >= 5));
  const now = deck.sim(0)!;
  expect(now.frameCount).toBe(5);
  expect(track.of(now, true).frames.map((f) => f.n)).toEqual(Array.from({ length: frames }, (_, i) => i + 1));
  track.forget();
  expect(track.of(now, true).frames.length).toBe(5);
});

test("an app's own tab reads its fields as JavaScript values, and can't change them", () => {
  const { sim, run } = open();
  run(350);
  const { view, views } = liveApp(sim, () => "picture") as { view: Record<string, unknown>; views: unknown[] }, frames = evaluate(sim, "view.frames", new Map());
  expect(view.frames).toBe(frames as number);
  expect(typeof view.lastKey).toBe("string");
  expect(views).toEqual([view]);
  expect("frames" in view).toBe(true);
  expect(Object.keys(view)).toContain("lastKey");
  expect("mGone" in view).toBe(false);
  expect(() => view.mGone).toThrow(/BasicView has no mGone\. It has .*frames/);
  expect(() => { view.frames = 3; }).toThrow("can only read the app");
  expect(evaluate(sim, "view.frames", new Map())).toBe(frames);
});

test("lists, dictionaries and pictures reach a tab as JavaScript's own", () => {
  const { sim, run } = open();
  run(350);
  const { vm } = sim, view = sim.views.at(-1)!.view, slot = [...view.f.keys()][0]!, dict = new MDict(), inner = new Uint8Array([1, 2]);
  const loop: Value[] = [new MFloat(1.5), new MLong(7n), inner as unknown as Value, dict, view];
  loop.push(loop);
  dict.put("hp", 3);
  view.f.set(slot, loop);
  const live = liveApp(sim, () => "picture") as { view: Record<string, unknown[]> }, list = live.view[vm.symName(slot).replace(/^.*\$/, "")]!;
  expect(list.slice(0, 3)).toEqual([1.5, 7, new Uint8Array([1, 2])]);
  expect((list[3] as Map<string, number>).get("hp")).toBe(3);
  expect(list[4]).toBe(live.view);
  expect(list[5]).toBe(list);
  (list[2] as Uint8Array)[0] = 9;
  expect(inner[0]).toBe(1);
});

test("devtools.js says what is wrong with it", async () => {
  expect((await readAppTabs('export default [{ name: "Map", size: () => null, draw() {} }]')).map((t) => t.name)).toEqual(["Map"]);
  expect(readAppTabs("export const Map = 1")).rejects.toThrow("has to export a list of tabs");
  expect(readAppTabs('export default [{ name: "Map" }]')).rejects.toThrow("needs a name, a size() and a draw()");
  const tab = '{ name: "Map", size() {}, draw() {} }';
  expect(readAppTabs('export default [{ name: "Map", size: () => null, draw() {}, buttons: 3 }]')).rejects.toThrow("Map: buttons has to be a function");
  expect(readAppTabs(`export default [${tab}, ${tab}]`)).rejects.toThrow("two tabs are called Map");
});

test("a tab's words shrink with its picture on a small panel, and keep their size on a roomy one", () => {
  const size: [number, number] = [1000, 700], phone = 0.25, desktop = 0.767, pinched = 2;
  expect(12 * pixelSize(size, phone) * phone).toBeLessThan(5);
  for (const zoom of [desktop, pinched]) expect(12 * pixelSize(size, zoom) * zoom).toBe(12);
});

test("web.json names the app's tabs, and only a page with its source carries them", () => {
  const app = join(tmp, "own-tabs"), file = join(app, "web.json"), script = "export default []";
  mkdirSync(app);
  writeFileSync(join(tmp, "yours.js"), script);
  const read = (name: string, source = script) => { writeFileSync(join(app, "devtools.js"), source); writeFileSync(file, JSON.stringify({ devtools: name })); return readSettings(file); };
  const page = read("devtools.js"), { sim } = new Session(prg, { logFile: false });
  const tabsOf = (o: object) => unpackApp(packWebApp(sim, { title: "basic", page, garminFonts: true, ...o }).app).info.debug?.tabs;
  expect([tabsOf({ debug: true }), tabsOf({ debug: true, noSource: true }), tabsOf({})]).toEqual([script, undefined, undefined]);
  expect(() => read("../yours.js")).toThrow("outside the app's folder");
  expect(() => read("none.js")).toThrow("there is no");
  expect(() => read("web.json")).toThrow('"devtools" takes a .js file');
  expect(() => read("devtools.js", 'import x from "../yours.js"; export default [x]')).toThrow("imports ../yours.js");
  expect(() => read("devtools.js", "export default [")).toThrow();
});

test("a tab reads the constants the compiler removes, and says when the build doesn't have them", async () => {
  const app = join(tmp, "constants"), source = join(app, "source", "Sizes.mc"), mir = join(app, "bin", "mir", "source", "Sizes.mir");
  cpSync(join(import.meta.dir, "..", "fixtures", "basic"), app, { recursive: true, filter: (path) => !/basic\/bin$/.test(path) });
  writeFileSync(source, `import Toybox.Lang;
const TOP = 7;
(:debug) const PICKED = 1;
(:release) const PICKED = 2;
module Sizes {
  const WIDE = 454; const PART = -0.5; const PINK = 0xFF8800; const LONG = 5l; const EXACT = 2.1d; const YES = true;
  const WORDS as String = "a; } \\"b\\""; const LETTER = 'x'; const LIST = [WIDE, 2] as Array<Number>;
  module Inner { const DEEP = 3; }
  class Box { const INSIDE = 4; }
}
`);
  const built = await buildAsync(app);
  if (!built.ok) throw new Error(built.raw);
  const { sim } = new Session(built.prg, { logFile: false }).start();
  const pack = (sourceDir?: string) => packWebApp(sim, { title: "constants", debug: true, garminFonts: true, page: { devtools: "export default []" }, sourceDir }).app;
  const read = (name: string) => liveApp(sim, () => "picture", unpackApp(pack(app)).info.debug!.constants).module(name) as Record<string, unknown>;

  const sizes = read("Sizes"), values = { WIDE: 454, PART: -0.5, PINK: 0xff8800, LONG: 5, EXACT: 2.1, YES: true, WORDS: 'a; } "b"', LETTER: "x", LIST: [454, 2] };
  expect({ ...sizes }).toMatchObject(values);
  expect("WIDE" in sizes).toBe(true);
  expect("INSIDE" in sizes).toBe(false);
  expect(() => sizes.HIGH).toThrow(/^Sizes has no HIGH\. It has [^.]*WIDE[^.]*$/);
  expect(() => { sizes.WIDE = 3; }).toThrow("can only read the app");
  expect([read("Inner").DEEP, read("globals").TOP]).toEqual([3, 7]);
  expect(() => read("globals").PICKED).toThrow("globals.PICKED is written as 1 and as 2");

  const at = (file: string, minutesAgo: number) => { const s = Date.now() / 1000 - minutesAgo * 60; utimesSync(file, s, s); };
  at(mir, 60);
  at(source, 30);
  expect(() => read("Sizes").WIDE).toThrow(/source\/Sizes\.mir is older than the app\. Build the app again/);
  at(source, 90);
  expect(read("Sizes").WIDE).toBe(454);
  renameSync(join(app, "bin", "mir"), join(app, "bin", "gone"));
  expect(() => read("Sizes").WIDE).toThrow("the app's build has no .mir files");
});

test("the constants are there for an app opened through a linked folder", async () => {
  const real = join(tmp, "linked-to"), link = join(tmp, "link");
  cpSync(join(import.meta.dir, "..", "fixtures", "basic"), real, { recursive: true, filter: (path) => !/basic\/bin$/.test(path) });
  symlinkSync(real, link);
  const built = await buildAsync(link);
  if (!built.ok) throw new Error(built.raw);
  expect(buildConstants(built.prg, () => true)).toEqual({ found: [["globals/Util", "SCALE", "3"]] });
});

test("a frame's functions keep their own draws after a call into the watch throws", async () => {
  const app = join(tmp, "throws"), source = join(app, "source", "BasicApp.mc");
  cpSync(join(import.meta.dir, "..", "fixtures", "basic"), app, { recursive: true, filter: (path) => !/basic\/bin$/.test(path) });
  const code = readFileSync(source, "utf8"), refused = 'Application.Storage.setValue("bad", self as Object);';
  writeFileSync(source, code.replace("function onUpdate(dc as Dc) as Void {", `function risky() as Void { try { risk(); } catch (e) {} }
    function risk() as Void { ${refused} }
    function after(dc as Dc) as Void { dc.fillRectangle(0, 0, 9, 9); }
    function onUpdate(dc as Dc) as Void {
        risky();
        after(dc);
        try { ${refused} } catch (e) { after(dc); }`));
  const built = await buildAsync(app);
  if (!built.ok) throw new Error(built.raw);
  const session = new Session(built.prg, { logFile: false }).start(), recorder = new Recorder(session.sim, new Map(), () => true);
  session.run("wait 300ms");
  const functions = (spans: Span[]): object[] => spans.flatMap((s) => (s.kind === "code" ? [{ [s.name]: functions(s.children) }] : functions(s.children)));
  const [frame] = recorder.latest!.roots;
  expect(functions([frame!])).toEqual([{ "BasicView.onUpdate": [{ "BasicView.risky": [{ "BasicView.risk": [] }] }, { "BasicView.after": [] }, { "BasicView.after": [] }] }]);
  expect(frame!.children.filter((s) => s.kind === "draw").map((s) => s.name)).toEqual(["Dc.clear", "Dc.fillCircle", "Dc.fillRectangle", "Dc.drawLine", "Dc.fillPolygon", "Dc.drawText"]);
  expect(frame!.to - frame!.from).toBeGreaterThan(0);
});

async function withDevTools(work: (tools: { debug: DebugPanel; press(key: string): void; click(text: string): void; playFrame(): void; covered(): boolean; stoppedAt(): string | undefined; watching(): string; studying(): boolean; act(...action: Action): void }) => Promise<void>) {
  await withFakePage(async ({ body, document, passTime }) => {
    const { DebugPanel } = await import("../src/web/debug/debugger.ts");
    const { profile } = info, screen = Object.assign(new FakeElement("canvas"), { width: profile.width, height: profile.height }), said: Said[] = [];
    body.append(screen);
    const seat = { screen, storageNow: () => ({}), save() {} } as unknown as Seat, sit = (sim: Simulator) => { seat.sim = sim; };
    const deck = new Deck(launcher(unpackApp(packed), mkdtempSync(join(tmp, "fonts-")), writeFileSync), { opened: (sim) => { sit(sim); debug.opened(sim); }, back: { restored: sit, also: [said] } });
    const debug: DebugPanel = new DebugPanel({
      info, packed: new Uint8Array(), deck, said, seat: () => seat, screens: () => [], act: (...action) => deck.act(0, ...action), restart() {}, halt() {}, builds: null, network: undefined,
      sensors: { profile, tilt: { now: { pitch: 0, roll: 0 }, accel: [0, 0, -1000] }, reads: false, readsHeading: false, turn() {}, play() {}, screen: () => screen, values: document } as unknown as PageHooks["sensors"],
      freshTest: undefined, sleepingFace: undefined,
      async goTo(tape, end, stopAtFrame = Infinity) {
        let caught = false;
        const drawn = () => deck.sim(0)?.frameCount ?? 0, stop = () => {
          if (!caught && drawn() >= stopAtFrame - 1) { caught = true; debug.watchNextFrame(); }
          return drawn() >= stopAtFrame;
        };
        for (const _ of deck.replay(tape, end, stop, (at) => at.frame < stopAtFrame));
        deck.resume();
        debug.rewound();
        debug.update();
      },
    });
    deck.act(0, "open", VISITOR);
    deck.act(0, "start");
    debug.open("sources");
    const find = (ok: (e: FakeElement) => boolean) => body.all.find(ok);
    await work({
      debug,
      act: (...action) => { deck.act(0, ...action); },
      press: (key) => document.fire("keydown", { key }),
      click: (text) => find((e) => e.tagName === "button" && e.textContent === text)!.fire("click"),
      playFrame: () => {
        const { sim } = seat, from = sim.frameCount;
        deck.run(0, sim.clock + 2_000_000, () => sim.frameCount > from || debug.paused);
        debug.update();
        passTime();
      },
      covered: () => find((e) => e.className === "mj-overlay")!.context.drawn > 0,
      stoppedAt: () => find((e) => e.seen && e.tagName === "small" && e.textContent.startsWith("Line "))?.textContent,
      studying: () => seat.sim.perfTrace !== undefined,
      watching: () => find((e) => e.className === "pins")!.textContent,
    });
  });
}

test("the next frame, asked for while stopped on a line, is shown whole", () => withDevTools(async ({ press, click, playFrame, covered, stoppedAt }) => {
  for (let i = 0; i < 3; i++) playFrame();
  expect([covered(), stoppedAt()]).toEqual([false, undefined]);
  click("Step through a frame");
  playFrame();
  expect([covered(), stoppedAt()]).toEqual([true, expect.stringMatching(/^Line 1 of \d+ run by onUpdate/)]);
  press("F9");
  playFrame();
  expect([covered(), stoppedAt()]).toEqual([false, undefined]);
}));

test("going back a frame from a line shows where it stopped then, or that it isn't stopped", () => withDevTools(async ({ debug, click, playFrame, covered, stoppedAt, watching }) => {
  for (let i = 0; i < 6; i++) playFrame();
  const [file, line] = lineOf("frames++;");
  debug.pin(["frames"]);
  debug.stopAt(file, line, "");
  playFrame();
  const before = watching(), stop = debug.stopped!;
  expect(before).toContain(stop.watch!.frames!);
  await debug.back(1);
  expect(debug.stopped!.watch!.frames).not.toBe(stop.watch!.frames);
  expect(watching()).toBe(before.replace(stop.watch!.frames!, debug.stopped!.watch!.frames!));

  debug.stopAt(file, line, null);
  debug.resume();
  click("Step through a frame");
  playFrame();
  expect([covered(), stoppedAt()]).toEqual([true, expect.stringContaining("run by onUpdate")]);
  await debug.back(1);
  expect(debug.stopped).toBeNull();
  expect([covered(), stoppedAt()]).toEqual([false, undefined]);
}));

test("going back, playing on without an input and going back a frame keeps to what was played", () => withDevTools(async ({ debug, act, playFrame }) => {
  const keys = () => debug.evaluate("view.keys");
  for (let i = 0; i < 6; i++) playFrame();
  act("press", "enter");
  act("release", "enter");
  playFrame();
  playFrame();
  expect(keys()).toBe("1");
  await debug.back(5);
  expect(keys()).toBe("0");
  debug.resume();
  for (let i = 0; i < 6; i++) playFrame();
  expect(keys()).toBe("0");
  await debug.back(1);
  expect(keys()).toBe("0");
}));

test("counting a text's or a list's items in the console leaves the app stopped on its line", () => withDevTools(async ({ debug, playFrame }) => {
  playFrame();
  debug.stopAt(...lineOf("frames++;"), "");
  playFrame();
  const at = debug.stopped!;
  expect(debug.evaluate("view.lastKey.length()")).toBe("4");
  expect(debug.stopped).toEqual(at);
  expect(debug.evaluate("3 < view.lastKey.length()")).toBe("true");
  expect(debug.stopped).toEqual(at);
  debug.evaluate("Util.bump(2)");
  expect(debug.stopped).toBeNull();
}));

test("Performance gives advice only while DevTools is open, and agents get it too", () => withDevTools(async ({ debug, playFrame, studying }) => {
  debug.open("performance");
  for (let i = 0; i < 12; i++) playFrame();
  expect(studying()).toBe(true);
  const { advice, slowest: [worst] } = debug.slow(1) as { advice: object[]; slowest: { mostOn: string }[] };
  expect(advice).toBeArray();
  expect(worst!.mostOn).toBeString();
  debug.toggle();
  expect(studying()).toBe(false);
}));
