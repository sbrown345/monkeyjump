import { afterAll, beforeAll, expect, test } from "bun:test";
import { copyFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { buildNote, lintBeforePush } from "../src/device/mtp.ts";
import { Session } from "../src/session.ts";
import { sharedPrg } from "./fixtures.ts";
import { typeName } from "../src/vm/values.ts";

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

test("device push reports lint's warnings, without its notes and speed hints", () => {
  const rules = lintBeforePush(sharedPrg("fixtures/hazards")).map((line) => line.split(/\s+/).slice(0, 2).join(" "));
  expect(rules).toEqual(expect.arrayContaining(["warn timer-period", "warn slow-sensor-read"]));
  expect(rules.filter((rule) => !/^(error|warn) (?!perf-)/.test(rule))).toEqual([]);
  expect(lintBeforePush(join(temp, "missing.prg"))[0]).toStartWith("not checked by mj lint: ");
});

test("a release PRG on its own fills a constant list of resources, as an exported page needs", () => {
  const app = join(temp, "list"), built = join(temp, "list.prg"), alone = join(temp, "alone.prg");
  cpSync(fixture, app, { recursive: true, filter: (path) => !path.includes("/bin") });
  writeFileSync(join(app, "source", "List.mc"), "const RESOURCES = [Rez.Strings.AppName];\nfunction firstResource() as Toybox.Lang.String { return Toybox.Application.loadResource(RESOURCES[0]) as Toybox.Lang.String; }\n");
  expect(buildCold(app, { out: built, release: true }).errors).toEqual([]);
  copyFileSync(built, alone);
  const [named, bare] = [built, alone].map((prg) => {
    const session = new Session(prg, {});
    session.start();
    const { vm } = session.sim;
    return [...vm.globals.members.values()].flatMap((v) => (Array.isArray(v) && v.length ? [v.map((x) => typeName(x))] : []));
  });
  expect(named).toEqual([["ResourceId"]]);
  expect(bare).toEqual(named);
}, 120_000);
