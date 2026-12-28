import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { encodePNG } from "../gfx/canvas.ts";
import { ciqHome, DEFAULT_DEVICE, requireDevice } from "../sim/profile.ts";

export type AppType = "watchapp" | "watchface" | "datafield" | "glance";

export interface NewAppOptions {
  name?: string;
  devices?: string[];
  type?: AppType;
}

export interface NewApp {
  dir: string;
  name: string;
  type: AppType;
  devices: string[];
  files: string[];
}

const MIN_API = "3.2.0";

export function className(name: string): string {
  const words = name.match(/[A-Za-z0-9]+/g) ?? [];
  const joined = words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
  if (!/^[A-Za-z]/.test(joined)) throw new Error(`"${name}" doesn't make a Monkey C class name: pass --name with a name that starts with a letter`);
  return joined;
}

function compilerJson(device: string): { launcherIcon?: { width: number; height: number }; partNumbers?: { connectIQVersion?: string }[] } {
  return JSON.parse(readFileSync(join(ciqHome(), "Devices", device, "compiler.json"), "utf8"));
}

function versionBelow(a: string, b: string): boolean {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) < (pb[i] ?? 0);
  return false;
}

function minApiLevel(devices: string[]): string {
  return devices.map((d) => compilerJson(d).partNumbers?.[0]?.connectIQVersion ?? MIN_API).reduce((low, v) => (versionBelow(v, low) ? v : low), MIN_API);
}

function launcherIcon(devices: string[]): Uint8Array {
  const size = Math.max(...devices.map((d) => compilerJson(d).launcherIcon?.width ?? 40));
  const px = new Uint32Array(size * size);
  const c = (size - 1) / 2, r = size / 2 - 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, y - c);
      if (d <= r) px[y * size + x] = d > r * 0.62 ? 0xff00aaff : d > r * 0.5 ? 0xff000000 : 0xffffaa00;
    }
  }
  return encodePNG(size, size, px, true);
}

function manifest(id: string, name: string, cls: string, devices: string[], api: string, appType: AppType): string {
  const xmlType = appType === "watchface" ? "watchface" : appType === "datafield" ? "datafield" : "watch-app";
  const perms = appType === "glance"
    ? `        <iq:permissions>\n            <iq:uses-permission id="Background"/>\n        </iq:permissions>`
    : `        <iq:permissions/>`;
  return `<?xml version="1.0"?>
<iq:manifest version="3" xmlns:iq="http://www.garmin.com/xml/connectiq">
    <iq:application id="${id}" type="${xmlType}" name="@Strings.${name}" entry="${cls}App" launcherIcon="@Drawables.LauncherIcon" minApiLevel="${api}">
        <iq:products>
${devices.map((d) => `            <iq:product id="${d}"/>`).join("\n")}
        </iq:products>
${perms}
        <iq:languages>
            <iq:language>eng</iq:language>
        </iq:languages>
        <iq:barrels/>
    </iq:application>
</iq:manifest>
`;
}

