import { afterAll, beforeAll, expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { buildAsync } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import type { PhoneOptions } from "../src/sim/phone.ts";
import { FramePacer, type PacedFrame } from "../src/sim/frame-pacer.ts";
import { DEFAULT_DEVICE, installedDevices, loadProfile, similarDevices } from "../src/sim/profile.ts";
import { compareValues } from "../src/tools/compare-values.ts";
import { replayReport } from "../src/tools/replay.ts";
import { compareReplay, comparisonText, pairFrames } from "../src/tools/replay-compare.ts";
import { type AppInfo, fromBase64, packApp, unpackApp, type WebApp } from "../src/web/bundle.ts";
import { reportZip } from "../src/web/debug/report.ts";
import { packWebApp } from "../src/web/export.ts";
import { launcher } from "../src/web/launch.ts";
import { Deck, type DeckHooks, type Entry, tell } from "../src/web/tape.ts";
import type { Fn, MModule } from "../src/vm/values.ts";
import { sharedPrg } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..");
const CLI = join(ROOT, "src", "cli.ts");
const tmp = mkdtempSync(join(tmpdir(), "mj-replay-test-"));
const prgs: Record<string, string> = {};
const VISITOR = { epochS: 1_790_000_000, timezone: "Europe/London", randomSeed: 7 };

beforeAll(async () => {
  for (const name of ["basic", "processes", "web", "zones"] as const) prgs[name] = sharedPrg(`fixtures/${name}`);
  prgs.tictactoe = sharedPrg("demos/tictactoe");
}, 120_000);

afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function page(name: string, hooks: DeckHooks = {}, debug = true, device = DEFAULT_DEVICE) {
  const packed = packWebApp(new Session(prgs[name]!, { logFile: false, deviceId: device }).sim, { title: name, debug, garminFonts: true }).app;
  const app = unpackApp(packed), fonts = mkdtempSync(join(tmp, "fonts-"));
  return { packed, info: app.info, deck: new Deck(launcher(app, fonts, writeFileSync), hooks) };
}

// A browser stops a run wherever its frame budget ends, so this stops at odd moments too.
function runFor(deck: Deck, ms: number, seat = 0) {
  const sim = deck.sim(seat)!, untilUs = sim.clock + ms * 1000;
  let turns = 0;
  while (sim.clock < untilUs && !sim.crash) { turns = 0; deck.run(seat, untilUs, () => ++turns > 3); }
  deck.mark();
}

function save(name: string, { deck, info, packed }: { deck: Deck; info: AppInfo; packed: string }, tape: Entry[] = deck.tape) {
  const path = join(tmp, `${name}.zip`);
  writeFileSync(path, reportZip({ info, sim: deck.sim(0)!, tape, end: deck.now, said: [], shot: null, spot: null, wrong: "it flickers" }, `${name}.zip`, fromBase64(packed), []));
  return path;
}

function playBasic() {
  const it = page("basic"), { deck } = it;
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  runFor(deck, 700);
  deck.act(0, "press", "enter");
  runFor(deck, 130);
  deck.act(0, "release", "enter");
  runFor(deck, 555);
  deck.act(0, "touch", 100, 200);
  runFor(deck, 40);
  deck.act(0, "lift");
  runFor(deck, 900);
  return { ...it, path: save("basic", it) };
}

test("time spent away from the page counts towards the next background event", () => {
  const { deck } = page("processes"), sim = () => deck.sim(0)!;
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  runFor(deck, 2000);
  expect(sim().sys.runs.length).toBe(1);
  deck.act(0, "epoch", sim().epochS + 600);
  runFor(deck, 2000);
  expect(sim().sys.runs.length).toBe(2);
});

test("a saved recording replays in mj to the same frame, screen and log", () => {
  const { deck, path } = playBasic(), sim = deck.sim(0)!, r = replayReport(path);
  try {
    expect(r.checks).toEqual({ same: 5, of: 5 });
    expect([r.session.sim.clock, r.session.sim.frameCount]).toEqual([sim.clock, sim.frameCount]);
    expect(r.session.sim.log).toEqual(sim.log);
    expect(sim.log.length).toBeGreaterThan(0);
  } finally { r.dispose(); }
});

test("a replay after a restart can stop earlier than the launch before it did", () => {
  const it = page("basic"), { deck } = it;
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  runFor(deck, 2000);
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  runFor(deck, 1500);
  const r = replayReport(save("restarted", it), { atMs: 1000 });
  try { expect(Math.round(r.reachedMs / 100)).toBe(10); } finally { r.dispose(); }
});

test("a report from a page without DevTools replays too, and says where its draw calls are", () => {
  const it = page("basic", {}, false), { deck } = it;
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  runFor(deck, 900);
  deck.act(0, "press", "enter");
  runFor(deck, 300);
  const path = save("plain", it), r = replayReport(path, { draws: true });
  r.dispose();
  expect(it.info.debug).toBeUndefined();
  expect(r.checks).toEqual({ same: 2, of: 2 });
  expect(r.draws).toMatch(/1\. \w+\(.*\)/);
  expect(strFromU8(unzipSync(readFileSync(path))["REPORT.md"]!)).toContain("`mj replay` with `--draws` lists them");
});

test("a browser's first frame can be dated before the app's start, and the recording still replays", () => {
  const it = page("tictactoe"), { deck } = it;
  for (const seat of [0, 1]) { deck.act(seat, "open", VISITOR); deck.act(seat, "start"); }
  deck.run(0, -1000);
  runFor(deck, 300);
  const r = replayReport(save("early", it));
  r.dispose();
  expect(r.checks).toEqual({ same: 2, of: 2 });
});

test("a replay stops where it is asked, and lists the frame's draws", () => {
  const { path } = playBasic(), r = replayReport(path, { atMs: 1000, draws: true });
  try {
    expect(r.session.sim.nowMs()).toBeGreaterThanOrEqual(1000);
    expect(r.session.sim.nowMs()).toBeLessThan(1200);
    expect(r.draws).toContain(`Every draw to the screen in frame ${r.session.sim.frameCount}`);
    expect(r.draws).toMatch(/1\. \w+\(.*\) at \w+\.mc:\d+ in \w+/);
  } finally { r.dispose(); }
});

test("a replay says when the screen first differs from the page's", () => {
  const it = playBasic(), tape = structuredClone(it.deck.tape), mark = tape.filter((e) => e[3] === "mark")[2]!;
  mark[5] = 0;
  const r = replayReport(save("other", it, tape));
  r.dispose();
  expect(r.checks).toMatchObject({ same: 4, of: 5, firstOtherMs: mark[2] / 1000 });
});

test("the same inputs can go to another build of the app, and to no other app", () => {
  const { path } = playBasic(), r = replayReport(path, { app: prgs.basic });
  r.dispose();
  expect(r.checks).toBeNull();
  expect(r.session.sim.log.some((l) => l.text.startsWith("KEY"))).toBe(true);
  expect(() => replayReport(path, { app: prgs.web })).toThrow("is another app");
});

test("mj replay runs steps on the replayed state, and refuses a file that isn't a report", () => {
  const { path } = playBasic(), shot = join(tmp, "after.png");
  const mj = (...args: string[]) => { const r = Bun.spawnSync(["bun", CLI, "replay", ...args], { cwd: ROOT }); return { code: r.exitCode, text: r.stdout.toString() + r.stderr.toString() }; };
  const good = mj(path, `wait 100ms; shot ${shot}`), bad = mj(join(ROOT, "README.md"));
  expect(good.text).toContain("the screen matched the page at all 5 checks");
  expect([good.code, Bun.file(shot).size > 0]).toEqual([0, true]);
  expect([bad.code, bad.text.includes("isn't a report")]).toEqual([1, true]);
});

test("a report can't name files outside the replay, or answer a request with one", () => {
  const send = (name: string, change: (app: WebApp, tape: Entry[]) => void) => {
    const it = playBasic(), app = unpackApp(it.packed), tape = structuredClone(it.deck.tape);
    change(app, tape);
    return () => replayReport(save(name, { ...it, info: app.info, packed: packApp(app) }, tape));
  };
  expect(send("font", (app) => { app.fonts["../../out.ttf"] = new Uint8Array(4); })).toThrow('it names the file "../../out.ttf"');
  expect(send("profile", ({ info }) => { info.profile.fonts[0]!.file = "/etc/hostname"; })).toThrow('it names the file "/etc/hostname"');
  expect(send("device", ({ info }) => { info.profile.id = "../secret"; })).toThrow('it names the file "../secret"');
  expect(send("tape", (_, tape) => { tape.splice(1, 0, [0, 0, 0, "phone", { routes: [{ url: "*", file: "/etc/hostname" }] }]); })).toThrow("with a file from your disk");
  expect(send("history-watch", ({ info }) => { info.watch = [["history.heartRate", "/tmp/secret.txt"]]; })).toThrow("reads a history file from your disk");
  expect(send("history-tape", (_, tape) => { tape.splice(1, 0, [0, 0, 0, "set", "history.heartRate", "/tmp/secret.csv"]); })).toThrow("reads a history file from your disk");
  expect(send("bad-seat", (_, tape) => { tape.splice(1, 0, [99, 0, 0, "redraw"]); })).toThrow("invalid entry");
  expect(send("empty-tape", (_, tape) => { tape.length = 0; })).toThrow("malformed or too long");

  const it = playBasic(), hangPath = join(tmp, "hang.zip");
  writeFileSync(hangPath, reportZip({ info: it.info, sim: it.deck.sim(0)!, tape: it.deck.tape, end: { ...it.deck.now, ticks: 999_999_999 }, said: [], shot: null, spot: null, wrong: "" }, "hang.zip", fromBase64(it.packed), []));
  const done = replayReport(hangPath);
  done.dispose();
  expect(done.reachedMs).toBeGreaterThan(0);
});

test("a web reply that came over the network is in the recording, so a replay needs none", async () => {
  let asked = 0;
  const phone: PhoneOptions = { live: true, allowHttp: true }, body = new TextEncoder().encode('{"best":42}');
  const it = page("web", { fetch: async () => { asked++; return { ok: true, status: 200, contentType: "application/json", body, delayMs: 0, from: "live" }; } }), { deck } = it;
  deck.act(0, "open", VISITOR);
  deck.act(0, "phone", phone);
  deck.act(0, "start");
  for (let i = 0; i < 6; i++) { runFor(deck, 1000); await Bun.sleep(0); }
  const sent = asked, r = replayReport(save("web", it));
  r.dispose();
  expect(sent).toBeGreaterThan(1);
  expect(asked).toBe(sent);
  expect(r.session.sim.log).toEqual(deck.sim(0)!.log);
  expect(r.checks).toEqual({ same: 6, of: 6 });
});

test("two linked watches replay together", () => {
  const it = page("tictactoe"), { deck } = it;
  for (const seat of [0, 1]) { deck.act(seat, "open", { ...VISITOR, randomSeed: 7 + seat }); deck.act(seat, "start"); }
  runFor(deck, 500);
  for (const [seat, key] of [[0, "enter"], [1, "down"]] as const) {
    deck.act(seat, "press", key);
    runFor(deck, 90, seat);
    deck.act(seat, "release", key);
    runFor(deck, 1500, seat);
  }
  const r = replayReport(save("two", it));
  r.dispose();
  expect(r.checks).toEqual({ same: 10, of: 10 });
  expect(r.session.peers.map((p) => p.sim.log)).toEqual([deck.sim(1)!.log]);
});

test("opening the app again starts a new recording and keeps the one before", () => {
  const { deck } = playBasic(), first = deck.tape, end = deck.now;
  deck.act(0, "open", VISITOR);
  expect(deck.before).toEqual({ tape: first, end });
  expect(deck.tape.map((e) => e[3])).toEqual(["open"]);
});

test("a recording's many small moves are told as one input", () => {
  const { deck } = page("basic");
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  deck.act(0, "touch", 1, 2);
  for (let x = 0; x < 5; x++) deck.act(0, "move", x, 2);
  deck.act(0, "lift");
  deck.act(0, "by hand", "mSpeed = 3");
  expect(tell(deck.tape).map((t) => t.what)).toEqual(["the app opens", "touch 1, 2", "drag…", "lift the finger", "mSpeed = 3 (a replay can't repeat this)"]);
});

test("a debugger path reaches a private member by the name in the source", () => {
  const session = new Session(prgs.zones!, { logFile: false }).start();
  expect(session.sim.views.at(-1)?.view.f.size).toBeGreaterThan(0);
  session.run("wait 100ms");
  expect(session.step("inspect view.zones 0")).not.toContain("globals/");
});

test("only the first audible tone pays for starting the speaker, though a page empties the list of sounds", () => {
  const base = loadProfile(DEFAULT_DEVICE), profile = { ...base, facts: { ...base.facts, deviceSettings: { ...(base.facts?.deviceSettings as object), tones: true } } };
  const { sim } = new Session(prgs.basic!, { logFile: false, profile }), charged: string[] = [];
  sim.charge = (key: string) => { charged.push(key); };
  const { native } = [...(sim.vm.native.get("Toybox.Attention") as MModule).members.values()].find((m) => (m as Fn)?.name === "playTone") as Fn;
  for (let i = 0; i < 3; i++) { native!(sim.vm, null, [1]); sim.sounds.length = 0; }
  expect(charged.filter((key) => key.startsWith("Attention"))).toEqual(["Attention.playTone.audibleFirst", "Attention.playTone.audible", "Attention.playTone.audible"]);
});

interface Runner { loops?: number; radius?: number; onPickUp?: string; onUpdate?: string; pickUp?: string; field?: string; saves?: string }

const runnerSource = ({ loops = 0, radius = 20, onPickUp = "", onUpdate = "", pickUp = "pickUp", field = "", saves = '"best" => 30' }: Runner) => `import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

function waste(loops as Number) as Void { for (var i = 0; i < loops; i++) {} }

class RunnerView extends WatchUi.View {
    private var mX as Float = 40.0;
    private var mSpeed as Float = 90.0;
    private var mLast as Number = 0;
    private var mTrail as Array<Float> = [] as Array<Float>;
    private var mTimer as Timer.Timer = new Timer.Timer();
    private var mSeen as Number = 0;
    private var mWentBack as Boolean = false;
    ${field}
    function initialize() { View.initialize(); }
    function look() as Void { if (System.getTimer() < mSeen) { mWentBack = true; } mSeen = System.getTimer(); }
    function onShow() as Void {
        mTimer.start(method(:${pickUp}), 170, true);
        waste(${loops * 3});
        look();
        Application.Storage.setValue("game", {${saves}});
    }
    function ${pickUp}() as Void { waste(${loops * 3}); mTrail.add(mX); ${onPickUp} }
    function turn() as Void { waste(${loops}); mSpeed = -1.3 * mSpeed; }
    function onUpdate(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        look();
        mX += mSpeed * (mLast == 0 ? 0 : now - mLast) / 1000.0;
        mLast = now;
        if (mX > 400.0 || mX < 30.0) { mSpeed = -mSpeed; }
        ${onUpdate}
        waste(${loops});
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.fillCircle(mX, 233, ${radius});
        WatchUi.requestUpdate();
    }
}

class RunnerInput extends WatchUi.BehaviorDelegate {
    private var mView as RunnerView;
    function initialize(view as RunnerView) { BehaviorDelegate.initialize(); mView = view; }
    function onKey(evt as WatchUi.KeyEvent) as Boolean { mView.turn(); return true; }
}

class BasicApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new RunnerView();
        return [view, new RunnerInput(view)];
    }
}
`;

async function buildRunner(name: string, runner: Runner, device = DEFAULT_DEVICE) {
  const dir = join(tmp, `runner-${name}`), basic = join(ROOT, "fixtures", "basic");
  mkdirSync(join(dir, "source"), { recursive: true });
  for (const part of ["resources", "manifest.xml", "monkey.jungle"]) cpSync(join(basic, part), join(dir, part), { recursive: true });
  writeFileSync(join(dir, "source", "Runner.mc"), runnerSource(runner));
  writeFileSync(join(dir, "manifest.xml"), readFileSync(join(basic, "manifest.xml"), "utf8").replace(/<iq:product id="[^"]*"/, `<iq:product id="${device}"`));
  const built = await buildAsync(dir, { out: join(dir, "bin", "Runner.prg"), device });
  if (!built.ok) throw new Error(built.raw);
  return built.prg!;
}

const AFTER_THREE_S = "if (mTrail.size() > 17)";
const RUNNERS = {
  recorded: {},
  slow: { loops: 3000 },
  large: { radius: 30, onUpdate: "for (var i = 0; i < 300; i++) { dc.fillCircle(200, 200, 130); }" },
  crashes: { onUpdate: `${AFTER_THREE_S} { mTrail[99] = 0.0; }` },
  closes: { onPickUp: `${AFTER_THREE_S} { System.exit(); }` },
  jumps: { onPickUp: `${AFTER_THREE_S} { mX += 1.0; }`, field: "private var mLives as Number = 3;", pickUp: "collect", saves: '"best" => 0, "level" => 2' },
} satisfies Record<string, Runner>;
const runners = {} as Record<keyof typeof RUNNERS, string>;
const zips = { recorded: "", slow: "" };

beforeAll(async () => {
  await Promise.all(Object.entries(RUNNERS).map(async ([name, runner]) => { runners[name as keyof typeof RUNNERS] = await buildRunner(name, runner); }));
  for (const name of ["recorded", "slow"] as const) {
    prgs.runner = runners[name];
    const it = page("runner"), { deck } = it;
    deck.act(0, "open", VISITOR);
    deck.act(0, "start");
    for (const ms of [900, 1130, 1210]) {
      runFor(deck, ms);
      deck.act(0, "press", "enter");
      runFor(deck, 95);
      deck.act(0, "release", "enter");
    }
    runFor(deck, 1500);
    zips[name] = save(`runner-${name}`, it);
  }
}, 120_000);

const comparedWith = (name: keyof typeof RUNNERS, more: { from?: string; atMs?: number } = {}) =>
  compareReplay(zips.recorded, { app: runners[name], image: join(tmp, `${name}.png`), ...more });
const SAME_VALUES = { changed: [], onlyBefore: [], onlyAfter: [] };

test("slower code reaches the same moment when it is held to the recorded frame times", () => {
  const own = replayReport(zips.recorded), plain = replayReport(zips.recorded, { app: runners.slow });
  own.dispose();
  plain.dispose();
  expect(compareValues(own.session.sim, plain.session.sim)!.changed.map((c) => c.path)).toContain("view.mX");

  const held = comparedWith("slow");
  expect(held.values).toMatchObject(SAME_VALUES);
  expect(held).toMatchObject({ pixels: { changed: 0 }, frames: { onlyLeft: 0, onlyRight: 0, partedAt: null }, timesRanOutMs: { left: null, right: null }, recording: { matchesPage: true, crash: null } });
  expect([held.right.ms, held.right.frame]).toEqual([held.left.ms, held.left.frame]);
  expect(held.pairedCost.right.typicalMs).toBeGreaterThan(held.pairedCost.left.typicalMs + 5);
  expect(held.freely.drawn).toBeLessThan(held.right.frame);
  expect(held.freely.valuesUnlikeHeld!.differ).toBeGreaterThan(0);
  expect(comparisonText(held)).toContain("may show another part of the game");
  expect(comparedWith("recorded").freely.valuesUnlikeHeld).toMatchObject({ differ: 0 });
  expect(comparisonText(held)).toContain(`Values: ${held.values!.compared} of ${held.values!.compared} are the same`);
});

test("quicker code reaches the same moment too, with timers and setup work before its first frame", () => {
  const held = compareReplay(zips.slow, { app: runners.recorded, image: join(tmp, "quicker.png") });
  expect(held).toMatchObject({ values: SAME_VALUES, pixels: { changed: 0 }, frames: { onlyLeft: 0, onlyRight: 0, partedAt: null } });
  expect(held.pairedCost.right.typicalMs).toBeLessThan(held.pairedCost.left.typicalMs - 5);
});

test("--from puts another build on the left, held to the same frame times", () => {
  const c = comparedWith("recorded", { from: runners.large, atMs: 400 });
  expect([c.left.build, c.right.build]).toEqual([runners.large, runners.recorded]);
  expect(c.values).toMatchObject(SAME_VALUES);
  expect(Math.abs(c.pairedCost.left.typicalMs - comparedWith("large", { atMs: 400 }).freely.typicalMs)).toBeLessThan(1);
  expect(c.pixels.box!.w).toBeWithin(55, 62);
  expect(comparedWith("large", { from: runners.large, atMs: 400 })).toMatchObject({ pixels: { changed: 0 }, pairedCost: { left: c.pairedCost.left, right: c.pairedCost.left } });
});

test("a comparison lists the values that play differently and the fields only one build has", () => {
  const jumped = comparedWith("jumps");
  expect(jumped.values!.changed.map((c) => c.path)).toContain("view.mX");
  expect(jumped.pixels.changed).toBeGreaterThan(0);
  expect(comparedWith("jumps", { atMs: 2000 })).toMatchObject({ askedMs: 2000, pixels: { changed: 0 } });
  expect(jumped.values).toMatchObject({ onlyBefore: [], onlyAfter: ["view.mLives", "storage[\"game\"][\"level\"]"] });
  expect(jumped.values!.changed).toContainEqual({ path: 'storage["game"]["best"]', before: "30", after: "0" });
  expect(jumped.frames.partedAt).toMatchObject({ left: ["RunnerView.pickUp"], right: ["RunnerView.collect"] });
});

test("a build that crashes or closes early is reported and its values aren't compared", () => {
  const crashed = comparedWith("crashes"), closed = comparedWith("closes");
  expect([crashed.values, crashed.whyNoValues, crashed.right.closed]).toEqual([null, "ended", false]);
  expect(crashed.right.crash!.atMs).toBeGreaterThan(3000);
  expect(crashed.freely.crash).not.toBeNull();
  expect([crashed.frames.paired, crashed.freely.drawn]).toEqual([crashed.right.frame - 1, crashed.right.frame - 1]);
  expect(crashed.frames.onlyLeft).toBeGreaterThan(0);
  expect(crashed.frames.onlyRight).toBe(0);
  expect(closed).toMatchObject({ values: null, whyNoValues: "ended", right: { closed: true, crash: null }, left: { closed: false } });
});

const otherWatch = similarDevices(DEFAULT_DEVICE, 50).matches.map((m) => m.id).find((id) => installedDevices().includes(id) && loadProfile(id).width !== loadProfile(DEFAULT_DEVICE).width);

test.skipIf(!otherWatch)("a recording from another watch is compared on that watch", async () => {
  const device = otherWatch!, prg = await buildRunner("other-watch", {}, device);
  prgs.otherWatch = prg;
  const it = page("otherWatch", {}, true, device);
  it.deck.act(0, "open", VISITOR);
  it.deck.act(0, "start");
  runFor(it.deck, 1500);
  const c = compareReplay(save("otherWatch", it), { app: prg, image: join(tmp, "otherWatch.png") });
  expect(c).toMatchObject({ device, values: SAME_VALUES, pixels: { changed: 0 } });
  expect(readFileSync(c.image).readUInt32BE(16)).toBe(loadProfile(device).width * 2 + 8);
});

test("a comparison refuses a recording with two launches, two watches or a glance", () => {
  const it = playBasic(), refusal = (name: string, more: Entry) => () => compareReplay(save(name, it, [...it.deck.tape, more]), { app: prgs.basic!, image: join(tmp, `${name}.png`) });
  const [, turn, clockUs] = it.deck.tape.at(-1)!;
  expect(refusal("twice", [0, turn, clockUs, "open", VISITOR])).toThrow("opens the app again");
  expect(refusal("pair", [1, 0, 0, "open", VISITOR])).toThrow("two watches");
  expect(refusal("glance", [0, turn, clockUs, "glance"])).toThrow("glance");
});

test("mj replay --compare exits 2 for a crash in the new build, 0 for a difference, and says what it needs", async () => {
  const mj = async (...args: string[]) => {
    const p = Bun.spawn(["bun", CLI, "replay", zips.recorded, ...args], { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
    const [text, error, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
    return { code, text: text + error };
  };
  const compare = ["--compare", join(tmp, "cli.png")], other = ["--compare", join(tmp, "cli2.png")];
  const [crashed, fixed, noApp, noCompare, steps] = await Promise.all([
    mj("--app", runners.crashes, ...compare), mj("--app", runners.recorded, "--from", runners.crashes, ...other),
    mj(...compare), mj("--app", runners.slow, "--from", runners.large), mj("wait 1s", "--app", runners.slow, ...compare),
  ]);
  expect(crashed.code).toBe(2);
  expect(crashed.text).toContain("right: ");
  expect(crashed.text).toContain("Runner.mc:");
  expect(fixed.code).toBe(0);
  expect(fixed.text).toContain("Values: not compared, because the left crashed at");
  expect([noApp, noCompare, steps].map(({ code }) => code)).not.toContain(0);
  expect(noApp.text).toContain("--compare needs --app");
  expect(noCompare.text).toContain("--from needs --compare");
  expect(steps.text).toContain("Leave out --compare");
}, 60_000);

test("frames are paired by their place in the recording, up to where other callbacks ran", () => {
  const frame = (recorded: number | null, ...ran: string[]): PacedFrame => ({ recorded, startUs: (recorded ?? 9) * 1000, endUs: (recorded ?? 9) * 1000 + 500, beginUs: (recorded ?? 9) * 1000, callbacksSinceLastFrame: [...ran, "onUpdate"] });
  const left = [frame(0), frame(1), frame(2, "tick"), frame(3), frame(4, "tick")];
  const { pairs, ...rest } = pairFrames(left, [frame(0), frame(2, "tick"), frame(3), frame(4, "onKey"), frame(null)]);
  expect(pairs.map(([l, r]) => [l.recorded, r.recorded])).toEqual([[0, 0], [2, 2], [3, 3]]);
  expect(rest).toEqual({ onlyLeft: 1, onlyRight: 0, partedAt: { ms: 4, frame: 5, left: ["tick"], right: ["onKey"] } });
});

test("a held run skips the recorded frames it didn't ask for and runs freely once they end", () => {
  const recorded = [0, 100, 200].map((us, i): PacedFrame => ({ recorded: i, beginUs: us, startUs: us + 5, endUs: us + 50, callbacksSinceLastFrame: [] })), pacer = new FramePacer(recorded);
  const draw = (clockUs: number, costUs: number) => { pacer.begin(clockUs); const startUs = pacer.start(clockUs); return [startUs, pacer.drew(startUs, startUs + costUs)]; };
  expect([pacer.nextBeginUs(0), draw(0, 80)]).toEqual([0, [5, 50]]);
  expect([pacer.nextBeginUs(190), pacer.afterWork(190, 230), draw(200, 20)]).toEqual([200, 200, [205, 250]]);
  expect([pacer.nextBeginUs(300), pacer.afterWork(300, 330), draw(330, 33)]).toEqual([undefined, 330, [330, 363]]);
  expect(pacer.frames.map((f) => f.recorded)).toEqual([0, 2, null]);
});
