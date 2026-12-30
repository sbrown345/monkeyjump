import { afterAll, beforeAll, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { loadApi, signatureArity } from "../src/api/apimir.ts";
import { buildAsync } from "../src/build/build.ts";
import { Canvas, decodePNG } from "../src/gfx/canvas.ts";
import { Font } from "../src/gfx/font.ts";
import { SECTION } from "../src/prg/reader.ts";
import { Session } from "../src/session.ts";
import { ciqHome, loadProfile } from "../src/sim/profile.ts";
import { type HttpRequest, type HttpResult, Phone } from "../src/sim/phone.ts";
import type { Simulator } from "../src/sim/sim.ts";
import { encodeWav } from "../src/sim/sound.ts";
import { runUnitTests } from "../src/tools/test.ts";
import { runTest, testNames, type TestResult } from "../src/tools/unit-tests.ts";
import type { BitmapNat } from "../src/toybox/graphics.ts";
import { storageKey, storedKey } from "../src/toybox/ui.ts";
import { MChar, MFloat, MLong } from "../src/vm/values.ts";
import { typeName } from "../src/web/debug/objects.ts";
import { markOnly, pixelNumbers } from "../src/web/debug/palette.ts";
import { appFacts } from "../src/web/app-facts.ts";
import { unpackApp, unpackAside } from "../src/web/bundle.ts";
import { browserScript, exportWeb, packWebApp, type WebExportOptions } from "../src/web/export.ts";
import { faceKnobs, KNOBS, knobsFor, readKnob, settingOf, travel, turnKnob } from "../src/web/knobs.ts";
import { boldParts } from "../src/web/bold.ts";
import { keyLabels } from "../src/web/keyboard.ts";
import { capsFor, fingerAt, pageKeys, placeOf, readKeyTarget, SIDES } from "../src/web/keys.ts";
import { type Pose, poseOfPhone, Tilt } from "../src/web/motion.ts";
import { checkSwipeButtons, highlightsOn, ownRoutes, parseControls, pictureUrl, readSettings, surround, watchShop } from "../src/web/settings.ts";
import type { Player } from "../src/web/player.ts";
import { sharedPrg } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..");
const CLI = join(ROOT, "src", "cli.ts");
const tmp = mkdtempSync(join(tmpdir(), "mj-web-export-"));
const SEED = 12345;
const prgs: Record<string, string> = {};
let openApp: (packed: string) => Player;

beforeAll(async () => {
  for (const name of ["basic", "semantics", "zones", "textpicker", "processes", "complications", "web", "hazards", "voice"] as const) prgs[name] = sharedPrg(`fixtures/${name}`);
  for (const name of ["station", "steps", "tictactoe"] as const) prgs[name] = sharedPrg(`demos/${name}`);
  const script = join(tmp, "player.js");
  writeFileSync(script, await browserScript("player.ts"));
  ({ openApp } = (await import(script)) as { openApp: typeof openApp });
});

afterAll(() => rmSync(tmp, { recursive: true, force: true }));

async function exported(name: string, options: Partial<WebExportOptions> = {}) {
  const session = new Session(prgs[name]!, {}).start();
  const out = join(tmp, `${name}.html`);
  const result = await exportWeb(session.sim, out, { title: name, ...options });
  const html = readFileSync(out, "utf8");
  expect(html).not.toContain("getUserMedia");
  const packed = /<script id="mj-app"[^>]*>([^<]+)</.exec(html)![1]!;
  return { html, packed, result };
}

async function bothWays(name: string) {
  const mj = new Session(prgs[name]!, { logFile: false }).sim;
  const { packed } = await exported(name, { garminFonts: true });
  const page = openApp(packed).launch({ epochS: mj.epochS, timezone: mj.watch.timezone, randomSeed: SEED });
  page.randomSalt = mj.randomSalt;
  return { mj, page };
}

const lines = (sim: Simulator) => sim.log.map((l) => l.text);

function heardBy(sim: Simulator) {
  return (input: () => void) => {
    const from = sim.log.length;
    input();
    sim.runFor(300);
    return lines(sim).slice(from);
  };
}

test("the page's simulator prints what mj prints, cryptography included", async () => {
  const { mj, page } = await bothWays("semantics");
  for (const sim of [mj, page]) {
    sim.start();
    sim.runFor(3000);
  }
  expect(lines(mj).some((l) => l.startsWith("hmac.sha256 = "))).toBe(true);
  expect(lines(page)).toEqual(lines(mj));
});

test("the page draws the same pixels at the same watch time as mj", async () => {
  const { mj, page } = await bothWays("basic");
  for (const sim of [mj, page]) {
    sim.start();
    sim.runFor(500);
    sim.pressKey("enter");
    sim.runFor(700);
  }
  expect(page.clock).toBe(mj.clock);
  expect(page.frameCount).toBe(mj.frameCount);
  expect(Buffer.compare(Buffer.from(page.screenshot().px.buffer), Buffer.from(mj.screenshot().px.buffer))).toBe(0);
});

test("--mic puts a recording in the page, and the app hears it as in mj, after a restart too", async () => {
  const mic = join(tmp, "mic.wav");
  writeFileSync(mic, encodeWav(Float32Array.from({ length: 32000 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / 16000)), 16000));
  const heardOverLte = (sim: Simulator) => {
    sim.lte = { net: new Phone({ routes: [{ url: "https://voice.test/up", json: { ok: true } }] }), state: "standby", lastUseUs: 0, onUpdate: null };
    sim.start();
    sim.runFor(6000);
    return lines(sim).filter((l) => l.startsWith("data "));
  };
  const inMj = heardOverLte(new Session(prgs.voice!, { logFile: false, mic }).sim);
  const { packed, result } = await exported("voice", { mic }), player = openApp(packed);
  const open = (p: Player) => p.launch({ epochS: 0, timezone: "UTC", randomSeed: SEED });
  expect(inMj.length).toBeGreaterThan(1);
  expect(inMj.every((l) => Number(l.split(" ")[3]) > 16000)).toBe(true);
  expect(heardOverLte(open(player))).toEqual(inMj);
  expect(heardOverLte(open(player))).toEqual(inMj);
  expect(result.microphone).toBe("recording");

  const without = await exported("voice");
  expect(without.result.microphone).toBe("silent");
  expect(heardOverLte(open(openApp(without.packed))).every((l) => l.includes(" peak 0 "))).toBe(true);
});

test("--mic stops the export when the app can't record or the file can't be read", async () => {
  const text = join(tmp, "not-a.wav");
  writeFileSync(text, "hello");
  await expect(exported("voice", { mic: text })).rejects.toThrow("not a PCM WAV file");
  await expect(exported("voice", { mic: join(tmp, "missing.wav") })).rejects.toThrow("there is no");
  await expect(exported("basic", { mic: text })).rejects.toThrow("AudioInput permission");
});

test("a page to publish has no source path, signature or Garmin font", async () => {
  const { html, packed, result } = await exported("basic", { title: `Tom & "Jo"` });
  const app = unpackApp(packed);
  for (const [name, bytes] of Object.entries({ page: Buffer.from(html), prg: app.prg, info: Buffer.from(JSON.stringify(app.info)) })) {
    for (const secret of [ROOT, homedir()]) expect({ name, secret, found: Buffer.from(bytes).includes(secret) }).toEqual({ name, secret, found: false });
  }
  const sections = new Session(prgs.basic!, {}).sim.prg.sections.map((s) => s.sentinel);
  expect(sections).toContain(SECTION.DEVELOPER_SIGNATURE);
  const tag = Buffer.alloc(4);
  tag.writeUInt32BE(SECTION.DEVELOPER_SIGNATURE);
  expect(Buffer.from(app.prg).includes(tag)).toBe(false);
  expect(Object.keys(app.fonts).filter((f) => !f.startsWith("Roboto"))).toEqual([]);
  expect(result.standIns.length).toBeGreaterThan(0);
  expect(html).toContain("<title>Tom &#38; &#34;Jo&#34;</title>");
});

test("only --debug puts the app's source in the page, without the folders it came from", async () => {
  expect(unpackApp((await exported("basic")).packed).info.debug).toBeUndefined();
  const { info } = unpackApp((await exported("basic", { debug: true })).packed);
  const { files, lines: places, locals } = info.debug!;
  const source = readdirSync(join(ROOT, "fixtures", "basic", "source")).filter((f) => f.endsWith(".mc"));
  for (const name of source) expect(files[name]).toBe(readFileSync(join(ROOT, "fixtures", "basic", "source", name), "utf8"));
  expect(places.some((l) => l.file === source[0])).toBe(true);
  expect(locals.length).toBeGreaterThan(0);
  expect([ROOT, homedir()].filter((secret) => JSON.stringify(info).includes(secret))).toEqual([]);
});

test("--no-source keeps DevTools and leaves out the code and the tests", async () => {
  const { packed, result } = await exported("basic", { debug: true, noSource: true });
  const { info, tests } = unpackApp(packed);
  expect({ files: info.debug!.files, lint: info.debug!.lint, sourceFiles: result.sourceFiles, tests }).toEqual({ files: {}, lint: undefined, sourceFiles: 0, tests: undefined });
  expect(info.debug!.lines.length).toBeGreaterThan(0);
  const cli = (...flags: string[]) => Bun.spawnSync(["bun", join(ROOT, "src", "cli.ts"), "web", prgs.basic!, join(tmpdir(), "never.html"), ...flags]).stderr.toString();
  expect(cli("--no-source")).toContain("--no-source goes with --debug");
  expect(cli("--debug", "--tests", "--no-source")).toContain("not with --tests");
});

test("the loading ring counts everything that arrives after it", async () => {
  const { html } = await exported("basic"), [ring, ...after] = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
  expect(Number(/page = (\d+)/.exec(ring!)![1])).toBe(after.reduce((sum, text) => sum + text.length, 0));
});

test("--split puts the same app in a file beside a small page", async () => {
  const whole = await exported("basic");
  const out = join(tmp, "split.html"), { beside } = await exportWeb(new Session(prgs.basic!, {}).start().sim, out, { title: "basic", split: true });
  const html = readFileSync(out, "utf8"), files = JSON.parse(/files = (\{.*?\}\}),/.exec(html)![1]!) as Record<string, { url: string; bytes: number }>;
  expect(html).not.toContain(whole.packed);
  expect(Object.values(files).map((f) => [join(tmp, f.url.split("?")[0]!), f.bytes])).toEqual(beside.map((path) => [path, statSync(path).size]));
  const { info, prg } = await unpackAside(readFileSync(beside[0]!));
  expect([info.title, prg]).toEqual(["basic", unpackApp(whole.packed).prg]);
});

