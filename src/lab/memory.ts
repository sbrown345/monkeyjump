import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { manifest, ROOT } from "../probe/gen.ts";
import { Session } from "../session.ts";
import { DEFAULT_DEVICE } from "../sim/profile.ts";

// MJ Memory: the app memory each kind of value takes, when the object table grows, and whether the heap closes its
// gaps. The last test, which needs START, checks that a growing array needs room for both copies. It should crash.
export const MEMORY_APP_DIR = join(ROOT, "out", "lab", "memory-app");
export const MEMORY_LOG = "MJMEMORY";
export const GARMIN_MEMORY = join(ROOT, "lab", "memory", "expected-garmin.txt");

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const FIELD_COUNTS = [0, 1, 2, 3, 4, 5, 8, 9, 16, 17, 40];
const PARENT_AND_OWN = [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2], [2, 2], [3, 1], [3, 3], [5, 1], [7, 7]] as const;
const buffer = "Graphics.createBufferedBitmap({:width=>16,:height=>16})";

const WORD = '"a repeated word"';
const repeated = (n: number) => Array(n).fill(WORD).join(", ");

type Case = [name: string, make: string];
const sized = (sizes: number[], make: (n: number) => string): Case[] => sizes.map((n) => [`${n}`, make(n)]);
const GROUPS: Record<string, Case[]> = {
  array: sized([...range(0, 9), 16, 17, 100, 500], (n) => `new [${n}]`),
  added: sized([0, 1, 5, 9, 17, 100], (n) => `added(${n})`),
  joined: sized([1, 10, 100], (n) => `joined(${n})`),
  removed: sized([0, 5, 20], (n) => `removed(${n})`),
  bytes: sized([0, 1, 2, 9, 10, 50, 100], (n) => `new [${n}]b`),
  string: sized([0, 1, 7, 8, 15, 16, 26], (n) => `"abcdefghijklmnopqrstuvwxyz".substring(0, ${n})`),
  accented: sized([4, 8, 16], (n) => `accented(${n})`),
  dict: sized([0, 5, 6, 10, 11, 18, 19, 34, 35, 61, 62, 118, 119], (n) => `dict(${n})`),
  literal: sized([1, 4, 5, 10, 11], (n) => `{${range(1, n).map((k) => `${k}=>i`).join(",")}}`),
  emptied: sized([20, 12, 5, 3, 0], (n) => `emptied(${n})`),
  fields: sized(FIELD_COUNTS, (n) => `new F${n}()`),
  inherited: PARENT_AND_OWN.map(([p, o]) => [`${p}+${o}`, `new C${p}_${o}()`]),
  values: [["long", "5000000000l + i"], ["double", "i * 1.5d"], ["float", "i * 1.5"], ["char", "'a'"], ["symbol", ":abc"], ["sharedText", "mText"], ["method", "method(:onShow)"], ["weak", "mKept.weak()"]],
  constants: [
    ["sameInArray", `[${repeated(20)}]`], ["nested", `[[${repeated(10)}], [${repeated(10)}]]`], ["sameInDictionary", `{1=>${WORD}, 2=>${WORD}, 3=>${WORD}}`],
    ["inTwoDictionaries", `[{${WORD}=>1}, {${WORD}=>1}]`], ["sameWithOther", `[${repeated(20)}, i]`], ["loadedTwice", `[${WORD}, i, ${WORD} + ""]`],
  ],
  native: [
    ["object", "new Lang.Object()"], ["view", "new WatchUi.View()"], ["drawable", "new WatchUi.Drawable({})"], ["text", "new WatchUi.Text({:text=>mText})"], ["behavior", "new WatchUi.BehaviorDelegate()"],
    ["timer", "new Timer.Timer()"], ["moment", "new Time.Moment(5)"], ["duration", "new Time.Duration(5)"], ["exception", "new Lang.Exception()"], ["clock", "System.getClockTime()"], ["date", "Time.Gregorian.info(Time.now(), 0)"],
    ["transform", "new Graphics.AffineTransform()"], ["vibe", "new Attention.VibeProfile(50, 50)"], ["bitmap", "WatchUi.loadResource(Rez.Drawables.LauncherIcon)"],
    ["bufferRef", buffer], ["buffer", `${buffer}.get()`], ["bufferAndDc", `withDc()`], ["layer", "new WatchUi.Layer({:locX=>0,:locY=>0,:width=>20,:height=>20})"],
  ],
};
const TABLE_VALUES = 1500, TABLE_STEP = 100;
const HOLES = 4000, HOLE_SLOTS = 20;
const GROWN_SLOTS = 40000;
const FIRST_USES = [["rez", "Rez.Strings.AppName"], ["oneVariable", "One.a0"], ["twentyVariables", "Twenty.a0"], ["functionsOnly", "NoVariables.f0()"], ["statics", "Statics.a"]] as const;

const variables = (prefix: string, n: number) => range(1, n).map((i) => `var ${prefix}${i} = ${i};`).join(" ");

