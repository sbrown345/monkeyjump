import { expect, test } from "bun:test";
import { resolvePath } from "../src/sim/debug.ts";
import { valueToJson } from "../src/sim/sim.ts";
import { Session } from "../src/session.ts";
import { sharedPrg } from "./fixtures.ts";

const flying = () => {
  const session = new Session(sharedPrg("demos/skylark"), { logFile: false }).start();
  session.run("until view.ready == true 60s; press enter; wait 1s");
  return session;
};
const land = (session: Session, taken: number, metresOff = 0) => session.run(`set view.course.next ${taken}; set view.course.taken ${taken}; call view.flight.stand; set view.flight.x ${(valueToJson(resolvePath(session.sim, "view.flight.x")) as { $f: number }).$f + metresOff}; set view.flight.state 1; set view.flight.h 3.0; set view.flight.speed 30.0; set view.flight.power 1; set view.flight.flaps true; until view.flight.state == 0 20s; wait 3s`);
const rings = (session: Session) => Number(resolvePath(session.sim, "view.course.taken"));

test("landing on the way keeps the rings taken when START takes off again", () => {
  const session = flying();
  land(session, 4);
  session.run("press enter; wait 500ms");
  expect(rings(session)).toBe(4);
}, 120_000);

test("landing beside the runway after the last ring leaves the round to be ended on it", () => {
  const session = flying();
  land(session, 10, 60);
  session.run("expect view.course.onRunway == false; press enter; wait 500ms");
  expect(rings(session)).toBe(10);
}, 120_000);

test("START after the landing that ends the round begins a new one", () => {
  const session = flying();
  land(session, 10);
  session.run("press enter; wait 500ms");
  expect(rings(session)).toBe(0);
}, 120_000);
