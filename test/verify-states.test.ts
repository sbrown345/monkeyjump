import { beforeAll, expect, test } from "bun:test";
import { join } from "node:path";
import { splitSteps } from "../src/session.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { loadSpec } from "../src/tools/verify-worker.ts";
import { type Path, Run, type Target, type VerifySpec } from "../src/tools/verify-run.ts";
import { stateKey } from "../src/tools/verify-state.ts";
import { States } from "../src/tools/verify-states.ts";
import { screenHash } from "../src/web/tape.ts";
import { sharedPrg, type SharedApp } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..");
const APPS = ["fixtures/verify", "fixtures/fullpool", "fixtures/processes", "fixtures/leaks", "demos/raycrawl", "demos/tictactoe"] as const satisfies readonly SharedApp[];
const CODE_SIZE = 200_000;

beforeAll(() => { for (const app of APPS) sharedPrg(app); }, 120_000);

const targetOf = (app: SharedApp, spec: VerifySpec = {}, storage: Record<string, unknown> = {}): Target =>
  ({ prg: sharedPrg(app), opts: { deviceId: DEFAULT_DEVICE }, spec, setup: splitSteps(spec.setup ?? "wait 500ms"), saves: [{ file: "", storage: {} }, { file: "saved.json", storage }] });

const seenIn = (run: Run) => ({
  steps: run.steps, failure: run.failure, warnings: [...run.warnings], peak: run.peak, buffers: [...run.pool.sites], made: run.pool.made, launches: run.session.launches, exited: run.exited,
  watches: [run.session, ...run.session.peers].map(({ sim }) => ({ clock: sim.clock, ops: sim.vm.ops, screen: screenHash(sim), frames: sim.frameCount, lastObjectId: sim.vm.lastObjectId, storage: [...sim.storage].map(([k, v]) => [k, sim.vm.str(v)]) })),
  key: stateKey(run.session),
});

function tree(save: number, trunk: string[], actions: string[]): Path[] {
  return trunk.flatMap((_, i) => actions.map((a) => ({ save, steps: [...trunk.slice(0, i), a] })));
}

function expectSameAsReplay(target: Target, paths: Path[], mostBytes?: number): States {
  const covered = new Uint8Array(CODE_SIZE), states = new States(target, covered, mostBytes);
  const order = paths.map((_, i) => paths[(i * 7) % paths.length]!);
  for (const path of order) {
    if (path.steps.length) states.hold(states.at({ save: path.save, steps: path.steps.slice(0, -1) }));
    const before = covered.slice(), restored = seenIn(states.at(path));
    expect(restored).toEqual(seenIn(new Run(target, path.save, new Uint8Array(CODE_SIZE)).replay(path.steps)));
    expect(before.every((ran, pc) => !ran || covered[pc])).toBe(true);
  }
  return states;
}

test("fixtures/verify: a state gone back to is the one that playing its steps gives, crashes included", () => {
  const states = expectSameAsReplay(targetOf("fixtures/verify"), tree(0, ["press up", "press up", "relaunch 500ms", "press up", "press up"], ["press up", "press down", "swipe left", "relaunch 500ms", "suspend 1s"]));
  expect([...states.unsaved]).toEqual([]);
  expect(states.at({ save: 0, steps: ["press up", "press up", "press down"] }).failure?.kind).toBe("crash");
});

test("fixtures/fullpool: each saved game keeps its own states", () => {
  const target = targetOf("fixtures/fullpool", {}, { level: 2 }), steps = ["press enter", "wait 100ms", "relaunch 500ms"], actions = ["press enter", "press up", "press back"];
  expectSameAsReplay(target, [...tree(0, steps, actions), ...tree(1, steps, actions)]);
});

test("fixtures/processes: what the app saves goes back too, also over a relaunch and a closed app", () => {
  const states = expectSameAsReplay(targetOf("fixtures/processes", {}, { runs: 5 }), tree(1, ["background", "relaunch 500ms", "wait 1s", "background"], ["background", "press back", "relaunch 500ms", "notification dismiss"]));
  const runs = (steps: string[]) => states.at({ save: 1, steps }).session.sim.storage.get("runs");
  expect([runs(["background", "relaunch 500ms", "background"]), runs(["background"]), runs([])]).toEqual([8, 7, 6]);
});

test("fixtures/leaks: warnings go back with the state that gave them", () => {
  const states = expectSameAsReplay(targetOf("fixtures/leaks"), tree(0, ["wait 3s", "wait 3s", "press enter"], ["wait 3s", "press up", "wait 1s"]));
  const leaks = (steps: string[]) => states.at({ save: 0, steps }).warnings.size;
  expect(leaks(["wait 3s", "wait 3s"])).toBeGreaterThan(leaks([]));
});

test("demos/raycrawl: a drawn 3D view, its buffers and its peaks go back", () => {
  expectSameAsReplay(targetOf("demos/raycrawl"), tree(0, ["press enter", "press down", "wait 300ms"], ["press up", "tap 233 233", "wait 300ms", "tilt 300 -200 -900"]));
});

test("demos/tictactoe: two linked watches go back together", async () => {
  const target = targetOf("demos/tictactoe", await loadSpec(join(ROOT, "demos/tictactoe/invariants.ts"), undefined));
  const states = expectSameAsReplay(target, tree(0, ["tap 145 155", "2: tap 233 235", "wait 1s"], ["press up", "2: press enter", "tap 310 305", "wait 100ms"]));
  expect(states.at({ save: 0, steps: ["tap 145 155"] }).session.peers).toHaveLength(1);
});

test("hash codes count from the state gone back to", () => {
  const states = new States(targetOf("fixtures/leaks"), new Uint8Array(CODE_SIZE)), first = [1], second = [2];
  const hash = (v: object) => states.at({ save: 0, steps: [] }).session.sim.vm.identityHash(v);
  expect([hash(first), hash(second), hash(first)]).toEqual([1, 1, 1]);
});

test("code that ran in another state doesn't count as reached by the next step", () => {
  const states = new States(targetOf("fixtures/verify"), new Uint8Array(CODE_SIZE));
  states.at({ save: 0, steps: [] }).finish({ width: 466, height: 466, touch: true, keys: ["enter", "up", "down", "back"] });
  const run = states.at({ save: 0, steps: [] });
  expect([run.step("wait 100ms"), run.step("press up")]).toEqual([false, true]);
});

test("with room for almost nothing it drops states and plays them again", () => {
  const paths = tree(0, ["press up", "press up", "relaunch 500ms", "press up"], ["press up", "swipe left", "relaunch 500ms"]);
  const roomy = expectSameAsReplay(targetOf("fixtures/verify"), paths), tight = expectSameAsReplay(targetOf("fixtures/verify"), paths, 1);
  expect(roomy.size).toBeGreaterThan(3);
  expect(tight.size).toBe(1);
  expect(tight.replayed).toBeGreaterThan(roomy.replayed);
});

test("an app in a state it can't save is played again, and the reason is kept", () => {
  const states = expectSameAsReplay(targetOf("fixtures/verify", { setup: "wait 500ms; watch view.mDial" }), tree(0, ["press up"], ["press up", "press down"]));
  expect(states.size).toBe(0);
  expect([...states.unsaved.keys()]).toEqual(["a snapshot doesn't know what a Debugger holds: add it to src/sim/snapshot.ts"]);
});
