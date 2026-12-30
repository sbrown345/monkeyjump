import { expect, test } from "bun:test";
import { join } from "node:path";
import { sharedPrg, type SharedApp } from "./fixtures.ts";

const mj = (app: SharedApp, args: string[]) => {
  const run = Bun.spawnSync([process.execPath, join(import.meta.dir, "..", "src", "cli.ts"), "run", sharedPrg(app), "--no-log-file", ...args]);
  return { exit: run.exitCode, said: `${run.stdout}${run.stderr}` };
};

for (const app of ["demos/floodlit", "demos/skylark", "demos/sunflower"] as const) {
  test(`${app} waits instead of crashing when other apps leave it 1 to 5 MB of graphics memory`, () => {
    for (const pool of ["1M", "2M", "5M"]) {
      const { exit, said } = mj(app, ["--boost", `pool=${pool}`, "wait 12s"]);
      expect(said).not.toContain("OutOfGraphicsMemory");
      expect(said).not.toContain("Unhandled Exception");
      expect(exit).toBe(0);
    }
  });

  test(`${app} loads once there is graphics memory again`, () => {
    const { exit, said } = mj(app, ["--full-pool-at", "1", "until view.ready == true 30s"]);
    expect(said).not.toContain("Unhandled Exception");
    expect(exit).toBe(0);
  });
}
