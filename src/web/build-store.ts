import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { type Unzipped, zipSync } from "fflate";
import { packDelta } from "./build-delta.ts";
import { deltaIn, deltaName } from "./builds.ts";
import { unzipWithin } from "./bundle.ts";
import { appFolder } from "./note-store.ts";

export const BUILDS = process.env.MJ_BUILDS_DIR ?? join(homedir(), ".monkeyjump", "builds");
const EARLIER_KEPT = 16;
const EARLIER_BYTES = 256 << 20;
const ALL_APPS_BYTES = 1024 * 2 ** 20;
const NEWEST = /^([0-9a-f-]+)\.full\.zip$/;

export const buildFolder = (app: string, device: string, root = BUILDS) => join(root, `${appFolder(app)}-${device}`);

const filesIn = (folder: string) => (existsSync(folder) ? readdirSync(folder) : []).filter((name) => NEWEST.test(name) || deltaIn(name)).map((name) => {
  const { size, mtimeMs } = statSync(join(folder, name));
  return { name, size, mtimeMs };
}).sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name));

function write(folder: string, name: string, bytes: Uint8Array) {
  const path = join(folder, name), temporary = `${path}.${process.pid}`;
  writeFileSync(temporary, bytes, { mode: 0o600 });
  renameSync(temporary, path);
}

// The newest build whole, and each one before it as what differs from the next, so an open game can be picked up on the
// build it was played on.
export function keepBuild(folder: string, id: string, files: Unzipped, most = { earlier: EARLIER_KEPT, bytes: EARLIER_BYTES, allApps: ALL_APPS_BYTES }) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const newest = filesIn(folder).filter(({ name }) => NEWEST.test(name));
  if (!newest.some(({ name }) => name === `${id}.full.zip`)) {
    const before = newest[0]?.name;
    if (before) write(folder, deltaName(NEWEST.exec(before)![1]!, id), packDelta(files, unzipWithin(new Uint8Array(readFileSync(join(folder, before))))));
    write(folder, `${id}.full.zip`, zipSync(files, { level: 0 }));
    for (const { name } of newest) rmSync(join(folder, name), { force: true });
  }
  let bytes = 0;
  for (const [i, { name, size }] of filesIn(folder).filter((f) => deltaIn(f.name)).entries()) if (i >= most.earlier || (bytes += size) > most.bytes) rmSync(join(folder, name), { force: true });
  const root = join(folder, ".."), apps = readdirSync(root).map((name) => join(root, name)).filter((path) => path !== folder && statSync(path).isDirectory());
  const sized = [folder, ...apps].map((path) => { const kept = filesIn(path); return { path, bytes: kept.reduce((sum, f) => sum + f.size, 0), usedMs: path === folder ? Infinity : kept[0]?.mtimeMs ?? 0 }; });
  let all = 0;
  for (const app of sized.sort((a, b) => b.usedMs - a.usedMs)) if ((all += app.bytes) > most.allApps && app.path !== folder) for (const { name } of filesIn(app.path)) rmSync(join(app.path, name), { force: true });
}

export const earlierBuilds = (folder: string): string[] => filesIn(folder).map((f) => f.name).filter((name) => deltaIn(name));

export function readEarlier(folder: string, name: string): Uint8Array<ArrayBuffer> | null {
  return deltaIn(name) && existsSync(join(folder, name)) ? new Uint8Array(readFileSync(join(folder, name))) : null;
}