test("the page and its browser tab show the app's launcher icon", async () => {
  const { html } = await exported("processes");
  const source = decodePNG(readFileSync(join(ROOT, "fixtures", "processes", "resources", "drawables", "icon.png")));
  for (const tag of [/<img id="icon" src="data:image\/png;base64,([^"]+)"/, /<link rel="icon" href="data:image\/png;base64,([^"]+)"/]) {
    const shown = decodePNG(Buffer.from(tag.exec(html)![1]!, "base64"));
    const middle = ({ px, w, h }: Canvas) => px[(h >> 1) * w + (w >> 1)]!;
    for (const shift of [0, 8, 16]) expect(Math.abs(((middle(shown) >>> shift) & 255) - ((middle(source) >>> shift) & 255))).toBeLessThan(8);
  }
});

test("a background service runs in the page, and the page hears that it saved something", async () => {
  const { page } = await bothWays("processes");
  page.start();
  page.runFor(2000);
  expect(lines(page)).toContain("data {runs=>1}");
  expect(page.storage.get("runs")).toBe(1);
  expect(page.storageWrites).toBe(1);
});

test("a font drawn as Roboto keeps the line height and digit width of Garmin's", async () => {
  const { sim } = new Session(prgs.basic!, {});
  const { packed } = await exported("basic");
  const { fontMetricsFor } = await import("../src/toybox/graphics.ts");
  const real = sim.profile.fonts.map((_, i) => fontMetricsFor(sim, i));
  const { profile } = unpackApp(packed).info;
  const dir = join(sim.profile.fonts[0]!.file, "..");
  sim.profile.fonts = profile.fonts.map((f) => ({ ...f, file: join(dir, f.file) }));
  const drawn = sim.profile.fonts.map((_, i) => fontMetricsFor(sim, i));
  expect(drawn.map((f) => f.height)).toEqual(real.map((f) => f.height));
  drawn.forEach((f, i) => expect(Math.abs(f.width("0123456789") - real[i]!.width("0123456789"))).toBeLessThanOrEqual(5));
});

