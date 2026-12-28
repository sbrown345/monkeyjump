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
