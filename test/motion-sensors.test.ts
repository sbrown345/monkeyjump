import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Session } from "../src/session.ts";
import { buildRunner } from "./runner-app.ts";

const tmp = mkdtempSync(join(tmpdir(), "mj-motion-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const listening = (name: string, asked: string) => buildRunner(tmp, name, {
  typecheck: 0,
  permissions: ["Sensor"],
  field: `var mListening = false;
    function times(d) { return d.timestamp == null ? "none" : d.timestamp.toString(); }
    function told(d) { return d == null ? "null" : d.x.size() + ":" + d.x[0] + "," + d.y[0] + "," + d.z[d.z.size() - 1]; }
    function onData(d as Toybox.Sensor.SensorData) as Void { System.println("acc " + told(d.accelerometerData) + " gyro " + told(d.gyroscopeData) + " mag " + told(d.magnetometerData)); if (d.gyroscopeData != null) { System.println("times " + times(d.gyroscopeData)); } }`,
  onUpdate: `if (!mListening) { mListening = true; Toybox.Sensor.registerSensorDataListener(method(:onData), {:period => 1, ${asked}}); }
    if (now > 2500 && now < 2600) { System.println("info " + Toybox.Sensor.getInfo().mag); }`,
});
const heard = (session: Session, start: string) => session.sim.log.map((l) => l.text).filter((t) => t.startsWith(start));

test("the gyro and mag steps reach a listener at the rate it asked for, from the moment they ran", async () => {
  const session = new Session((await listening("both", ":gyroscope => {:enabled => true, :sampleRate => 50}, :magnetometer => {:enabled => true, :sampleRate => 10}"))!, { logFile: false }).start();
  session.run("gyro 1.5 -2 30; mag 200 -35 410; wait 500ms; gyro 0 0 -90; wait 2s");
  const [first, second] = heard(session, "acc");
  expect(first).toBe("acc null gyro 50:1.500000,-2.000000,-90.000000 mag 10:200,-35,410");
  expect(second).toBe("acc null gyro 50:0.000000,0.000000,-90.000000 mag 10:200,-35,410");
  expect(heard(session, "info")[0]).toBe("info [200, -35, 410]");
}, 60_000);

test("a sensor the listener didn't ask for is null", async () => {
  const session = new Session((await listening("accel", ":accelerometer => {:enabled => true, :sampleRate => 25}, :gyroscope => {:enabled => false, :sampleRate => 25}"))!, { logFile: false }).start();
  session.run("gyro 9 9 9; mag 9 9 9; wait 1500ms");
  expect(heard(session, "acc")[0]).toMatch(/^acc 25:.* gyro null mag null$/);
}, 60_000);

test("timestamps come when asked for, and readings last through a relaunch and a checkpoint", async () => {
  const prg = (await listening("stamped", ":gyroscope => {:enabled => true, :sampleRate => 4, :includeTimestamps => true}, :magnetometer => {:enabled => true, :sampleRate => 1}"))!;
  const session = new Session(prg, { logFile: false }).start();
  session.run("gyro 3 2 1; mag 7 8 9; relaunch; wait 1500ms");
  expect(new Set(heard(session, "acc"))).toEqual(new Set(["acc null gyro 4:3.000000,2.000000,1.000000 mag 1:7,8,9"]));
  const times = JSON.parse(heard(session, "times")[0]!.slice(6)) as number[];
  expect(times).toHaveLength(4);
  expect(times[0]).toBe(0);
  for (const [i, t] of times.entries()) expect(Math.abs(t - (i * Number(session.sim.profile.facts?.sensorBatchMs)) / 4)).toBeLessThanOrEqual(1);
  const again = new Session(prg, { logFile: false });
  again.restore(session.checkpoint());
  expect(heard(again, "acc")).toEqual(heard(session, "acc"));
}, 60_000);

test("a listener that turns no sensor on never hears back, as on the watch", async () => {
  const session = new Session((await listening("nothing", ":gyroscope => {:enabled => false, :sampleRate => 25}"))!, { logFile: false }).start();
  session.run("wait 3500ms");
  expect(heard(session, "acc")).toEqual([]);
  expect(session.sim.crash).toBeNull();
}, 60_000);
