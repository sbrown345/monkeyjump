import { expect, test } from "bun:test";
import { Canvas } from "../src/gfx/canvas.ts";
import { Raster } from "../src/gfx/raster.ts";
import { Session } from "../src/session.ts";
import { Overdraw } from "../src/sim/overdraw.ts";
import { sharedPrg } from "./fixtures.ts";

const screen = new Canvas(100, 100);

function pass(round: boolean, draws: [x: number, y: number, w: number, h: number, color: number][]) {
  const o = new Overdraw(screen, round), r = new Raster(screen);
  o.begin(screen);
  for (const [x, y, w, h, color] of draws) {
    const before = r.pixels;
    r.fillRect(x, y, w, h, { color });
    o.draw(screen, "Dc.fillRectangle", r.pixels - before, 1000, () => `${x},${y}`);
  }
  o.finish(screen);
  return o.stop().report[0]!;
}

test("a draw painted over counts as hidden, even by the same colour", () => {
  const red = 0xffff0000;
  const r = pass(false, [[10, 10, 20, 20, red], [0, 0, 100, 100, red], [5, 5, 4, 4, red]]);
  expect(r).toMatchObject({ target: "screen", passes: 1, drawsPerPass: 3, hiddenPerPass: 1, hiddenMsPerPass: 1, drawMsPerPass: 3 });
  expect(r.depth).toBeCloseTo((400 + 10000 + 16) / 10000, 1);
  expect(r.lines[0]).toMatchObject({ where: "10,10 Dc.fillRectangle", hidden: 1, shownPct: 0 });
});

test("a see-through draw hides nothing and is never called hidden", () => {
  const r = pass(false, [[10, 10, 20, 20, 0xffff0000], [0, 0, 100, 100, 0x80ffffff]]);
  expect(r.hiddenPerPass).toBe(0);
});

test("the corners a round screen cuts off don't count as seen", () => {
  expect(pass(true, [[0, 0, 8, 8, 0xffff0000]]).hiddenPerPass).toBe(1);
  expect(pass(false, [[0, 0, 8, 8, 0xffff0000]]).hiddenPerPass).toBe(0);
});

test("the overdraw step runs for its duration and replays as a wait", () => {
  const s = new Session(sharedPrg("fixtures/basic"), {});
  s.start();
  const before = s.sim.clock;
  s.run("overdraw 500ms");
  expect((s.sim.clock - before) / 1000).toBeLessThan(700);
  expect(s.journal).toEqual(["wait 500ms"]);
}, 120_000);

test("measuring overdraw changes no pixel of a see-through texture", () => {
  const texture = new Canvas(1, 1, true);
  texture.px[0] = 0x80ffffff;
  const square = [[0, 0, 4, 0, 4, 4, 0, 4]];
  const drawn = (measured: boolean) => {
    const canvas = new Canvas(4, 4), raster = new Raster(canvas), overdraw = new Overdraw(canvas, false);
    raster.quant = [5, 6, 5];
    if (measured) overdraw.begin(canvas);
    raster.fill(square, { color: 0, tex: { bmp: texture, ox: 0, oy: 0 } }, false);
    return canvas.px[5]!.toString(16);
  };
  expect(drawn(true)).toBe(drawn(false));
});
