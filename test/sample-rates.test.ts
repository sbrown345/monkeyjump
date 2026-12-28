import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Session } from "../src/session.ts";
import { buildRunner } from "./runner-app.ts";

test("each motion sensor has a highest sample rate, and another name throws", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-rates-"));
  try {
    const prg = await buildRunner(tmp, "rates", {
      field: "var mTold as Boolean = false;",
      onUpdate: `if (!mTold) {
          mTold = true;
          var names = [:accelerometer, :gyroscope, :magnetometer, :sonar];
          for (var i = 0; i < 4; i++) {
            try { System.println("rate " + Toybox.Sensor.getMaxSampleRateForSensorType(names[i])); } catch (e instanceof Lang.InvalidValueException) { System.println("rate refused"); }
          }
        }`,
      permissions: ["Sensor"],
    });
    const { sim } = new Session(prg!, { logFile: false }).start();
    sim.runFor(500);
    expect(sim.log.map((l) => l.text).filter((t) => t.startsWith("rate"))).toEqual([`rate ${sim.profile.sensor.maxAccelRate}`, "rate 100", "rate 50", "rate refused"]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}, 60_000);

test.each([
  ["Sensor.getMaxSampleRate()", "watch-app", []],
  ["Sensor.unregisterSensorDataListener()", "watch-app", []],
  ["Sensor.getMaxSampleRate()", "datafield", ["Sensor"]],
  ["WatchUi.animate(new WatchUi.Text({}), :locX, WatchUi.ANIM_TYPE_LINEAR, 0, 9, 1.0, null)", "datafield", []],
])("%s stops a %s with permissions %j, whatever catches it", async (call, type, permissions) => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-refused-"));
  try {
    const prg = await buildRunner(tmp, "refused", { typecheck: 0, onUpdate: `try { Toybox.${call}; System.println("ran"); } catch (e) { System.println("caught"); }`, type, permissions: permissions as string[] });
    const { sim } = new Session(prg!, { logFile: false }).start();
    sim.runFor(1500);
    expect(sim.crash?.kind).toContain("Permission Required");
    expect(sim.log.map((l) => l.text).filter((t) => t === "ran" || t === "caught")).toEqual([]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}, 60_000);
