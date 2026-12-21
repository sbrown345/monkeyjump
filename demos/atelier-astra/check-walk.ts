import { strict as assert } from "node:assert";
import { Session } from "../../src/session";
import { resolvePath } from "../../src/sim/debug";
import { MFloat } from "../../src/vm/values";

const session = new Session(import.meta.dir + "/bin/release/AtelierAstra.prg");
session.start();
const field = (name: string) => resolvePath(session.sim, "view.walker." + name);
function value(name: string) {
  const f = field(name);
  assert(f instanceof MFloat);
  return f.v;
}
const position = () => [value("x"), value("y")];
const goal = () => [value("goalX"), value("goalY")];
let frames = 0;
function arrive() {
  const target = goal();
  for (let i = 0; field("moving"); i++) {
    assert(i < 220, "Failed to arrive at " + target);
    const x = value("x"), y = value("y");
    session.run("frames 1");
    frames++;
    const u = value("x"), v = value("y");
    assert(Math.hypot(u - x, v - y) <= 0.246, "Unexpected jump");
    const radius = Math.hypot(u, v);
    assert(radius >= 2.9999, "Cut through centre at " + [u, v]);
    assert(radius <= 4.51 || Math.min(Math.abs(u), Math.abs(v)) <= 0.51, "Left the paving at " + [u, v]);
  }
  assert.deepEqual(position(), target);
  session.run("frames 3");
  assert.deepEqual(position(), target);
}

session.run("frames 68; tap 360 345; frames 9");
assert.deepEqual(goal(), [3, -2.25]);
assert(value("x") > 0 && field("moving"));
session.run("tap 105 335");
assert.deepEqual(goal(), [-3.25, -1.5]);
arrive();
session.run("tap 233 430");
assert.deepEqual(goal(), [0, -5.5]);
arrive();
session.run("tap 233 80");
assert(value("goalY") > 0);
arrive();
session.run("tap 360 345; frames 6; swipe up; frames 7");
assert.deepEqual(goal(), [3, -2.25]);
session.run("tap 115 330");
const retarget = goal();
session.run("frames 48; expect view.angle == 16");
assert.deepEqual(goal(), retarget);
arrive();
session.run("swipe down; frames 54");

for (let world = 0; world < 3; world++) {
  if (world) session.run("swipe left; frames 36");
  for (const [i, tap] of ["360 345", "105 335", "128 50", "105 335"].entries()) {
    const before = position();
    if (i) session.run("swipe up; frames 54");
    assert.deepEqual(position(), before);
    session.run("tap " + tap);
    if (i === 2) assert.deepEqual(goal(), [0.25, -5.75]);
    arrive();
    session.run(`expect view.world == ${world}; expect view.angle == ${i * 16}; expect view.mood == 0; expect view.seals == 0`);
  }
}
assert(!session.sim.crash);
assert.deepEqual(session.sim.warnings, []);
console.log({ frames, stops: 12 });
