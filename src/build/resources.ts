import { createHash } from "node:crypto";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { manifestPath } from "../app/project.ts";
import { ciqHome, sdkPath } from "../sim/profile.ts";

const MAX_BYTES = 512 * 2 ** 20;
const MIN_IMAGES = 16;

function fingerprint(dir: string, resources: boolean) {
  const hash = createHash("sha256");
  let bytes = 0;
  if (!lstatSync(dir).isDirectory()) return;
  const names = readdirSync(dir, { recursive: true, encoding: "utf8" });
  if (resources && names.filter(n => /\.png$/i.test(n)).length < MIN_IMAGES) return;
  for (const name of names.sort()) {
    const path = join(dir, name), st = lstatSync(path);
    if (st.isDirectory()) continue;
    if (!st.isFile() || (bytes += st.size) > MAX_BYTES / 2) return;
    if (!resources && !/^[a-z][0-9a-f]+\.mbc$/.test(name)) return;
    const data = readFileSync(path);
    if (resources && /\.xml$/i.test(name) && /\.\.\/|\\|<!DOCTYPE|&#|filename\s*=\s*["']\//i.test(data.toString())) return;
    hash.update(JSON.stringify([name, data.length])).update(data);
  }
  if (!bytes) return;
  return hash.digest("hex");
}

function publish(dir: string, fill: (tmp: string) => void) {
  const tmp = mkdtempSync(dir + "-");
  try {
    fill(tmp);
    try { renameSync(tmp, dir); }
    catch (e) { if (!existsSync(dir)) throw e; }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function prune(root: string) {
  const entries = readdirSync(root).filter(n => /^[a-f0-9]{64}$/.test(n)).map(n => {
    const path = join(root, n);
    return { path, time: lstatSync(path).mtimeMs };
  }).sort((a, b) => b.time - a.time);
  let bytes = 0;
  for (const { path, time } of entries) {
    for (const sub of ["resources", "packed/cache"]) {
      const dir = join(path, sub);
      if (existsSync(dir)) for (const name of readdirSync(dir, { recursive: true, encoding: "utf8" })) bytes += lstatSync(join(dir, name)).size;
    }
    if (bytes > MAX_BYTES && Date.now() - time > 3600_000) rmSync(path, { recursive: true });
  }
}

function report(error: unknown) {
  console.error(`warning [resource-cache] ${error instanceof Error ? error.message : error}`);
}

export function shareResources(jungle: string, device: string, out: string, flags: string[]) {
  if (process.env.MJ_RESOURCE_CACHE === "0") return;
  const root = join(resolve(process.env.MJ_RESOURCE_CACHE || join(homedir(), ".monkeyjump")), "resources-v1");
  const dir = dirname(jungle), source = join(dir, "resources");
  if (!/^[\w./-]+$/.test(root) || !existsSync(source)) return;
  try {
    const config = readFileSync(jungle, "utf8");
    if (config.split(/\r?\n/).some(line => !/^(?:#.*|project\.(?:manifest|typecheck)\s*=\s*\S+|base\.sourcePath\s*=.*|base\.resourcePath\s*=\s*resources)?$/.test(line.trim()))) return;
    if (readdirSync(dir).some(n => n.startsWith("resources-"))) return;
    const input = fingerprint(source, true);
    if (!input) return;
    const sdk = sdkPath();
    const key = createHash("sha256").update(JSON.stringify([sdk, statSync(sdk).mtimeMs, device, flags, config, input]))
      .update(readFileSync(manifestPath(dir, jungle))).update(readFileSync(join(ciqHome(), "Devices", device, "compiler.json"))).digest("hex");
    const entry = join(root, key), snapshot = join(entry, "resources"), packed = join(entry, "packed");
    const local = join(dirname(out), "gen/resources/cache");
    mkdirSync(root, { recursive: true, mode: 0o700 });
    const st = lstatSync(root);
    if (!st.isDirectory() || st.uid !== process.getuid?.() || st.mode & 0o077) throw new Error(`expected a private directory at ${root}`);
    if (!existsSync(entry)) {
      prune(root);
      publish(entry, tmp => {
        const copy = join(tmp, "resources");
        cpSync(source, copy, { recursive: true });
        if (fingerprint(copy, true) !== input) throw new Error("resources changed during build setup");
      });
    } else {
      if (fingerprint(snapshot, true) !== input) throw new Error(`invalid snapshot at ${entry}`);
      utimesSync(entry, new Date(), new Date());
    }
    const clean = !existsSync(local);
    if (clean && existsSync(packed)) {
      const cache = join(packed, "cache");
      if (fingerprint(cache, false) !== readFileSync(join(packed, "digest"), "utf8")) throw new Error(`invalid packed resources at ${packed}`);
      mkdirSync(dirname(local), { recursive: true });
      publish(local, tmp => cpSync(cache, tmp, { recursive: true }));
    }
    const overlay = join(dir, `.mj-try-${crypto.randomUUID()}.jungle`);
    writeFileSync(overlay, config.replace(/^\s*base\.resourcePath\s*=.*$/m, "") + `\nbase.resourcePath = ${snapshot}\n`, { flag: "wx" });
    return {
      overlay,
      cleanup() { rmSync(overlay, { force: true }); },
      finish(ok: boolean, raw: string) {
        if (ok && clean && !existsSync(packed) && existsSync(local)) {
          try {
            publish(packed, tmp => {
              const copy = join(tmp, "cache");
              cpSync(local, copy, { recursive: true });
              const files = fingerprint(copy, false);
              if (!files) throw new Error("unexpected compiler cache contents");
              writeFileSync(join(tmp, "digest"), files);
            });
          } catch (e) { report(e); }
        }
        return raw.replaceAll(snapshot, source).replaceAll(overlay, jungle);
      },
    };
  } catch (e) { report(e); }
  return undefined;
}
