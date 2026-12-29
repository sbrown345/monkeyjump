import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import { useFontDir } from "../src/toybox/graphics.ts";
import { unpackApp } from "../src/web/bundle.ts";
import { packWebApp } from "../src/web/export.ts";
import { KeptRun, type Left } from "../src/web/kept-run.ts";
import { launcher } from "../src/web/launch.ts";
import { type Action, Deck, type Entry, type Moment, type SavedRun, screenHash } from "../src/web/tape.ts";
import type { Blobs } from "../src/sim/saved-state.ts";
import { callPath } from "../src/sim/debug.ts";
import { type Simulator, valueToJson } from "../src/sim/sim.ts";
import { Snapshots } from "../src/sim/snapshot.ts";
import { sharedPrg, type SharedApp } from "./fixtures.ts";

const APPS = ["fixtures/basic", "fixtures/zones", "fixtures/sound", "fixtures/voice", "fixtures/web", "fixtures/textpicker", "fixtures/complications", "fixtures/watchdata", "fixtures/motion", "fixtures/processes", "fixtures/leaks", "fixtures/semantics", "demos/raycrawl", "demos/steps", "demos/station", "demos/tinker"] as const satisfies readonly SharedApp[];

const tmp = mkdtempSync(join(tmpdir(), "mj-kept-run-"));
const VISITOR = { epochS: 1_790_000_000, timezone: "Europe/London", randomSeed: 7 };
const END: Moment = { entries: 0, ticks: 1, clockUs: 1, frame: 1 };
const OPEN: Entry = [0, 0, 0, "open", VISITOR];
const packPrg = (prg: string, title: string) => packWebApp(new Session(prg, { logFile: false }).sim, { title }).app;
const pack = (name: SharedApp) => packPrg(sharedPrg(name), name);
let packed = "";

beforeAll(() => {
  for (const app of APPS) sharedPrg(app);
  packed = pack("demos/raycrawl");
}, 120_000);
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function browser(room = Infinity) {
  const items = new Map<string, string>();
  return { items, getItem: (key: string) => items.get(key) ?? null, removeItem: (key: string) => void items.delete(key), setItem(key: string, text: string) {
    if (text.length > room) throw new Error("QuotaExceededError");
    items.set(key, text);
  } };
}

function newDeck(app = packed) {
  const fonts = mkdtempSync(join(tmp, "fonts-"));
  useFontDir(fonts);
  return new Deck(launcher(unpackApp(app), fonts, writeFileSync));
}

test("a run kept as it's played comes back to the same state, with nothing still pressed", () => {
  const store = browser(), kept = new KeptRun(store, "app", "b1"), deck = newDeck();
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  for (let i = 1; i <= 40; i++) {
    if (i % 4 === 1) deck.act(0, "press", "enter");
    if (i % 4 === 3 && i < 39) deck.act(0, "release", "enter");
    deck.run(0, i * 250_000);
    deck.mark();
    kept.keep(deck.tape, deck.now);
  }
  const left = new KeptRun(store, "app", "b1").read() as Left, again = newDeck(), sim = deck.sim(0)!;
  expect(left.tape).toEqual(deck.tape);
  for (const _ of again.replay(left.tape, left.end));
  expect(again.marks.filter((m) => !m.same)).toEqual([]);
  expect([again.sim(0)!.clock, again.sim(0)!.frameCount, screenHash(again.sim(0)!)]).toEqual([sim.clock, sim.frameCount, screenHash(sim)]);
  const before = again.tape.length;
  again.letGo();
  again.letGo();
  expect(again.tape.slice(before).map((e) => e.slice(3))).toEqual([["release", "enter"]]);
});

test("a long run is kept in parts, and a new launch replaces it", () => {
  const store = browser(), kept = new KeptRun(store, "app", "b1"), tape: Entry[] = [OPEN];
  for (let i = 0; i < 10_000; i++) {
    tape.push([0, i, i, "mark", i, i]);
    if (i % 100 === 0) kept.keep(tape, END, 5);
  }
  kept.keep(tape, END, 5);
  expect(store.items.size).toBeGreaterThan(3);
  expect(new KeptRun(store, "app", "b1").read()).toMatchObject({ run: kept.run!, tape, end: END, savedMs: 5 });
  kept.keep([OPEN], END, 6);
  expect([...store.items.keys()].sort()).toEqual(["app:run", "app:run:0"]);
  expect(new KeptRun(store, "app", "b1").read()).toMatchObject({ run: kept.run!, tape: [OPEN], end: END, savedMs: 6 });
});