test("a page carries a font the app names inside an array", async () => {
  const { packed } = await exported("station");
  expect(Object.keys(unpackApp(packed).fonts)).toContain("RobotoCondensed-Bold.ttf");
});

test("a glyph whose strokes overlap has no hole where they cross", () => {
  const { w, h, hits } = new Font({ file: join(ciqHome(), "Fonts", "Roboto-Medium.ttf"), emPx: 90 }).glyph("+".codePointAt(0)!).shape!;
  expect(hits[(h >> 1) * w + (w >> 1)]).toBe(8);
});

test("two watches in a page play each other over ANT, and one that leaves is missed", async () => {
  const { packed, result } = await exported("tictactoe", { page: { watches: 2 } });
  expect(result.watches).toBe(2);
  const player = openApp(packed), visitor = { epochS: 1.8e9, timezone: "UTC", randomSeed: SEED };
  const host = player.launch(visitor);
  host.start();
  host.runFor(3000);
  const guest = player.launch(visitor, host);
  host.group = guest.group = [host, guest];
  guest.start();
  expect(guest.timeS()).toBe(host.timeS());
  host.keyDown("enter")();
  guest.keyDown("down")();
  host.runFor(2000);
  host.touchDown(232, 243).lift();
  host.runFor(1000);
  expect(lines(host)).toContain("O joined");
  expect(lines(guest)).toContain("joined X");
  const cross = (sim: Simulator) => sim.screenshot().px[243 * sim.profile.width + 232]! & 0xffffff;
  expect(cross(host)).toBeGreaterThan(0);
  expect(cross(guest)).toBe(cross(host));
  host.air.leave(host);
  host.runFor(5000);
  expect(lines(guest)).toContain("lost X, looking again");
});

test("a page offers a second watch only for an app that uses ANT", async () => {
  expect((await exported("basic")).result.watches).toBeUndefined();
  expect((await exported("tictactoe")).result.watches).toBe(1);
  expect(exported("basic", { page: { watches: 2 } })).rejects.toThrow("Ant permission");
});

test("--url adds a link preview whose picture sits beside the page", async () => {
  const { html, result } = await exported("basic", { page: { url: "https://example.com/game" } });
  expect(result.card).toBe(join(tmp, "basic.png"));
  expect(html).toContain('<meta property="og:image" content="https://example.com/game/basic.png">');
  expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
  expect(readFileSync(result.card!).readUInt32BE(16)).toBe(1200);
});

test("--controls names what each input does, and only inputs the watch has", () => {
  const profile = loadProfile();
  expect(parseControls("up=Jump, Hold up = Pause, start=Fire, touch=Tap to aim", profile)).toEqual({ up: "Jump", "hold up": "Pause", enter: "Fire", touch: "Tap to aim" });
  expect(() => parseControls("jump", profile)).toThrow("--controls takes input=action pairs");
  expect(() => parseControls("trigger=Fire", profile)).toThrow('the controls name "trigger"');
  expect(() => parseControls("up=Jump", { ...profile, buttons: [{ id: "enter" }] })).toThrow(`which ${profile.id} doesn't have`);
});

test("web.json sets the page's words, links and colours, and a flag beats it", () => {
  const app = join(tmp, "app"), out = join(tmp, "own.html");
  mkdirSync(join(app, "bin"), { recursive: true });
  copyFileSync(prgs.basic!, join(app, "bin", "app.prg"));
  writeFileSync(join(app, "web.json"), JSON.stringify({ title: "Own", about: "Jump <far>.", controls: { up: "Jump", start: "Fire" }, get: "https://github.com/a/b", links: [{ text: "Blog", url: "https://example.com/" }, { text: "More games", url: "https://games.example.com/" }], url: "https://games.example.com/own/", background: "#ffffff" }));
  const r = Bun.spawnSync(["bun", CLI, "web", app, out, "--controls", "up=Hop"], { cwd: ROOT });
  expect(r.stderr.toString()).not.toContain("Error");
  const html = readFileSync(out, "utf8");
  for (const part of ["<title>Own</title>", "Jump &#60;far&#62;.", "--bg: #ffffff; --fg: #16181b"]) expect(html).toContain(part);
  const links = [.../<nav id="links">(.*?)<\/nav>/s.exec(html)![1]!.matchAll(/<a href="([^"]+)"([^>]*)>([^<]+)(.*?)<\/a>/g)].map(([, url, attributes, text, icon]) => [text, url, attributes!.includes('target="_blank"'), icon!.includes('aria-label="(opens in a new tab)"')]);
  expect(links).toEqual([
    ["Get it on GitHub", "https://github.com/a/b", true, true],
    ["Get the watch", expect.stringContaining("garmin.com"), true, true],
    ["Blog", "https://example.com/", true, true],
    ["More games", "https://games.example.com/", false, false],
  ]);
  expect(html).toMatch(/<a [^>]*title="This is a real Garmin watch app[^"]*"[^>]*>Get the watch/);
  expect(unpackApp(/<script id="mj-app"[^>]*>([^<]+)</.exec(html)![1]!).info.controls).toEqual({ up: "Hop", enter: "Fire" });
});

test("a dark page darkens around the watch, and a light one keeps its colour", () => {
  expect(surround("#0f172a")).toEqual({ middle: "#0b101d", edge: "#060910" });
  expect(surround("#ffffff").edge).toBe("#ffffff");
});

test("web.json says what is wrong with it", () => {
  const read = (settings: unknown) => () => {
    const file = join(tmp, "bad.json");
    writeFileSync(file, JSON.stringify(settings));
    readSettings(file);
  };
  expect(read({ colour: "#ffffff" })).toThrow('"colour" isn\'t a setting');
  expect(read({ accent: "red" })).toThrow('"accent" takes a colour');
  expect(read({ get: "javascript:alert(1)" })).toThrow('"get" takes a web address');
  expect(read({ controls: { trigger: "Fire" } })).toThrow('the controls name "trigger"');
  expect(read({ keys: { ww: "top" } })).toThrow('the keys name "ww"');
  expect(read({ keys: { w: "ceiling" } })).toThrow('the keys give "ceiling"');
  expect(read({ keys: { w: "120% 10%" } })).toThrow('the keys give "120% 10%"');
});

