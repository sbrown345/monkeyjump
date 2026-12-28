import { expect, test } from "bun:test";
import { Session } from "../src/session.ts";
import { callPath } from "../src/sim/debug.ts";
import { sharedPrg } from "./fixtures.ts";

test("a loaded sound knows the id it was loaded with, as in Garmin's simulator", () => {
  const { sim } = new Session(sharedPrg("fixtures/sound"), { logFile: false }).start();
  sim.runFor(100);
  expect(callPath(sim, "view.knowsItsId", "")).toMatchObject({ result: "true" });
}, 60_000);