test("a kept run is refused when it can't play back the same", () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    const store = browser(), kept = new KeptRun(store, "app", "b1"), read = () => new KeptRun(store, "app", "b1").read();
    expect(read()).toBeNull();
    kept.keep([OPEN], END);
    expect(new KeptRun(store, "app", "b2").read()).toBe("another build");
    store.items.set("app:run:0", "[[0,");
    expect(read()).toBe("refused");
    kept.keep([OPEN, [0, 1, 1, "by hand", "an edit"]], END);
    expect([...store.items]).toEqual([["app:run:note", "refused"]]);
    expect(read()).toBe("refused");
    kept.keep([OPEN], END);
    for (let i = 0; i < 2; i++) { expect(read()).toHaveProperty("tape"); new KeptRun(store, "app", "b1").trying(); }
    expect(read()).toBe("refused");
    kept.forget("ended");
    expect(read()).toBe("ended");
    const full = browser(10);
    new KeptRun(full, "app", "b1").keep([OPEN], END);
    expect([...full.items]).toEqual([["app:run:note", "refused"]]);
  } finally { warn.mockRestore(); }
});

test("a kept run says which build it was on when it stopped, not which one the page was", () => {
  const store = browser(), frames: Entry = [0, 1, 1, "frames", []], keep = (...tape: Entry[]) => { new KeptRun(store, "app", "b2").keep(tape, END); return new KeptRun(store, "app", "b2").read(); };
  const open = (build?: string): Entry => [0, 0, 0, "open", { ...VISITOR, build }];
  expect(keep(open("b1"), frames, [0, 1, 1, "swap", "b2"])).toMatchObject({ ranOn: "b2", otherBuild: false });
  expect(keep(open("b1"), frames)).toMatchObject({ ranOn: "b1", otherBuild: true });
  expect(keep(open(), frames)).toMatchObject({ ranOn: "b2", otherBuild: false });
});

test("a run too long for the browser gives its room back to the app", () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    const store = browser(), kept = new KeptRun(store, "app", "b1"), tape: Entry[] = [OPEN], refusals: string[] = [];
    kept.onRefuse = (why) => refusals.push(why);
    for (let i = 0; i < 100_000; i++) {
      tape.push([0, i, i, "mark", i, 4_000_000_000]);
      if (i % 1000 === 0) kept.keep(tape, END);
    }
    expect([...store.items]).toEqual([["app:run:note", "refused"]]);
    expect(refusals).toEqual(["too long"]);
  } finally { warn.mockRestore(); }
});

test("a run longer than a day of watch time is still picked up", () => {
  const store = browser(), end = { ...END, clockUs: 25 * 3600 * 1e6 };
  new KeptRun(store, "app", "b1").keep([OPEN], end);
  expect(new KeptRun(store, "app", "b1").read()).toMatchObject({ end });
});

function tabs() {
  const disk = browser(), held = new Map<string, () => void>(), waiting: { name: string; take: () => void }[] = [];
  const letGo = (name: string) => { held.delete(name); const i = waiting.findIndex((w) => w.name === name); if (i >= 0) waiting.splice(i, 1)[0]!.take(); };
  const locks = {
    query: async () => ({ held: [...held.keys()].map((name) => ({ name })) }),
    request: (name: string, options: LockOptions, use: (lock: object | null) => unknown) => new Promise((resolve, reject) => {
      const take = () => { held.set(name, () => letGo(name)); void Promise.resolve(use({})).then((v) => { letGo(name); resolve(v); }); };
      if (!held.has(name)) return take();
      if (options.ifAvailable) return resolve(use(null));
      const wait = { name, take };
      waiting.push(wait);
      options.signal?.addEventListener("abort", () => { const i = waiting.indexOf(wait); if (i >= 0) { waiting.splice(i, 1); reject(options.signal!.reason); } });
    }),
  };
  const open = async (session: ReturnType<typeof browser>, build = "b1") => {
    Object.assign(globalThis, { localStorage: disk, sessionStorage: session });
    Object.defineProperty(navigator, "locks", { value: locks, configurable: true });
    const kept = await KeptRun.open("app", build);
    if (!(kept instanceof KeptRun)) throw new Error(kept);
    return kept;
  };
  const close = (kept: KeptRun) => held.get(`${kept.key}:run`)!();
  return { disk, open, close };
}
const AGES_AGO = Date.now() - 60_000;

