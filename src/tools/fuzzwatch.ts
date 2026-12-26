// mj fuzz watch: build the watch stage of the fuzzer.
//
// Every operator on every pair of edge values, every method on every value,
// every format string on every value: a few thousand cases that run as
// nested loops (small code), in timer-driven chunks, inside MJ Probe after
// the other benches (src/lab/benches.ts).
//
// Calibration, here: run the cases verbosely in this simulator and in Garmin's,
// one line per case, and leave out each case that is fatal on either (it would
// end the app). Then write lab/fuzzwatch/source/FuzzWatch.mc with Garmin's
// checksum of each chunk built in. On the watch each chunk prints "#B c=k
// d=<checksum>", and its full lines ("#Z ...") only when the checksum differs
// from Garmin's, so the log stays small. `mj lab read` compares the three.

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildAsync } from "../build/build.ts";
import { DEFAULT_DEVICE } from "../sim/profile.ts";
import { ROOT } from "../probe/gen.ts";
import { GRID_HELPERS, GRIDS, startUpSource } from "./fuzzgrids.ts";
import { Session } from "../session.ts";
import { differsOnlyInNanSign, knownDifferences, restartGarminSim, runInGarmin } from "./diff.ts";

export const FW_DIR = join(ROOT, "lab", "fuzzwatch");
export const FW_OUT = join(ROOT, "out", "fuzzwatch");
export const CHUNK = 64;

// Edge values, built at run time (u() keeps the compiler from folding them).
const VALUES = [
  "fwU(0)", "fwU(-7)", "fwU(2147483647)", "fwU(5l)", "fwU(-9223372036854775807l - 1l)", "fwU(0.0)", "fwU(-0.0)", "fwU(-2.5)",
  "Math.acos(fwU(2.0))", "(fwU(1.0e38) * fwU(100.0))", "fwU(0.5d)", "fwU('a')", "fwU('ß')", "fwU(\"ab\")", "fwU(\"12\")", "fwU(\"\")",
  "fwU(true)", "fwU(null)", "[1, 2]", "{1 => 2, \"k\" => 3}",
];
// (no Symbol: its id is numbered per PRG, so the standalone build and MJ
// Probe print different "symbol (N)"; mj fuzz covers symbols)
// Values whose hashCode is a heap handle on Garmin (not comparable).
const HEAP = new Set([3, 4, 10, 18, 19]);
const OPS = ["+", "-", "*", "/", "%", "&", "|", "^", "<<", ">>", "==", "!=", "<", ">", "<=", ">="];
// [name, call on v] ; v is the value, guarded by has
const METHODS: [string, string][] = [
  ["abs", "v.abs()"], ["toNumber", "v.toNumber()"], ["toLong", "v.toLong()"], ["toFloat", "v.toFloat()"], ["toDouble", "v.toDouble()"],
  ["toChar", "v.toChar()"], ["toString", "v.toString()"], ["toUpper", "v.toUpper()"], ["toLower", "v.toLower()"], ["length", "v.length()"],
  ["size", "v.size()"], ["keys", "v.keys()"], ["values", "v.values()"], ["reverse", "v.reverse()"], ["hashCode", "v.hashCode()"],
  ["toCharArray", "v.toCharArray()"], ["toUtf8Array", "v.toUtf8Array()"], ["substring", "v.substring(0, 1)"], ["find", 'v.find("b")'],
  ["equals", "v.equals(v)"], ["equals", "v.equals(5)"], ["isEmpty", "v.isEmpty()"], ["toNumberWithBase", "v.toNumberWithBase(16)"],
  ["slice", "v.slice(0, 1)"], ["indexOf", "v.indexOf(1)"], ["hasKey", "v.hasKey(1)"], ["get", "v.get(1)"], ["format", 'v.format("%d")'],
];
const SPECS = ["%d", "%5d", "%05d", "%+d", "%i", "%u", "%x", "%X", "%o", "%f", "%.2f", "%.0f", "%8.3f", "%e", "%.3E", "%g", "%G", "%s", "%c", "%-4d", "%%", "x%dy", "%.10f", "%3x"];

