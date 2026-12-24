import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodePNG } from "../gfx/canvas.ts";
import { manifest, ROOT } from "../probe/gen.ts";
import { surfaceBytes } from "../sim/pool.ts";
import { DEFAULT_DEVICE, loadProfile } from "../sim/profile.ts";

// MJ Pool: the fenix 9 Pro's graphics pool. How much fits, what a load past it
// does, when a dropped bitmap's pixels come back, whether two loads of one
// resource share a copy, and whether held or dropped bitmaps get evicted.
export const POOL_APP_DIR = join(ROOT, "out", "lab", "pool-app");
export const POOL_LOG = "MJPOOL";

// Default packing and no palette, as WristDoom's texture chunks: 2 bytes a pixel.
// Then compressed ones, a few KB in the PRG each, so the fill can pass 6 MB
// without filling the watch's sideload space.
const SIZES = [
  { tag: "L", w: 512, h: 256, count: 16, compress: false },
  { tag: "M", w: 256, h: 256, count: 8, compress: false },
  { tag: "S", w: 256, h: 128, count: 16, compress: false },
  { tag: "X", w: 512, h: 256, count: 40, compress: true },
] as const;
const RESOURCES = SIZES.flatMap((s) => Array.from({ length: s.count }, (_, i) => ({ id: `${s.tag}${i}`, w: s.w, h: s.h, kb: (s.w * s.h * 2) / 1024, compress: s.compress })));
const M_FIRST = RESOURCES.findIndex((r) => r.id === "M0");
// Free room is counted in locked 64 KB buffers, up to 16 MB.
const ROOM_W = 256, ROOM_KB = 64, ROOM_CAP = 256;
const ROOM_CAP_KB = ROOM_CAP * ROOM_KB;
export const deepestBuffer = (bpp: number) => Math.min(16, bpp);
export const roomHeight = (bits: number) => (ROOM_KB * 1024 * 8) / (ROOM_W * bits);
const HELD_FOR_RELEASE = 8;
const BUF_REFS = 24;
// evictOrder caches the 8 M bitmaps, draws 2 and 5 again, then takes this much
// more than the free room, so the pool has to evict half of them.
const EVICT_RETOUCH = [2, 5];
const EVICT_SQUEEZE_KB = 512;
export const BAND_SETS = [24, 48];
const BAND_COUNT = Math.max(...BAND_SETS);
const BAND_LOADS_PER_STEP = 8;
export const POOL_PHASES = ["limitBuf", "share", "release", "releaseLater", "fill", "evictHeld", "evictOrder", "bufRefs", "holdBand"] as const;

function image(w: number, h: number, n: number, flat: boolean): Uint8Array {
  const hue = (n * 47) % 360;
  const c = (k: number) => {
    const x = (k + hue / 60) % 6;
    return Math.round(255 * Math.max(0, Math.min(1, Math.abs(x - 3) - 1)));
  };
  const base = (0xff << 24) | (c(5) << 16) | (c(3) << 8) | c(1);
  const px = new Uint32Array(w * h);
  // n + 1 white bars down the left, so a garbled or swapped bitmap shows.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = x < 16 * ((flat ? n % 8 : n) + 1) && x % 16 < 8 ? 0xffffffff : base;
  return encodePNG(w, h, px, false);
}

function band(w: number, h: number, k: number): Uint8Array {
  const px = new Uint32Array(w * h);
  const bar = Math.floor((k * (w - 16)) / BAND_COUNT);
  for (let y = 0; y < h; y++) {
    const g = Math.round((255 * y) / h);
    const row = (0xff << 24) | (((g + k * 5) & 255) << 16) | (g << 8) | (255 - g);
    for (let x = 0; x < w; x++) px[y * w + x] = x >= bar && x < bar + 16 ? 0xffffffff : row;
  }
  return encodePNG(w, h, px, false);
}

