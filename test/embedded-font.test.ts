import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { Canvas, decodePNG } from "../src/gfx/canvas.ts";
import { Raster } from "../src/gfx/raster.ts";
import { Session } from "../src/session.ts";
import { readManifest } from "../src/app/project.ts";
import { DEFAULT_DEVICE, loadProfile } from "../src/sim/profile.ts";
import { fontFor } from "../src/toybox/graphics.ts";
import { loadResource } from "../src/toybox/ui.ts";
import { MResourceId } from "../src/vm/values.ts";

test("the compiled brush font draws each glyph and advances over blank spaces", () => {
  const dir = join(import.meta.dir, "../demos/atelier-lab");
  const out = mkdtempSync(join(tmpdir(), "mj-brush-"));
  try {
    const prg = join(out, "Lab.prg");
    const build = buildCold(dir, { out: prg });
    if (!build.ok) throw new Error(build.raw);
    const { sim } = new Session(prg).start();
    const entry = sim.res.byTable.get("Fonts")![0]!;
    const font = fontFor(sim, loadResource(sim.vm, sim, new MResourceId(entry.sym, "font")));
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

const beforeReferences = readManifest(join(import.meta.dir, "../controller/manifest.xml"))!.products.find((id) => Number.parseInt(loadProfile(id).ciqVersion) < 4)!;

test.each([DEFAULT_DEVICE, beforeReferences])("MJ Link on the %s has its atlas's letters and a slime you can see round", (deviceId) => {
  const out = mkdtempSync(join(tmpdir(), "mj-letters-"));
  try {
    const dir = join(import.meta.dir, "../controller"), prg = join(out, "Link.prg"), build = buildCold(dir, { device: deviceId, out: prg });
    if (!build.ok) throw new Error(build.raw);
    const { sim } = new Session(prg, { deviceId }).start();
    sim.runFor(200);
    expect(sim.crash).toBeNull();
    const slime = sim.res.byTable.get("Drawables")!.map(({ sym }) => sim.res.bitmap(sym)!).sort((a, b) => b.w - a.w)[0]!, inside = [slime.w >> 1, slime.h >> 1] as const;
    expect([slime.get(0, 0) >>> 24, slime.get(...inside) >>> 24]).toEqual([0, 255]);
    for (const { sym } of sim.res.byTable.get("Fonts")!) {
      const font = sim.res.font(sym)!, file = join(dir, `resources/fonts/fredoka${font.height}`), atlas = decodePNG(readFileSync(`${file}.png`));
      for (const line of readFileSync(`${file}.fnt`, "utf8").matchAll(/^char id=(\d+) x=(\d+) y=(\d+) width=(\d+) height=(\d+) xoffset=(-?\d+) yoffset=(\d+) xadvance=(\d+)/gm)) {
        const [id, x, y, w, h, left, top, advance] = line.slice(1).map(Number) as [number, number, number, number, number, number, number, number], letter = String.fromCharCode(id);
        expect([letter, font.width(letter)]).toEqual([letter, advance]);
        const sheet = new Canvas(advance, font.height);
        font.draw(new Raster(sheet), 0, 0, letter, 0xffffffff);
        const off: string[] = [];
        for (let j = 0; j < h; j++) for (let i = Math.max(0, -left); i < w && left + i < advance; i++) {
          if (Math.abs((sheet.get(left + i, top + j) & 255) - (atlas.get(x + i, y + j) & 255)) > 43) off.push(`${i},${j}`);
        }
        expect([font.height, letter, off]).toEqual([font.height, letter, []]);
      }
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 120_000);
