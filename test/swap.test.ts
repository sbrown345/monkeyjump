import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, strToU8, type Unzipped, unzipSync, zipSync } from "fflate";
import { buildAsync } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { callPath } from "../src/sim/debug.ts";
import { type Blobs } from "../src/sim/saved-state.ts";
import { CannotSwap } from "../src/sim/swap.ts";
import { replayReport } from "../src/tools/replay.ts";
import { useFontDir } from "../src/toybox/graphics.ts";
import { applyDelta, packDelta } from "../src/web/build-delta.ts";
import { earlierBuilds, keepBuild, readEarlier } from "../src/web/build-store.ts";
import { Builds, deltaName } from "../src/web/builds.ts";
import { appFiles, unpackApp } from "../src/web/bundle.ts";
import { reportZip, type SavedTape } from "../src/web/debug/report.ts";
import { packWebApp } from "../src/web/export.ts";
import { launcher } from "../src/web/launch.ts";
import { Deck, type Entry, type Moment, onOneBuild, screenHash } from "../src/web/tape.ts";

const tmp = mkdtempSync(join(tmpdir(), "mj-swap-"));
const VISITOR = { epochS: 1_790_000_000, timezone: "Europe/London", randomSeed: 7 };

const SOURCE = `
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Timer;
import Toybox.WatchUi;

const SPEED = 5;
const COLOURS = [0xff0000, 0x00ff00, 0x0000ff];
const START = [7, 7];
var gScore as Number = 3;
var gList as Array = [];

module Game {
    const GRAVITY = 9.5;
    var level as Number = 1;
    function step() as Number { level += 1; return level; }
    function perTick() as Number { return 1; }
}

class Mover {
    static var made as Number = 0;
    var x as Number = 10;
    var tags as Dictionary = { :kind => "mover" };
    function initialize(at as Number) { x = at; made++; }
    function move() as Void { x += SPEED; }
    function kind() as String { return tags[:kind] as String; }
}

class Rare {
    var size as Number = 1;
    function initialize() { size = 2; }
    function area() as Number { return size * size; }
}

function makeMovers() as Array { return [new Mover(1), new Mover(2)]; }

class MainView extends WatchUi.View {
    var movers as Array = [];
    var timer as Timer.Timer?;
    var ticks as Number = 0;
    var words as String = "";
    var table as Array = [];
    var icon as BitmapResource?;
    function initialize() { View.initialize(); movers = makeMovers(); }
    function onLayout(dc as Graphics.Dc) as Void {
        words = WatchUi.loadResource(Rez.Strings.Held) as String;
        table = WatchUi.loadResource(Rez.JsonData.Table) as Array;
        icon = WatchUi.loadResource(Rez.Drawables.Icon) as BitmapResource;
        timer = new Timer.Timer();
        timer.start(method(:onTick), 100, true);
    }
    function onTick() as Void { ticks += Game.perTick(); (movers[0] as Mover).move(); Game.step(); WatchUi.requestUpdate(); }
    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, COLOURS[ticks % 3] as Number);
        dc.clear();
        dc.drawText(120, 100, Graphics.FONT_SMALL, words + (movers[0] as Mover).x, Graphics.TEXT_JUSTIFY_LEFT);
        dc.drawText(120, 150, Graphics.FONT_SMALL, WatchUi.loadResource(Rez.Strings.Fresh) as String, Graphics.TEXT_JUSTIFY_LEFT);
        dc.drawBitmap(200, 200, icon as BitmapResource);
        dc.drawText(120, 300, Graphics.FONT_SMALL, table[0].toString() + START[0], Graphics.TEXT_JUSTIFY_LEFT);
    }
}

class SwapApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new MainView()]; }
}
`;

interface Edit { source?: [from: string, to: string][]; held?: string; fresh?: string; table?: string; icon?: string }

