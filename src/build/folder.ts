import { Database } from "bun:sqlite";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

const RETRY_MS = 50;
const held = new Set<string>();

export interface OutputFolder {
  packedResourcesAreWhole(): void;
  release(): void;
}

export const packedResources = (out: string) => join(dirname(out), "gen/resources/cache");
const lockFile = (out: string) => join(dirname(out), "gen/mj-build.sqlite");

// Two compilers with one output folder both append to the same packed resource.
// Each reports success, and later builds reuse the damaged file.
function tryFolder(out: string): OutputFolder | undefined {
  const path = lockFile(out);
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true });
  try {
    db.run("PRAGMA busy_timeout = 0");
    db.run("PRAGMA locking_mode = EXCLUSIVE");
    db.run("BEGIN EXCLUSIVE");
    using version = db.prepare("PRAGMA user_version");
    const { user_version: whole } = version.get() as { user_version: number };
    db.run("PRAGMA user_version = 0");
    db.run("COMMIT");
    const packed = packedResources(out);
    if (!whole && existsSync(packed)) rmSync(packed, { recursive: true, force: true, maxRetries: 5 });
  } catch (e) {
    db.close();
    if ((e as { code?: string }).code !== "SQLITE_BUSY") throw e;
    return undefined;
  }
  held.add(path);
  return {
    packedResourcesAreWhole() { db.run("PRAGMA user_version = 1"); },
    release() { if (held.delete(path)) db.close(); },
  };
}

export function claimFolderSync(out: string): OutputFolder {
  for (;;) {
    const folder = tryFolder(out);
    if (folder) return folder;
    if (held.has(lockFile(out))) throw new Error("Cannot wait synchronously for a build this process is running in the same folder. Use buildAsync instead.");
    Bun.sleepSync(RETRY_MS);
  }
}

export async function claimFolder(out: string): Promise<OutputFolder> {
  for (;;) {
    const folder = tryFolder(out);
    if (folder) return folder;
    await Bun.sleep(RETRY_MS);
  }
}
