import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { decodePNG } from "../src/gfx/canvas.ts";
import { fractionCells, fractionPage, fractionPages, fractionsReport, KEEPS_FRACTIONS, unlikeWhole } from "../src/lab/fractions.ts";
import { mjFractionPages } from "../src/lab/lab.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { sharedPrg } from "./fixtures.ts";
import { otherMeasuredWatches } from "./other-watches.ts";

function prgFor(device: string) {
  if (device === DEFAULT_DEVICE) return sharedPrg("fixtures/fractions");
  const built = buildCold(join(import.meta.dir, "../fixtures/fractions"), { device, out: join(mkdtempSync(join(tmpdir(), "mj-fractions-")), "Fractions.prg") });
  if (!built.ok) throw new Error(built.raw);
  return built.prg!;
}

test.each([DEFAULT_DEVICE, ...otherMeasuredWatches()])("on the %s every drawing call cuts positions and sizes to whole pixels, towards zero, as Garmin's simulator does", (device) => {
  const pages = mjFractionPages(prgFor(device), device);
  expect(pages.map(fractionPage)).toEqual(pages.map((_, page) => page));
  expect(pages).toHaveLength(fractionPages(pages[0]!.w, pages[0]!.h));
  const cells = pages.flatMap(fractionCells);
  expect(unlikeWhole(cells).map((c) => `${c.call} on the ${c.on} at ${c.place}`)).toEqual([]);
  expect(cells.filter((c) => c.on === "screen" && c.isWhole && new Set(c.px).size < 2).map((c) => c.call)).toEqual([]);
  expect(cells.some((c) => c.call === KEEPS_FRACTIONS && c.px.some((p, i) => p !== c.whole[i]))).toBe(true);
}, 60_000);

test("the fenix 9 Pro cut them to whole pixels too (firmware 8.26), and mj draws its rectangles and pictures the same", () => {
  const watch = new Map([0, 1, 2].map((page) => [page, decodePNG(readFileSync(join(import.meta.dir, `../fixtures/fractions/watch-page${page + 1}.png`)))]));
  expect([...watch].map(([, shot]) => fractionPage(shot))).toEqual([0, 1, 2]);
  const report = fractionsReport(watch, mjFractionPages(prgFor(DEFAULT_DEVICE), DEFAULT_DEVICE));
  expect(report).toContain("the watch draws 377 of 377 fractional cells exactly as the whole-number one");
  expect(report).not.toMatch(/^  .*(fillRectangle|drawRectangle|setClip|drawPoint|Bitmap)/m);
}, 60_000);

test("the report names a page without a screenshot, and a call that moves with a fraction", () => {
  const mj = mjFractionPages(prgFor(DEFAULT_DEVICE), DEFAULT_DEVICE), [first] = mj, { w } = first!;
  expect(fractionsReport(new Map(mj.entries()), mj)).toContain(`480 of 480 cells are the same in mj`);
  const px = first!.px.slice(), at = px.findIndex((p, i) => (p & 0xffffff) === 0 && (px[i + 1]! & 0xffffff) === 0 && i > 100 * w);
  px[at + 24] = 0xff888888;
  const report = fractionsReport(new Map([[0, { ...first!, px }]]), mj);
  expect(report).toContain("no screenshot of page 2, 3");
  expect(report).toMatch(/fillRectangle on the screen at 4\.25: 1 pixels differ/);
}, 60_000);