test("web.json's keys touch the screen and press buttons, and only ones the watch has", async () => {
  const file = join(tmp, "keys.json");
  writeFileSync(file, JSON.stringify({ keys: { W: "top", q: "20% 70%", j: "up", space: "start" }, controls: { top: "Jump" } }));
  const page = readSettings(file);
  expect(page).toEqual({ keys: { w: { y: 0.15 }, q: { x: 0.2, y: 0.7 }, j: { button: "up" }, " ": { button: "enter" } }, controls: { top: "Jump" } });
  const { sim } = new Session(prgs.basic!, {});
  const packed = (touch: boolean) => {
    sim.profile.touch = touch;
    return unpackApp(packWebApp(sim, { title: "Keys", page }).app).info;
  };
  expect(packed(true)).toMatchObject({ keys: page.keys!, controls: { top: "Jump" } });
  expect(packed(false).keys).toEqual({ j: { button: "up" }, " ": { button: "enter" } });
  expect(packed(false).controls).toEqual({});
});

test("two sides held make a corner, the newest side wins, and an exact spot stays exact", () => {
  const { left, right, top } = SIDES as Record<"left" | "right" | "top", { x?: number; y?: number }>;
  expect(fingerAt([right])).toEqual([0.8, 0.5]);
  expect(fingerAt([right, top])).toEqual([0.8, 0.15]);
  expect(fingerAt([left, top, right])).toEqual([0.8, 0.15]);
  expect(fingerAt([right, readKeyTarget("20% 70%") as { x: number; y: number }])).toEqual([0.2, 0.7]);
  for (const x of [left.x!, right.x!]) for (const y of [SIDES.top!.y!, SIDES.bottom!.y!]) expect(Math.hypot(x - 0.5, y - 0.5)).toBeLessThan(0.5);
});

test("a key can tap or swipe, and the page's controls name a swipe", () => {
  expect(["top 6%", "bottom 5%", "right 10%"].map(readKeyTarget)).toEqual([{ y: 0.06 }, { y: 0.95 }, { x: 0.9 }]);
  const low = readKeyTarget("bottom 5%") as { y: number };
  expect([fingerAt([low, SIDES.right!]), fingerAt([SIDES.right!, low])]).toEqual([[0.8, 0.95], [0.8, 0.95]]);
  expect(() => readKeyTarget("top 101%")).toThrow("distance in from a side");
  expect(["tap left", "Tap 20% 70%", "swipe up"].map(readKeyTarget)).toEqual([{ x: 0.2, liftsAtOnce: true }, { x: 0.2, y: 0.7, liftsAtOnce: true }, { swipe: "up" }]);
  expect(["left", "tap left", "20% 70%", "swipe up", "start"].map((text) => placeOf(readKeyTarget(text)))).toEqual(["left", "left", "20% 70%", "swipe up", "enter"]);
  expect(() => readKeyTarget("tap start")).toThrow("a place on the screen");
  expect(() => readKeyTarget("swipe away")).toThrow('"swipe left"');
  expect(parseControls("swipe up=Rise", loadProfile())).toEqual({ "swipe up": "Rise" });
  const labels = keyLabels(loadProfile(), { l: { swipe: "left" }, i: { swipe: "up" } }, { "swipe up": "Rise" }, {});
  expect(labels).toEqual({ l: { text: "Swipe left" }, i: { text: "Rise" } });
});

test("Ctrl is no Start beside letter keys, because the browser closes the tab on Ctrl and W", () => {
  expect(pageKeys({})).toHaveProperty("control");
  expect(pageKeys({ "1": { button: "up" } })).toHaveProperty("control");
  expect(pageKeys({ w: SIDES.top! })).not.toHaveProperty("control");
  expect(capsFor("enter", {})).toEqual(["enter", "control"]);
  expect(capsFor("up", { j: { button: "up" } })).toEqual(["j", "arrowup"]);
  expect(capsFor("light", { l: { button: "enter" } })).toEqual([]);
});

test("a storage key reads back as the value it was saved under", () => {
  const vm = new Session(prgs.basic!, { logFile: false }).sim.vm;
  const keys = [7, -3, true, "best", "#7", "prop:x", "\\", new MLong(5n), new MFloat(1.5), new MChar(65)];
  expect(keys.map((k) => vm.str(storedKey(storageKey(k)!)))).toEqual(keys.map((k) => vm.str(k)));
  expect(keys.map((k) => typeName(storedKey(storageKey(k)!)))).toEqual(keys.map(typeName));
});

test("the watch link searches Garmin's shop for the model alone", () => {
  const query = (name: string) => new URL(watchShop(name)).searchParams.get("query");
  expect(["fēnix® 9 Pro 51mm", "epix™ (Gen 2) / quatix® 7 Sapphire", "vívoactive® 5"].map(query)).toEqual(["fenix 9 Pro", "epix (Gen 2)", "vivoactive 5"]);
});

test("a page offers a menu only for an app that has one", () => {
  const offers = (name: string) => appFacts(new Session(prgs[name]!, { logFile: false }).sim).menu;
  expect({ textpicker: offers("textpicker"), zones: offers("zones") }).toEqual({ textpicker: true, zones: false });
});

test("a page says to touch the screen only for an app that handles touch", () => {
  const touch = (name: string) => appFacts(new Session(prgs[name]!, { logFile: false }).sim).touch;
  expect({ tictactoe: touch("tictactoe"), steps: touch("steps"), station: touch("station") }).toEqual({ tictactoe: true, steps: false, station: false });
});

test("the keyboard names what each key does, and leaves out what the watch can't do", () => {
  const profile = loadProfile(), own = { a: readKeyTarget("left"), k: readKeyTarget("down"), m: readKeyTarget("middle"), t: readKeyTarget("20% 70%") };
  const labels = keyLabels(profile, pageKeys(own), { left: "Run", down: "Grenade" }, { down: "data:grenade" });
  expect(labels).toMatchObject({ a: { text: "Run" }, arrowleft: { text: "Run" }, arrowright: { text: "Touch right" }, k: { text: "Grenade", icon: "data:grenade" }, arrowdown: { text: "Grenade" }, enter: { text: "Start" }, m: { text: "Touch" }, t: { text: "Touch" } });
  const plain = keyLabels({ ...profile, touch: false, buttons: profile.buttons.filter(({ id }) => id !== "up") }, pageKeys({}), {}, {});
  expect(Object.keys(plain).sort()).toEqual([" ", "arrowdown", "backspace", "control", "enter", "escape"]);
});

