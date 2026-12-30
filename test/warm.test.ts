// The warm compiler daemon must write the same bytes as a cold monkeyc,
// including after switching projects and after a compile error.

import { expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { buildAsync, buildCold } from "../src/build/build.ts";
import { packedResources } from "../src/build/folder.ts";
import { bigFunctions, findBigFunctions, slowBuildWarning } from "../src/build/slow.ts";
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

    const late = join(tmp, "late/B.prg"), args = ["-f", join(basic, "monkey.jungle"), "-d", DEFAULT_DEVICE, "-o", late, "-y", ensureDevKey()];
    const gaveUp = Promise.withResolvers<void>();
    await Bun.connect({ unix: socketPath(sdk!), socket: { open(s) { s.write(args.map((a) => `${a}\0`).join("") + "\0"); }, data(s) { s.end(); }, close() { gaveUp.resolve(); } } });
    await gaveUp.promise;
    await warmBuild(hazards, outH);
    expect(existsSync(late)).toBe(false);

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
});

test.skipIf(!sdk)("a folder with an accent in its name builds, warm or cold, whatever locale the compiler was started from", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "mjl-")), app = join(tmp, "café"), bin = join(tmp, "bin"), runtime = join(tmp, "run"), pids = join(tmp, "pids");
  cpSync(join(root, "fixtures/basic"), app, { recursive: true, filter: (p) => !p.includes("/bin") });
  mkdirSync(bin);
  mkdirSync(runtime, { mode: 0o700 });
  writeFileSync(join(bin, "java"), `#!/bin/sh\ncase "$*" in *MonkeycDaemon.java*) echo $$ >> "${pids}";; esac\nexec "${Bun.which("java")}" "$@"\n`, { mode: 0o755 });
  const code = `import { buildAsync } from ${JSON.stringify(join(root, "src/build/build.ts"))};
const out = ${JSON.stringify(join(tmp, "B.prg"))}, app = ${JSON.stringify(app)}, cold = await buildAsync(app, { out });
let warm = cold;
while (warm.ok && !warm.warm) { await Bun.sleep(200); warm = await buildAsync(app, { out }); }
console.log(JSON.stringify([cold, warm].map((b) => ({ ok: b.ok, warm: b.warm, errors: b.errors }))));`;
  try {
    const locales = { LC_ALL: "C", LANG: "C", LC_CTYPE: "C" };
    const r = Bun.spawnSync([process.execPath, "-e", code], { env: { ...process.env, ...locales, XDG_RUNTIME_DIR: runtime, PATH: `${bin}:${process.env.PATH}` } });
    expect(JSON.parse(r.stdout.toString())).toEqual([{ ok: true, warm: false, errors: [] }, { ok: true, warm: true, errors: [] }]);
  } finally {
    const startedHere = (pid: string) => Bun.spawnSync(["ps", "-o", "args=", "-p", pid]).stdout.toString().includes(runtime);
    for (const pid of existsSync(pids) ? readFileSync(pids, "utf8").trim().split("\n") : []) if (startedHere(pid)) process.kill(Number(pid));
    rmSync(tmp, { recursive: true, force: true });
  }
});

test.skipIf(!sdk)("the warm compiler says when it ran out of memory, and builds the next app", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-warm-oom-")), noSdk = join(tmp, "no-sdk"), sock = socketPath(noSdk);
  mkdirSync(dirname(sock), { recursive: true, mode: 0o700 });
  const smallHeap = "-Xmx80m";
  const daemon = Bun.spawn(["java", smallHeap, "-Djava.security.manager=allow", "-cp", join(sdk!, "bin/monkeybrains.jar"), join(root, "src/build/MonkeycDaemon.java"), sock], { stdout: "ignore", stderr: "pipe" });
  let log = "";
  const logged = (async () => { for await (const chunk of daemon.stderr) log += Buffer.from(chunk).toString(); })();
  try {
    while (!log.includes("daemon ready") && daemon.exitCode === null) await Bun.sleep(50);
    const args = ["-f", join(root, "fixtures/hazards/monkey.jungle"), "-d", DEFAULT_DEVICE, "-o", join(tmp, "H.prg"), "-y", ensureDevKey()];
    expect(await monkeycWarm(noSdk, args)).toMatchObject({ out: expect.stringContaining("java.lang.OutOfMemoryError") });
    expect(await monkeycWarm(noSdk, ["-v"])).toMatchObject({ status: 0 });
    daemon.kill();
    await logged;
  } finally {
    daemon.kill();
    rmSync(sock, { force: true });
    rmSync(`${sock}.lock`, { force: true });
    rmSync(tmp, { recursive: true, force: true });
  }
});

