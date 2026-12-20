import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { buildCold } from "../build/build.ts";
import { join } from "node:path";
import { apiHas, loadApi } from "../api/apimir.ts";
import { manifest, ROOT } from "../probe/gen.ts";
import { DEFAULT_DEVICE, loadProfile } from "../sim/profile.ts";
import { encodeWav } from "../sim/sound.ts";

// MJ Size: how big a PRG does the fenix 9 Pro install, launch and run, and
// does extended code or resources set the limit? One app per size and kind.
export const SIZE_DIR = join(ROOT, "out", "lab", "size-apps");
export const SIZE_KINDS = ["code", "res", "mix"] as const;
export type SizeKind = (typeof SIZE_KINDS)[number];
// 12 MB of extended code (1.4 million lines) runs Garmin's compiler out of a
// 16 GB heap, all a 16 GB Mac can give it: bigger sizes mix 11 MB of code with
// resources.
const MIX_CODE_MB = 11;
export const SIZE_APPS: { kind: SizeKind; mb: number }[] = [
  ...[4, 8, MIX_CODE_MB].map((mb) => ({ kind: "code" as const, mb })),
  ...[4, 8, 12, 16, 20, 24].map((mb) => ({ kind: "res" as const, mb })),
  ...[16, 20, 24].map((mb) => ({ kind: "mix" as const, mb })),
];
const codeMb = (kind: SizeKind, mb: number) => (kind === "code" ? mb : kind === "mix" ? MIX_CODE_MB : 0);
const resMb = (kind: SizeKind, mb: number) => (kind === "res" ? mb : kind === "mix" ? mb - MIX_CODE_MB : 0);
const KIND_LETTER: Record<SizeKind, string> = { code: "C", res: "R", mix: "M" };
const KIND_ID: Record<SizeKind, string> = { code: "c0de", res: "5e50", mix: "3c1d" };

const MB = 1024 * 1024;
const PART = 1000;
// Release PRGs with no resources: 3,143,916 bytes with 350 parts (1,000 array
// stores each), 7,354,604 with 821: 8,940 bytes a part on top of about 15 KB.
const BYTES_PER_PART = 8940;
const CODE_BASE_BYTES = 15_000;
const RES_FILE_BYTES = 1 * MB;
const RES_RATE = 22050;

export const sizeAppName = (kind: SizeKind, mb: number) => `MJSize${KIND_LETTER[kind]}${String(mb).padStart(2, "0")}`;

// Distinct app ids so every size installs beside the others.
const appId = (kind: SizeKind, mb: number) => `5a17e0c0${KIND_ID[kind]}4b1d8e2f${String(mb).padStart(4, "0")}a6c3d9e1`;

const value = (part: number, i: number) => ((part * PART + i) * 7919) % 30000;

function partSource(k: number): string {
  const rows = Array.from({ length: PART }, (_, i) => `    a[${i}] = ${value(k, i)};`).join("\n");
  return `(:extendedCode)\nfunction ext${k}() as Array<Number> {\n    var a = new [${PART}];\n${rows}\n    return a;\n}\n`;
}

function noise(bytes: number, seed: number): Float32Array {
  let x = seed;
  return Float32Array.from({ length: Math.floor((bytes - 44) / 2) }, () => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return ((x / 2 ** 32) * 2 - 1) * 0.05;
  });
}

