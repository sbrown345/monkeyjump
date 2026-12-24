// The warm compiler daemon must write the same bytes as a cold monkeyc,
// including after switching projects and after a compile error.

import { expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { branchesNearExtendedCode, buildAsync, buildCold, slowBuildWarning } from "../src/build/build.ts";
import { monkeycWarm, socketPath } from "../src/build/warm.ts";
import { ensureDevKey } from "../src/build/keys.ts";
import { DEFAULT_DEVICE, sdkPath } from "../src/sim/profile.ts";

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

    const abandoned = join(tmp, "abandoned/B.prg");
    const busy = warmBuild(hazards, outH);
    await Bun.sleep(20);
    expect(await monkeycWarm(sdk!, ["-f", join(basic, "monkey.jungle"), "-d", DEFAULT_DEVICE, "-o", abandoned, "-y", ensureDevKey()], 50)).toBe(null);
    await busy;
    await warmBuild(basic, outB);
    expect(existsSync(abandoned)).toBe(false);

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

test.skipIf(!sdk)("a build too big for the warm compiler's memory goes to a cold one, not back as a failure", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-warm-oom-")), noSdk = join(tmp, "no-sdk"), sock = socketPath(noSdk);
  mkdirSync(dirname(sock), { recursive: true, mode: 0o700 });
  const smallHeap = "-Xmx80m";
  const daemon = Bun.spawn(["java", smallHeap, "-Djava.security.manager=allow", "-cp", join(sdk!, "bin/monkeybrains.jar"), join(root, "src/build/MonkeycDaemon.java"), sock], { stdout: "ignore", stderr: "pipe" });
  let log = "";
  const logged = (async () => { for await (const chunk of daemon.stderr) log += Buffer.from(chunk).toString(); })();
  try {
    while (!log.includes("daemon ready") && daemon.exitCode === null) await Bun.sleep(50);
    const args = ["-f", join(root, "fixtures/hazards/monkey.jungle"), "-d", DEFAULT_DEVICE, "-o", join(tmp, "H.prg"), "-y", ensureDevKey()];
    expect(await monkeycWarm(noSdk, args)).toBe(null);
    expect((await monkeycWarm(noSdk, ["-v"]))?.status).toBe(0);
    daemon.kill();
    await logged;
    expect(log).toContain("compiler ran out of memory");
  } finally {
    daemon.kill();
    rmSync(sock, { force: true });
    rmSync(`${sock}.lock`, { force: true });
    rmSync(tmp, { recursive: true, force: true });
  }
}, 60_000);

test("a build waits its turn for a limited time, then for as long as the compiler takes", async () => {
  const noSdk = join(tmpdir(), "mj-no-sdk"), sock = socketPath(noSdk);
  mkdirSync(dirname(sock), { recursive: true, mode: 0o700 });
  rmSync(sock, { force: true });
  let reply = (_: { write(s: string): unknown; end(): unknown }) => {};
  let hungUp = false;
  const server = Bun.listen({ unix: sock, socket: { data(s) { reply(s); }, close() { hungUp = true; } } });
  try {
    reply = (s) => {
      s.write("\x01");
      setTimeout(() => { s.write("WARNING: slow\0" + "0\n"); s.end(); }, 400);
    };
    expect(await monkeycWarm(noSdk, ["-v"], 100)).toEqual({ status: 0, out: "WARNING: slow" });

    reply = () => {};
    hungUp = false;
    expect(await monkeycWarm(noSdk, ["-v"], 100)).toBe(null);
    await Bun.sleep(50);
    expect(hungUp).toBe(true);
  } finally {
    server.stop(true);
    rmSync(sock, { force: true });
  }
});

test("a slow build names its extended code, and a quick one or one without much of it doesn't", () => {
  expect(slowBuildWarning(720_000, 2_688_143)).toContain("took 720 s and holds 2625 KB of (:extendedCode)");
  expect(slowBuildWarning(12_000, 2_688_143)).toBeUndefined();
  expect(slowBuildWarning(720_000, 8_000)).toBeUndefined();
});

test("only branches in files that use extended code count towards the early slow-build warning", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-branches-"));
  try {
    mkdirSync(join(dir, "source")), mkdirSync(join(dir, "bin"));
    const table = "function t(i) { if (i < 1) { return 7; } if (i < 2) { return 9; } return 0; }\n";
    writeFileSync(join(dir, "source/Tables.mc"), "(:extendedCode)\n" + table);
    writeFileSync(join(dir, "source/Game.mc"), table);
    writeFileSync(join(dir, "bin/Old.mc"), "(:extendedCode)\n" + table);
    expect(branchesNearExtendedCode(dir)).toBe(2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
