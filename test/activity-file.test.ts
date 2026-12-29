import { beforeAll, expect, test } from "bun:test";
import { Decoder, Stream } from "@garmin/fitsdk";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import type { SimOptions } from "../src/sim/sim.ts";
import type { SavedActivity } from "../src/sim/activity-recording.ts";
import { sharedPrg } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..");
const RECORDING = join(ROOT, "fixtures/recording");
const tmp = mkdtempSync(join(tmpdir(), "mj-activity-"));

function run(prg: string, steps: string, opts: SimOptions = {}) {
  const session = new Session(prg, opts), saved: SavedActivity[] = [];
  session.sim.onActivitySaved = (activity) => saved.push(activity);
  session.start().run(steps);
  return { session, saved, lines: () => session.sim.log.map((l) => l.text) };
}

// Garmin's own reader, which fails on a wrong checksum, size or definition.
function read(file: SavedActivity) {
  expect(new Decoder(Stream.fromByteArray([...file.bytes])).checkIntegrity()).toBe(true);
  const { messages, errors } = new Decoder(Stream.fromByteArray([...file.bytes])).read();
  expect(errors).toEqual([]);
  const ownFields = messages.fieldDescriptionMesgs ?? [];
  const own = (message: { developerFields?: Record<string, unknown> } | undefined) => Object.fromEntries(Object.entries(message?.developerFields ?? {}).map(([key, v]) => [String(ownFields[Number(key)]!.fieldName), v]));
  return { ...messages, own };
}

async function build(name: string, code: string, type = "watch-app"): Promise<string> {
  const dir = join(tmp, name);
  mkdirSync(join(dir, "source"), { recursive: true });
  Bun.spawnSync(["cp", "-r", join(RECORDING, "resources"), join(RECORDING, "monkey.jungle"), dir]);
  writeFileSync(join(dir, "manifest.xml"), readFileSync(join(RECORDING, "manifest.xml"), "utf8").replace('type="watch-app"', `type="${type}"`).replace(type === "datafield" ? /<iq:uses-permission id="(Fit|Positioning|Sensor)"\/>/g : "", ""));
  writeFileSync(join(dir, "source", "App.mc"), `import Toybox.Activity; import Toybox.ActivityRecording; import Toybox.Application; import Toybox.FitContributor; import Toybox.Lang; import Toybox.System; import Toybox.WatchUi;\n${code}`);
  const r = await buildAsync(dir, {});
  if (!r.ok) throw new Error(r.raw);
  return r.prg;
}
const app = (name: string, onKey: string) => build(name, `
class RecApp extends Application.AppBase { function initialize() { AppBase.initialize(); } function getInitialView() { return [new WatchUi.View(), new Keys()]; } }
class Keys extends WatchUi.InputDelegate { var s; var f; var n = 0; function initialize() { InputDelegate.initialize(); } function set(type, value, count) { n++; var x = s.createField("f" + (n - 2), n, type, {:count => count}); if (value != null) { x.setData(value); } } function onKey(e) { n++; ${onKey} return true; } }`);

let prg: Record<"convert" | "files" | "field", string>;
beforeAll(async () => {
  const [convert, files, field] = await Promise.all([
    app("convert", `if (n == 1) { s = ActivityRecording.createSession({:name => "conv"}); s.start(); set(2, 300, 1); set(1, -200, 1); set(4, 5.7, 1); set(3, -5.7, 1); set(2, [1, 2], 3); set(9, 1.5d, 1); set(6, 3000000000l, 1); set(8, 5, 1); set(2, null, 1); } else { s.stop(); s.save(); }`),
    app("files", `if (n == 1) { s = ActivityRecording.createSession({:name => "never started"}); s.save(); }
    if (n == 2) { s = ActivityRecording.createSession({:name => "thrown away"}); s.start(); } if (n == 3) { s.discard(); }
    if (n == 4) { s = ActivityRecording.createSession({:name => "forgotten"}); s.start(); s.stop(); s = ActivityRecording.createSession({:name => "left running"}); s.start(); }
    if (n == 5) { System.exit(); }`),
    build("field", `class RecApp extends Application.AppBase { function initialize() { AppBase.initialize(); } function getInitialView() { return [new Field()]; } }
class Field extends WatchUi.SimpleDataField { var f; function initialize() { SimpleDataField.initialize(); label = "x"; f = createField("double_speed", 0, FitContributor.DATA_TYPE_FLOAT, {}); }
  function compute(info) { f.setData(info.currentSpeed * 2); return 1; } }`, "datafield"),
  ]);
  prg = { convert, files, field };
}, 60_000);

test("a session prints what Garmin's simulator prints, laps and timer events included", () => {
  const { lines } = run(sharedPrg("fixtures/recording"), "wait 12s");
  expect(lines()).toEqual(readFileSync(join(RECORDING, "expected-garmin.txt"), "utf8").trim().split("\n"));
});

