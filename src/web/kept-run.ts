import { remember } from "./remember.ts";
import { type Entry, type Moment, validateTape } from "./tape.ts";

const PART_CHARS = 64_000;
// A browser gives a site about 5 million characters, and what the app saves has to fit there too.
const MOST_CHARS = 2_000_000;
const MOST_TRIES = 2;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
interface Head { run: string; build: string; parts: number; entries: number; end: Moment; savedMs: number }
export interface Left { run: string; tape: Entry[]; end: Moment; savedMs: number }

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

  constructor(private store: Store, private key: string, private build: string) {}

  // Null when another tab has this app open, or when the browser lets the page keep nothing. A page on plain HTTP has no
  // locks to tell.
  static async open(key: string, build: string): Promise<KeptRun | null> {
    let store: Storage;
    try { store = localStorage; } catch { return null; }
    const mine = await new Promise<boolean>((done) => {
      if (!navigator.locks) return done(false);
      navigator.locks.request(`${key}:run`, { ifAvailable: true }, (lock) => {
        done(lock !== null);
        return lock ? new Promise(() => {}) : undefined;
      }).catch(() => done(false));
    });
    return mine ? new KeptRun(store, key, build) : null;
  }

  // For a page that shares a watch's saved data with the tab that keeps the run.
  static savedElsewhere(watchKey: string) { remember(`${watchKey}:elsewhere`, () => "1"); }

  // What this page saved replaced what another tab had.
  savedHere(watchKey: string) { this.store.removeItem(`${watchKey}:elsewhere`); }

  // Whether another tab saved something since. Asking forgets it, as the app then opens with that.
  newerElsewhere(): boolean {
    const watches = [this.key, `${this.key}:2`], newer = watches.some((key) => this.store.getItem(`${key}:elsewhere`) !== null);
    for (const key of watches) this.savedHere(key);
    return newer;
  }

  read(): Left | "another build" | "another tab" | null {
    try {
      const head = JSON.parse(this.store.getItem(`${this.key}:run`) ?? "null") as Head | null;
      const newer = this.newerElsewhere();
      if (!head) return null;
      if (newer) {
        this.forget();
        return "another tab";
      }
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
    if (added.some((e) => e[3] === "by hand") || this.chars + text.length > MOST_CHARS) return this.refuse(tape);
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
