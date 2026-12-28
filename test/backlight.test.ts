import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Session } from "../src/session.ts";
import { ciqHome, loadProfile } from "../src/sim/profile.ts";
import { buildRunner } from "./runner-app.ts";

test("a call that would keep the light on past a minute throws, until the light has gone off by itself", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-backlight-"));
  try {
    const prg = await buildRunner(tmp, "lit", {
      field: "var mAsked as Number = -4000; var mRefused as Array<Number> = [] as Array<Number>;",
      onUpdate: `if (now - mAsked >= 4000) {
          mAsked = now;
          try { Toybox.Attention.backlight(true); } catch (e instanceof Toybox.Attention.BacklightOnTooLongException) { mRefused.add(now); System.println("refused " + now + " " + e.getErrorMessage()); }
        }`,
    });
    const { sim } = new Session(prg, { logFile: false }).start();
    sim.runFor(180_000);
    const refused = sim.log.map((l) => l.text).filter((t) => t.startsWith("refused"));
    expect(refused[0]).toMatch(/^refused 4[89]\d{3} 1 min limit exceeded$/);
    const at = refused.map((t) => Number(t.split(" ")[1])), minutes = at.filter((t, i) => !(t - at[i - 1]! < 5000));
    expect(minutes).toHaveLength(3);
    expect(at.length / minutes.length).toBeLessThan(4);
    expect(sim.crash).toBeNull();
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}, 60_000);

const INSTALLED = readdirSync(join(ciqHome(), "Devices"));
test("only an AMOLED watch refuses, letting go starts the minute again, and an uncaught refusal ends the app", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-backlight-"));
  try {
    const ask = (light: string) => ({ field: "var mAsked as Number = -4000; var mCalls as Number = 0;", onUpdate: `if (now - mAsked >= 4000) { mAsked = now; mCalls++; Toybox.Attention.backlight(${light}); }` });
    const [held, letGo] = await Promise.all([buildRunner(join(tmp, "a"), "held", ask("true")), buildRunner(join(tmp, "b"), "letgo", ask("mCalls % 5 != 0"))]);
    const crashOf = (prg: string, deviceId?: string) => {
      const { sim } = new Session(prg, { logFile: false, deviceId }).start();
      sim.runFor(100_000);
      return sim.crash ? JSON.stringify(sim.crash) : undefined;
    };
    const reflective = INSTALLED.find((id) => { const p = loadProfile(id); return p.display !== "amoled" && Number(p.ciqVersion.split(".")[0]) >= 5; });
    expect(String(crashOf(held!))).toContain("1 min limit exceeded");
    expect(crashOf(letGo!)).toBeUndefined();
    if (reflective) expect(crashOf(held!, reflective)).toBeUndefined();
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}, 60_000);
