import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { buildAsync, type BuildOptions } from "../src/build/build.ts";
import { packedResources } from "../src/build/folder.ts";
import { shareResources } from "../src/build/resources.ts";
import { DEFAULT_DEVICE, sdkPath } from "../src/sim/profile.ts";

let sdk: string | undefined;
try { sdk = sdkPath(); } catch {}

const old = process.env.MJ_RESOURCE_CACHE;
const icon = join(import.meta.dir, "../fixtures/basic/resources/drawables/icon.png");
let tmp: string, cache: string;

beforeAll(() => { tmp = mkdtempSync(join(tmpdir(), "mj-folders-")); });
afterAll(() => {
  if (old === undefined) delete process.env.MJ_RESOURCE_CACHE;
  else process.env.MJ_RESOURCE_CACHE = old;
  rmSync(tmp, { recursive: true, force: true });
});

const put = (dir: string, files: Record<string, string>) => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
};
const routes = (text: string) => `<strings><string id="Route">${text}</string></strings>`;
const withJson = (a: number) => `<resources>${routes("one")}<jsonData id="Inline">{"a":${a}}</jsonData></resources>`;
const useFolders = (dir: string, list: string) => put(dir, { "monkey.jungle": `project.manifest = manifest.xml\nbase.sourcePath = source\nbase.resourcePath = ${list}\n` });

// The compiler stores resources in the order the disk lists their files, so each folder here has one XML file.
function app(name: string) {
  const dir = join(tmp, name), basic = join(import.meta.dir, "../fixtures/basic");
  cpSync(basic, dir, { recursive: true, filter: p => !p.endsWith("/bin") && !p.endsWith("/resources") });
  const json = ["list", "table"].map(n => readFileSync(join(basic, `resources/jsonData/${n}.json`), "utf8"));
  const ids = Array.from({ length: 16 }, (_, i) => i);
  for (const i of ids) cpSync(icon, join(dir, `resources/pictures/${i}.png`));
  put(dir, {
    "resources/pictures/all.xml": `<resources>${readFileSync(join(basic, "resources/strings/strings.xml"), "utf8")}<drawables><bitmap id="LauncherIcon" filename="0.png"/>${ids.map(i => `<bitmap id="P${i}" filename="${i}.png"/>`).join("")}</drawables><jsonData id="List">${json[0]}</jsonData><jsonData id="Table">${json[1]}</jsonData><jsonData id="Refs">["@Strings.Route"]</jsonData></resources>`,
    "pilot/resources/routes.xml": routes("one"),
  });
  useFolders(dir, "resources;pilot/resources");
  return dir;
}

const entries = () => readdirSync(join(cache, "resources-v3")).filter(n => /^[0-9a-f]{64}$/.test(n)).sort();
const out = (dir: string) => join(dir, "bin/Basic.prg");

async function build(dir: string, shared: boolean) {
  process.env.MJ_RESOURCE_CACHE = shared ? cache : "0";
  rmSync(join(dir, "bin"), { recursive: true, force: true });
  const r = await buildAsync(dir, { out: out(dir) });
  expect(r.errors).toEqual([]);
  expect(r.ok).toBe(true);
  return Bun.SHA256.hash(readFileSync(out(dir)), "hex");
}

async function matchesUsualBuild(dir: string) {
  const usual = await build(dir, false);
  expect(await build(dir, true)).toBe(usual);
  expect(await build(dir, true)).toBe(usual);
  return usual;
}

test.skipIf(!sdk)("a strings-only folder can change without packing the pictures again", async () => {
  cache = join(tmp, "strings");
  const a = app("strings-a"), b = app("strings-b");
  await build(a, true);
  const first = entries(), one = await matchesUsualBuild(b);
  put(b, { "pilot/resources/routes.xml": `<!-- edited -->${routes("two\\n../").replace("<strings>", `<strings><string id="Another">more</string>`)}` });
  expect(await matchesUsualBuild(b)).not.toBe(one);
  expect(entries()).toEqual(first);
});