test("web.json puts a picture on a button or a side of the screen, from the app's own folder", async () => {
  const app = mkdtempSync(join(tmp, "icons-")), file = join(app, "web.json"), dot = "<svg xmlns='http://www.w3.org/2000/svg'/>", url = `data:image/svg+xml;base64,${btoa(dot)}`;
  writeFileSync(join(app, "dot.svg"), dot);
  writeFileSync(join(app, "huge.png"), new Uint8Array(200_000));
  writeFileSync(join(tmp, "yours.svg"), dot);
  const read = (icons: object) => { writeFileSync(file, JSON.stringify({ icons })); return readSettings(file); };
  const page = read({ start: "dot.svg", left: url });
  expect(page.icons).toEqual({ enter: url, left: url });
  expect(unpackApp((await exported("basic", { page })).packed).info.icons).toEqual({ enter: url, left: url });
  expect(() => read({ up: "../yours.svg" })).toThrow("outside the app's folder");
  expect(() => read({ up: "none.svg" })).toThrow("there is no");
  expect(() => read({ up: "web.json" })).toThrow('"icons" takes .png');
  expect(() => read({ up: "huge.png" })).toThrow("196 KB");
  expect(() => read({ "hold up": "dot.svg" })).toThrow('can\'t draw one for "hold up"');
});

test("web.json points out the controls that matter most", async () => {
  const file = join(tmp, "highlight.json"), profile = loadProfile();
  const read = (settings: object) => { writeFileSync(file, JSON.stringify(settings)); return readSettings(file); };
  const page = read({ highlight: ["start", "touch", "left"] });
  expect(unpackApp((await exported("basic", { page })).packed).info.highlight).toEqual(["enter", "touch", "left"]);
  expect(highlightsOn({ ...profile, touch: false }, page.highlight!)).toEqual(["enter"]);
  const labels = keyLabels(profile, pageKeys({ a: readKeyTarget("left") }), {}, {}, page.highlight);
  expect([labels.a?.main, labels.enter?.main, labels.escape?.main]).toEqual([true, true, undefined]);
  expect(() => read({ highlight: "start" })).toThrow('"highlight" takes a list');
  expect(() => read({ highlight: ["trigger"] })).toThrow('the controls name "trigger"');
  expect(() => read({ highlight: ["hold up"] })).toThrow('can\'t point out "hold up"');
  const swipe = read({ highlight: ["swipe up"], controls: { "swipe up": "Next camera", bottom: "Duck" } });
  expect(unpackApp((await exported("basic", { page: swipe })).packed).info.highlight).toEqual(["swipe up"]);
  for (const other of [{ controls: { top: "Jump" } }, { icons: { top: "data:image/png;base64,AAAA" } }, { keys: { w: "top" } }, { highlight: ["swipe up", "top"] }]) {
    expect(() => checkSwipeButtons(read({ highlight: ["swipe up"], ...other }))).toThrow('at the watch\'s top edge, and another setting uses "top"');
  }
});

test("about and the touch control take bold words and new lines, and the link preview gets plain text", async () => {
  const file = join(tmp, "bold.json"), profile = loadProfile();
  const read = (settings: object) => { writeFileSync(file, JSON.stringify(settings)); return readSettings(file); };
  const { html } = await exported("basic", { page: read({ about: "**Tap <far>** to jump.\nRun." }) });
  expect(html).toContain('<p id="about"><strong>Tap &#60;far&#62;</strong> to jump.\nRun.</p>');
  expect(html).toContain('content="Tap &#60;far&#62; to jump. Run."');
  expect(boldParts("a **b** c")).toEqual([{ text: "a ", bold: false }, { text: "b", bold: true }, { text: " c", bold: false }]);
  expect(() => read({ about: "**Tap" })).toThrow("without its partner");
  expect(() => read({ controls: { touch: "Tap** to jump" } })).toThrow("without its partner");
  expect(() => parseControls("touch=**Tap", profile)).toThrow("without its partner");
  expect(read({ controls: { up: "2 ** 3" } }).controls).toEqual({ up: "2 ** 3" });
});

test("web.json puts a cursor of the app's own over the screen", async () => {
  const app = mkdtempSync(join(tmp, "cursor-")), file = join(app, "web.json"), svg = (size: string) => `<svg xmlns="http://www.w3.org/2000/svg" ${size}/>`, good = svg('width="64" height="64"');
  writeFileSync(join(app, "aim.svg"), good);
  writeFileSync(join(app, "unsized.svg"), svg('viewBox="0 0 64 64" stroke-width="64"'));
  writeFileSync(join(app, "aim.png"), new Canvas(64, 64, true).toPNG());
  writeFileSync(join(app, "small.png"), new Canvas(32, 32, true).toPNG());
  const read = (cursor: string) => { writeFileSync(file, JSON.stringify({ cursor })); return readSettings(file); };
  expect((await exported("basic", { page: read("aim.svg") })).html).toContain(`--cursor: url("data:image/svg+xml;base64,${btoa(good)}") 32 32, crosshair;`);
  expect((await exported("basic")).html).not.toContain("--cursor:");
  expect(read("aim.png").cursor).toStartWith("data:image/png;base64,");
  expect(() => read("small.png")).toThrow("32 by 32 pixels: make it 64 by 64");
  expect(() => read("unsized.svg")).toThrow("give its <svg> a width and a height");
  expect(() => read("web.json")).toThrow('"cursor" takes a .png or .svg');
});

test("a page offers the controls of its kind of app", () => {
  const facts = (name: string) => {
    const { kind, glance, web, tilt } = appFacts(new Session(prgs[name]!, { logFile: false }).sim);
    return { kind, glance, web, tilt };
  };
  expect(facts("processes")).toEqual({ kind: "app", glance: true, web: false, tilt: false });
  expect(facts("complications")).toEqual({ kind: "face", glance: false, web: false, tilt: false });
  expect(facts("web")).toEqual({ kind: "app", glance: false, web: true, tilt: false });
});

