import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { apiHas, loadApi } from "../api/apimir.ts";
import { manifest, ROOT } from "../probe/gen.ts";
import type { AppCrash } from "../device/mtp.ts";
import { Session } from "../session.ts";
import { DEFAULT_DEVICE, loadProfile } from "../sim/profile.ts";
import { valueToJson } from "../sim/sim.ts";

export const LIMITS_APP_DIR = join(ROOT, "out", "lab", "limits-app");
export const LIMITS_LOG = "MJLIMITS";

const TICK_MS = 250;
const AFTER_REFUSAL = { retryEverySecond: 0, offThenOn: 1, staySilentTenSeconds: 2 } as const;
interface LightTest { name: string; askEveryMs: number; offOnAtMs?: number; then?: keyof typeof AFTER_REFUSAL; most: number }
const LIGHT_TESTS: LightTest[] = [
  { name: "held", askEveryMs: 1000, most: 200_000 },
  { name: "offAfterRefusal", askEveryMs: 4000, then: "offThenOn", most: 140_000 },
  { name: "silentAfterRefusal", askEveryMs: 4000, then: "staySilentTenSeconds", most: 150_000 },
  { name: "offAt50s", askEveryMs: 4000, offOnAtMs: 50_000, most: 75_000 },
  { name: "every7s", askEveryMs: 7000, most: 75_000 },
  { name: "every15s", askEveryMs: 15_000, most: 80_000 },
];
const LIGHT_REST_MS = 15_000;

const FIRST_LADDER = 2;
const WORK_MS = [500, 2000, 4000];
const PLAIN_PASSES = [11000, 12000, 13000, 14000, 15000, 15500, 16000, 16500, 17000, 17500, 18000, 18500, 19000, 20000, 22000, 24000];
const CALL_PASSES = [4000, 9000, 13000];
interface Timed { run: string; most: number }
const TIMED: Record<string, Timed> = {
  draw: { run: "mDc.fillCircle(100, 100, 100);", most: 8000 },
  hash: { run: "mHash.update(mBytes);", most: 8000 },
  cipher: { run: "mCipher.encrypt(mBytes);", most: 8000 },
  join: { run: "mOut = []b; mOut.addAll(mBig); mOut.addAll(mBig); mOut.addAll(mBig); mOut.addAll(mBig);", most: 4000 },
  text: { run: "mOut = StringUtil.convertEncodedString(mBig, mToBase64);", most: 4000 },
};
interface Ladder { name: string; sizes: number[]; run: string }
const STAYS_OPEN: Ladder[] = [
  ...Object.keys(TIMED).map((name) => ({ name, sizes: WORK_MS, run: `${name}(n);` })),
  { name: "call", sizes: CALL_PASSES, run: "mPasses = n; calls(n);" },
];
const CLOSES: Ladder = { name: "plain", sizes: PLAIN_PASSES, run: "mPasses = n; plain(n);" };
const LADDERS = [...STAYS_OPEN, CLOSES];
const EXIT = FIRST_LADDER + STAYS_OPEN.length, LIGHT = EXIT + 2, OVER = LIGHT + 1;

const FORMATS = ["%080.3f", "%080.3e", "%080.3g", "%70.60f", "%f", "%e", "%g"];
const MOTION = [
  "{:period=>1,:gyroscope=>on(25),:magnetometer=>on(25)}",
  "{:period=>1,:accelerometer=>on(25),:gyroscope=>on(100),:magnetometer=>on(10)}",
  "{:period=>1,:magnetometer=>{:enabled=>false,:sampleRate=>25},:gyroscope=>on(1)}",
  "{:period=>1}",
  "{:period=>1,:accelerometer=>stamped(25),:gyroscope=>stamped(25),:magnetometer=>stamped(25)}",
];
const MOTION_EACH_MS = 3500;

const lightRow = (t: LightTest) => `["${t.name}", ${t.askEveryMs}, ${t.offOnAtMs ?? -1}, ${AFTER_REFUSAL[t.then ?? "retryEverySecond"]}, ${t.most}]`;

