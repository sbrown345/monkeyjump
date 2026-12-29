import { expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { shareResources } from "../src/build/resources.ts";
import { DEFAULT_DEVICE, sdkPath } from "../src/sim/profile.ts";
import { buildAsync } from "../src/build/build.ts";

function app(dir: string) {
  const source = join(import.meta.dir, "../fixtures/basic");
  cpSync(source, dir, { recursive: true, filter: p => !p.endsWith("/bin") });
  const images = join(dir, "resources/drawables");
  for (let i = 0; i < 16; i++) cpSync(join(images, "icon.png"), join(images, i + ".png"));
  return dir;
}

let sdk: string | undefined;
try { sdk = sdkPath(); } catch {}

test.skipIf(!sdk)("packed assets cross checkouts without changing code, diagnostics or debug paths", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-cache-")), cache = join(tmp, "shared");
  const old = process.env.MJ_RESOURCE_CACHE;
  try {
    const a = app(join(tmp, "a")), b = app(join(tmp, "b"));
    const out = join(b, "bin/Basic.prg");
    process.env.MJ_RESOURCE_CACHE = "0";
    const original = await buildAsync(b, { out });
    expect(original.ok).toBe(true);
    const files = () => [out, out + ".debug.xml"].map(p => Bun.SHA256.hash(readFileSync(p), "hex"));
    const expected = files();
    rmSync(dirname(out), { recursive: true });
    process.env.MJ_RESOURCE_CACHE = cache;
    expect((await buildAsync(a)).ok).toBe(true);
    const entries = join(cache, "resources-v3");
    const listed = () => readdirSync(entries).filter(n => /^[0-9a-f]{64}$/.test(n));
    const entry = join(entries, listed()[0]!);
    const packed = join(entry, "packed/cache");
    expect(readdirSync(packed).length).toBeGreaterThan(0);
    const hit = await buildAsync(b, { out });
    expect(hit.ok).toBe(true);
    expect(hit.warnings).toEqual(original.warnings);
    expect(files()).toEqual(expected);
    expect(listed()).toHaveLength(1);
    expect(readdirSync(b).some(n => n.startsWith(".mj-try-"))).toBe(false);
    const jungle = join(b, "monkey.jungle"), local = join(tmp, "other/gen/resources/cache");
    const prepare = () => shareResources(jungle, DEFAULT_DEVICE, join(tmp, "other/A.prg"));
    const seeded = prepare();
    seeded?.cleanup();
    expect(readdirSync(local).sort()).toEqual(readdirSync(packed).sort());
    rmSync(local, { recursive: true });
    writeFileSync(join(packed, readdirSync(packed)[0]!), "corrupt");
    expect(prepare()).toBeUndefined();
    expect(existsSync(local)).toBe(false);
    const png = join(b, "resources/drawables/icon.png");
    writeFileSync(png, "broken");
    const bad = await buildAsync(b, { out });
    expect(bad.ok).toBe(false);
    expect(bad.raw).not.toContain(cache);
    expect(listed()).toHaveLength(2);
    expect(readdirSync(b).some(n => n.startsWith(".mj-try-"))).toBe(false);
    mkdirSync(join(b, "resources-round"));
    expect(prepare()).toBeUndefined();
    expect(existsSync(local)).toBe(false);
  } finally {
    if (old === undefined) delete process.env.MJ_RESOURCE_CACHE;
    else process.env.MJ_RESOURCE_CACHE = old;
    rmSync(tmp, { recursive: true, force: true });
  }
});
