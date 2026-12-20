import { expect, test } from "bun:test";
import { crashesWatch, filmClips, filmPasses, filmReport, fitDecode, freshCells, gridCells, parseFilmLog } from "../src/lab/film.ts";
import { DECODE_COST, DEFAULT_DEVICE, loadProfile } from "../src/sim/profile.ts";

const { width: W, height: H } = loadProfile(DEFAULT_DEVICE);

test("MJ Film crosses pool state with music, and each later pass opens with never-loaded images", () => {
  const passes = filmPasses(W, H, true);
  const names = passes.flatMap((p) => p.cells.map((c) => c.image));
  const grid = gridCells(W, H);
  expect(new Set(names).size).toBe(grid.length + 3 * freshCells(W, H).length);
  expect(passes.map((p) => [p.id, p.pool, p.music])).toEqual([["A", "empty", false], ["B", "full", true], ["C", "full", false], ["D", "empty", true]]);
  for (const p of passes.slice(1)) expect(p.cells.slice(0, freshCells(W, H).length).every((c) => c.image.startsWith("F"))).toBe(true);
  expect(grid.filter((c) => c.content === "noise").every((c) => c.w * 2 <= W)).toBe(true);
  expect(filmClips(W).every((c) => c.side % 2 === 0 && c.side <= W)).toBe(true);
});

test("MJ Film's reader pairs each watch cell with mj's per pass, keeps errors, stops and fills, and times Monkey Motion", () => {
  const passes = filmPasses(W, H, true);
  const grid = gridCells(W, H);
  const rawFull = grid.findIndex((c) => c.packing === "raw" && c.w === W && c.h === H && c.content === "photo");
  const pngSmall = grid.findIndex((c) => c.packing === "png" && c.w < W / 2);
  const firstIn: Record<string, number> = { A: 44, B: 74, C: 64, D: 54 };
  const cellLine = (pass: string, i: number, first: number) => `#F ${pass}${i} 3,${first},4,2,5,21`;
  const watchLines = [
    "#F begin stages=9",
    ...passes.flatMap((p) => p.cells.map((_, i) => (p.id === "A" && i === pngSmall ? `#F A${i} E Out Of Memory Error` : cellLine(p.id, i, firstIn[p.id]!)))),
    "#F stopped gridC 7",
    "#F room before=gridA kb=7616 err:Out of graphics memory",
    "#F fill before=gridB n=63 ms=900 E Out Of Memory Error",
    "#M motion 3 ms=1066 complete",
    "#M motionMusic 3 ms=1200 timeout",
    "#F done",
  ];
  const watch = parseFilmLog(["#F begin stages=9", "#F A0 9,9,9,9,9,9", ...watchLines].join("\n"))!;
  expect(watch.rows.length).toBe(passes.reduce((n, p) => n + p.cells.length, 0));
  const mj = parseFilmLog(["#F begin stages=9", ...passes.flatMap((p) => p.cells.map((_, i) => cellLine(p.id, i, 30))), "#M motion 3 none", "#F done"].join("\n"));
  const { text } = filmReport(DEFAULT_DEVICE, watch, mj, new Map([[grid[rawFull]!.image, { label: "16bit", bytes: W * H * 2 }]]));
  const row = text.split("\n").find((l) => l.includes(`raw/16bit`) && l.includes(`${W}x${H}`) && l.includes("photo"))!;
  expect(row.trim().split(/\s+/).slice(3)).toEqual(["3|3", "43|29", "53|29", "63|29", "73|29", "4|4", "7|7"]);
  expect(text).toContain("raw mean cold, watch|mj: A 43|29, D 53|29, C 63|29, B 73|29");
  expect(text).toContain("Out Of Memory Error");
  expect(text).toContain("THE APP STOPPED at gridC 7");
  expect(text).toContain("pool flush in gridA: 7616 KB");
  expect(text).toContain("pool fill before gridB: 63 of 64 compressed");
  const f = freshCells(W, H)[0]!;
  expect(text).toContain(`cold check, pass B (pool full, music) load + first draw: a never-loaded ${f.w}x${f.h} photo vs the grid's reused one: raw 77 vs 77`);
  expect(text).toContain("cold check, pass D (pool empty, music)");
  const clip = filmClips(W)[3]!;
  expect(text).toContain(`Monkey Motion ${clip.side}x${clip.side}, ${clip.frames} frames at ${clip.fps} fps (${Math.round((clip.frames * 1000) / clip.fps)} ms): silent 1066 ms (15.0 fps), music 1200 ms (13.3 fps, timeout); mj none`);
});

test("MJ Film's fit finds each packing's fixed, pixel and byte cost and its slowdown with music, and waits for every silent pass", () => {
  const costs = { raw: [7, 0.5, 0], zip: [1, 0.4, 3], pal: [7, 0, 0.25], png: [4, 0.4, 0.8], jpg: [5, 0.7, 1.5], yuv: [4, 0.2, 0.6] } as const;
  const perPixel = { smooth: 0.2, photo: 0.9, noise: 2 };
  const stored = new Map(filmPasses(W, H, true).flatMap((p) => p.cells.map((c) => [c.image, { label: c.packing, bytes: Math.round(c.w * c.h * perPixel[c.content] * (c.w > W / 2 ? 0.8 : 1)) }] as const)));
  const log = (music: number) => ["#F begin stages=9 fw=[7, 22]", ...filmPasses(W, H, true).flatMap((p) => p.cells.flatMap((c, i) => {
    if (crashesWatch(c)) return [];
    const [fixed, px, byte] = costs[c.packing];
    const decode = (fixed + (px * c.w * c.h) / 1000 + (byte * stored.get(c.image)!.bytes) / 1000) * (p.music ? music : 1);
    return [`#F ${p.id}${i} 2,${decode + 3},3,2,8,11`];
  }))];
  const read = (lines: string[]) => parseFilmLog(lines.map((l) => l.replace(/\d+\.\d+/g, (x) => String(Math.round(Number(x))))).join("\n"))!;
  expect(read(log(1.2)).firmware).toBe("7.22");
  const fit = fitDecode(DEFAULT_DEVICE, read(log(1.2)), stored, "7.22")!;
  for (const [id, [fixed, px, byte]] of Object.entries(costs) as [keyof typeof costs, readonly number[]][]) {
    const c = fit.costs[DECODE_COST[id]]!;
    expect(Math.abs(c.us / 1000 - fixed!)).toBeLessThan(0.7);
    expect(Math.abs((c.perPixel ?? 0) - px!)).toBeLessThan(0.05);
    expect(Math.abs((c.perByte ?? 0) - byte!)).toBeLessThan(0.05);
    expect(c.playingFactor!).toBeCloseTo(1.2, 1);
  }
  expect(fit.costs["Resource.redecode"]!.us).toBeCloseTo(5000, -3);
  expect(fitDecode(DEFAULT_DEVICE, read(log(0.9)), stored, "7.22")!.costs[DECODE_COST.zip]!.playingFactor).toBe(1);
  expect(fitDecode(DEFAULT_DEVICE, read(log(1.2).filter((l) => !l.startsWith("#F C9 "))), stored, "7.22")).toBeNull();
});