export function writeSizeApp(kind: SizeKind, mb: number, device: string = DEFAULT_DEVICE): string {
  const name = sizeAppName(kind, mb);
  const dir = join(SIZE_DIR, name);
  for (const d of ["source", "resources/strings", "resources/drawables", "resources/audio"]) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\n");
  writeFileSync(join(dir, "manifest.xml"), manifest(appId(kind, mb), "SizeApp", [], device).replace(/minApiLevel="[\d.]+"/, 'minApiLevel="5.1.0"'));
  writeFileSync(join(dir, "resources", "strings", "strings.xml"), `<strings>\n    <string id="AppName">MJ Size ${kind} ${mb} MB</string>\n</strings>\n`);
  copyFileSync(join(ROOT, "lab", "hold", "resources", "drawables", "icon.png"), join(dir, "resources", "drawables", "icon.png"));
  writeFileSync(join(dir, "resources", "drawables", "drawables.xml"), `<drawables>\n    <bitmap id="LauncherIcon" filename="icon.png" automaticPalette="false"/>\n</drawables>\n`);
  const parts = codeMb(kind, mb) ? Math.ceil((codeMb(kind, mb) * MB - CODE_BASE_BYTES) / BYTES_PER_PART) : 0;
  const files = Math.ceil((resMb(kind, mb) * MB) / RES_FILE_BYTES);
  for (let i = 0; i < files; i++) {
    const f = join(dir, "resources", "audio", `r${i}.wav`);
    if (!existsSync(f)) writeFileSync(f, encodeWav(noise(RES_FILE_BYTES, i + 1), RES_RATE));
  }
  const audioXml = join(dir, "resources", "audio", "audio.xml");
  if (files) writeFileSync(audioXml, `<resources>\n    <audios>\n${Array.from({ length: files }, (_, i) => `        <audio id="R${i}" filename="r${i}.wav"/>`).join("\n")}\n    </audios>\n</resources>\n`);
  else rmSync(audioXml, { force: true });
  const mid = Math.floor(parts / 2), last = parts - 1;
  const rMid = Math.floor(files / 2), rLast = files - 1;
  const steps = [
    ...(parts ? [["first", "ext0()"], ["last", `ext${last}()`], ["middle", `ext${mid}()`], ["lastAgain", `ext${last}()`], ["firstAgain", "ext0()"]] : []),
    ...(files ? [["resFirst", "Application.loadResource(Rez.Audios.R0)"], ["resLast", `Application.loadResource(Rez.Audios.R${rLast})`], ["resMiddle", `Application.loadResource(Rez.Audios.R${rMid})`]] : []),
  ];
  const dispatch = steps.map(([, call], i) => `${i ? " else " : ""}if (i == ${i}) { mHold = ${call}; }`).join("");
  writeIfChanged(join(dir, "source", "Size.mc"), `// GENERATED by src/lab/size.ts. Do not edit.
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

const STEPS = [${steps.map(([n]) => `"${n}"`).join(", ")}];

${Array.from({ length: parts }, (_, k) => partSource(k)).join("\n")}
var gInitT = 0;

class SizeApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
        gInitT = System.getTimer();
        var s = System.getDeviceSettings();
        System.println("#Z init t=" + gInitT + " kind=${kind} mb=${mb} parts=${parts} files=${files} fw " + s.firmwareVersion);
    }
    function onStart(state) {
        var st = System.getSystemStats();
        System.println("#Z start t=" + System.getTimer() + " used=" + st.usedMemory + " free=" + st.freeMemory + " total=" + st.totalMemory);
    }
    function getInitialView() { return [new SizeView(), new WatchUi.BehaviorDelegate()]; }
}

class SizeView extends WatchUi.View {
    var mI = 0;
    var mFirst = true;
    var mDone = false;
    var mTimer = null;
    var mHold = null;
    var mMsg = "";

    function initialize() { View.initialize(); }

    function onShow() as Void {
        if (mTimer != null) { return; }
        mTimer = new Timer.Timer();
        mTimer.start(method(:step), 500, true);
    }

    function step() as Void {
        if (mDone) { return; }
        var i = mI;
        var u0 = System.getSystemStats().usedMemory;
        var t0 = System.getTimer();
        try {
            ${dispatch}
            mMsg = STEPS[i] + " " + (System.getTimer() - t0) + " ms";
            System.println("#Z call " + STEPS[i] + " ms=" + (System.getTimer() - t0) + " heap=" + (System.getSystemStats().usedMemory - u0));
        } catch (e) {
            mMsg = STEPS[i] + " failed";
            System.println("#Z call " + STEPS[i] + " error " + e.getErrorMessage());
        }
        mHold = null;
        mI++;
        if (mI >= STEPS.size()) {
            mDone = true;
            var st = System.getSystemStats();
            System.println("#Z done t=" + System.getTimer() + " used=" + st.usedMemory);
        }
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        if (mFirst) {
            mFirst = false;
            System.println("#Z firstUpdate t=" + System.getTimer() + " sinceInit=" + (System.getTimer() - gInitT));
        }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var cx = dc.getWidth() / 2;
        var h = dc.getHeight();
        dc.drawText(cx, h * 3 / 10, Graphics.FONT_SMALL, "MJ Size ${kind} ${mb} MB", Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(cx, h / 2, Graphics.FONT_SMALL, mDone ? "done: BACK" : mMsg, Graphics.TEXT_JUSTIFY_CENTER);
    }
}
`);
  return dir;
}

function writeIfChanged(path: string, text: string) {
  if (!existsSync(path) || readFileSync(path, "utf8") !== text) writeFileSync(path, text);
}

// Builds every size (cold, with a big JVM heap: 12 MB of code needs it) and
// skips those whose PRG is newer than their source.
export function buildSizeApps(device: string, log: (s: string) => void = console.log): { kind: SizeKind; mb: number; prg: string }[] {
  const hasAudio = apiHas(loadApi(), "Toybox", "Audio", loadProfile(device).ciqVersion);
  const out: { kind: SizeKind; mb: number; prg: string }[] = [];
  for (const { kind, mb } of SIZE_APPS) {
      if (!hasAudio && kind !== "code") continue;
      const dir = writeSizeApp(kind, mb, device);
      const prg = join(dir, "bin", `${sizeAppName(kind, mb)}.prg`);
      const builtFor = existsSync(prg + ".device") ? readFileSync(prg + ".device", "utf8").trim() : "";
      if (!existsSync(prg) || builtFor !== device || statSync(prg).mtimeMs < statSync(join(dir, "source", "Size.mc")).mtimeMs) {
        const r = buildCold(dir, { device, out: prg, release: true, javaHeap: "16g" });
        if (!r.ok) throw new Error(`${sizeAppName(kind, mb)} did not compile: ${r.errors.map((e) => e.message).join("; ") || r.raw.slice(-2000)}`);
        writeFileSync(prg + ".device", device + "\n");
      }
      log(`${sizeAppName(kind, mb)}: ${(statSync(prg).size / 2 ** 20).toFixed(1)} MB`);
      out.push({ kind, mb, prg });
  }
  return out;
}

export const sizeLogName = (kind: SizeKind, mb: number) => sizeAppName(kind, mb).toUpperCase();

export function readSizeLog(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of text.split("\n")) {
    const m = /^#Z (\S+)(?: (\S+))? (.*)$/.exec(l.trim());
    if (m) out[m[1] === "call" ? `call ${m[2]}` : m[1]!] = m[1] === "call" ? m[3]! : `${m[2] ?? ""} ${m[3]}`.trim();
  }
  return out;
}

export function readPrgBytes(prg: string): number {
  return existsSync(prg) ? readFileSync(prg).length : 0;
}
