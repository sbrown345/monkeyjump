import { writeFileSync, readFileSync } from "node:fs";
import { joinDots, readDots, type Dotted } from "../src/lab/dots.ts";
import { readBmp } from "../src/gfx/bmp.ts";

const [out, ...files] = process.argv.slice(2);
if (!out || !files.length) {
  console.error("usage: bun tools/dots.ts OUT.TXT SCREENSHOT.BMP…   the log of MJ Probe or MJ Speed, from its screenshots");
  process.exit(2);
}
const shots: Dotted[] = [];
for (const file of files) {
  try {
    const shot = readDots(readBmp(readFileSync(file)));
    console.log(shot ? `${file}: ${shot.app === "P" ? "MJ Probe" : "MJ Speed"} page ${shot.page + 1}/${shot.pages}, ${shot.bytes.length} bytes, checksum right` : `${file}: not a page of dots`);
    if (shot) shots.push(shot);
  } catch (e) {
    console.log(`${file}: ${(e as Error).message}`);
  }
}
if (new Set(shots.map((s) => s.app)).size > 1) throw new Error("give one app's screenshots at a time");
const log = joinDots(shots);
writeFileSync(out, log);
console.log(`${log.split("\n").length - 1} lines, ${log.length} characters to ${out}`);