export function writePoolApp(device: string = DEFAULT_DEVICE): string {
  const dir = POOL_APP_DIR;
  const prof = loadProfile(device);
  const bits = deepestBuffer(prof.bpp), roomH = roomHeight(bits);
  const storedKb = (kb: number) => (kb * bits) / 16;
  const bandW = prof.width, bandH = Math.round(prof.height / 2);
  const stampFile = join(dir, "band.json");
  const stamp = JSON.stringify({ bandW, bandH, BAND_COUNT });
  const stale = !existsSync(stampFile) || readFileSync(stampFile, "utf8") !== stamp;
  for (const d of ["source", "resources/strings", "resources/drawables"]) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\n");
  writeFileSync(join(dir, "manifest.xml"), manifest("6b0f2d8e4a1c4b3e9d7f5a2c8e0b4d61", "PoolApp", [], device));
  writeFileSync(join(dir, "resources", "strings", "strings.xml"), `<strings>\n    <string id="AppName">MJ Pool</string>\n</strings>\n`);
  copyFileSync(join(ROOT, "lab", "hold", "resources", "drawables", "icon.png"), join(dir, "resources", "drawables", "icon.png"));
  RESOURCES.forEach((r, n) => {
    const f = join(dir, "resources", "drawables", `${r.id.toLowerCase()}.png`);
    if (!existsSync(f)) writeFileSync(f, image(r.w, r.h, n, r.compress));
  });
  for (let k = 0; k < BAND_COUNT; k++) {
    const f = join(dir, "resources", "drawables", `b${k}.png`);
    if (stale || !existsSync(f)) writeFileSync(f, band(bandW, bandH, k));
  }
  writeFileSync(stampFile, stamp);
  writeFileSync(join(dir, "resources", "drawables", "drawables.xml"), `<drawables>
    <bitmap id="LauncherIcon" filename="icon.png" automaticPalette="false"/>
${RESOURCES.map((r) => `    <bitmap id="${r.id}" filename="${r.id.toLowerCase()}.png" automaticPalette="false"${r.compress ? ' compress="true"' : ""}/>`).join("\n")}
${Array.from({ length: BAND_COUNT }, (_, k) => `    <bitmap id="B${k}" filename="b${k}.png" automaticPalette="false" compress="true"/>`).join("\n")}
</drawables>
`);
  const source = `// GENERATED by src/lab/pool.ts. Do not edit.
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

const PHASES = [${POOL_PHASES.map((p) => `"${p}"`).join(", ")}];
const TAGS = [${RESOURCES.map((r) => `"${r.id}"`).join(", ")}];
const KB = [${RESOURCES.map((r) => storedKb(r.kb)).join(", ")}];

function rez(i as Number) {
    var ids = [${RESOURCES.map((r) => `Rez.Drawables.${r.id}`).join(", ")}];
    return ids[i];
}

function bandRez(i as Number) {
    var ids = [${Array.from({ length: BAND_COUNT }, (_, k) => `Rez.Drawables.B${k}`).join(", ")}];
    return ids[i];
}

class PoolApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new PoolView(), new WatchUi.BehaviorDelegate()]; }
    function onStop(state) { System.println("#P onStop"); }
}

class PoolView extends WatchUi.View {
    var mPhase = 0;
    var mI = 0;
    var mDone = false;
    var mTimer = null;
    var mHeld = [];
    var mShow = null;
    var mShowLogged = false;
    var mRoomErr = "";
    var mLoadSt = "";
    var mLoadMs = 0;
    var mDrawMs = 0;
    var mScratch = null;
    var mR0 = 0;
    var mLimit = 0;
    var mSkip = -1;
    var mMsg = "";
    var mBand = [];
    var mBandLoads = "";
    var mBandN = 0;
    var mPlayK = -1;
    var mPlayT = 0;
    var mDraws = "";
    var mGaps = "";

    function initialize() {
        View.initialize();
        var run = Application.Storage.getValue("mjp_run");
        var next = Application.Storage.getValue("mjp_next");
        if (next == null) { next = 0; }
        if (run != null && run >= next) {
            var at = Application.Storage.getValue("mjp_i");
            System.println("#P stopped phase=" + PHASES[run] + " i=" + at);
            next = run + 1;
            // Once more without the load that stopped it: shows whether that bitmap or the pool's fill did it.
            if (PHASES[run].equals("fill") && Application.Storage.getValue("mjp_skip") == null) {
                Application.Storage.setValue("mjp_skip", at);
                mSkip = at;
                next = run;
            }
        }
        mPhase = next;
        var limit = Application.Storage.getValue("mjp_limit");
        if (limit != null) { mLimit = limit; }
        var st = System.getSystemStats();
        System.println("#P start phase=" + mPhase + " used=" + st.usedMemory + " free=" + st.freeMemory);
    }

    function onShow() as Void {
        if (mTimer != null) { return; }
        mTimer = new Timer.Timer();
        mTimer.start(method(:step), 400, true);
    }

    function onHide() as Void { System.println("#P onHide phase=" + mPhase + " i=" + mI); }

    // Locked 16-bit 64 KB buffers until one fails, then freed: the pool's free room.
    function room() as Number { return roomOf(true, ${ROOM_CAP}); }
    function roomOf(depth16 as Boolean, cap as Number) as Number {
        var bufs = [];
        var opts = depth16 ? { :width => ${ROOM_W}, :height => ${roomH}, :colorDepth => ${bits} } : { :width => ${ROOM_W}, :height => ${roomH} };
        mRoomErr = "none";
        for (var i = 0; i < cap; i++) {
            try {
                var b = Graphics.createBufferedBitmap(opts).get();
                if (b == null) { mRoomErr = "null"; break; }
                bufs.add(b);
            } catch (e) {
                mRoomErr = "err:" + e.getErrorMessage();
                break;
            }
        }
        return bufs.size() * ${ROOM_KB};
    }

    // Load, then draw into a 16x16 buffer: the watch may decode a resource at its first draw.
    function load(i as Number) {
        if (mScratch == null) { mScratch = Graphics.createBufferedBitmap({ :width => 16, :height => 16, :colorDepth => ${bits} }).get(); }
        var t0 = System.getTimer();
        var r = null;
        var t1 = t0;
        try {
            r = WatchUi.loadResource(rez(i));
            t1 = System.getTimer();
            mLoadSt = r == null ? "null" : "ok";
            if (r != null) { mScratch.getDc().drawBitmap(0, 0, r); }
        } catch (e) {
            mLoadSt = "err:" + e.getErrorMessage();
        }
        var t2 = System.getTimer();
        mLoadMs = t2 - t0;
        mDrawMs = t2 - t1;
        return r;
    }

    function loads(from as Number, n as Number, keep as Boolean) as String {
        var s = "";
        for (var i = from; i < from + n; i++) {
            var r = load(i);
            if (keep) { mHeld.add(r); }
            s += (i > from ? "," : "") + mLoadMs;
        }
        return s;
    }

    function step() as Void {
        if (mDone || mShow != null || mPlayK >= 0) { return; }
        if (mPhase >= PHASES.size()) {
            mDone = true;
            Application.Storage.deleteValue("mjp_run");
            Application.Storage.deleteValue("mjp_next");
            Application.Storage.deleteValue("mjp_i");
            Application.Storage.deleteValue("mjp_skip");
            System.println("#P done");
            WatchUi.requestUpdate();
            return;
        }
        var name = PHASES[mPhase];
        if (mI == 0) { Application.Storage.setValue("mjp_run", mPhase); }
        Application.Storage.setValue("mjp_i", mI);
        mMsg = name;
        var finished = true;
        if (name.equals("limitBuf")) {
            var a = room();
            var ea = mRoomErr;
            var b = room();
            var d = roomOf(false, ${ROOM_CAP});
            mLimit = a;
            Application.Storage.setValue("mjp_limit", a);
            System.println("#P limitBuf kb=" + a + " again=" + b + " at=" + ea + " defaultBufs=" + d / ${ROOM_KB} + " dat=" + mRoomErr${bits === 16 ? "" : ` + " bits=${bits}"`});
        } else if (name.equals("share")) {
            var r0 = room();
            var a = load(0);
            var ms1 = mLoadMs;
            var r1 = room();
            var b = load(0);
            var r2 = room();
            System.println("#P share r0=" + r0 + " r1=" + r1 + " r2=" + r2 + " same=" + (a == b) + " ms1=" + ms1 + " ms2=" + mLoadMs + " st=" + mLoadSt);
        } else if (name.equals("release")) {
            mR0 = room();
            var cold = loads(0, ${HELD_FOR_RELEASE}, true);
            var r1 = room();
            mHeld = [];
            var reload = loads(0, ${HELD_FOR_RELEASE / 2}, false);
            var r2 = room();
            System.println("#P release r0=" + mR0 + " held=" + r1 + " dropped=" + r2 + " cold=" + cold + " reload=" + reload);
        } else if (name.equals("releaseLater")) {
            var r3 = room();
            var pressured = loads(${HELD_FOR_RELEASE / 2}, ${HELD_FOR_RELEASE / 2}, false);
            System.println("#P releaseLater r3=" + r3 + " pressured=" + pressured);
        } else if (name.equals("fill")) {
            var skip = mI == mSkip;
            var r = skip ? null : load(mI);
            if (skip) { mLoadSt = "skipped"; mLoadMs = 0; mDrawMs = 0; }
            if (r != null) { mHeld.add(r); }
            var kb = 0;
            for (var k = 0; k <= mI; k++) { if (k != mSkip) { kb += KB[k]; } }
            System.println("#P fill i=" + mI + " tag=" + TAGS[mI] + " ms=" + mLoadMs + " draw=" + mDrawMs + " held=" + kb + " st=" + mLoadSt);
            finished = (r == null && !skip) || mI + 1 >= TAGS.size();
            if (finished) {
                var left = room();
                var again = load(0);
                System.println("#P fillEnd held=" + mHeld.size() + " room=" + left + " at=" + mRoomErr + " reload0=" + mLoadMs + " st=" + mLoadSt);
                again = null;
                mHeld = [];
            }
        } else if (name.equals("evictHeld")) {
            loads(0, ${HELD_FOR_RELEASE}, true);
            var n = room();
            System.println("#P evictHeld heldKb=" + ${storedKb(RESOURCES.slice(0, HELD_FOR_RELEASE).reduce((s, r) => s + r.kb, 0))} + " room=" + n + " limit=" + mLimit + " at=" + mRoomErr);
            mShow = mHeld;
            mHeld = [];
        } else if (name.equals("evictOrder")) {
            var r0 = room();
            var cold = loads(${M_FIRST}, 8, false);
            var again = "";
            var retouch = [${EVICT_RETOUCH.join(", ")}];
            for (var k = 0; k < retouch.size(); k++) { load(${M_FIRST} + retouch[k]); again += (k ? "," : "") + mLoadMs; }
            var bufs = [];
            var want = (r0 - ${EVICT_SQUEEZE_KB}) / ${ROOM_KB};
            for (var k = 0; k < want; k++) {
                try {
                    var b = Graphics.createBufferedBitmap({ :width => ${ROOM_W}, :height => ${roomH}, :colorDepth => ${bits} }).get();
                    if (b == null) { break; }
                    bufs.add(b);
                } catch (e) { break; }
            }
            var held = bufs.size() * ${ROOM_KB};
            bufs = null;
            var reload = loads(${M_FIRST}, 8, false);
            System.println("#P evictOrder r0=" + r0 + " held=" + held + " cold=" + cold + " again=" + again + " reload=" + reload);
        } else if (name.equals("bufRefs")) {
            var refs = [];
            var made = 0;
            for (var i = 0; i < ${BUF_REFS}; i++) {
                try {
                    var r = Graphics.createBufferedBitmap({ :width => 512, :height => 256 });
                    var b = r.get();
                    if (b != null) { b.getDc().setColor(0xff0000, 0xff0000); b.getDc().clear(); made++; }
                    b = null;
                    refs.add(r);
                } catch (e) {
                    System.println("#P bufRefs i=" + i + " err:" + e.getErrorMessage());
                    break;
                }
            }
            var alive = 0;
            var ms = "";
            for (var i = 0; i < refs.size(); i++) {
                var t0 = System.getTimer();
                if (refs[i].get() != null) { alive++; }
                ms += (i ? "," : "") + (System.getTimer() - t0);
            }
            System.println("#P bufRefs n=" + refs.size() + " made=" + made + " alive=" + alive + " getMs=" + ms);
        } else if (name.equals("holdBand")) {
            var sets = [${BAND_SETS.join(", ")}];
            if (mBandN == 0) {
                if (mI >= sets.size()) {
                    finished = true;
                } else {
                    mBandN = sets[mI];
                    mBand = [];
                    mBandLoads = "";
                }
            }
            if (mBandN > 0) {
                finished = false;
                var upTo = mBand.size() + ${BAND_LOADS_PER_STEP};
                if (upTo > mBandN) { upTo = mBandN; }
                while (mBand.size() < upTo) {
                    var t0 = System.getTimer();
                    var r = null;
                    try { r = WatchUi.loadResource(bandRez(mBand.size())); } catch (e) { mLoadSt = "err:" + e.getErrorMessage(); }
                    mBandLoads += (mBand.size() ? "," : "") + (System.getTimer() - t0);
                    if (r == null) { break; }
                    mBand.add(r);
                }
                if (mBand.size() < upTo || mBand.size() >= mBandN) {
                    mDraws = "";
                    mGaps = "";
                    mPlayK = 0;
                    mPlayT = System.getTimer();
                }
                WatchUi.requestUpdate();
                return;
            }
        }
        if (finished) {
            Application.Storage.setValue("mjp_next", mPhase + 1);
            mPhase++;
            mI = 0;
        } else {
            mI++;
        }
        WatchUi.requestUpdate();
    }

    function playBand(dc as Graphics.Dc) as Void {
        var n = mBand.size();
        if (n == 0 || mPlayK >= 2 * n) {
            System.println("#P holdBand n=" + mBandN + " kb=" + mBandN * ${Math.round(storedKb((bandW * bandH * 2) / 1024))} + " held=" + n + " st=" + (n < mBandN ? mLoadSt : "ok") + " loads=" + mBandLoads + " draw=" + mDraws + " gap=" + mGaps);
            mBand = [];
            mBandN = 0;
            mPlayK = -1;
            mI++;
            return;
        }
        var now = System.getTimer();
        var t0 = System.getTimer();
        dc.drawBitmap(0, dc.getHeight() / 4, mBand[mPlayK % n]);
        var t1 = System.getTimer();
        mDraws += (mPlayK ? "," : "") + (t1 - t0);
        mGaps += (mPlayK ? "," : "") + (now - mPlayT);
        mPlayT = now;
        mPlayK++;
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        if (mPlayK >= 0) { playBand(dc); return; }
        var cx = dc.getWidth() / 2;
        var h = dc.getHeight();
        if (mShow != null) {
            // Bitmaps held through evictHeld's pressure: slow draws mean the pool reloaded them.
            var ms = "";
            for (var i = 0; i < 4; i++) {
                var t0 = System.getTimer();
                dc.drawBitmap(dc.getWidth() / 10, h * 15 / 100 + i * (h * 17 / 100), mShow[i]);
                ms += (i ? "," : "") + (System.getTimer() - t0);
            }
            if (!mShowLogged) {
                mShowLogged = true;
                System.println("#P evictDraw ms=" + ms);
                mShow = null;
            }
            return;
        }
        dc.drawText(cx, h * 3 / 10, Graphics.FONT_SMALL, "MJ Pool", Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(cx, h / 2, Graphics.FONT_SMALL, mDone ? "done" : mMsg, Graphics.TEXT_JUSTIFY_CENTER);
    }
}
`;
  const file = join(dir, "source", "Pool.mc");
  if (!existsSync(file) || readFileSync(file, "utf8") !== source) writeFileSync(file, source);
  return dir;
}