test("a new tab never takes the place of a tab that's reloading", async () => {
  const { open, close } = tabs(), session = browser(), first = await open(session);
  first.keep([OPEN], END, Date.now() - 2700);
  close(first);
  const newcomer = open(browser());
  await Bun.sleep(50);
  const again = await open(session), other = await newcomer;
  expect(again.key).toBe(first.key);
  expect(again.read()).toHaveProperty("tape");
  expect(other.key).not.toBe(first.key);
  expect(other.read()).toBeNull();
});

test("a new tab goes on from a closed one, and that tab hears so if it comes back", async () => {
  const { open, close } = tabs(), session = browser(), first = await open(session);
  first.keep([OPEN], END, AGES_AGO);
  close(first);
  const other = await open(browser());
  expect([other.key, other.read()]).toMatchObject([first.key, { tape: [OPEN] }]);
  const back = await open(session);
  expect(back.key).not.toBe(first.key);
  expect(back.read()).toBe("another tab");
});

test("a new tab goes on from a run of its own build before a newer one of another build", async () => {
  const { open, close } = tabs(), mine = await open(browser()), others = await open(browser(), "b2");
  mine.keep([OPEN], END, AGES_AGO);
  others.keep([OPEN], END, AGES_AGO + 1000);
  close(mine);
  close(others);
  expect((await open(browser())).key).toBe(mine.key);
  const third = await open(browser(), "b3");
  expect(third.key).not.toBe(others.key);
  expect(third.read()).toBeNull();
});

test("a seventh tab is told there's no place for it", async () => {
  const { open } = tabs();
  for (let i = 0; i < 6; i++) await open(browser());
  expect(open(browser())).rejects.toThrow("too many tabs");
});

test("only the oldest closed run makes way, and only when the room runs out", async () => {
  const { disk, open, close } = tabs(), kept = [];
  const run = (n: number): Entry[] => [OPEN, ...Array.from({ length: n }, (_, i): Entry => [0, i, i, "mark", i, 4_000_000_000])];
  for (let i = 0; i < 4; i++) kept.push(await open(browser()));
  const [oldest, newer, stillOpen, playing] = kept as [KeptRun, KeptRun, KeptRun, KeptRun];
  oldest.keep(run(15_000), END, AGES_AGO);
  newer.keep(run(15_000), END, AGES_AGO + 1000);
  stillOpen.keep(run(12_000), END, AGES_AGO - 1000);
  close(oldest);
  close(newer);
  const dropped: string[] = [], refusals: string[] = [], tape: Entry[] = [OPEN], runs = () => [...disk.items.keys()].filter((k) => k.endsWith(":run")).sort();
  playing.onDrop = (key) => dropped.push(key);
  playing.onRefuse = (why) => refusals.push(why);
  playing.keep(tape, END);
  expect(runs()).toHaveLength(4);
  tape.push(...run(20_000).slice(1));
  playing.keep(tape, END);
  expect(playing.read()).toMatchObject({ tape: [OPEN], behind: true });
  await Bun.sleep(5);
  playing.keep(tape, END);
  expect(dropped).toEqual([oldest.key]);
  expect(refusals).toEqual([]);
  expect(runs()).toEqual([newer, stillOpen, playing].map((k) => `${k.key}:run`).sort());
  expect(playing.read()).toMatchObject({ tape, behind: false });
});

const stateOf = (deck: Deck) => {
  const sim: Simulator = deck.sim(0)!;
  return [deck.now, screenHash(sim), sim.vm.ops, sim.vm.lastObjectId, sim.memoryUsed(), sim.timers.length, sim.events.map((e) => [e.at, e.label]), [...sim.storage.keys()], sim.sounds.length, sim.reportedWarnings.length];
};

