import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { Canvas, decodePNG } from "../src/gfx/canvas.ts";
import { Raster } from "../src/gfx/raster.ts";
import { Session } from "../src/session.ts";
import { fontFor } from "../src/toybox/graphics.ts";
import { loadResource } from "../src/toybox/ui.ts";

test("the compiled brush font draws each glyph and advances over blank spaces", () => {
  const dir = join(import.meta.dir, "../demos/atelier-lab");
  const out = mkdtempSync(join(tmpdir(), "mj-brush-"));
  try {
    const prg = join(out, "Lab.prg");
    const build = buildCold(dir, { out: prg });
    if (!build.ok) throw new Error(build.raw);
    const { sim } = new Session(prg).start();
    const entry = sim.res.byTable.get("Fonts")![0]!;
    const font = fontFor(sim, loadResource(sim.vm, sim, entry.sym));
    const atlas = decodePNG(readFileSync(join(dir, "resources/brush.png")));
    const line = "ABCDEFGHIJKLMNOP ".split("").join(" ");
    expect(font.height).toBe(6);
    expect(font.width(line)).toBe(6 * line.length);
    const sheet = new Canvas(font.width(line), font.height);
    font.draw(new Raster(sheet), 0, 0, line, 0xffffffff);
    for (let y = 0; y < sheet.h; y++) {
      for (let x = 0; x < sheet.w; x++) {
        const mask = Math.floor(x / 6) % 2 ? 0 : atlas.get(Math.floor(x / 12) * 8 + (x % 6), y) >>> 24;
        expect(sheet.get(x, y)).toBe(mask ? 0xffffffff : 0xff000000);
      }
    }
    expect(sim.warnings).toEqual([]);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 120_000);
