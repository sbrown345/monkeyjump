import { beforeAll, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { holdWarning } from "../src/sim/hold-shortcuts.ts";

let prg = "";
beforeAll(async () => {
  const out = join(mkdtempSync(join(tmpdir(), "mj-holds-")), "app.prg");
  const built = await buildAsync(join(import.meta.dir, "..", "fixtures", "pageinput"), { device: DEFAULT_DEVICE, out });
  if (!built.ok) throw new Error(built.raw);
  prg = built.prg;
});

function play(steps: string) {
  const s = new Session(prg, { deviceId: DEFAULT_DEVICE, logFile: false }).start();
  s.run(`wait 500ms; ${steps}; wait 1s`);
  return {
    keys: s.sim.log.map((l) => l.text).filter((t) => /^(pressed|released) /.test(t)),
    warnings: s.sim.warnings.map((w) => w.text).filter((t) => t.startsWith("holding ")),
    covered: s.sim.suspended,
  };
}

test.each([
  ["start", 4, "START opens voice commands"],
  ["down", 8, "DOWN opens the music controls"],
  ["back", 5, "BACK opens the recently used apps"],
])("holding %s opens the watch's shortcut: a warning, and the app never hears it come up", (key, code, says) => {
  const { keys, warnings, covered } = play(`hold ${key} 1s`);
  expect(keys).toEqual([`pressed ${code}`]);
  expect(warnings).toEqual([expect.stringContaining(says)]);
  expect(covered).toBe(false);
});

test("the app hears the next press after a shortcut, as on the fenix 9 Pro", () => {
  expect(play("hold start 1s; wait 1s; press start").keys).toEqual(["pressed 4", "pressed 4", "released 4"]);
});

test("a hold of 533 ms is an ordinary press, and the menu hold still reaches the app", () => {
  const { keys, warnings } = play("hold start 533ms; wait 1s; hold up 1s");
  expect(keys.slice(0, 2)).toEqual(["pressed 4", "released 4"]);
  expect(keys).toHaveLength(4);
  expect(warnings).toEqual([]);
});

test("a covered app doesn't hear a button come up", () => {
  const s = new Session(prg, { deviceId: DEFAULT_DEVICE, logFile: false }).start(), { sim } = s;
  s.run("wait 500ms");
  const release = sim.keyDown("start");
  sim.runFor(200);
  sim.suspendApp();
  release();
  sim.runFor(200);
  sim.resumeApp();
  sim.runFor(1000);
  expect(sim.log.map((l) => l.text).filter((t) => t.startsWith("released"))).toEqual([]);
});

test.each(["start", "down"])("someone holding %s in a browser stays in the app and gets the warning", (key) => {
  const { sim } = new Session(prg, { deviceId: DEFAULT_DEVICE, logFile: false }).start();
  sim.runFor(500);
  const release = sim.keyDown(key);
  sim.runFor(1000);
  expect(sim.suspended).toBe(false);
  release();
  sim.runFor(1000);
  expect(sim.log.map((l) => l.text).filter((t) => t.startsWith("released"))).toHaveLength(1);
  expect(sim.warnings.filter((w) => w.text.startsWith("holding "))).toHaveLength(1);
});

test("a watch mj has no list for gets a warning that says so", () => {
  expect(holdWarning("enter", undefined)).toContain("mj has no list for this one");
});
