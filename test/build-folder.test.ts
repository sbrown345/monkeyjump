import { afterAll, beforeAll, expect, test } from "bun:test";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { claimFolder, claimFolderSync, packedResources } from "../src/build/folder.ts";
import { sdkPath } from "../src/sim/profile.ts";

let sdk: string | undefined;
try { sdk = sdkPath(); } catch {}

let tmp: string;
beforeAll(() => { tmp = mkdtempSync(join(tmpdir(), "mj-folder-")); });
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function pack(out: string) {
  mkdirSync(packedResources(out), { recursive: true });
  writeFileSync(join(packedResources(out), "j1.mbc"), "packed");
}

test("a folder's packed resources stay only after a build that finished", () => {
  const out = join(tmp, "kept/App.prg"), packed = packedResources(out);
  pack(out);
  const first = claimFolderSync(out);
  expect(existsSync(packed)).toBe(false);
  pack(out);
  first.packedResourcesAreWhole();
  first.release();
  const second = claimFolderSync(out);
  expect(existsSync(packed)).toBe(true);
  second.release();
  claimFolderSync(out).release();
  expect(existsSync(packed)).toBe(false);
});

test("a second build in the same folder waits, and one in another folder does not", async () => {
  const first = await claimFolder(join(tmp, "a/One.prg"));
  let started = false;
  const second = claimFolder(join(tmp, "a/Two.prg")).then(f => { started = true; return f; });
  (await claimFolder(join(tmp, "b/One.prg"))).release();
  await Bun.sleep(200);
  expect(started).toBe(false);
  expect(() => claimFolderSync(join(tmp, "a/Two.prg"))).toThrow(/buildAsync/);
  first.release();
  (await second).release();
});

test("a build that was killed gives up its folder", async () => {
  const out = join(tmp, "killed/App.prg");
  const child = Bun.spawn([process.execPath, "-e", `
    const { claimFolderSync } = await import(${JSON.stringify(join(import.meta.dir, "../src/build/folder.ts"))});
    claimFolderSync(${JSON.stringify(out)});
    console.log("ready");
    setInterval(() => {}, 1000);
  `], { stderr: "inherit" });
  try {
    expect((await child.stdout.getReader().read()).done).toBe(false);
    pack(out);
  } finally {
    child.kill("SIGKILL");
    await child.exited;
  }
  claimFolderSync(out).release();
  expect(existsSync(packedResources(out))).toBe(false);
}, 20_000);

test.skipIf(!sdk)("a build waits for the folder, then replaces what a stopped build left there", async () => {
  const dir = join(tmp, "app"), out = join(dir, "bin/Basic.prg"), cache = packedResources(out);
  cpSync(join(import.meta.dir, "../fixtures/basic"), dir, { recursive: true, filter: p => !p.endsWith("/bin") });
  const build = async () => expect((await buildAsync(dir, { out })).ok).toBe(true);
  const packed = () => Object.fromEntries(readdirSync(cache).sort().map(f => [f, readFileSync(join(cache, f)).toString("hex")]));
  await build();
  const whole = packed(), json = Object.keys(whole).filter(f => f.startsWith("j"));
  expect(json.length).toBeGreaterThan(0);

  const other = await claimFolder(out);
  let done = false;
  const next = build().then(() => { done = true; });
  for (const f of json) appendFileSync(join(cache, f), readFileSync(join(cache, f)).subarray(1));
  await Bun.sleep(300);
  expect(done).toBe(false);
  other.release();
  await next;
  expect(packed()).toEqual(whole);
}, 120_000);