test.skipIf(!sdk)("a warm compiler that dies partway leaves no damaged picture in the app, and one that runs out of memory keeps its pictures", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "mjd-")), app = join(tmp, "app"), bin = join(tmp, "bin"), out = join(tmp, "out/B.prg"), packed = packedResources(out);
  cpSync(join(root, "fixtures/basic"), app, { recursive: true, filter: (p) => !p.includes("/bin") });
  mkdirSync(bin);
  mkdirSync(join(tmp, "run"), { mode: 0o700 });
  writeFileSync(join(bin, "java"), `#!/bin/sh\ncase "$*" in *MonkeycDaemon.java*) exit 1;; esac\nexec "${Bun.which("java")}" "$@"\n`, { mode: 0o755 });
  const { PATH, XDG_RUNTIME_DIR } = process.env;
  let server: { stop(force: boolean): void } | undefined;
  try {
    Object.assign(process.env, { PATH: `${bin}:${PATH}`, XDG_RUNTIME_DIR: join(tmp, "run") });
    expect(buildCold(app, { out }).ok).toBe(true);
    const whole = readFileSync(out), pictures = readdirSync(packed).filter((name) => name.startsWith("i"));
    expect(pictures.length).toBeGreaterThan(0);
    const asPacked = () => pictures.map((name) => statSync(join(packed, name)).mtimeMs), before = asPacked();
    let died = false, outOfMemory = true;
    server = Bun.listen({ unix: socketPath(sdk!), socket: { data(s, d) {
      if (d.length > 1) { s.write("\x01"); return; }
      if (outOfMemory) s.write("java.lang.OutOfMemoryError: Java heap space\0" + "1\n");
      else for (const name of pictures) truncateSync(join(packed, name), 1);
      died = !outOfMemory;
      s.end();
    } } });
    expect(await buildAsync(app, { out })).toMatchObject({ ok: true, warm: false });
    expect(asPacked()).toEqual(before);
    outOfMemory = false;
    const r = await buildAsync(app, { out });
    expect(died).toBe(true);
    expect(r).toMatchObject({ ok: true, warm: false });
    expect(readFileSync(out).equals(whole)).toBe(true);
  } finally {
    server?.stop(true);
    process.env.PATH = PATH;
    if (XDG_RUNTIME_DIR === undefined) delete process.env.XDG_RUNTIME_DIR;
    else process.env.XDG_RUNTIME_DIR = XDG_RUNTIME_DIR;
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("a build waits its turn for a limited time, then for as long as the compiler takes", async () => {
  const noSdk = join(tmpdir(), "mj-no-sdk"), sock = socketPath(noSdk);
  mkdirSync(dirname(sock), { recursive: true, mode: 0o700 });
  rmSync(sock, { force: true });
  let reply = (_: { write(s: string): unknown; end(): unknown }) => {};
  let hungUp = false, answered = false;
  const server = Bun.listen({ unix: sock, socket: { data(s, d) { if (d.length === 1 && d[0] === 2) answered = true; else reply(s); }, close() { hungUp = true; } } });
  try {
    reply = (s) => {
      s.write("\x01");
      setTimeout(() => { s.write("WARNING: slow\0" + "0\n"); s.end(); }, 400);
    };
    expect(await monkeycWarm(noSdk, ["-v"], 100)).toEqual({ status: 0, out: "WARNING: slow" });
    expect(answered).toBe(true);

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

test("checkouts share one warm compiler", () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-share-")), runtime = join(tmp, "run");
  mkdirSync(runtime, { mode: 0o700 });
  const pathFrom = (checkout: string) => {
    cpSync(join(root, "src/build"), join(tmp, checkout, "src/build"), { recursive: true });
    const code = `import { socketPath } from ${JSON.stringify(join(tmp, checkout, "src/build/warm.ts"))}; console.log(socketPath("/sdk"));`;
    return Bun.spawnSync([process.execPath, "-e", code], { env: { ...process.env, XDG_RUNTIME_DIR: runtime } }).stdout.toString().trim();
  };
  try {
    expect(pathFrom("a")).toStartWith(join(runtime, "mj"));
    expect(pathFrom("b")).toBe(pathFrom("a"));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

const table = (name: string, ifs: number) => `function ${name}(i as Number) as Number {\n${Array.from({ length: ifs }, (_, i) => `  if (i == ${i}) { return ${i * 7}; }`).join("\n")}\n  return 0;\n}\n`;

test("the slow-build warning names a function with too many branches, and not the same branches split up", () => {
  const warning = slowBuildWarning(bigFunctions(`// function old() {\n${table("tiny", 10)}${table("lookup", 1000)}`, "source/T.mc"));
  expect(warning).toContain("source/T.mc:15 lookup: 1000 branches");
  expect(warning).not.toContain("tiny");
  expect(slowBuildWarning(bigFunctions(Array.from({ length: 10 }, (_, i) => table(`part${i}`, 100)).join(""), "source/T.mc"))).toBeUndefined();
});

test("the slow-build warning names a very long array, and not the same numbers in short ones", () => {
  const numbers = (n: number) => `[${Array.from({ length: n }, (_, i) => i)}]`;
  expect(slowBuildWarning(bigFunctions(`function all() { return ${numbers(20_000)}; }`, "source/T.mc"))).toContain("all: an array of 20000 items");
  expect(slowBuildWarning(bigFunctions(`function parts() { return [${Array.from({ length: 20 }, () => numbers(1000))}]; }`, "source/T.mc"))).toBeUndefined();
});

test("only files the jungle compiles count towards the slow-build warning", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-slow-"));
  try {
    for (const at of ["source", "gen/source", "proto"]) {
      mkdirSync(join(dir, at), { recursive: true });
      writeFileSync(join(dir, at, "T.mc"), table("lookup", 1000));
    }
    const jungle = join(dir, "monkey.jungle");
    writeFileSync(jungle, "project.manifest = manifest.xml\nbase.sourcePath = source;gen/source\n");
    expect(findBigFunctions(dir, jungle).map((f) => f.at)).toEqual(["source/T.mc:1", "gen/source/T.mc:1"]);
    writeFileSync(jungle, "base.sourcePath = gen/**.mc\n");
    expect(findBigFunctions(dir, jungle).map((f) => f.at)).toEqual(["gen/source/T.mc:1"]);
    writeFileSync(jungle, "project.manifest = manifest.xml\n");
    expect(findBigFunctions(dir, jungle)).toHaveLength(3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
