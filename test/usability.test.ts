import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodePNG } from "../src/gfx/canvas.ts";
import { buildAsync, buildCold } from "../src/build/build.ts";
import { newApp } from "../src/app/new.ts";
import { Session } from "../src/session.ts";
import { watchBurnIn } from "../src/sim/burnin.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { sharedPrg } from "./fixtures.ts";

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
  const drawnIn = (steps: string) => {
    const before = s.sim.frameCount;
    s.run(steps);
    return s.sim.frameCount - before;
  };
  expect(drawnIn("wait 10s")).toBe(10);
  s.run("sleep");
  expect(drawnIn("wait 10m")).toBe(10);
  expect(drawnIn("wake; wait 10s")).toBeGreaterThanOrEqual(10);
  const res = s.run("sleep; burnin 4m; wake; state is24Hour off");
  const burnin = res[1]!.output as { minutes: number; maxLitPct: number; maxConsecutiveMinutes: number };
  expect(burnin.minutes).toBe(4);
  expect(burnin.maxLitPct).toBeGreaterThan(0);
  expect(burnin.maxLitPct).toBeLessThan(20);
  s.run("sleep");
  const { minutesLit, ...again } = [...watchBurnIn(s.sim, 4)].at(-1)!;
  expect(Math.max(...new Set(minutesLit))).toBe(again.maxConsecutiveMinutes);
  s.run("wake");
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

test("a lap or a pause between two seconds keeps the activity's time and distance", () => {
  const dir = join(tmp, "laps");
  newApp(dir, { name: "LapTest", type: "datafield", devices: [DEFAULT_DEVICE] });
  const { prg } = buildCold(dir);
  const activityAfter = (script: string) => {
    const s = new Session(prg!).start();
    s.run(`timer start; state speed 3; ${script}`);
    return s.sim.activity;
  };
  const lapped = activityAfter("wait 850ms; timer lap; wait 950ms; timer lap; wait 950ms; timer lap; wait 1250ms");
  expect(lapped.timerMs).toBeGreaterThan(2900);
  expect(lapped.distanceM).toBeCloseTo((3 * lapped.timerMs) / 1000, 3);
  const paused = activityAfter("wait 850ms; timer pause; wait 5s; timer resume; wait 850ms; timer pause");
  expect(Math.abs(paused.timerMs - 1700)).toBeLessThan(300);
  expect(Math.abs(paused.elapsedMs - 6700)).toBeLessThan(300);
}, 60_000);

test("a watch face and a data field keep updating after another app covered them", async () => {
  const updatesAfter = async (type: "watchface" | "datafield", script: string) => {
    const dir = join(tmp, `covered-${type}`);
    newApp(dir, { name: "CoveredTest", type, devices: [DEFAULT_DEVICE] });
    const { prg } = await buildAsync(dir, {});
    const s = new Session(prg!).start();
    s.run(script);
    const before = s.sim.frameCount;
    s.run("wait 5s");
    return s.sim.frameCount - before;
  };
  const covered = "wait 5s; suspend 3s; wait 1s";
  expect(await Promise.all([updatesAfter("watchface", covered), updatesAfter("datafield", covered)])).toEqual([5, 5]);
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
    var mTileMs as Number = 0;
    var mGapsMs as Number = 0;
    var mSystemGapsMs as Number = 0;

    function timed(dc as Dc, font as Graphics.FontType, text as String) as Number {
        var before = System.getTimer();
        for (var i = 0; i < 50; i++) {
            dc.drawText(100, 200, font, text, Graphics.TEXT_JUSTIFY_LEFT);
        }
        return System.getTimer() - before;
    }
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
        mTileMs = timed(dc, mFont, "A");
        mGapsMs = timed(dc, mFont, "A                   ") - mTileMs;
        mSystemGapsMs = timed(dc, Graphics.FONT_SMALL, "A                   ") - timed(dc, Graphics.FONT_SMALL, "A");
    }
}
`,
  );
  const b = buildCold(dir);
  expect(b.ok).toBe(true);
  const s = new Session(b.prg!).start();
  s.run("wait 200ms; expect view.mHeight == 40; expect view.mWidth == 72");
  const { costs } = s.sim.profile, spaces = 50 * 19;
  for (const [field, us] of [["mGapsMs", costs["Dc.drawText.custom"]!.perMissingChar!], ["mSystemGapsMs", costs["Dc.drawText"]!.perSpace!]] as const) {
    const ms = Math.round((spaces * us) / 1000);
    s.run(`expect view.${field} >= ${ms - 5}; expect view.${field} <= ${ms + 5}`);
  }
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
    `import Toybox.Communications;
