import { Session } from "../../src/session.ts";
import { resolvePath } from "../../src/sim/debug.ts";
import { valueToJson } from "../../src/sim/sim.ts";

// Starts the app, waits until it has loaded, and reads numbers in it by paths such as "view.world.oil".
export function play(prg: string) {
  const session = new Session(prg);
  session.start();
  session.run("watch view.at; until view.walls != null 60s");
  const number = (path: string) => {
    const value = valueToJson(resolvePath(session.sim, path));
    return Number(typeof value === "object" && value !== null && "$f" in value ? value.$f : value);
  };
  return { session, number };
}
