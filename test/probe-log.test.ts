import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expandGridLines, fitAudioWarmth, fitCosts, type LoopResult, parseProbeLog } from "../src/probe/fit.ts";
import { GRID_CASE_NAMES, sparseGrid } from "../src/probe/suites.ts";
import { holdTimeline } from "../src/lab/lab.ts";
import { fitPool, readPool } from "../src/lab/pool.ts";
import { refusalDifferences, savedRun } from "../src/tools/probe.ts";
import { ciqHome, costOf, DEFAULT_DEVICE, installedDevices, loadProfile } from "../src/sim/profile.ts";
import { newApp } from "../src/app/new.ts";
import { buildCold } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import { otherMeasuredWatches } from "./other-watches.ts";

const run = (fw: string, build: string, ms: number) =>
  [`#I device 006-B4954-00 fw [${fw}] ciq [6, 0, 3]`, `#I start 2 steps, DUR 150, build ${build}`, `#P bc.loop 1000 ${ms}`, "#I done"].join("\n");

describe("probe log", () => {
  test("merges earlier runs of the same build only on the same firmware", () => {
    const sameFw = parseProbeLog([run("6, 74", "abc", 100), run("6, 74", "abc", 120)].join("\n"));
    expect(sameFw.runs).toBe(2);
    expect(sameFw.loops[0]!.ms).toBe(100);
    const newFw = parseProbeLog([run("6, 74", "abc", 100), run("6, 80", "abc", 120)].join("\n"));
    expect(newFw.runs).toBe(1);
    expect(newFw.loops[0]!.ms).toBe(120);
    expect(newFw.firmware).toEqual({ firmware: "6.80", ciq: "6.0.3" });
  });

  test("the room a run started with comes from its own launch", () => {
    const launch = (alive: number) => `#I launch t=5 total=781976 used=1000 free=780976 pool=${alive}/20x233`;
    const log = parseProbeLog([launch(9), run("6, 74", "abc", 100), launch(20), run("6, 74", "abc", 120)].join("\n"));
    expect(log.launch).toEqual({ totalMemory: 781976, freeMemory: 780976, poolAlive: 20, poolTried: 20, poolSide: 233 });
  });

  test("MJ Hold's timeline interleaves both apps by watch uptime", () => {
    const hold = ["#S init t=100 launch=1 prev=null", "#S onHide t=200 ticks=1", "#S resumed t=900 id=100 hiddenMs=700 ticks=7 expectTicks=8 heapOk=true bufsAlive=8 updatesWhileHidden=0"].join("\n");
    const probe = ["#I show at 50", "#I launch t=300 total=1 used=1 free=0 pool=3/20x233", "#I hide at 800", "#I show at 5000"].join("\n");
    expect(holdTimeline(hold, probe).map((l) => l.split(" ")[0] + " " + l.trim().split(/\s+/)[1])).toEqual(["hold init", "hold onHide", "probe launch", "probe hide", "hold resumed"]);
  });

  test("a log without its start is not complete", () => {
    const log = parseProbeLog("#P bc.loop 1000 100\n#I done");
    expect(log.lostStart).toBe(true);
    expect(log.complete).toBe(false);
  });

  test("grid lines expand to one named case each", () => {
    const text = expandGridLines("#E stripGrid 2 boom\n#G stripGrid 0 486,482/151,E,X");
    const names = GRID_CASE_NAMES.stripGrid!;
    expect(text.split("\n").slice(1)).toEqual([
      `#A stripGrid ${names[0]} n=486 ms=150`,
      `#A stripGrid ${names[1]} n=482 ms=151`,
      `#A stripGrid ${names[2]} n=-1 ms=boom`,
      `#A stripGrid #3 ${names[3]} CRASHED`,
    ]);
  });
});

describe("audio warmth", () => {
  test("the cold threshold sits between the longest warm silence and the shortest cold one", () => {
    const facts: Record<string, unknown> = {};
    const costs = { "Audio.play.first": { us: 230000 }, "Audio.play": { us: 19000 } } as unknown as Parameters<typeof fitAudioWarmth>[1];
    fitAudioWarmth({ audioCold: ["gaps=10012:231,1003:19,5020:229,2004:20,3011:228,2507:19,1501:18"] }, costs, facts, []);
    expect(facts.audioColdAfterMs).toBe(Math.round((2507 + 3011) / 2));
  });
});

