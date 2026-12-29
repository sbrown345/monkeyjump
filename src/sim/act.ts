import { type ServiceEvent, startService } from "./processes.ts";
import { callPath, setPath } from "./debug.ts";
import type { Simulator, SwipeDirection } from "./sim.ts";
import { setWatch } from "./watch.ts";

export type SimAction =
  | ["start"] | ["quit"] | ["elapse closed", untilUs: number] | ["swipe", SwipeDirection] | ["type", text: string] | ["sleep"] | ["wake"]
  | ["timer", Parameters<Simulator["activityTimer"]>[0]] | ["tilt", x: number, y: number, z: number] | ["heading", radians: number] | ["gyro" | "mag", x: number, y: number, z: number]
  | ["cover"] | ["uncover"] | ["stop sync", afterMs: number] | ["service", event?: ServiceEvent] | ["message", json: string] | ["signin", values: Record<string, string>]
  | ["hold", key: string, ms: number] | ["tap", x: number, y: number] | ["drag", points: [number, number][], ms: number]
  | ["choose", item: number] | ["state", key: string, value: string] | ["assign", path: string, value: string] | ["call", path: string, args: string];

// What a script step or a recorded input does to a watch, so a recording of a script plays back to the same state.
export function actOn(sim: Simulator, action: SimAction, allowFiles = false): unknown {
  switch (action[0]) {
    case "start": return void sim.start();
    case "quit": return sim.stopApp();
    case "elapse closed": return sim.exited ? sim.runUntil(action[1]) : undefined;
    case "swipe": return sim.swipe(action[1]);
    case "type": return sim.typeText(action[1]);
    case "sleep": return sim.enterSleep();
    case "wake": return sim.exitSleep();
    case "timer": return sim.activityTimer(action[1]);
    case "tilt": return sim.tiltTo([action[1], action[2], action[3]]);
    case "heading": sim.sensor.heading = action[1]; return;
    case "gyro":
    case "mag": return sim.setReading(action[0], [action[1], action[2], action[3]]);
    case "cover": return sim.suspendApp();
    case "uncover": return sim.resumeApp();
    case "stop sync": sim.sys.stopSyncAfterMs = action[1]; return;
    case "service": return startService(sim, action[1] ?? { name: "temporal" });
    case "message": return sim.sendFromPhone(action[1]);
    case "signin": return sim.answerSignIn(action[1]);
    case "hold": return sim.pressKey(action[1], action[2]);
    case "tap": return sim.tap(action[1], action[2]);
    case "drag": return sim.dragPath(action[1], action[2]);
    case "choose":
      sim.views.at(-1)!.view.nat.focus = action[1];
      return sim.pressKey("enter");
    case "state": return setWatch(sim, action[1], action[2], allowFiles);
    case "assign": return setPath(sim, action[1], action[2]);
    case "call": return callPath(sim, action[1], action[2]);
  }
}
