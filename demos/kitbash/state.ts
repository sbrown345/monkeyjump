import { chooseDevice } from "../../src/app/project.ts";
import { Session } from "../../src/session.ts";
import { resolvePath } from "../../src/sim/debug.ts";
import { valueToJson } from "../../src/sim/sim.ts";

// Starts the app and reads numbers in it by paths such as "view.world.health".
export function play(prg: string, randomSeed?: number) {
  const session = new Session(prg, { deviceId: chooseDevice(undefined, undefined, { prg }).device, randomSeed });
  session.start();
  return { session, number: (path: string) => Number(valueToJson(resolvePath(session.sim, path))) };
}
