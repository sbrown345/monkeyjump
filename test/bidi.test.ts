import { expect, test } from "bun:test";
import { asDrawn } from "../src/gfx/bidi.ts";

const everyLetter = () => true;
const names = (text: string) => Array.from(text, (c) => c.codePointAt(0)!.toString(16)).join(" ");

test("Hebrew is drawn right to left, with its numbers left to right (fenix 9 Pro, firmware 8.26, FontSheet)", () => {
  expect(asDrawn("שלום 4e", everyLetter)).toBe("4 םולשe");
  expect(asDrawn("שלום 12:34", everyLetter)).toBe("12:34 םולש");
  expect(asDrawn("Run שלום now", everyLetter)).toBe("Run םולש now");
  expect(asDrawn("שלום (12) טוב", everyLetter)).toBe("בוט (12) םולש");
});

test("Arabic letters join, and lam-alef is one letter (fenix 9 Pro, firmware 8.26, FontSheet)", () => {
  expect(names(asDrawn("سلام", everyLetter))).toBe("fee1 fefc feb3");
  expect(names(asDrawn("ببب", everyLetter))).toBe("fe90 fe92 fe91");
  expect(names(asDrawn("داد", everyLetter))).toBe("fea9 fe8d fea9");
});

test("a font without the joined shapes keeps its plain letters, and other text is left alone", () => {
  expect(names(asDrawn("بب", (letter) => letter === "ب"))).toBe("628 628");
  for (const text of ["Seam 4é", "12:34 +-./%", "あ漢 한글", ""]) expect(asDrawn(text, everyLetter)).toBe(text);
});
