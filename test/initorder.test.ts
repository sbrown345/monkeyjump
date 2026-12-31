import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Session } from "../src/session.ts";
import { sharedPrg } from "./fixtures.ts";

const start = () => new Session(sharedPrg("fixtures/initorder")).start();

test("modules and classes set up their variables when, and in the order, Garmin's simulator does", () => {
  const s = start();
  expect(s.sim.crash).toBeNull();
  const expected = readFileSync(join(import.meta.dir, "..", "fixtures/initorder/expected-garmin.txt"), "utf8").trimEnd().split("\n");
  expect(s.sim.log.map((l) => l.text)).toEqual(expected);
});

test.each([
  ["writeObjectConst", "LITERAL"],
  ["writeRunConst", "RUN"],
  ["writeStaticConst", "SHARED"],
  ["writeModuleConst", "RUN"],
  ["staticReadsHidden", "secret"],
  ["staticReadsParentStatic", "b"],
  ["readFieldSecret", "secret"],
  ["writeField", "number"],
  ["writeFieldFromStatic", "number"],
])("%s stops the app with Symbol Not Found, as in Garmin's simulator", (fn, name) => {
  const s = start();
  try { s.run(`call ${fn}`); } catch {}
  expect(s.sim.crash?.kind).toBe("Symbol Not Found Error");
  expect(s.sim.crash?.detail).toMatch(new RegExp(`[:'.]${name}\\b`));
});

test.each([
  ["readFieldText", "System Error"],
  ["readFieldLong", "Invalid Value"],
  ["readFieldDouble", "Invalid Value"],
])("%s stops the app with %s, as in Garmin's simulator", (fn, kind) => {
  const s = start();
  try { s.run(`call ${fn}`); } catch {}
  expect(s.sim.crash?.kind).toBe(kind);
});