const source = (audio: boolean) => `import Toybox.Application; import Toybox.Attention; ${audio ? "import Toybox.Audio; " : ""}import Toybox.Cryptography; import Toybox.Graphics; import Toybox.Lang; import Toybox.Math; import Toybox.Sensor; import Toybox.StringUtil; import Toybox.System; import Toybox.Time; import Toybox.Timer; import Toybox.WatchUi;

class LimitsApp extends Application.AppBase {
    var mView;
    function initialize() { AppBase.initialize(); }
    function getInitialView() { mView = new LimitsView(); return [mView, new LimitsDelegate(mView)]; }
    function onStop(state) { System.println("#L onStop t=" + System.getTimer()); if (mView != null) { mView.leaving("onStop"); } }
}

class LimitsDelegate extends WatchUi.BehaviorDelegate {
    var mView;
    function initialize(view) { BehaviorDelegate.initialize(); mView = view; }
    function onSelect() { mView.again(); return true; }
}

class Watching {
    var mOrder = "";
    function initialize() {}
    function compare(a, b) { mOrder += " " + a + ":" + b; return a - b; }
}

class LimitsView extends WatchUi.View {
    const FIRST = ${FIRST_LADDER}; const EXIT = ${EXIT}; const LIGHT = ${LIGHT}; const OVER = ${OVER};
    var mTimer = null; var mLaunches = 0; var mStage = 0; var mAt = 0; var mStep = 0; var mSay = ""; var mFound = ""; var mAfterExit = null;
    var mLights = [${LIGHT_TESTS.map(lightRow).join(",\n        ")}];
    var mAsk = 0; var mOffDone = false; var mRefusals = 0; var mRefusing = false; var mMode = null;
    var mSizes = [${LADDERS.map((l) => `[${l.sizes.join(",")}]`).join(",\n        ")}];
    var mNames = [${LADDERS.map((l) => `"${l.name}"`).join(", ")}];
    var mDc = null; var mBuffer = null; var mHash = null; var mCipher = null; var mBytes = null; var mBig = null; var mOut = null; var mToBase64 = null; var mSum = 0; var mPasses = 0;
    function initialize() { View.initialize(); }
    function get(key, otherwise) { var v = Application.Storage.getValue(key); return v == null ? otherwise : v; }
    function put(key, v) { Application.Storage.setValue(key, v); }
    function onHide() as Void { System.println("#L onHide t=" + System.getTimer()); leaving("onHide"); }
    function onShow() as Void {
        if (mTimer != null) { return; }
        var place = get("placeShortFirst", [0, 0, false, 0]);
        mStage = place[0]; mStep = place[1]; mLaunches = place[3] + 1;
        if (mStage >= OVER) { startOver(); }
        launched();
        if (place[2]) {
            keep("closed", ladderNow(), mSizes[ladderNow()][mStep] + " closed");
            nextStage();
        } else if (mLaunches > 3 && mStage < OVER) {
            System.println("#L gave up on stage=" + mStage + " step=" + mStep);
            nextStage();
        } else { save(false); }
        mTimer = new Timer.Timer();
        mTimer.start(method(:tick), ${TICK_MS}, true);
    }
    function launched() { System.println("#L launch fw=" + System.getDeviceSettings().firmwareVersion + " stage=" + mStage + " step=" + mStep + " t=" + System.getTimer() + " at=" + Time.now().value()); }
    function ladderNow() { return mStage < EXIT ? mStage - FIRST : mStage - FIRST - 1; }
    function save(trying) { put("placeShortFirst", [mStage, mStep, trying, mLaunches]); }
    function goTo(stage, step) { mStage = stage; mStep = step; mAt = 0; mLaunches = 0; save(false); }
    function keep(how, ladder, said) {
        System.println("#L work " + mNames[ladder] + " " + said);
        put(how + "-" + mNames[ladder], said);
    }
    function remind() {
        for (var i = 0; i < mNames.size(); i++) {
            var ok = get("ok-" + mNames[i], null); var closed = get("closed-" + mNames[i], null);
            if (ok != null) { System.println("#L work " + mNames[i] + " " + ok); }
            if (closed != null) { System.println("#L work " + mNames[i] + " " + closed); }
            var short = closed != null ? closed : ok != null ? ok : "not run";
            var costs = short.find(" ms=");
            mFound += mNames[i] + " " + (costs == null ? short : short.substring(0, costs)) + "\\n";
        }
    }
    function remindOfExit() { var exit = get("exit", null); if (exit != null) { System.println("#L " + exit); mFound += exit + "\\n"; } }
    function startOver() {
        for (var i = 0; i < mNames.size(); i++) { Application.Storage.deleteValue("ok-" + mNames[i]); Application.Storage.deleteValue("closed-" + mNames[i]); }
        Application.Storage.deleteValue("exit");
        mFound = "";
        goTo(0, 0);
    }
    function again() { if (mStage >= OVER) { startOver(); launched(); mTimer.start(method(:tick), ${TICK_MS}, true); } }
    function nextStage() { goTo(mStage + 1, 0); }
    function tick() as Void {
        if (mAt == 0) { mAt = System.getTimer(); }
        var t = System.getTimer() - mAt;
        if (mStage == 0) { small(); nextStage(); }
        else if (mStage == 1) { motion(t); }
        else if (mStage == EXIT) { leave(); }
        else if (mStage < LIGHT) { if (t > 500) { work(); } }
        else if (mStage == LIGHT) { light(t); }
        else { mTimer.stop(); remind(); remindOfExit(); System.println("#L done"); }
        WatchUi.requestUpdate();
    }

    function small() {
        var x = 1234.5678;
${FORMATS.map((f) => `        try { System.println("#L format ${f.replaceAll("%", "")} [" + x.format("${f}") + "]"); } catch (e) { System.println("#L format ${f.replaceAll("%", "")} " + e.getErrorMessage()); }`).join("\n")}
        var w = new Watching();
        [5, 2, 9, 1, 7, 3, 8, 6].sort(w as Lang.Comparator);
        System.println("#L sort" + w.mOrder);
        var r = Rez.Strings.AppName;
        System.println("#L resource number=" + (r instanceof Lang.Number) + " id=" + (r instanceof Lang.ResourceId) + " text=" + r + " toNumber=" + (r has :toNumber));
${audio ? `        if (Application.loadResource(Rez.Audios.Ogg) has :getFormat) {
            System.println("#L audio wav=" + Application.loadResource(Rez.Audios.Wav).getFormat() + " ogg=" + Application.loadResource(Rez.Audios.Ogg).getFormat());
        }
