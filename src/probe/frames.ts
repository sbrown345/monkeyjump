import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Canvas } from "../gfx/canvas.ts";
import type { AsyncTest } from "./suites.ts";

export const FRAME_COUNT = 5;

export function frameGroups(width: number, height: number, audio: boolean) {
  return [4, 2, 1].flatMap(divisor => {
    const w = Math.floor(width / divisor), h = Math.floor(height / divisor);
    const formats = ["plain", "jpg"];
    if (audio && divisor === 1) formats.push("music");
    return formats.map(format => {
      const names = Array.from({ length: FRAME_COUNT }, (_, i) => {
        const name = `Film${divisor}_${i + (format === "music" ? FRAME_COUNT : 0)}`;
        return { file: name + ".png", id: name + format };
      });
      return { w, h, format, names };
    });
  });
}

export function writeFrames(dir: string, width: number, height: number, audio: boolean) {
  const xml: string[] = [];
  for (const { w, h, format, names } of frameGroups(width, height, audio)) {
    const pack = format === "plain" ? 'automaticPalette="false" dithering="none"' : 'packingFormat="jpg"';
    for (const [i, { file, id }] of names.entries()) {
      xml.push(`<bitmap id="${id}" filename="${file}" ${pack}/>`);
      if (format === "jpg") continue;
      const image = new Canvas(w, h, false);
      const phase = i + (format === "music" ? FRAME_COUNT : 0);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = (x / w - 0.5) * 2, v = (y / h - 0.5) * 2;
        const radius = Math.hypot(u, v);
        const angle = Math.atan2(v, u) * 8 / Math.PI;
        const ring = (radius * 9 - phase / 7 + 2) % 1;
        const stripe = Math.abs(Math.sin(angle * Math.PI + phase / 8));
        const edge = Math.max(0, 1 - 10 * ring, 1 - 10 * stripe);
        const panel = 0.5 + 0.5 * Math.cos(angle * Math.PI);
        const r = Math.floor(18 + 90 * panel + 126 * edge);
        const g = Math.floor(10 + 65 * ring + 169 * edge);
        const b = Math.floor(48 + 78 * (1 - panel) + 126 * edge);
        image.px[y * w + x] = radius > 1 ? 0xff000000 : 0xff000000 | (r << 16) | (g << 8) | b;
      }
      writeFileSync(join(dir, file), image.toPNG());
    }
  }
  return xml.join("\n        ");
}

export function frameTest(width: number, height: number, audio: boolean): AsyncTest {
  const groups = frameGroups(width, height, audio);
  const ids = groups.map(g => "[" + g.names.map(x => "Rez.Drawables." + x.id).join(", ") + "]");
  const keys = groups.map(g => `"format=${g.format} pixels=${g.w * g.h}"`);
  return {
    name: "frameBank",
    timeoutMs: 60000,
    fields: `var mFilmIds = [${ids.join(", ")}];
    var mFilmTags = [${keys.join(", ")}];
    var mFilmGroup = 0;
    var mFilmFrame = null;
    var mFilmStart = [];
    var mFilmLoad = [];
    var mFilmFirst = [];
    var mFilmRepeat = [];`,
    methods: `function endFilm() {
        mWantFrames = false;
        mBare = false;
        mFilmFrame = null;${audio ? "\n        try { Audio.Output.stop(); } catch (e) {}" : ""}
    }`,
    start: "mFilmGroup = 0; mWantFrames = true; mBare = true;",
    poll: `var ids = mFilmIds[mFilmGroup];
        var i = mFilmStart.size();
        var n = ids.size();
        if (i == 2*n) {
            System.println("#A frameBank " + mFilmTags[mFilmGroup] + " load=" + join(mFilmLoad) + " first=" + join(mFilmFirst) + " repeat=" + join(mFilmRepeat) + " gaps=" + deltas(mFilmStart));
            mFilmFrame = null;
            mFilmLoad = []; mFilmFirst = []; mFilmRepeat = []; mFilmStart = [];
            mFilmGroup++;
            if (mFilmGroup == mFilmIds.size()) {
                endFilm();
                return true;
            }
            ${audio ? `if (mFilmGroup == mFilmIds.size()-1) {
                try { Audio.Output.play(Application.loadResource(Rez.Audios.Music), 0); }
                catch (e) { System.println("#A frameBank audio failed"); endFilm(); return true; }
            }` : ""}
            return false;
        }
        var start = System.getTimer();
        mFilmStart.add(start);
        try {
            if (i < n) {
                mFilmFrame = null;
                mFilmFrame = WatchUi.loadResource(ids[i]);
            }
            var draw = System.getTimer();
            dc.drawBitmap(0, 0, mFilmFrame);
            var elapsed = System.getTimer() - draw;
            if (i < n) { mFilmLoad.add(draw - start); mFilmFirst.add(elapsed); }
            else { mFilmRepeat.add(elapsed); }
        } catch (e) {
            System.println("#A frameBank " + mFilmTags[mFilmGroup] + " failed at " + i);
            endFilm();
            return true;
        }
        return false;`,
  };
}
