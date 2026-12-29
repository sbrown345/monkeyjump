import { createHash } from "node:crypto";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { manifestPath } from "../app/project.ts";
import { packedResources } from "./folder.ts";
import { ciqHome, sdkPath } from "../sim/profile.ts";

const MAX_BYTES = 512 * 2 ** 20;
const MIN_IMAGES = 16;

const UNSAFE_XML = /\.\.\/|\\|\0|<!DOCTYPE|&#|filename\s*=\s*["']\//i;
const JUNGLE_LINE = /^(?:#.*|project\.(?:manifest|typecheck)\s*=\s*\S+|base\.sourcePath\s*=.*|base\.resourcePath\s*=\s*([\w./;-]+))?$/;

function fingerprint(root: string, folders: string[], resources: boolean) {
  const hash = createHash("sha256");
  let bytes = 0, images = 0;
  for (const folder of folders) {
    const dir = join(root, folder);
    if (!lstatSync(dir).isDirectory()) return;
    for (const name of readdirSync(dir, { recursive: true, encoding: "utf8" }).sort()) {
      const path = join(dir, name), st = lstatSync(path);
      if (st.isDirectory()) continue;
      if (!st.isFile() || (bytes += st.size) > MAX_BYTES / 2) return;
      if (!resources && !/^[a-z][0-9a-f]+\.mbc$/.test(name)) return;
      if (/\.png$/i.test(name)) images++;
      const data = readFileSync(path);
      if (resources && /\.xml$/i.test(name) && UNSAFE_XML.test(data.toString())) return;
      hash.update(JSON.stringify([folder, name, data.length])).update(data);
    }
  }
  if (!bytes || (resources && images < MIN_IMAGES)) return;
  return hash.digest("hex");
}

function resourceFolders(jungle: string, config: string) {
  const lines = config.split(/\r?\n/).map(line => JUNGLE_LINE.exec(line.trim()));
  if (lines.includes(null)) return;
  const lists = lines.flatMap(m => m?.[1] ?? []);
  if (lists.length > 1) return;
  const folders = (lists[0] ?? "resources").split(";"), dir = dirname(jungle);
  const claimed = ["packed", ...folders].map(f => f.toLowerCase() + "/");
  const safe = folders.every((folder, i) => {
    const path = join(dir, folder);
    return folder.split("/").every(part => /^[\w-]/.test(part))
      && !claimed.some((other, j) => j !== i + 1 && (claimed[i + 1]!.startsWith(other) || other.startsWith(claimed[i + 1]!)))
      && existsSync(path) && realpathSync(path) === join(realpathSync(dir), folder)
      && !readdirSync(dirname(path)).some(n => n.startsWith(basename(path) + "-"));
  });
  return safe && !readdirSync(dir).some(n => n.startsWith("resources-")) ? folders : undefined;
}

// Garmin's compiler packs pictures, fonts, sounds and JSON into its cache, but not strings.
function onlyStrings(dir: string) {
  return readdirSync(dir, { recursive: true, withFileTypes: true }).every(e => {
    if (e.isDirectory()) return true;
    if (!e.isFile() || !/\.xml$/i.test(e.name)) return false;
    const xml = readFileSync(join(e.parentPath, e.name), "utf8");
    return !/\0|<(?!\/?(?:resources|strings?)[\s>\/]|!--|\?xml\s)/.test(xml);
  });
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
    for (const name of readdirSync(path, { recursive: true, encoding: "utf8" })) bytes += lstatSync(join(path, name)).size;
    if (bytes > MAX_BYTES && Date.now() - time > 3600_000) rmSync(path, { recursive: true });
  }
}

function report(error: unknown) {
  console.error(`warning [resource-cache] ${error instanceof Error ? error.message : error}`);
}

export function shareResources(jungle: string, device: string, out: string, flags: string[]) {
  if (process.env.MJ_RESOURCE_CACHE === "0") return;
  const root = join(resolve(process.env.MJ_RESOURCE_CACHE || join(homedir(), ".monkeyjump")), "resources-v2");
  const dir = dirname(jungle);
  if (!/^[\w./-]+$/.test(root)) return;
  try {
    const config = readFileSync(jungle, "utf8");
    const folders = resourceFolders(jungle, config);
    if (!folders) return;
    const inPlace = folders.filter(f => onlyStrings(join(dir, f))), copied = folders.filter(f => !inPlace.includes(f));
    const input = fingerprint(dir, copied, true);
    if (!input) return;
    const sdk = sdkPath();
    const key = createHash("sha256").update(JSON.stringify([sdk, statSync(sdk).mtimeMs, device, flags, config, input]))
      .update(readFileSync(manifestPath(dir, jungle))).update(readFileSync(join(ciqHome(), "Devices", device, "compiler.json"))).digest("hex");
    const entry = join(root, key), packed = join(entry, "packed");
    const local = packedResources(out);
    mkdirSync(root, { recursive: true, mode: 0o700 });
    const st = lstatSync(root);
    if (!st.isDirectory() || st.uid !== process.getuid?.() || st.mode & 0o077) throw new Error(`expected a private directory at ${root}`);
    if (!existsSync(entry)) {
      prune(root);
      publish(entry, tmp => {
        for (const f of copied) cpSync(join(dir, f), join(tmp, f), { recursive: true });
        if (fingerprint(tmp, copied, true) !== input) throw new Error("resources changed during build setup");
      });
    } else {
      if (fingerprint(entry, copied, true) !== input) throw new Error(`invalid snapshot at ${entry}`);
      utimesSync(entry, new Date(), new Date());
    }
    const clean = !existsSync(local);
    if (clean && existsSync(packed)) {
      if (fingerprint(packed, ["cache"], false) !== readFileSync(join(packed, "digest"), "utf8")) throw new Error(`invalid packed resources at ${packed}`);
      mkdirSync(dirname(local), { recursive: true });
      publish(local, tmp => cpSync(join(packed, "cache"), tmp, { recursive: true }));
    }
    const overlay = join(dir, `.mj-try-${crypto.randomUUID()}.jungle`);
    writeFileSync(overlay, config.replace(/^\s*base\.resourcePath\s*=.*$/m, "") + `\nbase.resourcePath = ${folders.map(f => copied.includes(f) ? join(entry, f) : f).join(";")}\n`, { flag: "wx" });
    return {
      overlay,
      cleanup() { rmSync(overlay, { force: true }); },
      finish(ok: boolean, raw: string) {
        if (ok && clean && !existsSync(packed) && existsSync(local) && inPlace.every(f => onlyStrings(join(dir, f)))) {
          try {
            publish(packed, tmp => {
              cpSync(local, join(tmp, "cache"), { recursive: true });
              const files = fingerprint(tmp, ["cache"], false);
              if (!files) throw new Error("unexpected compiler cache contents");
              writeFileSync(join(tmp, "digest"), files);
            });
          } catch (e) { report(e); }
        }
        return raw.replaceAll(entry, dir).replaceAll(overlay, jungle);
      },
    };
  } catch (e) { report(e); }
  return undefined;
}