function source(): string {
  const groups = Object.entries(GROUPS);
  const steps = [...groups.map(([name], g) => `group("${name}", ${g}, ${GROUPS[name]!.length});`), "table();", "churn();", "holes();"];
  return `import Toybox.Application; import Toybox.Attention; import Toybox.Graphics; import Toybox.Lang; import Toybox.System; import Toybox.Time; import Toybox.Timer; import Toybox.WatchUi;
module One { var a0 = 1; }
module Twenty { ${range(0, 19).map((i) => `var a${i} = ${i};`).join(" ")} }
module NoVariables { function f0() { return 1; } }
class Statics { static var a = 5; static var b = 6; function initialize() {} }
${FIELD_COUNTS.map((n) => `class F${n} { ${variables("a", n)} function initialize() {} }`).join("\n")}
${PARENT_AND_OWN.map(([p, o]) => `class P${p}_${o} { ${variables("a", p)} function initialize() {} }\nclass C${p}_${o} extends P${p}_${o} { ${variables("b", o)} function initialize() { P${p}_${o}.initialize(); } }`).join("\n")}

class MemoryApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { var v = new MemoryView(); return [v, new MemoryDelegate(v)]; }
}

class MemoryDelegate extends WatchUi.BehaviorDelegate {
    var mView;
    function initialize(view) { BehaviorDelegate.initialize(); mView = view; }
    function onSelect() { mView.crash(); return true; }
}

class MemoryView extends WatchUi.View {
    var mText = "text that is shared"; var mKept = new F0(); var mTimer = null; var mStep = 0; var mHeld = null; var mAt = 0; var mDone = false;
    function initialize() { View.initialize(); }
    function used() { return System.getSystemStats().usedMemory; }
    function free() { return System.getSystemStats().freeMemory; }
    function onShow() as Void {
        if (mTimer != null) { return; }
        var s = System.getSystemStats();
        System.println("#M launch used=" + s.usedMemory + " total=" + s.totalMemory);
        firstUses();
        mTimer = new Timer.Timer();
        mTimer.start(method(:step), 50, true);
    }
    function firstUses() {
        var r = ""; var before = 0; var x = null; var after = 0;
        ${FIRST_USES.map(([, use]) => `before = used(); x = ${use}; after = used(); r += " " + (after - before);`).join("\n        ")}
        System.println("#M firstUse" + r);
    }
    function step() as Void {
        WatchUi.requestUpdate();
        switch (mStep) {
            ${steps.map((s, i) => `case ${i}: ${s} break;`).join("\n            ")}
            default: mTimer.stop(); mDone = true; System.println("#M done used=" + used());
        }
    }
    function group(name, g, n) {
        var r = "#M " + name;
        for (var c = 0; c < n; c++) { r += " " + one(g, c); }
        System.println(r);
        mStep++;
    }
    // The least of three, since one of them can start a new piece of the object table.
    function one(g, c) {
        var kept = new [3];
        var least = 999999;
        try {
            make(g, c, 9);
            for (var i = 0; i < 3; i++) {
                var before = used();
                kept[i] = make(g, c, i);
                var took = used() - before;
                if (took < least) { least = took; }
            }
        } catch (e) { return "error"; }
        return least;
    }
    function added(n) { var a = []; for (var i = 0; i < n; i++) { a.add(i); } return a; }
    function joined(n) { var a = new [n]; a.addAll(new [n]); return a; }
    function removed(n) { var a = new [n + 10]; for (var i = 0; i < 10; i++) { a.remove(null); } return a; }
    function accented(n) { var s = ""; for (var i = 0; i < n; i++) { s += "é"; } return s; }
    function dict(n) { var d = {}; for (var i = 0; i < n; i++) { d.put(i, i); } return d; }
    function emptied(n) { var d = dict(40); for (var i = 39; i >= n; i--) { d.remove(i); } return d; }
    function withDc() { var b = ${buffer}.get(); return [b, b.getDc()]; }
    function make(g, c, i) {
        switch (g) { ${groups.map((_, g) => `case ${g}: return make${g}(c, i);`).join(" ")} }
        return null;
    }
${groups.map(([, cases], g) => `    function make${g}(c, i) {\n        switch (c) { ${cases.map(([, make], c) => `case ${c}: return ${make};`).join("\n            ")} }\n        return null;\n    }`).join("\n")}
    function table() {
        var held = new [${TABLE_VALUES}];
        var before = used();
        var r = "#M table";
        for (var i = 0; i < ${TABLE_VALUES}; i++) {
            held[i] = new [1];
            if (i % ${TABLE_STEP} == ${TABLE_STEP - 1}) { var tableBytes = used() - before - 32 * (i + 1); r += " " + tableBytes / 1000; }
        }
        System.println(r);
        mStep++;
    }
    function churn() {
        var before = used();
        for (var i = 0; i < 5000; i++) { var a = new [1]; }
        System.println("#M churn " + (used() - before) / 1000);
        mStep++;
    }
    // Every other block is freed, then one takes more than any gap or the untouched end could hold.
    function holes() {
        if (mHeld == null) { mHeld = new [${HOLES}]; }
        for (var i = 0; i < 400 && mAt < ${HOLES} && free() > 40000; i++) { mHeld[mAt] = new [${HOLE_SLOTS}]; mAt++; }
        if (mAt < ${HOLES} && free() > 40000) { return; }
        var untouched = free();
        for (var i = 0; i < mAt; i += 2) { mHeld[i] = null; }
        var bytes = (untouched + free()) / 2;
        System.println("#M holes untouched=" + untouched + " free=" + free() + " asking=" + bytes);
        var big = new [bytes]b;
        System.println("#M holes gave=" + big.size());
        mHeld = null;
        mStep++;
    }
    function crash() {
        if (!mDone) { return; }
        var a = new [${GROWN_SLOTS}];
        var held = [];
        while (free() > ${GROWN_SLOTS} * 5 / 2) { held.add(new [400]); }
        System.println("#M grow slots=" + a.size() + " free=" + free());
        a.add(1);
        System.println("#M grew slots=" + a.size());
    }
    function onUpdate(dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var x = dc.getWidth() / 2; var h = dc.getHeight();
        dc.drawText(x, h * 0.3, Graphics.FONT_MEDIUM, mDone ? "done" : "step " + mStep, Graphics.TEXT_JUSTIFY_CENTER);
        if (mDone) {
            dc.drawText(x, h * 0.5, Graphics.FONT_XTINY, "START: last test,", Graphics.TEXT_JUSTIFY_CENTER);
            dc.drawText(x, h * 0.6, Graphics.FONT_XTINY, "which crashes the app", Graphics.TEXT_JUSTIFY_CENTER);
        }
    }
}
`;
}

