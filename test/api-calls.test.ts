import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sdkPath } from "../src/sim/profile.ts";
import { appNames, buildApp, compareApp, load } from "../tools/api-calls.ts";

let sdk: string | undefined;
try { sdk = sdkPath(); } catch {}
const tmp = mkdtempSync(join(tmpdir(), "mj-api-calls-"));
const saved = load();

for (const name of appNames)
  test.skipIf(!sdk)(`${name}: each API call answers as Garmin's simulator does, or differs in a way we know of`, () => {
    const calls = Object.values(saved[name]).flat();
    const prg = buildApp(name, calls.map((c) => c.call), join(tmp, name));
    expect(compareApp(name, saved[name], prg)).toEqual([]);
  }, 240_000);

test("a known difference says what mj answers and why", () => {
  const calls = appNames.flatMap((name) => Object.values(saved[name]).flat());
  expect(calls.filter((c) => (c.mj === undefined) !== (c.why === undefined) || c.mj === c.garmin)).toEqual([]);
});
