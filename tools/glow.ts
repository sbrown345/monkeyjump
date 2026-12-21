import { existsSync, readFileSync } from "node:fs";
import { analyseGlow, glowReport, parseGlowLog, simGlowLog, type Film } from "../src/lab/glow.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { FFMPEG_HINT } from "../src/sim/record.ts";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? undefined : args[i + 1];
};
const FPS = 10;
const WIDTH = 320;

function readFilm(path: string): Film {
  const ffmpeg = Bun.which("ffmpeg");
  if (!ffmpeg) throw new Error(FFMPEG_HINT);
  const r = Bun.spawnSync([ffmpeg, "-loglevel", "error", "-i", path, "-vf", `fps=${FPS},scale=${WIDTH}:-2,format=gray`, "-f", "image2pipe", "-c:v", "pgm", "-"], { maxBuffer: 2 ** 31 });
  if (r.exitCode !== 0) throw new Error(`ffmpeg failed: ${r.stderr}`);
  const bytes = new Uint8Array(r.stdout);
  const header = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(new TextDecoder("latin1").decode(bytes.subarray(0, 40)));
  if (!header) throw new Error(`${path} has no video`);
  const width = Number(header[1]), height = Number(header[2]);
  const stride = header[0].length + width * height;
  const frames = Array.from({ length: Math.floor(bytes.length / stride) }, (_, i) => bytes.subarray(i * stride + header[0].length, (i + 1) * stride));
  return { width, height, fps: FPS, lumaFrames: frames };
}

const path = args[0];
if (!path || path.startsWith("--") || !existsSync(path)) {
  console.log("usage: bun tools/glow.ts <film.mov|mp4> [--log MJGLOW.TXT] [--device ID]");
  process.exit(2);
}
const logPath = flag("log");
const run = parseGlowLog(logPath ? readFileSync(logPath, "utf8") : await simGlowLog(flag("device") ?? DEFAULT_DEVICE));
if (!run) throw new Error("no finished run in the MJ Glow log");
console.log(glowReport(analyseGlow(readFilm(path), run)));
