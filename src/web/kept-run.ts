import { type Entry, type Moment, validateTape } from "./tape.ts";

const PART_CHARS = 64_000;
// A browser gives a site about 5 million characters, and what the app saves has to fit there too.
const MOST_CHARS = 2_000_000;
const MOST_TRIES = 2;
const MOST_TABS = 6;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
interface Head { run: string; build: string; parts: number; entries: number; end: Moment; savedMs: number }
export interface Left { run: string; tape: Entry[]; end: Moment; savedMs: number }

function savedMs(store: Store, key: string): number {
  try { return (JSON.parse(store.getItem(`${key}:run`) ?? "null") as Head | null)?.savedMs ?? 0; } catch { return 0; }
}

// The inputs since the app opened, kept in the browser as they happen, so a reloaded page can play them again. A page
// can be closed without being told, so this adds to what it wrote before instead of writing it all at the end.
export class KeptRun {
  private tape: Entry[] | null = null;
  private from = 0;
  private part = 0;
  private chars = 0;
  private refused: Entry[] | null = null;
  // The launch being kept, or null when it can't be.
  run: string | null = null;
  private goesOn: { run: string; tape: Entry[] } | null = null;

  constructor(private store: Store, readonly key: string, private build: string, private others: string[] = []) {}

  // Each tab keeps its own run, and a new tab goes on from the latest one that no tab has open. Null when the browser
  // lets the page keep nothing. A page on plain HTTP has no locks to tell the tabs apart.
  static async open(app: string, build: string): Promise<KeptRun | null> {
    let store: Storage, tab: Storage;
    try { [store, tab] = [localStorage, sessionStorage]; } catch { return null; }
    const { locks } = navigator;
    if (!locks) return null;
    const places = Array.from({ length: MOST_TABS }, (_, i) => `${app}:tab${i + 1}`), before = tab.getItem(`${app}:tab`);
    const latest = (key: string) => (key === before ? Infinity : savedMs(store, key));
    for (const key of places.toSorted((a, b) => latest(b) - latest(a))) {
      const mine = await new Promise<boolean>((done) => {
        locks.request(`${key}:run`, { ifAvailable: true }, (lock) => {
          done(lock !== null);
          return lock ? new Promise(() => {}) : undefined;
        }).catch(() => done(false));
      });
      if (!mine) continue;
      try { tab.setItem(`${app}:tab`, key); } catch { /* the next reload then takes the latest run */ }
      const others = places.filter((other) => other !== key), kept = new KeptRun(store, key, build, others);
      if (kept.othersChars() > MOST_CHARS / 2) {
        const open = new Set((await locks.query()).held!.map((lock) => lock.name));
        for (const other of others) if (!open.has(`${other}:run`)) new KeptRun(store, other, build).forget();
      }
      return kept;
    }
    console.warn(`${MOST_TABS} other tabs have this app open, so this one can't pick up where it was after a reload.`);
    return null;
  }

  private othersChars(): number {
    let chars = 0;
    for (const key of this.others) for (let i = 0, part; (part = this.store.getItem(`${key}:run:${i}`)) !== null; i++) chars += part.length;
    return chars;
  }

  read(): Left | "another build" | null {
    try {
      const head = JSON.parse(this.store.getItem(`${this.key}:run`) ?? "null") as Head | null;
      if (!head) return null;
      if (head.build !== this.build) return "another build";
      const tries = Number(this.store.getItem(`${this.key}:run:tries`));
      if (tries >= MOST_TRIES) return null;
      const tape = Array.from({ length: head.parts }, (_, i) => JSON.parse(this.store.getItem(`${this.key}:run:${i}`)!) as Entry[]).flat().slice(0, head.entries);
      if (tape.length !== head.entries) return null;
      validateTape(tape, head.end, "the kept run");
      return { run: head.run, tape, end: head.end, savedMs: head.savedMs };
    } catch (e) {
      console.warn(e);
      return null;
    }
  }

  // Counts tries, so a run that hangs the page can't do it at every reload.
  trying() {
    try { this.store.setItem(`${this.key}:run:tries`, String(Number(this.store.getItem(`${this.key}:run:tries`)) + 1)); } catch { /* read() is where a page without storage finds out */ }
  }

  // The page is closing while it picks up, so it didn't hang.
  notStuck() { this.store.removeItem(`${this.key}:run:tries`); }

  // The saved state of a run that was picked up stays right for as long as this tape goes on.
  goOn(run: string, tape: Entry[]) { this.goesOn = { run, tape }; }

  keep(tape: Entry[], end: Moment, savedMs = Date.now()) {
    if (tape === this.refused) return;
    if (tape !== this.tape || tape.length < this.from) {
      this.forget();
      this.tape = tape;
      this.run = this.goesOn?.tape === tape ? this.goesOn.run : crypto.randomUUID();
      this.goesOn = null;
    }
    const added = tape.slice(this.from), text = JSON.stringify(added);
    if (added.some((e) => e[3] === "by hand") || this.othersChars() + this.chars + text.length > MOST_CHARS) return this.refuse(tape);
    try {
      this.store.setItem(`${this.key}:run:${this.part}`, text);
      this.store.setItem(`${this.key}:run`, JSON.stringify({ run: this.run!, build: this.build, parts: this.part + 1, entries: tape.length, end, savedMs } satisfies Head));
    } catch {
      return this.refuse(tape);
    }
    if (text.length < PART_CHARS) return;
    this.chars += text.length;
    this.from = tape.length;
    this.part++;
  }

  private refuse(tape: Entry[]) {
    this.forget();
    this.refused = tape;
    console.warn("This run can't be picked up after a reload: it's too long, or something in it can't be repeated. What the app saves is still kept.");
  }

  forget() {
    this.tape = this.refused = this.run = null;
    this.from = this.part = this.chars = 0;
    this.store.removeItem(`${this.key}:run`);
    this.store.removeItem(`${this.key}:run:tries`);
    for (let i = 0; this.store.getItem(`${this.key}:run:${i}`) !== null; i++) this.store.removeItem(`${this.key}:run:${i}`);
  }
}
