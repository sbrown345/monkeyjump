import { expect, test } from "bun:test";
import { EXPERIMENTS, instructionsFor, onlyMeasuredElsewhere, pick, runsOn } from "../src/lab/lab.ts";
import { DEFAULT_DEVICE, keepsLongLogs, loadProfile } from "../src/sim/profile.ts";
import { otherMeasuredWatches } from "./other-watches.ts";

const ASKS_FOR_MORE: Record<string, string> = {
  drag: "fingers",
  finger: "fingers",
  feel: "fingers, turning and breath",
  mix: "only an ear can tell what the music did",
  glow: "a phone films the screen",
  fontsheet: "screenshots",
  turned: "screenshots",
  fractions: "screenshots",
  edges: "screenshots",
  probe: "screenshots of the look pages",
  hold: "whether the watch keeps an app is about opening others",
  size: "which apps installed",
  memory: "the last test crashes",
  hunt: "crashes on purpose",
  risky: "crashes on purpose",
  film: "carries on after a crash",
  pool: "carries on after a crash",
  speed: "carries on after a crash",
};
const MORE = /\b(again|reopen|press|tap|swipe|turn|hold|keep|screenshot|prompt|needs you|tell claude)\b/i;

test("a watch test asks the user only to open it: redesign one that needs more, or give the reason here", () => {
  const more = EXPERIMENTS.filter((e) => MORE.test(instructionsFor(e, DEFAULT_DEVICE))).map((e) => e.id);
  expect(more.sort()).toEqual(Object.keys(ASKS_FOR_MORE).sort());
});

test.each(otherMeasuredWatches())("a batch for the %s has what times its calls, and names what only another watch has run", (device) => {
  const batch = pick([], false, device).map((e) => e.id);
  expect(batch).toContain("probe");
  expect(pick([], false, DEFAULT_DEVICE).map((e) => e.id)).not.toContain("calls");
  expect(onlyMeasuredElsewhere(device)).toContain("limits");
  expect(onlyMeasuredElsewhere(DEFAULT_DEVICE)).toEqual([]);
});

test("MJ Calls is due until the watch has run it on the firmware it has now", () => {
  const calls = EXPERIMENTS.find((e) => e.id === "calls")!, own = loadProfile(DEFAULT_DEVICE);
  const due = (callsFirmware: string | undefined, firmware: string | undefined) => !calls.isMeasured!({ ...own, facts: { callsFirmware } }, firmware);
  expect([due("1.0", "1.0"), due("1.0", "1.1"), due(undefined, "1.0"), due(undefined, undefined)]).toEqual([false, true, true, true]);
});

test("each experiment is offered only from the Connect IQ its app needs", () => {
  const on = (ciqVersion: string) => EXPERIMENTS.filter((e) => runsOn(e, { ciqVersion })).map((e) => e.id);
  expect(on("3.4.5")).toEqual([]);
  for (const id of ["fontsheet", "turned", "pages", "finger", "feel"]) expect(on("4.2.0")).not.toContain(id);
  for (const id of ["probe", "calls", "drag", "memory"]) expect(on("4.2.0")).toContain(id);
});

test.each(otherMeasuredWatches().filter((device) => !keepsLongLogs(device)))("the %s's instructions ask for the screenshots that replace its short log", (device) => {
  for (const e of EXPERIMENTS.filter((e) => e.showsLogAsDots)) expect(instructionsFor(e, device)).toContain("SCREENSHOT");
  expect(instructionsFor(EXPERIMENTS.find((e) => e.id === "speed")!, device, "buffers")).not.toContain("SCREENSHOT");
  expect(instructionsFor(EXPERIMENTS.find((e) => e.id === "speed")!, device, "buffers")).toContain("to close by itself (about 1 min)");
});