export function writeMemoryApp(device: string = DEFAULT_DEVICE): string {
  const dir = MEMORY_APP_DIR;
  for (const d of ["source", "resources"]) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\n");
  writeFileSync(join(dir, "manifest.xml"), manifest("7c1f0b2e94d34a6d8be0153c77a4f9d2", "MemoryApp", [], device));
  copyFileSync(join(ROOT, "lab", "hold", "resources", "drawables", "icon.png"), join(dir, "resources", "icon.png"));
  writeFileSync(join(dir, "resources", "resources.xml"), `<resources>\n    <strings><string id="AppName">MJ Memory</string></strings>\n    <drawables><bitmap id="LauncherIcon" filename="icon.png"/></drawables>\n</resources>\n`);
  writeFileSync(join(dir, "source", "Memory.mc"), source());
  return dir;
}

const LABELS: Record<string, string[]> = {
  ...Object.fromEntries(Object.entries(GROUPS).map(([name, cases]) => [name, cases.map(([label]) => label)])),
  firstUse: FIRST_USES.map(([label]) => label),
  table: range(1, TABLE_VALUES / TABLE_STEP).map((n) => `${n * TABLE_STEP}`),
};

// The last whole run in a log, as "group case" -> value.
export function readMemoryLog(text: string): Map<string, string> {
  const out = new Map<string, string>();
  const run = text.split("#M launch ").at(-1)!;
  for (const [, name, rest] of `#M launch ${run}`.matchAll(/#M (\w+) ?(.*)/g)) {
    for (const [i, word] of rest!.trim().split(/\s+/).entries()) {
      const [key, value] = word.split("=");
      if (value !== undefined) out.set(`${name} ${key}`, value);
      else if (word) out.set(`${name} ${LABELS[name!]?.[i] ?? i}`, word);
    }
  }
  return out;
}

export function mjMemoryRun(prg: string, device: string): string {
  const s = new Session(prg, { deviceId: device }).start();
  s.sim.runFor(120_000);
  if (s.sim.crash) throw new Error(`MJ Memory crashed in mj: ${s.sim.crash.kind} ${s.sim.crash.detail}`);
  return s.sim.log.map((l) => l.text).join("\n");
}

export function memoryReport(watch: string, garmin: string, mj: string): string {
  const [w, g, m] = [readMemoryLog(watch), readMemoryLog(garmin), readMemoryLog(mj)];
  const off = [...w].filter(([k, v]) => v !== m.get(k) || (g.has(k) && v !== g.get(k)));
  const rows = off.map(([k, v]) => `   ${k.padEnd(24)} watch ${v.padStart(8)}   Garmin ${(g.get(k) ?? "-").padStart(8)}   mj ${(m.get(k) ?? "-").padStart(8)}`);
  const holes = w.get("holes asking") && (w.get("holes gave") ? "the heap closes its gaps" : "the heap keeps its gaps: the block asked for didn't fit");
  const grow = !w.get("grow free") ? "not run" : w.get("grew slots") ? "it needed no second copy" : "it crashed, so it needs room for both copies";
  return [`${w.size - off.length} of ${w.size} figures are the same on the watch, in Garmin's simulator and in mj${off.length ? ". The others:" : ""}`, ...rows, `   half-empty heap: ${holes || "not reached"}`, `   growing an array with less free than its size: ${grow}`].join("\n");
}

export const savedGarminMemory = () => readFileSync(GARMIN_MEMORY, "utf8");