` : ""}        put("value", "a short string");
        var t0 = System.getTimer();
        for (var i = 0; i < 20; i++) { Application.Storage.getValue("value"); }
        var t1 = System.getTimer();
        if (Attention has :vibrate) { for (var i = 0; i < 20; i++) { Attention.vibrate([new Attention.VibeProfile(25, 20)]); } }
        System.println("#L cost getValue20=" + (t1 - t0) + " vibrate20=" + (System.getTimer() - t1));
    }

    function on(rate) { return {:enabled=>true, :sampleRate=>rate}; }
    function stamped(rate) { return {:enabled=>true, :sampleRate=>rate, :includeTimestamps=>true}; }
    function kind(v) { return v == null ? "null" : v instanceof Lang.Float ? "Float" : v instanceof Lang.Number ? "Number" : "other"; }
    function told(d) { return d == null ? "null" : d.x == null ? "x=null" : d.x.size() == 0 ? "x=[]" : d.x.size() + kind(d.x[0]) + "[" + d.x[0] + "," + d.y[0] + "," + d.z[0] + "]" + (d has :timestamp ? (d.timestamp == null || d.timestamp.size() == 0 ? " t=null" : " t=" + d.timestamp.size() + ":" + (d.timestamp[0] - System.getTimer())) : ""); }
    function onMotion(d) { System.println("#L heard " + (mStep - 1) + " t=" + System.getTimer()); System.println("#L motion " + (mStep - 1) + " acc " + told(d.accelerometerData) + " gyro " + told(d.gyroscopeData) + " mag " + told(d.magnetometerData)); }
    function motion(t) {
        mSay = "wait about a minute\\nwhen it closes by itself\\nplug the watch in";
        if (t < mStep * ${MOTION_EACH_MS}) { return; }
        if (mStep > 0) { Sensor.unregisterSensorDataListener(); }
        if (mStep >= ${MOTION.length}) { nextStage(); return; }
        mStep++;
        var t0 = System.getTimer();
        if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(25, 20)]); }
        System.println("#L listen " + (mStep - 1) + " vibrate=" + (System.getTimer() - t0) + " t=" + System.getTimer());
        try { Sensor.registerSensorDataListener(method(:onMotion), motionOptions(mStep - 1)); }
        catch (e) { System.println("#L motion " + (mStep - 1) + " refused " + e.getErrorMessage()); }
    }
    function motionOptions(i) { return [${MOTION.join(",\n        ")}][i]; }

    function light(t) {
        var p = mLights[mStep];
        mSay = "backlight " + p[0] + "\\nleave me lying still";
        if (t < ${LIGHT_REST_MS}) { return; }
        t -= ${LIGHT_REST_MS};
        if (System has :getDisplayMode) { var m = System.getDisplayMode(); if (m != mMode) { System.println("#L light " + p[0] + " mode=" + m + " t=" + t); mMode = m; } }
        if (t >= p[4] || mRefusals == 2) { ask(p, t, false); mAsk = 0; mOffDone = false; mRefusals = 0; mRefusing = false; if (mStep + 1 >= mLights.size()) { nextStage(); } else { goTo(mStage, mStep + 1); } return; }
        if (p[2] >= 0 && t >= p[2] && !mOffDone) { mOffDone = true; ask(p, t, false); mAsk = t; }
        if (t < mAsk) { return; }
        mAsk = t + p[1];
        if (ask(p, t, true)) { mRefusing = false; return; }
        if (!mRefusing) { mRefusals++; }
        mRefusing = true;
        if (p[3] == ${AFTER_REFUSAL.offThenOn}) { ask(p, t, false); if (ask(p, t, true)) { mRefusing = false; } else { mAsk = t + 1000; } }
        else { mAsk = t + (p[3] == ${AFTER_REFUSAL.staySilentTenSeconds} ? 10000 : 1000); }
    }
    function ask(p, t, on) {
        var said = "ok";
        try { Attention.backlight(on); } catch (e) { said = "refused"; }
        System.println("#L light " + p[0] + " " + (on ? "on" : "off") + " " + said + " t=" + t);
        return said.equals("ok");
    }

    function prepare() {
        mBuffer = Graphics.createBufferedBitmap({:width=>200, :height=>200}).get();
        mDc = mBuffer.getDc();
        mBytes = new [4096]b;
        mBig = new [40000]b;
        mHash = new Cryptography.Hash({:algorithm=>Cryptography.HASH_SHA256});
        mCipher = new Cryptography.Cipher({:algorithm=>Cryptography.CIPHER_AES128, :mode=>Cryptography.MODE_ECB, :key=>new [16]b, :iv=>new [16]b});
        mToBase64 = {:fromRepresentation=>StringUtil.REPRESENTATION_BYTE_ARRAY, :toRepresentation=>StringUtil.REPRESENTATION_STRING_BASE64};
    }
    function work() {
        if (mBytes == null) { prepare(); }
        var ladder = ladderNow(); var n = mSizes[ladder][mStep];
        mSay = mStage < EXIT ? "wait about a minute\\nwhen it closes by itself\\nplug the watch in" : "closes by itself\\nopen it again for the rest";
        System.println("#L work " + mNames[ladder] + " " + n + " try");
        var timer = new Timer.Timer();
        mTimer.stop();
        timer.start(method(:step), 100, false);
    }
    function step() as Void {
        var ladder = ladderNow(); var n = mSizes[ladder][mStep];
        var t0 = System.getTimer();
        save(true);
        System.println("#W begin");
        var threw = null;
        try { switch (ladder) { ${LADDERS.map((l, i) => `case ${i}: ${l.run} break;`).join(" ")} } } catch (e) { threw = e; }
        if (threw != null) { keep("closed", ladder, n + " threw " + threw.getErrorMessage()); }
        else { keep("ok", ladder, n + " ok ms=" + (System.getTimer() - t0) + " passes=" + mPasses); }
        if (threw != null || mStep + 1 >= mSizes[ladder].size()) { nextStage(); } else { goTo(mStage, mStep + 1); }
        mTimer.start(method(:tick), ${TICK_MS}, true);
    }
    function plain(n) { var a = 0; for (var i = 0; i < n; i++) { a = a + 1; } mSum = a; }
    function calls(n) { for (var i = 0; i < n; i++) { Math.sin(1.0); } }
${Object.entries(TIMED).map(([name, { run, most }]) => `    function ${name}(ms) { var end = System.getTimer() + ms; mPasses = 0; while (mPasses < ${most} && System.getTimer() < end) { ${run} mPasses++; } }`).join("\n")}

    function leaving(what) { if (mAfterExit != null) { mAfterExit += " " + what; System.println("#L " + mAfterExit); put("exit", mAfterExit); } }
    function due() as Void { leaving("timer"); }
    function leave() {
        nextStage();
        mTimer.stop();
        var timer = new Timer.Timer();
        timer.start(method(:due), 50, true);
        System.println("#L exit t=" + System.getTimer());
        mAfterExit = "exit then";
        put("exit", mAfterExit);
        System.exit();
        leaving("nextLine");
    }

    function onUpdate(dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var over = mStage >= OVER;
        dc.drawText(dc.getWidth() / 2, dc.getHeight() * (over ? 0.04 : 0.3), over ? Graphics.FONT_XTINY : Graphics.FONT_MEDIUM, over ? "done" : "MJ Limits", Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(dc.getWidth() / 2, dc.getHeight() * (over ? 0.12 : 0.5), Graphics.FONT_XTINY, over ? mFound + "START: again" : mSay, Graphics.TEXT_JUSTIFY_CENTER);
    }
}
`;

