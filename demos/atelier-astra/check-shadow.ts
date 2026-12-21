import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { Canvas } from "../../src/gfx/canvas";
import { Session } from "../../src/session";
import { type BitmapNat } from "../../src/toybox/graphics";
import { court } from "./court";
import { MFloat, MObj } from "../../src/vm/values";
import { cache, cameras } from "./render";

const prg = process.argv[2] ?? import.meta.dir + "/bin/release/AtelierAstra.prg";
function scene(withShadow: boolean) {
  const s = new Session(prg);
  s.start();
  s.run("frames 65");
  const { vm, views } = s.sim;
  const view = views.at(-1)!.view;
  const field = (name: string) => vm.idOf("<globals/Gallery/<>" + name + ">");
  const walker = vm.member(view, vm.idOf("walker"));
  assert(walker instanceof MObj);
  const textures = vm.member(view, field("textures"));
  assert(Array.isArray(textures) && textures[3] instanceof MObj);
  if (!withShadow) {
    const shadow = textures[3].nat as BitmapNat;
    shadow.canvas = new Canvas(shadow.canvas.w, shadow.canvas.h, true);
  }
  return {
    session: s,
    frame(step: number) {
      const [x, y] = court[step]!;
      vm.setMember(walker, vm.idOf("x"), new MFloat(x));
      vm.setMember(walker, vm.idOf("y"), new MFloat(y));
      vm.setMember(walker, vm.idOf("cell"), step);
      s.run("frames 1; expect view.walker.cell == " + step);
      return s.sim.screenshot().px;
    },
  };
}

const lit = scene(true), clear = scene(false);
let blocked = 0, floor = 0, frames = 0;
for (let key = 0; key < 192; key += 16) {
  const { eye, aim, f } = cameras[key % 64]!;
  const tilt = Math.atan2(eye[2] - aim, Math.hypot(eye[0], eye[1]));
  const z = new Float32Array(Uint8Array.from(readFileSync(cache + "z" + key)).buffer);
  for (const { session } of [lit, clear]) {
    if (key) session.run((key % 64 ? "swipe up" : "press down") + "; frames 56");
    session.run("expect view.world == " + Math.floor(key / 64) + "; expect view.angle == " + (key % 64));
  }
  for (let step = 0; step < court.length; step += 31) {
    const a = lit.frame(step), b = clear.frame(step);
    assert.equal(lit.session.sim.clock, clear.session.sim.clock);
    for (let i = 0; i < a.length; i++) {
      if (a[i] === b[i]) continue;
      const y = Math.floor(i / 466) + 0.5 - 233;
      const height = eye[2] - z[i]! * (Math.sin(tilt) + y * Math.cos(tilt) / f);
      if (height > 0.035 || height < -0.16) blocked++;
      else floor++;
    }
    frames++;
  }
}
console.log({ frames, blocked, floor });
assert(floor > 0);
assert.equal(blocked, 0);
