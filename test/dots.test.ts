import { expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { dotsSource, joinDots, logToDots, readDots, type Dotted } from "../src/lab/dots.ts";
import { manifest } from "../src/probe/gen.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";

const LINES = 1100;
const APP = `import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

class TrialApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        if (Dots.restore()) {
            var d = new DotsView(null, null);
            return [d, new DotsDelegate(d)];
        }
        return [new TrialView()];
    }
}
class TrialView extends WatchUi.View {
    var mTm;
    function initialize() {
        View.initialize();
        System.println("#S begin");
        for (var i = 0; i < ${LINES}; i++) { System.println("#C " + i + " " + (i * 7919) + " é the quick brown fox jumps over the lazy dog, again and again"); }
        System.println("#S done");
    }
    function onShow() { mTm = new Timer.Timer(); mTm.start(method(:go), 100, false); }
    function go() as Void { Dots.show(null, null); }
    function onUpdate(dc as Graphics.Dc) as Void { dc.clear(); }
}
`;

function shotOf(s: Session, page: number): Dotted {
  for (let i = 0; i < 300; i++) {
    s.sim.runFor(500);
    const { w, h, px } = s.sim.screenshot();
    try {
      const dots = readDots({ w, h, px });
      if (dots?.page === page) return dots;
    } catch {}
  }
  throw new Error(`page ${page + 1} was never drawn: ${s.sim.crash?.detail}`);
}

test("a log comes back whole from screenshots of its dots, and a damaged or missing page is refused, and BACK leaves only on the second press and reopens on the same page", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-dots-"));
  try {
    for (const d of ["source", "resources"]) mkdirSync(join(dir, d));
    writeFileSync(join(dir, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\n");
    writeFileSync(join(dir, "manifest.xml"), manifest("a41c5d7e90b24f3c8d6e1f2a3b4c5d6e", "TrialApp", [], DEFAULT_DEVICE));
    writeFileSync(join(dir, "resources", "strings.xml"), `<resources><strings><string id="AppName">Dots</string></strings><drawables><bitmap id="LauncherIcon" filename="icon.png"/></drawables></resources>`);
    copyFileSync(join(import.meta.dir, "..", "lab", "hold", "resources", "drawables", "icon.png"), join(dir, "resources", "icon.png"));
    writeFileSync(join(dir, "source", "Dots.mc"), dotsSource({ app: "S", begin: "#S begin", resume: "#S resume", done: "#S done" }));
    writeFileSync(join(dir, "source", "Trial.mc"), logToDots(APP));
    const prg = join(dir, "Dots.prg"), built = buildCold(dir, { out: prg, device: DEFAULT_DEVICE });
    expect(built.raw).not.toContain("ERROR");
    const s = new Session(prg, { deviceId: DEFAULT_DEVICE }).start();
    const first = shotOf(s, 0);
    expect(first.pages).toBe(2);
    s.step("press down");
    const last = shotOf(s, 1);
    expect(joinDots([first, last])).toBe(s.sim.log.map((l) => `${l.text}\n`).join(""));

    s.step("press back");
    s.sim.runFor(500);
    expect(s.sim.exited).toBe(false);
    s.step("press back");
    s.sim.runFor(500);
    expect(s.sim.exited).toBe(true);
    s.relaunch();
    expect(shotOf(s, 1).bytes).toEqual(last.bytes);
    s.step("press up");
    expect(shotOf(s, 0).bytes).toEqual(first.bytes);

    const { w, h, px } = s.sim.screenshot(), damaged = px.slice();
    const at = 60 * w + w / 2;
    damaged[at] = damaged[at]! ^ 0xffffff;
    expect(() => readDots({ w, h, px: damaged })).toThrow(/checksum/);
    expect(() => joinDots([first])).toThrow(/missing page 2 of 2/);
    expect(readDots({ w, h, px: new Uint32Array(w * h) })).toBeNull();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60_000);