test("the saved file has the activity, its laps and the app's own fields", () => {
  const { saved, session } = run(sharedPrg("fixtures/recording"), "wait 12s", { watch: [["speed", "3"], ["location", "51.5,-0.12"], ["gps", "on"], ["heartRate", "144"]] });
  expect(saved.map((s) => s.name)).toEqual(["2026-11-17-10-00-00-jumping.fit"]);
  const { sportMesgs, eventMesgs, recordMesgs, lapMesgs, sessionMesgs, activityMesgs, own } = read(saved[0]!);
  expect(sportMesgs![0]).toMatchObject({ name: "Jumping", sport: "training", subSport: "cardioTraining" });
  expect(eventMesgs!.map((e) => e.eventType)).toEqual(["start", "stopAll", "start", "stopAll"]);

  expect(recordMesgs).toHaveLength(8);
  expect(recordMesgs![1]).toMatchObject({ heartRate: 144, speed: 3, altitude: 120, positionLat: Math.round(51.5 * 2 ** 31 / 180), positionLong: Math.round(-0.12 * 2 ** 31 / 180) });
  expect(own(recordMesgs![0])).toEqual({});
  expect(own(recordMesgs!.at(-1))).toEqual({ jumps: 80, pair: [8.5, 8.25] });

  expect(lapMesgs!.map((l) => [l.messageIndex, Math.round(l.totalElapsedTime!), Math.round(l.totalTimerTime!), l.lapTrigger, own(l).lap_note])).toEqual([[0, 3, 3, "manual", "first"], [1, 2, 2, "manual", "second"], [2, 4, 2, "sessionEnd", "second"]]);
  expect(sessionMesgs![0]).toMatchObject({ sport: "training", numLaps: 3, avgSpeed: 3, avgHeartRate: 144, sportProfileName: "Jumping" });
  expect(sessionMesgs![0]!.totalDistance).toBeCloseTo(21, 0);
  expect(own(sessionMesgs![0])).toEqual({ total: -9 });
  expect(activityMesgs![0]).toMatchObject({ numSessions: 1, type: "manual" });
  expect(session.step("state")).toMatchObject({ activityHistory: expect.stringMatching(/^training 21 \d+ 20/) });
}, 30_000);

test("numbers that don't fit their field wrap and lose their fraction, as in Garmin's simulator", () => {
  const { saved } = run(prg.convert, "press enter; wait 1500ms; press enter; wait 1s"), { recordMesgs, own } = read(saved[0]!);
  expect(own(recordMesgs!.at(-1))).toEqual({ f0: 44, f1: 56, f2: 5, f3: -5, f4: [1, 2, null], f5: 1.5, f6: 3_000_000_000, f7: 5 });
}, 30_000);

test("which sessions leave a file", () => {
  const { saved, session } = run(prg.files, "press enter; wait 1s; press enter; wait 1s; press enter; wait 1s; press enter; wait 1s; press enter; wait 1s");
  expect(saved.map((s) => s.name.replace(/^[\d-]*/, ""))).toEqual(["forgotten.fit"]);
  expect(session.sim.warnings.map((w) => w.text).filter((t) => t.includes("without saving"))).toHaveLength(1);
}, 30_000);

test("the activity around a data field is saved when its timer resets, with the field's own data", () => {
  const steps = "timer start; wait 3s; timer lap; wait 2s; timer stop; timer reset";
  const { saved } = run(prg.field, `state speed 2.5; wait 1s; ${steps}; wait 1s; ${steps}`);
  expect(saved).toHaveLength(2);
  for (const file of saved) {
    const { recordMesgs, lapMesgs, own } = read(file);
    expect(lapMesgs!.map((l) => Math.round(l.totalTimerTime!))).toEqual([3, 2]);
    expect(own(recordMesgs!.at(-1))).toEqual({ double_speed: 5 });
  }
}, 30_000);

test("--activity plays into the file, and a checkpoint, a snapshot and a relaunch don't save it twice", () => {
  const gpx = join(tmp, "run.csv");
  writeFileSync(gpx, "t,speed,heartrate,lat,lon\n0,2,100,51.0,0\n10,4,150,51.1,0.1\n");
  const { saved, session } = run(sharedPrg("fixtures/recording"), "wait 5s", { activityFile: gpx }), half = session.snapshot(), checkpoint = session.checkpoint();
  session.run("wait 7s");
  expect(saved).toHaveLength(1);
  const first = saved[0]!.bytes;
  expect(read(saved[0]!).recordMesgs!.map((r) => r.heartRate)).toEqual([100, 105, 110, 115, 120, 125, 125, 130]);
  session.restoreSnapshot(half);
  session.run("wait 7s");
  expect(saved.map((s) => s.bytes)).toEqual([first, first]);
  session.restore(checkpoint);
  expect(saved).toHaveLength(2);
  session.run("wait 7s; relaunch; wait 12s");
  expect(saved).toHaveLength(4);
  expect(saved[2]!.bytes).toEqual(first);
}, 30_000);

test("mj run writes the file and says where", () => {
  const cwd = mkdtempSync(join(tmp, "cwd-")), prg = sharedPrg("fixtures/recording");
  const run = (...args: string[]) => Bun.spawnSync(["bun", join(ROOT, "src/cli.ts"), "run", prg, "wait 12s", ...args], { cwd }).stdout.toString();
  const said = run(), path = join(cwd, "out/activities/2026-11-17-10-00-00-jumping.fit");
  expect(said).toContain(`saved the activity to ${path}`);
  expect(readdirSync(join(cwd, "out/activities"))).toEqual(["2026-11-17-10-00-00-jumping.fit"]);
  expect((JSON.parse(run("--json")) as { activities: string[] }).activities).toEqual([path]);
}, 30_000);
