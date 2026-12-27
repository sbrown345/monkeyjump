import { afterAll, beforeAll, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newApp } from "../src/app/new.ts";
import { readManifest } from "../src/app/project.ts";
import { checkPackage, findUnpacker, type StoreConfig, type StoreExport } from "../src/app/store.ts";
import { findJungle, runMonkeyc } from "../src/build/build.ts";
import { keySigner } from "../src/build/keys.ts";
import { partNumbersOf } from "../src/device/firmware.ts";
import { parsePrg, signerOf } from "../src/prg/reader.ts";
import { DEFAULT_DEVICE, installedDevices } from "../src/sim/profile.ts";

const CLI = join(import.meta.dir, "..", "src", "cli.ts");
const tmp = mkdtempSync(join(tmpdir(), "mj-store-"));
const app = join(tmp, "app"), storeFile = join(app, "store.json");
const key = join(tmp, "key.der"), otherKey = join(tmp, "other.der");
const secondWatch = installedDevices().find((d) => d !== DEFAULT_DEVICE && partNumbersOf(d).length > 1);

function mj(args: string[], env: Record<string, string | undefined> = {}) {
  const r = Bun.spawnSync(["bun", CLI, "export", ...args], { cwd: tmp, env: { ...process.env, CIQ_KEY: key, ...env } });
  return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
}

function withFile(file: string, change: (text: string) => string, run: () => void) {
  const was = readFileSync(file, "utf8");
  writeFileSync(file, change(was));
  try { run(); } finally { writeFileSync(file, was); }
}

const store = () => JSON.parse(readFileSync(storeFile, "utf8")) as StoreConfig;
const appFiles = () => readdirSync(app).filter((f) => f !== "bin").sort();

beforeAll(() => {
  for (const file of [key, otherKey]) {
    writeFileSync(file, generateKeyPairSync("rsa", { modulusLength: 4096, privateKeyEncoding: { type: "pkcs8", format: "der" }, publicKeyEncoding: { type: "spki", format: "der" } }).privateKey);
  }
  newApp(app, { name: "Shop & Co", devices: [DEFAULT_DEVICE, ...(secondWatch ? [secondWatch] : [])] });
  mkdirSync(join(tmp, "shared"));
  renameSync(join(app, "source", "Diagnostics.mc"), join(tmp, "shared", "Diagnostics.mc"));
  for (const folder of ["own-art", "resources-eng"]) mkdirSync(join(app, folder));
  writeFileSync(join(app, "resources", "strings", "more.xml"), '<strings>\n    <!-- <string id="AppName">Old</string> -->\n    <string id="Greeting">Hi</string>\n</strings>\n');
  cpSync(join(app, "resources"), join(app, "own-art"), { recursive: true });
  writeFileSync(join(app, "resources-eng", "strings.xml"), '<strings>\n    <string id="Greeting">Hello</string>\n</strings>\n');
  const ownArt = secondWatch ? `${secondWatch}.resourcePath = own-art # its own pictures\n` : "";
  writeFileSync(join(app, "release.jungle"), `project.manifest = manifest.xml\nbase.sourcePath = source;../shared\n${ownArt}`);
});
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

