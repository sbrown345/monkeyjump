// Plays the game from the title to the end screen with the bot at the buttons, then swipes to the other weapon, dies, pauses and is covered. Then it goes to every level by the title, and checks that a run from a later one keeps no best time.
// bun demos/kitbash/through.ts <prg> [folder for screenshots]
import { resolvePath } from "../../src/sim/debug.ts";
import { play } from "./state.ts";

const [prg, folder] = process.argv.slice(2);
const AT = ["title", "play", "pause", "dead", "clear", "won"];
const { session: s, number } = play(prg!);
const at = () => AT[number("view.at")]!;

function until(want: string, seconds: number, or = want) {
  for (let t = 0, tries = 1; t < seconds * 2 && at() !== want && at() !== or; t++) {
    s.run("wait 500ms");
    if (at() === "dead" && want !== "dead" && tries++ < 4) s.run("wait 1s; press start");
  }
  expect(at() === or ? or : want);
  if (folder) s.run(`wait 200ms; shot ${folder}/${at()}-${number("view.number")}.png`);
}

function expect(want: string) {
  if (at() !== want) throw new Error(`expected ${want}, found ${at()}`);
  if (s.sim.crash) throw new Error(JSON.stringify(s.sim.crash));
  console.log(`${want}, level ${number("view.number")}, ${(number("view.pastMs") / 1000).toFixed(0)} s`);
}

s.run("wait 6s");
expect("title");
s.run("press start");
expect("play");
s.run("watch view.at; call view.letBot true");
let last = 0;
for (; at() !== "won"; last++) {
  until("clear", 180, "won");
  s.run("wait 1s");
  if (at() === "clear") s.run("press start");
}
last--;
if (number("view.best") <= 0) throw new Error("no best time was kept");
s.run("press start; wait 5s");
expect("title");

s.run("press start; wait 5s; call view.letBot false; wait 1s");
const inHand = number("view.world.weapon");
s.run("drag 227 330 227 190 140; wait 1s");
if (number("view.world.weapon") === inHand) throw new Error("a swipe up didn't change the weapon");
s.run("press back");
expect("pause");
s.run("press start; wait 1s");
expect("play");
s.run("call view.pack; wait 6s");
if (resolvePath(s.sim, "view.walls") === null) throw new Error("it didn't load again after giving back its memory");
s.run("call view.world.hurt 100; wait 500ms");
until("dead", 2);
s.run("wait 1s; press start; wait 1s");
expect("play");
if (number("view.world.health") !== 100) throw new Error("a new try didn't start in full health");

function shown() {
  for (let t = 0; t < 60 && resolvePath(s.sim, "view.walls") === null; t++) s.run("wait 250ms");
  if (resolvePath(s.sim, "view.walls") === null) throw new Error(`level ${number("view.number")} didn't load`);
  s.run("wait 300ms");
}

s.run("press back; wait 200ms; press back; wait 200ms");
expect("title");
s.run("press down");
for (let level = number("view.chosen"), from = level; ; level = number("view.chosen")) {
  s.run("wait 600ms");
  shown();
  if (folder) s.run(`shot ${folder}/title-${level}.png`);
  s.run("press start; wait 200ms");
  shown();
  s.run("wait 3s; press start; wait 1s; press up; wait 1s");
  expect("play");
  if (number("view.number") !== level) throw new Error(`the title offered level ${level}`);
  s.run("press back; wait 200ms; press back; wait 200ms");
  expect("title");
  s.run("press down");
  if (number("view.chosen") === from) break;
}
const best = number("view.best");
while (number("view.chosen") !== last) s.run("press up");
s.run("press start; call view.letBot true");
until("won", 180);
if (number("view.best") !== best) throw new Error("a run from a later level kept a best time");
console.log(`graphics pool peak ${(s.sim.graphicsPoolPeak / 2 ** 20).toFixed(2)} MB of ${(s.sim.profile.graphicsPool / 2 ** 20).toFixed(0)}`);