const square = (colour: string, size = 40) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="${colour}"/></svg>`;

const EDITS = {
  first: {},
  changedFunction: { source: [["x += SPEED;", "x += SPEED + 100;"]] },
  changedConstant: { source: [["SPEED = 5", "SPEED = 50"]] },
  addedThings: { source: [
    ["function move() as Void { x += SPEED; }", "function move() as Void { x += far(); extra = new Extra(x); }\n    function far() as Number { return (extra == null ? 1000 : 2000) + bonus[0] + Game.fresh; }\n    var extra as Extra? = null;\n    var bonus as Array = [30, 4];"],
    ["var level as Number = 1;", "var level as Number = 1;\n    var fresh as Number = 500;"],
    ["class Rare {", "class Extra { var from as Number; function initialize(x as Number) { from = x; } }\nclass Rare {"],
  ] },
  removedThings: { source: [["    function area() as Number { return size * size; }\n", ""], ["    function kind() as String { return tags[:kind] as String; }\n", ""], ["    var tags as Dictionary = { :kind => \"mover\" };\n", ""]] },
  changedTable: { source: [["COLOURS = [0xff0000, 0x00ff00, 0x0000ff]", "COLOURS = [0xffff00, 0xff00ff, 0x00ffff]"]] },
  unusedClassSetUp: { source: [["size = 2;", "size = 20;"]] },
  freshText: { fresh: "Another text" },
  picture: { icon: square("#00ff00") },
  heldInitialize: { source: [["x = at; made++;", "x = at + 1; made++;"]] },
  setUpHelper: { source: [["[new Mover(1), new Mover(2)]", "[new Mover(1), new Mover(2), new Mover(3)]"]] },
  layout: { source: [["method(:onTick), 100", "method(:onTick), 200"]] },
  removedCallback: { source: [["method(:onTick)", "method(:onOther)"], ["function onTick()", "function onOther()"]] },
  removedClass: { source: [["class Mover {", "class Walker {"], ["new Mover(1), new Mover(2)", "new Walker(1), new Walker(2)"], ["(movers[0] as Mover).move()", "(movers[0] as Walker).move()"], ["(movers[0] as Mover).x", "(movers[0] as Walker).x"]] },
  changedStart: { source: [["var ticks as Number = 0;", "var ticks as Number = 1;"]] },
  addedByCode: { source: [["var ticks as Number = 0;", "var ticks as Number = 0;\n    var rare as Rare = new Rare();"]] },
  heldText: { held: "Changed " },
  heldTable: { table: "[[1, 2], [3, 5]]" },
  biggerPicture: { icon: square("#ff0000", 60) },
} satisfies Record<string, Edit>;
type Name = keyof typeof EDITS;

const apps = {} as Record<Name, string>;

function project(name: Name): string {
  const dir = join(tmp, name), edit: Edit = EDITS[name], put = (path: string, text: string) => { mkdirSync(join(dir, path, ".."), { recursive: true }); writeFileSync(join(dir, path), text); };
  let source = SOURCE;
  for (const [from, to] of edit.source ?? []) {
    if (!source.includes(from)) throw new Error(`${name}: the source has no ${from}`);
    source = source.replace(from, to);
  }
  put("manifest.xml", `<?xml version="1.0"?>
<iq:manifest version="3" xmlns:iq="http://www.garmin.com/xml/connectiq">
  <iq:application id="8c0c3a5e2f4b4f0f9d5e6a7b8c9d0e1f" type="watch-app" name="@Strings.AppName" entry="SwapApp" launcherIcon="@Drawables.Launcher" minApiLevel="4.0.0">
    <iq:products><iq:product id="${DEFAULT_DEVICE}"/></iq:products><iq:permissions/><iq:languages/><iq:barrels/>
  </iq:application>
</iq:manifest>`);
  put("monkey.jungle", "project.manifest = manifest.xml\nbase.sourcePath = source\nbase.resourcePath = resources\n");
  put("source/App.mc", source);
  put("resources/all.xml", `<resources>
  <strings><string id="AppName">Swap</string><string id="Held">${edit.held ?? "Held words "}</string><string id="Fresh">${edit.fresh ?? "Fresh words"}</string></strings>
  <jsonData id="Table" filename="table.json"/>
  <drawables><bitmap id="Icon" filename="icon.svg"/><bitmap id="Launcher" filename="launcher.svg"/></drawables>