function sources(cls: string, appType: AppType): Record<string, string> {
  const diag = `(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;
`;
  if (appType === "watchface") {
    return {
      "source/Diagnostics.mc": diag,
      [`source/${cls}App.mc`]: `import Toybox.Application;
import Toybox.WatchUi;

class ${cls}App extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        return [new ${cls}View()];
    }
}
`,
      [`source/${cls}View.mc`]: `import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class ${cls}View extends WatchUi.WatchFace {
    var mSleeping as Boolean = false;

    function initialize() {
        WatchFace.initialize();
    }

    function onEnterSleep() as Void {
        mSleeping = true;
    }

    function onExitSleep() as Void {
        mSleeping = false;
    }

    function onUpdate(dc as Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var clock = System.getClockTime();
        var timeStr = clock.hour.format("%02d") + ":" + clock.min.format("%02d");
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        var shift = mSleeping ? ((clock.min % 5) - 2) * 10 : 0;
        dc.setColor(mSleeping ? Graphics.COLOR_LT_GRAY : Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2 + shift, h / 2, Graphics.FONT_NUMBER_HOT, timeStr, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        if (DIAGNOSTICS) {
            System.println((mSleeping ? "sleep " : "awake ") + timeStr);
        }
    }
}
`,
    };
  }
  if (appType === "datafield") {
    return {
      "source/Diagnostics.mc": diag,
      [`source/${cls}App.mc`]: `import Toybox.Application;
import Toybox.WatchUi;

class ${cls}App extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        return [new ${cls}View()];
    }
}
`,
      [`source/${cls}View.mc`]: `import Toybox.Activity;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

const VALUE_FONTS = [Graphics.FONT_NUMBER_HOT, Graphics.FONT_NUMBER_MEDIUM, Graphics.FONT_NUMBER_MILD, Graphics.FONT_SMALL, Graphics.FONT_XTINY] as Array<Graphics.FontDefinition>;

class ${cls}View extends WatchUi.DataField {
    var mSpeed as Float = 0.0f;
    var mDistance as Float = 0.0f;
    var mLaps as Number = 0;

    function initialize() {
        DataField.initialize();
    }

    function onTimerLap() as Void {
        mLaps += 1;
    }

    function compute(info as Activity.Info) as Void {
        if (info.currentSpeed != null) {
            mSpeed = info.currentSpeed as Float;
        }
        if (info.elapsedDistance != null) {
            mDistance = info.elapsedDistance as Float;
        }
        if (DIAGNOSTICS) {
            System.println("speed=" + mSpeed.format("%.2f") + " dist=" + mDistance.format("%.1f"));
        }
    }

    function onUpdate(dc as Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var bg = getBackgroundColor();
        var fg = bg == Graphics.COLOR_WHITE ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        dc.setColor(fg, bg);
        dc.clear();
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        var km = (mDistance / 1000.0f).format("%.2f");
        var labelHeight = dc.getFontHeight(Graphics.FONT_XTINY);
        var i = 0;
        while (i < VALUE_FONTS.size() - 1 && (dc.getTextWidthInPixels(km, VALUE_FONTS[i]) > w * 0.8 || labelHeight + dc.getFontHeight(VALUE_FONTS[i]) > h * 0.9)) {
            i++;
        }
        var top = (h - labelHeight - dc.getFontHeight(VALUE_FONTS[i])) / 2;
        dc.drawText(w / 2, top, Graphics.FONT_XTINY, "DISTANCE km", Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(w / 2, top + labelHeight, VALUE_FONTS[i], km, Graphics.TEXT_JUSTIFY_CENTER);
    }
}
`,
    };
  }
  if (appType === "glance") {
    return {
      "source/Diagnostics.mc": diag,
      [`source/${cls}App.mc`]: `import Toybox.Application;
import Toybox.Background;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
import Toybox.WatchUi;

(:background, :glance)
class ${cls}App extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        Background.registerForTemporalEvent(new Time.Duration(5 * 60));
        return [new ${cls}View()];
    }

    (:glance)
    function getGlanceView() as [WatchUi.GlanceView] or [WatchUi.GlanceView, WatchUi.GlanceViewDelegate] or Null {
        return [new ${cls}GlanceView()];
    }

    (:background)
    function getServiceDelegate() as [System.ServiceDelegate] {
        return [new ${cls}ServiceDelegate()];
    }
}

(:background)
class ${cls}ServiceDelegate extends System.ServiceDelegate {
    function initialize() {
        ServiceDelegate.initialize();
    }

    function onTemporalEvent() as Void {
        var n = Application.Storage.getValue("runs");
        var next = (n instanceof Number) ? n + 1 : 1;
        Application.Storage.setValue("runs", next);
        Background.exit(next);
    }
}
`,
      [`source/${cls}View.mc`]: `import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class ${cls}View extends WatchUi.View {
    var mRuns as Number = 0;

    function initialize() {
        View.initialize();
    }

    function onShow() as Void {
        var n = Application.Storage.getValue("runs");
        mRuns = (n instanceof Number) ? n : 0;
    }

    function onUpdate(dc as Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h / 2, Graphics.FONT_MEDIUM, "Runs: " + mRuns, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        if (DIAGNOSTICS) {
            System.println("view runs " + mRuns);
        }
    }
}

(:glance)
class ${cls}GlanceView extends WatchUi.GlanceView {
    var mRuns as Number = 0;

    function initialize() {
        GlanceView.initialize();
    }

    function onShow() as Void {
        var n = Application.Storage.getValue("runs");
        mRuns = (n instanceof Number) ? n : 0;
    }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(0, dc.getHeight() / 2, Graphics.FONT_GLANCE, "${cls}: " + mRuns, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}
`,
    };
  }
  return {
    [`source/${cls}App.mc`]: `import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

class ${cls}App extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new ${cls}View();
        return [view, new ${cls}Delegate(view)];
    }
}
`,
    "source/Diagnostics.mc": diag,
    [`source/${cls}View.mc`]: `import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class ${cls}View extends WatchUi.View {
    var mPresses as Number = 0;

    function initialize() {
        View.initialize();
    }

    function press() as Void {
        mPresses += 1;
        if (DIAGNOSTICS) {
            System.println("press " + mPresses);
        }
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_ORANGE, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(w / 2, h / 2, w / 6 + (mPresses % 5) * w / 30);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 3 / 4, Graphics.FONT_MEDIUM, mPresses.toString(), Graphics.TEXT_JUSTIFY_CENTER);
    }
}
`,
    [`source/${cls}Delegate.mc`]: `import Toybox.Lang;
import Toybox.WatchUi;

class ${cls}Delegate extends WatchUi.BehaviorDelegate {
    var mView as ${cls}View;

    function initialize(view as ${cls}View) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onSelect() as Boolean {
        mView.press();
        return true;
    }
}
`,
  };
}

