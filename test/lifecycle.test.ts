import { expect, test } from "bun:test";
import { Session } from "../src/session.ts";
import { sharedPrg } from "./fixtures.ts";

const SCENARIO_MS = 800;

function traces(): string[] {
  const s = new Session(sharedPrg("lab/lifecycle")).start();
  s.sim.runFor(45 * SCENARIO_MS);
  expect(s.sim.crash).toBeNull();
  const said = s.sim.log.map((l) => l.text);
  expect(said).toContain("#B done");
  return said.flatMap((l) => /^#B s=(\w+) t=(.*)$/.exec(l)?.slice(1).join(" ") ?? []);
}

test("views get their callbacks in the order MJ Life measured on the watch", () => {
  expect(traces()).toEqual(expect.arrayContaining([
    "ru3 T,MU",
    "push T,AI,MH,AL,AS,AU,AU",
    "switch T,BI,MH,BL,BS,BU,BU",
    "push2 T,AI,BI,MH,BL,BS,BU,BU",
    "popBoth T,BH,MS,MU,MU",
    "pushPop T,AI,MH",
    "ruHidden T",
    "recover T,ML,MS,MU,MU",
  ]));
}, 60_000);

test("requests and transitions made while a view is being shown follow Garmin's simulator", () => {
  const said = traces();
  expect(said).toEqual(expect.arrayContaining([
    "pop T,BH,AL,AS,AU,AU",
    "ruInLayout T,AI,MH,AL,AS,AU,AU,AU",
    "ruInShow T,AI,MH,AL,AS,AU,AU,AU",
    "pushInLayout T,AI,MH,AL,BI,AS,AU,AU,AH,BL,BS,BU,BU",
    "pushInShow T,AI,MH,AL,AS,BI,AU,AU,AH,BL,BS,BU,BU",
    "pushInUpdate T,AI,MH,AL,AS,AU,BI,AU,AH,BL,BS,BU,BU",
  ]));
  const after = (name: string) => said[said.findIndex((l) => l.startsWith(`${name} `)) + 1];
  expect(after("ruInHide")).toBe("pushOver T,BI,AH,BL,BS,BU,BU,BU");
  expect(after("pushInHide")).toBe("pushOver T,BI,AH,BI,BL,BS,BU,BU,BH,BL,BS,BU,BU");
}, 60_000);