test.skipIf(!sdk)("a picture edit, inline JSON or a new folder order gets its own entry", async () => {
  cache = join(tmp, "edits-cache");
  const dir = app("edits"), seen = [await matchesUsualBuild(dir)];
  const changes = [
    () => cpSync(join(import.meta.dir, "../fixtures/semantics/resources/drawables/four.png"), join(dir, "resources/pictures/1.png")),
    () => put(dir, { "pilot/resources/routes.xml": withJson(1) }),
    () => put(dir, { "pilot/resources/routes.xml": withJson(2) }),
    () => useFolders(dir, "pilot/resources;resources"),
    () => { renameSync(join(dir, "pilot/resources"), join(dir, "pilot/other")); useFolders(dir, "pilot/other;resources"); },
  ];
  for (const [i, change] of changes.entries()) {
    change();
    seen.push(await matchesUsualBuild(dir));
    expect(entries()).toHaveLength(i + 2);
  }
  expect(new Set(seen.slice(0, 4)).size).toBe(4);
});

const four = join(import.meta.dir, "../fixtures/semantics/resources/drawables/four.png");
const packedIn = (dir: string) => readdirSync(packedResources(out(dir)));
const packedSince = (dir: string, before: string[]) => packedIn(dir).filter(n => !before.includes(n));

async function buildOnto(dir: string, o: BuildOptions & { cold?: boolean } = {}) {
  process.env.MJ_RESOURCE_CACHE = cache;
  expect((await buildAsync(dir, { out: out(dir), ...o })).ok).toBe(true);
}

test.skipIf(!sdk)("one changed picture is the only one packed again, here and in a fresh checkout", async () => {
  cache = join(tmp, "one-picture");
  const a = app("one-a"), b = app("one-b");
  await buildOnto(a);
  const before = packedIn(a);
  for (const dir of [a, b]) cpSync(four, join(dir, "resources/pictures/7.png"));
  await buildOnto(a);
  expect(packedSince(a, before).filter(n => n.startsWith("i"))).toHaveLength(1);
  const after = packedIn(a);
  expect(await build(b, true)).toBe(await build(b, false));
  await build(b, true);
  expect(packedSince(b, after)).toEqual([]);
});

test.skipIf(!sdk)("a compiler that runs out of memory gets one more try with what it packed, and only if it packed more", async () => {
  cache = join(tmp, "no-memory");
  const dir = app("no-memory-app"), bin = join(tmp, "small-java"), starts = join(bin, "starts"), path = process.env.PATH;
  const runsOut = `echo 'Exception in thread "main" java.lang.OutOfMemoryError: Java heap space' >&2; exit 1`;
  const useJava = (then: string) => put(bin, { java: `#!/bin/sh\necho start >> "${starts}"\n${then}\n` });
  const real = `"${Bun.which("java")}" "$@"`, started = () => readFileSync(starts, "utf8").trim().split("\n").length;
  mkdirSync(bin);
  const said = spyOn(console, "error").mockImplementation(() => {});
  try {
    process.env.PATH = `${bin}:${path}`;
    useJava(`if [ $(wc -l < "${starts}") -gt 1 ]; then exec ${real}; fi\n${real}\n${runsOut}`);
    chmodSync(join(bin, "java"), 0o755);
    await buildOnto(dir, { cold: true });
    expect(started()).toBe(2);
    expect(said.mock.calls.flat().join()).toContain("Trying once more");
    const packed = packedIn(dir).sort();
    expect(seeded(join(dir, "monkey.jungle"))).toEqual(packed);

    useJava(runsOut);
    const r = await buildAsync(dir, { out: out(dir), cold: true });
    expect(started()).toBe(3);
    expect(r.errors[0]!.message).toContain("ran out of memory");
    expect(packedIn(dir).sort()).toEqual(packed);
  } finally {
    process.env.PATH = path;
    said.mockRestore();
  }
});