function perfScenario(appType: AppType) {
  if (appType === "watchface") return { name: "minute", script: "wait 1s", measure: "wait 1m" };
  if (appType === "datafield") return { name: "run", script: "timer start; state speed 3.5", measure: "wait 5s" };
  if (appType === "glance") return { name: "open", script: "wait 500ms", measure: "wait 1s" };
  return { name: "press", script: "wait 1s", measure: "press enter; wait 300ms" };
}

export function nextRunCommand(cls: string, appType: AppType): { run: string; perf: string } {
  if (appType === "watchface") {
    return {
      run: `mj run . --state 'time=2026-12-20T10:09' "wait 1s; shot out/awake.png; sleep; burnin 5m; shot out/sleep.png"`,
      perf: `mj build . --release && mj perf bin/release/${cls}.prg "wait 2m" --budget 33.3`,
    };
  }
  if (appType === "datafield") {
    return {
      run: `mj run . "timer start; state speed 3.5; wait 10s; shot out/field.png; expect view.mDistance > 30"`,
      perf: `mj build . --release && mj perf bin/release/${cls}.prg "timer start; state speed 3.5; wait 5s" --budget 33.3`,
    };
  }
  if (appType === "glance") {
    return {
      run: `mj run . "wait 1s; background; glance out/glance.png; open 1s; expect view.mRuns == 1"`,
      perf: `mj build . --release && mj perf bin/release/${cls}.prg "wait 1s" --budget 33.3`,
    };
  }
  return {
    run: `mj run . "wait 1s; press enter; wait 500ms; shot out/after.png; expect view.mPresses == 1"`,
    perf: `mj build . --release && mj perf bin/release/${cls}.prg "wait 1s; press enter; wait 1s" --budget 33.3`,
  };
}

interface AgentsPage { cls: string; type: string; prg: string; splitRelease: boolean; diagnostics: boolean; run: string; perf: string; perfSuite: boolean }

