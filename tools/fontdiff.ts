import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { Canvas, decodePNG } from "../src/gfx/canvas.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE, sdkPath } from "../src/sim/profile.ts";
import { killMonkeydo, withGarmin } from "../src/tools/diff.ts";
import { ensureGarminSim } from "../src/tools/garmin-sim.ts";

function parseArgs(argv: string[]) {
  let device = DEFAULT_DEVICE;
  let appDir = "fixtures/fontsheet";
  let reuseGarmin = false;
  let outDir = "";
  let pages = 5;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--device" && argv[i + 1]) device = argv[++i]!;
    else if (a === "--reuse-garmin") reuseGarmin = true;
    else if (a === "--out" && argv[i + 1]) outDir = argv[++i]!;
    else if (a === "--pages" && argv[i + 1]) pages = Number(argv[++i]!);
    else if (!a.startsWith("-")) appDir = a;
  }
  return { device, appDir: resolve(appDir), reuseGarmin, pages, outDir: resolve(outDir || join("out", "fontdiff", device)) };
}

async function captureGarmin(prg: string, device: string, outDir: string, pages: number): Promise<string[]> {
  return withGarmin(async () => {
    await ensureGarminSim();
    const p = spawn(join(sdkPath(), "bin", "monkeydo"), [prg, device], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));

    const waitFor = async (re: RegExp, ms = 10_000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms && !re.test(out)) await Bun.sleep(100);
      return re.test(out);
    };

    const saveCapture = async (file: string) => {
      rmSync(file, { force: true });
      const escaped = file.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      const script = `
tell application "System Events"
  tell process "simulator"
    set frontmost to true
    click menu item "Save Screen Capture" of menu "File" of menu bar 1
    delay 0.4
    keystroke "g" using {command down, shift down}
    delay 0.4
    keystroke "${escaped}"
    delay 0.2
    key code 36
    delay 0.4
    key code 36
    delay 0.3
  end tell
end tell
`;
      spawnSync("osascript", ["-e", script], { encoding: "utf8" });
      for (let i = 0; i < 30 && !existsSync(file); i++) await Bun.sleep(100);
      if (!existsSync(file)) throw new Error(`failed to capture ${file} from Garmin's simulator`);
    };

    try {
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

function captureMj(prg: string, device: string, outDir: string, pages: number): { shots: Canvas[]; lines: string[] } {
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
  const { device, appDir, reuseGarmin, pages, outDir } = parseArgs(process.argv.slice(2));
  mkdirSync(outDir, { recursive: true });
  const prg = join(outDir, "FontSheetAuto.prg");
  const built = await buildAsync(appDir, { device, jungle: join(appDir, "auto.jungle"), out: prg });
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