export function writeLimitsApp(device: string = DEFAULT_DEVICE): string {
  const dir = LIMITS_APP_DIR, audio = apiHas(loadApi(), "Toybox", "Audio", loadProfile(device).ciqVersion);
  for (const d of ["source", "resources"]) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\n");
  writeFileSync(join(dir, "manifest.xml"), manifest("3e9a51c7d2604f0b9c86a1f4720be8d5", "LimitsApp", ["Sensor"], device));
  copyFileSync(join(ROOT, "lab", "hold", "resources", "drawables", "icon.png"), join(dir, "resources", "icon.png"));
  copyFileSync(join(ROOT, "src", "probe", "audio", "sfx24.ogg"), join(dir, "resources", "tone.ogg"));
  copyFileSync(join(ROOT, "fixtures", "sound", "resources", "audio", "hum.wav"), join(dir, "resources", "tone.wav"));
  writeFileSync(join(dir, "resources", "resources.xml"), `<resources>\n    <strings><string id="AppName">MJ Limits</string></strings>\n    <drawables><bitmap id="LauncherIcon" filename="icon.png"/></drawables>\n    ${audio ? '<audios><audio id="Wav" filename="tone.wav"/><audio id="Ogg" filename="tone.ogg"/></audios>' : ""}\n</resources>\n`);
  writeFileSync(join(dir, "source", "Limits.mc"), source(audio));
  return dir;
}

