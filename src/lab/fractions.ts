import type { Pixels } from "./dots.ts";

const CELL = 24, SHOWN = CELL - 2, PLACES = 8;
const CALLS = ["fillRectangle", "drawRectangle", "fillRoundedRectangle", "drawRoundedRectangle", "drawLine", "fillCircle", "drawCircle", "drawArc", "fillEllipse", "fillPolygon",
  "setClip", "drawPoint", "drawBitmap", "drawBitmap2", "drawScaledBitmap", "drawOffsetBitmap", "drawText", "setPenWidth", "drawEllipse", "drawBitmap2 with a transform",
  ...["fillRectangle", "drawRectangle", "fillRoundedRectangle", "drawRoundedRectangle", "drawLine", "fillCircle", "drawCircle", "drawArc", "fillEllipse", "fillPolygon"].map((call) => `anti-aliased ${call}`)];
const ON_SCREEN = ["4", "4.25", "4.5", "4.75", "4.99", "size 10.5", "size 10.75", "4.5, size 10.75"], IN_BUFFER = ["4", "4.5", "4.75", "size 10.5", "size 10.75", "-3", "-3.5", "-3.75"];
const WHOLE_IN_BUFFER = [0, 0, 0, 0, 0, 5, 5, 5];

export const FRACTIONS_LOG = "FRACTIONS";

export interface FractionCell {
  call: string;
  on: "screen" | "buffer";
  place: string;
  px: number[];
  whole: number[];
  isWhole: boolean;
}

/** MJ Fractions' layout (fixtures/fractions), worked out from the size of the screen as the app does. */
function layout(w: number, h: number) {
  const radius = Math.min(w >> 1, h >> 1);
  const lines = (across: number) => {
    const half = (across * PLACES * CELL) / 2;
    return half < radius ? Math.trunc((2 * Math.sqrt(radius * radius - half * half)) / CELL) : 0;
  };
  const across = 2 * lines(2) > lines(1) ? 2 : 1, down = lines(across), strips = across * down;
  return { across, strips, pages: Math.ceil((2 * CALLS.length) / strips), left: (w >> 1) - (across * PLACES * CELL) / 2, top: (h >> 1) - (down * CELL) / 2 };
}

export const fractionPages = (w: number, h: number) => layout(w, h).pages;

const rgb = (p: number) => p & 0xffffff;
const isWhite = (p: number) => [0, 8, 16].every((shift) => ((p >>> shift) & 255) > 240);
const isBlue = (p: number) => (p & 255) > 200 && ((p >>> 16) & 255) < 40;

/** Which page a picture shows, from the row of white marks at its top. */
export function fractionPage({ w, h, px }: Pixels): number | undefined {
  const { pages } = layout(w, h), from = (w >> 1) - pages * 4;
  const marks = Array.from({ length: pages }, (_, i) => px[15 * w + from + i * 8 + 1]!);
  const shown = marks.filter(isWhite).length;
  if (!shown || !isBlue(px[9 * w + (w >> 1)]!) || !marks.every((p, i) => (i < shown ? isWhite(p) : isBlue(p)))) return undefined;
  return shown - 1;
}

export function fractionCells({ w, h, px }: Pixels, page: number): FractionCell[] {
  const { across, strips, left, top } = layout(w, h), cells: FractionCell[] = [];
  for (let n = 0; n < strips; n++) {
    const strip = page * strips + n;
    if (strip >= 2 * CALLS.length) break;
    const inBuffer = strip >= CALLS.length;
    const pixels = Array.from({ length: PLACES }, (_, i) => {
      const x0 = left + ((n % across) * PLACES + i) * CELL, y0 = top + Math.trunc(n / across) * CELL;
      return Array.from({ length: SHOWN * SHOWN }, (_, at) => rgb(px[(y0 + Math.trunc(at / SHOWN)) * w + x0 + (at % SHOWN)]!));
    });
    pixels.forEach((mine, i) => {
      const whole = inBuffer ? WHOLE_IN_BUFFER[i]! : 0;
      cells.push({ call: CALLS[strip % CALLS.length]!, on: inBuffer ? "buffer" : "screen", place: (inBuffer ? IN_BUFFER : ON_SCREEN)[i]!, px: mine, whole: pixels[whole]!, isWhole: whole === i });
    });
  }
  return cells;
}

const differing = (a: number[], b: number[]) => a.reduce((n, p, i) => n + (p === b[i] ? 0 : 1), 0);
// A 16-bit screenshot spreads white to 0xFFFFFF, and mj's screen keeps it at 0xF8FCF8.
const SAME_SHADE = 8;
const far = (a: number, b: number) => [0, 8, 16].some((shift) => Math.abs(((a >>> shift) & 255) - ((b >>> shift) & 255)) > SAME_SHADE);
const differingInMj = (watch: number[], mj: number[]) => watch.reduce((n, p, i) => n + (far(p, mj[i]!) ? 1 : 0), 0);
export const KEEPS_FRACTIONS = "drawBitmap2 with a transform";
export const unlikeWhole = (cells: FractionCell[]) => cells.filter((c) => c.call !== KEEPS_FRACTIONS && differing(c.px, c.whole) > 0);

export function fractionsReport(watch: Map<number, Pixels>, mj: Pixels[]): string {
  const missing = mj.map((_, page) => page).filter((page) => !watch.has(page)).map((page) => page + 1);
  const theirs = [...watch].sort(([a], [b]) => a - b).flatMap(([page, shot]) => fractionCells(shot, page).map((cell) => ({ cell, ours: fractionCells(mj[page]!, page).find((c) => c.call === cell.call && c.on === cell.on && c.place === cell.place)! })));
  const dropping = theirs.filter(({ cell }) => cell.call !== KEEPS_FRACTIONS && !cell.isWhole), kept = unlikeWhole(dropping.map(({ cell }) => cell));
  const out = [
    `MJ Fractions: ${watch.size} of ${mj.length} pages${missing.length ? `; no screenshot of page ${missing.join(", ")}` : ""}`,
    `the watch draws ${dropping.length - kept.length} of ${dropping.length} fractional cells exactly as the whole-number one`,
    ...kept.map((c) => `  ${c.call} on the ${c.on} at ${c.place}: ${differing(c.px, c.whole)} pixels differ from the whole-number one`),
  ];
  const moved = theirs.filter(({ cell }) => cell.call === KEEPS_FRACTIONS && !cell.isWhole && !cell.place.startsWith("size"));
  if (moved.length) out.push(`${KEEPS_FRACTIONS}: ${moved.filter(({ cell }) => differing(cell.px, cell.whole) > 0).length} of ${moved.length} fractional places look different from the whole one`);
  const apart = theirs.filter(({ cell, ours }) => differingInMj(cell.px, ours.px) > 0);
  out.push(`${theirs.length - apart.length} of ${theirs.length} cells are the same in mj`);
  for (const [name, cells] of Map.groupBy(apart, ({ cell }) => `${cell.call} on the ${cell.on}`)) out.push(`  ${name}: ${cells.map(({ cell, ours }) => `${cell.place} ${differingInMj(cell.px, ours.px)}`).join(", ")} pixels`);
  return out.join("\n");
}
