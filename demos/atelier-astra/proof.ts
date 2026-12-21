import { writeFileSync, mkdirSync } from "node:fs";
import { strict as assert } from "node:assert";
import { Session } from "../../src/session";
import { MObj } from "../../src/vm/values";
import { type BitmapNat } from "../../src/toybox/graphics";

const out = "out/astra/proof";
mkdirSync(out, { recursive: true });
const session = new Session(import.meta.dir + "/bin/release/AtelierAstra.prg");
const sim = session.sim;
const field = (name: string) => sim.vm.member(sim.views.at(-1)!.view, sim.vm.idOf("<globals/Gallery/<>" + name + ">"));
function phase(target: number) {
  const elapsed = Number(field("previous")) % 7680;
  const delta = (target + 7680 - elapsed) % 7680;
  if (delta > 35) session.run("wait " + Math.floor(delta - 15) + "ms");
  const actual = Number(field("previous")) % 7680;
  assert(Math.abs(actual - target) < 64);
  return actual;
}
function scout(name: string, pitch: number) {
  const obj = field("charBuf");
  assert(obj instanceof MObj);
  const pose = Number(field("costumeId"));
  assert.equal(pose >> 5, pitch);
  const image = (obj.nat as BitmapNat).canvas;
  writeFileSync(out + "/" + name + ".rgba", image.px);
  console.log(name, pose);
}
session.start();
session.run("frames 56; press down; frames 26; swipe up; frames 42; expect view.row == 24");
for (const [i, time] of [90, 1280, 2530, 3750].entries()) {
  const actual = phase(time);
  writeFileSync(out + "/light" + i + ".rgba", sim.screenshot().px);
  console.log("light", i, actual);
}
session.run("swipe down; frames 42");
const moves = [["180 375", "285 375"], ["160 350", "245 347"], ["115 150", "165 112"]];
for (let pitch = 0; pitch < 3; pitch++) {
  if (pitch) session.run("swipe up; frames 42");
  for (let yaw = 0; yaw < 2; yaw++) {
    const move = moves[pitch]![yaw]!;
    session.run("tap " + move + "; until view.walker.moving == false 8s");
    for (const [k, time] of [90, 3740, 3940, 7580].entries()) {
      if (k === 2) session.run("press enter");
      phase(time);
      scout("hero" + pitch + yaw + k, pitch);
    }
    session.run("press enter; press enter");
  }
}
assert(!sim.crash);
assert.deepEqual(sim.warnings, []);
