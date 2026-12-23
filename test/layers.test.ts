import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodePNG } from "../src/gfx/canvas.ts";
import { Session } from "../src/session.ts";
import { LayerExport, type LayerIndex, parseMargin, parseSplit, type Split } from "../src/tools/layers.ts";
import { type SharedApp, sharedPrg } from "./fixtures.ts";

const tmp = mkdtempSync(join(tmpdir(), "mj-layers-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function exported(name: string, split: Split, values: string[] = [], { app = "fixtures/basic", margin = 0 }: { app?: SharedApp; margin?: number } = {}) {
  const dir = join(tmp, name), session = new Session(sharedPrg(app));
  const layers = new LayerExport(session.sim, dir, { fps: 10, split, margin, values, stopped: () => false });
  session.start();
  session.run("wait 1s");
  const index = layers.finish(session.sim, session.sim.clock);
  return { dir, index, session };
}

test("the layers stack back into the frame the watch showed", () => {
  const { dir, index, session } = exported("stack", "fn");
  const { px, w, h } = session.sim.screen, last = index.images.length - 1;
  const stack = Array.from({ length: w * h }, () => [0, 0, 0]);
  for (const { folder } of index.layers) {
    const picture = decodePNG(readFileSync(join(dir, folder, `${String(last).padStart(5, "0")}.png`)));
    picture.px.forEach((c, i) => {
      const alpha = (c >>> 24) / 255;
      stack[i] = [16, 8, 0].map((shift, k) => ((c >>> shift) & 255) * alpha + stack[i]![k]! * (1 - alpha));
    });
  }
  const worst = stack.reduce((most, rgb, i) => Math.max(most, ...[16, 8, 0].map((shift, k) => Math.abs(rgb[k]! - ((px[i]! >>> shift) & 255)))), 0);
  expect(worst).toBeLessThanOrEqual(2);
  expect(index.stacked.worstChannel).toBeLessThanOrEqual(2);
});

test("every layer has a picture for every tick, and the index says what is in it", () => {
  const { dir, index, session } = exported("ticks", "fn");
  expect(index.images.length).toBeGreaterThan(5);
  for (const layer of index.layers) {
    expect(readdirSync(join(dir, layer.folder))).toHaveLength(index.images.length);
    expect(layer.images).toHaveLength(index.images.length);
    for (const source of layer.source) expect(source).toMatch(/^\w+\.mc:\d+$/);
  }
  const written = JSON.parse(readFileSync(join(dir, "layers.json"), "utf8")) as LayerIndex;
  expect(written.layers.map((l) => l.name)).toEqual(index.layers.map((l) => l.name));
  const plain = new Session(sharedPrg("fixtures/basic"));
  plain.start();
  plain.run("wait 1s");
  expect(session.sim.clock).toBe(plain.sim.clock);
  expect(session.sim.screen.px).toEqual(plain.sim.screen.px);
});

test("--by draw has a layer for each call, at least as many as by function", () => {
  const byDraw = exported("draw", "draw").index, byFn = exported("fn", "fn").index;
  expect(byDraw.layers.length).toBeGreaterThanOrEqual(byFn.layers.length);
  for (const layer of byDraw.layers) for (const image of layer.images) if (image) expect(image.draws).toBe(1);
  expect(() => parseSplit("colour")).toThrow("--by takes fn, line, draw");
});

test("a margin adds what was drawn past the screen's edge and changes nothing inside it", () => {
  const app = "demos/raycrawl", margin = 40;
  const near = exported("near", "fn", [], { app }), far = exported("far", "fn", [], { app, margin });
  const { w, h } = near.session.sim.screen, wide = w + 2 * margin;
  expect(far.session.sim.clock).toBe(near.session.sim.clock);
  expect(far.session.sim.screen.px).toEqual(near.session.sim.screen.px);
  expect(far.session.sim.screen.overscan).toBeUndefined();
  expect(far.index).toMatchObject({ width: w, height: h, margin, stacked: near.index.stacked });
  let outside = 0;
  for (const layer of far.index.layers) {
    const file = `${String(far.index.images.length - 1).padStart(5, "0")}.png`, picture = decodePNG(readFileSync(join(far.dir, layer.folder, file)));
    expect([picture.w, picture.h]).toEqual([wide, h + 2 * margin]);
    const inside = new Uint32Array(w * h);
    picture.px.forEach((c, i) => {
      const x = (i % wide) - margin, y = Math.floor(i / wide) - margin;
      if (x >= 0 && x < w && y >= 0 && y < h) inside[y * w + x] = c;
      else if (c >>> 24) outside++;
    });
    const same = near.index.layers.find((l) => l.name === layer.name);
    const expected = same ? decodePNG(readFileSync(join(near.dir, same.folder, file))).px : new Uint32Array(w * h);
    expect(Buffer.from(inside.buffer).equals(Buffer.from(expected.buffer))).toBe(true);
  }
  expect(outside).toBeGreaterThan(0);
  for (const bad of ["-1", "2.5", "wide", "1001"]) expect(() => parseMargin(bad)).toThrow("--margin takes whole pixels");
});

test("an export replaces its own folder and refuses any other", () => {
  const first = exported("again", "draw").index, second = exported("again", "fn");
  expect(readdirSync(second.dir).sort()).toEqual([...second.index.layers.map((l) => l.folder), "layers.json"].sort());
  expect(first.layers.length).toBeGreaterThan(0);
  const session = new Session(sharedPrg("fixtures/basic")), mine = mkdtempSync(join(tmp, "mine-"));
  writeFileSync(join(mine, "notes.txt"), "keep");
  expect(() => new LayerExport(session.sim, mine, { fps: 10, split: "fn", values: [], stopped: () => false })).toThrow("has other files in it");
  expect(readFileSync(join(mine, "notes.txt"), "utf8")).toBe("keep");
});

test("an export that failed halfway doesn't block the next one", () => {
  expect(() => exported("retry", "fn", ["view.mNoSuchThing"])).toThrow("mNoSuchThing");
  const { dir, index } = exported("retry", "fn");
  expect(readdirSync(dir)).toHaveLength(index.layers.length + 1);
});

test("a value that is never there is an error, not a gap", () => {
  expect(() => exported("values", "fn", ["view.mNoSuchThing"])).toThrow("nothing in the recording is called view.mNoSuchThing");
});
