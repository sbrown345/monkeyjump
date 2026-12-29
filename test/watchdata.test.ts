import { afterAll, beforeAll, expect, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newApp } from "../src/app/new.ts";
import { buildAsync } from "../src/build/build.ts";
import { harvestedApiSymbols } from "../src/prg/debugxml.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { loadApi } from "../src/api/apimir.ts";
import type { NotificationLaunch } from "../src/toybox/background.ts";
import { parseActivity, sampleAt } from "../src/sim/activity.ts";
import { appFacts } from "../src/web/app-facts.ts";
import { unpackApp } from "../src/web/bundle.ts";
import { packWebApp } from "../src/web/export.ts";
import { launcher } from "../src/web/launch.ts";
import { Deck, screenHash } from "../src/web/tape.ts";
import { sharedPrg } from "./fixtures.ts";

const tmp = mkdtempSync(join(tmpdir(), "mj-watchdata-test-"));
const VISITOR = { epochS: 1_790_000_000, timezone: "Europe/London", randomSeed: 7 };
let sensorPrg = "";
const prgs: Record<string, string> = {};

beforeAll(async () => {
  for (const name of ["watchdata", "processes"] as const) prgs[name] = sharedPrg(`fixtures/${name}`);
  const dir = join(tmp, "readings");
  newApp(dir, { name: "Readings", devices: [DEFAULT_DEVICE] });
  for (const name of ["manifest.xml", "manifest-debug.xml"]) {
    const file = join(dir, name);
    writeFileSync(file, readFileSync(file, "utf8").replace("<iq:permissions/>", '<iq:permissions><iq:uses-permission id="Sensor"/><iq:uses-permission id="SensorHistory"/></iq:permissions>'));
  }
  writeFileSync(join(dir, "source", "ReadingsView.mc"), `import Toybox.Lang;
import Toybox.Sensor;
import Toybox.SensorHistory;
import Toybox.System;
import Toybox.Time;
import Toybox.WatchUi;
class ReadingsView extends WatchUi.View {
    function initialize() { View.initialize(); }
    function history(seconds as Number, order as SensorHistory.Order) as Void {
        var it = SensorHistory.getHeartRateHistory({:period => new Time.Duration(seconds), :order => order});
        var line = "";
        for (var s = it.next(); s != null; s = it.next()) { line += s.data + " "; }
        System.println(line);
    }
    function listen() as Void { Sensor.registerSensorDataListener(method(:onBatch), {:period => 1, :accelerometer => {:enabled => true, :sampleRate => 25}}); }
    function onBatch(data as Sensor.SensorData) as Void {
        var x = (data.accelerometerData as Sensor.AccelerometerData).x as Array<Number>;
        System.println(x[0] + " " + x[x.size() - 1]);
        if (x[0] < 100) { busy(); }
    }
    function busy() as Void { for (var i = 0; i < 16; i++) { Sensor.getInfo(); } }
    function press() as Void {}
}
`);
  const built = await buildAsync(dir, {});
  if (!built.ok) throw new Error(built.raw);
  sensorPrg = built.prg;
}, 120_000);

afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function page(name: string) {
  const packed = packWebApp(new Session(prgs[name]!, { logFile: false }).sim, { title: name, debug: true, garminFonts: true }).app, printed: string[] = [];
  const deck = new Deck(launcher(unpackApp(packed), mkdtempSync(join(tmp, "fonts-")), writeFileSync), { opened(sim) { sim.onPrint = (l) => { printed.push(l.text); }; } });
  const run = (ms: number) => deck.run(0, deck.sim(0)!.clock + ms * 1000);
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  return { deck, printed, run };
}

test("sensor events come at once and then every second, as in Garmin's simulator", () => {
  const { sim } = new Session(prgs.watchdata!, { logFile: false }).start();
  sim.runFor(2500);
  const at = sim.log.filter((l) => l.text.startsWith("sensor")).map((l) => l.ms);
  expect(at.length).toBe(3);
  for (const [i, gap] of at.slice(1).map((ms, i) => ms - at[i]!).entries()) expect(Math.abs(gap - 1000), `gap ${i}`).toBeLessThan(15);
});