const NV = VALUES.length;
const NB = OPS.length * NV * NV;
const NM = METHODS.length * NV;
const NF = SPECS.length * NV;
// Added after the first watch run (new families go at the end, so earlier case
// ids keep their numbers and their calibration): shifts by every awkward
// count, and conversions of the values where the watch disagreed.
const SHIFT_VALS = ["1", "-1", "5", "2147483647", "(-2147483647 - 1)", "5l", "-5l", "(-9223372036854775807l - 1l)", "(1l << 40)"];
const SHIFT_COUNTS = ["-1", "-7", "0", "1", "31", "32", "33", "63", "64", "65", "255", "256", "2147483647", "3l", "40l", "-1l"];
const SPECIAL = ["(fwU(1.0e38) * fwU(100.0))", "(-fwU(1.0e38) * fwU(100.0))", "Math.acos(fwU(2.0))", "fwU(1.0e10)", "fwU(3.0e9)", "fwU(-3.0e9)", "fwU(1.0e19d)", "fwU(-1.0e19d)", "(fwU(1.0e300d) * fwU(1.0e300d))", "fwU(9.3e18d)", "fwU(-0.0d)", "fwU(-9223372036854775807l - 1l)", "fwU(-9223372036854775807l)", "fwU(-1l)", "fwU(2147483648l)"];
const CONV: [string, string][] = [["toNumber", "v.toNumber()"], ["toLong", "v.toLong()"], ["abs", "v.abs()"], ["toFloat", "v.toFloat()"], ["toDouble", "v.toDouble()"], ["format", 'v.format("%d")'], ["format", 'v.format("%x")'], ["format", 'v.format("%u")'], ["format", 'v.format("%.1f")'], ["toString", "v.toString()"]];
const NSH = 2 * SHIFT_VALS.length * SHIFT_COUNTS.length;
const NCV = CONV.length * SPECIAL.length;
const FIRST_RUN_CASES = NB + NM + NF;
const GRIDS_START = FIRST_RUN_CASES + NSH + NCV;
const gridEnds = GRIDS.reduce<number[]>((ends, g) => [...ends, (ends.at(-1) ?? GRIDS_START) + g.values.length * g.calls.length], []);
export const TOTAL = gridEnds.at(-1)!;

export function describeCase(id: number): string {
  if (id < NB) {
    const op = Math.floor(id / (NV * NV)), i = Math.floor(id / NV) % NV, j = id % NV;
    return `${VALUES[i]} ${OPS[op]} ${VALUES[j]}`;
  }
  if (id < NB + NM) {
    const k = id - NB, m = Math.floor(k / NV), i = k % NV;
    return METHODS[m]![1].replace(/\bv\b/g, VALUES[i]!);
  }
  if (id < FIRST_RUN_CASES) {
    const k = id - NB - NM, s = Math.floor(k / NV), i = k % NV;
    return `${VALUES[i]}.format("${SPECS[s]}")`;
  }
  if (id < FIRST_RUN_CASES + NSH) {
    const k = id - FIRST_RUN_CASES, op = Math.floor(k / (SHIFT_VALS.length * SHIFT_COUNTS.length)), i = Math.floor(k / SHIFT_COUNTS.length) % SHIFT_VALS.length, j = k % SHIFT_COUNTS.length;
    return `${SHIFT_VALS[i]} ${op ? ">>" : "<<"} ${SHIFT_COUNTS[j]}`;
  }
  if (id >= GRIDS_START) {
    const g = gridEnds.findIndex((end) => id < end), { values, calls } = GRIDS[g]!, k = id - (gridEnds[g - 1] ?? GRIDS_START);
    return calls[Math.floor(k / values.length)]!.replace(/\bv\b/g, () => values[k % values.length]!);
  }
  const k = id - FIRST_RUN_CASES - NSH, m = Math.floor(k / SPECIAL.length), i = k % SPECIAL.length;
  return CONV[m]![1].replace(/\bv\b/g, SPECIAL[i]!);
}

