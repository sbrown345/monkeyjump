import { beforeAll, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import { mjSystemRun, systemReport } from "../src/lab/system.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { otherMeasuredWatches } from "./other-watches.ts";

const devices = [DEFAULT_DEVICE, ...otherMeasuredWatches()], logs = new Map<string, string>();
const prgs = new Map<string, string>();
beforeAll(async () => {
  const out = mkdtempSync(join(tmpdir(), "mj-system-"));
  for (const device of devices) {
    const built = await buildAsync(join(import.meta.dir, "..", "lab", "system"), { device, release: true, tryDevice: true, out: join(out, `${device}.prg`) });
    if (!built.ok) throw new Error(built.raw);
    prgs.set(device, built.prg);
    logs.set(device, mjSystemRun(built.prg, device));
  }
}, 120_000);
const first = (text: string, crashes = [] as Parameters<typeof systemReport>[2]) => systemReport(text, logs.get(DEFAULT_DEVICE)!, crashes).split("\n")[0];

test.each(devices)("on the %s one opening of MJ System gets to the end by itself", (device) => {
  const log = logs.get(device)!;
  expect(systemReport(log, log)).toStartWith("The run: opened 1 time. It got to the end, and the background service ran afterwards\n");
  expect(log).toContain("#S sync left start=true recording=true");
  expect(log).not.toContain("threw a");
  expect(log.length).toBeLessThan(8_000);
});

test("the report's first line says how a run that didn't finish ended", () => {
  const log = logs.get(DEFAULT_DEVICE)!.replace(/ at=\d+ t=/, " at=1000000000 t=");
  const early = log.slice(0, log.indexOf("#S second same")), midSync = log.slice(0, log.indexOf("#S isSyncNeeded"));
  const crash = { time: "2001-09-09T01:47:00Z", error: "System Error", app: "MJ System", file: "MJSYSTEM", at: "", firmware: "" };
  expect(first(early)).toContain("It closed early, with no crash in the watch's log; the last thing tried was 'second'");
  expect(first(early, [crash])).toContain("It crashed after trying 'second': System Error");
  expect(first(early, [{ ...crash, time: "2001-09-08T01:47:00Z" }])).toContain("It closed early");
  expect(first(midSync)).toContain("It asked for a sync that never finished");
  expect(first("")).toContain("hasn't been opened");
});

test("what MJ System saw on the fenix 9 Pro is what mj does", () => {
  const log = logs.get(DEFAULT_DEVICE)!, at = (line: string) => Number(new RegExp(`^#S ${line}.* t=(\\d+)$`, "m").exec(log)![1]);
  expect(log).toContain("#S race callback after=1100 at=1000/1000/1000/1000");
  expect(log).toContain("#S second same=false");
  expect(log).toContain("#S second history has a new activity");
  expect(at("second same") - at("second firstStopped")).toBeGreaterThan(2_900);
  expect(at("second same") - at("second firstStopped")).toBeLessThan(3_300);
});

test("an app that crashes while it records leaves the activity in the history", () => {
  const s = new Session(prgs.get(DEFAULT_DEVICE)!, { logFile: false, storage: { next: 11 } }), saved: string[] = [];
  s.sim.onActivitySaved = ({ name }) => saved.push(name);
  s.start();
  s.step("state activityHistory running 5000 1800 2026-10-20T07:00");
  s.step("wait 60s");
  expect(s.sim.crash?.detail).toBe("Cannot create a new session while recording is active");
  expect(saved).toEqual([expect.stringMatching(/-mj-left\.fit$/)]);
  expect(s.sim.watch.activityHistory.map((a) => a.distanceM)).toEqual([5000, 0]);
});

test("opened after a stop, MJ System carries on after the step that stopped it", () => {
  const log = mjSystemRun(prgs.get(DEFAULT_DEVICE)!, DEFAULT_DEVICE, { next: 8 });
  expect(log).not.toContain("#S try record");
  expect(log).toContain("#S notifySyncComplete returned");
});

test("if the app comes back after its sync, it ends with the step that may crash it", () => {
  const log = mjSystemRun(prgs.get(DEFAULT_DEVICE)!, DEFAULT_DEVICE, { next: 11, askedToSyncAt: 0 });
  expect(log).toContain("sinceSync=");
  expect(log.indexOf("#S app left start=true")).toBeLessThan(log.indexOf("#S try another while recording"));
  expect(log).not.toContain("#S try startSync");
});
