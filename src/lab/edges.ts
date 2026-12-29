import type { Pixels } from "./dots.ts";

const SHOWN = 46;
const SMOOTH = 1, SEE_THROUGH = 2, TEXTURED = 4;

export const EDGES_LOG = "EDGES";

export interface EdgeCase { page: number; x: number; y: number; w: number; h: number; name: string }

/** The cells of MJ Edges (fixtures/edges), from the "C page x y call pen how [arguments]" lines it prints as it draws them. */
export function edgeCases(log: string[]): EdgeCase[] {
  const cases = new Map<string, EdgeCase>();
  for (const line of log) {
    const [, page, x, y, call, pen, how, args] = /^C (\d+) (\d+) (\d+) (\w+) (\d+) (\d+) (\[.*\])$/.exec(line) ?? [];
    if (!page) continue;
    const kinds = [Number(how) & SMOOTH && "anti-aliased", Number(how) & SEE_THROUGH && "see-through", Number(how) & TEXTURED && "textured"].filter(Boolean);
    cases.set(`${page} ${x} ${y}`, { page: Number(page) - 1, x: Number(x), y: Number(y), w: SHOWN, h: SHOWN, name: [...kinds, call, args, ...(pen === "1" ? [] : [`pen ${pen}`])].join(" ") });
  }
  return [...cases.values()];
}

/** The texts of FontSheet (fixtures/fontsheet), from the "T page x y w h text" lines it prints as it draws them. */
export function textCases(log: string[]): EdgeCase[] {
  const cases = new Map<string, EdgeCase>();
  for (const line of log) {
    const [, page, x, y, w, h, text] = /^T (\d+) (-?\d+) (-?\d+) (\d+) (\d+) (.*)$/.exec(line) ?? [];
    if (page) cases.set(line, { page: Number(page) - 1, x: Number(x), y: Number(y), w: Number(w), h: Number(h), name: `page ${page} at ${x},${y}: ${text!.split("\n")[0]}` });
  }
  return [...cases.values()];
}

const channels = (p: number) => [(p >>> 16) & 255, (p >>> 8) & 255, p & 255] as const;
const isWhite = (p: number) => channels(p).every((c) => c > 240);
const isGreen = (p: number) => { const [r, g, b] = channels(p); return g > 200 && r < 40 && b < 40; };

/** Which page a picture shows, from the row of white marks at its top. */
export function edgePage({ w, px }: Pixels, pages: number): number | undefined {
  const marks = Array.from({ length: pages }, (_, i) => px[15 * w + (w >> 1) - pages * 4 + i * 8 + 1]!), shown = marks.filter(isWhite).length;
  return shown && isGreen(px[9 * w + (w >> 1)]!) && marks.every((p, i) => (i < shown ? isWhite(p) : isGreen(p))) ? shown - 1 : undefined;
}

// A 16-bit screenshot spreads white to 0xFFFFFF, and mj's screen keeps it at 0xF8FCF8.
const SAME_SHADE = 8;

export function edgesApart(watch: Map<number, Pixels>, mj: Pixels[], cases: EdgeCase[]): { name: string; pixels: number; worst: number }[] {
  return cases.filter((c) => watch.has(c.page)).flatMap(({ page, x, y, w, h, name }) => {
    const theirs = watch.get(page)!, ours = mj[page]!;
    let pixels = 0, worst = 0;
    for (let row = Math.max(0, y); row < Math.min(ours.h, y + h); row++) for (let column = Math.max(0, x); column < Math.min(ours.w, x + w); column++) {
      const i = row * ours.w + column, a = channels(theirs.px[i]!), b = channels(ours.px[i]!);
      const by = Math.max(...a.map((c, k) => Math.abs(c - b[k]!)));
      if (by > SAME_SHADE) pixels++;
      worst = Math.max(worst, by);
    }
    return pixels ? [{ name, pixels, worst }] : [];
  });
}

export function edgesReport(watch: Map<number, Pixels>, mj: Pixels[], cases: EdgeCase[], app = "MJ Edges", what = "shapes"): string {
  const missing = mj.map((_, page) => page).filter((page) => !watch.has(page)).map((page) => page + 1);
  const seen = cases.filter((c) => watch.has(c.page)), apart = edgesApart(watch, mj, cases);
  return [
    `${app}: ${watch.size} of ${mj.length} pages${missing.length ? `; no screenshot of page ${missing.join(", ")}` : ""}`,
    `${seen.length - apart.length} of ${seen.length} ${what} are the same in mj`,
    ...apart.map(({ name, pixels, worst }) => `  ${name}: ${pixels} pixels, by up to ${worst} of 255`),
  ].join("\n");
}