test("the Simulate panel offers what an app reads, and not its own fields of the same name", () => {
  expect(knobsFor(["System.getTimer"], new Set(["speed", "battery"]))).toEqual([]);
  expect(knobsFor(["Position.getInfo", "System.getSystemStats"], new Set(["speed", "battery"]))).toEqual(["battery", "speed"]);
  expect(knobsFor(["Complications.getComplication"], new Set())).toContain("weather.condition");
  expect(knobsFor(["UserProfile.getProfile"], new Set(["upcomingSleepTime"]))).toEqual(["profile.upcomingSleepTime"]);
  expect(knobsFor(["UserProfile.getProfile"], new Set(["wakeTime", "upcomingWakeTime"]))).toEqual(["profile.wakeTime", "profile.upcomingWakeTime"]);
});

test("setting a usual bedtime leaves the next bedtime empty until the user sets it", () => {
  const { sim } = new Session(prgs.basic!);
  turnKnob(sim, "profile.sleepTime", "17:00");
  expect(readKnob(sim, "profile.upcomingSleepTime")).toBe("none");
  turnKnob(sim, "profile.upcomingSleepTime", "00:00");
  expect(readKnob(sim, "profile.upcomingSleepTime")).toBe("00:00");
  expect(readKnob(sim, "profile.sleepTime")).toBe("17:00");
  turnKnob(sim, "profile.upcomingSleepTime", "none");
  expect(readKnob(sim, "profile.upcomingSleepTime")).toBe("none");
});

test("every value the panel sets reads back", () => {
  const { sim } = new Session(prgs.basic!, { logFile: false });
  const texts: Record<string, string> = { timezone: "Europe/London", "profile.sleepTime": "23:15", "profile.wakeTime": "06:05", "profile.upcomingSleepTime": "22:45", "profile.upcomingWakeTime": "07:15", heartRateZones: "90, 110, 130, 150, 170, 185", "hourly.temperature": "12, 14, 11", "daily.highTemperature": "20, 21, 19, 18, 17", activityHistory: "running 5000 1800 2026-12-20T07:00:00, cycling - 3600 -", installedApps: "store-id://2c8f3d4e-5a6b-47c8-b9d0-e1f2a3b4c5d6", complications: "sleepscore 80, recoverytime 120" };
  const samples = { switch: ["true", "false"], choice: ["3"], time: ["2026-12-20T10:09:30"], place: ["51.50074, -0.12462"] };
  for (const [key, { control }] of Object.entries(KNOBS)) {
    for (const value of control.kind === "range" ? [String(control.min), String(control.max)] : control.kind === "text" ? [texts[key] ?? "31, 12, 5"] : samples[control.kind]) {
      turnKnob(sim, key, value);
      const read = readKnob(sim, key);
      // A list shorter than the forecast leaves its later rows alone.
      expect([key, control.kind === "text" ? read.slice(0, value.length) : read]).toEqual([key, value]);
    }
  }
});

test("a watch face's own settings can be changed as on the watch, and a wrong list changes nothing", () => {
  const { sim } = new Session(prgs.basic!, { logFile: false });
  const face = { styles: [1, 2], defaultStyle: 1, complications: [{ id: 7, types: [1, 2], defaultType: 1 }], accentColors: [0xff0000, 0x00ff00], defaultAccent: 0xff0000, complicationColors: [], defaultComplicationColor: null };
  sim.prg.watchFaceConfig = face;
  expect(faceKnobs(face)).toEqual(["watchFace.styleId", "watchFace.accentColor", "watchFace.complicationColor", "watchFace.complication.7"]);
  expect(settingOf("watchFace.complication.7", face).control).toEqual({ kind: "choice", choices: { 1: "Battery", 2: "Steps", none: "None" } });
  for (const [key, was, now] of [["styleId", "1", "2"], ["accentColor", "16711680", "65280"], ["complicationColor", "none", "255"], ["complication.7", "1", "none"]] as const) {
    expect(readKnob(sim, `watchFace.${key}`)).toBe(was);
    turnKnob(sim, `watchFace.${key}`, now);
    expect(readKnob(sim, `watchFace.${key}`)).toBe(now);
  }
  turnKnob(sim, "complications", "sleepScore 80");
  expect(() => turnKnob(sim, "complications", "steps 4, nonsense 3")).toThrow("no such complication");
  expect(readKnob(sim, "complications")).toBe("sleepscore 80");
});

test("a watch with a speed travels along its heading while GPS is on", () => {
  const { sim } = new Session(prgs.basic!, { logFile: false });
  Object.assign(sim.watch, { location: [60, 0], speed: 10 });
  sim.sensor.heading = Math.PI / 2;
  travel(sim, 3600);
  expect(sim.watch.location).toEqual([60, 0]);
  sim.watch.gps = true;
  travel(sim, 3600);
  const [lat, lon] = sim.watch.location;
  expect(lat).toBeCloseTo(60, 6);
  expect(lon).toBeCloseTo(36_000 / (111_320 / 2), 3);
});

test("a tilted phone and the page's own tilt read the same to the app", () => {
  const felt = (use: (tilt: Tilt) => void) => { let last: Pose | null = null; use(new Tilt((pose) => { last = pose; })); return last!.accel.map((v) => v + 0); };
  const phone = (beta: number, gamma: number, turned = 0) => poseOfPhone(0, beta, gamma, turned).accel.map((v) => v + 0);
  expect(phone(0, 0)).toEqual([0, 0, -1000]);
  expect(felt((t) => t.layAt({ pitch: 0, roll: 90 }))).toEqual([1000, 0, 0]);
  expect(felt((t) => t.layAt({ pitch: 40, roll: 0 }))).toEqual(phone(40, 0));
  expect(felt((t) => t.layAt({ pitch: 180, roll: 0 }))).toEqual([0, 0, 1000]);
  expect(felt((t) => { t.dragBy({ pitch: 0, roll: 45 }); t.step(1); })).toEqual(phone(0, 45));
  expect(phone(-45, 0, 90)).toEqual(phone(0, -45));
});

test("a watch let go of returns to where DevTools laid it", () => {
  const tilt = new Tilt(() => {});
  tilt.layAt({ pitch: 40, roll: 0 });
  tilt.dragBy({ pitch: 200, roll: 10 });
  tilt.step(1);
  expect(tilt.now).toEqual({ pitch: 100, roll: 10 });
  tilt.letGo();
  tilt.step(1);
  expect(tilt.now).toEqual({ pitch: 40, roll: 0 });
});

