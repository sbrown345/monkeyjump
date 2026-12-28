import { decodePNG } from "../src/gfx/canvas.ts";
import { RAMPS, rampLayout } from "../src/probe/dither.ts";
import { DITHER_PAGE, LOOK_PAGES } from "../src/probe/suites.ts";
import { Session } from "../src/session.ts";
import { readBmp } from "../src/gfx/bmp.ts";

type Picture = { w: number; h: number; px: Uint32Array };

export function measureRamps({ w, h, px }: Picture) {
  const { width, half, left, top, step, marker } = rampLayout(w, h);
  const rgb = (x: number, y: number) => px[y * w + x]! & 0xffffff;
  if (!width || top < 10 || px.length !== w * h ||
    !marker.every(({ x, y, white }) => (rgb(x + 2, y + 2) & 0xf0f0f0) === (white ? 0xf0f0f0 : 0))) {
    throw new Error(`Expected an uncropped MJ Probe page ${DITHER_PAGE} screenshot at native resolution`);
  }
  return RAMPS.map(([name], i) => {
    const y0 = top + i * step;
    const red = new Set<number>(), green = new Set<number>(), blue = new Set<number>();
    let grey = 0, shade = 0;
    for (let x = left; x < left + width; x++) {
      const first = rgb(x, y0), second = rgb(x, y0 + half);
      let greyVaries = false, shadeVaries = false;
      for (let y = y0; y < y0 + half; y++) {
        const c = rgb(x, y);
        red.add(c >> 16);
        green.add((c >> 8) & 255);
        blue.add(c & 255);
        if (c !== first) greyVaries = true;
        if (rgb(x, y + half) !== second) shadeVaries = true;
      }
      if (greyVaries) grey++;
      if (shadeVaries) shade++;
    }
    const missing = red.size + green.size + blue.size === 3 && rgb(left, y0) === 0;
    return { name, width, levels: [red.size, green.size, blue.size], grey, shade, missing };
  });
}

async function picture(path: string): Promise<Picture> {
  if (/\.prg$/i.test(path)) {
    const s = new Session(path).start();
    s.run("wait 1s; press up; wait 1s" + "; press up; wait 300ms".repeat(LOOK_PAGES + 2 - DITHER_PAGE) + "; wait 500ms");
    return s.sim.screenshot();
  }
  const data = new Uint8Array(await Bun.file(path).arrayBuffer());
  return /\.bmp$/i.test(path) ? readBmp(data) : decodePNG(data);
}

if (import.meta.main) {
  if (Bun.argv.length < 3) {
    console.error("usage: bun tools/dither.ts <MJProbe.prg | screenshot.bmp | screenshot.png> ...");
    process.exit(2);
  }
  for (const path of Bun.argv.slice(2)) {
    const rows = measureRamps(await picture(path));
    console.log(`${path} — RGB levels on grey, varying columns out of ${rows[0]!.width} on grey / shade (fade rows repeat grey)`);
    for (const [i, row] of rows.entries()) {
      console.log(`${String(i + 1).padStart(2)}  ${row.name.padEnd(13)} ${row.missing ? "unavailable" :
        row.levels.join("/").padEnd(13) + String(row.grey).padStart(3) + " / " + String(row.shade).padStart(3)}`);
    }
  }
}
