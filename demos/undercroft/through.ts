// Plays the game from the title to the daylight with the bot at the buttons, is covered on one of the climbs, then pauses, puts the lantern out, is covered again, and stands making noise until it is grabbed once and then caught.
// bun demos/undercroft/through.ts <prg> [folder for screenshots]
import { resolvePath } from "../../src/sim/debug.ts";
import { play } from "./state.ts";

const [prg, folder] = process.argv.slice(2);
const AT = ["title", "play", "pause", "caught", "climb", "out"];
const { session: s, number } = play(prg!);
const at = () => AT[number("view.at")]!;
let caught = 0;

let last: (typeof s.sim.frames)[number] | undefined;

// The frame times since the last call. The session drops its oldest frames, so a place in the list doesn't hold.
function fresh() {
  const from = last === undefined ? 0 : s.sim.frames.indexOf(last) + 1;
  last = s.sim.frames.at(-1);
  return s.sim.frames.slice(from).map((f) => f.us / 1000);
}

function until(want: string, seconds: number) {
  for (let t = 0; t < seconds * 2 && at() !== want; t++) {
    whole.push(...fresh());
    const before = at();
    s.run("wait 500ms");
    const ms = fresh();
    whole.push(...ms);
    if (before === "play" && at() === "play") playing.push(...ms);
    if (at() === "caught" && want !== "caught" && caught++ < 12) {
      // Another start, or the same thing would happen again.
      s.run(`wait 2s; call view.letBot false; press start; wait ${caught * 700}ms; call view.letBot true`);
    }
  }
  expect(want);
  if (folder) s.run(`wait 1s; shot ${folder}/${want}-${number("view.number")}.png`);
}

function expect(want: string) {
  if (s.sim.crash) throw new Error(JSON.stringify(s.sim.crash));
  if (at() !== want) throw new Error(`expected ${want}, found ${at()}`);
  console.log(`${want}, floor ${number("view.number")}, ${(number("view.pastMs") / 1000).toFixed(0)} s, caught ${caught} times`);
}

s.run("wait 1s");
expect("title");
fresh();
const playing: number[] = [], whole: number[] = [];
s.run("press start; wait 200ms");
expect("play");
s.run("call view.letBot true");
const poolPeaks: number[] = [];
for (const [floor, seconds] of [[0, 400], [1, 900], [2, 1500]] as const) {
  until("climb", seconds);
  poolPeaks.push(s.sim.graphicsPoolPeak / 2 ** 20);
  // The first climb is watched to its end, and START cuts the others short. The second is covered on the way.
  if (floor === 1) s.run("wait 300ms; call view.pack");
  s.run(floor === 0 ? "wait 3s" : "wait 300ms; press start");
  if (floor === 2) break;
  s.run("until view.walls != null 60s; wait 300ms");
  if (folder) s.run(`shot ${folder}/card-${floor}.png`);
  s.run("press start; wait 300ms");
  expect("play");
  if (number("view.number") !== floor + 1) throw new Error("the climb led to the wrong floor");
}
until("out", 5);
const spread = (name: string, frames: number[]) => {
  const ms = frames.sort((a, b) => a - b), part = (p: number) => ms[Math.floor(p * (ms.length - 1))]!.toFixed(1);
  console.log(`${name}: ${ms.length} frames, ms: p50 ${part(0.5)} p95 ${part(0.95)} worst ${part(1)}`);
};
spread("play", playing);
whole.push(...fresh());
spread("play, climbs and loading", whole);
if (number("view.best") <= 0) throw new Error("no best time was kept");
s.run("until view.walls != null 60s; press start; wait 1s");
expect("title");

s.run("call view.letBot false; press start; wait 500ms; press back");
expect("pause");
s.run("wait 1s; press start; wait 500ms; press start; wait 3s");
expect("play");
if (resolvePath(s.sim, "view.world.lit") !== false) throw new Error("START didn't put the lantern out");
s.run("call view.pack; until view.walls != null 60s; wait 500ms");
expect("play");
s.run("call view.begin 1 false; wait 200ms; until view.walls != null 60s; call view.acquaint; press start; press start");
const doors = 'call view.furnish 100; call view.world.noise 1.5 5.5 40.0';
for (let i = 0; i < 150 && at() !== "caught"; i++) s.run(`${doors}; wait 1s`);
until("caught", 2);
s.run("wait 2s; press start; wait 100ms");
expect("play");
if (resolvePath(s.sim, "view.walls") === null) throw new Error("trying again loaded the floor again");
console.log(`graphics pool peak after each floor ${poolPeaks.map((v) => v.toFixed(2)).join(", ")}, in the end ${(s.sim.graphicsPoolPeak / 2 ** 20).toFixed(2)} MB of ${(s.sim.profile.graphicsPool / 2 ** 20).toFixed(0)}`);
