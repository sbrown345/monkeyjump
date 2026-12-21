import { strict as assert } from "node:assert";
import { mkdirSync, readFileSync } from "node:fs";
import { decodePNG } from "../../src/gfx/canvas.ts";

const output = "out/visuals/bellwake";
mkdirSync(output, { recursive: true });
const shot = (name: string) => `shot ${output}/${name}.png`;
const steps = ["wait 500ms", shot("start")];
for (let i = 1; i <= 24; i++) steps.push("press up", "wait 300ms", shot("angle" + i));
steps.push(
  "press enter",
  "wait 230ms",
  shot("jump"),
  "wait 700ms",
  shot("land"),
  "tap 233 238",
  "wait 1s",
  "expect view.mFox.v > 346",
  "expect view.mFox.v < 356",
  shot("steps"),
  "tap 233 284",
  "wait 1s",
  "expect view.mFox.v > 288",
  "expect view.mFox.v < 298",
  "expect view.mFox.z > 0.1",
  "expect view.mFox.z < 0.9",
  shot("summit"),
  "press enter",
  "wait 270ms",
  shot("summit-jump"),
  "wait 500ms",
  shot("summit-land"),
  "tap 233 220",
  "wait 1500ms",
  "expect view.mFox.z > 3",
  shot("far-side"),
  "press enter",
  "wait 270ms",
  shot("peek"),
  "wait 500ms",
  shot("far-land"),
  "swipe left",
  "wait 1s",
  "swipe left",
  "wait 1s",
  "expect view.mIndex == 6",
  shot("around"),
  "swipe left",
  "wait 1s",
  "swipe left",
  "wait 1s",
  "expect view.mIndex == 12",
  "tap 227 154",
  "wait 1600ms",
  "expect view.mFox.v > 300",
  "expect view.mFox.v < 306",
  "expect view.mFox.z > 0.2",
  "expect view.mFox.z < 0.8",
  shot("return-summit"),
  "relaunch",
  "wait 500ms",
  "tap 340 329",
  "wait 1s",
  shot("wade"),
  "press enter",
  "wait 270ms",
  shot("water-jump"),
  "wait 500ms",
  shot("water-land"),
  "relaunch",
  "wait 500ms",
  "tap 100 270",
  "wait 1800ms",
  "tap 252 311",
  "wait 1s",
  "tap 247 342",
  "wait 800ms",
  shot("hidden"),
  "swipe left",
  "wait 1s",
  "expect view.mIndex == 3",
  shot("reveal"),
  "relaunch",
  "wait 500ms",
  shot("restart"),
  ...Array(8).fill("swipe left; wait 450ms"),
  "wait 1s",
  shot("full-turn"),
  "press back",
);
const prg = "demos/bellwake/bin/release/Bellwake.prg";
const trace = output + "/swipe.json";
const swipe = Bun.spawnSync(
  ["bun", "src/cli.ts", "run", prg, "wait 400ms; swipe left; wait 1s; expect view.mIndex == 3", "--trace", trace],
  { stderr: "inherit" },
);
assert.equal(swipe.exitCode, 0, swipe.stdout.toString());
type Frame = { name: string; ts: number; args: { hash: string } };
const { traceEvents }: { traceEvents: Frame[] } = JSON.parse(readFileSync(trace, "utf8"));
const turn = traceEvents.filter((event) => /^Frame \d+$/.test(event.name)).slice(1);
assert.equal(new Set(turn.map((frame) => frame.args.hash)).size, 18, "expected 18 distinct angles per swipe");
for (let i = 1; i < turn.length; i++) {
  const gapMs = (turn[i]!.ts - turn[i - 1]!.ts) / 1000;
  assert.ok(gapMs < 60, `swipe paused for ${gapMs} ms before frame ${i + 1}`);
}

const run = Bun.spawnSync(["bun", "src/cli.ts", "run", prg, steps.join("; ")], { stderr: "inherit" });
assert.equal(run.exitCode, 0, run.stdout.toString());

const pixels = (name: string) => decodePNG(readFileSync(`${output}/${name}.png`));
function frame(name: string) {
  const { w, h, px } = pixels(name);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (Math.hypot(x - w / 2, y - h / 2) < w / 2 - 2 && !(px[y * w + x]! & 0xffffff)) {
        assert.fail(`${name} exposed black at ${x}, ${y}`);
      }
    }
  }
  return Bun.hash(px);
}

const orbit = Array.from({ length: 24 }, (_, i) => frame("angle" + (i + 1)));
assert.equal(new Set(orbit).size, 24);
const start = frame("start");
assert.equal(orbit.at(-1), start);
assert.notEqual(frame("jump"), start);
assert.equal(frame("land"), start);
assert.notEqual(frame("steps"), start);
const summit = frame("summit");
assert.notEqual(frame("summit-jump"), summit);
assert.equal(frame("summit-land"), summit);
const far = frame("far-side");
assert.notEqual(frame("peek"), far);
assert.equal(frame("far-land"), far);
const belowCrest = (name: string) => {
  const { w, px } = pixels(name);
  return Bun.hash(px.subarray(287 * w));
};
assert.equal(belowCrest("peek"), belowCrest("far-side"), "a jump behind the ridge must leave the hill intact");
assert.notEqual(belowCrest("summit"), belowCrest("far-side"), "the fox should stand on the summit");
assert.notEqual(frame("around"), far);
assert.notEqual(frame("return-summit"), summit);
const water = frame("wade");
assert.notEqual(frame("water-jump"), water);
assert.equal(frame("water-land"), water);
assert.notEqual(frame("hidden"), start);
assert.notEqual(frame("reveal"), orbit[2]);
assert.equal(frame("restart"), start);
assert.equal(frame("full-turn"), start, "eight overlapping swipes should return to the opening view");
console.log(`Bellwake passed. See the climb, ridge and tree overlap in ${output}.`);
