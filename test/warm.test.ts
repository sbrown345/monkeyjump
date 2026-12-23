// The warm compiler daemon must write the same bytes as a cold monkeyc,
// including after switching projects and after a compile error.

import { expect, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAsync, buildCold } from "../src/build/build.ts";
import { socketPath } from "../src/build/warm.ts";
import { sdkPath } from "../src/sim/profile.ts";

const root = join(import.meta.dir, "..");
let sdk: string | undefined;
try { sdk = sdkPath(); } catch {}

test.skipIf(!sdk)("warm build matches cold build", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-warm-"));
  try {
    const basic = join(tmp, "basic"), hazards = join(tmp, "hazards");
    cpSync(join(root, "fixtures/basic"), basic, { recursive: true });
    cpSync(join(root, "fixtures/hazards"), hazards, { recursive: true });
    const outB = join(tmp, "out-b/B.prg"), outH = join(tmp, "out-h/H.prg");

    expect(buildCold(basic, { out: outB }).ok).toBe(true);
    const coldB = readFileSync(outB);
    expect(buildCold(hazards, { out: outH }).ok).toBe(true);
    const coldH = readFileSync(outH);

    // Every test file shares the daemon. It exits after MAX_BUILDS, and until the next one is up a build falls back to cold.
    const warmBuild = async (dir: string, out: string) => {
      for (;;) {
        const r = await buildAsync(dir, { out });
        if (r.warm) return r;
        await Bun.sleep(100);
      }
    };
    await warmBuild(basic, outB);
    const sock = socketPath(sdk!);

    const silentClient = await Bun.connect({ unix: sock, socket: { data() {} } });
    rmSync(outH);
    const wH = await warmBuild(hazards, outH);
    silentClient.end();
    expect(wH.ok).toBe(true);
    expect(Buffer.compare(readFileSync(outH), coldH)).toBe(0);

    const src = join(basic, "source/BasicApp.mc");
    const orig = readFileSync(src, "utf8");
    writeFileSync(src, orig + "\nfunction broken( {\n");
    const bad = await warmBuild(basic, outB);
    expect(bad.ok).toBe(false);
    expect(bad.errors[0]?.file?.endsWith("/basic/source/BasicApp.mc")).toBe(true);

    writeFileSync(src, orig);
    rmSync(outB, { force: true });
    const wB = await warmBuild(basic, outB);
    expect(wB.ok).toBe(true);
    expect(Buffer.compare(readFileSync(outB), coldB)).toBe(0);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}, 180_000);
