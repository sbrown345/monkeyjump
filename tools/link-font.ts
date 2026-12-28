// Draws Fredoka, the lettering of mj's name and Watch Games, as bitmap fonts for MJ Link.
//   bun tools/link-font.ts
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "opentype.js";
import { Canvas, encodePNG } from "../src/gfx/canvas.ts";
import { flatten } from "../src/gfx/font.ts";
import { Raster } from "../src/gfx/raster.ts";

/** Line heights in pixels, close under those of the system fonts on the watches in the manifest. LinkApp.mc lists them too. */
const HEIGHTS = [13, 19, 22, 29, 34, 37, 43, 47];
const PACKAGE = join(import.meta.dir, "../node_modules/@fontsource/fredoka"), OUT = join(import.meta.dir, "../controller/resources/fonts");
const SHARPER = 8, GAP = 1, ATLAS_WIDTH = 256;
const LETTERS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));

const file = readFileSync(join(PACKAGE, "files/fredoka-latin-500-normal.woff"));
const font = parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const { ascender, descender } = font.tables.hhea;

function draw(letter: string, em: number) {
  const glyph = font.charToGlyph(letter), contours = flatten(glyph.getPath(0, 0, em * SHARPER).commands), xs = contours.flatMap((c) => c.filter((_, i) => i % 2 === 0)), ys = contours.flatMap((c) => c.filter((_, i) => i % 2 === 1));
  const advance = Math.round((glyph.advanceWidth ?? 0) * em / font.unitsPerEm);
  if (!xs.length) return { letter, advance, left: 0, top: 0, w: 1, h: 1, alpha: [0] };
  const [left, top, right, bottom] = [Math.floor(Math.min(...xs) / SHARPER), Math.floor(Math.min(...ys) / SHARPER), Math.ceil(Math.max(...xs) / SHARPER), Math.ceil(Math.max(...ys) / SHARPER)];
  const w = right - left, h = bottom - top, big = new Canvas(w * SHARPER, h * SHARPER);
  big.px.fill(0xff000000);
  new Raster(big).fill(contours.map((c) => c.map((v, i) => v - (i % 2 ? top : left) * SHARPER)), { color: 0xffffffff }, false, "non-zero");
  const alpha = Array.from({ length: w * h }, (_, at) => {
    let lit = 0;
    for (let y = 0; y < SHARPER; y++) for (let x = 0; x < SHARPER; x++) lit += big.px[(Math.floor(at / w) * SHARPER + y) * big.w + (at % w) * SHARPER + x]! & 1;
    return Math.round(255 * lit / SHARPER ** 2);
  });
  return { letter, advance, left, top, w, h, alpha };
}

function write(height: number) {
  const em = height * font.unitsPerEm / (ascender - descender), base = Math.round(ascender * em / font.unitsPerEm), name = `fredoka${height}`;
  let x = 0, y = 0;
  const placed = LETTERS.map((letter) => {
    const glyph = draw(letter, em);
    if (x + glyph.w > ATLAS_WIDTH) { x = 0; y += height + GAP; }
    const at = { ...glyph, x, y };
    x += glyph.w + GAP;
    return at;
  });
  const atlas = new Canvas(ATLAS_WIDTH, y + height + GAP);
  atlas.px.fill(0xff000000);
  for (const g of placed) g.alpha.forEach((a, i) => { atlas.px[(g.y + Math.floor(i / g.w)) * ATLAS_WIDTH + g.x + i % g.w] = (0xff000000 | a * 0x10101) >>> 0; });
  writeFileSync(join(OUT, `${name}.png`), encodePNG(atlas.w, atlas.h, atlas.px, false));
  writeFileSync(join(OUT, `${name}.fnt`), [
    `info face="Fredoka" size=${height} bold=0 italic=0 charset="" unicode=1 stretchH=100 smooth=1 aa=1 padding=0,0,0,0 spacing=${GAP},${GAP} outline=0`,
    `common lineHeight=${height} base=${base} scaleW=${atlas.w} scaleH=${atlas.h} pages=1 packed=0 alphaChnl=0 redChnl=4 greenChnl=4 blueChnl=4`,
    `page id=0 file="${name}.png"`,
    `chars count=${placed.length}`,
    ...placed.map((g) => `char id=${g.letter.charCodeAt(0)} x=${g.x} y=${g.y} width=${g.w} height=${g.h} xoffset=${g.left} yoffset=${base + g.top} xadvance=${g.advance} page=0 chnl=15`),
  ].join("\n") + "\n");
}

mkdirSync(OUT, { recursive: true });
for (const height of HEIGHTS) write(height);
writeFileSync(join(OUT, "fonts.xml"), `<fonts>\n${HEIGHTS.map((h) => `    <font id="Fredoka${h}" filename="fredoka${h}.fnt" antialias="true"/>`).join("\n")}\n</fonts>\n`);
copyFileSync(join(PACKAGE, "LICENSE"), join(OUT, "OFL.txt"));