test("a Duration as SensorHistory's :period gives the samples no older than it", () => {
  const s = new Session(sensorPrg, { logFile: false }).start();
  s.run("state history.heartRate 150,140,130,120,110; call view.history 240 0; call view.history 239 0; call view.history 240 1; call view.history 0 0; call view.history 86400 0");
  expect(s.sim.log.map((l) => l.text.trim())).toEqual(["150 140 130", "150 140", "130 140 150", "150", "150 140 130 120 110"]);
});

test("accelerometer batches carry on from each other after a callback longer than one of them", () => {
  const ramp = join(tmp, "ramp.csv");
  writeFileSync(ramp, Array.from({ length: 400 }, (_, i) => `${i * 20},${i * 20},0,0`).join("\n"));
  const s = new Session(sensorPrg, { logFile: false }).start();
  s.run(`replay ${ramp}; call view.listen; wait 5s`);
  const batches = s.sim.log.map((l) => l.text.split(" ").map(Number)), first = batches[0]![0]!;
  expect(s.sim.log[1]!.ms - s.sim.log[0]!.ms).toBeGreaterThan(1200);
  expect(batches.length).toBeGreaterThan(3);
  const batchMs = Number(s.sim.profile.facts?.sensorBatchMs);
  for (const [i, [from, to]] of batches.entries()) {
    expect(Math.abs(from! - (first + i * batchMs))).toBeLessThanOrEqual(1);
    expect(Math.abs(to! - (first + (i + 24 / 25) * batchMs))).toBeLessThanOrEqual(2);
  }
});

test("a tilt after a long callback leaves the batch still due as it was", () => {
  const s = new Session(sensorPrg, { logFile: false }).start();
  s.sim.tiltTo([150, 0, 0]);
  s.run("call view.listen; wait 1100ms");
  s.sim.tiltTo([250, 0, 0]);
  s.run("wait 800ms; call view.busy");
  expect(s.sim.clock).toBeGreaterThan(s.sim.sensor.listener!.next);
  s.sim.tiltTo([500, 0, 0]);
  s.run("wait 1s");
  expect(s.sim.log[1]!.text).toBe("150 250");
});

test("a SimpleDataField draws its label and what compute() returned", async () => {
  const dir = join(tmp, "field"), fixture = join(import.meta.dir, "..", "fixtures", "watchdata");
  cpSync(fixture, dir, { recursive: true, filter: (from) => !/bin$|settings$/.test(from) });
  writeFileSync(join(dir, "manifest.xml"), readFileSync(join(fixture, "manifest.xml"), "utf8").replace('type="watch-app"', 'type="datafield"').replace(/<iq:permissions>.*<\/iq:permissions>/s, ""));
  writeFileSync(join(dir, "source", "WatchDataApp.mc"), `import Toybox.Application;
import Toybox.WatchUi;
class WatchDataApp extends Application.AppBase { function initialize() { AppBase.initialize(); } function getInitialView() { return [new Field()]; } }
class Field extends WatchUi.SimpleDataField { function initialize() { SimpleDataField.initialize(); label = "Speed"; } function compute(info) { return info.currentSpeed; } }`);
  const built = await buildAsync(dir, {});
  if (!built.ok) throw new Error(built.raw);
  const { sim } = new Session(built.prg, { logFile: false, watch: [["speed", "3"]] }).start();
  sim.runFor(1500);
  expect(sim.crash).toBeNull();
  const lit = (from: number, to: number) => sim.screen.px.subarray(Math.round(sim.screen.h * from) * sim.screen.w, Math.round(sim.screen.h * to) * sim.screen.w).some((c) => (c & 0xffffff) !== 0);
  expect({ label: lit(0.2, 0.35), value: lit(0.5, 0.65), above: lit(0, 0.15) }).toEqual({ label: true, value: true, above: false });
});

test("a session saved without stop() keeps the samples it logged", () => {
  const s = new Session(sharedPrg("fixtures/cases"), { storage: { case: "record" } }).start();
  s.run("wait 500ms; press enter; wait 10s; press enter; wait 100ms");
  const samples = Number(/samples (\d+)/.exec(s.sim.log.map((l) => l.text).join("\n"))![1]), perSecond = 25;
  expect(samples).toBeGreaterThanOrEqual(10 * perSecond);
  expect(samples).toBeLessThan(11 * perSecond);
});

