import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { loadApi, loadApiComments } from "../src/api/apimir.ts";
import { costsOf, readable } from "../src/api/docs.ts";
import { errorHint } from "../src/api/hints.ts";
import { guideNotes, markdownNotes, notesAbout, pagesForOtherWatches, searchNotes } from "../src/api/notes.ts";
import { compiledFiles } from "../src/build/slow.ts";
import { DEFAULT_DEVICE, loadProfile } from "../src/sim/profile.ts";

const CLI = join(import.meta.dir, "..", "src", "cli.ts");
function docs(args: string[], cwd = process.cwd()) {
  const r = Bun.spawnSync(["bun", CLI, "docs", ...args], { cwd });
  return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
}

test("an API's page has Garmin's text, the watch's cost and mj's findings", () => {
  const { code, out } = docs(["Dc.drawBitmap2"]);
  expect(code).toBe(0);
  expect(out).toContain("Draw bitmap with the given options");
  expect(out).toMatch(/Dc\.drawBitmap2 +[\d.]+ .* watch /);
  expect(out).toMatch(/refuses paletted resources[\s\S]*\[mj\] \S+\.md:\d+/);
  expect(out).not.toContain("Toybox::");
}, 30_000);

test("Garmin's example code stays whole, and a fully named cost key is found", () => {
  expect(docs(["Gregorian.moment"]).out).toMatch(/Gregorian\.\w+\(\{ ?:/);
  expect(docs(["Math.Filter.apply"]).out).toContain("Cost in µs");
}, 30_000);

test("an API only mj lacks isn't called missing from the watch", () => {
  const { out } = docs(["Media.getCachedContentObj"]);
  expect(out).toContain("in mj: not simulated");
  expect(out).not.toContain("NOT AVAILABLE");
}, 30_000);

test("a shared name lists its classes, an inherited member resolves, and other words search", () => {
  expect(docs(["getInfo"]).out).toMatch(/Position\.getInfo[\s\S]*Sensor\.getInfo/);
  expect(docs(["Menu2.onShow"]).out).toContain("This is called when the View is brought into the foreground");
  const search = docs(["partial", "update"]).out;
  expect(search).toContain("WatchUi.WatchFace.onPartialUpdate");
  expect(search).toContain("mj docs Connect_IQ_FAQ/How_Do_I_Get_My_Watch_Face_to_Update_Every_Second");
}, 30_000);

test("a guide section prints whole, a wrong one names the right ones, and no match exits 2", () => {
  expect(docs(["Core_Topics/Glances#best-practices"]).out).toContain("## Glances › Best Practices");
  const wrong = docs(["Core_Topics/Glances#nope"]);
  expect(wrong.code).toBe(1);
  expect(wrong.err).toContain("#best-practices");
  expect(docs(["zyzzyx", "qwortle"]).code).toBe(2);
}, 30_000);

test("an app's own notes turn up, and a stale copy of mj's pages doesn't", () => {
  const app = mkdtempSync(join(tmpdir(), "mj-docs-"));
  try {
    mkdirSync(join(app, ".git"));
    mkdirSync(join(app, "docs"));
    writeFileSync(join(app, "NOTES.md"), "# Notes\n\n- **`Dc.fillCircle` wobbles on Tuesdays.**\n");
    writeFileSync(join(app, "docs", "accuracy.md"), "# Accuracy and measurements\n\n- `Dc.fillCircle` stale copy\n");
    writeFileSync(join(app, "docs", "web.md"), "# Our website\n\n- `Dc.fillCircle` draws the logo\n");
    const { out } = docs(["Dc.fillCircle", "--full"], app);
    expect(out).toContain("[this repo] docs/web.md:3");
    expect(out).toContain("[this repo] NOTES.md:3");
    expect(out).not.toContain("stale copy");
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
}, 30_000);

const page = `# Page

## Text (firmware 7.22)

- \`Dc.drawText\` was slow.
- **\`Dc.drawText\` is fast** on firmware 8.26.
- \`Timer.start\` is unrelated.

| Call | Cost |
| --- | --- |
| \`drawText\` | 5 ms |
`;

test("notes keep their line and heading, and the newest firmware leads", () => {
  const notes = markdownNotes("mj", "docs/x.md", page);
  expect(notes.map((n) => n.line)).toEqual([5, 6, 7, 11]);
  expect(notes[3]).toMatchObject({ heading: "Text (firmware 7.22)", text: "`drawText`; Cost: 5 ms" });
  expect(notesAbout(notes, "Dc", "drawText", false, "8.26").map((n) => n.line)).toEqual([6, 5, 11]);
  expect(notesAbout(notes, "Session", "start", true)).toEqual([]);
});

test("a search needs every word and prefers them side by side", () => {
  const notes = markdownNotes("mj", "x.md", "- pool for graphics and swimming\n- the graphics pool is full\n- graphics only\n");
  expect(searchNotes(notes, "graphics pool").map((n) => n.line)).toEqual([2, 1]);
});

test("a guide splits into its sections as plain text", () => {
  const html = `<main><article><h1>Bits &amp; Bobs</h1><p>Intro</p><article class="t" id="how"><h2>How</h2><ul><li>One</li><li>Two</li></ul></article></article></main>`;
  expect(guideNotes("Core/Bits", html)).toMatchObject([{ heading: "Bits & Bobs", text: "Intro" }, { heading: "Bits & Bobs › How", anchor: "how", text: "- One\n- Two" }]);
});

test("a compiler error points at the call that was meant", () => {
  expect(errorHint("Undefined symbol ':drawBitmapScaled' detected.")).toContain("Graphics.Dc.drawScaledBitmap");
  expect(errorHint("Undefined symbol ':drawText' detected.")).toContain("the SDK has drawText in Graphics.Dc:");
  expect(errorHint("Undefined symbol ':mZorblax' detected.")).toBeUndefined();
  expect(errorHint("Trying to call function '$.Toybox.Graphics.Dc.drawText' with wrong number of arguments.")).toMatch(/drawText\(x as .*mj docs Graphics\.Dc\.drawText/);
  expect(errorHint("Something else")).toBeUndefined();
});

test("compiler errors get the hint for what went wrong", () => {
  const hint = (message: string, line = "", ...appNames: string[]) => errorHint(message, { line, appNames });
  const onSelf = "Cannot find symbol ':drawText' on type 'self'.";
  expect(hint(onSelf, "drawText(1, 2);")).toContain("the SDK has drawText in Graphics.Dc:");
  expect(hint("Cannot find symbol ':width' on type 'self'.", "dc.drawLine(0, 0, width, 5);")).toBeUndefined();
  expect(hint("Trying to call function '$.Toybox.Attention.VibeProfile.initialize' with the wrong number of arguments.")).toContain("dutyCycleVal");
  expect(hint("Cannot override '$.Toybox.WatchUi.View.onUpdate' with a different number of parameters.")).toContain("onUpdate(dc as Graphics.Dc)");
  expect(hint("Permission 'Positioning' required for '$.Toybox.Position.getInfo'.")).toContain('<iq:uses-permission id="Positioning"/>');
  expect(hint("Cannot resolve type 'Dc'.")).toBe("add import Toybox.Graphics;");
  expect(hint("Cannot resolve type 'Timer.Timer'.")).toBe("add import Toybox.Timer;");
  expect(hint("Cannot resolve type 'Nubmer'.")).toContain("Lang.Number");
  expect(hint("Cannot resolve type 'Grapihcs.Dc'.")).toBe("the SDK's type is Graphics.Dc");
  expect(hint("Cannot resolve type 'Graphics.FontDefinitoin'.")).toContain("Graphics.FontDefinition");
  expect(hint("Undefined symbol ':Nope' detected.", "loadResource(Rez.Strings.Nope);")).toContain("defines Rez.Strings.Nope");
  expect(hint("mismatched input 'as' expecting {'.', ';'}", "import Toybox.Communications as C;")).toContain("using Toybox.Communications as C;");
});

test("a misspelt name points at the app's own first, and an app's new name at nothing", () => {
  const undefinedName = (name: string, line: string, ...appNames: string[]) => errorHint(`Undefined symbol ':${name}' detected.`, { line, appNames });
  expect(undefinedName("pres", "pres();", "press")).toBe("your app has press");
  expect(undefinedName("mPreses", "mPreses = 1;", "mPresses")).toBe("your app has mPresses");
  expect(undefinedName("strat", "timer.strat(1);")).toContain("nearest are start");
  for (const name of ["drawScore", "updateTimer", "startGame", "mPosition"]) expect(undefinedName(name, `${name}();`), name).toBeUndefined();
});

test("a real failed build carries the hint", () => {
  const app = mkdtempSync(join(tmpdir(), "mj-hint-"));
  try {
    Bun.spawnSync(["bun", CLI, "new", app, "--name", "Hint"]);
    const view = [...new Bun.Glob("source/*View.mc").scanSync(app)][0]!, file = join(app, view);
    writeFileSync(file, readFileSync(file, "utf8").replace("dc.clear();", "dc.clear(); mPreses = 1;"));
    const r = Bun.spawnSync(["bun", CLI, "build", app]), out = `${r.stdout}${r.stderr}`;
    expect(out).toContain("your app has mPresses");
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
}, 120_000);

test("no page shows leftover markup", () => {
  const left = [...loadApiComments()].filter(([, comment]) => /^ *@\w|&[lg]t;|\{Toybox[.:]/m.test(readable(comment).split("\n").filter((l) => !l.startsWith("    ")).join("\n"))).map(([path]) => path);
  expect(left).toEqual([]);
});

const INTERNAL_COSTS = /^(op|Gpu|drag|touch|Dc\.(aa|bufferTarget|bitmapSource|bitmapRef|clipDiscard))\b|^(bytecode|nativeCall|framePresent|frameMin|musicPlaying)$/;
test("every cost is on some API's page", () => {
  const api = loadApi(), costs = loadProfile(DEFAULT_DEVICE).costs, shown = new Set<string>();
  for (const [scope, members] of Object.entries(api.scopes)) for (const name of Object.keys(members)) for (const c of costsOf(costs, `${scope}.${name}`, `${scope}.${name}`)) shown.add(c.name);
  expect(Object.keys(costs).filter((name) => !shown.has(name) && !INTERNAL_COSTS.test(name))).toEqual([]);
}, 60_000);

test("a finding about another watch never leads", () => {
  const { out } = docs(["Dc.drawScaledBitmap"]);
  const others = pagesForOtherWatches(DEFAULT_DEVICE), first = /\[mj\] (\S+):\d+/.exec(out)?.[1];
  expect(others.length).toBeGreaterThan(0);
  expect(first).toBeDefined();
  expect(others.filter((page) => first!.endsWith(page))).toEqual([]);
}, 30_000);

test("Garmin's refusals come from the fixtures, and types have a page", () => {
  expect(docs(["Dc.setPenWidth"]).out).toMatch(/refuses\n- .*setPenWidth\(0\)` ends the app/);
  expect(docs(["Math.mode"]).out).toContain("throws InvalidValueException: At least one element required");
  expect(docs(["Storage.ValueType"]).out).toContain("type ValueType as Lang.Number or");
  expect(docs(["User_Experience_Guidelines/"]).out).toContain("mj docs User_Experience_Guidelines/Watch_Faces");
}, 30_000);

test("a refusal belongs to the call that was refused", () => {
  const refused = (api: string) => /simulator refuses\n([\s\S]*?)(?:\n\n|$)/.exec(docs([api, "--full"]).out)?.[1] ?? "";
  expect(refused("Sensor.unregisterSensorDataListener")).toBe("");
  expect(refused("WatchUi.Drawable")).not.toContain("animate");
  expect(refused("Graphics.createBufferedBitmap")).not.toContain("setPalette");
  expect(refused("Sensor.registerSensorDataListener")).toContain("Missing :sampleRate");
  expect(refused("Menu2.setTheme")).toContain("Invalid value for theme");
  expect(refused("Dc.drawText")).toContain("throws UnexpectedTypeException: Expected Number/Resource");
}, 30_000);

test("a cost is on its own API's page", () => {
  const costs = loadProfile(DEFAULT_DEVICE).costs, on = (path: string) => costsOf(costs, `Toybox.${path}`, `Toybox.${path}`).map((c) => c.name);
  expect(on("Graphics.Dc.drawText").every((name) => name.startsWith("Dc.drawText"))).toBe(true);
  expect(on("Graphics.Dc.drawText")).not.toEqual([]);
  expect(on("Graphics.Dc.fillCircle").some((name) => name.startsWith("Dc.drawText"))).toBe(false);
  expect(on("Sensor.getInfo")).toEqual(["Sensor.getInfo", "Sensor.getInfo.noAccel"]);
});

test("a type written exactly beats a member in other capitals", () => {
  expect(docs(["Toybox.Activity.SplitInfo.SplitType"]).out).toContain("SplitType  (type)");
  expect(docs(["Activity.SplitInfo.splitType"]).out).toContain("splitType  (var");
}, 30_000);

test("a hint knows the default source folder, the error's own file first, and works without the SDK's names", () => {
  const app = mkdtempSync(join(tmpdir(), "mj-extra-"));
  try {
    for (const dir of ["source", "extra"]) mkdirSync(join(app, dir));
    for (const file of ["source/A.mc", "extra/B.mc"]) writeFileSync(join(app, file), "");
    const files = (jungle: string) => { writeFileSync(join(app, "monkey.jungle"), jungle); return compiledFiles(app, join(app, "monkey.jungle")).map((f) => relative(app, f)); };
    expect(files("base.sourcePath = $(base.sourcePath);extra\n")).toEqual(["source/A.mc", "extra/B.mc"]);
    expect(files("base.sourcePath = extra\n")).toEqual(["extra/B.mc"]);
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
  const undefinedName = "Undefined symbol ':mPreses' detected.";
  expect(errorHint(undefinedName, { appNames: ["mPresses", "mPresets"] }, () => ({ scopes: {}, extends: {}, types: {} }))).toBe("your app has mPresses");
});

test.each([
  ["APIs", "rotate image", "AffineTransform.rotate"],
  ["APIs", "draw text centered", "Graphics.Dc.drawText"],
  ["APIs", "save game", "Application.Storage"],
  ["APIs", "play sound", "Audio.Output.play"],
  ["APIs", "random number", "Math.rand"],
  ["APIs", "read heart rate", "Sensor.Info.heartRate"],
  ["APIs", "background web request", "Communications.makeWebRequest"],
  ["What we found", "keep screen on", "Attention.backlight"],
  ["What we found", "sound after silence", "skills/monkeyjump/traps.md"],
  ["What we found", "web routes.json", "skills/monkeyjump/traps.md"],
  ["Garmin's guides", "how do I save data", "Core_Topics/Persisting_Data"],
])("the %s for %s include %s", (section, query, answer) => {
  const { out } = docs(query.split(" ")), part = out.split(/\n\n(?=APIs|What we found|Garmin's guides)/).find((text) => text.startsWith(section));
  expect(part).toContain(answer);
}, 30_000);
