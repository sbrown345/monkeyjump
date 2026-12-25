import { FFMPEG_HINT } from "../../src/sim/record.ts";

// Compares the sound of a recorded run with the song mixed in one piece, so a gap or a wrong clip shows up.
//   bun demos/second-hands/listen.ts <play.mp4> <Song.wav>
const [recorded, song] = process.argv.slice(2);
if (!recorded || !song) throw new Error("usage: bun demos/second-hands/listen.ts <play.mp4> <Song.wav>");
if (!Bun.which("ffmpeg")) throw new Error(`${FFMPEG_HINT}.`);
const RATE = 8000, HOP = 80;
const pcm = (file: string) => { const r = Bun.spawnSync(["ffmpeg", "-loglevel", "error", "-i", file, "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"]); return new Float32Array(new Uint8Array(r.stdout).buffer); };
const level = (x: Float32Array) => Float64Array.from({ length: Math.floor(x.length / HOP) }, (_, i) => { let s = 0; for (let j = 0; j < HOP; j++) s += x[i * HOP + j]! ** 2; return Math.log10(Math.sqrt(s / HOP) + 1e-3); });
const a = level(pcm(recorded)), b = level(pcm(song));
function match(shift: number) {
  let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
  for (let i = 0; i < b.length - 160; i++) { const x = a[i + shift], y = b[i]!; if (x === undefined) continue; n++; sa += x; sb += y; aa += x * x; bb += y * y; ab += x * y; }
  return (ab - (sa * sb) / n) / Math.sqrt((aa - sa ** 2 / n) * (bb - sb ** 2 / n));
}
let best = 0;
for (let s = 0; s < a.length - b.length + 400; s++) if (match(s) > match(best)) best = s;
let quiet = 0, longest = 0, run = 0;
for (let i = 40; i < b.length - 160; i++) {
  const gap = (a[i + best] ?? -3) < -2.4 && Math.min(...b.subarray(i - 10, i + 11)) > -1.6;
  run = gap ? run + 1 : 0; quiet += gap ? 1 : 0; longest = Math.max(longest, run);
}
console.log(`${song.split("/").at(-1)}: starts at ${(best * HOP) / RATE} s, loudness matches ${match(best).toFixed(3)} (1 is the same song), dropouts ${quiet * 10} ms in all, longest ${longest * 10} ms`);
