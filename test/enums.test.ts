import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { misnumberedEnums } from "../src/build/enums.ts";

const messages = (source: string) => misnumberedEnums(source).map((f) => `${f.line} ${f.message.replace(/^\[enum-numbering\] /, "").split(":")[0]}`);

test("a member that follows a sum or a named constant is reported with the number it really gets", () => {
  expect(messages("enum { A = SIX * 4, B, C }")).toEqual(["1 B is 0, whatever A is"]);
  expect(messages("enum Kind {\n  A = 5,\n  B = A + 3,\n\n  C\n}")).toEqual(["5 C is 6, whatever B is"]);
  expect(messages("enum { A = 'a', B }\nenum { C = 7 as Number, D }")).toEqual(["1 B is 0, whatever A is", "2 D is 0, whatever C is"]);
});

test("members after plain numbers, and computed ones that nothing counts on from, are left alone", () => {
  expect(messages("enum { A, B = 0x10, C, D = -5, E, F = 010, G }")).toEqual([]);
  expect(messages("enum { A = SIX * 4, B = SIX * 4 + 1, C = 3, D }")).toEqual([]);
  expect(messages("// enum { A = SIX * 4, B }\nenum { A = 24, // SIX * 4\n B }")).toEqual([]);
});

test("the numbers it names are the ones Garmin's compiler gave the fixture's enums", () => {
  const dir = join(import.meta.dir, "../fixtures/semantics");
  const garmin = readFileSync(join(dir, "expected-garmin.txt"), "utf8");
  const found = misnumberedEnums(readFileSync(join(dir, "source/SemApp.mc"), "utf8")).map((f) => /\] (\w+)_NEXT is (\d+)/.exec(f.message)!);
  expect(found.map(([, name]) => name)).toEqual(["SUM", "FOLDED", "NAMED", "BRACKETED", "CAST", "LATE"]);
  for (const [, name, number] of found) expect(garmin).toMatch(new RegExp(`^enum\\.${name!.toLowerCase()} = \\d+ (\\d+ )??${number}( 1)?$`, "m"));
});