const LIGHT_MS = LIGHT_TESTS.reduce((ms, t) => ms + t.most + LIGHT_REST_MS, 0);
interface LimitsRun { log: string; bytecodesPerPass: Map<string, number> }

export const mjWorkWithoutWatchdog = (prg: string, device: string) => mjLimitsRun(prg, device, Infinity, { placeShortFirst: [FIRST_LADDER, 0, false, 0] });

export function mjLimitsRun(prg: string, device: string, watchdog = loadProfile(device).watchdogCount, storage?: Record<string, unknown>): LimitsRun {
  const lines: string[] = [], bytecodesPerPass = new Map<string, number>();
  for (let launches = 0; launches < LADDERS.length + 3; launches++) {
    const s = new Session(prg, { deviceId: device, logFile: false, watchdog, storage });
    let from = 0;
    s.sim.onPrint = ({ text }) => {
      lines.push(text);
      if (text === "#W begin") from = s.sim.vm.ops;
      const passed = /^#L work (\w+) \d+ ok ms=\d+ passes=(\d+)/.exec(text);
      if (from && passed) bytecodesPerPass.set(passed[1]!, (s.sim.vm.ops - from) / Number(passed[2]));
      if (passed) from = 0;
    };
    s.start();
    s.sim.runUntil(s.sim.clock + (LIGHT_MS + 300_000) * 1000, () => lines.at(-1) === "#L done");
    if (lines.at(-1) === "#L done") return { log: lines.join("\n"), bytecodesPerPass };
    const { crash } = s.sim;
    if (crash && crash.kind !== "Watchdog Tripped Error") throw new Error(`MJ Limits crashed in mj: ${crash.kind} ${crash.detail}`);
    storage = Object.fromEntries([...s.sim.storage].map(([key, value]) => [key, valueToJson(value)]));
  }
  throw new Error("MJ Limits never finished in mj");
}

