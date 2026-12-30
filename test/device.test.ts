import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gvfsRun, gvfsStorage } from "../src/device/gvfs.ts";
import { connectedWatch, firmwareNotice, readGarminDevice, recordFirmware, seenFirmware } from "../src/device/firmware.ts";
import { readInstalledApps } from "../src/device/installed.ts";
import { appCrashes, crashAdvice, installNotes, installState, runTool, signerClash, withPush } from "../src/device/mtp.ts";
import { DEFAULT_DEVICE, loadProfile } from "../src/sim/profile.ts";

const made: string[] = [];
afterEach(() => {
  delete process.env.MJ_GVFS_ROOT;
  for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true });
});

function fakeMount(): { root: string; storage: string } {
  const root = mkdtempSync(join(tmpdir(), "mj-gvfs-"));
  made.push(root);
  mkdirSync(join(root, "smb-share:server=nas"), { recursive: true });
  const storage = join(root, "mtp:host=091e_535a_0000ffffffff", "Internal Storage");
  mkdirSync(join(storage, "GARMIN", "Apps", "LOGS"), { recursive: true });
  mkdirSync(join(storage, "Music"), { recursive: true });
  process.env.MJ_GVFS_ROOT = root;
  return { root, storage };
}

test("a GVFS-mounted Garmin is found by its vendor id and the storage that holds GARMIN", () => {
  const { storage } = fakeMount();
  expect(gvfsStorage()).toBe(storage);
});

test("no GVFS mount means no storage, so mj falls back to libmtp", () => {
  process.env.MJ_GVFS_ROOT = join(tmpdir(), "mj-gvfs-missing");
  expect(gvfsStorage()).toBeNull();
});

test("device commands on a GVFS mount: put replaces and verifies, paths match without case", () => {
  const { storage, root } = fakeMount();
  const local = join(root, "app.prg");
  writeFileSync(local, "new");
  writeFileSync(join(storage, "GARMIN", "Apps", "APP.PRG"), "old");
  const tmp = () => join(root, "empty");

  const put = gvfsRun(storage, ["put", local, "garmin/apps", "app.prg"], tmp);
  expect(put).toMatchObject({ ok: true, verified: true, via: "gvfs" });
  const ls = gvfsRun(storage, ["ls", "GARMIN/Apps"], tmp);
  expect(ls.ok).toBe(true);
  expect((ls.entries as { name: string }[]).map((e) => e.name).sort()).toEqual(["LOGS", "app.prg"]);
  expect(readFileSync(join(storage, "GARMIN", "Apps", "app.prg"), "utf8")).toBe("new");

  expect(gvfsRun(storage, ["touch", "GARMIN/Apps/LOGS", "APP.TXT"], tmp).ok).toBe(true);
  const back = join(root, "back.prg");
  expect(gvfsRun(storage, ["get", "GARMIN/APPS/APP.PRG", back], tmp)).toMatchObject({ ok: true, size: 3 });
  expect(readFileSync(back, "utf8")).toBe("new");
  expect(gvfsRun(storage, ["del", "GARMIN/Apps/app.prg"], tmp).ok).toBe(true);
  expect(gvfsRun(storage, ["get", "GARMIN/Apps/app.prg", back], tmp)).toMatchObject({ ok: false, error: "missing GARMIN/Apps/app.prg" });
  expect(gvfsRun(storage, ["put", local, "Nope", "x"], tmp)).toMatchObject({ ok: false, error: "missing folder Nope" });
});

test("a put that can't complete leaves the old file, and names can't leave the folder", () => {
  const { storage, root } = fakeMount();
  const apps = join(storage, "GARMIN", "Apps");
  writeFileSync(join(apps, "APP.PRG"), "old");
  const tmp = () => join(root, "empty");
  expect(gvfsRun(storage, ["put", root, "GARMIN/Apps", "APP.PRG"], tmp)).toMatchObject({ ok: false });
  expect(readFileSync(join(apps, "APP.PRG"), "utf8")).toBe("old");
  const local = join(root, "new.prg");
  writeFileSync(local, "new");
  for (const name of ["../escape.prg", "LOGS/x.prg", "..", ""]) {
    expect(gvfsRun(storage, ["put", local, "GARMIN/Apps", name], tmp)).toMatchObject({ ok: false });
  }
  expect(readdirSync(apps).sort()).toEqual(["APP.PRG", "LOGS"]);
  expect(readdirSync(join(storage, "GARMIN")).sort()).toEqual(["Apps"]);
});

