import type { Blobs } from "../sim/saved-state.ts";
import type { SavedRun } from "./tape.ts";

const STATES = "states", BLOBS = "blobs";

interface Kept { run: string; engine: string; saved: Omit<SavedRun, "blobs">; said: { atMs: number; text: string }[] }

const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error!);
});

// The app's latest saved state, on the browser's disk. Only the simulator that wrote it can read it, on any build of the app. Pictures and memory that didn't change are written once.
export class StateStore {
  private constructor(private db: IDBDatabase, private key: string, private engine: string, private stored: Set<string>) {}

  static async open(key: string, engine: string): Promise<StateStore | null> {
    try {
      const request = indexedDB.open("mj-states", 1);
      request.onupgradeneeded = () => { for (const name of [STATES, BLOBS]) request.result.createObjectStore(name); };
      const db = await done(request), keys = await done(db.transaction(BLOBS).objectStore(BLOBS).getAllKeys(StateStore.blobsOf(key)));
      return new StateStore(db, key, engine, new Set(keys.map((k) => (k as string[])[1]!)));
    } catch (e) {
      console.warn("Saved states can't be kept here, so a reload plays the whole run again.", e);
      return null;
    }
  }

  private static blobsOf(key: string) { return IDBKeyRange.bound([key], [key, []]); }

  has = (id: string) => this.stored.has(id);

  drop(key = this.key) {
    if (key === this.key) this.stored = new Set();
    const change = this.db.transaction([STATES, BLOBS], "readwrite");
    change.objectStore(STATES).delete(key);
    change.objectStore(BLOBS).delete(StateStore.blobsOf(key));
  }

  async save(run: string, { blobs, ...saved }: SavedRun, said: Kept["said"]): Promise<void> {
    const { stored } = this, change = this.db.transaction([STATES, BLOBS], "readwrite"), blobStore = change.objectStore(BLOBS), used = new Set(saved.state.buffers.map((b) => b.id));
    for (const [id, bytes] of blobs) blobStore.put(bytes, [this.key, id]);
    const unused = [...this.stored].filter((id) => !used.has(id));
    for (const id of unused) blobStore.delete([this.key, id]);
    change.objectStore(STATES).put({ run, engine: this.engine, saved, said } satisfies Kept, this.key);
    await new Promise<void>((resolve, reject) => {
      change.oncomplete = () => resolve();
      change.onabort = () => reject(change.error!);
    });
    if (this.stored === stored) this.stored = used;
  }

  async read(run: string): Promise<{ saved: SavedRun; said: Kept["said"] } | null> {
    const change = this.db.transaction([STATES, BLOBS]), kept = await done(change.objectStore(STATES).get(this.key)) as Kept | undefined;
    if (!kept || kept.run !== run || kept.engine !== this.engine) return null;
    const ids = [...new Set(kept.saved.state.buffers.map((b) => b.id))], blobs: Blobs = new Map();
    await Promise.all(ids.map(async (id) => { blobs.set(id, await done(change.objectStore(BLOBS).get([this.key, id])) as Uint8Array); }));
    return { saved: { ...kept.saved, blobs }, said: kept.said };
  }
}