test("--setup records the IDs and key once, and never makes a key", () => {
  const home = join(tmp, "home");
  mkdirSync(home);
  const keyless = mj([app, "--setup"], { CIQ_KEY: undefined, HOME: home });
  expect(keyless.code).toBe(1);
  expect(keyless.err).toContain("no signing key");
  expect(existsSync(storeFile)).toBe(false);
  expect(readdirSync(home)).toEqual([]);

  expect(mj([app, "--env", "beta"]).err).toContain("--setup");
  for (const name of ["Shop & Beta", "   ", "Shop\nBeta"]) expect(mj([app, "--setup", "--name", name]).err).toContain("app's name");
  const weak = join(tmp, "weak.der"), pem = join(tmp, "key.pem");
  writeFileSync(weak, generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "der" }, publicKeyEncoding: { type: "spki", format: "der" } }).privateKey);
  writeFileSync(pem, "-----BEGIN PRIVATE KEY-----");
  expect(mj([app, "--setup"], { CIQ_KEY: weak }).err).toContain("RSA 4096-bit");
  expect(mj([app, "--setup"], { CIQ_KEY: pem }).err).toContain("PKCS#8 DER");
  expect(mj([app, "--setup", "extra"]).code).toBe(1);
  expect(existsSync(storeFile)).toBe(false);
  expect(mj([app, "--setup", "--name", "Shöp Beta"]).code).toBe(0);
  const first = store();
  expect(first.prod.id).toBe(readManifest(join(app, "manifest.xml"))!.id);
  expect(first.beta.id).not.toBe(first.prod.id);
  expect(mj([app, "--setup"]).out).toContain("already set up");
  expect(store()).toEqual(first);
}, 30_000);

test("beta and prod packages carry their own ID and name for every hardware version, and the app's folder is left alone", () => {
  const before = appFiles();
  for (const env of ["beta", "prod"] as const) {
    const r = mj([app, "--env", env, "--json"]);
    expect(r.code, r.out + r.err).toBe(0);
    const e = JSON.parse(r.out) as StoreExport;
    expect(e).toMatchObject({ env, id: store()[env].id, iq: join(app, "bin", env, "ShopCo.iq") });
    expect(e.name).toBe(env === "beta" ? "Shöp Beta" : "ShopCo");
    expect(e.watches.map((w) => w.parts)).toEqual([DEFAULT_DEVICE, ...(secondWatch ? [secondWatch] : [])].map((d) => partNumbersOf(d).length));
    const opened = mkdtempSync(join(tmp, "opened-"));
    const unpacker = findUnpacker();
    expect(Bun.spawnSync([unpacker.tool, ...unpacker.args(e.iq, opened)]).exitCode).toBe(0);
    expect(readManifest(join(opened, "manifest.xml"))!.id).toBe(store()[env].id);
    const prgs = readdirSync(opened, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".prg"));
    expect(prgs.length).toBe(e.watches.reduce((sum, w) => sum + w.parts, 0));
    for (const f of prgs) {
      const prg = parsePrg(readFileSync(join(opened, f)));
      expect(prg.entryPoints[0]!.uuid.replaceAll("-", "").toLowerCase()).toBe(store()[env].id);
      expect(signerOf(prg)).toBe(keySigner(key));
    }
    const want = { id: store()[env].id, publicKeySha256: store().publicKeySha256, signer: keySigner(key), products: e.watches.map((w) => w.device) };
    expect(checkPackage(opened, want).id).toBe(want.id);
    expect(() => checkPackage(opened, { ...want, id: "0".repeat(32) })).toThrow("the package has app ID");
    expect(() => checkPackage(opened, { ...want, name: "Another" })).toThrow('not "Another"');
    expect(() => checkPackage(opened, { ...want, signer: keySigner(otherKey) })).toThrow("signed with another key");
    expect(() => checkPackage(opened, { ...want, publicKeySha256: "0".repeat(64) })).toThrow("signed with another key");
    const listing = '<iq:product filename="Extra.prg" partNumber="006-B0000-00"/>';
    withFile(join(opened, "manifest.xml"), (t) => t.replace(/<iq:product\b/, `${listing}<iq:product`), () => {
      expect(() => checkPackage(opened, want)).toThrow("isn't for one of the app's watches");
    });
    writeFileSync(join(opened, "Extra.prg"), "");
    expect(() => checkPackage(opened, want)).toThrow("doesn't list: Extra.prg");
    rmSync(join(opened, "Extra.prg"));
    rmSync(join(opened, prgs[0]!));
    expect(() => checkPackage(opened, want)).toThrow("its build is missing");
    expect(readdirSync(join(app, "bin", env))).toEqual(["ShopCo.iq"]);
  }
  expect(appFiles()).toEqual(before);
}, 180_000);

