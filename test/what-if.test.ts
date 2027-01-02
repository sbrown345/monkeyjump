import { expect, test } from "bun:test";
import { Session } from "../src/session.ts";
import { PerfTrace } from "../src/sim/perf-trace.ts";
import { type Draw, type Edit, Recorder } from "../src/web/debug/recorder.ts";
import { hiddenDraws, playFrame, usWithout } from "../src/web/debug/what-if.ts";
import { sharedPrg } from "./fixtures.ts";

function open(script: string, opts: ConstructorParameters<typeof Session>[1] = {}) {
  const session = new Session(sharedPrg("fixtures/findings"), opts).start(), edits = new Map<number, Edit>();
  session.run(`set view.animate true; ${script}; wait 500ms`);
  const recorder = new Recorder(session.sim, edits, () => true), next = () => { session.run("frames 1"); return { shot: recorder.latest!, frame: session.sim.frames.at(-1)! }; };
  return { session, edits, next };
}

const SCENES = ["set view.picture 1", "set view.buffer 1; set view.label true; set view.spin 10000", "set view.buffer 1; set view.picture 5; set view.spin 3000", "set view.picture 2; set view.spin 10000", "wait 1ms"];

for (const scene of SCENES) test(`a frame played again takes as long as it did, and leaving draws out takes as long as turning them off: ${scene}`, () => {
  const { edits, next } = open(scene), { shot, frame } = next(), same = playFrame(shot.plan);
  expect(same.us).toBeCloseTo(frame.us, 3);
  expect(same.floorWaitUs).toBeCloseTo(frame.floorWaitUs, 3);
  const draws = [shot.screen, ...shot.buffers].flatMap((p) => p.draws), bySite = Map.groupBy(draws, (d) => d.site);
  for (const [site, some] of bySite) {
    edits.set(site, { off: true, args: new Map() });
    expect(Math.abs(next().frame.us - usWithout(shot, some))).toBeLessThan(5);
    edits.clear();
  }
});

test("a draw's CPU time is all of its call but the wait for the GPU", () => {
  const { shot } = open("set view.picture 2; set view.buffer 1").next(), all: Draw[] = [shot.screen, ...shot.buffers].flatMap((p) => p.draws);
  const { costs } = new Session(sharedPrg("fixtures/findings")).sim.profile, icon = all.find((d) => d.source?.kind === "resource")!;
  expect(icon.cpuUs).toBeGreaterThan(costs["Dc.drawBitmap.resource"]!.us! + costs["Dc.bitmapSource"]!.us!);
  expect(all.filter((d) => d.waitUs > 0).map((d) => d.call)).toEqual(["clear"]);
});

test("what later draws cover is hidden, and what shows isn't", () => {
  const { shot } = open("set view.picture 1").next(), hidden = hiddenDraws(shot, true);
  expect(hidden.map((d) => d.call)).toEqual(["fillRectangle", ...Array<string>(5).fill("drawScaledBitmap")]);
  expect(playFrame(shot.plan).floorWaitUs).toBe(0);
  expect(playFrame(shot.plan, new Set(hidden)).floorWaitUs).toBeGreaterThan(0);
});

test("an off-screen picture's finding saves what the frame would without it", () => {
  const perfTrace = new PerfTrace(), { shot } = open("set view.picture 4; set view.spin 10000", { perfTrace }).next();
  const line = perfTrace.draws.findLast((d) => d.offScreen.count)!, off = shot.screen.draws.filter((d) => d.call === "drawBitmap");
  expect(Math.abs(playFrame(shot.plan).us - usWithout(shot, off) - line.offScreen.savedUs)).toBeLessThan(5);
});

test("a frame with an assumed function plays again as long as it took, and its draws save nothing", () => {
  const { shot, frame } = open("set view.picture 1; set view.spin 10000", { assume: [{ fn: "FindingsView.drawPictures", us: 0 }] }).next();
  expect(playFrame(shot.plan).us).toBeCloseTo(frame.us, 3);
  expect(usWithout(shot, shot.screen.draws.filter((d) => d.call === "drawScaledBitmap"))).toBeCloseTo(frame.us, 3);
});