import Toybox.Graphics;
import Toybox.System;
import Toybox.WatchUi;

class StubTestView extends WatchUi.View {
    function initialize() {
        View.initialize();
        Communications.setMailboxListener(method(:mail));
        Communications.getMailbox();
    }
    function press() as Void {}
    function mail(mail as Communications.MailboxIterator) as Void {}
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
    }
}
`,
  );
  const manifest = join(dir, "manifest-debug.xml");
  writeFileSync(manifest, readFileSync(manifest, "utf8").replace("<iq:permissions/>", '<iq:permissions><iq:uses-permission id="Communications"/></iq:permissions>'));
  const b = buildCold(dir);
  expect(b.ok).toBe(true);
  const s = new Session(b.prg!).start();
  s.run("wait 200ms");
  const stubWarns = s.sim.warnings.filter((w) => w.kind === "stub").map((w) => w.text);
  expect(stubWarns.some((t) => t.includes("Communications.setMailboxListener"))).toBe(true);
  expect(stubWarns.some((t) => t.includes("Communications.getMailbox"))).toBe(true);

  const hasApprox = mj("has", "Complications.updateComplication", "--json");
  expect(hasApprox.code).toBe(0);
  expect(JSON.parse(hasApprox.out)).toMatchObject({ verdict: "partial", runtime: { kind: "partial", mode: "approx" } });

  const hasApp = mj("has", "--app", b.prg!, "--json");
  expect(hasApp.code).toBe(0);
  const report = JSON.parse(hasApp.out) as { partial: { api: string }[]; missingInMj: { api: string }[] };
  expect(report.partial.map((x) => x.api)).toContain("Toybox.Communications.setMailboxListener");
  expect(report.partial.map((x) => x.api)).toContain("Toybox.Communications.getMailbox");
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

describe("Bluetooth", () => {
  let prg = "";
  const spec = join(tmp, "strap.json");
  beforeAll(async () => {
    const dir = join(tmp, "ble-again");
    newApp(dir, { name: "StrapTest", devices: [DEFAULT_DEVICE] });
    for (const mf of ["manifest.xml", "manifest-debug.xml"]) {
      const p = join(dir, mf);
      writeFileSync(p, readFileSync(p, "utf8").replace("<iq:permissions/>", '<iq:permissions><iq:uses-permission id="BluetoothLowEnergy"/></iq:permissions>'));
    }
    writeFileSync(join(dir, "source", "StrapTestView.mc"), `import Toybox.BluetoothLowEnergy;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;
