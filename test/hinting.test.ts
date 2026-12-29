import { expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Font } from "../src/gfx/font.ts";
import { ciqHome } from "../src/sim/profile.ts";

const FONTS = join(ciqHome(), "Fonts"), hasFonts = existsSync(join(FONTS, "Roboto-Regular.ttf"));
const roboto = (emPx: number) => new Font({ file: join(FONTS, "Roboto-Regular.ttf"), emPx });

function rowsOf(font: Font, letter: string) {
  const { shape, oy } = font.glyph(letter.codePointAt(0)!), { w, h, hits } = shape!;
  const most = Array.from({ length: h }, (_, y) => Math.max(...hits.subarray(y * w, y * w + w)));
  const top = most.findIndex((n) => n > 0), end = most.findLastIndex((n) => n > 0) + 1;
  return { above: -(oy + top), below: oy + end, isTopSolid: most[top] === 8, isEndSolid: most[end - 1] === 8 };
}

test.skipIf(!hasFonts)("a straight letter's flat top and foot fill whole rows, from 16 to 81 px", () => {
  const sizes = Array.from({ length: 66 }, (_, i) => i + 16);
  expect(sizes.filter((size) => {
    const { below, isTopSolid, isEndSolid } = rowsOf(roboto(size), "H");
    return below !== 0 || !isTopSolid || !isEndSolid;
  })).toEqual([]);
});

test.skipIf(!hasFonts)("an accent sits a whole number of rows above the letter it's on", () => {
  for (const size of [31, 40, 45, 83]) {
    const font = roboto(size), plain = font.glyph("e".codePointAt(0)!), accented = font.glyph("é".codePointAt(0)!);
    const foot = (g: typeof plain, rows: number) => Array.from(g.shape!.hits.subarray(g.shape!.w * (-rows - g.oy), g.shape!.w * -g.oy)).filter((n) => n > 0);
    const rows = Math.floor(size / 3);
    expect(foot(accented, rows)).toEqual(foot(plain, rows));
    expect(accented.oy).toBeLessThan(plain.oy);
  }
});

test.skipIf(!hasFonts)("every letter of every font Garmin installs can be drawn", () => {
  const letters = Array.from({ length: 0x17f - 0x21 }, (_, i) => i + 0x21);
  for (const name of readdirSync(FONTS).filter((f) => f.endsWith(".ttf")))
    for (const emPx of [13, 45]) {
      const font = new Font({ file: join(FONTS, name), emPx });
      expect(() => letters.forEach((cp) => font.glyph(cp))).not.toThrow();
    }
}, 60_000);
