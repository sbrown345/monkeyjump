import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE, sdkPath } from "../src/sim/profile.ts";
import { captureMj, inkOf } from "../tools/fontdiff.ts";

let sdk: string | undefined;
try { sdk = sdkPath(); } catch {}

const FIXTURE = join(import.meta.dir, "../fixtures/turnedtext");
const INK_FILES = { garmin: "garmin-ink.json", watch: "watch-ink.json" };
type Ink = Record<string, number>;
const inkFile = (of: keyof typeof INK_FILES): Ink[] => JSON.parse(readFileSync(join(FIXTURE, INK_FILES[of]), "utf8"));

function build(jungle: string) {
  const out = mkdtempSync(join(tmpdir(), "mj-turned-text-"));
  const built = buildCold(FIXTURE, { jungle: join(FIXTURE, jungle), out: join(out, "TurnedText.prg") });
  if (!built.ok) throw new Error(built.raw);
  return { out, prg: built.prg! };
}

function shareOutOfPlace(theirs: Ink, ours: Ink) {
  const squares = [...new Set([...Object.keys(theirs), ...Object.keys(ours)])];
  const difference = squares.reduce((sum, at) => sum + Math.abs((theirs[at] ?? 0) - (ours[at] ?? 0)), 0);
  return difference / Object.values(theirs).reduce((sum, ink) => sum + ink, 0);
}

const pagesOver = (limit: number, theirs: Ink[], ours: Ink[]) =>
  theirs.map((ink, page) => ({ page, share: shareOutOfPlace(ink, ours[page]!) })).filter(({ share }) => share > limit);

test.skipIf(!sdk)("turned and curved text puts its letters where Garmin's simulator does", () => {
  const garmin = inkFile("garmin"), { out, prg } = build("monkey.jungle");
  expect(pagesOver(0.2, garmin, captureMj(prg, DEFAULT_DEVICE, out, garmin.length).shots.map(inkOf))).toEqual([]);
}, 60_000);

test.skipIf(!sdk)("turned and curved text puts its letters where the fenix 9 Pro does (firmware 8.26)", () => {
  const watch = inkFile("watch"), s = new Session(build("watch.jungle").prg, { deviceId: DEFAULT_DEVICE }).start();
  const ours = watch.map(() => {
    s.sim.runFor(300);
    const ink = inkOf(s.sim.screen.quantised(s.sim.profile.channelBits));
    s.run("press down");
    return ink;
  });
  expect(pagesOver(0.06, watch, ours)).toEqual([]);
}, 60_000);
