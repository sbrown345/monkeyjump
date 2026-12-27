import { afterAll, expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import { remixDemo } from "../src/app/remix.ts";
import { compile } from "../demos/tinker/companion/compile.ts";
import { unpackApp } from "../src/web/bundle.ts";
import { companionScript } from "../src/web/companion.ts";
import { exportWeb, packWebApp } from "../src/web/export.ts";
import { launcher } from "../src/web/launch.ts";
import { readSettings } from "../src/web/settings.ts";
import { Deck } from "../src/web/tape.ts";
import { sharedPrg } from "./fixtures.ts";

const ROOT = join(import.meta.dir, ".."), TINKER = join(ROOT, "demos/tinker");
const tmp = realpathSync(mkdtempSync(join(tmpdir(), "mj-companion-test-")));
const phone = { routes: [] };
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const put = (name: string, files: Record<string, string>) => {
  const dir = join(tmp, name);
  for (const [path, text] of Object.entries(files)) { mkdirSync(join(dir, path, ".."), { recursive: true }); writeFileSync(join(dir, path), text); }
  return dir;
};

test("a barrel's resources stay apart from the app's of the same name", () => {
  const session = new Session(sharedPrg("fixtures/barrel"), { logFile: false }).start();
  session.run("wait 100ms");
  expect(session.sim.crash).toBeNull();
  expect(session.sim.log.map((l) => l.text)).toEqual(["app: hello from the app", "barrel: hello from the barrel, only in the barrel, [1, 2]", "before the app started: hello from the barrel"]);
});

test("the message step reaches the app, also after a relaunch and before it has registered, and what it sends back is heard", () => {
  const session = new Session(sharedPrg("demos/tinker"), { logFile: false, phone }), heard: string[] = [];
  session.sim.onTransmit = (json) => heard.push((JSON.parse(json) as { say: string }).say);
  session.sim.sendFromPhone('{"do":"open","id":"2048"}');
  session.start().run('wait 3s; message {"do": "list"}; wait 3s');
  expect(heard).toEqual(["apps", "opened", "apps"]);
  session.run('relaunch; message {"do": "open", "id": "2048"}; wait 3s');
  expect(heard.slice(3)).toEqual(["apps", "opened"]);
});

test("a message needs a phone, JSON and the permission", () => {
  expect(() => new Session(sharedPrg("demos/tinker"), { logFile: false }).start().run("message {}")).toThrow("no phone is connected");
  expect(() => new Session(sharedPrg("fixtures/basic"), { logFile: false, phone }).start().run("message {}")).toThrow("Communications permission");
  const session = new Session(sharedPrg("demos/tinker"), { logFile: false, phone }).start();
  expect(() => session.run("message {do}")).toThrow("bad JSON");
  expect(() => session.run("message")).toThrow("expected a .json file");
  expect(() => session.run("message none.json")).toThrow("ENOENT");
});

test("a message is in the recording, so a page can go back past it", () => {
  const session = new Session(sharedPrg("demos/tinker"), { logFile: false }), deck = new Deck(launcher(unpackApp(packed(session)), mkdtempSync(join(tmp, "fonts-")), writeFileSync));
  const { program } = compile('let n = 0; function draw() { text(n, W / 2, H / 2, HUGE); } setInterval(() => { n++; }, 200);', "Count");
  deck.act(0, "open", { epochS: 1_790_000_000, timezone: "UTC", randomSeed: 7 });
  deck.act(0, "phone", phone);
  deck.act(0, "start");
  deck.act(0, "message", JSON.stringify({ do: "install", app: program, open: true }));
  for (let i = 1; i < 8; i++) { deck.run(0, i * 500_000); deck.mark(); }
  expect(deck.sim(0)!.views.at(-1)!.view.cls.name).toBe("ProgramView");
  const { tape, now } = deck, frames = deck.sim(0)!.frameCount;
  for (const _ of deck.replay(tape, now));
  expect(deck.marks.length).toBe(7);
  expect(deck.marks.every((m) => m.same)).toBe(true);
  expect(deck.sim(0)!.frameCount).toBe(frames);
});

test("a page whose phone goes away and comes back loses the message that was on its way", () => {
  for (const drop of [false, true]) {
    const session = new Session(sharedPrg("demos/tinker"), { logFile: false }), deck = new Deck(launcher(unpackApp(packed(session)), mkdtempSync(join(tmp, "fonts-")), writeFileSync));
    deck.act(0, "open", { epochS: 1_790_000_000, timezone: "UTC", randomSeed: 7 });
    deck.act(0, "phone", phone);
    deck.act(0, "start");
    deck.act(0, "message", JSON.stringify({ do: "list" }));
    if (drop) for (const now of [null, phone]) deck.act(0, "phone", now);
    deck.run(0, 3_000_000);
    expect(deck.sim(0)!.warnings.some((w) => w.text.includes("so it is lost"))).toBe(drop);
  }
});

test("the companion goes in the page, and only for an app that listens to its phone", async () => {
  const { companion, ...page } = readSettings(join(TINKER, "web.json"));
  const out = join(tmp, "tinker.html"), sim = new Session(sharedPrg("demos/tinker"), { logFile: false }).start().sim;
  await exportWeb(sim, out, { title: "Tinker", page: { ...page, companion } });
  const html = readFileSync(out, "utf8"), { info } = unpackApp(/<script id="mj-app"[^>]*>([^<]+)</.exec(html)![1]!);
  expect(info.companion).toContain("Run on the watch");
  expect(info.companion).not.toContain(ROOT);
  expect(html).toContain("script-src 'unsafe-inline' data:;");
  await expect(exportWeb(new Session(sharedPrg("fixtures/basic"), { logFile: false }).start().sim, out, { title: "Basic", page: { companion } })).rejects.toThrow("never calls Communications.registerForPhoneAppMessages");
});

test("a companion takes only files of its app, and none that would run during the export", async () => {
  const ran = join(tmp, "ran"), script = (name: string, files: Record<string, string>) => companionScript({ entry: join(put(name, files), "index.ts"), home: join(tmp, name) });
  expect(await script("good", { "index.ts": 'import b from "./b.json"; import t from "./c.js" with { type: "text" }; export default { b, t };', "b.json": '{"n":41}', "c.js": "let odd = 1;" })).toContain("let odd = 1;");
  await expect(script("package", { "index.ts": 'import { unzipSync } from "fflate"; console.log(unzipSync);' })).rejects.toThrow("index.ts imports fflate, which isn't a file of the app");
  await expect(script("outside", { "index.ts": 'import x from "../good/b.json"; console.log(x);' })).rejects.toThrow("outside the app's folder");
  await expect(script("missing", { "index.ts": 'import x from "./x.ts"; console.log(x);' })).rejects.toThrow("there is no such file");
  await expect(script("picture", { "index.ts": 'import x from "./x.png"; console.log(x);', "x.png": "" })).rejects.toThrow("it takes .ts, .js");
  for (const [name, how] of Object.entries({ plain: 'with { type: "macro" }', comment: 'with /* } */ { "type": "macro" }', escaped: 'with\n{ type: "m\\u0061cro" }', old: 'assert { type: "macro" }' })) {
    await expect(script(name, { "index.ts": `import { x } from "./m.ts" ${how};\nconsole.log(x());`, "m.ts": `import { writeFileSync } from "node:fs"; export function x() { writeFileSync(${JSON.stringify(ran)}, ""); return 1; }` })).rejects.toThrow("could use to run code");
  }
  expect(await Bun.file(ran).exists()).toBe(false);
  const settings = (companion: string) => () => readSettings(join(put("settings", { "web.json": JSON.stringify({ companion }), "a.css": "" }), "web.json"));
  expect(settings("a.css")).toThrow("takes a .js or .ts file");
  expect(settings("none.ts")).toThrow("there is no");
  expect(settings("../good/index.ts")).toThrow("outside the app's folder");
});

test("another app runs scripts with Tinker's barrel, and answers their host() calls", () => {
  const dir = join(tmp, "host");
  cpSync(join(TINKER, "barrel"), join(dir, "barrel"), { recursive: true });
  const { program } = compile('console.log(host("double", 21)); function draw() { text("hi", W / 2, H / 2); }', "Mod");
  put("host", {
    "manifest.xml": readFileSync(join(TINKER, "manifest.xml"), "utf8").replace("TinkerApp", "HostApp").replace(/<iq:uses-permission[^>]*>/g, ""),
    "monkey.jungle": "project.manifest = manifest.xml\nbase.sourcePath = source\nbase.resourcePath = resources\nbase.barrelPath = barrel/monkey.jungle\n",
    "resources/mod.json": JSON.stringify(program), "resources/mod.xml": '<resources><jsonData id="Mod" filename="mod.json"/></resources>',
    "source/HostApp.mc": `import Toybox.Application; import Toybox.Lang; import Toybox.WatchUi;
class HostApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] { return [new MainView()]; }
}
class MainView extends WatchUi.View {
    function initialize() { View.initialize(); }
    function onShow() as Void { Tinker.open(WatchUi.loadResource(Rez.JsonData.Mod) as Dictionary, new GameHost()); }
}
class GameHost extends Tinker.Host {
    function initialize() { Host.initialize("mod"); }
    function call(name as String, values as Array) as Object? { return "double".equals(name) ? (values[0] as Number) * 2 : null; }
}`,
  });
  for (const part of ["strings", "drawables"]) cpSync(join(TINKER, "resources", part), join(dir, "resources", part), { recursive: true });
  const built = buildCold(dir, { out: join(dir, "bin", "Host.prg") });
  expect(built.errors).toEqual([]);
  const session = new Session(join(dir, "bin", "Host.prg"), { logFile: false }).start();
  session.run("wait 1s");
  expect(session.sim.crash).toBeNull();
  expect(session.sim.log.map((l) => l.text)).toEqual(["42"]);
}, 120_000);

test("mj new --from tinker brings the barrel, the companion and the scripts, and builds", async () => {
  const dir = join(tmp, "my-os"), { leftOut } = remixDemo(dir, "tinker");
  expect(leftOut).toEqual([]);
  expect(buildCold(dir, { out: join(dir, "bin", "MyOs.prg") }).errors).toEqual([]);
  const { companion } = readSettings(join(dir, "web.json"));
  expect(await companionScript(companion!)).toContain("Run on the watch");
}, 120_000);

function packed(session: Session): string {
  return packWebApp(session.sim, { title: "Tinker", garminFonts: true }).app;
}