test("a page shows a tilt control only when asked, and only for an app that reads the accelerometer", async () => {
  const plain = await exported("hazards"), asked = await exported("hazards", { page: { tilt: true } });
  expect([unpackApp(plain.packed).info.tiltControl, plain.result.hiddenTilt]).toEqual([false, true]);
  expect([unpackApp(asked.packed).info.tiltControl, asked.result.hiddenTilt]).toEqual([true, false]);
  await expect(exported("basic", { page: { tilt: true } })).rejects.toThrow("doesn't read the accelerometer");
});

test("a page offers its controls to an agent only when asked, or with DevTools", async () => {
  const offers = async (options: Partial<WebExportOptions>) => unpackApp((await exported("basic", options)).packed).info.webmcp;
  expect([await offers({}), await offers({ debug: true }), await offers({ page: { webmcp: true } }), await offers({ debug: true, page: { webmcp: false } })]).toEqual([false, true, true, false]);
});

test("a page carries its mocked web replies, files included, without the folder they came from", async () => {
  writeFileSync(join(tmp, "reply.bin"), "bytes");
  const { packed } = await exported("web", { link: { routesDir: tmp, routes: [{ url: "https://example.com/a", file: "reply.bin" }, { url: "https://example.com/b", json: { best: 42 } }] } });
  const { link } = unpackApp(packed).info;
  expect(link).toEqual({ routes: [{ url: "https://example.com/a", contentType: "application/octet-stream", base64: Buffer.from("bytes").toString("base64") }, { url: "https://example.com/b", json: { best: 42 } }] });
  let body = "";
  new Phone(link!).send({ method: "GET", url: "https://example.com/a", headers: {}, body: null }, (reply) => { if (reply.ok) body = new TextDecoder().decode(reply.body); });
  expect(body).toBe("bytes");
});

test("an app's own web.json can only put files from its folder in the page", () => {
  const app = mkdtempSync(join(tmp, "routes-")), settings = join(app, "web.json"), outside = join(tmp, "outside.json");
  const routes = (name: string, file: string) => { writeFileSync(join(app, name), JSON.stringify([{ url: "https://example.com/", file }])); return name; };
  writeFileSync(join(app, "reply.txt"), "hello");
  writeFileSync(outside, "[]");
  symlinkSync(outside, join(app, "link.json"));
  expect(ownRoutes(settings, routes("good.json", "reply.txt"))).toEndWith("good.json");
  for (const bad of ["../outside.json", outside, "link.json", routes("bad.json", "../outside.json")]) expect(() => ownRoutes(settings, bad)).toThrow("outside the app's folder");
});

test("the page carries the licence of everything in it, and none of the SDK's declarations", async () => {
  const { html, packed } = await exported("basic"), { api } = unpackApp(packed).info, words = (text: string) => text.replace(/\s+/g, " ").trim(), all = words(html);
  const { dependencies } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { dependencies: Record<string, string> };
  for (const name of Object.keys(dependencies)) {
    const licence = join(ROOT, "node_modules", name, "LICENSE");
    if (name !== "zod" && existsSync(licence)) expect(all).toContain(words(readFileSync(licence, "utf8")));
  }
  expect(all).toContain(words(readFileSync(join(ROOT, "LICENSE"), "utf8")));
  expect(html.trimEnd()).toEndWith("-->\n</body>\n</html>");
  const signatures = Object.entries(api.scopes).flatMap(([scope, members]) => Object.values(members).flatMap((m) => (m.signature === undefined ? [] : [[scope, m.signature] as const])));
  expect(signatures.length).toBeGreaterThan(1000);
  expect(signatures.filter(([scope, s]) => scope !== "Toybox.Graphics.Dc" && !/^\((_(, _)*)?\)$/.test(s))).toEqual([]);
  const { scopes } = loadApi();
  for (const [scope, members] of Object.entries(api.scopes)) for (const [name, m] of Object.entries(members)) if (m.signature) expect([scope, name, signatureArity(m.signature)]).toEqual([scope, name, signatureArity(scopes[scope]![name]!.signature!)]);
  expect(api.scopes["Toybox.Graphics.Dc"]!.drawLine!.signature).toBe("(x1, y1, x2, y2)");
});

test("a reply the browser fetches reaches the app when it arrives", () => {
  const asked: string[] = [];
  let arrive = (_: HttpResult) => {};
  const fetch = ({ url }: HttpRequest, reply: (res: HttpResult) => void) => { asked.push(url); arrive = reply; };
  const { sim } = new Session(prgs.web!, { logFile: false, phone: { live: true, allowHttp: true, fetch } }).start();
  sim.runFor(5000);
  expect(asked.length).toBe(1);
  const before = sim.log.length;
  arrive({ ok: true, status: 200, contentType: "application/json", body: new TextEncoder().encode('{"best":42}'), delayMs: 0, from: "live" });
  sim.runFor(5000);
  expect(sim.log[before]?.text).toContain('200 {"best":N42}');
  expect(asked.length).toBe(2);
});

test("DevTools' Tests tab runs the app's tests as mj test does", async () => {
  const dir = join(ROOT, "fixtures", "unittests"), prg = join(tmp, "tests.prg");
  const built = await buildAsync(dir, { out: prg, extraArgs: ["--unit-test"] });
  expect(built.ok).toBe(true);
  const { packed } = await exported("basic", { debug: true, tests: { prg: new Session(prg, {}).sim.prg, run: true } });
  const fresh = openApp(packed).forTests!;
  const told = (r: TestResult) => [r.name, r.status, r.detail, r.where?.replace("source/", "")];
  const names = testNames(fresh());
  expect(names).toHaveLength(7);
  const { results } = await runUnitTests(dir, { prg, jobs: 1 });
  expect(names.map((name, i) => told(runTest(fresh(), i, name)))).toEqual(results.map(told));
  expect(openApp((await exported("basic", { tests: { prg: new Session(prg, {}).sim.prg, run: true } })).packed).forTests).toBeUndefined();
});

test("mj web refuses a flag the page can't honour", () => {
  const r = Bun.spawnSync(["bun", CLI, "web", prgs.basic!, join(tmp, "x.html"), "--lte"], { cwd: ROOT });
  expect(r.exitCode).toBe(1);
  expect(r.stderr.toString()).toContain("can't put --lte in a page");
});