test("MJ Pool's reader answers from the last full run, keeps error messages whole and reports a stop", () => {
  const log = [
    "#P start phase=0 used=1 free=1",
    "#P limitBuf kb=640 again=640 at=none",
    "#P done",
    "#P start phase=0 used=1 free=1",
    "#P limitBuf kb=2944 again=2944 at=err:Out of graphics memory defaultBufs=23 dat=err:Out of graphics memory",
    "#P share r0=2944 r1=2688 r2=2688 same=false ms1=40 ms2=1 st=ok",
    "#P release r0=2944 held=896 dropped=2944 cold=40,41 reload=2,2",
    "#P releaseLater r3=2944 pressured=39,40",
    "#P fill i=0 tag=L0 ms=40 held=256 st=ok",
    "#P fill i=11 tag=L11 ms=3 held=3072 st=err:Out of graphics memory",
    "#P stopped phase=fill",
    "#P start phase=5 used=1 free=1",
    "#P evictHeld heldKb=2048 room=896 limit=2944 at=null",
    "#P evictOrder r0=2944 held=2432 cold=40,41,40,40,41,40,40,41 again=1,1 reload=40,41,1,40,40,1,1,1",
    "#P holdBand n=4 kb=848 held=4 st=ok loads=20,21,20,22 draw=2,2,2,2,2,2,2,2 gap=40,41,40,40,41,40,40,41",
    "#P holdBand n=6 kb=1272 held=5 st=err:Out of graphics memory loads=20,21,20,22,20,3 draw=2,2,2,2,2,2,30,2,31,2 gap=40,41,40,40,41,40,90,40,92,41",
    "#P done",
  ].join("\n");
  const r = readPool(log);
  expect(r).toContain("2944 KB of locked 16-bit 64 KB buffers (again: 2944); the next one gave err:Out of graphics memory");
  expect(r).toContain("23 buffers of the same size with default options fit (err:Out of graphics memory): 4 bytes a pixel");
  expect(r).toContain("evicted 0,1,3,4 (least recently used would be 0,1,3,4, first loaded 0,1,2,3)");
  expect(r).toContain("load 12 (3072 KB held with it) gave err:Out of graphics memory");
  expect(r).toContain("THE APP STOPPED in fill");
  expect(r).toContain("the held bitmaps stayed locked");
  expect(r).toContain("room 2944 -> 2688 -> 2688 KB");
  expect(r).toContain("held band set of 4 (848 KB as 16-bit): 4 loaded (ok), load ms med/90/max 21/22/22; looped twice, draw ms med/90/max 2/2/2, gap 40/41/41; slow draws in the second loop: none");
  expect(r).toContain("held band set of 6 (1272 KB as 16-bit): 5 loaded (err:Out of graphics memory)");
  expect(r).toContain("slow draws in the second loop: frames 1,3 (the pool evicted held frames and reloaded them)");
  expect(r).not.toContain("640");
});