test("a wrong key or app ID stops the export before it builds", () => {
  expect(mj([app, "--env", "prod"], { CIQ_KEY: otherKey }).err).toContain("isn't the key this app is signed with");
  const { prod, beta } = store();
  withFile(join(app, "manifest.xml"), (t) => t.replace(prod.id, "0".repeat(32)), () => {
    expect(mj([app, "--env", "beta"]).err).toContain("put the ID back");
  });
  withFile(join(app, "manifest-debug.xml"), (t) => t.replace(/ id="[0-9a-f]{32}"/, ` id="${beta.id}"`), () => {
    expect(mj([app, "--env", "beta"]).err).toContain("manifest-debug.xml has the beta's app ID");
  });
  withFile(storeFile, (t) => t.replace(beta.id, prod.id), () => {
    expect(mj([app, "--env", "prod"]).err).toContain("must differ");
  });
  expect(mj([app, "--env", "staging"]).err).toContain("--env takes beta or prod (got staging)");
}, 60_000);

test("a failed build leaves no older package to upload by mistake, and cleans up", () => {
  const before = appFiles(), source = join(app, "source", "ShopCoApp.mc");
  mkdirSync(join(app, "bin", "beta"), { recursive: true });
  writeFileSync(join(app, "bin", "beta", "ShopCo.iq"), "old");
  withFile(source, (t) => `${t}\nfunction broken( {\n`, () => {
    const r = mj([app, "--env", "beta", "--json"]);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).code).toBe("BUILD_FAILED");
  });
  expect(readdirSync(join(app, "bin", "beta"))).toEqual([]);
  expect(appFiles()).toEqual(before);
}, 60_000);

test("it warns about leftovers without stopping the export", () => {
  const source = join(app, "source", "ShopCoApp.mc");
  withFile(source, (t) => `${t}\nconst SERVER = "http://localhost:3000";\nfunction server() { Toybox.System.println(SERVER); }\n`.replace("function initialize() {", "function initialize() {\n        server();"), () => {
    withFile(join(app, "resources", "strings", "strings.xml"), (t) => t.replace(">ShopCo<", ">ShopCo Test<"), () => {
      const r = mj([app, "--env", "prod", "--json"]);
      expect(r.code, r.out + r.err).toBe(0);
      const e = JSON.parse(r.out) as StoreExport, warnings = e.warnings.join("\n");
      expect(warnings).toContain("test address: http://localhost:3000");
      expect(warnings).toContain("the release build prints at");
      expect(warnings).toContain('called "ShopCo Test"');
    });
  });
}, 120_000);

test("a folder inside the app can't get round its signing key", () => {
  const inner = join(app, "other");
  mkdirSync(inner);
  try {
    expect(mj([inner, "--setup", "--name", "Other"], { CIQ_KEY: otherKey }).err).toContain("no .jungle file");
    expect(readdirSync(inner)).toEqual([]);
  } finally { rmSync(inner, { recursive: true }); }
}, 30_000);

test("an entry that isn't a class name can't point the export at another file", () => {
  mkdirSync(join(app, "bin", "prod"), { recursive: true });
  for (const [entry, saved] of [["../../../saved", join(tmp, "saved.iq")], ["123", join(app, "bin", "prod", "123.iq")]] as const) {
    writeFileSync(saved, "keep");
    withFile(join(app, "manifest.xml"), (t) => t.replace(/ entry="[^"]*"/, ` entry="${entry}"`), () => {
      expect(mj([app, "--env", "prod"]).err).toContain("isn't a class name");
    });
    expect(readFileSync(saved, "utf8")).toBe("keep");
    rmSync(saved);
  }
}, 30_000);

