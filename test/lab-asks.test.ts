import { expect, test } from "bun:test";
import { EXPERIMENTS, instructionsFor } from "../src/lab/lab.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";

const ASKS_FOR_MORE: Record<string, string> = {
  drag: "fingers",
  finger: "fingers",
  feel: "fingers, turning and breath",
  mix: "only an ear can tell what the music did",
  glow: "a phone films the screen",
  fontsheet: "screenshots",
  turned: "screenshots",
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