export function agentsMd({ cls, type, prg, splitRelease, diagnostics, run, perf, perfSuite }: AgentsPage): string {
  return `# ${cls}

A Garmin Connect IQ ${type}, built and checked with mj (monkeyjump), a headless watch simulator. Before changing it, read the monkeyjump skill: \`skills/monkeyjump/SKILL.md\` in the folder \`mj version\` prints (if \`mj\` isn't installed yet, see https://github.com/sbrown345/monkeyjump).

- Before you say a change works, run \`mj check\`: it builds, lints, runs and tests the app in a few seconds. Try an idea with \`mj eval '<Monkey C>'\`, which prints the answer and its watch time.
- Look things up instead of guessing: \`mj docs Dc.drawText\` or \`mj docs partial update\` answers from Garmin's docs, mj's findings and the Markdown notes here. Write what you learn about the watch as a bullet that names the API in backticks, and it turns up there too.
- Debug build: \`mj build .\`. Release build: \`mj build . --release\` (${splitRelease ? "uses \`release.jungle\`, " : ""}writes \`${prg}\`).
- Run and look: \`${run}\`.
- Time it: \`${perf}\`.${perfSuite ? " Keep a gain with \`mj perf-suite perf.json --write\`." : ""}
${diagnostics ? "- Diagnostics (\`println\`, counters) go inside \`if (DIAGNOSTICS)\`, which the release build compiles out.\n" : ""}- mj is code that can be corrected. If the app crashes, looks different or runs slower on the watch than in mj, that is a bug in mj: follow "When the watch and mj differ" in the skill's \`watch.md\` before you work round it here.
`;
}

export function requireEmpty(dir: string) {
  if (existsSync(dir) && readdirSync(dir).length) throw new Error(`${dir} isn't empty: mj new makes a new app in an empty or missing folder`);
}

export function newApp(target: string, o: NewAppOptions = {}): NewApp {
  const dir = resolve(target);
  requireEmpty(dir);
  const rawType = o.type ?? "watchapp";
  const appType: AppType = (rawType as string) === "watch-app" ? "watchapp" : rawType;
  if (!["watchapp", "watchface", "datafield", "glance"].includes(appType)) {
    throw new Error(`--type takes watchapp, watchface, datafield or glance (got ${rawType})`);
  }
  const devices = o.devices?.length ? o.devices : [DEFAULT_DEVICE];
  for (const d of devices) requireDevice(d);
  const cls = className(o.name ?? basename(dir));
  const api = minApiLevel(devices);
  const appId = () => randomBytes(16).toString("hex");
  const files: Record<string, string | Uint8Array> = {
    "manifest.xml": manifest(appId(), "AppName", cls, devices, api, appType),
    "manifest-debug.xml": manifest(appId(), "AppNameDebug", cls, devices, api, appType),
    "monkey.jungle": "project.manifest = manifest-debug.xml\n",
    "release.jungle": "project.manifest = manifest.xml\n",
    "resources/strings/strings.xml": `<strings>\n    <string id="AppName">${cls}</string>\n    <string id="AppNameDebug">${cls} Debug</string>\n</strings>\n`,
    "resources/drawables/drawables.xml": `<drawables>\n    <bitmap id="LauncherIcon" filename="launcher_icon.png"/>\n</drawables>\n`,
    "resources/drawables/launcher_icon.png": launcherIcon(devices),
    ...sources(cls, appType),
    "perf.json": `${JSON.stringify({ prg: `bin/release/${cls}.prg`, baselines: "perf", scenarios: [perfScenario(appType)] }, null, 2)}\n`,
    ".gitignore": "bin/\nout/\n",
    "AGENTS.md": agentsMd({ cls, type: appType, prg: `bin/release/${cls}.prg`, splitRelease: true, diagnostics: true, perfSuite: true, ...nextRunCommand(cls, appType) }),
    "CLAUDE.md": "@AGENTS.md\n",
  };
  for (const [path, content] of Object.entries(files)) {
    const file = join(dir, path);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, content);
  }
  return { dir, name: cls, type: appType, devices, files: Object.keys(files).map((f) => relative(process.cwd(), join(dir, f)) || f) };
}