</resources>`);
  put("resources/table.json", edit.table ?? "[[1, 2], [3, 4]]");
  put("resources/icon.svg", edit.icon ?? square("#ff0000"));
  put("resources/launcher.svg", square("#ffffff"));
  return dir;
}

beforeAll(async () => {
  const names = Object.keys(EDITS) as Name[];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let name; (name = names.shift()); ) {
      const built = await buildAsync(project(name));
      if (!built.ok) throw new Error(`${name}: ${built.raw}`);
      apps[name] = packWebApp(new Session(built.prg, { logFile: false }).sim, { title: "Swap", debug: true, squeeze: 1 }).app;
    }
  }));
}, 180_000);
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const idOf = (name: Name) => (Object.keys(EDITS).indexOf(name) + 1).toString(16);

// A page of the last build named, which can also open the ones before it.
function page(...names: Name[]) {
  const fonts = mkdtempSync(join(tmp, "fonts-")), files = names.map((name) => appFiles(unpackApp(apps[name])));
  useFontDir(fonts);
  const builds = new Builds(idOf(names.at(-1)!), files.at(-1)!);
  for (let i = 0; i < names.length - 1; i++) builds.deltas.set(deltaName(idOf(names[i]!), idOf(names[i + 1]!)), packDelta(files[i + 1]!, files[i]!));
  const of = (app: ReturnType<typeof unpackApp>) => launcher(app, fonts, writeFileSync);
  return new Deck(builds.launch(of(unpackApp(apps[names.at(-1)!])), of), { builds, back: { restored() {}, also: [] } });
}

function open(deck: Deck, name: Name, untilUs = 1_050_000) {
  deck.act(0, "open", { ...VISITOR, build: idOf(name) });
  deck.act(0, "start");
  deck.run(0, untilUs);
  deck.mark();
  return deck;
}

const call = (deck: Deck, path: string, args = "") => { const told = callPath(deck.sim(0)!, path, args); return "crash" in told ? String(told.crash) : told.result; };
const seen = (deck: Deck) => {
  const sim = deck.sim(0)!;
  return { now: deck.now, screen: screenHash(sim), ops: sim.vm.ops, ids: sim.vm.lastObjectId, memory: sim.memoryUsed(), crash: sim.crash, x: ["movers[0].x", "movers[1].x", "ticks", "words"].map((path) => inspect(deck, path)) };
};
const symbolOf = (deck: Deck, name: string) => deck.sim(0)!.vm.idOf(name);
type Held = { f: Map<number, unknown> };
const inspect = (deck: Deck, path: string): unknown => path.split(".").reduce((at: unknown, part) => {
  const [, name, index] = /^(\w+)(?:\[(\d+)\])?$/.exec(part)!, value = (at as Held).f.get(symbolOf(deck, name!));
  return index === undefined ? value : (value as unknown[])[Number(index)];
}, deck.sim(0)!.views[0]!.view);
const text = (deck: Deck, path: string) => String(inspect(deck, path));
const play = (deck: Deck, tape: Entry[], end: Moment, ...rest: unknown[]) => { for (const _ of deck.replay(tape, end, ...rest as [])); return deck; };

const SWAPS: Partial<Record<Name, (deck: Deck, before: number) => void>> = {
  changedFunction: (deck, x) => expect(inspect(deck, "movers[0].x")).toBe(x + 5 * 105),
  changedConstant: (deck, x) => expect(inspect(deck, "movers[0].x")).toBe(x + 5 * 50),
  addedThings(deck, x) {
    expect(inspect(deck, "movers[0].x")).toBe(x + 1530 + 4 * 2530);
    expect(inspect(deck, "movers[0].extra.from")).toBe(inspect(deck, "movers[0].x"));
    expect(inspect(deck, "movers[1].extra")).toBeNull();
    expect(inspect(deck, "movers[1].bonus")).not.toBe(inspect(deck, "movers[0].bonus"));
  },
  removedThings: (deck) => expect((inspect(deck, "movers[0]") as Held).f.has(symbolOf(deck, "tags"))).toBe(false),
  changedTable: (deck) => expect([0xffff00, 0xff00ff, 0x00ffff]).toContain(deck.sim(0)!.screen.px[60 * 454 + 227]! & 0xffffff),
  unusedClassSetUp() {},
  freshText() {},
  picture: (deck) => expect(deck.sim(0)!.screen.px[210 * deck.sim(0)!.screen.w + 210]! & 0xffffff).toBe(0x00ff00),
};

test("a same build put in changes nothing at all", () => {
  const plain = open(page("first"), "first"), swapped = open(page("first"), "first");
  swapped.swap(idOf("first"));
  for (const deck of [plain, swapped]) deck.run(0, 3_000_000);
  const [a, b] = [seen(plain), seen(swapped)];
  expect({ ...b, now: { ...b.now, entries: a.now.entries } }).toEqual(a);
});

for (const [name, check] of Object.entries(SWAPS) as [Name, NonNullable<(typeof SWAPS)[Name]>][]) test(`${name}: goes into the running app, and the run plays, saves and goes back exactly`, () => {
  const deck = open(page("first", name), "first"), before = seen(deck), x = inspect(deck, "movers[0].x") as number;
  deck.swap(idOf(name));
  const after = seen(deck);
  expect({ ...after, now: { ...after.now, entries: before.now.entries }, memory: 0 }).toEqual({ ...before, memory: 0 });
  deck.run(0, deck.now.clockUs + 500_000);
  deck.mark();
  expect(deck.sim(0)!.crash).toBeNull();
  check(deck, x);
  const saved = deck.save(() => false)!;
  deck.run(0, deck.now.clockUs + 1_500_000);
  deck.mark();
  const end = seen(deck);

  const again = play(page("first", name), deck.tape, deck.now);
  expect(again.marks.filter((m) => !m.same)).toEqual([]);
  expect(seen(again)).toEqual(end);

  const restored = page("first", name);
  let came = 0;
  play(restored, deck.tape, deck.now, undefined, undefined, undefined, { saved: structuredClone(saved) as typeof saved & { blobs: Blobs }, restored: () => { came++; } });
  expect(came).toBe(1);
  expect(seen(restored)).toEqual(end);

  const tape = deck.tape, there = deck.now, start = deck.checkpoints!.all[0]!;
  play(deck, tape.slice(0, start.entries), start, undefined, (at: Moment) => at.clockUs <= start.clockUs);
  expect(deck.build).toBe(idOf("first"));
  expect(seen(deck).x).toEqual(before.x);
  play(deck, tape, there, undefined, (at: Moment) => at.clockUs <= start.clockUs);
  expect(deck.marks.filter((m) => !m.same)).toEqual([]);
  expect(seen(deck)).toEqual(end);
}, 30_000);

const REFUSED: Partial<Record<Name, string>> = {
  heldInitialize: "Mover.initialize changed, and it has already run for something the game still has",
  setUpHelper: "makeMovers changed, and it only runs while the game sets itself up, which it has done",
  layout: "MainView.onLayout changed, and it ran when the view on the screen opened",
  removedCallback: "the game is still going to call MainView.onTick, and the edit took it away",
  removedClass: "the game still uses Mover, and the edit took it away",
  changedStart: "MainView.ticks starts with another value now, and the game can have changed it since",
  addedByCode: "MainView.rare is new or starts another way, and only running the game from the start can work out its value",
  heldText: "the text Rez.Strings.Held changed, and the game still holds the old one",
  heldTable: "Rez.JsonData.Table changed, and the game still holds data it read from the old one",
  biggerPicture: "the picture Rez.Drawables.Icon is another size or kind now, and the game has already loaded the old one",
};

for (const [name, why] of Object.entries(REFUSED) as [Name, string][]) test(`${name}: doesn't go in, and leaves the app as it was`, () => {
  const plain = open(page("first"), "first"), deck = open(page("first", name), "first");
  let said: unknown;
  try { deck.swap(idOf(name)); } catch (e) { said = e; }
  expect(said).toBeInstanceOf(CannotSwap);
  expect((said as Error).message).toBe(why);
  for (const each of [plain, deck]) each.run(0, 3_000_000);
  expect(seen(deck)).toEqual(seen(plain));
});

