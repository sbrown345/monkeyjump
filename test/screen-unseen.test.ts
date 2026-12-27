import { expect, test } from "bun:test";
import { inputDevice, mulberry32, randomStep } from "../src/tools/verify-inputs.ts";
import { DEFAULT_DEVICE, installedDevices, isArgb2222, loadProfile } from "../src/sim/profile.ts";
import { Run } from "../src/tools/verify-run.ts";
import { stateKey } from "../src/tools/verify-state.ts";
import { sharedPrg, type SharedApp } from "./fixtures.ts";

const STEPS = 40;
const SIXTY_FOUR_COLOURS = installedDevices().find((id) => { const p = loadProfile(id); return p.touch && isArgb2222(p); })!;

function play(prg: string, deviceId: string, screenUnseen: boolean) {
  const random = mulberry32(7), inputs = inputDevice(loadProfile(deviceId));
  const run = new Run({ prg, opts: { deviceId, screenUnseen }, spec: {}, setup: ["wait 500ms"], saves: [{ file: "", storage: {} }] }, 0);
  const seen: unknown[] = [];
  for (let i = 0; i < STEPS && !run.over; i++) {
    run.step(run.exited ? "relaunch 500ms" : randomStep(random, inputs));
    const { sim } = run.session;
    seen.push([run.steps.at(-1), sim.clock, sim.frameCount, stateKey(run.session)]);
  }
  return { seen, warnings: [...run.warnings.keys()], failure: run.failure, peak: run.peak, sim: run.session.sim };
}

for (const [app, device] of [["demos/raycrawl", DEFAULT_DEVICE], ["demos/tictactoe", DEFAULT_DEVICE], ["demos/tictactoe", SIXTY_FOUR_COLOURS], ["fixtures/verify", DEFAULT_DEVICE]] as const satisfies readonly (readonly [SharedApp, string])[])
  test(`${app} on ${device}: leaving out draws nobody sees changes no time, state or warning`, () => {
    const prg = sharedPrg(app);
    const { sim: _drawn, ...drawn } = play(prg, device, false), { sim, ...unseen } = play(prg, device, true);
    expect(unseen).toEqual(drawn);
    expect(() => sim.screenshot()).toThrow("doesn't draw the screen");
  });