const lastRun = (text: string) => text.slice(Math.max(0, text.lastIndexOf("#L launch fw=", text.lastIndexOf(" stage=0 ")))).split("\n").map((l) => l.trim());

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function lightStory(lines: string[], name: string): string {
  const asked = lines.flatMap((l) => {
    const m = new RegExp(`^#L light ${name} (on|off) (ok|refused) t=(\\d+)`).exec(l);
    return m ? [{ on: m[1] === "on", ok: m[2] === "ok", t: Number(m[3]) }] : [];
  });
  if (!asked.length) return "not run";
  asked.splice(0, asked.findLastIndex((a, i) => i > 0 && a.t < asked[i - 1]!.t));
  const told = asked.flatMap(({ on, ok, t }, i) => {
    const before = asked.slice(0, i).findLast((a) => a.on);
    if (on && !ok && before?.ok !== false) return [`refused at ${seconds(t)}`];
    if (on && ok && before?.ok === false) return [`on again at ${seconds(t)}`];
    return !on && i < asked.length - 1 ? [`off at ${seconds(t)}`] : [];
  });
  return [...told, ...(asked.some((a) => a.on && !a.ok) ? [] : [`never refused in ${seconds(asked.at(-1)!.t)}`])].join(", ");
}

function bytecodesOf({ name, sizes }: Ladder, size: number, passes: number, perPass: Map<string, number>): number {
  return (sizes === WORK_MS ? passes : size) * perPass.get(name)!;
}

function workStory(lines: string[], ladder: Ladder, perPass: Map<string, number>): string {
  const { name, sizes } = ladder;
  const tries = lines.flatMap((l) => {
    const m = new RegExp(`^#L work ${name} (\\d+) (try|ok|closed|threw)(?: ms=(\\d+) passes=(\\d+))?`).exec(l);
    return m ? [{ size: Number(m[1]), how: m[2]!, ms: Number(m[3]), passes: Number(m[4]), said: l }] : [];
  });
  const threw = tries.find((t) => t.how === "threw");
  if (threw) return threw.said.slice(3);
  const ok = tries.findLast((t) => t.how === "ok"), closed = tries.findLast((t) => t.how === "closed"), end = tries.at(-1);
  if (!end) return "not run";
  const about = (size: number, passes: number) => `about ${Math.round(bytecodesOf(ladder, size, passes, perPass) / 1000)}k bytecodes`;
  const ran = ok ? `ran ${ok.size} in ${ok.ms} ms, ${about(ok.size, ok.passes)}` : "ran none";
  if (closed) {
    const passes = !ok ? NaN : sizes === WORK_MS ? Math.min(TIMED[name]!.most, (ok.passes * closed.size) / ok.size) : ok.passes, known = ok || sizes !== WORK_MS;
    return `${ran}; closed the app at ${closed.size}${known ? `, ${about(closed.size, passes)}` : ""}`;
  }
  return `${ran}; ${end.how === "ok" && end.size === sizes.at(-1) ? "never closed the app" : `unfinished after ${end.size}`}`;
}

