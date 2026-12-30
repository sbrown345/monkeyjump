import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { decodePNG } from "../src/gfx/canvas.ts";
import { edgePage, edgesApart, edgesReport } from "../src/lab/edges.ts";
import { fontPicture, fontSizes, mjFontSheet } from "../src/lab/lab.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE, installedDevices, loadProfile } from "../src/sim/profile.ts";
import { vectorFont } from "../src/toybox/graphics.ts";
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
  expect(vectorFont(sim, ["Roboto", "RobotoMedium"])?.file).toBe("/fonts/Roboto-Medium-Outdoor.ttf");
  for (const face of ["robotomedium", "Roboto-Medium", "Swiss721Bold", "constructor"]) expect(vectorFont(sim, [face])).toBeNull();
});

// Garmin's files leave out the watch's own BionicSemiBold, and the font its Arabic, Hebrew and Armenian faces take Latin letters from.
const NEEDS_A_FONT_GARMIN_LEAVES_OUT = /^(BionicSemiBold|NotoNaskhArabic|NotoSans(Hebrew|Armenian))/;

test.each([DEFAULT_DEVICE, ...otherMeasuredWatches()].filter((device) => existsSync(fontPicture(device, 0))))("on the %s mj's text has the sizes, places, colours and edges of the watch's own pictures", (device) => {
  const { pages, cases, metrics } = mjFontSheet(prgFor(device), device), watch = new Map(pages.map((_, page) => [page, decodePNG(readFileSync(fontPicture(device, page)))]));
  const ofKnownFonts = (lines: string[]) => lines.filter((l) => !NEEDS_A_FONT_GARMIN_LEAVES_OUT.test(l.split(" ")[1]!));
  expect(ofKnownFonts(metrics)).toEqual(ofKnownFonts(readFileSync(fontSizes(device), "utf8").trim().split("\n")));
  const { faces } = loadProfile(device), drawn = metrics.map((l) => l.split(" ")[1]!).filter((face) => Object.hasOwn(faces, face)), onFacesPage = cases.filter((c) => c.page === pages.length - 2);
  expect(onFacesPage.length).toBe(drawn.length);
  const unknown = new Set(onFacesPage.filter((_, i) => NEEDS_A_FONT_GARMIN_LEAVES_OUT.test(drawn[i]!)).map((c) => c.name));
  const apart = edgesApart(watch, pages, cases).filter((c) => !unknown.has(c.name));
  expect(apart.filter((c) => c.pixels > 35 || c.worst > 100)).toEqual([]);
  expect(apart.reduce((sum, c) => sum + c.pixels, 0)).toBeLessThan(540);
});