test("the beta ID is checked against the manifest a jungle names, whatever it is called", () => {
  const debug = join(app, "Debug.xml"), hidden = join(app, ".local.jungle");
  writeFileSync(debug, readFileSync(join(app, "manifest-debug.xml"), "utf8").replace(/ id="[0-9a-f]{32}"/, ` id="${store().beta.id}"`));
  try {
    withFile(join(app, "monkey.jungle"), () => "project.manifest = Debug.xml\n", () => {
      expect(mj([app, "--env", "beta"]).err).toContain("Debug.xml has the beta's app ID");
    });
    writeFileSync(hidden, "project.manifest = Debug.xml\n");
    expect(mj([app, "--env", "beta"]).err).toContain("Debug.xml has the beta's app ID");
  } finally { for (const f of [debug, hidden]) rmSync(f, { force: true }); }
}, 30_000);

test("a beta builds from a quoted manifest path with a commented-out application in it", () => {
  const spaced = join(app, "my manifest.xml"), old = '<!-- <iq:application id="old" name="@Strings.Old"/> -->';
  writeFileSync(spaced, readFileSync(join(app, "manifest.xml"), "utf8").replace("<iq:application", `${old}\n<iq:application`));
  renameSync(join(app, "manifest.xml"), join(tmp, "manifest.xml"));
  try {
    withFile(join(app, "release.jungle"), (t) => t.replace("manifest.xml", '"my manifest.xml"'), () => {
      const r = mj([app, "--env", "beta", "--json"]);
      expect(r.code, r.out + r.err).toBe(0);
      expect((JSON.parse(r.out) as StoreExport).id).toBe(store().beta.id);
    });
  } finally {
    renameSync(join(tmp, "manifest.xml"), join(app, "manifest.xml"));
    rmSync(spaced);
  }
}, 120_000);

test("another export's temporary jungle is never taken for the app's", () => {
  const dir = join(tmp, "custom");
  mkdirSync(dir);
  writeFileSync(join(dir, ".mj-beta-x.jungle"), "");
  expect(() => findJungle(dir)).toThrow("no .jungle file");
  writeFileSync(join(dir, "custom.jungle"), "");
  expect(findJungle(dir)).toBe(join(dir, "custom.jungle"));
});

test("stopping an export stops the compiler and leaves nothing behind", async () => {
  const before = appFiles(), out = join(app, "bin", "beta");
  const child = Bun.spawn(["bun", CLI, "export", app, "--env", "beta"], { env: { ...process.env, CIQ_KEY: key }, stdout: "ignore", stderr: "ignore" });
  const compilers = () => Bun.spawnSync(["pgrep", "-f", `java.*${out}/building-`]).stdout.toString().trim();
  while (!compilers() && child.exitCode === null) await Bun.sleep(20);
  child.kill("SIGINT");
  expect(await child.exited).toBe(130);
  expect(compilers()).toBe("");
  expect(readdirSync(out)).toEqual([]);
  expect(appFiles()).toEqual(before);
}, 60_000);

test("a signal while the package fails to open still counts as being stopped", () => {
  const tools = join(tmp, "tools");
  mkdirSync(tools);
  writeFileSync(join(tools, "bsdtar"), "#!/bin/sh\nkill -HUP $PPID\nsleep 0.2\nexit 1\n", { mode: 0o755 });
  expect(mj([app, "--env", "prod"], { PATH: `${tools}:${process.env.PATH}` }).code).toBe(129);
  expect(readdirSync(join(app, "bin", "prod"))).toEqual([]);
}, 60_000);

test("an export stopped before its compiler starts never starts it", async () => {
  const out = join(tmp, "stopped.iq"), stop = new AbortController();
  stop.abort("SIGINT");
  await expect(runMonkeyc(app, ["-e", "-r", "-f", join(app, "release.jungle"), "-o", out, "-y", key], stop.signal)).rejects.toThrow("stopped");
  expect(existsSync(out)).toBe(false);
});

test("--setup says when it took the public app's ID from a debug manifest", () => {
  const dir = join(tmp, "single");
  newApp(dir, { name: "Single" });
  rmSync(join(dir, "release.jungle"));
  const r = mj([dir, "--setup"]);
  expect(r.code).toBe(0);
  expect(r.out).toContain("that is a debug manifest");
}, 30_000);
