import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Session } from "../../src/session.ts";
import { rng } from "./synth.ts";

// Plays one chapter by tapping the screen, a little early or late like a person, and checks how it ends.
//   bun demos/second-hands/play.ts <chapter 1-5> [--hard] [--error 25] [--skip 0] [--mash] [--expect result|stopped] [--release] [--shots 5]
const flag = (name: string, fallback: number) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : Number(process.argv[i + 1]); };
const chapter = Number(process.argv[2]) - 1;
if (!(chapter >= 0 && chapter < 5)) throw new Error("usage: bun demos/second-hands/play.ts <chapter 1-5>");
const error = flag("error", 25), skip = flag("skip", 0), every = flag("shots", 0);
const want = process.argv.includes("--expect") ? process.argv[process.argv.indexOf("--expect") + 1]! : "result";
const mash = process.argv.includes("--mash");
const hard = process.argv.includes("--hard");
const release = process.argv.includes("--release");
const MODE = { title: 0, reading: 1, loading: 2, playing: 3, paused: 4, result: 5, stopped: 6, picking: 7 };
const X = [100, 233, 366, 233];

const OUT = join(import.meta.dir, "../../out/second-hands", `chapter-${chapter + 1}${hard ? "-hard" : ""}${mash ? "-mash" : ""}${error > 25 ? "-loose" : ""}${want === "result" ? "" : `-${want}`}`);
mkdirSync(OUT, { recursive: true });
const s = new Session(join(import.meta.dir, release ? "bin/release/SecondHands.prg" : "bin/SecondHands.prg"));
const steps: string[] = [];
const step = (text: string) => { steps.push(text); return s.run(text); };
const read = (path: string) => s.step(`inspect ${path}`);
const num = (path: string) => Number(read(path));
const mode = () => num("view.mMode");
s.start();
step(`storage set unlocked ${chapter}`);
step("relaunch");
step("wait 300ms");
step(`shot ${join(OUT, "title.png")}`);
step("tap 233 233"); step("wait 400ms");
step(`shot ${join(OUT, "picking.png")}`);
step(`tap 233 ${hard ? 310 : 200}`); step("wait 400ms");
if (mode() === MODE.reading) step(`shot ${join(OUT, "before-0.png")}`);
for (let i = 1; mode() === MODE.reading; i++) {
  step("tap 233 233"); step("wait 400ms");
  if (mode() === MODE.reading) step(`shot ${join(OUT, `before-${i}.png`)}`);
}
step("until view.mMode == 3 20s");

const chart = await Bun.file(join(import.meta.dir, "resources/charts", ["shop", "rattle", "under", "quartz", "last"][chapter] + (hard ? "_hard.json" : ".json"))).json() as { at: number[]; lane: number[]; hold: number[]; end: number };
const next = rng(chapter + 11);
const began = s.sim.clock / 1000 - num("view.mGig.mT");
const waitUntil = (t: number) => { const ms = Math.round(began + t - s.sim.clock / 1000); if (ms > 0) step(`wait ${ms}ms`); };
let shot = 0;
for (let i = 0; mash && mode() === MODE.playing; i++) { step(`tap ${X[i % 3]} 385`); step("wait 120ms"); if (i === 20) step(`shot ${join(OUT, "mash.png")}`); }
for (let i = 0; i < chart.at.length && mode() === MODE.playing; i++) {
  if (skip && (i + 1) % skip === 0) continue;
  const at = chart.at[i]! + next() * error;
  if (every && at > (shot + 1) * every * 1000) { shot++; waitUntil(at - 120); step(`shot ${join(OUT, `play-${String(shot).padStart(2, "0")}.png`)}`); }
  waitUntil(at);
  const x = X[chart.lane[i]!]!;
  step(chart.hold[i] ? `drag ${x} 385 ${x} 385 ${chart.hold[i]}ms` : `tap ${x} 385`);
  if (every && i % 12 === 5) step(`wait 40ms; shot ${join(OUT, `hit-${String(i).padStart(3, "0")}.png`)}`);
}
if (mode() === MODE.playing) step("until view.mMode != 3 8s");
const ended = mode();
const facts = Object.fromEntries(["mHits", "mPerfects", "mWrong", "mBest", "mScore", "mHealth", "mLag"].map((k) => [k, num(`view.mGig.${k}`)]));
step("wait 1s"); step(`shot ${join(OUT, "end.png")}`);
for (let i = 0; ended === MODE.result && i < 6; i++) {
  step("tap 233 233"); step("wait 400ms");
  if (mode() !== MODE.reading) break;
  step(`shot ${join(OUT, `after-${i}.png`)}`);
}
// The same run without its screenshots, for mj record and mj perf with --seed seed.json.
writeFileSync(join(OUT, "steps.txt"), steps.slice(2).flatMap((t) => t.split("; ")).filter((t) => !t.startsWith("shot ")).join("; "));
writeFileSync(join(OUT, "seed.json"), JSON.stringify({ unlocked: chapter }));
const ok = ended === MODE[want as keyof typeof MODE];
console.log(`chapter ${chapter + 1}: ${ok ? "ok" : `WRONG END (mode ${ended}, wanted ${want})`} ${facts.mHits}/${chart.at.length} hit, ${JSON.stringify(facts)}`);
for (const w of new Set(s.sim.warnings?.map((x: unknown) => typeof x === "string" ? x : JSON.stringify(x)) ?? [])) console.log("  warning", String(w).slice(0, 300));
process.exit(ok ? 0 : 1);
