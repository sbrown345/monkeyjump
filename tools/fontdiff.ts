import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { Canvas, decodePNG } from "../src/gfx/canvas.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE, sdkPath } from "../src/sim/profile.ts";
import { killMonkeydo, restartGarminSim, withGarmin } from "../src/tools/diff.ts";
import { ensureGarminSim } from "../src/tools/garmin-sim.ts";

function parseArgs(argv: string[]) {
  let device = DEFAULT_DEVICE;
  let appDir = "fixtures/fontsheet";
  let reuseGarmin = false;
  let outDir = "";
  let pages = 5;
  let inkFile = "";
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--device" && argv[i + 1]) device = argv[++i]!;
    else if (a === "--reuse-garmin") reuseGarmin = true;
    else if (a === "--out" && argv[i + 1]) outDir = argv[++i]!;
    else if (a === "--ink" && argv[i + 1]) inkFile = argv[++i]!;
    else if (a === "--pages" && argv[i + 1]) pages = Number(argv[++i]!);
    else if (!a.startsWith("-")) appDir = a;
  }
  return { device, appDir: resolve(appDir), reuseGarmin, pages, inkFile, outDir: resolve(outDir || join("out", "fontdiff", device)) };
}

// macOS lets a terminal read the home folder, and may keep it out of Documents, where Garmin's save dialog opens first.
// The dialog is filled in without typing, so it can't catch the user's keys.
async function saveCapture(file: string) {
  const home = basename(homedir()), name = `mj-fontdiff-${process.pid}-${basename(file)}`;
  const script = `
tell application "System Events" to tell process "simulator"
  if not (exists window "Save") then click menu item "Save Screen Capture" of menu "File" of menu bar 1
  repeat until exists button "Save" of splitter group 1 of window "Save"
    delay 0.05
  end repeat
  tell splitter group 1 of window "Save"
    if value of pop up button 1 is not "${home}" then
      click pop up button 1
      repeat until exists menu 1 of pop up button 1
        delay 0.05
      end repeat
      click (first menu item of menu 1 of pop up button 1 whose name is "${home}")
      delay 0.3
    end if
    set value of text field 1 to "${name}"
    click button "Save"
  end tell
end tell`;
  const r = spawnSync("osascript", ["-e", script], { encoding: "utf8", timeout: 10_000 });
  if (r.status !== 0) throw new Error(`Garmin's simulator didn't save its screen: ${r.stderr.trim() || "its save dialog didn't answer in 10 s"}`);
  const saved = join(homedir(), name);
  for (let i = 0; i < 60 && !existsSync(saved); i++) await Bun.sleep(50);
  if (!existsSync(saved)) throw new Error(`Garmin's simulator saved no ${saved}`);
  await Bun.sleep(50);
  copyFileSync(saved, file);
  rmSync(saved);
}

async function captureGarmin(prg: string, device: string, outDir: string, pages: number): Promise<string[]> {
  return withGarmin(async () => {
    await ensureGarminSim();
    let out = "", p = launch();
    function launch() {
      const run = spawn(join(sdkPath(), "bin", "monkeydo"), [prg, device], { stdio: ["ignore", "pipe", "pipe"] });
      for (const stream of [run.stdout, run.stderr]) stream.on("data", (d) => (out += d));
      return run;
    }

    const waitFor = async (re: RegExp, ms = 10_000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms && !re.test(out)) await Bun.sleep(100);
      return re.test(out);
    };

    try {
      if (!(await waitFor(/PAGE 0\b/, 8_000))) {
        p.kill();
        killMonkeydo();
        await restartGarminSim();
        p = launch();
      }
      for (let page = 0; page < pages; page++) {
        const ok = await waitFor(new RegExp(`PAGE ${page}\\b`), 12_000);
        if (!ok) throw new Error(`Garmin's simulator did not reach PAGE ${page}\n${out}`);
        await Bun.sleep(300);
        await saveCapture(join(outDir, `garmin-page${page}.png`));
      }
    } finally {
      p.kill();
      killMonkeydo();
    }
    return out.split("\n").map((l) => l.replace(/\r$/, "").replaceAll('\\"', '"')).filter((l) => l.trim() !== "");
  });
}

export function captureMj(prg: string, device: string, outDir: string, pages: number): { shots: Canvas[]; lines: string[] } {
  const s = new Session(prg, { deviceId: device }).start();
  const shots: Canvas[] = [];
  for (let page = 0; page < pages; page++) {
    const target = `PAGE ${page}`;
    const startMs = s.sim.now() / 1000;
    while (!s.sim.log.some((l) => l.text === target) && s.sim.now() / 1000 - startMs < 15_000) {
      s.sim.runFor(100);
    }
    const raw = s.sim.screen.quantised(s.sim.profile.channelBits);
    shots.push(raw);
    writeFileSync(join(outDir, `mj-page${page}.png`), raw.toPNG());
  }
  return { shots, lines: s.sim.log.map((l) => l.text) };
}

