import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { lint } from "../src/lint/lint.ts";
import { parsePrg } from "../src/prg/reader.ts";
import { loadProfile } from "../src/sim/profile.ts";
import { sharedPrg } from "./fixtures.ts";

const MB = 2 ** 20;

test("lint warns when a build is too big for, or takes over half of, the watch's Connect IQ store space", () => {
  const prg = parsePrg(readFileSync(sharedPrg("fixtures/basic"))), size = prg.bytes.length, profile = loadProfile();
  const found = (storeSpaceBytes: number | null) => lint(prg, { ciq: profile.ciqVersion, profile: { ...profile, storeSpaceBytes } }).filter((f) => f.rule === "store-size");
  expect(found(size - 1)).toMatchObject([{ severity: "warn", message: expect.stringContaining("not to install from the store") }]);
  expect(found(size)).toMatchObject([{ severity: "warn", message: expect.stringContaining("leaves 0.0 MB") }]);
  expect(found(size * 2)).toEqual([]);
  expect(found(null)).toEqual([]);
});

test("the store space comes from the watch's device file", () => {
  expect(loadProfile().storeSpaceBytes).toBe(64 * MB);
});
