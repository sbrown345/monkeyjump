import { afterAll, beforeAll, expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { type Canvas, decodePNG } from "../src/gfx/canvas.ts";
import { Font } from "../src/gfx/font.ts";
import { SECTION } from "../src/prg/reader.ts";
import { Session } from "../src/session.ts";
import { ciqHome, loadProfile } from "../src/sim/profile.ts";
import type { Simulator } from "../src/sim/sim.ts";
import { storageKey, storedKey } from "../src/toybox/ui.ts";
import { MChar, MFloat, MLong } from "../src/vm/values.ts";
import { typeName } from "../src/web/debug/objects.ts";
import { handlesMenu } from "../src/web/app-facts.ts";
import { unpackApp } from "../src/web/bundle.ts";
import { browserScript, exportWeb, type WebExportOptions } from "../src/web/export.ts";
import { parseControls, readSettings, watchShop } from "../src/web/settings.ts";
import type { Player } from "../src/web/player.ts";

const ROOT = join(import.meta.dir, "..");
const CLI = join(ROOT, "src", "cli.ts");
const tmp = mkdtempSync(join(tmpdir(), "mj-web-export-"));
const SEED = 12345;
const prgs: Record<string, string> = {};
let openApp: (packed: string) => Player;

beforeAll(async () => {
  for (const name of ["basic", "semantics", "zones", "textpicker", "processes", "tictactoe"]) {
    const r = await buildAsync(join(ROOT, name === "tictactoe" ? "demos" : "fixtures", name), {});
    if (!r.ok) throw new Error(r.raw);
    prgs[name] = r.prg;
  }
  const script = join(tmp, "player.js");
  writeFileSync(script, await browserScript("player.ts"));
  ({ openApp } = (await import(script)) as { openApp: typeof openApp });
}, 120_000);

afterAll(() => rmSync(tmp, { recursive: true, force: true }));

async function exported(name: string, options: Partial<WebExportOptions> = {}) {
  const session = new Session(prgs[name]!, {}).start();
  const out = join(tmp, `${name}.html`);
  const result = await exportWeb(session.sim, out, { title: name, ...options });
  const html = readFileSync(out, "utf8");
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

test("only DevTools puts the app's source in the page, without the folders it came from", async () => {
  expect(unpackApp((await exported("basic")).packed).info.debug).toBeUndefined();
  const { info } = unpackApp((await exported("basic", { debug: true })).packed);
  const { files, lines: places, locals } = info.debug!;
  const source = readdirSync(join(ROOT, "fixtures", "basic", "source")).filter((f) => f.endsWith(".mc"));
  for (const name of source) expect(files[name]).toBe(readFileSync(join(ROOT, "fixtures", "basic", "source", name), "utf8"));
  expect(places.some((l) => l.file === source[0])).toBe(true);
  expect(locals.length).toBeGreaterThan(0);
  expect([ROOT, homedir()].filter((secret) => JSON.stringify(info).includes(secret))).toEqual([]);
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

test("a glyph whose strokes overlap has no hole where they cross", () => {
  const { alpha, w, h } = new Font({ file: join(ciqHome(), "Fonts", "Roboto-Medium.ttf"), emPx: 90 }).glyph("+".codePointAt(0)!);
  expect(alpha![(h >> 1) * w + (w >> 1)]).toBe(255);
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

test("mj web adds DevTools unless --no-debug or web.json says not to", () => {
  const page = join(tmp, "devtools.json"), out = join(tmp, "devtools.html");
  const hasSource = (...flags: string[]) => {
    expect(Bun.spawnSync(["bun", CLI, "web", prgs.basic!, out, "--page", page, ...flags], { cwd: ROOT }).exitCode).toBe(0);
    return unpackApp(/<script id="mj-app"[^>]*>([^<]+)</.exec(readFileSync(out, "utf8"))![1]!).info.debug !== undefined;
  };
  writeFileSync(page, "{}");
  expect(hasSource()).toBe(true);
  expect(hasSource("--no-debug")).toBe(false);
  writeFileSync(page, '{ "debug": false }');
  expect(hasSource()).toBe(false);
  expect(hasSource("--debug")).toBe(true);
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
  writeFileSync(join(app, "web.json"), JSON.stringify({ title: "Own", about: "Jump <far>.", controls: { up: "Jump", start: "Fire" }, get: "https://github.com/a/b", links: [{ text: "Blog", url: "https://example.com/" }], background: "#ffffff" }));
  const r = Bun.spawnSync(["bun", CLI, "web", app, out, "--controls", "up=Hop"], { cwd: ROOT });
  expect(r.stderr.toString()).not.toContain("Error");
  const html = readFileSync(out, "utf8");
  for (const part of ["<title>Own</title>", "Jump &#60;far&#62;.", 'href="https://github.com/a/b"', "Get it on GitHub</a>", "Get the watch</a>", "Blog</a>", "--bg: #ffffff; --fg: #16181b"]) expect(html).toContain(part);
  expect(unpackApp(/<script id="mj-app"[^>]*>([^<]+)</.exec(html)![1]!).info.controls).toEqual({ up: "Hop", enter: "Fire" });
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
  const offers = (name: string) => handlesMenu(new Session(prgs[name]!, { logFile: false }).sim);
  expect({ textpicker: offers("textpicker"), zones: offers("zones") }).toEqual({ textpicker: true, zones: false });
});

test("mj web refuses a flag the page can't honour", () => {
  const r = Bun.spawnSync(["bun", CLI, "web", prgs.basic!, join(tmp, "x.html"), "--phone"], { cwd: ROOT });
  expect(r.exitCode).toBe(1);
  expect(r.stderr.toString()).toContain("can't put --phone in a page");
});

test("a button released later hears what a timed press hears", () => {
  const live = new Session(prgs.basic!, {}).start().sim, timed = new Session(prgs.basic!, {}).start().sim;
  for (const ms of [80, 900]) {
    for (const key of ["enter", "up"]) {
      const release = live.keyDown(key);
      live.runFor(ms);
      release();
      live.runFor(200);
      timed.pressKey(key, ms);
      timed.runFor(ms + 200);
    }
  }
  expect(lines(live).filter((l) => l.startsWith("KEY"))).toEqual(["KEY 4", "KEY 13", "KEY 4", "KEY 7"]);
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