const GVFS = join(import.meta.dir, "..", "src", "device", "gvfs.ts");

function putWithRenames(okFailOrStopEach: string, local: string, name = "APP.PRG") {
  const code = `
    import { mock } from "bun:test";
    import * as fs from "node:fs";
    const { renameSync } = { ...fs }, turns = ${JSON.stringify(okFailOrStopEach.split(" "))};
    mock.module("node:fs", () => ({ ...fs, renameSync(a, b) {
      const how = turns.shift() ?? "ok";
      if (how === "fail") throw new Error("EIO: i/o error, rename");
      renameSync(a, b);
      if (how === "stop") process.kill(process.pid, "SIGTERM");
    } }));
    const { gvfsRun, gvfsStorage } = await import(${JSON.stringify(GVFS)});
    console.log(JSON.stringify(gvfsRun(gvfsStorage(), ["put", ${JSON.stringify(local)}, "GARMIN/Apps", ${JSON.stringify(name)}], () => "")));`;
  const r = Bun.spawnSync([process.execPath, "-e", code], { env: { ...process.env } });
  return { result: JSON.parse(r.stdout.toString().trim() || "null") as { ok: boolean; error?: string } | null, signal: r.signalCode };
}

const filesIn = (dir: string) => Object.fromEntries(readdirSync(dir).filter((f) => f !== "LOGS").map((f) => [f, readFileSync(join(dir, f), "utf8")]));

test("a GVFS put that fails or is stopped while it swaps the files never loses the old app", () => {
  const { storage, root } = fakeMount();
  const apps = join(storage, "GARMIN", "Apps"), local = join(root, "new.prg");
  writeFileSync(local, "new");
  const put = (renames: string) => {
    for (const f of Object.keys(filesIn(apps))) rmSync(join(apps, f));
    writeFileSync(join(apps, "APP.PRG"), "old");
    return putWithRenames(renames, local).result;
  };
  expect(put("fail")).toMatchObject({ ok: false, error: expect.stringContaining("EIO") });
  expect(filesIn(apps)).toEqual({ "APP.PRG": "old" });
  expect(put("ok fail")).toMatchObject({ ok: false, error: expect.stringContaining("the old APP.PRG is back") });
  expect(filesIn(apps)).toEqual({ "APP.PRG": "old" });
  expect(put("ok fail fail")).toMatchObject({ ok: false, error: expect.stringContaining("The only copy is GARMIN/Apps/mj-old-APP.PRG on the watch") });
  expect(filesIn(apps)).toEqual({ "mj-old-APP.PRG": "old" });
  expect(putWithRenames("fail", local).result).toMatchObject({ ok: false, error: expect.stringContaining("The only copy is GARMIN/Apps/mj-old-APP.PRG on the watch") });
  expect(filesIn(apps)).toEqual({ "mj-old-APP.PRG": "old" });
  expect(putWithRenames("ok", local).result).toMatchObject({ ok: true });
  expect(filesIn(apps)).toEqual({ "APP.PRG": "new" });
  expect(put("stop")).toMatchObject({ ok: true });
  expect(filesIn(apps)).toEqual({ "APP.PRG": "new" });
});

test("a GVFS put onto a folder's name leaves nothing behind", () => {
  const { storage, root } = fakeMount();
  const local = join(root, "new.prg");
  writeFileSync(local, "new");
  expect(gvfsRun(storage, ["put", local, "GARMIN/Apps", "LOGS"], () => "")).toMatchObject({ ok: false, error: "GARMIN/Apps/LOGS is a folder" });
  expect(readdirSync(join(storage, "GARMIN", "Apps"))).toEqual(["LOGS"]);
});

const PYTHON = "/usr/bin/python3";

