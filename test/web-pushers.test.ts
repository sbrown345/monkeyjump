import { expect, test } from "bun:test";
import { loadProfile } from "../src/sim/profile.ts";
import { pusherFor } from "../src/web/pushers.ts";

test("a round watch's buttons sit where they are on its case, with LIGHT opposite START", () => {
  const watch = loadProfile();
  expect(["enter", "back", "down", "up", "light"].map((key) => pusherFor(watch, key)?.turnDeg)).toEqual([-30, 30, 150, 180, -150]);
});

test("a rectangular watch's buttons sit on the side they are nearest", () => {
  const watch = { round: false, buttons: [{ id: "enter", at: { x: 1.27, y: 0.22 } }, { id: "menu", hold: true, holdOn: "enter", at: { x: 1.27, y: 0.22 } }, { id: "esc", at: { x: 0.26, y: 1.4 } }] };
  expect(pusherFor(watch, "enter")).toEqual({ x: 1, y: 0.22, turnDeg: 0 });
  expect(pusherFor(watch, "back")).toEqual({ x: 0.26, y: 1, turnDeg: 90 });
});

test("a button the device files don't place gets none on the case", () => {
  const watch = { round: true, buttons: [{ id: "enter" }] };
  for (const key of ["enter", "up", "light"]) expect(pusherFor(watch, key)).toBeUndefined();
});
