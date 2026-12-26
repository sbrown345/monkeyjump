import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import { sharedPrg } from "./fixtures.ts";

const temp = mkdtempSync(join(tmpdir(), "mj-raycrawl-fast-"));
afterAll(() => rmSync(temp, { recursive: true, force: true }));

const FRAMES_BEFORE_THE_FPS_LABEL = 50;

function walk(prg: string) {
  const s = new Session(prg).start();
  const pictures: (number | bigint)[] = [];
  s.sim.onFrame = () => { pictures.push(Bun.hash(new Uint8Array(s.sim.screen.px.buffer))); };
  s.run(`frames ${FRAMES_BEFORE_THE_FPS_LABEL} 20s`);
  return { pictures: pictures.slice(0, FRAMES_BEFORE_THE_FPS_LABEL), ms: s.sim.clock / 1000 };
}

test("the tuned RayCrawl draws the same pictures as the original in less time", () => {
  const dir = join(import.meta.dir, "../demos/raycrawl"), out = join(temp, "Fast.prg");
  const built = buildCold(dir, { out, jungle: join(dir, "fast.jungle") });
  if (!built.ok) throw new Error(built.raw);
  const original = walk(sharedPrg("demos/raycrawl")), tuned = walk(out);
  expect(new Set(original.pictures).size).toBe(FRAMES_BEFORE_THE_FPS_LABEL);
  expect(tuned.pictures).toEqual(original.pictures);
  expect(tuned.ms).toBeLessThan(original.ms * 0.9);
}, 120_000);