test("an activity's elapsed time is 0 after a reset, not the time since the app opened", () => {
  const s = new Session(sharedPrg("fixtures/cases"), { storage: { case: "elapsed time" } }).start();
  s.run("wait 500ms; timer start; wait 3s; timer reset; press enter; wait 100ms");
  expect(s.sim.log.map((l) => l.text)).toContain("elapsed 0");
});

test("a cell of an activity CSV that isn't a number is a gap, and a row with no readable time is left out", () => {
  const rows = parseActivity("t,hr\n0,140\n1,--\n--,150\n2,142");
  expect(rows).toEqual([{ t: 0, heartRate: 140 }, { t: 1 }, { t: 2, heartRate: 142 }]);
  expect(sampleAt(rows, 1.5).heartRate).toBe(142);
});

test("a GPX point with no time comes a second after the one before it", () => {
  const times = (...seconds: (number | null)[]) => parseActivity(`<gpx>${seconds.map((s, i) => `<trkpt lat="1" lon="1.00${i}">${s === null ? "" : `<time>2026-01-01T00:00:${String(s).padStart(2, "0")}Z</time>`}</trkpt>`).join("")}</gpx>`).map((p) => p.t);
  expect(times(10, null, 30)).toEqual([0, 1, 20]);
  expect(times(10, 15, null, null, 30)).toEqual([0, 5, 6, 7, 20]);
  expect(times(null, 10, 12)).toEqual([0, 1, 3]);
  expect(times(null, null)).toEqual([0, 1]);
});

test("a vibration reaches the page as times on and off", async () => {
  const dir = join(tmp, "buzz"), fixture = join(import.meta.dir, "..", "fixtures", "watchdata");
  cpSync(fixture, dir, { recursive: true, filter: (from) => !/bin$|settings$/.test(from) });
  writeFileSync(join(dir, "source", "WatchDataApp.mc"), `import Toybox.Application;
import Toybox.Attention;
class WatchDataApp extends Application.AppBase {
  function initialize() { AppBase.initialize(); }
  function onStart(state) {
    Attention.vibrate([new Attention.VibeProfile(50, 100), new Attention.VibeProfile(100, 50), new Attention.VibeProfile(0, 80), new Attention.VibeProfile(25, 200)]);
    Attention.vibrate([new Attention.VibeProfile(0, 30), new Attention.VibeProfile(50, 40)]);
  }
}`);
  const built = await buildAsync(dir, {});
  if (!built.ok) throw new Error(built.raw);
  const { sim } = new Session(built.prg, { logFile: false }), felt: number[][] = [];
  sim.onVibrate = (pattern) => felt.push(pattern);
  sim.start();
  sim.runFor(100);
  expect(felt).toEqual([[150, 80, 200], [0, 30, 40]]);
});

test("a changed setting tells the app, and goes back to its default", () => {
  const { deck, printed, run } = page("watchdata");
  run(500);
  const { propertyWrites } = deck.sim(0)!;
  deck.act(0, "press", "enter");
  run(50);
  deck.act(0, "release", "enter");
  run(200);
  expect(deck.sim(0)!.propertyWrites).toBe(propertyWrites + 1);
  deck.act(0, "setting", "units", "mi");
  deck.act(0, "setting", "goal");
  run(100);
  expect(printed.filter((l) => l.startsWith("settings"))).toEqual(["settings mi 11", "settings mi 10"]);
});

test("a recorded movement turns the compass from when it is played", () => {
  const { deck, printed, run } = page("watchdata");
  run(1500);
  deck.act(0, "motion", [{ t: 0, ax: 0, ay: 0, az: -1000, heading: 0 }, { t: 1000, ax: 500, ay: 0, az: -866, heading: Math.PI / 2 }]);
  expect(deck.sim(0)!.accelAt(deck.sim(0)!.clock)).toEqual([0, 0, -1000]);
  run(2000);
  expect(printed.filter((l) => l.startsWith("sensor")).map((l) => l.split(" ")[2])).toEqual(["0", "0", "0", "90"]);
  expect(deck.sim(0)!.accelAt(deck.sim(0)!.clock)).toEqual([500, 0, -866]);
});

