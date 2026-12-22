import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { Session } from "../src/session.ts";

const DIR = join(import.meta.dir, "..", "fixtures", "contracts");
const LAUNCHES = 80;

test("mj refuses the drawing arguments Garmin's simulator refuses", () => {
  const built = buildCold(DIR, { device: DEFAULT_DEVICE });
  if (!built.ok) throw new Error(built.raw);
  const session = new Session(built.prg, { logFile: false });
  session.start();
  const lines: string[] = [];
  for (let i = 0; i < LAUNCHES; i++) {
    session.run("wait 90s");
    lines.push(...session.sim.log.map((l) => l.text).filter((l) => l.startsWith("= ")).map((l) => l.slice(2)));
    if (!session.sim.crash) break;
    session.run("relaunch");
  }
  expect(lines).toEqual(readFileSync(join(DIR, "expected-garmin.txt"), "utf8").trimEnd().split("\n"));
});
