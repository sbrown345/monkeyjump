import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Session } from "../src/session.ts";
import { buildRunner } from "./runner-app.ts";

test("a backlight held on for a minute throws, and a pause lets it on again", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-backlight-"));
  try {
    const prg = await buildRunner(tmp, "lit", {
      field: "var mAsked as Number = -4000; var mRefused as Array<Number> = [] as Array<Number>;",
      onUpdate: `if (now - mAsked >= (mRefused.size() == 1 && now < 90000 ? 20000 : 4000)) {
          mAsked = now;
          try { Toybox.Attention.backlight(true); } catch (e instanceof Toybox.Attention.BacklightOnTooLongException) { mRefused.add(now); System.println("refused " + now + " " + e.getErrorMessage()); }
        }`,
    });
    const { sim } = new Session(prg, { logFile: false }).start();
    sim.runFor(160_000);
    const refused = sim.log.map((l) => l.text).filter((t) => t.startsWith("refused"));
    expect(refused[0]).toMatch(/^refused 6\d{4} 1 min limit exceeded$/);
    expect(refused).toHaveLength(2);
    expect(sim.crash).toBeNull();
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}, 60_000);
