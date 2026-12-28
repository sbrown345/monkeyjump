import { Session } from "../src/session.ts";
import { readBmp } from "../src/gfx/bmp.ts";

const [prg = "out/probe-pushed/MJProbe.prg", bmpPath = "out/device-logs/screenshots/2026-11-22-16-01-36.BMP"] = process.argv.slice(2);
const watch = readBmp(new Uint8Array(await Bun.file(bmpPath).arrayBuffer()));
const s = new Session(prg).start();
const firstLookPage = 1, seamPage = 9;
s.run("wait 1s; press up; wait 1s" + "; press down; wait 300ms".repeat(seamPage - firstLookPage) + "; wait 500ms");
const mj = s.sim.screenshot();
if (watch.w !== mj.w || watch.h !== mj.h) {
  console.error(`${bmpPath} is ${watch.w}x${watch.h}, mj's screen is ${mj.w}x${mj.h}`);
  process.exit(1);
}
const { w, h } = mj;
const rgb = (v: number) => [(v >>> 16) & 255, (v >>> 8) & 255, v & 255] as const;
const white = (v: number) => rgb(v).every((c) => c > 200);
const onScreen = (x: number, y: number) => Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2) <= w / 2 - 3;

const pad = 2;
let lx0 = w, ly0 = h, lx1 = -1, ly1 = -1;
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    if (!white(watch.px[y * w + x]!) && !white(mj.px[y * w + x]!)) continue;
    lx0 = Math.min(lx0, x); ly0 = Math.min(ly0, y); lx1 = Math.max(lx1, x); ly1 = Math.max(ly1, y);
  }
}
const inLabel = (x: number, y: number) => x >= lx0 - pad && x <= lx1 + pad && y >= ly0 - pad && y <= ly1 + pad;

let total = 0, labelOff = 0, worst = 0;
const outsideRows = new Map<number, number>();
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    if (!onScreen(x, y)) continue;
    total++;
    const a = rgb(watch.px[y * w + x]!), b = rgb(mj.px[y * w + x]!);
    const d = Math.max(...a.map((c, i) => Math.abs(c - b[i]!)));
    if (d <= 8) continue;
    if (inLabel(x, y)) { labelOff++; continue; }
    worst = Math.max(worst, d);
    outsideRows.set(y, (outsideRows.get(y) ?? 0) + 1);
  }
}
const outside = [...outsideRows.values()].reduce((n, c) => n + c, 0);
const label = lx1 < 0 ? "no label found" : `label box x${lx0 - pad}-${lx1 + pad} y${ly0 - pad}-${ly1 + pad}`;
console.log(`${labelOff + outside} of ${total} pixels on the round screen differ from the watch by more than 8 in a channel`);
console.log(`${labelOff} inside the ${label}; ${outside} outside it, the largest by ${worst}`);
console.log("outside rows with the most:", [...outsideRows].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([y, n]) => `y${y}:${n}`).join(" "));
