import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { decodePNG } from "../../src/gfx/canvas";
import { Session } from "../../src/session";

import { type BitmapNat } from "../../src/toybox/graphics";
import { MObj } from "../../src/vm/values";

const root = import.meta.dir;
const session = new Session(root + "/bin/release/AtelierAstra.prg");
session.start();
const sim = session.sim;
const field = (name: string) =>
  sim.vm.member(sim.views.at(-1)!.view, sim.vm.idOf(name === "row" ? name : "<globals/Gallery/<>" + name + ">"));
function buffer(name: string) {
  const obj = field(name);
  assert(obj instanceof MObj);
  return obj.nat as BitmapNat;
}
function source(name: string) {
  return decodePNG(readFileSync(root + "/resources/drawables/" + name + ".png"));
}
function canonical(c: number) {
  if (!(c >>> 24)) return 0;
  const r = Math.round((((c >> 16) & 255) * 7) / 255);
  const g = Math.round((((c >> 8) & 255) * 7) / 255);
  return r * 32 + g * 4 + Math.round((c & 255) / 85);
}
function index(c: number) {
  return ((c >> 11) & 224) | ((c >> 5) & 24) | (c & 7);
}
function live(name: string, size = 256) {
  const { palette, canvas } = buffer(name);
  assert(palette);
  assert.equal(new Set(palette).size, size);
  assert.equal(palette[0], 0);
  palette.forEach((v, i) => assert.equal(index(v), i));
  return canvas;
}
session.run("frames 56");
assert.equal(field("row"), 24);
const pages = Array.from({ length: 24 }, (_, i) => {
  const src = source("Scout" + i);
  const textures = field("textures");
  assert(Array.isArray(textures));
  const page = textures[i + 4];
  assert(page instanceof MObj);
  const loaded = (page.nat as BitmapNat).canvas;
  for (let p = 0; p < src.px.length; p++) {
    assert.equal(src.px[p]! >>> 24, 255);
    assert.equal(loaded.px[p]! >>> 24, 255);
    assert.equal(canonical(loaded.px[p]!), canonical(src.px[p]!), "atlas " + i + " pixel " + p);
  }
  return src;
});
const crops = sim.vm.member(sim.vm.globals, sim.vm.idOf("CROP"));
assert(Array.isArray(crops));
let checked = 0;
let strips = 0;
for (let world = 0; world < 3; world++) {
  if (world) session.run("press down; frames 27");
  for (let stop = 0; stop < 4; stop++) {
    if (stop) session.run("swipe up; frames 42");
    const key = world * 64 + stop * 16;
    assert.equal(field("key"), key);
    assert.equal(field("row"), 24);
    session.run("frames 12; expect view.rayRow == 6");
    const rays = live("shafts", 128);
    for (let row = 0; row < 6; row++) {
      const strip = source("Ray" + key + "Row" + row);
      for (let j = 0; j < strip.px.length; j++)
        assert.equal(index(rays.px[row * strip.px.length + j]!), canonical(strip.px[j]!));
    }
    const map = Array.from({ length: 12 }, (_, i) => source("Light" + key + "Row" + i * 39));
    const bands = field("bands");
    assert(Array.isArray(bands));
    assert.equal(bands.length, 18);
    const mask = live("shadowBuf").px;
    for (let i = 0; i < bands.length; i += 2) {
      const rect: number = Number(bands[i]);
      const x = rect & 511,
        y = (rect >> 9) & 511;
      const w = (rect >> 18) & 511,
        h = rect >> 27;
      const amplitude: number = Number(bands[i + 1]) >> 8;
      assert(amplitude >= 1 && amplitude <= 3);
      assert(x >= 4 && x + w + 4 <= 466 && y + h <= 466 && w > 0 && h > 0);
      for (let j = y; j < y + h; j++)
        for (let u = x - 4; u < x + w + 4; u++)
          assert(index(mask[j * 466 + u]!) >= 113, "dry reflection at " + [key, u, j]);
      strips++;
    }
    const original = buffer("panorama").canvas.px.slice();
    session.run("press up; frames 10; expect view.sealRows == 8");
    const changed = buffer("panorama").canvas.px;
    let affected = 0;
    for (let i = 0; i < original.length; i++) {
      if (changed[i] === original[i]) continue;
      const x = i % 466, y = Math.floor(i / 466);
      assert(x >= 89 && x < 377 && y >= 89 && y < 377);
      affected++;
    }
    assert(affected > 5000);
    session.run("press up; frames 10; expect view.sealRows == 0");
    assert(buffer("panorama").canvas.px.every((c, i) => c === original[i]));
    for (let k = 0; k < 3; k++) {
      session.run("press enter; frames 3");
      const before = buffer("shadowBuf").palette!.slice(113);
      session.run("frames 8");
      const pixels = live("shadowBuf").px;
      const after = buffer("shadowBuf").palette!.slice(113);
      assert(after.filter((v, i) => (v & 0xf8fcf8) !== (before[i]! & 0xf8fcf8)).length > 100);
      let offset = 0;
      for (const row of map) for (const c of row.px) assert.equal(index(pixels[offset++]!), canonical(c));
      assert.equal(offset, pixels.length);
      const id = Number(field("costumeId"));
      const hero = live("charBuf");
      const image = pages[id >> 2]!;
      const top: number = Number(crops[id >> 2]);
      for (let y = 0; y < 128; y++)
        for (let x = 0; x < 128; x++) {
          const pixel: number = y < top || y >= top + image.h ? 0 : image.get(x + 128 * (id % 4), y - top);
          const actual = hero.get(x, y);
          assert.equal(index(actual), canonical(pixel));
          assert.equal(actual >>> 24, canonical(pixel) === 0 ? 0 : 255);
        }
      checked += pixels.length + hero.px.length;
    }
  }
}
assert(!sim.crash);
assert.deepEqual(sim.warnings, []);
console.log({
  checked,
  strips,
  heap: sim.memoryUsed(),
  peakHeap: sim.peakHeap,
  locked: sim.graphicsPoolLive(),
  poolPeak: sim.graphicsPoolPeak,
});
