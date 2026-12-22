import { strict as assert } from "node:assert";
import { join } from "node:path";
import { buildAsync } from "../../src/build/build.ts";
import { Session } from "../../src/session.ts";
import { browserScript, inlineScript, LICENCES, packWebApp } from "../../src/web/export.ts";
import { openGuide } from "./guide-player.ts";

const root = import.meta.dir;
const result = await buildAsync(root, { typecheck: 3 });
if (!result.ok) throw new Error(result.raw);
const { sim } = new Session(result.prg, { logFile: false }).start();
const { app } = packWebApp(sim, { title: "Bellwake" });

const turn: Uint32Array[] = [];
sim.onFrame = () => turn.push(sim.screenshot().px);
sim.runFor(500);
sim.pressKey("up");
sim.runFor(500);
assert.equal(sim.log.length, 0, "Guide markers appeared in a normal game");
assert.equal(turn.length, 7, "Expected the opening frame and six steps of a 15° turn");

const layers = new Map<string, bigint>();
const draw = openGuide(app, (layer, pixels) => layers.set(layer, Bun.hash(pixels)));
for (const [step, expected] of turn.entries()) {
  layers.clear();
  const actual = draw({ x: 0, z: -2.65, heading: 0, stride: 0, step });
  assert.ok(Buffer.from(actual.buffer).equals(Buffer.from(expected.buffer)), `Watch pixels differ at step ${step}`);
  assert.deepEqual([...layers.keys()], ["village", "ground", "hill", "sprites"]);
  assert.equal(new Set(layers.values()).size, 4, "Each layer should change the picture");
}

const assets = await Promise.all(
  ["Ground", "Tree", "Fox8", "Fox12"].map(async (name) => {
    const png = Bun.file(join(root, "resources/drawables", name + ".png"));
    return [name, "data:image/png;base64," + Buffer.from(await png.arrayBuffer()).toString("base64")];
  }),
);
const values: Record<string, string> = {
  app,
  assets: JSON.stringify(Object.fromEntries(assets)),
  width: String(sim.profile.width),
  height: String(sim.profile.height),
  licences: LICENCES,
  script: inlineScript(await browserScript(join(root, "guide-page.js"))),
};
const template = await Bun.file(join(root, "guide.html")).text();
const out = "out/visuals/bellwake-guide.html";
await Bun.write(
  out,
  template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key]!),
);
console.log(`Open ${out}`);
