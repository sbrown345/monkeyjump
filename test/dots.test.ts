import { expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { dotsSource, joinDots, logToDots, readDots, RUN_LINE, type Dotted } from "../src/lab/dots.ts";
import { isWholeLog, logFromShots } from "../src/lab/shots.ts";
import { pullLongLog } from "../src/tools/probe.ts";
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

function bmp16BottomUp({ w, h, px }: { w: number; h: number; px: Uint32Array }): Buffer {
  const HEAD = 70, stride = Math.ceil((w * 16) / 32) * 4, bmp = Buffer.alloc(HEAD + stride * h);
  bmp.write("BM");
  bmp.writeUInt32LE(HEAD, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(w, 18);
  bmp.writeInt32LE(h, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(16, 28);
  bmp.writeUInt32LE(3, 30);
  [0xf800, 0x07e0, 0x001f].forEach((mask, i) => bmp.writeUInt32LE(mask, 54 + 4 * i));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = px[y * w + x]!;
    bmp.writeUInt16LE(((c >> 8) & 0xf800) | ((c >> 5) & 0x07e0) | ((c >> 3) & 0x1f), HEAD + (h - 1 - y) * stride + x * 2);
  }
  return bmp;
}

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

test("a log comes back whole from screenshots of its dots, a damaged or missing page is refused, mj lab read finds them on the watch, and BACK leaves only on the second press and reopens on the same page", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-dots-")), pictures: Buffer[] = [];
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
    const before = s.sim.screenshot();
    s.step("press down");
    pictures[0] = bmp16BottomUp(before);
    const last = shotOf(s, 1);
    pictures[1] = bmp16BottomUp(s.sim.screenshot());
    expect(joinDots([first, last])).toBe(s.sim.log.filter((l) => !l.text.startsWith(RUN_LINE)).map((l) => `${l.text}\n`).join(""));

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

    if (process.platform !== "linux") return;
    const watch = join(dir, "gvfs", "mtp:host=091e_0000_000000000000", "Internal Storage", "GARMIN"), logs = join(watch, "Apps", "LOGS"), shots = join(watch, "ScreenShot"), got = join(dir, "got");
    for (const d of [logs, shots]) mkdirSync(d, { recursive: true });
    process.env.MJ_GVFS_ROOT = join(dir, "gvfs");
    const whole = joinDots([first, last]), short = `${whole.slice(-5000)}${RUN_LINE}${first.run}\n#S hide\n`, damagedPage = bmp16BottomUp({ w, h, px: damaged });
    const read = async (tail: string, pages: Record<string, Buffer>) => {
      rmSync(shots, { recursive: true });
      mkdirSync(shots);
      for (const [name, picture] of Object.entries(pages)) writeFileSync(join(shots, name), picture);
      writeFileSync(join(logs, "MJSPEED.TXT"), tail);
      await pullLongLog("MJSPEED", got, "a watch with a short log", false);
      return readFileSync(join(got, "MJSPEED.TXT"), "utf8");
    };
    const blank = bmp16BottomUp({ w, h, px: new Uint32Array(w * h) }), photo = Buffer.from("not a picture mj can read");
    expect(isWholeLog(short, "MJSPEED")).toBe(false);
    expect(await read(short, { "2026-01-02-09.BMP": pictures[0]!, "2026-01-02-10.BMP": pictures[1]!, "2026-01-02-11.BMP": damagedPage, "2026-01-02-12.BMP": blank, "2026-01-02-13.BMP": photo })).toBe(whole);
    expect(await read(whole, {})).toBe(whole);
    await expect(read(short, {})).rejects.toThrow(/have none from its last run\. Open MJ Speed again/);
    await expect(read(short, { "2026-01-02-10.BMP": pictures[1]! })).rejects.toThrow(/have 2 pages, and the screenshots lack page 1\./);
    await expect(read(short, { "damaged.BMP": damagedPage, "2026-01-02-10.BMP": pictures[1]! })).rejects.toThrow(/lack page 1 \(damaged\.BMP: .*checksum/);
    expect(readFileSync(join(got, "MJSPEED.TXT"), "utf8")).toBe(whole);
    const later = short.replace(`${RUN_LINE}${first.run}`, `${RUN_LINE}${first.run + 1}`);
    await expect(read(later, { "2026-01-02-09.BMP": pictures[0]!, "2026-01-02-10.BMP": pictures[1]! })).rejects.toThrow(/only from an earlier one/);
    await expect(read(whole.slice(-5000), { "2026-01-02-09.BMP": pictures[0]!, "2026-01-02-10.BMP": pictures[1]! })).rejects.toThrow(/doesn't say which run/);
    await expect(logFromShots("MJSPEED", [{ page: { ...last, run: first.run + 1 } }, { page: first }, { page: last }], later)).rejects.toThrow(/lack page 1\./);
    expect(isWholeLog(`${whole}#S begin\n#C 1`, "MJSPEED")).toBe(false);
    rmSync(shots, { recursive: true });
    await expect(pullLongLog("MJSPEED", got, "a watch with a short log", false)).rejects.toThrow(/could not list the screenshots/);
  } finally {
    delete process.env.MJ_GVFS_ROOT;
    rmSync(dir, { recursive: true, force: true });
  }
}, 60_000);
