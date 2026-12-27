import { beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { mjMemoryRun, readMemoryLog, savedGarminMemory, writeMemoryApp } from "../src/lab/memory.ts";
import { ROOT } from "../src/probe/gen.ts";
import { Session } from "../src/session.ts";
import { arrayBytes, byteArrayBytes, dictBytes, instanceBytes, METHOD_BYTES, stringBytes, WIDE_NUMBER_BYTES } from "../src/sim/heap.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";

let prg = "";
beforeAll(async () => {
  prg = join(mkdtempSync(join(tmpdir(), "mj-memory-")), "MJMemory.prg");
  const built = await buildAsync(writeMemoryApp(), { device: DEFAULT_DEVICE, out: prg, release: true });
  if (!built.ok) throw new Error(built.raw);
}, 60_000);

test("every kind of value takes the app memory it takes in Garmin's simulator", () => {
  const garmin = readMemoryLog(savedGarminMemory()), mj = readMemoryLog(mjMemoryRun(prg, DEFAULT_DEVICE));
  // Half-empty pieces of the object table stay on Garmin's heap, and mj gives them back.
  const whole = (key: string) => /^(launch|done|holes) /.test(key);
  const sizes = (log: Map<string, string>) => Object.fromEntries([...log].filter(([key]) => !whole(key)));
  expect(Object.keys(sizes(garmin)).length).toBeGreaterThan(120);
  expect(sizes(mj)).toEqual(sizes(garmin));
  expect(Math.abs(Number(mj.get("launch used")) - Number(garmin.get("launch used")))).toBeLessThan(300);
  expect(Number(mj.get("holes gave"))).toBeGreaterThan(Number(mj.get("holes untouched")));
});

test("the watches' own figures follow the same sizes", () => {
  const letters = (n: number, prefix: number) => Array.from({ length: n }, (_, i) => stringBytes(prefix + `${i}`.length)).reduce((a, b) => a + b, 0);
  const expected: Record<string, number> = {
    array200: arrayBytes(200), obj200: 200 * instanceBytes(1, 1), bytes1000: byteArrayBytes(1000), longSlots200: 200 * WIDE_NUMBER_BYTES,
    arr1: arrayBytes(100) + 100 * arrayBytes(1), arr10: arrayBytes(100) + 100 * arrayBytes(10),
    strShort: arrayBytes(100) + letters(100, 1), strLong: arrayBytes(100) + letters(100, 40),
    dict8x20: arrayBytes(20) + 20 * dictBytes(11), method50: arrayBytes(50) + 50 * METHOD_BYTES,
  };
  const TABLE_PIECE = 2128, PROBES_OWN_TEXT = 24;
  let checked = 0;
  for (const file of readdirSync(join(ROOT, "profiles")).filter((f) => f.startsWith("fenix"))) {
    const { once } = JSON.parse(readFileSync(join(ROOT, "profiles", file), "utf8")).raw as { once: Record<string, string[]> };
    for (const [, name, bytes] of [...once.memory!, ...once.memSizes!].join(" ").matchAll(/(\w+)=(\d+)/g)) {
      if (expected[name!] === undefined) continue;
      const over = Number(bytes) - expected[name!]!, rest = over >= TABLE_PIECE ? over - TABLE_PIECE : over;
      expect([file, name, rest >= 0 && rest <= PROBES_OWN_TEXT ? "same" : rest]).toEqual([file, name, "same"]);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(30);
});

test("an array can't grow without room for both copies, and mj says so before it happens", () => {
  const s = new Session(prg).start();
  s.sim.runFor(60_000);
  expect(s.sim.warnings.filter((w) => w.kind === "memory")).toEqual([]);
  try { s.run("press start"); } catch {}
  const said = s.sim.log.map((l) => l.text);
  expect(said.some((l) => l.startsWith("#M grow slots=40000 free="))).toBe(true);
  expect(said.some((l) => l.startsWith("#M grew"))).toBe(false);
  expect(s.sim.crash?.kind).toBe("Out Of Memory Error");
  expect(s.sim.crash?.detail).toContain("still held");
});
