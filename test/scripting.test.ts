import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Session, resolvePath, valueToJson, type SessionSnapshot } from "../src/scripting.ts";
import { screenHash } from "../src/web/tape.ts";
import { sharedPrg } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..");
const TSC = join(ROOT, "node_modules", ".bin", "tsc");

function run(cmd: string[], cwd: string, env: Record<string, string | undefined>) {
  const out = Bun.spawnSync(cmd, { cwd, env, stdout: "pipe", stderr: "pipe" });
  if (out.exitCode !== 0) {
    throw new Error(`${cmd.join(" ")} failed (${out.exitCode}):\n${out.stdout.toString()}\n${out.stderr.toString()}`);
  }
  return out.stdout.toString();
}

function observe(session: Session) {
  const watch = (s: Session) => ({
    clock: s.sim.clock,
    ops: s.sim.vm.ops,
    frames: s.sim.frameCount,
    screen: screenHash(s.sim),
    crash: s.sim.crash ? `${s.sim.crash.kind}: ${s.sim.crash.detail}` : null,
    launches: s.launches,
    storage: [...s.sim.storage].map(([k, v]) => [k, valueToJson(v)]),
    journal: s.journal.slice(),
    log: s.sim.log.map((l) => l.text),
    view: valueToJson(resolvePath(s.sim, "view")),
  });
  return { primary: watch(session), peers: session.peers.map(watch) };
}

