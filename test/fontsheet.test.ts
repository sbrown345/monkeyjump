import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { edgePage, edgesReport } from "../src/lab/edges.ts";
import { mjFontSheet } from "../src/lab/lab.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE, installedDevices, loadProfile } from "../src/sim/profile.ts";
import { vectorFontFile } from "../src/toybox/graphics.ts";
import { sharedPrg } from "./fixtures.ts";
import { otherMeasuredWatches } from "./other-watches.ts";

const FONTSHEET = join(import.meta.dir, "../fixtures/fontsheet");

function prgFor(device: string) {
  if (device === DEFAULT_DEVICE) return sharedPrg("fixtures/fontsheet");
  const built = buildCold(FONTSHEET, { device, out: join(mkdtempSync(join(tmpdir(), "mj-fontsheet-")), "FontSheet.prg") });
  if (!built.ok) throw new Error(built.raw);
  return built.prg!;
}

test.each([DEFAULT_DEVICE, ...otherMeasuredWatches()])("on the %s FontSheet draws every face the watch has, tells its pages apart and closes", (device) => {
  const { pages, cases, metrics } = mjFontSheet(prgFor(device), device), names = metrics.map((l) => l.split(" ")[1]);
  expect(pages.map((page) => edgePage(page, pages.length))).toEqual(pages.map((_, i) => i));
  expect(Object.keys(loadProfile(device).faces).filter((face) => !names.includes(face))).toEqual([]);
  expect(edgesReport(new Map(pages.entries()), pages, cases, "FontSheet", "texts")).toBe(`FontSheet: ${pages.length} of ${pages.length} pages\n${cases.length} of ${cases.length} texts are the same in mj`);
});

test("FontSheet's report names a text the watch draws differently", () => {
  const { pages, cases } = mjFontSheet(prgFor(DEFAULT_DEVICE), DEFAULT_DEVICE), one = cases.find((c) => c.page === 5)!, page = pages[5]!, px = page.px.slice();
  px[(one.y + 1) * page.w + one.x + 1] = 0xffff0000;
  expect(edgesReport(new Map([[5, { ...page, px }]]), pages, cases, "FontSheet", "texts")).toContain(`  ${one.name}: 1 pixels, by up to 255 of 255`);
});

test("FontSheet asks for every face of every watch this computer has", () => {
  const source = readFileSync(join(FONTSHEET, "source/FontSheetApp.mc"), "utf8");
  const faces = new Set(installedDevices().flatMap((device) => Object.keys(loadProfile(device).faces)));
  const onlyOnABikeComputer = ["DejaVuGarmin_Rec_with_bionic_numbers", "RobotoCondensed-Bold"];
  expect([...faces].filter((face) => !source.includes(`["${face}",`) && !onlyOnABikeComputer.includes(face))).toEqual([]);
});

test("getVectorFont knows the faces in the watch's own list, spelled as they are there (Garmin's simulator, SDK 9.3)", () => {
  const { sim } = new Session(prgFor(DEFAULT_DEVICE), { deviceId: DEFAULT_DEVICE });
  sim.profile.faces = { RobotoMedium: "/fonts/Roboto-Medium-Outdoor.ttf" };
  expect(vectorFontFile(sim, ["Roboto", "RobotoMedium"])).toBe("/fonts/Roboto-Medium-Outdoor.ttf");
  for (const face of ["robotomedium", "Roboto-Medium", "Swiss721Bold", "constructor"]) expect(vectorFontFile(sim, [face])).toBeNull();
});