class Strap extends BluetoothLowEnergy.BleDelegate {
    var mView as StrapTestView;
    function initialize(v as StrapTestView) { BleDelegate.initialize(); mView = v; }
    function onProfileRegister(uuid as BluetoothLowEnergy.Uuid, status as BluetoothLowEnergy.Status) as Void { System.println(uuid.toString() + " " + status); }
    function onScanResults(found as BluetoothLowEnergy.Iterator) as Void { mView.mFound = found.next() as BluetoothLowEnergy.ScanResult; }
    function onCharacteristicChanged(ch as BluetoothLowEnergy.Characteristic, value as ByteArray) as Void { mView.mNotes += 1; }
    function onConnectedStateChanged(device as BluetoothLowEnergy.Device, state as BluetoothLowEnergy.ConnectionState) as Void { if (state == BluetoothLowEnergy.CONNECTION_STATE_CONNECTED) { System.println("connected"); } }
}
class StrapTestView extends WatchUi.View {
    var mFound as BluetoothLowEnergy.ScanResult?;
    var mStrap as BluetoothLowEnergy.Device?;
    var mNotes as Number = 0;
    function initialize() {
        View.initialize();
        BluetoothLowEnergy.setDelegate(new Strap(self));
        BluetoothLowEnergy.setScanState(BluetoothLowEnergy.SCAN_STATE_SCANNING);
    }
    function press() as Void {}
    function pair() as Void { mStrap = BluetoothLowEnergy.pairDevice(mFound as BluetoothLowEnergy.ScanResult); }
    function unpair() as Void { BluetoothLowEnergy.unpairDevice(mStrap as BluetoothLowEnergy.Device); }
    function notify(on as Number) as Void {
        var service = (mStrap as BluetoothLowEnergy.Device).getService(BluetoothLowEnergy.stringToUuid("0000180d-0000-1000-8000-00805f9b34fb")) as BluetoothLowEnergy.Service;
        var ch = service.getCharacteristic(BluetoothLowEnergy.stringToUuid("00002a37-0000-1000-8000-00805f9b34fb")) as BluetoothLowEnergy.Characteristic;
        (ch.getDescriptor(BluetoothLowEnergy.cccdUuid()) as BluetoothLowEnergy.Descriptor).requestWrite([on, 0]b);
    }
    function isConnected() as Void { System.println((mStrap as BluetoothLowEnergy.Device).isConnected()); }
    function register() as Void { BluetoothLowEnergy.registerProfile({:uuid => BluetoothLowEnergy.stringToUuid("6e400001-b5a3-f393-e0a9-e50e24dcca9e"), :characteristics => []}); }
    function uuids() as Void {
        System.println(BluetoothLowEnergy.longToUuid(0x6e400001b5a3f393l, 0xe0a9e50e24dcca9el).toString());
        System.println(BluetoothLowEnergy.longToUuid(0xfedcba9876543210l, 1l).toString());
    }
}
`);
    const built = await buildAsync(dir, {});
    if (!built.ok) throw new Error(built.raw);
    prg = built.prg;
    writeFileSync(spec, JSON.stringify({ name: "Strap", services: [{ uuid: "180d", characteristics: [{ uuid: "2a37", notifications: [{ everyMs: 500, bytes: [0, 72] }] }] }] }));
  }, 120_000);

  const PAIRED = "wait 200ms; call view.pair; wait 200ms; call view.notify 1; wait 100ms";
  const notesIn2s = (script: string) => {
    const s = new Session(prg, { bleFile: spec }).start();
    s.run(script);
    const notes = () => Number(s.step("inspect view.mNotes"));
    const before = notes();
    s.run("wait 2s");
    expect(s.sim.crash).toBeNull();
    return notes() - before;
  };

  test("notifications arrive again after unpairing, pairing and subscribing once more", () => {
    expect(notesIn2s(`${PAIRED}; call view.unpair; wait 1s`)).toBe(0);
    expect(notesIn2s(`${PAIRED}; call view.unpair; wait 1s; call view.pair; wait 200ms; call view.notify 1; wait 100ms`)).toBe(4);
    expect(notesIn2s(`${PAIRED}; call view.notify 1; call view.unpair; wait 1s; call view.pair; wait 200ms; call view.notify 1; wait 100ms`)).toBe(4);
  });

  test("longToUuid keeps all 128 bits, with either Long's top bit set", () => {
    const s = new Session(prg, { bleFile: spec }).start();
    s.run("call view.uuids");
    expect(s.sim.log.map((l) => l.text)).toEqual(["6E400001-B5A3-F393-E0A9-E50E24DCCA9E", "FEDCBA98-7654-3210-0000-000000000001"]);
  });

  test("unpairing before the connection is made stops it", () => {
    const said = (script: string) => {
      const s = new Session(prg, { bleFile: spec }).start();
      s.run(script);
      return s.sim.log.map((l) => l.text);
    };
    expect(said("wait 200ms; call view.pair; call view.unpair; wait 1s; call view.isConnected")).toEqual(["false"]);
    expect(said("wait 200ms; call view.pair; call view.unpair; call view.pair; wait 1s; call view.isConnected")).toEqual(["connected", "true"]);
  });

  test("onProfileRegister names the profile that was registered", () => {
    const s = new Session(prg, { bleFile: spec }).start();
    s.run("call view.register; wait 100ms");
    expect(s.sim.log.map((l) => l.text)).toEqual(["6E400001-B5A3-F393-E0A9-E50E24DCCA9E 0"]);
  });

  test("notifications turned off and on within one period still come once a period", () => {
    expect(notesIn2s(PAIRED)).toBe(4);
    expect(notesIn2s(`${PAIRED}; call view.notify 0; wait 50ms; call view.notify 1; wait 100ms`)).toBe(4);
  });
});

test("mj diff --garmin-from --show and mj record --sheet work offline", () => {
  const sem = sharedPrg("fixtures/semantics");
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

const WITH_ACTION_MENU_INDICATOR: string[] = [];
test("CheckboxMenu, ActionMenu, and CustomMenu render and handle input", () => {
  const dir = join(tmp, "menus-app");
  expect(mj("new", dir, "--name", "MenusTest").code).toBe(0);
  writeFileSync(
    join(dir, "source", "MenusTestView.mc"),
    `import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