test("the service, a notification and another app over it play back from the recording", () => {
  const { deck, printed, run } = page("processes");
  run(1000);
  deck.act(0, "service");
  run(500);
  deck.act(0, "cover");
  run(500);
  expect(deck.sim(0)!.suspended).toBe(true);
  deck.act(0, "uncover");
  run(200);
  const { notifications } = deck.sim(0)!.sys;
  expect(deck.act(0, "notification", notifications.length - 1, 1)).toBeNull();
  run(200);
  expect(printed).toContain("message 2 later 2");
  const { tape, now } = deck, last = screenHash(deck.sim(0)!), first = printed.splice(0);
  for (const _ of deck.replay(tape, now));
  expect(printed).toEqual(first);
  expect(screenHash(deck.sim(0)!)).toBe(last);
});

test("a notification opens a closed app with its data", () => {
  const { deck, printed, run } = page("processes");
  run(1000);
  const old = deck.sim(0)!;
  old.stopApp();
  const notification = deck.act(0, "notification", old.sys.notifications.length - 1, "open") as NotificationLaunch;
  printed.length = 0;
  deck.act(0, "open", { ...VISITOR, notification });
  deck.act(0, "start");
  run(500);
  expect(printed[0]).toBe("start from notification 1");
  expect(printed).toContain("message 2 null 1");
});

test("past activities and other apps are the ones `state` names", () => {
  const s = new Session(prgs.watchdata!).start();
  const said = (step: string) => { const from = s.sim.log.length; s.step(step); return s.sim.log.slice(from).map((l) => l.text).filter((l) => !l.startsWith("sensor")); };
  const ID = "2c8f3d4e-5a6b-47c8-b9d0-e1f2a3b4c5d6", own = s.sim.prg.entryPoints[0]!.uuid;
  expect(said("call app.past")).toEqual(["no more"]);
  s.step("state timezone Europe/Paris");
  s.step("state activityHistory running 5000 1800 2026-12-20T07:00, cycling - 3600 -");
  expect(said("call app.past")).toEqual(["past 1 5000 1800 20 at 7", "past 2 null 3600 null", "no more"]);
  s.step("state activityHistory none");
  expect(said("call app.past")).toEqual(["no more"]);
  expect(() => s.step("state activityHistory jogging 1 1 -")).toThrow("no Activity.SPORT_JOGGING");
  expect(() => s.step("state activityHistory running 5000")).toThrow("SPORT METRES SECONDS START");
  expect(said(`call app.installed "manifest-id://${ID}"`)).toEqual(["not installed"]);
  expect(said(`call app.installed "manifest-id://${own}"`)).toEqual(["installed"]);
  s.step(`state installedApps manifest-id://${ID}`);
  expect(said(`call app.installed "manifest-id://${ID.replaceAll("-", "")}"`)).toEqual(["installed"]);
  expect(said(`call app.installed "store-id://${ID}"`)).toEqual(["not installed"]);
  expect(() => s.step("state installedApps Tern")).toThrow("manifest-id://ID");
});

test("DevTools knows what an app can be given", () => {
  const facts = (name: string) => { const { heading, service, notifies, knobs } = appFacts(new Session(prgs[name]!, { logFile: false }).sim); return { heading, service, notifies, knobs }; };
  expect(facts("processes")).toMatchObject({ heading: false, service: true, notifies: true });
  const { knobs, ...rest } = facts("watchdata");
  expect(rest).toEqual({ heading: true, service: false, notifies: false });
  expect(knobs).toEqual(expect.arrayContaining(["heading", "profile.weight", "profile.birthYear", "heartRateZones", "history.heartRate"]));
  expect(knobs).not.toContain("history.stress");
});

test("opening an exported page leaves the API names of every other simulator alone", () => {
  page("watchdata");
  expect(harvestedApiSymbols().size).toBeGreaterThan(0);
  expect([...harvestedApiSymbols().values()]).toContain("Toybox_Application");
  expect(loadApi().scopes["Toybox.Graphics.Dc"]!.drawText!.signature).toContain(" as ");
});
