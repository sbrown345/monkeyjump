import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { errorHint } from "../src/api/hints.ts";
import { guideNotes, markdownNotes, notesAbout, searchNotes } from "../src/api/notes.ts";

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
  expect(docs(["zzz", "qqq"]).code).toBe(2);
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
