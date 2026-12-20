import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { encodePNG } from "../gfx/canvas.ts";
import { ciqHome, DEFAULT_DEVICE, requireDevice } from "../sim/profile.ts";

export interface NewAppOptions {
  name?: string;
  devices?: string[];
}

export interface NewApp {
  dir: string;
  name: string;
  devices: string[];
  files: string[];
}

const MIN_API = "3.2.0";

function className(name: string): string {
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

function manifest(id: string, name: string, cls: string, devices: string[], api: string): string {
  return `<?xml version="1.0"?>
<iq:manifest version="3" xmlns:iq="http://www.garmin.com/xml/connectiq">
    <iq:application id="${id}" type="watch-app" name="@Strings.${name}" entry="${cls}App" launcherIcon="@Drawables.LauncherIcon" minApiLevel="${api}">
        <iq:products>
${devices.map((d) => `            <iq:product id="${d}"/>`).join("\n")}
        </iq:products>
        <iq:permissions/>
        <iq:languages>
            <iq:language>eng</iq:language>
        </iq:languages>
        <iq:barrels/>
    </iq:application>
</iq:manifest>
`;
}

function sources(cls: string): Record<string, string> {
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
    "source/Diagnostics.mc": `(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;
`,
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

function agentsMd(cls: string): string {
  return `# ${cls}

A Garmin Connect IQ watch app, built and checked with mj (monkeyjump), a headless watch simulator. Before changing it, read the monkeyjump skill: \`skills/monkeyjump/SKILL.md\` in the folder \`mj version\` prints.

- Debug build: \`mj build .\`. Release build: \`mj build . --release\` (uses \`release.jungle\`, writes \`bin/release/${cls}.prg\`).
- Run and look: \`mj run . "wait 1s; press enter; wait 500ms; shot out/after.png; expect view.mPresses == 1"\`.
- Time it: \`mj perf bin/release/${cls}.prg "wait 1s; press enter; wait 1s" --budget 33.3\`. Keep a gain with \`mj perf-suite perf.json --write\`.
- Diagnostics (\`println\`, counters) go inside \`if (DIAGNOSTICS)\`, which the release build compiles out.
`;
}

export function newApp(target: string, o: NewAppOptions = {}): NewApp {
  const dir = resolve(target);
  if (existsSync(dir) && readdirSync(dir).length) throw new Error(`${dir} isn't empty: mj new makes a new app in an empty or missing folder`);
  const devices = o.devices?.length ? o.devices : [DEFAULT_DEVICE];
  for (const d of devices) requireDevice(d);
  const cls = className(o.name ?? basename(dir));
  const api = minApiLevel(devices);
  const appId = () => randomBytes(16).toString("hex");
  const files: Record<string, string | Uint8Array> = {
    "manifest.xml": manifest(appId(), "AppName", cls, devices, api),
    "manifest-debug.xml": manifest(appId(), "AppNameDebug", cls, devices, api),
    "monkey.jungle": "project.manifest = manifest-debug.xml\n",
    "release.jungle": "project.manifest = manifest.xml\n",
    "resources/strings/strings.xml": `<strings>\n    <string id="AppName">${cls}</string>\n    <string id="AppNameDebug">${cls} Debug</string>\n</strings>\n`,
    "resources/drawables/drawables.xml": `<drawables>\n    <bitmap id="LauncherIcon" filename="launcher_icon.png"/>\n</drawables>\n`,
    "resources/drawables/launcher_icon.png": launcherIcon(devices),
    ...sources(cls),
    "perf.json": `${JSON.stringify({ prg: `bin/release/${cls}.prg`, baselines: "perf", scenarios: [{ name: "press", script: "wait 1s", measure: "press enter; wait 300ms" }] }, null, 2)}\n`,
    ".gitignore": "bin/\nout/\n",
    "AGENTS.md": agentsMd(cls),
    "CLAUDE.md": "@AGENTS.md\n",
  };
  for (const [path, content] of Object.entries(files)) {
    const file = join(dir, path);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, content);
  }
  return { dir, name: cls, devices, files: Object.keys(files).map((f) => relative(process.cwd(), join(dir, f)) || f) };
}