const GAP_ZERO = 0x20;
const gapText = (ids: number[]) => ids.map((id, i) => String.fromCodePoint(GAP_ZERO + id - (ids[i - 1] ?? -1))).join("");

function source(o: { verbose: boolean; skip: number[]; expect: number[]; start?: number }): string {
  const vals = VALUES.map((v, i) => `        if (i == ${i}) { return ${v}; }`).join("\n");
  const ops = OPS.map((op, i) => `        if (op == ${i}) { return a ${op} b; }`).join("\n");
  const meths = METHODS.map(([name, call], k) => `        if (k == ${k}) { return (v has :${name}) ? ${call} : "<nohas>"; }`).join("\n");
  const specs = SPECS.map((s) => JSON.stringify(s)).join(", ");
  const shv = SHIFT_VALS.map((v, i) => `        if (i == ${i}) { return fwU(${v}); }`).join("\n");
  const shc = SHIFT_COUNTS.map((v, i) => `        if (i == ${i}) { return fwU(${v}); }`).join("\n");
  const spv = SPECIAL.map((v, i) => `        if (i == ${i}) { return ${v}; }`).join("\n");
  const conv = CONV.map(([name, call], k) => `        if (k == ${k}) { return (v has :${name}) ? ${call} : "<nohas>"; }`).join("\n");
  const grids = GRIDS.map(({ values, valueNumber, calls, callNumber }, g) => `
function fwGrid${g}Value(i) {
${valueNumber ? `        return ${valueNumber};` : `${values.map((v, i) => `        if (i == ${i}) { return ${v}; }`).join("\n")}\n        return null;`}
}
function fwGrid${g}Call(k, v) {
${callNumber ? `        return ${callNumber};` : `${calls.map((call, k) => `        if (k == ${k}) { return ${call}; }`).join("\n")}\n        return null;`}
}`).join("\n");
  const gridCases = GRIDS.map(({ values }, g) => `if (id < ${gridEnds[g]}) {
            var k = id - ${gridEnds[g - 1] ?? GRIDS_START};
            r = fwGrid${g}Call(k / ${values.length}, fwGrid${g}Value(k % ${values.length}));
        } else `).join("");
  return `// GENERATED by \`mj fuzz watch\` (src/tools/fuzzwatch.ts). Do not edit.
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.StringUtil;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.Timer;
import Toybox.WatchUi;

// ${TOTAL} cases: ${OPS.length} operators x ${NV} x ${NV} values, ${METHODS.length} methods x ${NV}, ${SPECS.length} formats x ${NV}, and ${GRIDS.length} smaller grids.
const FW_VERBOSE = ${o.verbose};
const FW_START = ${o.start ?? 0}; // calibration resumes after a fatal case
const FW_TOTAL = ${TOTAL};
const FW_CHUNK = ${CHUNK};
const FW_NV = ${NV};
const FW_NB = ${NB};
const FW_NM = ${NM};
const FW_FIRST = ${FIRST_RUN_CASES};
const FW_NSH = ${NSH};
const FW_NSV = ${SHIFT_VALS.length};
const FW_NSC = ${SHIFT_COUNTS.length};
const FW_NSP = ${SPECIAL.length};
const FW_SPECS = [${specs}];

// Built only while the fuzz stage runs, so MJ Probe's own tests have the memory. Each character is the gap to the next case to skip.
function fwSkipped() as Dictionary {
    var gaps = ${JSON.stringify(gapText(o.skip))}.toCharArray();
    var skipped = {};
    for (var i = 0, id = -1; i < gaps.size(); i++) { id += gaps[i].toNumber() - ${GAP_ZERO}; skipped.put(id, true); }
    return skipped;
}
function fwExpected() as Array<Number> { return [${o.expect.join(", ")}]; }

function fwU(x) { return x; }

function fwVal(i) {
${vals}
        return null;
}

function fwBin(op, a, b) {
${ops}
        return null;
}

function fwMeth(k, v) {
${meths}
        return null;
}

function fwShiftVal(i) {
${shv}
        return null;
}

function fwCount(i) {
${shc}
        return null;
}

function fwSpecial(i) {
${spv}
        return null;
}

function fwConv(k, v) {
${conv}
        return null;
}
${GRID_HELPERS}${startUpSource()}${grids}

function fwTy(x) as String {
    if (x == null) { return "Null"; }
    if (x instanceof Lang.Number) { return "Number"; }
    if (x instanceof Lang.Long) { return "Long"; }
    if (x instanceof Lang.Float) { return "Float"; }
    if (x instanceof Lang.Double) { return "Double"; }
    if (x instanceof Lang.Char) { return "Char"; }
    if (x instanceof Lang.String) { return "String"; }
    if (x instanceof Lang.Boolean) { return "Boolean"; }
    if (x instanceof Lang.Array) { return "Array"; }
    if (x instanceof Lang.Dictionary) { return "Dictionary"; }
    if (x instanceof Lang.Symbol) { return "Symbol"; }
    return "Object";
}

function fwEx(e) as String {
    if (e instanceof Lang.InvalidValueException) { return "InvalidValueException"; }
    if (e instanceof Lang.UnexpectedTypeException) { return "UnexpectedTypeException"; }
    if (e instanceof Lang.ValueOutOfBoundsException) { return "ValueOutOfBoundsException"; }
    if (e instanceof Lang.InvalidOptionsException) { return "InvalidOptionsException"; }
    return "Exception";
}

// One case, as the line both sides print or checksum.
function fwCase(id) as String {
    try {
        var r;
        if (id < FW_NB) {
            r = fwBin(id / (FW_NV * FW_NV), fwVal((id / FW_NV) % FW_NV), fwVal(id % FW_NV));
        } else if (id < FW_NB + FW_NM) {
            var k = id - FW_NB;
            r = fwMeth(k / FW_NV, fwVal(k % FW_NV));
        } else if (id < FW_FIRST) {
            var k = id - FW_NB - FW_NM;
            var v = fwVal(k % FW_NV);
            r = (v has :format) ? v.format(FW_SPECS[k / FW_NV]) : "<nohas>";
        } else if (id < FW_FIRST + FW_NSH) {
            var k = id - FW_FIRST;
            var a = fwShiftVal((k / FW_NSC) % FW_NSV), c = fwCount(k % FW_NSC);
            r = (k / (FW_NSV * FW_NSC) == 0) ? a << c : a >> c;
        } else if (id < ${GRIDS_START}) {
            var k = id - FW_FIRST - FW_NSH;
            r = fwConv(k / FW_NSP, fwSpecial(k % FW_NSP));
        } else ${gridCases}{
            r = null;
        }
        return id + " " + fwTy(r) + " " + r;
    } catch (e) {
        return id + " EXC " + fwEx(e) + " " + e.getErrorMessage();
    }
}

// FNV-1a over the line's bytes and a newline, in 32-bit Numbers.
function fwHash(h, s as String) {
    var b = s.toUtf8Array();
    for (var i = 0; i < b.size(); i++) { h = (h ^ b[i]) * 16777619; }
    return (h ^ 10) * 16777619;
}

class FuzzWatchApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var v = new FuzzWatchView();
        return [v, new FuzzWatchDelegate(v)];
    }
}

class FuzzWatchView extends WatchUi.View {
    var mOnDone = null;
    var mTm = null;
    var mNext = FW_START;
    var mSkip as Dictionary;
    var mExpect as Array<Number>;
    var mBad = 0;
    var mDone = false;

    function initialize() {
        View.initialize();
        mSkip = fwSkipped();
        mExpect = fwExpected();
    }
    function onShow() as Void {
        if (mTm == null) {
            mTm = new Timer.Timer();
            mTm.start(method(:tick), 50, true);
        }
    }
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(233, 180, Graphics.FONT_SMALL, mDone ? "fuzz done" : "fuzz " + mNext + "/" + FW_TOTAL, Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(233, 240, Graphics.FONT_XTINY, mBad + " chunks differ", Graphics.TEXT_JUSTIFY_CENTER);
    }

    function tick() as Void {
        var end = mNext + FW_CHUNK;
        if (end > FW_TOTAL) { end = FW_TOTAL; }
        var k = mNext / FW_CHUNK;
        var h = -2128831035;
        for (var id = mNext; id < end; id++) {
            if (mSkip.hasKey(id)) { continue; }
            var line = fwCase(id);
            if (FW_VERBOSE) { System.println("#Z " + line); } else { h = fwHash(h, line); }
        }
        if (!FW_VERBOSE) {
            var differs = k < mExpect.size() && mExpect[k] != h;
            System.println("#B c=" + k + " d=" + h);
            if (differs) {
                mBad++;
                for (var id = mNext; id < end; id++) {
                    if (!mSkip.hasKey(id)) { System.println("#Z " + fwCase(id)); }
                }
            }
        }
        mNext = end;
        WatchUi.requestUpdate();
        if (mNext >= FW_TOTAL) {
            mTm.stop();
            mDone = true;
            System.println("#B done");
            if (mOnDone != null) { mOnDone.invoke(); }
        }
    }
}

class FuzzWatchDelegate extends WatchUi.BehaviorDelegate {
    var mV;
    function initialize(v) { BehaviorDelegate.initialize(); mV = v; }
}
`;
}

