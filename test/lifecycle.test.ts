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

test("requests and transitions made while a view is being shown follow the watch", () => {
  const said = traces();
  expect(said).toEqual(expect.arrayContaining([
    "pop T,BH,AL,AS,AU,AU",
    "ruInLayout T,AI,MH,AL,AS,AU,AU,AU",
    "ruInShow T,AI,MH,AL,AS,AU,AU,AU",
    "pushInLayout T,AI,MH,AL,BI,AS,AU,AU,AU,AH,BL,BS,BU,BU,BU",
    "pushInShow T,AI,MH,AL,AS,BI,AU,AH,BL,BS,BU,BU,BU",
    "pushInUpdate T,AI,MH,AL,AS,AU,BI,AH,BL,BS,BU,BU,BU",
  ]));
  const after = (name: string) => said[said.findIndex((l) => l.startsWith(`${name} `)) + 1];
  expect(after("ruInHide")).toBe("pushOver T,BI,AH,BL,BS,BU,BU,BU");
  expect(after("pushInHide")).toBe("pushOver T,BI,AH,BI,BL,BS,BU,BH,BL,BS,BU,BU,BU");
}, 60_000);

function said(name: string, steps: string) {
  const s = new Session(sharedPrg("fixtures/cases"), { storage: { case: name } }).start();
  s.run(steps);
  expect(s.sim.crash).toBeNull();
  return s.sim.log.map((l) => l.text);
}

test("a view that a timer switches to while another app covers this one is shown when the app comes back", () => {
  const lines = said("switch when covered", "wait 500ms; suspend 3s; wait 500ms");
  expect(lines.slice(lines.indexOf("A onHide"))).toEqual(["A onHide", "switch", "B onLayout", "B onShow", "B onUpdate", "B onUpdate"]);
  const covered = new Session(sharedPrg("fixtures/cases"), { storage: { case: "switch when covered" } }).start();
  covered.run("wait 500ms");
  covered.sim.suspendApp();
  covered.sim.runFor(3000);
  expect(covered.sim.log.at(-1)!.text).toBe("switch");
}, 60_000);

test("an exception in a PickerFactory crashes the app with a stack", () => {
  for (const [name, key] of [["bad getSize", "down"], ["bad getValue", "enter"]] as const) {
    const s = new Session(sharedPrg("fixtures/cases"), { storage: { case: name } }).start();
    s.run(`wait 500ms; press enter; wait 500ms; press ${key}`);
    expect(s.sim.crash).toMatchObject({ kind: "Null Reference Error", during: name.slice(4) });
    expect(s.sim.crash!.stack[0]).toContain("CasesApp.mc");
  }
}, 60_000);

test("System.exit() ends the app from any callback: only onStop runs after it, as in Garmin's simulator", () => {
  const whole = ["initialize", "onStart", "getInitialView", "A onLayout", "A onShow", "A onUpdate"];
  for (const [i, from] of whole.entries()) expect(said(`exit in ${from}`, "wait 1s")).toEqual([...whole.slice(0, i + 1), "onStop"]);
  expect(said("exit after push", "wait 2s")).toEqual([...whole, "exit", "onStop"]);
}, 60_000);

test("System.exit() in a method the script calls closes the app before the next step", () => {
  const s = new Session(sharedPrg("fixtures/cases")).start();
  s.run("wait 100ms; call view.pushAndExit");
  expect(s.sim.log.at(-1)!.text).toBe("onStop");
  expect(s.step("open")).toMatchObject({ launch: 2, crashed: null });
}, 60_000);