test("one build after another goes in, and the whole run still plays and saves", () => {
  const chain: Name[] = ["first", "changedFunction", "changedTable", "addedThings"], deck = open(page(...chain), "first");
  for (const name of chain.slice(1)) {
    deck.swap(idOf(name));
    deck.run(0, deck.now.clockUs + 700_000);
    deck.mark();
    expect(deck.sim(0)!.crash).toBeNull();
  }
  const saved = deck.save(() => false)!;
  deck.run(0, deck.now.clockUs + 700_000);
  const end = seen(deck), again = play(page(...chain), deck.tape, deck.now), restored = play(page(...chain), deck.tape, deck.now, undefined, undefined, undefined, { saved, restored() {} });
  expect(again.marks.filter((m) => !m.same)).toEqual([]);
  expect(seen(again)).toEqual(end);
  expect(seen(restored)).toEqual(end);
  expect(onOneBuild(deck.tape, "1").filter((e) => e[3] === "swap")).toEqual([]);
  expect(call(deck, "Game.step")).toBe(String(Number(text(deck, "ticks")) + 2));
});

describe("a report of a run that changed builds", () => {
  const chain: Name[] = ["first", "changedFunction", "changedTable"], own = "abc-1", dir = join(tmp, "reports");
  const named = (id: string) => `${id}00-1`;
  let files: Unzipped, end: ReturnType<typeof seen>;

  beforeAll(() => {
    mkdirSync(dir);
    const fonts = mkdtempSync(join(tmp, "fonts-")), built = chain.map((name) => appFiles(unpackApp(apps[name]))), ids = [named("1"), named("2"), own], builds = new Builds(own, built[2]!);
    useFontDir(fonts);
    for (const i of [0, 1]) builds.deltas.set(deltaName(ids[i]!, ids[i + 1]!), packDelta(built[i + 1]!, built[i]!));
    builds.deltas.set(deltaName(named("9"), own), packDelta(built[2]!, built[0]!));
    const of = (app: ReturnType<typeof unpackApp>) => launcher(app, fonts, writeFileSync), app = unpackApp(apps[chain[2]!]), deck = new Deck(builds.launch(of(app), of), { builds });
    deck.act(0, "open", { ...VISITOR, build: ids[0] });
    deck.act(0, "start");
    for (const id of ["", ids[1]!, ids[2]!]) {
      if (id) deck.swap(id);
      deck.run(0, deck.now.clockUs + 700_000);
      deck.mark();
    }
    end = seen(deck);
    files = unzipSync(reportZip({ info: app.info, sim: deck.sim(0)!, tape: deck.tape, end: deck.now, said: [], shot: null, spot: null, wrong: "", builds }, "run.zip", Buffer.from(apps[chain[2]!], "base64"), []));
  });

  function save(name: string, change: (files: Unzipped) => void = () => {}) {
    const copy = { ...files }, path = join(dir, `${name}.zip`);
    change(copy);
    writeFileSync(path, zipSync(copy, { level: 0 }));
    return path;
  }
  const saved = () => JSON.parse(strFromU8(files["tape.json"]!)) as SavedTape;

  test("holds what it needs of the earlier builds, and plays to the same screen", () => {
    expect(Object.keys(files).filter((name) => name.startsWith("builds/")).sort()).toEqual([`builds/${deltaName(named("1"), named("2"))}`, `builds/${deltaName(named("2"), own)}`]);
    expect(saved()).toMatchObject({ mj: 2, build: own });
    const replayed = replayReport(save("whole"));
    try {
      expect(replayed.checks).toEqual({ same: 3, of: 3 });
      expect(replayed.builtAgainAtMs.map((ms) => Math.floor(ms / 100))).toEqual([7, 14]);
      expect([replayed.session.sim.clock, screenHash(replayed.session.sim)]).toEqual([end.now.clockUs, end.screen]);
    } finally { replayed.dispose(); }
  });

  test("plays on another build from the start, also without the earlier ones", () => {
    const path = save("without", (f) => { for (const name of Object.keys(f)) if (name.startsWith("builds/")) delete f[name]; });
    expect(() => replayReport(path)).toThrow("that isn't in the report, so only another build can play it: pass --app");
    const replayed = replayReport(path, { app: join(tmp, "addedThings", "bin", `${readdirSync(join(tmp, "addedThings", "bin")).find((name) => name.endsWith(".prg"))}`) });
    try { expect([replayed.checks, replayed.builtAgainAtMs, replayed.reachedMs >= end.now.clockUs / 1000]).toEqual([null, [], true]); } finally { replayed.dispose(); }
  });

  test("a damaged or made-up build in it is refused", () => {
    const delta = `builds/${deltaName(named("2"), own)}`;
    const damage = (change: (manifest: Record<string, { bytes: number; steps: number[][] }>) => void) => (f: Unzipped) => {
      const inside = unzipSync(f[delta]!), manifest = JSON.parse(strFromU8(inside["delta.json"]!));
      change(manifest);
      f[delta] = zipSync({ ...inside, "delta.json": strToU8(JSON.stringify(manifest)) });
    };
    expect(() => replayReport(save("long", damage((m) => { m["app.prg"]!.steps[0]![2]! += 1e6; })))).toThrow("an earlier build in it is damaged");
    expect(() => replayReport(save("huge", damage((m) => { m["app.prg"]!.bytes = 1e12; })))).toThrow("an earlier build in it is damaged");
    expect(() => replayReport(save("name", (f) => { f["tape.json"] = strToU8(JSON.stringify({ ...saved(), tape: saved().tape.map((e) => (e[3] === "swap" ? [e[0], e[1], e[2], "swap", "../x"] : e)) })); }))).toThrow("names a build that can't be one");
  });
});

