import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodePNG } from "../src/gfx/canvas.ts";
import { DEFAULT_DEVICE, installedDevices, loadProfile } from "../src/sim/profile.ts";
import { evaluate } from "../src/tools/eval.ts";

const CLI = join(import.meta.dir, "..", "src", "cli.ts");
const run = (source: string, o: { forMs?: number; out?: string } = {}) => evaluate(source, { device: DEFAULT_DEVICE, ...o });

test.each([
  ["1 + 2 * 3", "7"],
  ['"a,b".split(",", null)', '["a", "b"]'],
  ["var a = [3, 1, 2]; a.sort(null); a", "[1, 2, 3]"],
  ['var s = ""; for (var i = 0; i < 3; i++) { s += i; } s', '"012"'],
  ['if (true) { System.println("x; y"); } else { System.println("}"); } "c;d"', '"c;d"'],
  ["if (1 > 0) { return 5; }", "5"],
  ["{:a => 1}", "{:a=>1}"],
  ["function sq(x) { return x * x; }\nclass Box { var size = 3; }\nsq(new Box().size) // nine", "9"],
  ["Gregorian.info(new Time.Moment(0), Time.FORMAT_SHORT).year;", "1970"],
  ["Sensor.getMaxSampleRate() > 0", "true"],
  ["var x = 1; x = 5", "null"],
  ["var x = 16; x >>= 1", "null"],
  ["if (true) {} -7", "-7"],
  ["var x = 1; if (x == 1) { x = 2; } !false", "true"],
  ["if (true) {} {:a => 42}", "{:a=>42}"],
  ["return {:a => 1}", "{:a=>1}"],
  ["class Sensor {} new Sensor()", "Sensor{}"],
  ["(:background) function f() { return 3; } f()", "3"],
  ["dc.clear(); dc.clear()", "null"],
  ["var a = [null] as Array; a[0] = a; a", "[[…]]"],
])("%s gives %s", async (source, value) => {
  expect(await run(source)).toMatchObject({ exitCode: 0, value });
}, 60_000);

test("only the snippet's own lines count towards its time", async () => {
  const nothing = await run("null"), loop = await run("var s = 0; for (var i = 0; i < 1000; i++) { s += i; } s");
  expect(nothing.watchMs!).toBeLessThan(0.05);
  expect(loop.watchMs!).toBeGreaterThan(100 * nothing.watchMs!);
}, 60_000);

test("errors and crashes give the snippet's own line", async () => {
  const wrong = await run("var a = 1;\ndc.drawTxt(a, 2);");
  expect(wrong).toMatchObject({ exitCode: 1, errors: [{ file: "snippet", line: 2, hint: expect.stringContaining("Graphics.Dc.drawText") }] });
  expect(await run("1 +")).toMatchObject({ exitCode: 1, errors: expect.arrayContaining([expect.objectContaining({ file: "snippet", line: 1 })]) });
  const crashed = await run('System.println("before");\nvar a = [1, 2] as Array;\na[System.getTimer() + 9]');
  expect(crashed).toMatchObject({ exitCode: 2, log: ["before"], value: undefined });
  expect(crashed.crash).toContain("snippet:3");
  expect(crashed.crash).not.toContain("MjEval");
}, 60_000);

test.each([0, 1, 2, 3])("compiler level %d sees nothing wrong in mj's own code", async (typecheck) => {
  expect(await evaluate("1 + 2", { device: DEFAULT_DEVICE, typecheck })).toMatchObject({ value: "3", errors: [], warnings: [] });
}, 60_000);

test("an old watch's build still gives the time and the lines", async () => {
  const device = installedDevices().find((id) => Number.parseInt(loadProfile(id).ciqVersion) === 1)!;
  const loop = await evaluate("var s = 0; for (var i = 0; i < 1000; i++) { s += i; } s", { device });
  expect(loop.watchMs!).toBeGreaterThan(1);
  expect((await evaluate("var a = [1] as Array;\na[System.getTimer() + 9]", { device })).crash).toContain("snippet:2");
}, 60_000);