// What a build into a new folder is given before the compiler starts.
function seeded(jungle: string) {
  process.env.MJ_RESOURCE_CACHE = cache;
  const prg = join(tmp, crypto.randomUUID(), "App.prg");
  shareResources(jungle, DEFAULT_DEVICE, prg)!.cleanup();
  return existsSync(packedResources(prg)) ? readdirSync(packedResources(prg)).sort() : [];
}

test.skipIf(!sdk)("a fresh checkout with a changed picture starts from the closest packed one", async () => {
  cache = join(tmp, "closest");
  const a = app("closest-a"), b = app("closest-b"), jungle = join(b, "monkey.jungle");
  expect(seeded(jungle)).toEqual([]);
  await buildOnto(a);
  const before = packedIn(a).sort();
  cpSync(four, join(b, "resources/pictures/7.png"));
  expect(seeded(jungle)).toEqual(before);
  await buildOnto(b);
  expect(packedSince(b, before).filter(n => n.startsWith("i"))).toHaveLength(1);
  expect(seeded(jungle)).toEqual(packedIn(b).sort());
  expect(Bun.SHA256.hash(readFileSync(out(b)), "hex")).toBe(await build(b, false));
});

test.skipIf(!sdk)("debug and release builds share pictures, and excluded annotations don't stop them", async () => {
  cache = join(tmp, "kinds-cache");
  const dir = app("kinds"), release = join(dir, "release.jungle");
  put(dir, { "release.jungle": `${readFileSync(join(dir, "monkey.jungle"), "utf8")}base.excludeAnnotations = $(base.excludeAnnotations);debug\n` });
  await buildOnto(dir);
  const debug = packedIn(dir).sort();
  expect(seeded(release)).toEqual(debug);
  rmSync(join(dir, "bin"), { recursive: true });
  await buildOnto(dir, { release: true, optimize: "2", jungle: release });
  expect(packedIn(dir).sort()).toEqual(debug);
  expect(entries()).toHaveLength(1);
});

test.skipIf(!sdk)("a picture saved while a build sets up never reaches another build", () => {
  cache = join(tmp, "racing");
  process.env.MJ_RESOURCE_CACHE = cache;
  const dir = app("racing-app"), picture = join(dir, "resources/pictures/7.png"), real = fs.copyFileSync;
  const said = spyOn(console, "error").mockImplementation(() => {});
  const copy = spyOn(fs, "copyFileSync").mockImplementation((from, to, mode) => {
    if (from === picture) real(four, picture);
    real(from, to, mode);
  });
  const share = () => shareResources(join(dir, "monkey.jungle"), DEFAULT_DEVICE, out(dir));
  try {
    expect(share()).toBeUndefined();
    expect(said.mock.calls[0]![0]).toContain("7.png changed");
  } finally { copy.mockRestore(); said.mockRestore(); }
  cpSync(icon, picture);
  const shared = share()!;
  shared.cleanup();
  expect(readFileSync(join(cache, "resources-v3", entries()[0]!, "resources/pictures/7.png"))).toEqual(readFileSync(icon));
});

test.skipIf(!sdk)("a stored picture that was damaged is put right, for the same pictures and for changed ones", () => {
  cache = join(tmp, "damaged");
  process.env.MJ_RESOURCE_CACHE = cache;
  const dir = app("damaged-app"), share = () => shareResources(join(dir, "monkey.jungle"), DEFAULT_DEVICE, out(dir))!.cleanup();
  const stored = (entry: string) => join(cache, "resources-v3", entry, "resources/pictures/3.png");
  share();
  const [first] = entries();
  writeFileSync(stored(first!), "damaged");
  share();
  expect(readFileSync(stored(first!))).toEqual(readFileSync(icon));
  writeFileSync(stored(first!), "damaged");
  cpSync(four, join(dir, "resources/pictures/7.png"));
  share();
  expect(entries()).toHaveLength(2);
  for (const entry of entries()) expect(readFileSync(stored(entry))).toEqual(readFileSync(icon));
});

