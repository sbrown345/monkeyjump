import { beforeAll, expect, test } from "bun:test";
import { Session } from "../src/session.ts";
import { resolvePath } from "../src/scripting.ts";
import { toNum } from "../src/vm/vm.ts";
import { sharedPrg } from "./fixtures.ts";

let PRG = "";
beforeAll(() => { PRG = sharedPrg("fixtures/motion"); });

function run(...steps: string[]) {
  const s = new Session(PRG).start();
  s.step("wait 1s");
  for (const step of steps) s.step(step);
  const said = s.sim.log.map((l) => l.text);
  return { s, said, crash: s.sim.crash?.kind ?? null };
}
const balls = (s: Session) => [0, 1, 2, 3].map((i) => Math.round(toNum(resolvePath(s.sim, `view.balls[${i}].x`)) * 10) / 10);

test("each curve moves its own way, and what it moves is a Float redrawn every 100 ms", () => {
  const { s } = run("call view.race");
  const before = s.sim.frameCount, startMs = s.sim.nowMs();
  s.step("wait 510ms");
  const [linear, easeIn, easeOut, inOut] = balls(s) as [number, number, number, number];
  const t = linear / 100;
  expect(t).toBeGreaterThan(0.45);
  expect(easeIn).toBeCloseTo(100 * t ** 3, 0);
  expect(easeOut).toBeCloseTo(100 * (1 - (1 - t) ** 3), 0);
  expect(inOut).toBeCloseTo(400 * t ** 3, 0);
  s.step("wait 1s");
  expect(balls(s)).toEqual([100, 100, 100, 100]);
  expect(toNum(resolvePath(s.sim, "view.title.locY"))).toBe(60);
  expect(s.sim.nowMs() - startMs).toBeGreaterThan(1500);
  expect(s.sim.frameCount - before).toBeGreaterThanOrEqual(11);
  expect(s.sim.frameCount - before).toBeLessThanOrEqual(13);
});

test("the callback runs once its animation is over, and can start the next one", () => {
  expect(run("call view.again", "wait 1s").said).toEqual(["back 100.000000", "arrived 0.000000 0 0 0"]);
});

test("the callback comes one redraw after the end, with everything else there too, as on the fenix 9 Pro", () => {
  const { s, said } = run("call view.race", "wait 1050ms");
  expect(said).toEqual([]);
  s.step("wait 100ms");
  expect(s.sim.log.map((l) => l.text)).toEqual(["arrived 100.000000 100.000000 100.000000 100.000000"]);
});

test("cancelAllAnimations leaves everything where it was going, without the callbacks", () => {
  const { s, said } = run("call view.skip", "wait 1s");
  expect(said).toEqual(["skipped to 100.000000 100.000000 100.000000 100.000000"]);
  expect(balls(s)).toEqual([100, 100, 100, 100]);
});

test.each([
  ["nothing", ["asked"], "Null Reference Error"],
  ["nope", ["asked"], "Symbol Not Found Error"],
  ["text", [], "Invalid Value"],
  ["cancelWhenDone", ["cancelled"], "Invalid Value"],
])("%s ends the app as in Garmin's simulator", (method, lines, kind) => {
  const { said, crash } = run(`call view.${method}`, "wait 1s");
  expect([said.slice(0, lines.length), crash]).toEqual([lines, kind]);
});