class MenusTestView extends WatchUi.View {
    var mEvents as Array<String> = [];
    var mCount as Number = 0;
    var mLast as String = "";

    function initialize() {
        View.initialize();
        setActionMenuIndicator({ :enabled => true });
    }

    function onLayout(dc as Dc) as Void {
        setLayout([
            new WatchUi.Text({
                :text => "Menu Host",
                :color => Graphics.COLOR_WHITE,
                :font => Graphics.FONT_MEDIUM,
                :locX => dc.getWidth() / 2,
                :locY => dc.getHeight() / 2 - 20,
                :justification => Graphics.TEXT_JUSTIFY_CENTER,
            }),
        ]);
    }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        drawLayout(dc);
    }

    function openIcons() as Void {
        var menu = new WatchUi.Menu2({ :title => "Icons" });
        menu.addItem(new WatchUi.IconMenuItem("Red", "drawn", :red, new RedIcon(), null));
        WatchUi.pushView(menu, new WatchUi.Menu2InputDelegate(), WatchUi.SLIDE_IMMEDIATE);
    }

    function openCheckbox() as Void {
        var menu = new WatchUi.CheckboxMenu({ :title => "Gear" });
        menu.setFooter("Press BACK when done");
        menu.addItem(new WatchUi.CheckboxMenuItem("GPS", "Multi-band", :gps, true, null));
        menu.addItem(new WatchUi.CheckboxMenuItem("Headlamp", "Red mode", :lamp, false, null));
        WatchUi.pushView(menu, new CbDelegate(self), WatchUi.SLIDE_IMMEDIATE);
    }

    function openAction() as Void {
        var menu = new WatchUi.ActionMenu(null);
        menu.addItem(new WatchUi.ActionMenuItem({ :label => "Save Lap" }, :lap));
        menu.addItem(new WatchUi.ActionMenuItem({ :label => "Discard" }, :discard));
        WatchUi.showActionMenu(menu, new ActDelegate(self));
    }

    function openCustom() as Void {
        var menu = new SampleCustomMenu(self);
        menu.addItem(new SampleCustomItem(:pace, "Pace", "4:35 /km"));
        menu.addItem(new SampleCustomItem(:hr, "Heart Rate", "152 bpm"));
        menu.addItem(new SampleCustomItem(:elev, "Elevation", "+240 m"));
        WatchUi.pushView(menu, new CustomDelegate(self), WatchUi.SLIDE_IMMEDIATE);
    }

    function logEvent(msg as String) as Void {
        mEvents.add(msg);
        mCount = mEvents.size();
        mLast = msg;
    }
}

class CbDelegate extends WatchUi.Menu2InputDelegate {
    var mHost as MenusTestView;

    function initialize(host as MenusTestView) {
        Menu2InputDelegate.initialize();
        mHost = host;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        if (item instanceof WatchUi.CheckboxMenuItem) {
            mHost.logEvent("cb:" + item.getLabel() + "=" + item.isChecked());
        }
    }

    function onDone() as Void {
        mHost.logEvent("cb:done");
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
    }
}

class ActDelegate extends WatchUi.ActionMenuDelegate {
    var mHost as MenusTestView;

    function initialize(host as MenusTestView) {
        ActionMenuDelegate.initialize();
        mHost = host;
    }

    function onSelect(item as WatchUi.ActionMenuItem) as Void {
        var id = item.getId();
        var tag = id == :lap ? "lap" : id == :discard ? "discard" : "other";
        mHost.logEvent("act:" + item.getLabel() + ":" + tag);
    }