test("MJ Pool's counts bound the pool's size, and a stop in the middle of the fill is not read as every load working", () => {
  const log = (kb: number, defaultBufs: number) => [
    "#P start phase=0 used=1 free=1",
    `#P limitBuf kb=${kb} again=${kb} at=err:full defaultBufs=${defaultBufs} dat=err:full`,
    "#P fill i=0 tag=L0 ms=85 draw=73 held=256 st=ok",
    "#P fill i=1 tag=L1 ms=96 draw=75 held=512 st=ok",
    "#P stopped phase=fill",
    "#P start phase=5 used=1 free=1",
    "#P evictHeld heldKb=2048 room=8128 limit=0 at=err:full",
    "#P holdBand n=2 kb=10176 held=2 st=ok loads=8,8 draw=4,81,80,82 gap=1,90,90,90",
    "#P done",
  ].join("\n");
  expect(fitPool(log(8128, 63))).toEqual({ bytes: 8 << 20, atLeast: 127 * (136 + 512 * 128), below: 64 * (136 + 1024 * 128) });
  const roomCheckHitItsCap = log(64 * 256, 63);
  expect(fitPool(roomCheckHitItsCap)).toBeNull();
  const eightBit = log(960, 15).replace(/(#P limitBuf .*)/, "$1 bits=8");
  expect(fitPool(eightBit)).toEqual({ bytes: 1 << 20, atLeast: 15 * (136 + 256 * 256), below: 16 * (136 + 256 * 256) });
  expect(readPool(eightBit)).toContain("960 KB of locked 8-bit 64 KB buffers");
  const r = readPool(log(8128, 63));
  expect(r).toContain("the app stopped after load 2 (512 KB held, every load ok): the limit is not known");
  expect(r).toContain("(8128 KB free with nothing held): the held bitmaps were evicted");
  expect(r).toContain("slow draws in the second loop: all");
  const retried = log(8128, 63).replace("#P start phase=5", "#P start phase=4 used=1 free=1\n#P fill i=0 tag=L0 ms=85 draw=73 held=256 st=ok\n#P fill i=1 tag=L1 ms=0 draw=0 held=256 st=skipped\n#P fillEnd held=1 room=8128 at=err:full reload0=80 st=ok\n#P start phase=5")
    .replace("#P stopped phase=fill", "#P onStop\n#P stopped phase=fill i=1");
  expect(readPool(retried)).toContain("THE APP STOPPED in fill step 1 (reopened and carried on); it logged onStop, so it closed normally");
  expect(readPool(retried)).toContain("held resources: all 2 loads (256 KB) worked");
});

test("sortGrid fits Array.sort's base and per-compare cost from packed rows less their keys rows", () => {
  // Each row's ms: 4 µs per element of bytecode, plus a sort of 30 µs + 2 µs per n·log2(n) compare.
  const callUs = (kind: string, n: number) => n * 4 + (kind === "packed" ? 30 + 2 * n * Math.log2(n) : 0);
  const rows = GRID_CASE_NAMES.sortGrid!.filter((name) => /^(packed|keys)\./.test(name)).map((name) => {
    const [kind, nn] = name.split(".");
    const n = Number(nn!.slice(1)), calls = 100;
    return `#A sortGrid ${name} n=${calls * n} ms=${Math.round((calls * callUs(kind!, n)) / 1000)}`;
  });
  const log = parseProbeLog([`#I start 1 steps, DUR 150, build abc`, ...rows, "#I done"].join("\n"));
  const { costs } = fitCosts(log, new Map());
  expect(costs["Array.sort"]?.us).toBeCloseTo(30, -1);
  expect(costs["Array.sort.compare"]?.us).toBeCloseTo(2, 0);
});

test("setPalette is priced by its colours, and a log without a long list keeps the earlier price", () => {
  const cost = (rows: string[]) => fitCosts(parseProbeLog(["#I start 1 steps, DUR 150, build abc", ...rows, "#I done"].join("\n")), new Map()).costs["BufferedBitmap.setPalette"];
  const short = ["#P BufferedBitmap.setPalette64 5000 100", "#P BufferedBitmap.setPalette233 5000 100"];
  expect(cost([...short, "#P BufferedBitmap.setPalette256 1000 524"])).toMatchObject({ us: 12, perItem: 2 });
  expect(cost(short)?.source).not.toBe("watch");
});

test("a call that threw only on the watch is reported as a bug in mj", () => {
  const old = "#I start 1 steps\n#E surfaceGrid 9 Old rule\n", same = "#I start 1 steps\n#E surfaceGrid 1 Source must not use a color palette\n#Q memory total=5\n";
  const only = "#E surfaceGrid 2 Bitmap Palette cannot be larger than the target palette";
  expect(refusalDifferences(old + same, same)).toEqual([]);
  expect(refusalDifferences(same + only, same).join("\n")).toMatch(/fix mj in the same turn[\s\S]*watch only: #E surfaceGrid 2/);
});

test("the price of text agrees with each watch's own loops, spaces and characters the font lacks included", () => {
  for (const id of [DEFAULT_DEVICE, ...otherMeasuredWatches()]) {
    const { costs } = loadProfile(id);
    const { raw } = JSON.parse(readFileSync(join(import.meta.dir, "..", "profiles", `${id}.json`), "utf8")) as { raw: { loops: { name: string; usPerUnit: number }[] } };
    const off = (us: number, name: string) => Math.abs(us / raw.loops.find((l) => l.name === name)!.usPerUnit - 1);
    const tiles = raw.loops.flatMap(({ name }) => {
      const [, shape, digits, filled] = /^Dc\.font\.Tiles\d+\.(row|col|grid)(\d+)(?:\.fill(\d+)\.clear)?$/.exec(name) ?? [];
      return shape ? [{ name, shape, side: Number(digits), filled }] : [];
    });
    expect(tiles.filter((t) => t.filled)).toHaveLength(2);
    for (const { name, shape, side, filled } of tiles) {
      const all = shape === "grid" ? side * side : side;
      const chars = filled ? sparseGrid(side, Number(filled)).join("").replaceAll(" ", "").length : all;
      const us = costOf(costs["Dc.drawText.custom"]!, { chars, missingChars: all - chars }) + (shape === "row" ? 0 : side - 1) * costs["Dc.drawText.custom.line"]!.us;
      expect([id, name, off(us, name) < 0.13]).toEqual([id, name, true]);
    }
    for (const [name, chars, spaces] of [["Dc.text.small.spaces30", 2, 28], ["Dc.drawText.long", 21, 4], ["Dc.text.small.len30", 25, 5]] as const) {
      expect([id, name, off(costOf(costs["Dc.drawText"]!, { chars, spaces }), name) < 0.1]).toEqual([id, name, true]);
    }
  }
});

test("text is fitted from every watch's loops, and a run without the space loops leaves its prices alone", () => {
  const KEYS = ["Dc.drawText", "Dc.drawText.custom", "Dc.drawText.custom.line"];
  for (const id of [DEFAULT_DEVICE, ...otherMeasuredWatches()]) {
    const { costs } = loadProfile(id);
    const { raw } = JSON.parse(readFileSync(join(import.meta.dir, "..", "profiles", `${id}.json`), "utf8")) as { raw: { loops: LoopResult[] } };
    const fitted = (loops: LoopResult[]) => fitCosts({ ...parseProbeLog(""), loops }, new Map()).costs;
    const all = fitted(raw.loops);
    for (const [key, part] of [["Dc.drawText", "perChar"], ["Dc.drawText", "perSpace"], ["Dc.drawText.custom", "perChar"], ["Dc.drawText.custom", "perMissingChar"], ["Dc.drawText.custom.line", "us"]] as const) {
      expect([id, key, part, Math.abs(all[key]![part]! / costs[key]![part]! - 1) < 0.05]).toEqual([id, key, part, true]);
    }
    const early = fitted(raw.loops.filter((l) => !/fill\d+|spaces30/.test(l.name)));
    expect(KEYS.filter((key) => early[key])).toEqual([]);
    const noColumns = fitted(raw.loops.filter((l) => !/\.(col|grid)\d+$|oneChar|fiveChars/.test(l.name)));
    expect(KEYS.filter((key) => noColumns[key])).toEqual([]);
  }
});

test.each([DEFAULT_DEVICE, ...otherMeasuredWatches()])("an app's number texts, small textures and draws into a buffer take what they took on the %s", (device) => {
  const { width } = loadProfile(device), own = mkdtempSync(join(tmpdir(), "mj-prices-")), at = Math.round((100 * width) / 466);
  const { raw } = JSON.parse(readFileSync(join(import.meta.dir, "..", "profiles", `${device}.json`), "utf8")) as { raw: { loops: LoopResult[] } };
  const numbers = (["MILD", "MEDIUM", "HOT", "THAI_HOT"] as const).flatMap((font) => (font === "MILD" ? ["12", "123456"] : ["12"]).map((text) => {
    const name = `Dc.drawText.num.${font}.${text.length}`;
    return { name, setUp: "", draw: `dc.drawText(${width / 2}, ${at}, Graphics.FONT_NUMBER_${font}, "${text}", Graphics.TEXT_JUSTIFY_CENTER);` };
  }));
  const textures = [8, 32].map((tile) => ({
    name: `Dc.pattern.tile${tile}.rect${width}`,
    setUp: `var tb = Graphics.createBufferedBitmap({ :width => ${tile}, :height => ${tile} }).get() as BufferedBitmap; tb.getDc().clear(); dc.setFill(new Graphics.BitmapTexture({ :bitmap => tb }));`,
    draw: `dc.fillRectangle(0, 0, ${width}, ${width});`,
  }));
  const buffer = "var bd = (Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get() as BufferedBitmap).getDc(); var quad = [[16, 16], [112, 16], [112, 56], [16, 56]] as Array<Point2D>;", orange = "bd.setColor(0xFF8800, Graphics.COLOR_TRANSPARENT);";
  const buffered = [
    { name: "Buf.rect.w32h32", draw: "bd.fillRectangle(16, 16, 32, 32);" }, { name: "Buf.rect.w200h200", draw: "bd.fillRectangle(16, 16, 200, 200);" },
    { name: "Buf.circle.fill.r100", draw: "bd.fillCircle(116, 116, 100);" }, { name: "Buf.line.d200", draw: "bd.drawLine(2, 2, 142, 142);" },
    { name: "Buf.poly.w96h40", draw: "bd.fillPolygon(quad);" }, { name: "Buf.drawText.dst233", draw: 'bd.drawText(2, 2, Graphics.FONT_SMALL, "Score", Graphics.TEXT_JUSTIFY_LEFT);' },
  ].map((c) => ({ ...c, setUp: `${buffer} ${orange}` }));
  const uncoloured = { name: "Buf.colour.none.rect.w200h200", setUp: buffer, draw: "bd.fillRectangle(16, 16, 200, 200);" };
  const cases = [...numbers, ...textures, ...buffered, uncoloured].map((c) => {
    const { n: draws, ms: watchMs } = raw.loops.find((l) => l.name === c.name)!;
    return { ...c, watchMs, draws };
  });
  try {
    newApp(own, { name: "Prices", devices: [device] });
    writeFileSync(join(own, "source", "PricesView.mc"), `import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;
class PricesView extends WatchUi.View {
    var mCase as Number = 0;
    function initialize() { View.initialize(); }
    function press() as Void { mCase++; WatchUi.requestUpdate(); }
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        switch (mCase) {
${cases.map((c, i) => `            case ${i}: { ${c.setUp} var t = System.getTimer(); for (var i = 0; i < ${c.draws}; i++) { ${c.draw} } System.println("took ${c.name} " + (System.getTimer() - t)); break; }`).join("\n")}
        }
    }
}
`);
    const built = buildCold(own, { device });
    expect([built.ok, built.raw]).toEqual([true, built.raw]);
    const s = new Session(built.prg!, { deviceId: device }).start();
    s.run(cases.map(() => "wait 3s; press start").join("; "));
    const took = new Map(s.sim.log.flatMap((l) => { const m = /took (\S+) (\d+)/.exec(l.text); return m ? [[m[1]!, +m[2]!] as const] : []; }));
    const off = cases.map(({ name, watchMs }) => ({ name, watchMs, mjMs: took.get(name)! })).filter((r) => !(Math.abs(r.mjMs / r.watchMs - 1) < 0.27));
    expect(off).toEqual([]);
  } finally {
    rmSync(own, { recursive: true, force: true });
  }
}, 60_000);

test("a run without the buffer sizes leaves the prices of shapes in a buffer alone", () => {
  for (const id of [DEFAULT_DEVICE, ...otherMeasuredWatches()]) {
    const { raw } = JSON.parse(readFileSync(join(import.meta.dir, "..", "profiles", `${id}.json`), "utf8")) as { raw: { loops: LoopResult[] } };
    const priced = (loops: LoopResult[]) => Object.keys(fitCosts({ ...parseProbeLog(""), loops }, new Map()).costs).filter((key) => /^Dc\.(fill|drawLine).*intoBuffer$/.test(key)).length;
    expect([id, priced(raw.loops), priced(raw.loops.filter((l) => !/^Buf\.fillPolygon\.dst\d+$/.test(l.name)))]).toEqual([id, 4, 0]);
  }
});

test("texture and number prices need their whole grids, on a screen of any shape", () => {
  for (const id of [DEFAULT_DEVICE, ...otherMeasuredWatches()]) {
    const { width, height, costs } = loadProfile(id);
    const { raw } = JSON.parse(readFileSync(join(import.meta.dir, "..", "profiles", `${id}.json`), "utf8")) as { raw: { loops: LoopResult[] } };
    const glyphs = new Map(raw.loops.filter((l) => l.name.startsWith("Dc.drawText.num")).map((l) => [l.name, { classes: {}, strConcat: 0, natives: 0, getTimer: 0, glyphPixels: 100 }]));
    const fitted = (loops: LoopResult[], screen = { width, height }) => fitCosts({ ...parseProbeLog(""), loops }, glyphs, { screen }).costs;
    const KEYS = ["Dc.texturedFill", "Dc.texturedFill.offscreen", "Dc.drawText.number"], all = fitted(raw.loops);
    expect(KEYS.filter((key) => !all[key])).toEqual([]);
    expect(Math.abs(all["Dc.texturedFill"]!.perTextureCopy! - costs["Dc.texturedFill"]!.perTextureCopy!)).toBeLessThan(0.5);
    const early = fitted(raw.loops.filter((l) => !l.name.startsWith("Dc.pattern.tile128") && !l.name.includes("THAI_HOT")));
    expect(KEYS.filter((key) => early[key])).toEqual([]);

    const tall = { width, height: Math.round(width * 1.5) }, usPerCopy = 50;
    const loops = raw.loops.map((l) => {
      const [, w, h] = /^Dc\.gradient\.texture(\d+)x(\d+)$/.exec(l.name) ?? [], [, tile, side] = /^Dc\.pattern\.tile(\d+)\.rect(\d+)$/.exec(l.name) ?? [];
      const copies = w ? Math.ceil(tall.width / +w) * Math.ceil(tall.height / +h!) : tile ? Math.ceil(+side! / +tile) ** 2 : 0;
      return copies ? { ...l, usPerUnit: 200 + usPerCopy * copies, ms: ((200 + usPerCopy * copies) * l.n) / 1000 } : l;
    });
    expect([id, Math.abs(fitted(loops, tall)["Dc.texturedFill"]!.perTextureCopy! / usPerCopy - 1) < 0.05]).toEqual([id, true]);
  }
});

test("a run that stopped early replaces only what it measured", () => {
  const prof = loadProfile(DEFAULT_DEVICE);
  const saved = JSON.parse(readFileSync(join(import.meta.dir, "..", "profiles", `${DEFAULT_DEVICE}.json`), "utf8"));
  const [first, ...others] = saved.raw.loops as LoopResult[];
  const log = parseProbeLog(`#I start 700 steps, DUR 60, build abc\n#P ${first!.name} 1000 60\n#Q lang en\n`);
  const { facts, raw } = savedRun(saved, log, fitCosts(log, new Map(), { screen: prof }).facts);
  expect(raw.loops).toEqual([log.loops[0]!, ...others]);
  expect(raw.once).toEqual({ ...saved.raw.once, lang: ["en"] });
  expect(raw.async).toEqual(saved.raw.async);
  expect(facts).toEqual({ ...saved.facts, lang: "en", crashed: [] });
});

describe("reading a watch's logs into its profile", () => {
  const ROOT = join(import.meta.dir, ".."), copy = mkdtempSync(join(tmpdir(), "mj-watch-logs-"));
  const logs = join(copy, "out", "device-logs"), profile = join(copy, "profiles", `${DEFAULT_DEVICE}.json`);
  const committed = readFileSync(join(ROOT, "profiles", `${DEFAULT_DEVICE}.json`), "utf8");

  function mj(...args: string[]) {
    const r = Bun.spawnSync([process.execPath, "--preload", join(copy, "no-watch.ts"), join(copy, "src", "cli.ts"), ...args], { cwd: copy });
    return { code: r.exitCode, text: r.stdout.toString() + r.stderr.toString() };
  }

  beforeAll(() => {
    for (const dir of ["src", "profiles", "tools"]) cpSync(join(ROOT, dir), join(copy, dir), { recursive: true });
    symlinkSync(join(ROOT, "node_modules"), join(copy, "node_modules"));
    for (const dir of [logs, join(copy, "probe", "bin"), join(copy, "out", "probe-pushed")]) mkdirSync(dir, { recursive: true });
    writeFileSync(join(copy, "no-watch.ts"), `
      import { mock } from "bun:test";
      const mtp = ${JSON.stringify(join(copy, "src", "device", "mtp.ts"))}, real = await import(mtp);
      mock.module(mtp, () => ({ ...real, deviceRun: async (args: string[]) => (console.log("ASKED THE WATCH", ...args), { ok: false, error: "no watch" }) }));
    `);
  });
  beforeEach(() => writeFileSync(profile, committed));
  afterAll(() => rmSync(copy, { recursive: true, force: true }));

  test("a log from another watch is refused, by the build that was pushed or by the log's part number", () => {
    const other = installedDevices().find((id) => id !== DEFAULT_DEVICE)!;
    const pushed = join(copy, "out", "probe-pushed", "MJProbe.prg"), log = join(logs, "MJPROBE.TXT");
    for (const [ext, text] of [["", ""], [".build", "abc123"], [".device", other]]) writeFileSync(pushed + ext, text!);
    const run = (part: string) => `#I device ${part} fw [23, 16] ciq [5, 2, 0]\n#I start 1 steps, DUR 60, build abc123\n#P loop.empty 1000 60\n`;
    writeFileSync(log, run("006-B0000-00"));
    expect(mj("probe", "read", log).text).toContain(`MJ Probe built for the ${other}, not the ${DEFAULT_DEVICE}: nothing was written`);
    const { partNumbers } = JSON.parse(readFileSync(join(ciqHome(), "Devices", other, "compiler.json"), "utf8"));
    writeFileSync(pushed + ".device", DEFAULT_DEVICE);
    writeFileSync(log, run(partNumbers[0].number));
    expect(mj("probe", "read", log).text).toContain(`is from a ${other}, not the ${DEFAULT_DEVICE}: nothing was written`);
    expect(readFileSync(profile, "utf8")).toBe(committed);
  }, 60_000);

  const riskyLog = (firmware: string) => `#I risky device 006-B0000-00 fw [${firmware.split(".").map(Number).join(", ")}] next=0\n#R timers begin\n#R timers ok 5\n#R timers CRASHED\n`;

  test("MJ Risk's old log is read again only when asked for with --offline, which leaves the watch alone", () => {
    writeFileSync(join(logs, "MJRISK.TXT"), riskyLog(JSON.parse(committed).measuredOn.firmware));
    const unplugged = mj("probe", "read-risky");
    expect(unplugged.text).toContain("could not pull MJRISK.TXT from the watch (no watch)");
    expect(unplugged.code).toBe(1);
    expect(readFileSync(profile, "utf8")).toBe(committed);
    expect(mj("lab", "read", "risky", "--offline").text).not.toContain("ASKED THE WATCH");
    expect(JSON.parse(readFileSync(profile, "utf8")).limits.maxTimers).toBe(5);
  }, 60_000);

  test("MJ Audio's and MJ Risk's logs from other firmware than the profile's change nothing", () => {
    writeFileSync(join(logs, "MJAUDIO.TXT"), "#I device 006-B0000-00 fw [7, 22] ciq [6, 0, 3]\n#I start audio 1 tests\n#A audioCold idle=0 play=9\n#A audioCold idle=5000 play=90\n#I done\n");
    writeFileSync(join(logs, "MJRISK.TXT"), riskyLog("7.22"));
    const audio = mj("lab", "read", "audio", "--offline"), risky = mj("lab", "read", "risky", "--offline");
    expect(readFileSync(profile, "utf8")).toBe(committed);
    for (const [app, { text }] of [["MJ Audio", audio], ["MJ Risk", risky]] as const) expect(text).toContain(`${app} ran on firmware 7.22, the profile is from ${JSON.parse(committed).measuredOn.firmware}: profile not changed`);
    writeFileSync(join(logs, "MJRISK.TXT"), riskyLog("7.22") + "#R stack depth 99\n" + riskyLog(JSON.parse(committed).measuredOn.firmware));
    mj("lab", "read", "risky", "--offline");
    expect(JSON.parse(readFileSync(profile, "utf8"))).toMatchObject({ limits: { maxTimers: 5 }, risky: { stack: "not run" } });
  }, 60_000);

  test("a limit that MJ Pool or MJ Risk measured again is no longer marked as from older firmware", () => {
    const firmware = JSON.parse(committed).measuredOn.firmware;
    writeFileSync(profile, JSON.stringify({ ...JSON.parse(committed), olderFirmware: { "7.22": { limits: ["graphicsPool", "maxTimers", "stackSlots"] } } }));
    writeFileSync(join(logs, "MJPOOL.TXT"), "#P start phase=0 used=1 free=1\n#P limitBuf kb=8128 again=8128 at=err:full defaultBufs=63 dat=err:full\n#P done\n");
    writeFileSync(join(logs, "MJRISK.TXT"), riskyLog(firmware));
    mj("lab", "read", "pool", "risky", "--offline");
    expect(JSON.parse(readFileSync(profile, "utf8")).olderFirmware).toEqual({ "7.22": { limits: ["stackSlots"] } });
  }, 60_000);
});