test.skipIf(!existsSync(PYTHON))("a libmtp put that fails or is stopped never loses the old app", () => {
  const root = mkdtempSync(join(tmpdir(), "mj-libmtp-"));
  made.push(root);
  const apps = join(root, "watch", "GARMIN", "Apps"), local = join(root, "new.prg"), temp = join(root, "tmp");
  mkdirSync(join(apps, "LOGS"), { recursive: true });
  mkdirSync(temp);
  writeFileSync(local, "the new app");
  const put = (sends: string, old = "good old app") => {
    writeFileSync(join(apps, "APP.PRG"), old);
    const r = Bun.spawnSync([PYTHON, "-I", join(import.meta.dir, "fake-libmtp.py"), join(import.meta.dir, "..", "tools", "mtp.py"), "put", local, "GARMIN/Apps", "APP.PRG"], { env: { ...process.env, TMPDIR: temp, FAKE_WATCH: join(root, "watch"), FAKE_SENDS: sends } });
    return JSON.parse(r.stdout.toString().trim() || `{"died": ${JSON.stringify(r.signalCode ?? r.stderr.toString())}}`) as { ok?: boolean; error?: string };
  };
  expect(put("ok")).toMatchObject({ ok: true, verified: true });
  expect(filesIn(apps)).toEqual({ "APP.PRG": "the new app" });
  for (const [how, why] of [["fail", "send failed"], ["truncate", "read-back differs"], ["stop", "stopped"]] as const) {
    expect(put(how)).toMatchObject({ ok: false, error: expect.stringMatching(new RegExp(`${why}.*the old APP.PRG is back`)) });
    expect(filesIn(apps)).toEqual({ "APP.PRG": "good old app" });
    expect(readdirSync(temp)).toEqual([]);
  }
  for (const how of ["fail fail", "truncate truncate", "stop fail", "fail truncate"]) {
    const error = put(how).error;
    const copy = /The only copy is on this computer.*: (\S+)$/.exec(error ?? "")?.[1];
    expect([how, error, copy && readFileSync(copy, "utf8")]).toEqual([how, error, "good old app"]);
    expect(filesIn(apps)).toEqual({});
    rmSync(dirname(copy!), { recursive: true });
  }
  expect(readdirSync(temp)).toEqual([]);
});

test("a transfer tool that runs past mj's time limit still says what it left on the watch", () => {
  const script = `process.on("SIGTERM", () => { console.log(JSON.stringify({ ok: false, error: "the old app is back" })); process.exit(); }); setInterval(() => {}, 1000);`;
  expect(runTool(700, "MTP", [process.execPath, "-e", script])).toEqual({ ok: false, error: "the old app is back" });
  expect(runTool(700, "MTP", [process.execPath, "-e", "setInterval(() => {}, 1000)"])).toMatchObject({ ok: false, error: expect.stringContaining("timed out") });
});

test("touch keeps a log that is already there, and del removes files only", () => {
  const { storage, root } = fakeMount();
  const logs = join(storage, "GARMIN", "Apps", "LOGS");
  writeFileSync(join(logs, "APP.TXT"), "println output");
  const tmp = () => join(root, "empty");
  expect(gvfsRun(storage, ["touch", "GARMIN/Apps/LOGS", "app.txt"], tmp)).toMatchObject({ ok: true, existed: true });
  expect(readFileSync(join(logs, "APP.TXT"), "utf8")).toBe("println output");
  expect(gvfsRun(storage, ["del", "GARMIN/Apps/LOGS"], tmp)).toMatchObject({ ok: false });
  expect(gvfsRun(storage, ["del", ""], tmp)).toMatchObject({ ok: false });
  expect(readdirSync(logs)).toEqual(["APP.TXT"]);
});

test("the GVFS backend runs as a child process and prints its result as JSON", () => {
  const { storage } = fakeMount();
  const r = Bun.spawnSync([process.execPath, join(import.meta.dir, "..", "src", "device", "gvfs.ts"), "probe"], { env: { ...process.env } });
  expect(JSON.parse(r.stdout.toString().trim())).toMatchObject({ ok: true, via: "gvfs" });
  expect(storage).toContain("Internal Storage");
});

test("a push signed by another key than the app's last push is refused: the watch would drop its storage", () => {
  const push = (signer: string | null, at: string) => ({ prg: "BOT.PRG", label: "Bot", bytes: 1, at, logBytes: 0, appId: "a1", signer });
  const app = { label: "Bot", appId: "a1", signer: "new" };
  expect(signerClash([push("old", "2026-12-06"), push("new", "2026-12-07")], app)).toBeNull();
  expect(signerClash([push("new", "2026-12-06"), push("old", "2026-12-07")], app)).toContain("--new-signer");
  expect(signerClash([push(null, "2026-12-06")], app)).toBeNull();
  expect(signerClash([push("old", "2026-12-06")], { ...app, appId: "other" })).toBeNull();
});