for (const name of APPS) test(`${name}: another page goes on from a saved state exactly as this one did`, () => {
  const app = pack(name), deck = newDeck(app), disk: Blobs = new Map(), saves: SavedRun[] = [];
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  const on = (ms: number) => deck.run(0, deck.now.clockUs + ms * 1000);
  for (let i = 0; i < 40 && !deck.sim(0)!.exited && !deck.sim(0)!.crash; i++) {
    if (i % 3 === 0) { deck.act(0, "press", ["enter", "up", "down"][(i / 3) % 3]!); on(130); deck.act(0, "release", ["enter", "up", "down"][(i / 3) % 3]!); }
    if (i % 5 === 2) { deck.act(0, "touch", 150 + i, 300); on(60); deck.act(0, "lift"); }
    on(400);
    deck.mark();
    try {
      const saved = deck.save((id) => disk.has(id));
      if (!saved) continue;
      for (const [id, bytes] of saved.blobs) disk.set(id, bytes);
      saves.push(structuredClone({ ...saved, blobs: new Map() }));
    } catch (e) { expect(String(e)).toContain("waiting code"); }
  }
  expect(saves.length).toBeGreaterThan(1);
  for (const saved of [saves[0]!, saves[saves.length >> 1]!, saves.at(-1)!]) {
    const again = newDeck(app);
    let restored = 0;
    for (const _ of again.replay(deck.tape, deck.now, undefined, undefined, undefined, { saved: { ...saved, blobs: disk }, restored: () => { restored++; } }));
    expect(restored).toBe(1);
    expect(again.marks.filter((m) => !m.same)).toEqual([]);
    expect(stateOf(again)).toEqual(stateOf(deck));
    expect(again.tape).toEqual(deck.tape);
  }
}, 30_000);

const KEYS_APP = `
import Toybox.Application;
import Toybox.WatchUi;
class Key {
    var k, hash;
    function initialize(key, h) { k = key; hash = h; }
    function hashCode() { return hash; }
    function equals(o) { return o instanceof Key && o.k == k; }
}
var kept = { new Key(1, 1) => "one", new Key(6, 6) => "six", new Key(3, 3) => "three" };
function keptKey(k, h) { return kept.get(new Key(k, h)); }
function keepKey(k, h, v) { kept.put(new Key(k, h), v); return kept.size(); }
class LeakApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new WatchUi.View()]; }
}
`;

test("a restored Dictionary still finds, replaces and grows keys that have their own equals and hashCode", () => {
  const project = mkdtempSync(join(tmp, "keys-"));
  cpSync(join(import.meta.dir, "../fixtures/leaks"), project, { recursive: true, filter: (from) => !/\/(bin|source\/.*)$/.test(from) });
  writeFileSync(join(project, "source", "Keys.mc"), KEYS_APP);
  const built = buildCold(project);
  if (!built.ok) throw new Error(built.raw);
  const app = packPrg(built.prg, "keys"), deck = newDeck(app), again = newDeck(app);
  const call = (from: Deck, path: string, args: string) => { const told = callPath(from.sim(0)!, path, args); return "crash" in told ? told.crash : told.result; };
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  deck.run(0, 1_000_000);
  expect(call(deck, "keepKey", '1 1 "uno"')).toBe("3");
  const saved = deck.save(() => false)!;
  for (const _ of again.replay(deck.tape, deck.now, undefined, undefined, undefined, { saved, restored() {} }));
  const snapshots = new Snapshots(), vm = again.sim(0)!.vm, before = snapshots.take([vm.globals]);
  for (const _ of ["the saved run", "the snapshot"]) {
    expect(["1 1", "6 6", "6 1", "3 3", "9 1"].map((key) => call(again, "keptKey", key))).toEqual(['"uno"', '"six"', '"six"', '"three"', "null"]);
    expect(call(again, "keepKey", '6 6 "sei"')).toBe("3");
    for (const key of [4, 5, 7]) call(again, "keepKey", `${key} ${key} "new"`);
    expect(["1 1", "6 6", "7 7"].map((key) => call(again, "keptKey", key))).toEqual(['"uno"', '"sei"', '"new"']);
    snapshots.restore(before);
  }
}, 30_000);

test("a saved state isn't used with a watch that opened differently", () => {
  const deck = newDeck();
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  deck.run(0, 1_000_000);
  const saved = deck.save(() => false)!, other: Entry[] = [[0, 0, 0, "open", { ...VISITOR, storage: { a: [1, 2, 3] } }], ...deck.tape.slice(1)];
  expect(() => { for (const _ of newDeck().replay(other, deck.now, undefined, undefined, undefined, { saved, restored() {} })); }).toThrow("didn't open the way it did before");
  deck.act(0, "press", "up");
  expect(deck.save(() => false)).toBeNull();
});

