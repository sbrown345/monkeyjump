import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newApp } from "../src/app/new.ts";
import { buildAsync } from "../src/build/build.ts";
import { Canvas } from "../src/gfx/canvas.ts";
import { Font } from "../src/gfx/font.ts";
import { Session } from "../src/session.ts";
import { CutTexts } from "../src/sim/cut-text.ts";
import { DEFAULT_DEVICE, loadProfile } from "../src/sim/profile.ts";

const tmp = mkdtempSync(join(tmpdir(), "mj-cut-text-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const font = new Font(loadProfile(DEFAULT_DEVICE).fonts[2]!), screen = new Canvas(400, 400);
const FRAME_US = 100_000, FRAMES = 15;

function played(o: { round: boolean; at: (frame: number) => [number, number]; words?: (frame: number) => string }) {
  const cut = new CutTexts(), said: string[] = [];
  for (let f = 0; f < FRAMES; f++) {
    said.push(...cut.stuck(f * FRAME_US));
    cut.frameStarts();
    cut.drawn(screen, o.round, font, "font", o.words?.(f) ?? "SCORE", ...o.at(f), f * FRAME_US, "Game.mc:9");
    cut.frameEnds();
  }
  return said;
}

test("text in the corner is cut off on a round screen and whole on a square one", () => {
  expect(played({ round: true, at: () => [20, 20] })).toEqual([expect.stringMatching(/cuts off \d+% of "SCORE", drawn at Game\.mc:9/)]);
  expect(played({ round: false, at: () => [20, 20] })).toEqual([]);
  expect(played({ round: false, at: () => [-20, 20] })).toHaveLength(1);
});

test("text that scrolls past the edge or lies outside the screen is meant to, and a changing number still counts as one text", () => {
  expect(played({ round: true, at: (f) => [150, 390 - f * 3] })).toEqual([]);
  expect(played({ round: true, at: () => [150, 500] })).toEqual([]);
  expect(played({ round: true, at: () => [20, 20], words: (f) => `SCORE ${f}` })).toHaveLength(1);
});

test("mj run warns about cut text on a screen drawn once, also after a snapshot, and not about text shown for a moment", async () => {
  const dir = join(tmp, "corner");
  newApp(dir, { name: "Corner", type: "watchapp", devices: [DEFAULT_DEVICE] });
  writeFileSync(join(dir, "source", "CornerView.mc"), `import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

class CornerView extends WatchUi.View {
    function initialize() { View.initialize(); }
    function press() as Void {}
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(0, 20, Graphics.FONT_SMALL, "IN THE CORNER", Graphics.TEXT_JUSTIFY_LEFT);
    }
}
`);
  const built = await buildAsync(dir);
  expect(built.errors).toEqual([]);
  const s = new Session(built.prg!, { logFile: false }).start();
  const cuts = () => s.sim.warnings.filter((w) => w.kind === "screen" && w.text.includes("IN THE CORNER"));
  s.run("wait 500ms");
  expect(cuts()).toEqual([]);
  const early = s.snapshot();
  s.run("wait 1s");
  expect(cuts()).toHaveLength(1);
  s.restoreSnapshot(early);
  expect(cuts()).toEqual([]);
  s.run("wait 1s");
  expect(cuts()).toHaveLength(1);
});
