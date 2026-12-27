import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { DEFAULT_DEVICE, sdkPath } from "../src/sim/profile.ts";
import { captureMj, inkOf } from "../tools/fontdiff.ts";

let sdk: string | undefined;
try { sdk = sdkPath(); } catch {}

const FIXTURE = join(import.meta.dir, "../fixtures/turnedtext");
const LARGEST_SHARE_OF_INK_OUT_OF_PLACE = 0.2;

test.skipIf(!sdk)("turned and curved text puts its letters where Garmin's simulator does", () => {
  const garmin = JSON.parse(readFileSync(join(FIXTURE, "garmin-ink.json"), "utf8")) as Record<string, number>[];
  const out = mkdtempSync(join(tmpdir(), "mj-turned-text-"));
  const built = buildCold(FIXTURE, { out: join(out, "TurnedText.prg") });
  if (!built.ok) throw new Error(built.raw);
  const { shots } = captureMj(built.prg!, DEFAULT_DEVICE, out, garmin.length);
  const outOfPlace = garmin.map((theirs, page) => {
    const ours = inkOf(shots[page]!), squares = new Set([...Object.keys(theirs), ...Object.keys(ours)]);
    const difference = [...squares].reduce((sum, at) => sum + Math.abs((theirs[at] ?? 0) - (ours[at] ?? 0)), 0);
    return difference / Object.values(theirs).reduce((sum, ink) => sum + ink, 0);
  });
  expect(outOfPlace.map((share, page) => ({ page, share })).filter(({ share }) => share > LARGEST_SHARE_OF_INK_OUT_OF_PLACE)).toEqual([]);
}, 60_000);
