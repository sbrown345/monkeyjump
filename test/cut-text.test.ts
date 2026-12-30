import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newApp } from "../src/app/new.ts";
import { buildAsync } from "../src/build/build.ts";
import { Canvas } from "../src/gfx/canvas.ts";
import { Font } from "../src/gfx/font.ts";
import { Raster } from "../src/gfx/raster.ts";
import { Session } from "../src/session.ts";
import { CutTexts } from "../src/sim/cut-text.ts";
import { DEFAULT_DEVICE, loadProfile } from "../src/sim/profile.ts";

const tmp = mkdtempSync(join(tmpdir(), "mj-cut-text-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const profile = loadProfile(DEFAULT_DEVICE), font = new Font(profile.fonts[2]!), WHITE = 0xffffffff;
const FRAME_US = 100_000, FRAMES = 15;

interface Scene { round: boolean; at: (frame: number) => [number, number]; words?: (frame: number) => string; centred?: boolean; clip?: Partial<Raster["clip"]>; after?: (r: Raster, cut: CutTexts) => void }

function played(o: Scene) {
  const cut = new CutTexts(), canvas = new Canvas(400, 400), r = new Raster(canvas), said: string[] = [];
  const screen = { canvas, round: o.round, channelBits: profile.channelBits, hasPixels: true };
  for (let f = 0; f < FRAMES; f++) {
    said.push(...cut.stuck(f * FRAME_US, () => screen));
    cut.frameStarts();
    r.clear(0xff000000);
    const text = o.words?.(f) ?? "SCORE", [ax, y] = o.at(f), x = o.centred ? Math.round(ax - font.width(text) / 2) : ax;
    font.draw(r, x, y, text, WHITE);
    cut.drawn({ font, text, color: WHITE, x, y, anchor: `${ax},${y}` }, () => "Game.mc:9", screen, { ...r.clip, ...o.clip }, f * FRAME_US);
    o.after?.(r, cut);
    cut.frameEnds();
  }
  return said;
}

test("text in the corner is cut off on a round screen and whole on a square one", () => {
  expect(played({ round: true, at: () => [20, 20] })).toEqual([expect.stringMatching(/cuts off \d+% of "SCORE", drawn at Game\.mc:9/)]);
  expect(played({ round: false, at: () => [20, 20] })).toEqual([]);
  expect(played({ round: false, at: () => [-20, 20] })).toHaveLength(1);
});

test("text that scrolls past the edge, lies outside the screen or is cut by the app's own clip is meant to", () => {
  expect(played({ round: true, at: (f) => [150, 390 - f * 3] })).toEqual([]);
  expect(played({ round: true, at: () => [150, 500] })).toEqual([]);
  expect(played({ round: true, at: () => [20, 20], clip: { yEnd: 30 } })).toEqual([]);
  expect(played({ round: true, at: () => [20, 20], clip: { xEnd: 399 } })).toHaveLength(1);
});

test("a counter that changes width around a fixed middle still counts as one text", () => {
  expect(played({ round: true, centred: true, at: () => [45, 20], words: (f) => (f % 2 ? "POINTS 99" : "POINTS 100") })).toHaveLength(1);
});

test("text that is cleared or painted over isn't on the screen", () => {
  expect(played({ round: true, at: () => [20, 20], after: (r) => r.fillRect(0, 0, 400, 400, { color: 0xff204060 }) })).toEqual([]);
  expect(played({ round: true, at: () => [20, 20], after: (_r, cut) => cut.cleared() })).toEqual([]);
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
  s.sim.schedule(s.sim.clock + 1e6, "nothing", () => {});
  s.run("wait 1s");
  expect(cuts()).toHaveLength(1);
  s.restoreSnapshot(early);
  expect(cuts()).toEqual([]);
  s.run("wait 1s");
  expect(cuts()).toHaveLength(1);
});