// The same checksum in TypeScript, over one chunk's lines.
export function chunkHash(lines: string[]): number {
  let h = -2128831035;
  for (const line of lines) {
    for (const b of new TextEncoder().encode(line)) h = Math.imul(h ^ b, 16777619);
    h = Math.imul(h ^ 10, 16777619);
  }
  return h;
}

function setupProject(device: string) {
  mkdirSync(join(FW_DIR, "source"), { recursive: true });
  if (!existsSync(join(FW_DIR, "resources"))) cpSync(join(ROOT, "lab", "lifecycle", "resources"), join(FW_DIR, "resources"), { recursive: true });
  writeFileSync(join(FW_DIR, "resources", "strings", "strings.xml"), `<strings>\n    <string id="AppName">MJ FuzzWatch</string>\n</strings>\n`);
  writeFileSync(join(FW_DIR, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\n");
  writeFileSync(
    join(FW_DIR, "manifest.xml"),
    `<?xml version="1.0"?>
<iq:manifest version="3" xmlns:iq="http://www.garmin.com/xml/connectiq">
    <iq:application id="a7c9e1f3b5d74f6a8c0e2a4c6e8f0b1d" type="watch-app" name="@Strings.AppName" entry="FuzzWatchApp" launcherIcon="@Drawables.LauncherIcon" minApiLevel="4.0.0">
        <iq:products><iq:product id="${device}"/></iq:products>
        <iq:permissions/>
        <iq:languages><iq:language>eng</iq:language></iq:languages>
        <iq:barrels/>
    </iq:application>
</iq:manifest>
`,
  );
}

function parse(lines: string[]): Map<number, string> {
  const out = new Map<number, string>();
  for (const l of lines) {
    const m = /^#Z (\d+) (.*)$/.exec(l);
    if (m) out.set(Number(m[1]), `${m[1]} ${m[2]}`);
  }
  return out;
}

const firstMissing = (got: Map<number, string>, skip: Set<number>) => {
  for (let id = 0; id < TOTAL; id++) if (!skip.has(id) && !got.has(id)) return id;
  return -1;
};

// Cases still to be run on their own (ids), and cases that ended the run
// they were in (crashed): MJ Probe leaves them out,
// MJ Hunt runs them one at a time (mj fuzz hunt).
const UNSAFE_FILE = join(FW_DIR, "unsafe.json");
export function readUnsafe(): { ids: number[]; crashed: number[]; note: string } {
  return existsSync(UNSAFE_FILE) ? JSON.parse(readFileSync(UNSAFE_FILE, "utf8")) : { ids: [], crashed: [], note: "" };
}
export function writeUnsafe(u: { ids: number[]; crashed: number[]; note: string }) {
  writeFileSync(UNSAFE_FILE, JSON.stringify(u, null, 1) + "\n");
}

// Every case line the watch printed that differs from Garmin's simulator.
// The bench expects these, so on the watch a chunk prints its lines only
// when the watch changed since the run that wrote this file: each chunk
// that differs from Garmin would otherwise print 64 lines every run.
const WATCH_CASES_FILE = join(FW_DIR, "watch-cases.json");
export function readWatchCases(): Record<string, string> {
  return existsSync(WATCH_CASES_FILE) ? JSON.parse(readFileSync(WATCH_CASES_FILE, "utf8")) : {};
}
export function writeWatchCases(cases: Record<string, string>) {
  const sorted = Object.fromEntries(Object.entries(cases).sort(([a], [b]) => Number(a) - Number(b)));
  writeFileSync(WATCH_CASES_FILE, JSON.stringify(sorted, null, 1) + "\n");
}

// What the watch should print for a case: its last known line, else Garmin's, except where mj knows the watch differs.
export function expectedLine(cal: Calibration, watch: Record<string, string>, id: number): string | undefined {
  const garmin = cal.garmin[id], ours = cal.ours[id];
  const watchDiffers = garmin !== undefined && ours !== undefined && (cal.known?.includes(id) || differsOnlyInNanSign(garmin, ours));
  return watch[id] ?? (watchDiffers ? ours : garmin);
}

// The watch bench from the saved calibration, leaving out the fatal cases and the unsafe ones.
export async function writeWatchBench(device: string) {
  setupProject(device);
  const cal = readCalibration();
  if (!cal) throw new Error("no calibration: run mj fuzz watch");
  const unsafe = readUnsafe();
  const skip = new Set([...cal.skip, ...unsafe.ids, ...unsafe.crashed]);
  const watch = readWatchCases();
  const expect: number[] = [];
  for (let k = 0; k * CHUNK < TOTAL; k++) {
    const lines: string[] = [];
    for (let id = k * CHUNK; id < Math.min(TOTAL, (k + 1) * CHUNK); id++) if (!skip.has(id)) lines.push(expectedLine(cal, watch, id)!);
    expect.push(chunkHash(lines));
  }
  writeFileSync(join(FW_DIR, "source", "FuzzWatch.mc"), source({ verbose: false, skip: [...skip].sort((a, b) => a - b), expect }));
  const b = await buildAsync(FW_DIR, { device, out: join(FW_DIR, "bin", "FuzzWatch.prg") });
  if (!b.ok) throw new Error(`FuzzWatch did not build: ${b.errors[0]?.message ?? b.raw.slice(-300)}`);
  console.log(`wrote the watch bench: ${TOTAL - skip.size} cases (${unsafe.ids.length + unsafe.crashed.length} left for MJ Hunt)`);
}

// MJ Hunt: the left-out cases one at a time. Before each it saves the case id
// in Storage and logs "#H try <id>"; after it logs "#H ok <line>". When the
// app ends mid-case, reopening MJ Hunt logs "#H crashed <id>", skips
// it and goes on.
export const HUNT_DIR = join(ROOT, "lab", "hunt");
export async function writeHunt(device: string): Promise<string> {
  const u = readUnsafe();
  if (!u.ids.length) throw new Error("no cases to hunt");
  mkdirSync(join(HUNT_DIR, "source"), { recursive: true });
  if (!existsSync(join(HUNT_DIR, "resources"))) cpSync(join(FW_DIR, "resources"), join(HUNT_DIR, "resources"), { recursive: true });
  writeFileSync(join(HUNT_DIR, "resources", "strings", "strings.xml"), `<strings>\n    <string id="AppName">MJ Hunt</string>\n</strings>\n`);
  writeFileSync(join(HUNT_DIR, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\n");
  writeFileSync(join(HUNT_DIR, "manifest.xml"), readFileSync(join(FW_DIR, "manifest.xml"), "utf8").replace(/id="[0-9a-f]{32}"/, 'id="b8d0f2a4c6e84a1c9e3b5d7f9a1c3e5b"').replace('entry="FuzzWatchApp"', 'entry="HuntApp"'));
  writeFileSync(join(HUNT_DIR, "source", "FuzzWatch.mc"), readFileSync(join(FW_DIR, "source", "FuzzWatch.mc"), "utf8"));
  writeFileSync(join(HUNT_DIR, "source", "Hunt.mc"), `// GENERATED by \`mj fuzz hunt\` (src/tools/fuzzwatch.ts). Do not edit.
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

const HUNT = [${u.ids.join(", ")}];

class HuntApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new HuntView(), new WatchUi.BehaviorDelegate()]; }
}

class HuntView extends WatchUi.View {
    var mI = 0;
    var mTm = null;
    var mLast = "";
    var mDone = false;
    var mCrashes = 0;

    function initialize() {
        View.initialize();
        var at = Application.Storage.getValue("hunt_at");
        var next = Application.Storage.getValue("hunt_next");
        if (next == null) { next = 0; }
        System.println("#H start " + HUNT.size() + " cases, from " + next);
        if (at != null) {
            // the last run died in this case
            System.println("#H crashed " + at);
            for (var i = 0; i < HUNT.size(); i++) { if (HUNT[i] == at) { next = i + 1; } }
            Application.Storage.deleteValue("hunt_at");
            mCrashes = 1;
        }
        mI = next;
    }
    function onShow() as Void {
        if (mTm == null) { mTm = new Timer.Timer(); mTm.start(method(:tick), 400, true); }
    }
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(233, 170, Graphics.FONT_SMALL, mDone ? "hunt done" : "hunt " + mI + "/" + HUNT.size(), Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(233, 230, Graphics.FONT_XTINY, mLast, Graphics.TEXT_JUSTIFY_CENTER);
        if (mCrashes > 0) { dc.drawText(233, 270, Graphics.FONT_XTINY, "resumed after a crash", Graphics.TEXT_JUSTIFY_CENTER); }
    }
    function tick() as Void {
        if (mI >= HUNT.size()) {
            mTm.stop();
            mDone = true;
            System.println("#H done");
            Application.Storage.deleteValue("hunt_next");
            WatchUi.requestUpdate();
            return;
        }
        var id = HUNT[mI];
        Application.Storage.setValue("hunt_at", id);
        System.println("#H try " + id);
        var line = fwCase(id);
        System.println("#H ok " + line);
        Application.Storage.deleteValue("hunt_at");
        mI++;
        Application.Storage.setValue("hunt_next", mI);
        mLast = line.length() > 30 ? line.substring(0, 30) : line;
        WatchUi.requestUpdate();
    }
}
`);
  const prg = join(HUNT_DIR, "bin", "MJHunt.prg");
  const b = await buildAsync(HUNT_DIR, { device, out: prg });
  if (!b.ok) throw new Error(`MJ Hunt did not build: ${b.errors[0]?.message ?? b.raw.slice(-300)}`);
  return prg;
}

export async function fuzzWatchCli(flags: Record<string, string | boolean>) {
  const device = (flags.device as string) ?? DEFAULT_DEVICE;
  if (flags.rebuild) {
    await writeWatchBench(device);
    return;
  }
  setupProject(device);
  mkdirSync(FW_OUT, { recursive: true });
  const prg = join(FW_DIR, "bin", "FuzzWatch.prg");
  const skip = new Set<number>();
  // Cases already calibrated keep their verdict: only new ids are explored.
  const prev = readCalibration();
  const resumeBelow = prev && !flags.fresh ? Math.min(prev.total ?? 0, TOTAL) : 0;
  if (prev && resumeBelow) for (const id of prev.skip) if (id < resumeBelow) skip.add(id);
  // hashCode of heap types: a handle on Garmin, never comparable
  const hashK = METHODS.findIndex(([n]) => n === "hashCode");
  for (const i of HEAP) skip.add(NB + hashK * NV + i);
  const build = async (verbose: boolean, expect: number[] = [], start = 0) => {
    writeFileSync(join(FW_DIR, "source", "FuzzWatch.mc"), source({ verbose, skip: [...skip].sort((a, b) => a - b), expect, start }));
    const b = await buildAsync(FW_DIR, { device, out: prg });
    if (!b.ok) throw new Error(`FuzzWatch did not build: ${b.errors[0]?.message ?? b.raw.slice(-300)}`);
  };
  // 1. this simulator: drop every case it finds fatal
  const ours = new Map<number, string>(), known = new Set<number>();
  for (let pass = 0, start = 0; pass < 1000; pass++) {
    await build(true, [], start);
    const s = new Session(prg, { deviceId: device });
    const byLine = knownDifferences(s.sim);
    s.start();
    s.sim.runFor(120_000);
    for (const at of byLine.keys()) for (const id of parse([s.sim.log[at]!.text]).keys()) known.add(id);
    for (const [k, v] of parse(s.sim.log.map((l) => l.text))) ours.set(k, v);
    const miss = firstMissing(ours, skip);
    if (miss < 0) break;
    if (!s.sim.crash) throw new Error(`this simulator stopped at #${miss} without a crash`);
    console.log(`  fatal here: #${miss} ${describeCase(miss)} (${s.sim.crash.kind})`);
    skip.add(miss);
    start = miss + 1;
  }
  // 2. Garmin's simulator: drop what it finds fatal too
  const garmin = new Map<number, string>();
  let silent = 0;
  for (let pass = 0, start = 0; pass < 400; pass++) {
    await build(true, [], start);
    const lines = await runInGarmin(prg, device, 180, /^#B done/m);
    for (const [k, v] of parse(lines)) garmin.set(k, v);
    const miss = firstMissing(garmin, skip);
    if (miss < 0) break;
    const err = lines.find((l) => l.startsWith("Error: "));
    if (!err) {
      // Garmin's simulator sometimes goes quiet: restart it and resume here
      if (++silent > 3) throw new Error(`Garmin's simulator keeps stopping at #${miss} without an error`);
      console.log(`  Garmin's simulator went quiet at #${miss}: restarting it`);
      await restartGarminSim();
      start = miss;
      continue;
    }
    silent = 0;
    console.log(`  fatal on Garmin: #${miss} ${describeCase(miss)} (${err})`);
    skip.add(miss);
    start = miss + 1;
  }
  // 3. the bench, with Garmin's checksum per chunk
  const calibration = { device, total: TOTAL, chunk: CHUNK, skip: [...skip], garmin: Object.fromEntries(garmin), ours: Object.fromEntries(ours), known: [...known] };
  writeFileSync(join(FW_OUT, "calibration.json"), JSON.stringify(calibration, null, 1));
  await writeWatchBench(device);
  const differ = [...garmin.keys()].filter((id) => garmin.get(id) !== ours.get(id) && !known.has(id) && !differsOnlyInNanSign(garmin.get(id)!, ours.get(id)!));
  console.log(`\n${TOTAL} cases, ${skip.size} left out (fatal or not comparable), ${differ.length} differ between Garmin's simulator and this one, besides the known ones:`);
  for (const id of differ.slice(0, 60)) console.log(`  #${id} ${describeCase(id)}\n    garmin: ${garmin.get(id)}\n    mj:     ${ours.get(id)}`);
  console.log(`wrote ${join(FW_DIR, "source", "FuzzWatch.mc")} (rebuild MJ Probe to carry it) and ${join(FW_OUT, "calibration.json")}`);
}

export interface Calibration { total?: number; skip: number[]; garmin: Record<string, string>; ours: Record<string, string>; known?: number[] }
export function readCalibration(): Calibration | null {
  const f = join(FW_OUT, "calibration.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
}
