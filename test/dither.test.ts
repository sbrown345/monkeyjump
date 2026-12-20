import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Canvas, decodePNG } from "../src/gfx/canvas.ts";
import { rampLayout, RAMPS, writeRamps } from "../src/probe/dither.ts";
import { measureRamps } from "../tools/dither.ts";

function chart(w: number, h: number) {
  const screen = new Canvas(w, h);
  const layout = rampLayout(w, h);
  for (const { x, y, white } of layout.marker) {
    if (white) screen.px[(y + 2) * w + x + 2] = 0xfffffbff;
  }
  return screen;
}

test("the probe distinguishes smooth columns, a dithered ramp and a one-bit fade", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-ramps-"));
  try {
    for (const [w, h] of [[480, 480], [320, 390]] as const) {
      const screen = chart(w, h);
      const { width, half, left, top, step } = rampLayout(w, h);
      writeRamps(dir, { width: w, height: h, channelBits: [5, 6, 5] });
      for (const id of ["RGBA", "Ordered", "Fade"] as const) {
        const img = decodePNG(readFileSync(join(dir, "ramp" + id + ".png")));
        expect([img.w, img.h]).toEqual([width, half * 2]);
        const start = top + RAMPS.findIndex(([, resource]) => resource === id) * step;
        for (let y = 0; y < img.h; y++) {
          for (let x = 0; x < width; x++) {
            const color = img.px[y * width + x]!;
            screen.px[(start + y) * w + left + x] = id === "Fade" ? (color >>> 31) * 0xffffff : color;
          }
        }
      }
      const rows = measureRamps(screen);
      const row = (name: string) => rows.find(r => r.name === name)!;
      expect(row("PNG RGBA")).toMatchObject({ grey: 0, shade: 0, levels: [width, width, width] });
      expect(row("Fade")).toMatchObject({ grey: 0, shade: 0, levels: [2, 2, 2], missing: false });
      const ordered = row("Ordered");
      expect(ordered.grey).toBeGreaterThan(width / 2);
      expect(ordered.shade).toBeGreaterThan(width / 2);
      expect(ordered.levels).toEqual([32, 64, 32]);
      expect(row("Fade partial").missing).toBe(true);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the ramp reader rejects other pages and cropped frames", () => {
  expect(() => measureRamps(new Canvas(400, 400))).toThrow(/page/);
  const img = chart(400, 400);
  expect(() => measureRamps({ w: img.w, h: img.h, px: img.px.subarray(1) })).toThrow(/uncropped/);
});