test("external project links monkeyjump, typechecks, and drives a PRG via the scripting API", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-scripting-"));
  const bunHome = join(dir, "bunhome");
  const appDir = join(dir, "app");
  const env = { ...process.env, BUN_INSTALL: bunHome };
  try {
    const prg = sharedPrg("fixtures/basic");
    run(["bun", "link"], ROOT, env);
    Bun.spawnSync(["mkdir", "-p", appDir]);
    writeFileSync(join(appDir, "bunfig.toml"), `[install]\nauto = "disable"\nexact = true\nlinker = "isolated"\nignoreScripts = true\n`);
    writeFileSync(join(appDir, "package.json"), JSON.stringify({
      name: "external-script-test",
      private: true,
      type: "module",
      devDependencies: {
        monkeyjump: "link:monkeyjump",
      },
    }, null, 2));
    writeFileSync(join(appDir, "tsconfig.json"), JSON.stringify({
      compilerOptions: {
        target: "ESNext",
        module: "ESNext",
        moduleResolution: "bundler",
        strict: true,
        noUncheckedIndexedAccess: true,
        skipLibCheck: true,
        types: ["bun-types"],
        typeRoots: [join(ROOT, "node_modules")],
        allowImportingTsExtensions: true,
        noEmit: true,
      },
      include: ["drive.ts"],
    }, null, 2));
    writeFileSync(join(appDir, "drive.ts"), `import {
  Canvas,
  MDict,
  MDouble,
  MFloat,
  MObj,
  Overdraw,
  Session,
  codeRows,
  encodeWav,
  liveApp,
  readAppTabs,
  render,
  resolvePath,
  setPath,
  valueToJson,
  type SessionSnapshot,
  type Simulator,
  type SnapshotOptions,
  type Value,
} from "monkeyjump";

const prg = process.argv[2]!;
const session = new Session(prg, { randomSeed: 7 }).start();
const sim: Simulator = session.sim;
const profile = sim.startCodeProfile();
session.run("wait 200ms");
const snapOpts: SnapshotOptions = { compress: false };
const snap: SessionSnapshot = session.snapshot(snapOpts);
const snapBytesBeforeDrop = session.snapshotBytes;
const clockAtSnap = sim.clock;
session.run("press up; wait 300ms");
const clockAfterStep = sim.clock;
session.restoreSnapshot(snap);
const clockAfterRestore = sim.clock;
session.dropSnapshot(snap);
const snapBytesAfterDrop = session.snapshotBytes;
const rows = codeRows(sim.prg, profile, "fn", 1000);
const view: Value = resolvePath(sim, "view");
const rendered = render(sim.vm, view, 0);
const wav = encodeWav(new Float32Array([0, 0.5, -0.5, 0]), 16000);
const canvas = new Canvas(4, 4, false);
const overdraw = new Overdraw(canvas, false);
const f = new MFloat(1.5);
const d = new MDouble(2.5);
console.log(JSON.stringify({
  crashed: sim.crash,
  frames: sim.frameCount,
  hasRows: rows.length >= 0,
  renderedNonEmpty: rendered.length > 0,
  wavBytes: wav.byteLength,
  hasOverdraw: typeof overdraw.stop === "function",
  isMObj: view instanceof MObj,
  isDictCtor: typeof MDict === "function",
  hasSetPath: typeof setPath === "function",
  hasLiveApp: typeof liveApp === "function",
  hasReadAppTabs: typeof readAppTabs === "function",
  jsonFloat: valueToJson(f),
  doubleVal: d.v,
  snapBytesPositive: snapBytesBeforeDrop > 0,
  snapClockMoved: clockAfterStep > clockAtSnap,
  snapRestoredClock: clockAfterRestore === clockAtSnap,
  snapBytesAfterDrop,
}));
`);
    run(["bun", "install"], appDir, env);
    run(["bun", "install", "--frozen-lockfile"], appDir, env);
    const lock = readFileSync(join(appDir, "bun.lock"), "utf8");
    expect(lock).toContain("monkeyjump@link:monkeyjump");
    expect(lock).not.toContain(ROOT);

    run(["bun", TSC, "--noEmit", "-p", join(appDir, "tsconfig.json")], appDir, env);
    const stdout = run(["bun", join(appDir, "drive.ts"), prg], appDir, env);
    const report = JSON.parse(stdout.trim()) as Record<string, unknown>;
    expect(report).toEqual({
      crashed: null,
      frames: expect.any(Number),
      hasRows: true,
      renderedNonEmpty: true,
      wavBytes: 52,
      hasOverdraw: true,
      isMObj: true,
      isDictCtor: true,
      hasSetPath: true,
      hasLiveApp: true,
      hasReadAppTabs: true,
      jsonFloat: { $f: 1.5 },
      doubleVal: 2.5,
      snapBytesPositive: true,
      snapClockMoved: true,
      snapRestoredClock: true,
      snapBytesAfterDrop: 0,
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("multiple branches from one snapshot match fresh launches bit-for-bit", () => {
  const prg = sharedPrg("fixtures/basic");
  const opts = { randomSeed: 42, logFile: false };
  const trunk = "wait 350ms; press enter; storage set branch \"base\"";
  const branches = [
    "press up; wait 250ms; storage set branch \"a\"",
    "press down; wait 400ms; tap 120 180; storage set branch \"b\"",
    "wait 150ms; press back; storage delete k",
  ];

  const session = new Session(prg, opts).start();
  session.run(trunk);
  const snap = session.snapshot();

  for (const branch of branches) {
    session.restoreSnapshot(snap);
    session.run(branch);

    const fresh = new Session(prg, opts).start();
    fresh.run(trunk);
    fresh.run(branch);

    expect(observe(session)).toEqual(observe(fresh));
  }

  session.dropSnapshot(snap);
  expect(session.snapshotBytes).toBe(0);

  const rngPrg = sharedPrg("demos/tictactoe");
  const rngSession = new Session(rngPrg, opts).start();
  rngSession.run("wait 300ms");
  const beforeRoll = rngSession.snapshot();

  rngSession.run("press enter; wait 100ms");
  const firstRoll = valueToJson(resolvePath(rngSession.sim, "view.mNumber"));
  rngSession.run("call view.host; wait 100ms");
  const secondRoll = valueToJson(resolvePath(rngSession.sim, "view.mNumber"));
  expect(secondRoll).not.toEqual(firstRoll);

  rngSession.restoreSnapshot(beforeRoll);
  rngSession.run("press enter; wait 100ms");
  const freshRng = new Session(rngPrg, opts).start();
  freshRng.run("wait 300ms; press enter; wait 100ms");
  expect(valueToJson(resolvePath(rngSession.sim, "view.mNumber"))).toEqual(firstRoll);
  expect(observe(rngSession)).toEqual(observe(freshRng));

  rngSession.dropSnapshot(beforeRoll);
  expect(rngSession.snapshotBytes).toBe(0);
});

test("snapshots restore cleanly across relaunch and crash", () => {
  const prg = sharedPrg("fixtures/verify");
  const opts = { randomSeed: 7, logFile: false };
  const session = new Session(prg, opts).start();
  session.run("wait 200ms; press up; press up");
  const beforeCrashAndRelaunch = session.snapshot();
  const expectedBefore = observe(session);

  session.run("press down");
  expect(session.sim.crash).not.toBeNull();
  const afterCrash = session.snapshot();

  session.restoreSnapshot(beforeCrashAndRelaunch);
  expect(session.sim.crash).toBeNull();
  expect(observe(session)).toEqual(expectedBefore);

  session.run("relaunch 300ms; press up");
  expect(session.launches).toBe(2);
  const afterRelaunch = session.snapshot();
  const expectedAfterRelaunch = observe(session);

  session.run("press up; press down");
  expect(session.sim.crash).not.toBeNull();

  session.restoreSnapshot(afterRelaunch);
  expect(session.sim.crash).toBeNull();
  expect(session.launches).toBe(2);
  expect(observe(session)).toEqual(expectedAfterRelaunch);

  session.restoreSnapshot(beforeCrashAndRelaunch);
  expect(session.sim.crash).toBeNull();
  expect(session.launches).toBe(1);
  expect(observe(session)).toEqual(expectedBefore);

  const cp = { ...session.checkpoint(), logFile: true };
  session.restore(cp);
  expect(session.checkpoint().logFile).toBe(true);
  session.restoreSnapshot(beforeCrashAndRelaunch);
  session.run("relaunch 200ms; press up");
  expect(session.checkpoint().logFile).toBe(false);
  const freshAfterRelaunch = new Session(prg, opts).start();
  freshAfterRelaunch.run("wait 200ms; press up; press up; relaunch 200ms; press up");
  expect(observe(session)).toEqual(observe(freshAfterRelaunch));

  session.restoreSnapshot(afterCrash);
  expect(session.sim.crash).not.toBeNull();

  session.dropSnapshot(beforeCrashAndRelaunch);
  session.dropSnapshot(afterCrash);
  session.dropSnapshot(afterRelaunch);
  expect(session.snapshotBytes).toBe(0);
});

test("snapshots restore two linked watches together", () => {
  const prg = sharedPrg("demos/tictactoe");
  const opts = { randomSeed: 7, logFile: false };
  const makeGroup = () => {
    const host = new Session(prg, opts);
    host.addPeer(prg);
    return host.start();
  };

  const trunk = "wait 500ms; press enter; 2: press down; wait 1s; tap 232 243; wait 600ms";
  const branchA = "2: tap 163 174; wait 600ms";
  const branchB = "2: tap 232 174; wait 600ms; tap 300 243; wait 600ms";

  const session = makeGroup();
  session.run(trunk);
  expect(() => session.peers[0]!.snapshot()).toThrow("snapshot: take it on watch 1");
  const snap = session.snapshot();

  for (const branch of [branchA, branchB]) {
    session.restoreSnapshot(snap);
    session.run(branch);

    const fresh = makeGroup();
    fresh.run(trunk);
    fresh.run(branch);

    expect(observe(session)).toEqual(observe(fresh));
  }

  session.dropSnapshot(snap);
  expect(session.snapshotBytes).toBe(0);
});

test("compressed snapshots deflate off-thread and restore exact state", async () => {
  const prg = sharedPrg("demos/raycrawl");
  const opts = { randomSeed: 7, logFile: false };
  const session = new Session(prg, opts).start();
  session.run("wait 300ms; press enter; wait 200ms");
  const snap1 = session.snapshot({ compress: true });
  const initialBytes = session.snapshotBytes;
  const expected1 = observe(session);

  session.run("press up; wait 300ms; tap 233 233; wait 300ms");
  const snap2 = session.snapshot({ compress: true });
  const expected2 = observe(session);
  const bothBeforeCompress = session.snapshotBytes;

  const deadline = performance.now() + 2000;
  while (session.snapshotBytes >= initialBytes && performance.now() < deadline) await Bun.sleep(10);
  expect(session.snapshotBytes).toBeLessThan(bothBeforeCompress);
  expect(session.snapshotBytes).toBeLessThan(initialBytes);

  session.run("press down; wait 300ms");
  session.restoreSnapshot(snap1);
  expect(observe(session)).toEqual(expected1);

  session.restoreSnapshot(snap2);
  expect(observe(session)).toEqual(expected2);

  session.dropSnapshot(snap1);
  session.dropSnapshot(snap2);
  expect(session.snapshotBytes).toBe(0);
});

test("snapshot lifecycle enforces ownership, drop idempotency, and dropped-restore errors", () => {
  const prg = sharedPrg("fixtures/basic");
  const a = new Session(prg, { randomSeed: 7, logFile: false }).start();
  const b = new Session(prg, { randomSeed: 7, logFile: false }).start();
  expect(a.snapshotBytes).toBe(0);

  a.run("wait 200ms");
  const snapA: SessionSnapshot = a.snapshot();
  expect(a.snapshotBytes).toBeGreaterThan(0);

  expect(() => b.restoreSnapshot(snapA)).toThrow("restoreSnapshot: this snapshot belongs to another Session");
  expect(() => b.dropSnapshot(snapA)).toThrow("dropSnapshot: this snapshot belongs to another Session");
  expect(() => a.restoreSnapshot({} as SessionSnapshot)).toThrow("restoreSnapshot: not a snapshot from Session.snapshot()");
  expect(() => a.dropSnapshot({} as SessionSnapshot)).toThrow("dropSnapshot: not a snapshot from Session.snapshot()");

  a.dropSnapshot(snapA);
  expect(a.snapshotBytes).toBe(0);
  a.dropSnapshot(snapA);
  expect(a.snapshotBytes).toBe(0);

  expect(() => a.restoreSnapshot(snapA)).toThrow("restoreSnapshot: this snapshot was already dropped");

  const snapBeforeDebug = a.snapshot();
  a.debugger();
  expect(() => a.snapshot()).toThrow("snapshot: cannot snapshot a session with a debugger attached");
  expect(() => a.restoreSnapshot(snapBeforeDebug)).toThrow("restoreSnapshot: cannot restore a snapshot while a debugger is attached");
  a.dropSnapshot(snapBeforeDebug);
  expect(a.snapshotBytes).toBe(0);
});
