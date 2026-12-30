import { afterAll, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encode as encodeJPEG } from "jpeg-js";
import { checkPictures } from "../src/app/store-pictures.ts";
import { encodePNG } from "../src/gfx/canvas.ts";

const CLI = join(import.meta.dir, "..", "src", "cli.ts");
const tmp = mkdtempSync(join(tmpdir(), "mj-pictures-")), dir = join(tmp, "store");
const png = (w: number, h: number) => encodePNG(w, h, new Uint32Array(w * h), false);
const jpg = (w: number, h: number) => encodeJPEG({ width: w, height: h, data: new Uint8Array(w * h * 4) }, 80).data;
const paddedTo = (bytes: number, picture: Uint8Array) => Buffer.concat([picture, Buffer.alloc(bytes - picture.length)]);
const save = (name: string, bytes: Uint8Array) => writeFileSync(join(dir, name), bytes);
const mj = (...args: string[]) => {
  const r = Bun.spawnSync(["bun", CLI, "export", ...args], { cwd: tmp });
  return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
};

beforeEach(() => { rmSync(dir, { recursive: true, force: true }); mkdirSync(dir); });
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

test("pictures the store takes pass, and other files are left alone", () => {
  save("screenshot-1.jpg", paddedTo(149_999, jpg(466, 466)));
  save("icon.png", png(500, 500));
  save("hero.jpg", jpg(1440, 720));
  save("description.txt", Buffer.from("hi"));
  expect(checkPictures(dir)).toEqual({ pictures: ["hero.jpg", "icon.png", "screenshot-1.jpg"], warnings: [] });
});

test("every picture the store won't take is named at once", () => {
  save("screenshot-1.png", paddedTo(150_000, png(466, 466)));
  save("icon.png", png(128, 128));
  save("hero.jpg", jpg(720, 1440));
  save("screenshot-2.webp", Buffer.from("x"));
  save("screenshot-3.jpg", Buffer.from("not a picture"));
  save("screenshot-4.png", Buffer.from("not a picture"));
  save("title.png", png(466, 466));
  const r = mj("--pictures", dir);
  expect(r.code).toBe(1);
  for (const part of ["screenshot-1.png is 150 KB", "icon.png is 128x128", "hero.jpg is 720x1440", "screenshot-2.webp: save it as", "screenshot-3.jpg can't be opened", "screenshot-4.png can't be opened", "title.png: start its name"]) expect(r.err).toContain(part);
});

test("the store takes five screenshots, GIFs too", () => {
  const gif = Buffer.from("GIF89a\xd2\x01\xd2\x01", "latin1");
  for (const n of [1, 2, 3, 4, 5]) save(`screenshot-${n}.gif`, gif);
  expect(checkPictures(dir).pictures).toHaveLength(5);
  save("screenshot-6.gif", gif);
  expect(() => checkPictures(dir)).toThrow("6 screenshots, and Garmin's store takes 5");
});

test("a limit only developers report is a warning", () => {
  save("icon.png", paddedTo(300_000, png(500, 500)));
  expect(checkPictures(dir).warnings).toEqual(["icon.png is 300 KB, and Garmin's store wants icon pictures under 300 KB, developers say"]);
});

test("a bad picture stops an export before it builds, and an empty folder isn't a pass", () => {
  expect(mj("--pictures", dir).err).toContain("has no pictures");
  expect(mj("--pictures", join(tmp, "missing")).err).toContain("takes a folder");
  save("screenshot.png", paddedTo(200_000, png(466, 466)));
  expect(mj("no-app", "--env", "beta", "--pictures", dir).err).toContain("screenshot.png is 200 KB");
  expect(mj("--setup", "--pictures", dir).err).toContain("separate runs");
});
