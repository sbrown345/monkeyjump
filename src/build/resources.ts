import { Database } from "bun:sqlite";
import { createHash } from "node:crypto";
import { constants, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { packedResources } from "./folder.ts";
import { pathsNamedIn } from "./slow.ts";
import { ciqHome, sdkPath } from "../sim/profile.ts";

const MAX_BYTES = 512 * 2 ** 20;
const MIN_IMAGES = 16;
const KEEP_MS = 3600_000;
const LOCK_WAIT_MS = 60_000;

const UNSAFE_XML = /\.\.\/|\\|\0|<!DOCTYPE|&#|filename\s*=\s*["']\//i;
const JUNGLE_LINE = /^(?:#.*|project\.(?:manifest|typecheck)\s*=\s*\S+|base\.(?:sourcePath|excludeAnnotations)\s*=.*|base\.resourcePath\s*=\s*([\w./;-]+))?$/;

const FILES = "files", PACKED = "packed", INPUTS = "inputs.json";

interface Resource {
  folder: string;
  name: string;
  path: string;
  sha: string;
  /** Its name in the store of single files. XML and .fnt files name others by relative path, so an entry holds those itself. */
  stored?: string;
}

interface Inputs {
  kind: string;
  ids: string[];
  stored: string[];
}

class NotShareable extends Error {}

const sha256 = (...parts: (string | Uint8Array)[]) => {
  const hash = createHash("sha256");
  for (const part of parts) hash.update(part);
  return hash.digest("hex");
};

const idOf = (r: Resource) => sha256(JSON.stringify([r.folder, r.name, r.sha]));

function listResources(root: string, folders: string[]): Resource[] {
  let bytes = 0;
  return folders.flatMap(folder => readdirSync(join(root, folder), { recursive: true, encoding: "utf8" }).sort().flatMap(name => {
    const path = join(root, folder, name), st = lstatSync(path);
    if (st.isDirectory()) return [];
    if (!st.isFile()) throw new NotShareable(`${folder}/${name} is a link`);
    if ((bytes += st.size) > MAX_BYTES / 2) throw new NotShareable(`the resources are over ${MAX_BYTES / 2 ** 21} MB`);
    const data = readFileSync(path);
    if (/\.xml$/i.test(name) && UNSAFE_XML.test(data.toString())) throw new NotShareable(`${folder}/${name} has a path outside its folder, or a character reference`);
    const file: Resource = { folder, name, path, sha: sha256(data) };
    if (!/\.(?:xml|fnt)$/i.test(name)) file.stored = idOf(file) + extname(name);
    return [file];
  }));
}

function packedDigest(dir: string): string {
  const hash = createHash("sha256");
  for (const name of readdirSync(dir).sort()) {
    if (!/^[a-z][0-9a-f]+\.mbc$/.test(name)) throw new Error("unexpected compiler cache contents");
    const data = readFileSync(join(dir, name));
    hash.update(JSON.stringify([name, data.length])).update(data);
  }
  return hash.digest("hex");
}

function resourceFolders(jungle: string, config: string): string[] {
  const lines = config.split(/\r?\n/).map(line => ({ line: line.trim(), match: JUNGLE_LINE.exec(line.trim()) }));
  const odd = lines.find(l => !l.match);
  if (odd) throw new NotShareable(`${basename(jungle)} has the line \`${odd.line}\``);
  const lists = lines.flatMap(l => l.match?.[1] ?? []);
  if (lists.length > 1) throw new NotShareable(`${basename(jungle)} sets base.resourcePath twice`);
  const folders = (lists[0] ?? "resources").split(";"), dir = dirname(jungle);
  const claimed = [PACKED, INPUTS, ...folders].map(f => f.toLowerCase() + "/");
  for (const [i, folder] of folders.entries()) {
    const path = join(dir, folder), mine = i + 2;
    if (!folder.split("/").every(part => /^[\w-]/.test(part))) throw new NotShareable(`${folder} isn't a plain folder inside the project`);
    if (claimed.some((other, j) => j !== mine && (claimed[mine]!.startsWith(other) || other.startsWith(claimed[mine]!)))) throw new NotShareable(`${folder} overlaps another resource folder`);
    if (!existsSync(path) || !statSync(path).isDirectory()) throw new NotShareable(`${folder} isn't a folder`);
    if (realpathSync(path) !== join(realpathSync(dir), folder)) throw new NotShareable(`${folder} is a link`);
    const forWatch = [...readdirSync(dirname(path)).filter(n => n.startsWith(basename(path) + "-")), ...readdirSync(dir).filter(n => n.startsWith("resources-"))][0];
    if (forWatch) throw new NotShareable(`${forWatch} is a folder for some watches or languages`);
  }
  return folders;
}

function hasManyImages(jungle: string): boolean {
  const named = pathsNamedIn(jungle, ["resourcePath"]), standard = join(dirname(jungle), "resources");
  let images = 0;
  for (const path of new Set([...named, ...(existsSync(standard) ? [standard] : [])])) {
    if (!statSync(path).isDirectory()) continue;
    images += readdirSync(path, { recursive: true, encoding: "utf8" }).filter(n => /\.png$/i.test(n)).length;
    if (images >= MIN_IMAGES) return true;
  }
  return false;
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

const readInputs = (entry: string): Inputs => JSON.parse(readFileSync(join(entry, INPUTS), "utf8"));

function entriesIn(root: string) {
  return readdirSync(root).filter(n => /^[a-f0-9]{64}$/.test(n)).map(n => join(root, n))
    .map(path => ({ path, time: lstatSync(path).mtimeMs })).sort((a, b) => b.time - a.time);
}

function evict(entry: string) {
  const gone = `${entry}-${crypto.randomUUID()}`;
  renameSync(entry, gone);
  rmSync(gone, { recursive: true });
}

function prune(root: string) {
  const needed = new Set<string>(), files = join(root, FILES), entries = entriesIn(root);
  let bytes = 0;
  for (const { path, time } of entries) {
    const { stored } = readInputs(path), fresh = stored.filter(f => !needed.has(f));
    for (const name of readdirSync(path, { recursive: true, encoding: "utf8" })) bytes += lstatSync(join(path, name)).size;
    for (const f of fresh) bytes += lstatSync(join(files, f), { throwIfNoEntry: false })?.size ?? 0;
    if (bytes > MAX_BYTES && Date.now() - time > KEEP_MS) evict(path);
    else for (const f of fresh) needed.add(f);
  }
  for (const name of readdirSync(files)) if (!needed.has(name)) rmSync(join(files, name));
}

// The compiler names a packed file by its source's real path, time and contents, so these never change.
const STORED_TIME = new Date("2020-01-01");

function copyExactly(resource: Resource, to: string) {
  copyFileSync(resource.path, to, constants.COPYFILE_FICLONE);
  if (sha256(readFileSync(to)) !== resource.sha) throw new Error(`${resource.folder}/${resource.name} changed during build setup`);
}

function store(files: string, resource: Resource & { stored: string }) {
  const path = join(files, resource.stored);
  if (existsSync(path) && sha256(readFileSync(path)) === resource.sha) return;
  const tmp = `${path}-${crypto.randomUUID()}`;
  try {
    copyExactly(resource, tmp);
    utimesSync(tmp, STORED_TIME, STORED_TIME);
    renameSync(tmp, path);
  } finally { rmSync(tmp, { force: true }); }
}

function snapshot(root: string, entry: string, resources: Resource[], inputs: Inputs) {
  const files = join(root, FILES);
  for (const r of resources) if (r.stored) store(files, { ...r, stored: r.stored });
  if (existsSync(entry)) {
    for (const r of resources) {
      if (r.stored) continue;
      if (sha256(readFileSync(join(entry, r.folder, r.name))) !== r.sha) throw new Error(`the copy of ${r.folder}/${r.name} is damaged. Delete ${root}`);
    }
    utimesSync(entry, new Date(), new Date());
    return;
  }
  publish(entry, tmp => {
    for (const r of resources) {
      const path = join(tmp, r.folder, r.name);
      mkdirSync(dirname(path), { recursive: true });
      if (r.stored) symlinkSync(join(files, r.stored), path);
      else copyExactly(r, path);
    }
    writeFileSync(join(tmp, INPUTS), JSON.stringify(inputs));
  });
  prune(root);
}

/** Held while a build looks through the store, so no other build deletes an entry it is about to use. After that, KEEP_MS protects the entry. */
function withStoreLocked(root: string, use: () => void) {
  const db = new Database(join(root, "lock.sqlite"), { create: true });
  try {
    db.run(`PRAGMA busy_timeout = ${LOCK_WAIT_MS}`);
    db.run("BEGIN EXCLUSIVE");
    use();
  } finally { db.close(); }
}

const isPacked = (entry: string) => existsSync(join(entry, PACKED));

function closestPacked(root: string, entry: string, { kind, ids }: Inputs): string | undefined {
  if (isPacked(entry)) return entry;
  const wanted = new Set(ids);
  let best: string | undefined, most = ids.length / 2;
  for (const { path } of entriesIn(root)) {
    if (!isPacked(path)) continue;
    const other = readInputs(path), same = other.kind === kind ? other.ids.filter(id => wanted.has(id)).length : 0;
    if (same > most) [best, most] = [path, same];
  }
  return best;
}

function unpack(entry: string, local: string) {
  const from = join(entry, PACKED, "cache"), missing = readdirSync(from).filter(name => !existsSync(join(local, name)));
  if (!missing.length) return;
  if (packedDigest(from) !== readFileSync(join(entry, PACKED, "digest"), "utf8")) throw new Error(`invalid packed resources at ${join(entry, PACKED)}`);
  mkdirSync(local, { recursive: true });
  for (const name of missing) copyFileSync(join(from, name), join(local, name), constants.COPYFILE_FICLONE);
}

function pack(entry: string, local: string) {
  publish(join(entry, PACKED), tmp => {
    cpSync(local, join(tmp, "cache"), { recursive: true, mode: constants.COPYFILE_FICLONE });
    writeFileSync(join(tmp, "digest"), packedDigest(join(tmp, "cache")));
  });
}

function openStore(): string {
  const parent = resolve(process.env.MJ_RESOURCE_CACHE || join(homedir(), ".monkeyjump"));
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  const root = join(realpathSync(parent), "resources-v3");
  if (!/^[\w./-]+$/.test(root)) throw new NotShareable(`the cache's path has a space or another character the compiler can't read: ${root}`);
  mkdirSync(join(root, FILES), { recursive: true, mode: 0o700 });
  const st = lstatSync(root);
  if (!st.isDirectory() || st.uid !== process.getuid?.() || st.mode & 0o077) throw new Error(`expected a private directory at ${root}`);
  return root;
}

function report(jungle: string, error: unknown) {
  if (!(error instanceof NotShareable)) console.error(`warning [resource-cache] ${error instanceof Error ? error.message : error}`);
  else if (hasManyImages(jungle)) console.error(`note [resource-cache] this app's packed pictures aren't shared with its other checkouts: ${error.message}. See "When a build takes minutes" in skills/monkeyjump/perf.md`);
}

export function shareResources(jungle: string, device: string, out: string) {
  if (process.env.MJ_RESOURCE_CACHE === "0") return;
  const dir = dirname(jungle);
  try {
    const config = readFileSync(jungle, "utf8"), folders = resourceFolders(jungle, config);
    const inPlace = folders.filter(f => onlyStrings(join(dir, f))), copied = folders.filter(f => !inPlace.includes(f));
    const resources = listResources(dir, copied);
    if (resources.filter(r => /\.png$/i.test(r.name)).length < MIN_IMAGES) return;
    const root = openStore(), sdk = sdkPath();
    const kind = sha256(JSON.stringify([sdk, statSync(sdk).mtimeMs, device]), readFileSync(join(ciqHome(), "Devices", device, "compiler.json")));
    const inputs: Inputs = { kind, ids: resources.map(idOf), stored: resources.flatMap(r => r.stored ?? []) };
    const entry = join(root, sha256(JSON.stringify([kind, copied, inputs.ids])));
    const local = packedResources(out);
    withStoreLocked(root, () => {
      snapshot(root, entry, resources, inputs);
      const closest = closestPacked(root, entry, inputs);
      if (closest) unpack(closest, local);
    });
    const overlay = join(dir, `.mj-try-${crypto.randomUUID()}.jungle`);
    writeFileSync(overlay, config.replace(/^\s*base\.resourcePath\s*=.*$/m, "") + `\nbase.resourcePath = ${folders.map(f => copied.includes(f) ? join(entry, f) : f).join(";")}\n`, { flag: "wx" });
    return {
      overlay,
      cleanup() { rmSync(overlay, { force: true }); },
      finish(ok: boolean, raw: string) {
        // The output folder also keeps files packed for earlier pictures. With too many of those, an entry would only grow.
        const worthKeeping = () => existsSync(local) && readdirSync(local).length <= 2 * resources.length;
        if (ok && !isPacked(entry) && worthKeeping() && inPlace.every(f => onlyStrings(join(dir, f)))) {
          try { pack(entry, local); } catch (e) { report(jungle, e); }
        }
        return raw.replaceAll(entry, dir).replaceAll(overlay, jungle);
      },
    };
  } catch (e) { report(jungle, e); }
  return undefined;
}