describe("the builds mj serve keeps", () => {
  const most = { earlier: 3, bytes: 1 << 20, allApps: 1 << 20 }, build = (n: number, size = 5000) => ({ "app.prg": Uint8Array.from({ length: size }, (_, i) => (i === 9 ? n : (i * 7919) >> 3)) });

  test("are the newest whole and the ones before as what differs, and each comes back as it was", () => {
    const folder = join(tmp, "kept", "one");
    for (let n = 1; n <= 6; n++) keepBuild(folder, `${n}-a`, build(n), most);
    keepBuild(folder, "6-a", build(6), most);
    expect(readdirSync(folder).filter((name) => name.includes(".full."))).toEqual(["6-a.full.zip"]);
    const names = earlierBuilds(folder), builds = new Builds("6-a", build(6));
    expect(names.toSorted()).toEqual([3, 4, 5].map((n) => deltaName(`${n}-a`, `${n + 1}-a`)));
    for (const name of names) builds.deltas.set(name, readEarlier(folder, name)!);
    expect([1, 2, 3, 4, 5, 6].map((n) => builds.has(`${n}-a`))).toEqual([false, false, true, true, true, true]);
    const [far, near] = ["5-a", "4-a"].map((id, i) => applyDelta(build(6 - i), builds.deltas.get(deltaName(id, `${6 - i}-a`))!));
    expect([far, near]).toEqual([build(5), build(4)]);
  });

  test("take no more room than they may, and only the open app's stay", () => {
    const [old, open] = [join(tmp, "bounded", "old"), join(tmp, "bounded", "open")];
    keepBuild(old, "1-a", build(1), most);
    keepBuild(open, "1-a", build(1), { ...most, allApps: 100 });
    expect([readdirSync(old), readdirSync(open)]).toEqual([[], ["1-a.full.zip"]]);
    keepBuild(open, "2-a", build(2), { ...most, bytes: 10 });
    expect(readdirSync(open)).toEqual(["2-a.full.zip"]);
    expect(readEarlier(open, "../old/1-a.full.zip")).toBeNull();
  });
});