const INK_CELL_PX = 12;
// How much white each square of the screen holds, in whole pixels, by the square's column and row.
export function inkOf(shot: Canvas): Record<string, number> {
  const ink = new Map<string, number>();
  shot.px.forEach((p, i) => {
    const at = `${Math.floor((i % shot.w) / INK_CELL_PX)},${Math.floor(i / shot.w / INK_CELL_PX)}`, green = (p >>> 8) & 255;
    if (green) ink.set(at, (ink.get(at) ?? 0) + green / 255);
  });
  return Object.fromEntries([...ink].map(([at, n]) => [at, Math.round(n)]));
}

function stripPng(garmin: Canvas, mj: Canvas): { diffCount: number; firstDiffs: string[]; sheet: Canvas } {
  const w = garmin.w, h = garmin.h;
  const sheet = new Canvas(w * 3, h, false);
  let diffCount = 0;
  const firstDiffs: string[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const g = garmin.px[y * w + x]! & 0xffffff;
      const m = mj.px[y * w + x]! & 0xffffff;
      sheet.px[y * w * 3 + x] = (0xff000000 | g) >>> 0;
      sheet.px[y * w * 3 + w + x] = (0xff000000 | m) >>> 0;
      if (g !== m) {
        diffCount++;
        sheet.px[y * w * 3 + w * 2 + x] = 0xffff00ff;
        if (firstDiffs.length < 8) {
          firstDiffs.push(`(${x},${y}) g=${g.toString(16).padStart(6, "0")} m=${m.toString(16).padStart(6, "0")}`);
        }
      } else {
        const dr = ((g >>> 16) & 255) >> 2, dg = ((g >>> 8) & 255) >> 2, db = (g & 255) >> 2;
        sheet.px[y * w * 3 + w * 2 + x] = (0xff000000 | (dr << 16) | (dg << 8) | db) >>> 0;
      }
    }
  }
  return { diffCount, firstDiffs, sheet };
}

if (import.meta.main) {
  const { device, appDir, reuseGarmin, pages, inkFile, outDir } = parseArgs(process.argv.slice(2));
  mkdirSync(outDir, { recursive: true });
  const prg = join(outDir, "FontSheetAuto.prg");
  const built = await buildAsync(appDir, { device, jungle: [join(appDir, "auto.jungle"), join(appDir, "monkey.jungle")].find(existsSync), out: prg });
  if (!built.ok) {
    console.error(built.raw);
    process.exit(1);
  }
  const logFile = join(outDir, "garmin-log.txt");
  let garminLines: string[];
  if (reuseGarmin && existsSync(logFile) && Array.from({ length: pages }, (_, i) => existsSync(join(outDir, `garmin-page${i}.png`))).every(Boolean)) {
    garminLines = readFileSync(logFile, "utf8").split("\n").filter(Boolean);
  } else {
    garminLines = await captureGarmin(prg, device, outDir, pages);
    writeFileSync(logFile, garminLines.join("\n") + "\n");
  }

  const mj = captureMj(prg, device, outDir, pages);
  const gMetrics = garminLines.filter((l) => l.startsWith("FONT "));
  const mMetrics = mj.lines.filter((l) => l.startsWith("FONT "));
  let metricDiffs = 0;
  for (let i = 0; i < Math.max(gMetrics.length, mMetrics.length); i++) {
    if (gMetrics[i] !== mMetrics[i]) {
      metricDiffs++;
      console.log(`METRIC DIFF #${i + 1}:\n  garmin: ${gMetrics[i]}\n  mj:     ${mMetrics[i]}`);
    }
  }
  console.log(`metrics: ${gMetrics.length} checked, ${metricDiffs} differ`);

  if (inkFile) {
    const shots = Array.from({ length: pages }, (_, page) => decodePNG(readFileSync(join(outDir, `garmin-page${page}.png`))));
    writeFileSync(inkFile, `[\n${shots.map((shot) => JSON.stringify(inkOf(shot))).join(",\n")}\n]\n`);
  }
  let totalDiffs = 0;
  for (let page = 0; page < pages; page++) {
    const gImg = decodePNG(readFileSync(join(outDir, `garmin-page${page}.png`)));
    const mImg = mj.shots[page]!;
    const { diffCount, firstDiffs, sheet } = stripPng(gImg, mImg);
    writeFileSync(join(outDir, `diff-page${page}.png`), sheet.toPNG());
    totalDiffs += diffCount;
    console.log(`page ${page}: ${diffCount} / ${gImg.w * gImg.h} pixels differ${firstDiffs.length ? `  first: ${firstDiffs.join(" ")}` : ""}`);
  }
  console.log(`total pixel diffs: ${totalDiffs} (outputs in ${outDir})`);
  process.exit(totalDiffs === 0 && metricDiffs === 0 ? 0 : 1);
}