    function onBack() as Void {
        mHost.logEvent("act:back");
    }
}

class RedIcon extends WatchUi.Drawable {
    function initialize() { Drawable.initialize({}); }
    function draw(dc as Dc) as Void {
        dc.setColor(0xFF0000, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, 0, dc.getWidth(), dc.getHeight());
    }
}

class SampleCustomMenu extends WatchUi.CustomMenu {
    function initialize(host as MenusTestView) {
        CustomMenu.initialize(96, Graphics.COLOR_BLACK, {
            :focusItemHeight => 116,
            :titleItemHeight => 80,
            :footerItemHeight => 70,
        });
    }

    function drawTitle(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_SMALL, "METRICS", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    function drawFooter(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_DK_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_XTINY, "End of list", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}

class SampleCustomItem extends WatchUi.CustomMenuItem {
    var mTitle as String;
    var mVal as String;

    function initialize(id as Symbol, title as String, val as String) {
        CustomMenuItem.initialize(id, {});
        mTitle = title;
        mVal = val;
    }

    function draw(dc as Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var focused = isFocused();
        dc.setColor(focused ? 0x1e3a5a : 0x101418, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(24, 6, w - 48, h - 12, 14);
        dc.setColor(focused ? Graphics.COLOR_WHITE : Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h / 2 - 18, Graphics.FONT_XTINY, mTitle, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(focused ? 0x3b9eff : Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h / 2 + 16, Graphics.FONT_MEDIUM, mVal, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}

class CustomDelegate extends WatchUi.Menu2InputDelegate {
    var mHost as MenusTestView;

    function initialize(host as MenusTestView) {
        Menu2InputDelegate.initialize();
        mHost = host;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        var tag = id == :pace ? "pace" : id == :hr ? "hr" : id == :elev ? "elev" : "other";
        mHost.logEvent("custom:" + tag);
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
    }
}
`,
  );
  writeFileSync(
    join(dir, "source", "MenusTestDelegate.mc"),
    `import Toybox.Lang;
import Toybox.WatchUi;

class MenusTestDelegate extends WatchUi.BehaviorDelegate {
    var mView as MenusTestView;

    function initialize(view as MenusTestView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onActionMenu() as Boolean {
        mView.openAction();
        return true;
    }

    function onNextPage() as Boolean {
        mView.openCheckbox();
        return true;
    }

    function onPreviousPage() as Boolean {
        mView.openCustom();
        return true;
    }
}
`,
  );
  writeFileSync(
    join(dir, "source", "MenusTestApp.mc"),
    `import Toybox.Application;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class MenusTestApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }
    function onDisplayModeChanged() as Void { System.println("display " + System.getDisplayMode()); }
    function getInitialView() as [Views] or [Views, InputDelegates] {
        var v = new MenusTestView();
        return [v, new MenusTestDelegate(v)];
    }
}
`,
  );
  const b = buildCold(dir);
  expect(b.ok).toBe(true);
  const s = new Session(b.prg!, { lackingApis: WITH_ACTION_MENU_INDICATOR }).start();
  s.run("wait 200ms");

  s.run("call view.openIcons; wait 150ms");
  expect(s.sim.screenshot().px.filter((p) => (p & 0xffffff) === 0xff0000).length).toBeGreaterThan(500);
  s.run("press back; wait 150ms; state display low; state display low; state display high; expect /^display 1$/");
  expect(s.sim.log.map((l) => l.text)).toEqual(["display 1", "display 0"]);
  expect(() => s.run("state display dim")).toThrow('state display: expected high, low, off, got "dim"');

  s.run("press down; wait 150ms");
  const cbState = s.sim.menuState();
  expect(cbState?.title).toBe("Gear");
  expect(cbState?.items[0]).toMatchObject({ label: "GPS", checked: true });
  expect(cbState?.items[1]).toMatchObject({ label: "Headlamp", checked: false });
  s.run("select Headlamp");
  expect(s.sim.menuState()?.items[1]).toMatchObject({ label: "Headlamp", checked: true });
  s.run("press back; wait 150ms");
  expect(s.sim.menuState()).toBeNull();
  expect(s.sim.views.length).toBe(1);

  s.run("press enter; wait 150ms");
  const actState = s.sim.menuState();
  expect(actState?.items.map((it) => it.label)).toEqual(["Save Lap", "Discard"]);
  s.run("press down; press enter; wait 150ms");
  expect(s.sim.menuState()).toBeNull();

  s.run("swipe left; wait 200ms");
  expect(s.sim.menuState()?.items.length).toBe(2);
  s.run("press back; wait 150ms");
  expect(s.sim.menuState()).toBeNull();

  s.run("press up; wait 150ms");
  const customState = s.sim.menuState();
  expect(customState?.items.length).toBe(3);
  const customShot = s.sim.screenshot();
  let lit = 0;
  for (let i = 0; i < customShot.px.length; i++) if ((customShot.px[i]! & 0xffffff) !== 0) lit++;
  expect(lit).toBeGreaterThan(5000);
  s.run("press down; press enter; wait 150ms");
  expect(s.sim.menuState()).toBeNull();
  s.run(
    'expect view.mCount == 5; expect view.mEvents[0] == "cb:Headlamp=true"; expect view.mEvents[1] == "cb:done"; expect view.mEvents[2] == "act:Discard:discard"; expect view.mEvents[3] == "act:back"; expect view.mEvents[4] == "custom:hr"',
  );

  s.run("press down; wait 150ms; tap 233 233; wait 150ms");
  expect(s.sim.menuState()?.items[0]).toMatchObject({ label: "GPS", checked: false });
  s.run("swipe up; wait 150ms");
  expect(s.sim.menuState()?.focus).toBe(1);
  expect(s.sim.crash).toBeNull();
}, 60_000);

test("a paletted buffer keeps its numbers while two of them share a colour, as in Garmin's simulator", () => {
  const dir = join(tmp, "palshare");
  newApp(dir, { name: "PalShare", type: "watchapp", devices: [DEFAULT_DEVICE] });
  writeFileSync(
    join(dir, "source", "PalShareView.mc"),
    `import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

class PalShareView extends WatchUi.View {
    function initialize() { View.initialize(); }

    function onUpdate(dc as Dc) as Void {
        var grey = [0x000000, 0x404040, 0x808080, 0xC0C0C0] as Array<Number>;
        var bars = Graphics.createBufferedBitmap({:width => 90, :height => 30, :palette => grey}).get() as BufferedBitmap;
        var into = bars.getDc();
        for (var i = 0; i < 3; i++) {
            into.setColor(grey[i + 1], grey[i + 1]);
            into.fillRectangle(i * 30, 0, 30, 30);
        }
        dc.setColor(0x202020, 0x202020);
        dc.clear();
        bars.setPalette([0, 0xFFFF00, 0xFFFF00, 0xFFFF00] as Array<Number>);
        dc.drawBitmap(180, 150, bars);
        bars.setPalette([0, Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT, 0x0000FF] as Array<Number>);
        dc.drawBitmap(180, 200, bars);
        bars.setPalette([0, 0xFF0000, 0x00FF00, 0x0000FF] as Array<Number>);
        dc.drawBitmap(180, 250, bars);
    }
}
`,
  );
  writeFileSync(
    join(dir, "source", "PalShareDelegate.mc"),
    `import Toybox.WatchUi;
class PalShareDelegate extends WatchUi.BehaviorDelegate {
    function initialize(view as PalShareView) { BehaviorDelegate.initialize(); }
}
`,
  );
  const b = buildCold(dir);
  expect(b.ok).toBe(true);
  const s = new Session(b.prg!).start();
  s.run("frames 1");
  const shot = s.sim.screenshot();
  const row = (y: number) => [195, 225, 255].map((x) => shot.get(x, y) & 0xffffff);
  expect(row(165)).toEqual([0xffff00, 0xffff00, 0xffff00]);
  expect(row(215)).toEqual([0x212021, 0x212021, 0x0000ff]);
  expect(row(265)).toEqual([0xff0000, 0x00ff00, 0x0000ff]);
}, 60_000);

test("paletted BufferedBitmap matches watch COLOR_TRANSPARENT quirk, warns, and 0x000001 does not trigger undrawn warning", () => {
  const dir = join(tmp, "paltrans");
  newApp(dir, { name: "PalAlpha", type: "watchapp", devices: [DEFAULT_DEVICE] });
  writeFileSync(
    join(dir, "source", "PalAlphaView.mc"),
    `import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

class PalAlphaView extends WatchUi.View {
    private var mClr as BufferedBitmap;
    private var mFil as BufferedBitmap;
    private var mNew as BufferedBitmap;
    private var mZero as BufferedBitmap;

    function initialize() {
        View.initialize();
        var T = Graphics.COLOR_TRANSPARENT;
        var pT = [T, 0xFF0000, 0x0000FF, 0xFFFFFF] as Array<Number>;
        var pZ = [0x000000, 0xFF0000, 0x0000FF, 0xFFFFFF] as Array<Number>;
        var pG = [T, 0x00FF00, 0xFFFF00, 0xFFFFFF] as Array<Number>;

        mClr = Graphics.createBufferedBitmap({:width => 32, :height => 32, :palette => pT}).get() as BufferedBitmap;
        var d = mClr.getDc();
        d.setColor(0x0000FF, 0x0000FF); d.clear();
        d.setColor(T, T); d.clear();
        d.setColor(0xFF0000, T); d.fillCircle(16, 16, 8);

        mFil = Graphics.createBufferedBitmap({:width => 32, :height => 32, :palette => pT}).get() as BufferedBitmap;
        d = mFil.getDc();
        d.setColor(0x0000FF, 0x0000FF); d.clear();
        d.setColor(T, T); d.fillRectangle(0, 0, 32, 32);
        d.setColor(0xFF0000, T); d.fillCircle(16, 16, 8);

        mNew = Graphics.createBufferedBitmap({:width => 32, :height => 32, :palette => pT}).get() as BufferedBitmap;
        d = mNew.getDc();
        d.setColor(0xFF0000, T); d.fillCircle(16, 16, 8);

        mZero = Graphics.createBufferedBitmap({:width => 32, :height => 32, :palette => pZ}).get() as BufferedBitmap;
        d = mZero.getDc();
        d.setColor(0x0000FF, 0x0000FF); d.clear();
        d.setColor(0x000000, 0x000000); d.clear();
        d.setColor(0xFF0000, T); d.fillCircle(16, 16, 8);
        mZero.setPalette(pG);
    }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(0x000001, 0x000001);
        dc.clear();
        dc.setColor(0xFF00FF, 0xFF00FF);
        dc.fillRectangle(60, 120, 340, 220);
        dc.drawScaledBitmap(80, 140, 48, 48, mClr);
        dc.drawScaledBitmap(150, 140, 48, 48, mFil);
        dc.drawScaledBitmap(220, 140, 48, 48, mNew);
        dc.drawScaledBitmap(290, 140, 48, 48, mZero);
    }
}
`,
  );
  writeFileSync(
    join(dir, "source", "PalAlphaDelegate.mc"),
    `import Toybox.WatchUi;
class PalAlphaDelegate extends WatchUi.BehaviorDelegate {
    function initialize(view as PalAlphaView) { BehaviorDelegate.initialize(); }
}
`,
  );
  const b = buildCold(dir);
  expect(b.ok).toBe(true);
  const s = new Session(b.prg!).start();
  s.run("frames 1");
  const shot = s.sim.screenshot();
  const rgb = (x: number, y: number) => shot.get(x, y) & 0xffffff;
  expect(rgb(82, 142)).toBe(0xffffff);
  expect(rgb(152, 142)).toBe(0xffffff);
  expect(rgb(222, 142)).toBe(0xff00ff);
  expect(rgb(292, 142)).toBe(0xff00ff);
  expect(rgb(314, 164)).toBe(0x00ff00);
  const hazards = s.sim.warnings.filter((w) => w.kind === "hazard").map((w) => w.text);
  expect(hazards.some((t) => t.startsWith("clear with COLOR_TRANSPARENT on a paletted BufferedBitmap"))).toBe(true);
  expect(hazards.some((t) => t.startsWith("fillRectangle with COLOR_TRANSPARENT on a paletted BufferedBitmap"))).toBe(true);
  expect(s.sim.warnings.some((w) => w.text.includes("never drew"))).toBe(false);
}, 60_000);
