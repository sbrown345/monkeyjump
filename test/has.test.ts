import { expect, test } from "bun:test";
import { join } from "node:path";
import type { HasReport } from "../src/api/lookup.ts";

const CLI = join(import.meta.dir, "..", "src", "cli.ts");

function mj(...args: string[]) {
  const r = Bun.spawnSync(["bun", CLI, "has", ...args]);
  return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
}
const report = (...args: string[]) => {
  const r = mj(...args, "--json");
  return { code: r.code, report: JSON.parse(r.out) as HasReport };
};

test("a member the SDK declares for the watch but mj has no native for exits 4, apart from an unknown one", () => {
  const missing = report("Toybox.Media", "has", ":getCachedContentObj");
  expect(missing.code).toBe(4);
  expect(missing.report).toMatchObject({ verdict: "not-in-mj", sdk: { declaredIn: "Toybox.Media", kind: "function" }, apiLevel: { ok: true }, device: { listed: "yes" }, runtime: { kind: "missing" } });

  const unknown = report("Media.getCachedContentObjj");
  expect(unknown.code).toBe(2);
  expect(unknown.report).toMatchObject({ verdict: "unknown-member", sdk: null, suggestions: ["Toybox.Media.getCachedContentObj", "Toybox.Media.Content"] });
  expect(report("Toybox.Mediaa", ":getCachedContentObj").report.verdict).toBe("unknown-scope");
}, 30_000);

test("registered natives, inherited members and older API levels", () => {
  expect(report("Graphics.Dc", ":drawText")).toMatchObject({ code: 0, report: { verdict: "registered", runtime: { kind: "native", owner: "Toybox.Graphics.Dc" } } });
  expect(report("Lang.Number", ":toString").report).toMatchObject({ verdict: "registered", sdk: { declaredIn: "Toybox.Lang.Object" } });
  const old = report("Graphics", ":createBufferedBitmap", "--ciq", "3.0.0");
  expect(old).toMatchObject({ code: 3, report: { verdict: "unavailable", apiLevel: { ok: false, reason: "newer" }, runtime: { kind: "native" } } });
}, 30_000);

test("an inherited method needs the API level of the class being queried", () => {
  expect(report("Graphics.BitmapTexture", ":toString", "--ciq", "3.0.0")).toMatchObject({
    code: 3,
    report: {
      sdk: { declaredIn: "Toybox.Lang.Object" },
      apiLevel: { ok: false, reason: "newer", path: "Toybox.Graphics.BitmapTexture" },
    },
  });
}, 30_000);

test("human output names each fact, and bad arguments are refused", () => {
  const r = mj("Toybox.Media", ":getCachedContentObj");
  expect(r.out).toContain("not registered: mj has no native for it");
  expect(r.out).toContain("result: the SDK has it for this target, mj doesn't implement it (exit 4)");
  for (const bad of [["Graphics", ":drawText", "--frames", "3"], ["Graphics", ":drawText", "--ciq", "5"], ["a", "b", "c"], ["Graphics.1x"]]) expect(mj(...bad).code).toBe(1);
}, 30_000);
