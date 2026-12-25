import { Session } from "../../src/session.ts";
import { resolvePath } from "../../src/sim/debug.ts";
import { valueToJson } from "../../src/sim/sim.ts";

// Starts the app and reads numbers in it by paths such as "view.race.car.speed".
export function play(prg: string) {
  const session = new Session(prg);
  session.start();
  const number = (path: string) => {
    const v = valueToJson(resolvePath(session.sim, path));
    return Number(v !== null && typeof v === "object" ? Object.values(v)[0] : v);
  };
  // A step that waits ends with the frame it is in, so what goes by time has to read the watch's clock.
  const ms = () => session.sim.clock / 1000;
  const waitUntil = (at: number) => {
    if (at > ms()) session.run(`wait ${Math.ceil(at - ms())}ms`);
  };
  return { session, number, ms, waitUntil };
}