test("an app may publish a complication, and closing the app is no failure", async () => {
  expect((await run("Complications.updateComplication(0, {:value => 1});")).exitCode).not.toBe(1);
  expect(await run("System.exit(); 42")).toMatchObject({ exitCode: 0, exited: true, value: undefined });
}, 60_000);

test("a missing API exits 4, and a loop that never ends is a crash", async () => {
  expect(await run("BluetoothLowEnergy.getAvailableConnectionCount()")).toMatchObject({ exitCode: 4 });
  expect((await run("while (true) {}")).crash).toContain("Watchdog");
}, 60_000);

test("timers run while --for lasts, and --out saves the drawing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-eval-out-"));
  try {
    const ticks = await run('function tick() as Void { System.println("tick"); }\nnew Timer.Timer().start(new Lang.Method($, :tick), 100, true);', { forMs: 350 });
    expect(ticks.log).toEqual(["tick", "tick", "tick"]);
    const out = join(dir, "red.png"), { width, height } = loadProfile(DEFAULT_DEVICE);
    expect(await run("dc.setColor(0xFF0000, 0); dc.fillRectangle(0, 0, dc.getWidth(), dc.getHeight());", { out })).toMatchObject({ ok: true, screenshot: out });
    expect(decodePNG(readFileSync(out)).get(width >> 1, height >> 1) & 0xffffff).toBe(0xff0000);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60_000);

test("the command reads standard input, passes the exit code on, and saves nothing it wasn't asked to", () => {
  const cwd = mkdtempSync(join(tmpdir(), "mj-eval-cwd-"));
  try {
    const answer = Bun.spawnSync(["bun", CLI, "eval", "-"], { cwd, stdin: Buffer.from("6 * 7") });
    expect(answer.stdout.toString()).toStartWith("= 42\n");
    const failed = Bun.spawnSync(["bun", CLI, "eval", "1 +", "--json"], { cwd });
    expect(failed.exitCode).toBe(1);
    expect(JSON.parse(failed.stdout.toString())).toMatchObject({ ok: false, code: "BUILD_FAILED" });
    expect(existsSync(join(cwd, "bin"))).toBe(false);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}, 60_000);

const FREE = "var free = System.getSystemStats().freeMemory;";
test.each([
  ["a native's own object, kept until it returns", `${FREE} var n = free * 7 / 10; (new [n]b).slice(0, n).size()`],
  ["reversing into a second copy", `${FREE} var b = new [free * 7 / 10]b; b.reverse().size()`],
  ["reading back what storage holds", `${FREE} Storage.setValue("v", new [30000]b); var held = new [free - 20000]b; Storage.getValue("v").size() + held.size()`],
  ["what only a callback holds", `class Keeper { var held; function initialize(n) { held = new [n]b; } function heard(code as Number, data as Null or Dictionary or String) as Void {} }\n${FREE} var n = free * 7 / 10; Communications.makeWebRequest("https://example.com", {}, {}, new Keeper(n).method(:heard)); (new [n]b).size()`],
])("app memory counts %s", async (_what, source) => {
  expect((await run(source)).crash).toContain("Out Of Memory");
}, 60_000);

test("a function no watch has timed says so once it works through a lot", async () => {
  const warned = async (items: number) => (await run(`var a = new [${items}]; a.removeAll(1); a.removeAll(2);`)).warnings.filter((w) => w.includes("Array.removeAll"));
  expect(await warned(999)).toEqual([]);
  expect(await warned(1000)).toHaveLength(1);
}, 60_000);

const LIST = "function list(n, x) { var a = new [n]; for (var i = 0; i < n; i++) { a[i] = x instanceof String ? x + (i + 1000) : x; } return a; }\n";
test.each([
  ["new [32754]b", "new [32755]b"],
  ["list(6550, 7)", "list(6551, 7)"],
  ["list(3639, 5l)", "list(3640, 5l)"],
  ["list(2518, \"s\")", "list(2519, \"s\")"],
])("Storage takes %s in one value, and %s ends the app, as in Garmin's simulator", async (fits, tooBig) => {
  const store = (value: string) => run(`${LIST}try { Storage.setValue("v", ${value}); } catch (e) {} 1`);
  expect((await store(fits)).crash).toBeUndefined();
  expect((await store(tooBig)).crash).toContain("Out Of Memory");
}, 60_000);
