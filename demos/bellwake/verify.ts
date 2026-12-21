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
  "tap 195 264",
  "wait 1800ms",
  "tap 173 341",
  "wait 800ms",
  shot("hidden"),
  "swipe left",
  "wait 500ms",
  "expect view.mIndex == 3",
  shot("reveal"),
  "relaunch",
  "wait 500ms",
  shot("restart"),
  "press back",
);
const prg = "demos/bellwake/bin/release/Bellwake.prg";
const run = Bun.spawnSync(["bun", "src/cli.ts", "run", prg, steps.join("; ")], { stderr: "inherit" });
assert.equal(run.exitCode, 0, run.stdout.toString());

function frame(name: string) {
  const { w, h, px } = decodePNG(readFileSync(`${output}/${name}.png`));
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
assert.notEqual(frame("hidden"), start);
assert.notEqual(frame("reveal"), orbit[2]);
assert.equal(frame("restart"), start);
console.log(`Bellwake passed. Inspect the tree overlap in ${output}/hidden.png and reveal.png.`);