test("the signer guard remembers an app after another app took its file name", () => {
  const push = (appId: string | null, signer: string | null) => ({ prg: "APP.PRG", label: appId, bytes: 1, at: "2026-12-06", logBytes: 0, appId, signer });
  const app = { label: "A", appId: "a", signer: "new" };
  const after = (...all: ReturnType<typeof push>[]) => all.reduce<Parameters<typeof withPush>[0]>(withPush, []);
  expect(signerClash(after(push("a", "old"), push("b", "old")), app)).toContain("--new-signer");
  expect(signerClash(after(push("a", "old"), push(null, null)), app)).toContain("--new-signer");
  expect(signerClash(after(push("a", "old"), push("b", "old"), push("a", "new")), app)).toBeNull();
  expect(after(push("a", "old"), push("b", "old"), push("a", "new"), push("b", "old")).filter((p) => !p.replaced).map((p) => p.appId)).toEqual(["b"]);
});

const GARMIN_DEVICE_XML = `<?xml version="1.0"?><Device xmlns="http://www.garmin.com/xmlschemas/GarminDevice/v2"><Model><PartNumber>006-B4954-00</PartNumber><SoftwareVersion>730</SoftwareVersion><Description>watch</Description></Model><Id>1</Id></Device>`;

test("the watch's own device file gives its id and firmware, and an unreadable one gives nothing", () => {
  const { storage, root } = fakeMount();
  const get = (path: string, local: string) => gvfsRun(storage, ["get", path, local], () => join(root, "empty"));
  expect(connectedWatch(get)).toBeNull();
  writeFileSync(join(storage, "GARMIN", "GarminDevice.xml"), GARMIN_DEVICE_XML);
  expect(connectedWatch(get)).toEqual({ device: DEFAULT_DEVICE, partNumber: "006-B4954-00", firmware: "7.30" });
  expect(readGarminDevice("<Device/>")).toBeNull();
});

test("once a watch was seen on another firmware, mj says its timings are old until they are measured again", () => {
  const { root } = fakeMount();
  const file = join(root, "home", "watch-firmware.json");
  const measured = (firmware: string) => ({ id: DEFAULT_DEVICE, costsFrom: DEFAULT_DEVICE, measuredOn: { firmware, ciq: "6.0.3" } });
  expect(firmwareNotice(measured("7.22"), seenFirmware(file))).toBeNull();
  recordFirmware(DEFAULT_DEVICE, "7.30", file);
  expect(firmwareNotice(measured("7.22"), seenFirmware(file))).toMatch(/OLD TIMINGS: .*firmware 7\.30 .*measured on 7\.22.*mj lab push probe/);
  expect(firmwareNotice({ ...measured("7.22"), id: "other" }, seenFirmware(file))).toContain("7.30");
  expect(firmwareNotice(measured("7.30"), seenFirmware(file))).toBeNull();
});

const varint = (n: number): number[] => n < 128 ? [n] : [(n % 128) + 128, ...varint(Math.floor(n / 128))];
const bytesField = (id: number, body: number[]) => [id * 8 + 2, ...varint(body.length), ...body];
const textField = (id: number, text: string) => bytesField(id, [...new TextEncoder().encode(text)]);

function outBin(apps: { id: string; label: string; prg?: string; bytes?: number }[]): Uint8Array {
  const entries = apps.flatMap((a) => bytesField(3, [
    ...bytesField(1, [...Buffer.from(a.id, "hex")]), 16, 1, ...textField(3, a.label), 32, 0,
    ...(a.prg ? [...textField(6, a.prg), 56, ...varint(a.bytes!)] : []),
  ]));
  return new Uint8Array(bytesField(3, bytesField(2, [8, 0, 16, 7, ...entries])));
}

test("the watch's own list gives each installed app's PRG and size once, without Garmin's apps", () => {
  const game = "8715cad4835907b6db32040d213cf3f5";
  const list = outBin([
    { id: "c0ffee15600d203c0000000000000000", label: "Music" },
    { id: game, label: "Game", prg: "Game", bytes: 40_337_836 },
    { id: game, label: "Game", prg: "Game", bytes: 40_337_836 },
  ]);
  expect(readInstalledApps(list)).toEqual([{ label: "Game", prg: "GAME.PRG", bytes: 40_337_836, appId: game }]);
  expect(() => readInstalledApps(list.subarray(0, 40))).toThrow("OUT.BIN");
});

