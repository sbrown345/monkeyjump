import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { homedir, totalmem } from "node:os";
import { join } from "node:path";

const dir = join(homedir(), ".monkeyjump", "compiler-slots");
const defaultLimit = Math.max(1, Math.min(4, Math.round(totalmem() / (8 * 2 ** 30))));
const held = new Set<Database>();
const retryMs = 100;

function slotLimit(): number {
  const asked = process.env.MJ_COMPILERS;
  if (!asked) return defaultLimit;
  if (!/^[1-9]\d?$/.test(asked)) throw new Error(`MJ_COMPILERS is how many compilers may run at once, from 1 to 99, not "${asked}"`);
  return Number(asked);
}

function trySlot(): (() => void) | undefined {
  const limit = slotLimit();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (let i = 0; i < limit; i++) {
    const db = new Database(join(dir, `${i}.sqlite`), { create: true });
    try {
      db.run("PRAGMA busy_timeout = 0");
      db.run("BEGIN EXCLUSIVE");
    } catch (e) {
      db.close();
      if ((e as { code?: string }).code !== "SQLITE_BUSY") throw e;
      continue;
    }
    held.add(db);
    return () => {
      if (held.delete(db)) db.close();
    };
  }
  return undefined;
}

export function acquireSlotSync(): () => void {
  for (;;) {
    const release = trySlot();
    if (release) return release;
    if (held.size) throw new Error("Cannot wait for a compiler slot synchronously while this process holds one. Use buildAsync instead.");
    Bun.sleepSync(retryMs);
  }
}

export async function acquireSlot(stop?: AbortSignal): Promise<() => void> {
  for (;;) {
    if (stop?.aborted) throw new Error("stopped");
    const release = trySlot();
    if (release) return release;
    await Bun.sleep(retryMs);
  }
}
