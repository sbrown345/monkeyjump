import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodePNG } from "../src/gfx/canvas.ts";
import { buildCold } from "../src/build/build.ts";
import { newApp } from "../src/app/new.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";

const CLI = join(import.meta.dir, "..", "src", "cli.ts");
const tmp = mkdtempSync(join(tmpdir(), "mj-usability-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function mj(...args: string[]) {
  const r = Bun.spawnSync(["bun", CLI, ...args], { cwd: tmp });
  return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
}

test("mj new --type watchface builds, ticks minutes, sleeps/wakes, checks burnin and is24Hour", () => {
  const dir = join(tmp, "wf");
  const app = newApp(dir, { name: "DialTest", type: "watchface", devices: [DEFAULT_DEVICE] });
  expect(app.type).toBe("watchface");
  const b = buildCold(dir);
  expect(b.ok).toBe(true);
  const s = new Session(b.prg!, { watch: [["time", "2026-12-20T10:09"]] }).start();
  s.run("wait 2m");
  expect(s.sim.log.some((l) => l.text.includes("awake 10:10"))).toBe(true);
  expect(s.sim.log.some((l) => l.text.includes("awake 10:11"))).toBe(true);
  const res = s.run("sleep; burnin 4m; wake; state is24Hour off");
  const burnin = res[1]!.output as { minutes: number; maxLitPct: number; maxConsecutiveMinutes: number };
  expect(burnin.minutes).toBe(4);
  expect(burnin.maxLitPct).toBeGreaterThan(0);
  expect(burnin.maxLitPct).toBeLessThan(20);
  expect(s.sim.watch.is24Hour).toBe(false);
  expect(s.sim.sleeping).toBe(false);
}, 60_000);

test("mj new --type datafield runs 1 Hz compute, timer steps, and --activity CSV and GPX", () => {
  const dir = join(tmp, "df");
  newApp(dir, { name: "PaceTest", type: "datafield", devices: [DEFAULT_DEVICE] });
  const b = buildCold(dir);
  expect(b.ok).toBe(true);

  const s = new Session(b.prg!).start();
  s.run("timer start; state speed 4.0; wait 5s; timer lap; expect view.mDistance > 15; expect view.mLaps == 1");

  const csv = join(tmp, "run.csv");
  writeFileSync(csv, "t,speed,distance,heartRate,lap\n0,3.0,0,140,0\n2,3.5,7,148,1\n5,4.0,19,155,0\n");
  const sCsv = new Session(b.prg!, { activityFile: csv }).start();
  sCsv.run("wait 5s; expect view.mDistance > 15; expect view.mLaps == 1");
  expect(sCsv.sim.watch.heartRate).toBe(155);

  const gpx = join(tmp, "run.gpx");
  writeFileSync(
    gpx,
    `<?xml version="1.0"?>
<gpx version="1.1"><trk><trkseg>
  <trkpt lat="51.5000" lon="-0.1200"><ele>10</ele><time>2026-12-20T10:00:00Z</time><extensions><gpxtpx:hr>142</gpxtpx:hr></extensions></trkpt>
  <trkpt lat="51.5005" lon="-0.1200"><ele>12</ele><time>2026-12-20T10:00:05Z</time><extensions><gpxtpx:hr>160</gpxtpx:hr></extensions></trkpt>
</trkseg></trk></gpx>`,
  );
  const sGpx = new Session(b.prg!, { activityFile: gpx }).start();
  sGpx.run("wait 5s; expect view.mDistance > 40");
  expect(sGpx.sim.watch.heartRate).toBe(160);
}, 60_000);

test("mj new --type glance builds and runs glance and background service", () => {
  const dir = join(tmp, "gl");
  newApp(dir, { name: "GlanceTest", type: "glance", devices: [DEFAULT_DEVICE] });
  const b = buildCold(dir);
  expect(b.ok).toBe(true);
  const s = new Session(b.prg!).start();
  const outPng = join(tmp, "glance.png");
  s.run(`wait 500ms; background; glance ${outPng}; close; open 500ms; expect view.mRuns >= 1`);
  expect(existsSync(outPng)).toBe(true);
  expect(s.totalWatchMs()).toBeGreaterThan(900);
}, 60_000);

test("Graphics.fitTextToArea wraps, truncates, and returns null when overflowing with truncate=false", () => {
  const dir = join(tmp, "fit");
  newApp(dir, { name: "FitTest", devices: [DEFAULT_DEVICE] });
  writeFileSync(
    join(dir, "source", "FitTestView.mc"),
    `import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class FitTestView extends WatchUi.View {
    var mWrapped as String or Null = null;
    var mTrunc as String or Null = null;
    var mNoFit as String or Null = "sentinel";

    function initialize() {
        View.initialize();
        var text = "The quick brown fox jumps over the lazy dog";
        mWrapped = Graphics.fitTextToArea(text, Graphics.FONT_SMALL, 200, 300, false);
        mTrunc = Graphics.fitTextToArea(text, Graphics.FONT_SMALL, 200, 60, true);
        mNoFit = Graphics.fitTextToArea(text, Graphics.FONT_SMALL, 200, 60, false);
    }

    function press() as Void {}
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
    }
}
`,
  );
  const b = buildCold(dir);
  expect(b.ok).toBe(true);
  const s = new Session(b.prg!).start();
  s.run("wait 200ms");
  const w = s.run("inspect view.mWrapped")[0]!.output as string;
  const t = s.run("inspect view.mTrunc")[0]!.output as string;
  const n = s.run("inspect view.mNoFit")[0]!.output as string;
  expect(w).toContain("\\n");
  expect(t).toContain("\u2026");
  expect(n).toBe("null");
}, 60_000);

test("custom .fnt bitmap font resources decode metrics and render real glyphs with no FONT_SMALL warning", () => {
  const dir = join(tmp, "customfont");
  newApp(dir, { name: "CustomFont", devices: [DEFAULT_DEVICE] });
  const fontDir = join(dir, "resources", "fonts");
  mkdirSync(fontDir, { recursive: true });
  const w = 32, h = 40;
  const px = new Uint32Array(w * h).fill(0xff000000);
  for (let y = 4; y < 36; y++) for (let x = 4; x < 28; x++) px[y * w + x] = 0xffffffff;
  writeFileSync(join(fontDir, "block.png"), encodePNG(w, h, px, false));
  writeFileSync(
    join(fontDir, "block.fnt"),
    `info face="block" size=40 bold=0 italic=0 charset="" unicode=1 stretchH=100 smooth=0 aa=1 padding=0,0,0,0 spacing=0,0\ncommon lineHeight=40 base=36 scaleW=32 scaleH=40 pages=1 packed=0\npage id=0 file="block.png"\nchars count=1\nchar id=65 x=0 y=0 width=32 height=40 xoffset=0 yoffset=0 xadvance=36 page=0 chnl=15\n`,
  );
  writeFileSync(join(fontDir, "fonts.xml"), `<fonts><font id="BlockFont" filename="block.fnt"/></fonts>\n`);
  writeFileSync(
    join(dir, "source", "CustomFontView.mc"),
    `import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

class CustomFontView extends WatchUi.View {
    var mFont as Graphics.FontType or Null = null;
    var mHeight as Number = 0;
    var mWidth as Number = 0;

    function initialize() {
        View.initialize();
        mFont = WatchUi.loadResource(Rez.Fonts.BlockFont);
        mHeight = Graphics.getFontHeight(mFont);
    }
    function press() as Void {}
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        mWidth = dc.getTextWidthInPixels("AA", mFont);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(100, 100, mFont, "A", Graphics.TEXT_JUSTIFY_LEFT);
    }
}
`,
  );
  const b = buildCold(dir);
  expect(b.ok).toBe(true);
  const s = new Session(b.prg!).start();
  s.run("wait 200ms; expect view.mHeight == 40; expect view.mWidth == 72");
  expect(s.sim.warnings.some((x) => x.kind === "font")).toBe(false);
  const shot = s.sim.screenshot();
  let lit = 0;
  for (let y = 100; y < 142; y++) for (let x = 100; x < 136; x++) if ((shot.px[y * shot.w + x]! & 0xffffff) !== 0) lit++;
  expect(lit).toBe(24 * 32);
}, 60_000);

test("stubbed Toybox APIs warn once at runtime, and mj has flags partials and scans --app PRGs", () => {
  const dir = join(tmp, "stubs");
  newApp(dir, { name: "StubTest", devices: [DEFAULT_DEVICE] });
  writeFileSync(
    join(dir, "source", "StubTestView.mc"),
    `import Toybox.Graphics;
import Toybox.System;
import Toybox.WatchUi;

class StubTestView extends WatchUi.View {
    function initialize() {
        View.initialize();
        System.isAppInstalled("app");
        WatchUi.animate(self, :locX, WatchUi.ANIM_TYPE_LINEAR, 0, 10, 1.0, null);
    }
    function press() as Void {}
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
    }
}
`,
  );
  const b = buildCold(dir);
  expect(b.ok).toBe(true);
  const s = new Session(b.prg!).start();
  s.run("wait 200ms");
  const stubWarns = s.sim.warnings.filter((w) => w.kind === "stub").map((w) => w.text);
  expect(stubWarns.some((t) => t.includes("System.isAppInstalled"))).toBe(true);
  expect(stubWarns.some((t) => t.includes("WatchUi.animate"))).toBe(true);

  const hasApprox = mj("has", "Graphics.Dc.drawAngledText", "--json");
  expect(hasApprox.code).toBe(0);
  expect(JSON.parse(hasApprox.out)).toMatchObject({ verdict: "partial", runtime: { kind: "partial", mode: "approx" } });

  const hasApp = mj("has", "--app", b.prg!, "--json");
  expect(hasApp.code).toBe(0);
  const report = JSON.parse(hasApp.out) as { partial: { api: string }[]; missingInMj: { api: string }[] };
  expect(report.partial.map((x) => x.api)).toContain("Toybox.System.isAppInstalled");
  expect(report.partial.map((x) => x.api)).toContain("Toybox.WatchUi.animate");
  expect(report.missingInMj).toEqual([]);
}, 60_000);

test("unimplemented Toybox API reports Not Implemented in mj and exits 4", () => {
  const dir = join(tmp, "unimpl");
  newApp(dir, { name: "UnimplTest", devices: [DEFAULT_DEVICE] });
  for (const mf of ["manifest.xml", "manifest-debug.xml"]) {
    const p = join(dir, mf);
    writeFileSync(p, readFileSync(p, "utf8").replace("<iq:permissions/>", '<iq:permissions><iq:uses-permission id="PersistedContent"/></iq:permissions>'));
  }
  writeFileSync(
    join(dir, "source", "UnimplTestView.mc"),
    `import Toybox.Graphics;
import Toybox.PersistedContent;
import Toybox.WatchUi;

class UnimplTestView extends WatchUi.View {
    function initialize() {
        View.initialize();
        PersistedContent.getCourses();
    }
    function press() as Void {}
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
    }
}
`,
  );
  const b = buildCold(dir);
  expect(b.ok).toBe(true);
  const r = mj("run", b.prg!, "wait 200ms");
  expect(r.code).toBe(4);
  expect(r.out).toContain("Not Implemented in mj");
  expect(r.out).toContain("Toybox.PersistedContent");
}, 60_000);

test("BLE peripheral simulation scans, pairs, subscribes via CCCD, and delivers notifications", () => {
  const dir = join(tmp, "ble");
  newApp(dir, { name: "BleTest", devices: [DEFAULT_DEVICE] });
  for (const mf of ["manifest.xml", "manifest-debug.xml"]) {
    const p = join(dir, mf);
    writeFileSync(p, readFileSync(p, "utf8").replace("<iq:permissions/>", '<iq:permissions><iq:uses-permission id="BluetoothLowEnergy"/></iq:permissions>'));
  }
  writeFileSync(
    join(dir, "source", "BleTestView.mc"),
    `import Toybox.BluetoothLowEnergy;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class TestBleDel extends BluetoothLowEnergy.BleDelegate {
    var mView as BleTestView;
    function initialize(v as BleTestView) {
        BleDelegate.initialize();
        mView = v;
    }
    function onScanResults(iter as BluetoothLowEnergy.Iterator) as Void {
        for (var sr = iter.next(); sr != null; sr = iter.next()) {
            var res = sr as BluetoothLowEnergy.ScanResult;
            if (res.getDeviceName().equals("Polar H10")) {
                BluetoothLowEnergy.setScanState(BluetoothLowEnergy.SCAN_STATE_OFF);
                BluetoothLowEnergy.pairDevice(res);
                return;
            }
        }
    }
    function onConnectedStateChanged(device as BluetoothLowEnergy.Device, state as BluetoothLowEnergy.ConnectionState) as Void {
        if (state == BluetoothLowEnergy.CONNECTION_STATE_CONNECTED) {
            var svc = device.getService(BluetoothLowEnergy.stringToUuid("0000180d-0000-1000-8000-00805f9b34fb"));
            if (svc != null) {
                var ch = svc.getCharacteristic(BluetoothLowEnergy.stringToUuid("00002a37-0000-1000-8000-00805f9b34fb"));
                if (ch != null) {
                    var cccd = ch.getDescriptor(BluetoothLowEnergy.cccdUuid());
                    if (cccd != null) {
                        cccd.requestWrite([0x01, 0x00]b);
                    }
                }
            }
        }
    }
    function onCharacteristicChanged(ch as BluetoothLowEnergy.Characteristic, value as ByteArray) as Void {
        mView.mPackets += 1;
        mView.mBpm = value[1];
    }
}

class BleTestView extends WatchUi.View {
    var mPackets as Number = 0;
    var mBpm as Number = 0;
    function initialize() {
        View.initialize();
        BluetoothLowEnergy.setDelegate(new TestBleDel(self));
        BluetoothLowEnergy.setScanState(BluetoothLowEnergy.SCAN_STATE_SCANNING);
    }
    function press() as Void {}
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
    }
}
`,
  );
  const b = buildCold(dir);
  expect(b.ok).toBe(true);
  const spec = join(tmp, "h10.json");
  writeFileSync(
    spec,
    JSON.stringify({
      devices: [
        {
          name: "Polar H10",
          rssi: -52,
          services: [
            {
              uuid: "180d",
              characteristics: [
                {
                  uuid: "2a37",
                  notifications: [{ atMs: 100, everyMs: 500, bytes: [0x10, 72, 0x00, 0x04] }],
                },
              ],
            },
          ],
        },
      ],
    }),
  );
  const s = new Session(b.prg!, { bleFile: spec }).start();
  s.run("wait 2s; expect view.mPackets >= 3; expect view.mBpm == 72");
  expect(s.sim.bleHeartBeatIntervals?.length).toBeGreaterThan(0);

  const linted = mj("lint", b.prg!);
  expect(linted.out).toContain("--ble");
}, 60_000);

test("mj diff --garmin-from --show and mj record --sheet work offline", () => {
  const sem = join(import.meta.dir, "..", "fixtures", "semantics", "bin", "Sem.prg");
  const expected = join(import.meta.dir, "..", "fixtures", "semantics", "expected-garmin.txt");
  const savedJson = join(tmp, "sem-garmin.json");
  writeFileSync(savedJson, JSON.stringify({ garmin: readFileSync(expected, "utf8").trim().split("\n") }));
  const diff = mj("diff", sem, "--garmin-from", savedJson, "--show");
  expect(diff.code).toBe(0);
  expect(diff.out).toContain("identical");
  expect(diff.out).toContain("dict.shrinkThenRemove = [5, 1, 10, 6]");

  const recOut = join(tmp, "rec.png");
  const sheetOut = join(tmp, "rec-sheet.png");
  const rec = mj("record", join(tmp, "wf", "bin", "DialTest.prg"), recOut, "wait 3m", "--sheet", sheetOut);
  expect(rec.code).toBe(0);
  expect(existsSync(recOut)).toBe(true);
  expect(existsSync(sheetOut)).toBe(true);
  expect(rec.out).toContain("contact sheet");
}, 60_000);
