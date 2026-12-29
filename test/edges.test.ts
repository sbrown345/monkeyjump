import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { decodePNG } from "../src/gfx/canvas.ts";
import { edgePage, edgesApart, edgesReport } from "../src/lab/edges.ts";
import { edgePicture, mjEdges } from "../src/lab/lab.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { sharedPrg } from "./fixtures.ts";
import { otherMeasuredWatches } from "./other-watches.ts";

function prgFor(device: string) {
  if (device === DEFAULT_DEVICE) return sharedPrg("fixtures/edges");
  const built = buildCold(join(import.meta.dir, "../fixtures/edges"), { device, out: join(mkdtempSync(join(tmpdir(), "mj-edges-")), "Edges.prg") });
  if (!built.ok) throw new Error(built.raw);
  return built.prg!;
}

test.each([DEFAULT_DEVICE, ...otherMeasuredWatches()])("on the %s MJ Edges shows every shape once, tells its pages apart and closes", (device) => {
  const { pages, cases } = mjEdges(prgFor(device), device);
  expect(pages.map((page) => edgePage(page, pages.length))).toEqual(pages.map((_, i) => i));
  expect(new Set(cases.map((c) => c.name)).size).toBe(cases.length);
  expect(new Set(cases.map((c) => c.page)).size).toBe(pages.length);
  expect(edgesReport(new Map(pages.entries()), pages, cases)).toBe(`MJ Edges: ${pages.length} of ${pages.length} pages\n${cases.length} of ${cases.length} shapes are the same in mj`);
}, 60_000);

test.each([DEFAULT_DEVICE, ...otherMeasuredWatches()].filter((device) => existsSync(edgePicture(device, 0))))("on the %s mj's shapes and letters have the edges in the watch's own pictures, to a few shades", (device) => {
  const { pages, cases } = mjEdges(prgFor(device), device), watch = new Map(pages.map((_, page) => [page, decodePNG(readFileSync(edgePicture(device, page)))]));
  const apart = edgesApart(watch, pages, cases), letters = apart.filter((c) => c.name.startsWith("drawText"));
  expect(apart.filter((c) => c.pixels > 50 || c.worst > 170)).toEqual([]);
  expect(apart.reduce((sum, c) => sum + c.pixels, 0)).toBeLessThan(1750);
  expect(letters.filter((c) => c.pixels > 6)).toEqual([]);
}, 60_000);

test("the report names a shape the watch draws differently, and a page without a screenshot", () => {
  const { pages, cases } = mjEdges(prgFor(DEFAULT_DEVICE), DEFAULT_DEVICE), [{ x, y, name }] = cases as [(typeof cases)[number]], first = pages[0]!;
  const px = first.px.slice();
  px[(y + 40) * first.w + x + 40] = 0xff808080;
  const report = edgesReport(new Map([[0, { ...first, px }]]), pages, cases);
  expect(report).toContain("no screenshot of page 2, 3");
  expect(report).toContain(`  ${name}: 1 pixels, by up to 128 of 255`);
}, 60_000);