type Line = Record<string, string>;
export const poolLines = (text: string): Line[] =>
  text.split("\n").filter((l) => l.includes("#P ")).map((l) => {
    const [what, ...words] = l.slice(l.indexOf("#P ") + 3).trim().split(/\s+/);
    const out: Line = { what: what! };
    let last = "";
    // An error message's spaces split it into words without "=": they belong to the value before.
    for (const w of words) {
      if (w.includes("=")) out[(last = w.slice(0, w.indexOf("=")))] = w.slice(w.indexOf("=") + 1);
      else if (last) out[last] += ` ${w}`;
    }
    return out;
  });

const mean = (s: string | undefined) => {
  const xs = (s ?? "").split(",").filter(Boolean).map(Number);
  return xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(0) : "-";
};

const nums = (s: string | undefined) => (s ?? "").split(",").filter(Boolean).map(Number);
const spread = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b);
  const at = (q: number) => o[Math.min(o.length - 1, Math.floor(q * o.length))] ?? NaN;
  return `${at(0.5)}/${at(0.9)}/${o.at(-1) ?? NaN}`;
};

function lastFinishedRun(text: string): Line[] | null {
  const all = poolLines(text);
  const done = all.map((l) => l.what).lastIndexOf("done");
  return done < 0 ? null : all.slice(Math.max(0, all.slice(0, done).findLastIndex((l) => l.what === "start" && l.phase === "0")), done);
}