test("an app's state is still saved after its phone was switched off and on, and the phone still answers", () => {
  const app = pack("fixtures/web"), deck = newDeck(app), again = newDeck(app), phone = { routes: [{ url: "*", json: { ok: true } }] };
  deck.act(0, "open", VISITOR);
  deck.act(0, "phone", phone);
  deck.act(0, "start");
  deck.run(0, 1_000_000);
  deck.act(0, "phone", null);
  deck.act(0, "phone", phone);
  deck.run(0, 2_000_000);
  deck.mark();
  const saved = deck.save(() => false)!;
  for (const _ of again.replay(deck.tape, deck.now, undefined, undefined, undefined, { saved, restored() {} }));
  for (const from of [deck, again]) { from.act(0, "press", "enter"); from.run(0, 30_000_000); }
  expect(again.sim(0)!.webLog.length).toBeGreaterThan(0);
  expect(again.sim(0)!.webLog).toEqual(deck.sim(0)!.webLog);
  expect(stateOf(again)).toEqual(stateOf(deck));
}, 30_000);

test("a state is saved only when watch 1's launch is all that came before it", () => {
  const deck = newDeck(pack("demos/station"));
  for (const seat of [0, 1]) { deck.act(seat, "open", VISITOR); deck.act(seat, "start"); }
  deck.run(0, 1_000_000);
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  deck.act(1, "close");
  deck.run(0, 2_000_000);
  expect(deck.save(() => false)).toBeNull();
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  deck.run(0, 1_000_000);
  expect(deck.save(() => false)).not.toBeNull();
});

test("a damaged saved state leaves the whole run still playable", () => {
  const app = pack("demos/station"), deck = newDeck(app);
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  deck.run(0, 3_000_000);
  deck.mark();
  const saved = deck.save(() => false)!, { state } = saved, again = newDeck(app);
  const damaged = [
    { ...saved, state: { ...state, kinds: state.kinds.slice(0, 50) } },
    { ...saved, blobs: new Map() },
    { ...saved, blobs: new Map([...saved.blobs].map(([id, bytes]) => [id, new Uint8Array(bytes.length)])) },
  ];
  for (const start of damaged) expect(() => { for (const _ of again.replay(deck.tape, deck.now, undefined, undefined, undefined, { saved: start, restored() {} })); }).toThrow();
  for (const _ of again.replay(deck.tape, deck.now));
  expect(again.marks.filter((m) => !m.same)).toEqual([]);
  expect(stateOf(again)).toEqual(stateOf(deck));
}, 30_000);

test("a picked-up run keeps its saved state only until the app opens again", () => {
  const kept = new KeptRun(browser(), "app", "b1"), tape: Entry[] = [OPEN];
  kept.goOn("earlier", tape);
  kept.keep(tape, END);
  expect(kept.run).toBe("earlier");
  const quick = new KeptRun(browser(), "app", "b1");
  quick.goOn("earlier", tape);
  quick.keep([OPEN], END);
  expect(quick.run).not.toBe("earlier");
});

const AFTER_CLOSING: [what: string, edit: Extract<Action, ["storage" | "setting", ...unknown[]]>, saved: Record<string, unknown>][] = [
  ["saved data edited", ["storage", { bonus: 42 }], { bonus: 42 }],
  ["a setting changed", ["setting", "goal", 12], { opened: 1, "prop:before24": "kept", "prop:goal": 12 }],
  ["a setting put back to its default", ["setting", "goal"], { opened: 1, "prop:before24": "kept" }],
];
for (const [what, edit, saved] of AFTER_CLOSING) test(`${what} after the app closed is still there when the run plays again, and the app doesn't run`, () => {
  const app = pack("fixtures/watchdata"), deck = newDeck(app), again = newDeck(app);
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  deck.run(0, 500_000);
  deck.act(0, "setting", "goal", 11);
  deck.act(0, "quit");
  const { ops } = deck.sim(0)!.vm;
  deck.act(0, ...edit);
  expect(deck.sim(0)!.exited).toBeTruthy();
  for (const _ of again.replay(deck.tape, deck.now));
  expect(Object.fromEntries([...again.sim(0)!.storage].map(([k, v]) => [k, valueToJson(v)]))).toEqual(saved);
  expect([deck.sim(0)!.vm.ops, again.sim(0)!.vm.ops]).toEqual([ops, ops]);
});
