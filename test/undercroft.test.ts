import { expect, test } from "bun:test";
import { resolvePath } from "../src/sim/debug.ts";
import { Session } from "../src/session.ts";
import { sharedPrg } from "./fixtures.ts";

const NOTE = 2, CAUGHT = 1, CLEAR = 2, AT_OUT = 5;

test("a note read again after being caught counts once at the end", () => {
  const session = new Session(sharedPrg("demos/undercroft"), { logFile: false }).start(), at = (path: string) => Number(resolvePath(session.sim, path));
  const loaded = "until view.walls != null 60s; wait 300ms";
  const readFirst = () => {
    let i = 0;
    while (at(`view.world.items[${i}].kind`) !== NOTE) i++;
    session.run(`set view.world.column ${at(`view.world.items[${i}].x`)}; set view.world.row ${at(`view.world.items[${i}].y`)}; call view.world.arrive; wait 200ms; expect view.world.reading != null; press enter; wait 200ms; expect view.world.reading == null`);
  };
  session.run(`${loaded}; press enter; wait 200ms; ${loaded}`);
  for (let life = 0; life < 2; life++) {
    readFirst();
    session.run(`set view.world.over ${CAUGHT}; wait 1500ms; press enter; wait 300ms; ${loaded}`);
  }
  for (let floor = 0; floor < 3; floor++) {
    readFirst();
    session.run(`set view.world.over ${CLEAR}; wait 4s${floor < 2 ? `; press enter; wait 300ms; press enter; ${loaded}` : ""}`);
  }
  expect({ screen: at("view.at"), notes: at("view.notes") }).toEqual({ screen: AT_OUT, notes: 3 });
}, 120_000);