test.skipIf(!sdk)("only an app with many pictures is told why it isn't shared", () => {
  process.env.MJ_RESOURCE_CACHE = join(tmp, "told");
  const big = app("told-big"), small = app("told-small");
  for (let i = 1; i < 16; i++) rmSync(join(small, `resources/pictures/${i}.png`));
  const said = spyOn(console, "error").mockImplementation(() => {});
  try {
    for (const dir of [big, small]) {
      useFolders(dir, "resources;../art");
      expect(shareResources(join(dir, "monkey.jungle"), DEFAULT_DEVICE, out(dir))).toBeUndefined();
    }
    expect(said.mock.calls).toHaveLength(1);
    expect(said.mock.calls[0]![0]).toContain("../art");
  } finally { said.mockRestore(); }
});

test.skipIf(!sdk)("old entries go when the cache is full, and pictures another entry uses stay", () => {
  process.env.MJ_RESOURCE_CACHE = join(tmp, "full");
  const root = join(tmp, "full/resources-v3"), dir = app("full-app");
  const share = () => shareResources(join(dir, "monkey.jungle"), DEFAULT_DEVICE, out(dir))!.cleanup();
  const stored = () => readdirSync(join(root, "files"));
  share();
  const [old] = readdirSync(root).filter(n => /^[0-9a-f]{64}$/.test(n)), before = stored();
  mkdirSync(join(root, old!, "packed/cache"), { recursive: true });
  const huge = join(root, old!, "packed/cache/i1.mbc");
  writeFileSync(huge, "");
  truncateSync(huge, 600 * 2 ** 20);
  utimesSync(join(root, old!), new Date(0), new Date(0));
  cpSync(four, join(dir, "resources/pictures/7.png"));
  share();
  expect(existsSync(join(root, old!))).toBe(false);
  expect(stored()).toHaveLength(before.length);
  expect(stored().filter(n => !before.includes(n))).toHaveLength(1);
});

test.skipIf(!sdk)("jungles that aren't clearly safe keep the usual build", () => {
  process.env.MJ_RESOURCE_CACHE = join(tmp, "unsafe");
  const attempt = (name: string, list: string, change?: (dir: string) => void) => {
    const dir = app(name);
    useFolders(dir, list);
    change?.(dir);
    const shared = shareResources(join(dir, "monkey.jungle"), DEFAULT_DEVICE, out(dir));
    shared?.cleanup();
    return shared !== undefined;
  };
  expect(attempt("safe", "resources;pilot/resources")).toBe(true);
  const lists = ["resources;../safe/resources", "resources;./pilot/resources", "resources;pilot", "resources;resources", "resources;resources/pictures", "resources;missing", "resources;/tmp", "$(base.resourcePath);pilot/resources", "resources;pilot/resources\nbase.resourcePath = resources"];
  const wrong = lists.filter((list, i) => attempt(`list${i}`, list));
  expect(wrong).toEqual(["resources;pilot"]);
  expect(attempt("link", "resources;linked/resources", dir => symlinkSync(join(dir, "pilot"), join(dir, "linked")))).toBe(false);
  expect(attempt("inner-link", "resources;pilot/resources", dir => symlinkSync(join(dir, "resources/pictures/all.xml"), join(dir, "pilot/resources/s.xml")))).toBe(false);
  expect(attempt("qualified", "resources;pilot/resources", dir => mkdirSync(join(dir, "pilot/resources-round")))).toBe(false);
  expect(attempt("climbs", "resources;pilot/resources", dir => put(dir, { "pilot/resources/d.xml": `<drawables><bitmap id="Up" filename="../../resources/pictures/0.png"/></drawables>` }))).toBe(false);
  expect(existsSync(join(tmp, "unsafe/resources-v3"))).toBe(true);
});
