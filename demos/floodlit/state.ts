import { Session } from "../../src/session.ts";
import { resolvePath } from "../../src/sim/debug.ts";
import { valueToJson } from "../../src/sim/sim.ts";

export const AT = { title: 0, marks: 1, set: 2, run: 3, false: 4, done: 5, pause: 6 };
export const LEFT_X = 90, RIGHT_X = 376, FINGER_Y = 330;

// Starts the app and reads numbers in it by paths such as "view.own.speed".
export function open(prg: string) {
  const session = new Session(prg, { logFile: false });
  session.start();
  const number = (path: string) => {
    const v = valueToJson(resolvePath(session.sim, path));
    return Number(v !== null && typeof v === "object" ? Object.values(v)[0] : v);
  };
  const wait = (ms: number) => session.run(`wait ${Math.max(1, Math.round(ms))}ms`);
  const until = (path: string, value: number, step = 5) => {
    for (let i = 0; number(path) !== value; i++) {
      if (i > 20_000) throw new Error(`${path} never became ${value}`);
      wait(step);
    }
  };
  // Touches the title and waits for the gun.
  const toTheGun = () => {
    until("view.ready", 1, 100);
    wait(900);
    session.run(`tap ${LEFT_X} ${FINGER_Y}`);
    until("view.at", AT.run);
  };
  return { session, number, wait, until, toTheGun };
}
