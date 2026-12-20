import { beforeAll, expect, test } from "bun:test";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { Session } from "../src/session.ts";

const DIR = join(import.meta.dir, "..", "fixtures", "textpicker");
const PRG = join(DIR, "bin", "Text.prg");

beforeAll(() => {
  const newest = Math.max(...readdirSync(join(DIR, "source")).map((p) => statSync(join(DIR, "source", p)).mtimeMs), statSync(join(DIR, "manifest.xml")).mtimeMs);
  if (!existsSync(PRG) || statSync(PRG).mtimeMs < newest) {
    const r = buildCold(DIR, { out: PRG });
    if (!r.ok) throw new Error(r.raw);
  }
}, 120_000);

test("a script types into a TextPicker, and BACK cancels one", () => {
  const s = new Session(PRG, {});
  s.start();
  for (const step of ["wait 500ms", "press enter", "wait 300ms", "type what's the weather", "wait 300ms", "press enter", "wait 300ms", "type hi", "press enter", "wait 300ms", "press back", "wait 300ms"]) s.step(step);
  const lines = s.sim.log.map((l) => l.text);
  expect(s.sim.crash).toBeNull();
  expect(lines).toEqual(["entered what's the weather changed true", "entered hi changed false", "cancelled"]);
  expect(s.sim.views.length).toBe(1);
});

test("holding UP opens the menu without moving its focus", () => {
  const s = new Session(PRG, {});
  s.start();
  for (const step of ["wait 500ms", "hold up 1s", "wait 300ms", "press enter", "wait 300ms"]) s.step(step);
  expect(s.sim.log.map((l) => l.text)).toEqual(["menu first"]);
});

test("a frame showing a TextPicker charges no app callback's costs", () => {
  const s = new Session(PRG, {});
  s.start();
  for (const step of ["wait 500ms", "press enter", "wait 300ms"]) s.step(step);
  expect(s.sim.views.at(-1)!.view.nat?.textPicker).toBe(true);
  const f = s.sim.frames.at(-1)!;
  expect(f.bytecodeUs).toBe(0);
  expect(Object.keys(f.nativeUs)).toEqual(["Gpu.afterUpdate", "framePresent"]);
});

test("a ViewLoop pages with UP and DOWN, and a Picker draws itself and returns its columns' values", () => {
  const s = new Session(PRG, {});
  s.start();
  for (const step of ["wait 500ms", "press down", "wait 300ms", "press down", "wait 300ms", "press down", "wait 300ms", "press down", "wait 300ms", "press up", "wait 300ms", "press back", "wait 300ms"]) s.step(step);
  expect(s.sim.log.map((l) => l.text)).toEqual(["page 0", "page 1", "page 2", "page 0", "page 2"]);
  expect(s.sim.views.length).toBe(1);
  for (const step of ["press up", "wait 300ms", "press down", "wait 300ms", "press enter", "wait 300ms", "press down", "press down", "wait 300ms"]) s.step(step);
  const shot = s.sim.screenshot();
  let lit = 0;
  for (let y = 0; y < shot.h; y += 3) for (let x = 0; x < shot.w; x += 3) if (shot.get(x, y) & 0xffffff) lit++;
  expect(lit).toBeGreaterThan(50);
  for (const step of ["press enter", "wait 300ms", "press up", "wait 300ms", "press back", "wait 300ms"]) s.step(step);
  expect(s.sim.log.slice(5).map((l) => l.text)).toEqual(["picked 12", "picker cancelled"]);
  expect(s.sim.crash).toBeNull();
  expect(s.sim.views.length).toBe(1);
});