function howItEnded(lines: string[], crashes: AppCrash[]): string {
  const opened = lines.filter((l) => l.startsWith("#L launch")).length, last = lines.findLastIndex((l) => l.startsWith("#L launch"));
  if (!opened) return "nothing in the log: MJ Limits hasn't been opened";
  const since = lines.slice(last), startedAt = Number(/ at=(\d+)/.exec(since[0]!)?.[1] ?? NaN) * 1000;
  const crash = crashes.findLast((c) => c.file.toUpperCase() === LIMITS_LOG && Date.parse(c.time) >= startedAt);
  const tried = since.findLastIndex((l) => / try$/.test(l)), stopped = since.some((l) => l.startsWith("#L onStop")), exited = (l: string) => /^#L exit then.* onStop/.test(l);
  const during = tried >= 0 && !since.slice(tried).some((l) => /^#L work \w+ \d+ (ok|threw)/.test(l)) ? ` during '${since[tried]!.slice(8, -4)}'` : "";
  const gaveUp = lines.filter((l) => l.startsWith("#L gave up")).length;
  const start = `opened ${opened} time${opened === 1 ? "" : "s"}. The short part ${lines.some(exited) ? "finished" : "didn't finish"}${gaveUp ? `, and ${gaveUp} step${gaveUp === 1 ? " was" : "s were"} given up` : ""}`;
  const carryOn = "Open it again to carry on";
  if (crash) return `${start}. It crashed${during}: ${crash.error}, ${crash.time}. ${carryOn}`;
  if (lines.includes("#L done")) return `${start}. It got to 'done'`;
  if (since.some(exited)) return `${start} and the app closed itself, as planned. Open it again only for the plain loop and the backlight`;
  if (since.some((l) => l.startsWith("#L exit t="))) return `${start}. The log stops as the app was closing itself, so what ran after System.exit() isn't known`;
  if (stopped) return `${start}. Someone or the watch closed it early${during}, without a crash. ${carryOn}`;
  return `${start}. The log stops${during || " between steps"}, ${startedAt ? "with no crash in the watch's crash log" : "and it has no start time to match a crash with: see the crashes below"}. ${carryOn}`;
}

const isAnswer = (l: string) => /^#L (format|sort|resource|audio|motion|gave up|exit(?! t=))/.test(l);

export function limitsReport(watch: string, mj: string, bytecodesPerPass: Map<string, number>, crashes: AppCrash[] = []): string {
  const [w, m] = [lastRun(watch), lastRun(mj)];
  const sides = (name: string, story: (lines: string[]) => string) => `  ${name.padEnd(20)} watch: ${story(w)}\n${" ".repeat(23)}mj:    ${story(m)}`;
  const answers = w.filter(isAnswer), differ = [...answers.filter((l) => !m.includes(l)).map((l) => `  watch: ${l.slice(3)}`), ...m.filter((l) => isAnswer(l) && !w.includes(l)).map((l) => `  mj:    ${l.slice(3)}`)];
  const cost = (lines: string[]) => lines.find((l) => l.startsWith("#L cost"))?.slice(8) ?? "not run";
  return [
    `The run: ${howItEnded(w, crashes)}`,
    "Attention.backlight:", ...LIGHT_TESTS.map((t) => sides(t.name, (lines) => lightStory(lines, t.name))),
    "The watchdog:", ...LADDERS.map((l) => sides(l.name, (lines) => workStory(lines, l, bytecodesPerPass))),
    `Answers: ${answers.filter((l) => m.includes(l)).length} of ${answers.length} the same${differ.length ? ". The others:" : ""}`, ...differ,
    `Milliseconds for 20 calls: watch ${cost(w)}, mj ${cost(m)}`,
    ...crashes.filter((c) => c.file.toUpperCase() === LIMITS_LOG).map((c) => `Crash in the watch's log: ${c.time} ${c.error}`),
  ].join("\n");
}
