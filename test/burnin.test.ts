import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadApi } from "../src/api/apimir.ts";
import { buildCold } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE, loadProfile } from "../src/sim/profile.ts";
import { burnIn, watchBurnIn } from "../src/sim/burnin.ts";
import type { Simulator } from "../src/sim/sim.ts";

function check(ciqVersion: string, litPixel: (i: number, minute: number) => number, minutes = 5) {
  const profile = { ...loadProfile(DEFAULT_DEVICE), width: 10, height: 10, round: false, ciqVersion };
  let minute = 0;
  const sim = { profile, api: loadApi(), runFor() { minute++; }, screenshot: () => ({ px: Uint32Array.from({ length: 100 }, (_, i) => litPixel(i, minute)) }) };
  return [...watchBurnIn(sim as unknown as Simulator, minutes)].at(-1)!;
}

test("since the Venu 2 a sleeping face is limited by luminance, so dim pixels may stay lit", () => {
  expect(check("6.0.0", (i) => (i < 30 ? 0xff404040 : 0xff000000))).toMatchObject({ rule: "luminance", ok: true, maxLitPct: 30, maxLuminancePct: 7.53, maxConsecutiveMinutes: 5 });
  expect(check("6.0.0", (i) => (i < 10 ? 0xffffffff : 0xff000000))).toMatchObject({ ok: false, maxLuminancePct: 10 });
});

test("the original Venu is limited by lit pixels and by how long each stays lit", () => {
  expect(check("3.2.6", (i) => (i < 5 ? 0xff101010 : 0xff000000))).toMatchObject({ rule: "pixels", ok: false, maxConsecutiveMinutes: 5 });
  expect(check("3.2.6", (i, minute) => (Math.floor(i / 5) === minute ? 0xffffffff : 0xff000000))).toMatchObject({ rule: "pixels", ok: true, maxConsecutiveMinutes: 1 });
});

test("the Station demo never leaves a pixel lit for two minutes in a row while it sleeps", () => {
  const prg = join(mkdtempSync(join(tmpdir(), "mj-station-")), "Station.prg");
  const built = buildCold(join(import.meta.dir, "..", "demos", "station"), { out: prg });
  if (!built.ok) throw new Error(built.raw);
  const session = new Session(prg);
  session.start();
  session.run("wait 1s; sleep");
  const result = burnIn(session.sim, 1440);
  expect(session.sim.crash).toBeNull();
  expect(result).toMatchObject({ minutes: 1440, ok: true, maxConsecutiveMinutes: 1 });
  expect(result.avgLitPct).toBeGreaterThan(0.5);
});