const MIB = 1 << 20;

// The pool's size, from how many buffers of each depth fit: the one whole number of MB between the bounds, else the least it can be.
export function fitPool(text: string): { bytes: number; atLeast: number; below: number } | null {
  const lim = lastFinishedRun(text)?.find((l) => l.what === "limitBuf");
  const deep = Number(lim?.kb) / ROOM_KB, full = Number(lim?.defaultBufs);
  const bits = Number(lim?.bits ?? 16), defaultBits = bits === 16 ? 32 : bits;
  if (!lim || !(deep > 0) || deep >= ROOM_CAP) return null;
  const fits = [[deep, surfaceBytes(ROOM_W, roomHeight(bits), bits)], ...(full > 0 ? [[full, surfaceBytes(ROOM_W, roomHeight(bits), defaultBits)]] : [])] as [number, number][];
  const atLeast = Math.max(...fits.map(([n, each]) => n * each)), below = Math.min(...fits.map(([n, each]) => (n + 1) * each));
  if (atLeast >= below) return null;
  const whole = Math.ceil(atLeast / MIB) * MIB;
  return { bytes: whole < below && whole + MIB >= below ? whole : atLeast, atLeast, below };
}

export function readPool(text: string): string {
  const run = lastFinishedRun(text);
  if (!run) return "MJ Pool didn't finish (no '#P done')";
  const get = (w: string) => run.filter((l) => l.what === w);
  const one = (w: string) => get(w).at(-1);
  const out: string[] = [];
  run.forEach((s, k) => {
    if (s.what !== "stopped") return;
    const exit = run.slice(0, k).reverse().find((l) => ["onStop", "start"].includes(l.what!))?.what === "onStop";
    out.push(`THE APP STOPPED in ${s.phase}${s.i && s.i !== "null" ? ` step ${s.i}` : ""} (reopened and carried on); ${exit ? "it logged onStop, so it closed normally" : "it logged no onStop (the first builds never do)"}`);
  });
  const lim = one("limitBuf"), share = one("share"), rel = one("release"), later = one("releaseLater"), end = one("fillEnd"), ev = one("evictHeld"), draw = one("evictDraw"), order = one("evictOrder"), refs = one("bufRefs");
  const capped = Number(lim?.kb) >= ROOM_CAP_KB;
  if (lim) out.push(capped ? `1. free pool at launch: at least ${ROOM_CAP_KB} KB (the room check stops there)` : `1. free pool at launch: ${lim.kb} KB of locked ${lim.bits ?? 16}-bit 64 KB buffers (again: ${lim.again}); the next one gave ${lim.at}`);
  const size = fitPool(text);
  if (size) out.push(`   the pool holds at least ${size.atLeast} and less than ${size.below} bytes${size.bytes % MIB ? "" : `: ${size.bytes / MIB} MB`}`);
  if (lim?.defaultBufs && lim.bits) out.push(`   ${lim.defaultBufs} buffers of the same size with default options fit (${lim.dat})`);
  else if (lim?.defaultBufs) out.push(`   ${lim.defaultBufs} buffers of the same size with default options fit (${lim.dat}): ${Number(lim.defaultBufs) * 64 >= Number(lim.kb) - 64 ? "2 bytes a pixel" : Number(lim.defaultBufs) * 128 >= Number(lim.kb) - 128 ? "4 bytes a pixel" : "neither 2 nor 4 bytes a pixel"}`);
  const tries = get("fill"), fills = tries.slice(Math.max(0, tries.findLastIndex((f) => f.i === "0")));
  const stop = fills.find((f) => f.st !== "ok" && f.st !== "skipped");
  if (fills.length) out.push(!end && !stop ? `   held resources: the app stopped after load ${fills.length} (${fills.at(-1)?.held} KB held, every load ok): the limit is not known from this run` : stop ? `   held resources: load ${Number(stop.i) + 1} (${stop.held} KB held with it) gave ${stop.st} after ${stop.ms} ms` : `   held resources: all ${fills.length} loads (${fills.at(-1)?.held} KB) worked`);
  if (end) out.push(`   after the fill: ${end.room} KB of room left (${end.at}), reloading the first: ${end.reload0} ms (${end.st})`);
  const free = Number(ev?.limit) || Number(lim?.kb);
  if (ev) out.push(`   ${ev.heldKb} KB held, then ${ev.room} KB of buffers fit (${free} KB free with nothing held): ${capped ? "can't tell, the room check was capped" : Number(ev.room) + Number(ev.heldKb) > free + 64 ? "the held bitmaps were evicted" : "the held bitmaps stayed locked"}; drawing four of them after: ${draw?.ms ?? "-"} ms`);
  if (order) {
    const ms = (order.reload ?? "").split(",").map(Number);
    const slow = ms.map((m, k) => (m > 2 * Math.min(...ms) + 2 ? k : -1)).filter((k) => k >= 0);
    out.push(`   eviction: 8 cached 128 KB bitmaps (draw ms ${order.cold}; ${EVICT_RETOUCH.join(" and ")} drawn again, ${order.again}), then ${order.held} KB of buffers against ${order.r0} KB free; reloads ${order.reload} ms: evicted ${slow.join(",") || "none"} (least recently used would be ${[0, 1, 2, 3, 4, 5, 6, 7].filter((k) => !EVICT_RETOUCH.includes(k)).slice(0, 4).join(",")}, first loaded ${[0, 1, 2, 3].join(",")})`);
  }
  if (rel) out.push(`2. room ${rel.r0} KB; ${rel.held} KB with 2 MB held; ${rel.dropped} KB right after dropping it${later ? `, ${later.r3} KB a step later` : ""}`);
  if (rel) out.push(`   load ms: cold ${mean(rel.cold)}, reloaded just after the drop ${mean(rel.reload)}${later ? `, after the room check's pressure ${mean(later.pressured)}` : ""}`);
  if (share) out.push(`3. loading one id twice: room ${share.r0} -> ${share.r1} -> ${share.r2} KB, same object: ${share.same} (load ms ${share.ms1}, ${share.ms2})`);
  if (refs) out.push(`   ${refs.n} unlocked 512x256 BufferedBitmapReferences at the default depth: ${refs.alive} still give a bitmap; get() ms ${refs.getMs}`);
  for (const b of get("holdBand")) {
    const draw = nums(b.draw), gap = nums(b.gap), held = Number(b.held);
    const loop2 = draw.slice(held);
    const cached = Math.min(...draw);
    const slow = loop2.map((d, k) => (d > 3 * cached + 2 ? k : -1)).filter((k) => k >= 0);
    out.push(`4. held band set of ${b.n} (${b.kb} KB as 16-bit): ${held} loaded (${b.st}), load ms med/90/max ${spread(nums(b.loads))}; looped twice, draw ms med/90/max ${spread(draw)}, gap ${spread(gap)}; slow draws in the second loop: ${slow.length === loop2.length ? "all" : slow.length ? `frames ${slow.join(",")}` : "none"}${slow.length ? " (the pool evicted held frames and reloaded them)" : ""}`);
  }
  return out.join("\n");
}