test("a button released later hears what a timed press hears", () => {
  const live = new Session(prgs.basic!, {}).start().sim, timed = new Session(prgs.basic!, {}).start().sim;
  for (const [ms, keys] of [[80, ["enter", "up"]], [900, ["up"]]] as const) {
    for (const key of keys) {
      const release = live.keyDown(key);
      live.runFor(ms);
      release();
      live.runFor(200);
      timed.pressKey(key, ms);
      timed.runFor(ms + 200);
    }
  }
  expect(lines(live).filter((l) => l.startsWith("KEY"))).toEqual(["KEY 4", "KEY 13", "KEY 7"]);
  expect(live.log).toEqual(timed.log);
});

test("a live finger taps, drags and presses zones as the watch reports them", () => {
  const { sim } = new Session(prgs.zones!, {}).start();
  const heard = heardBy(sim);
  const touch = (points: [number, number][], stepMs: number) => () => {
    const finger = sim.touchDown(...points[0]!);
    for (const p of points.slice(1)) {
      sim.runFor(stepMs);
      finger.move(...p);
    }
    sim.runFor(stepMs);
    finger.lift();
  };
  expect(heard(touch([[150, 200]], 80))).toEqual(["left plain>lit", "left lit>chosen", "left chosen>plain"]);
  expect(heard(touch([[250, 200]], 80))).toEqual(["button plain>lit", "nextPage", "button chosen>plain"]);
  expect(heard(touch([[150, 200], [250, 200], [350, 200]], 200))).toEqual(["left plain>lit", "drag0", "drag2", "left lit>plain"]);
  expect(heard(touch([[233, 420], [233, 422]], 80))).toEqual(["select", "tap"]);
  expect(heard(touch([[233, 420]], 900))).toEqual([]);
  expect(heard(touch([[233, 420], [233, 380], [233, 330]], 20))).toEqual(["drag0", "drag2", "nextPage"]);
  expect(sim.crash).toBeNull();
});

test("in a menu a live finger scrolls by dragging and picks the row it taps", () => {
  const { sim } = new Session(prgs.textpicker!, {}).start();
  const { width, height } = sim.profile;
  const heard = heardBy(sim);
  const [centre, nextRow] = [height / 2, height / 2 + height / 5];
  sim.pressKey("menu");
  sim.runFor(300);
  expect(heard(() => sim.touchDown(width / 2, nextRow).lift())).toEqual(["menu second"]);
  sim.pressKey("menu");
  sim.runFor(300);
  heard(() => {
    const finger = sim.touchDown(width / 2, nextRow);
    finger.move(width / 2, centre);
    finger.lift();
  });
  expect(sim.menuState()?.focus).toBe(1);
  expect(heard(() => sim.touchDown(width / 2, centre).lift())).toEqual(["menu second"]);
});

test("DevTools finds the number stored in each pixel, and marks only one number's pixels", () => {
  const red = 0xffff0000, blue = 0xff0000ff, clear = 0, stray = 0xff123456;
  const canvas = new Canvas(5, 1, true);
  canvas.px.set([red, blue, red, clear, stray]);
  const nat: BitmapNat = { canvas, kind: "buffered", paletted: true, palette: [clear, red, blue, red] };
  expect([...pixelNumbers(nat)]).toEqual([1, 2, 1, 0, -1]);
  expect([...markOnly(canvas.px, pixelNumbers(nat), 1)]).toEqual([0xffffe14d, 0x260000ff, 0xffffe14d, clear, 0x26123456]);

  const sameColourTwoNumbers = [1, 2, 3, 0, 0];
  nat.indices = Uint8Array.from(sameColourTwoNumbers);
  nat.indicesVersion = canvas.version;
  expect([...pixelNumbers(nat)]).toEqual(sameColourTwoNumbers);
});

test("exported pages carry a tailored CSP, no-referrer, split zip SHA-256, and cap inline icons", async () => {
  const plainPath = join(tmp, "csp-plain.html");
  await exportWeb(new Session(prgs.basic!, {}).start().sim, plainPath, { title: "basic" });
  const plainHtml = readFileSync(plainPath, "utf8");
  expect(plainHtml).toContain('<meta name="referrer" content="no-referrer">');
  expect(plainHtml).toContain("script-src 'unsafe-inline';");
  expect(plainHtml.includes("/watch?token=")).toBe(false);
  expect(plainHtml).toContain("connect-src 'none';");
  expect(plainHtml).toContain("object-src 'none'; base-uri 'none'; form-action 'none'");

  const splitPath = join(tmp, "csp-split.html");
  const split = await exportWeb(new Session(prgs.basic!, {}).start().sim, splitPath, { title: "basic", split: true });
  const splitHtml = readFileSync(splitPath, "utf8");
  const expectedHash = createHash("sha256").update(readFileSync(split.beside[0]!)).digest("hex");
  expect(splitHtml).toContain("connect-src 'self';");
  expect(splitHtml).toContain(`"sha256":"${expectedHash}"`);

  const webPath = join(tmp, "csp-web.html");
  await exportWeb(new Session(prgs.web!, {}).start().sim, webPath, { title: "web", debug: true, page: { devtools: "export default [];" } });
  const webHtml = readFileSync(webPath, "utf8");
  expect(webHtml).toContain("script-src 'unsafe-inline' data:;");
  expect(webHtml).toContain("connect-src 'none';");

  const directPath = join(tmp, "csp-direct.html");
  const direct = await exportWeb(new Session(prgs.basic!, {}).start().sim, directPath, { title: "basic", debug: true, sourceDir: null });
  expect(direct.sourceFiles).toBe(0);

  const huge = `data:image/png;base64,${"A".repeat(150_000)}`;
  expect(() => pictureUrl(join(tmp, "web.json"), huge)).toThrow("keep it under 100 KB");
});

test("a ByteArray turns into text under a browser's rule against decoding resizable buffers", () => {
  const decode = TextDecoder.prototype.decode;
  TextDecoder.prototype.decode = function (this: TextDecoder, input, options) {
    const buffer = ArrayBuffer.isView(input) ? input.buffer : input;
    if ((buffer as { resizable?: boolean } | undefined)?.resizable) throw new TypeError("The provided ArrayBuffer value must not be resizable");
    return decode.call(this, input, options);
  };
  try {
    const s = new Session(sharedPrg("fixtures/semantics")).start();
    s.run("wait 5s");
    expect(s.sim.crash).toBeNull();
    expect(s.sim.log.some((l) => l.text.startsWith("utf8.bom"))).toBe(true);
  } finally {
    TextDecoder.prototype.decode = decode;
  }
});