test("an installed app is told apart from another build of it and from one the watch dropped", () => {
  const appId = "8715cad4835907b6db32040d213cf3f5";
  const push = { prg: "GAME.PRG", label: null, bytes: 1000, at: "2026-12-17T00:00:00Z", logBytes: null, appId };
  const onWatch = (bytes: number) => readInstalledApps(outBin([{ id: appId, label: "Game", prg: "Game", bytes }]));
  expect(installState(push, onWatch(1000))).toBe("installed: the build last pushed");
  expect(installState(push, onWatch(900))).toContain("another build: 900 bytes");
  expect(installState({ ...push, appId: "e95b099c5de94a2c8a66cd07e7d1fb85" }, onWatch(1000))).toContain("not installed");
});

test("push warns about the combined size of installed apps and a new PRG, counting updates once", () => {
  const mb = 2 ** 20;
  const appId = "8715cad4835907b6db32040d213cf3f5";
  const apps = readInstalledApps(outBin([
    { id: appId, label: "Game", prg: "OldName", bytes: 7 * mb },
    { id: "1234", label: "Other", prg: "Other", bytes: 202 * mb },
  ]));
  const app = { label: "Game", appId, signer: null };
  expect(installNotes(app, "GAME.PRG", 7 * mb, apps).warning).toBeUndefined();
  const added = { ...app, appId: "5678" };
  expect(installNotes(added, "GAME.PRG", mb, apps).warning).toBeUndefined();
  const warning = installNotes(added, "GAME.PRG", 4 * mb, apps).warning;
  expect(warning).toContain("213.0 MB");
  expect(warning).toContain("limit is unknown");
  expect(warning).toContain("silently");
  expect(warning).toContain("device installed");
  const larger = [...apps, { label: "Third", prg: "THIRD.PRG", appId: "9876", bytes: 5 * mb }];
  expect(installNotes(app, "GAME.PRG", 6 * mb, larger).warning).toBeUndefined();
  expect(installNotes(app, "GAME.PRG", 9 * mb, null).warning).toContain("9.0 MB");
});

test("push says when the apps on the watch leave the Connect IQ store no room", () => {
  const mb = 2 ** 20, watch = { ...loadProfile(), storeSpaceBytes: 64 * mb }, app = { label: "Game", appId: "8715cad4835907b6db32040d213cf3f5", signer: null };
  const apps = readInstalledApps(outBin([{ id: "1234", label: "Other", prg: "Other", bytes: 50 * mb }]));
  expect(installNotes(app, "GAME.PRG", 14 * mb, apps, [], watch).storeSpace).toBeUndefined();
  const note = installNotes(app, "GAME.PRG", 20 * mb, apps, [], watch).storeSpace;
  expect(note).toContain("70.0 MB");
  expect(note).toContain("64.0 MB");
  expect(note).toContain("queued");
  expect(installNotes(app, "GAME.PRG", 20 * mb, apps, [], { ...watch, storeSpaceBytes: null }).storeSpace).toBeUndefined();
});

const crashEntry = (time: string, app: string, stack: string) => `---
Error: Unhandled Exception
Time: ${time}
Firmware-Version: '8.26'
Filename: ${app}
Appname: My ${app}
Stack: 
${stack}`;
const STACK = `  - pc: 0x10001004
    File: '/work/source/Kit.mc'
    Line: 21
    Function: numbered
  - pc: 0x3000337e
    Native: false`;

test("the watch's crash logs give each crash once, with its line, and say to fix mj when it doesn't crash there", () => {
  const older = crashEntry("2026-12-27T22:31:26Z", "GAME", STACK), newer = crashEntry("2026-12-27T22:32:05Z", "GAME", "  - pc: 0x10037023");
  const crashes = appCrashes([`${older}\n${newer}`, `${crashEntry("2026-12-26T10:00:00Z", "OTHER", STACK)}\n${older}`]);
  expect(crashes.map((c) => [c.file, c.at])).toEqual([["OTHER", "Kit.mc:21 in numbered"], ["GAME", "Kit.mc:21 in numbered"], ["GAME", "pc 0x10037023"]]);
  const advice = crashAdvice(crashes, "game").join("\n");
  expect(advice).toContain("WATCH CRASHES: 2 of GAME");
  expect(advice).toContain("Fix mj in the same turn");
  expect(crashAdvice(crashes, "quiet")).toEqual([]);
});
