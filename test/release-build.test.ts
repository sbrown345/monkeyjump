import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { buildNote } from "../src/device/mtp.ts";
import { Session } from "../src/session.ts";

const fixture = join(import.meta.dir, "../fixtures/basic");
const temp = mkdtempSync(join(tmpdir(), "mj-release-"));
const debug = join(temp, "debug", "Basic.prg");
const release = join(temp, "release", "Basic.prg");

beforeAll(() => {
  for (const [out, isRelease] of [[debug, false], [release, true]] as const) {
    const r = buildCold(fixture, { out, release: isRelease });
    if (!r.ok) throw new Error(r.raw);
  }
}, 240_000);

afterAll(() => rmSync(temp, { recursive: true, force: true }));

function releaseWarnings(prg: string): number {
  const s = new Session(prg, {});
  s.start();
  s.run("wait 1s");
  expect(s.sim.log.length).toBeGreaterThan(1);
  return s.sim.warnings.filter((w) => w.kind === "release").length;
}

test("a release PRG that prints is warned about once, a debug PRG never", () => {
  expect(releaseWarnings(release)).toBe(1);
  expect(releaseWarnings(debug)).toBe(0);
});

test("device push names the build and points a debug one at the skill", () => {
  expect(buildNote(release)).toEqual({ build: "release" });
  expect(buildNote(debug).build).toBe("debug");
  expect(buildNote(debug).note).toContain("skills/monkeyjump/release-build.md");
  expect(buildNote(join(temp, "missing.prg"))).toEqual({});
});
