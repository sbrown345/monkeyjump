import { type Entry, lastBuildIn, type Moment, validateTape } from "./tape.ts";

const PART_CHARS = 64_000;
// A browser gives a site about 5 million characters, and what the app saves has to fit there too.
const MOST_CHARS = 2_000_000;
const MOST_TRIES = 2;
const MOST_TABS = 6;

// A tab that reloads lets go of its place until the new page asks for it, and looks closed to the others meanwhile.
const RELOAD_MS = 3000;
const RECLAIM_MS = 1000;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
interface Head { run: string; build: string; parts: number; entries: number; end: Moment; selected: number; savedMs: number; storage?: number }
export interface Left { run: string; tape: Entry[]; end: Moment; selected: number; savedMs: number; behind: boolean; ranOn: string; otherBuild: boolean; storage?: number }
export type NothingLeft = "another build" | "another tab" | "ended" | "refused" | null;
export type Refusal = "too long" | "no room" | "by hand";

// Tells one saved text from another.
export function textHash(text: string | null): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < (text?.length ?? 0); i++) hash = Math.imul(hash ^ text!.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

function headOf(store: Store, key: string): Head | null {
  try { return JSON.parse(store.getItem(`${key}:run`) ?? "null") as Head | null; } catch { return null; }
}

function lock(key: string, options: LockOptions): Promise<boolean> {
  return new Promise((done) => {
    navigator.locks.request(`${key}:run`, options, (mine) => {
      done(mine !== null);
      return mine ? new Promise(() => {}) : undefined;
    }).catch(() => done(false));
  });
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
  private lostPlace = false;
  private making = false;
  private noRoom = false;
  onRefuse: (why: Refusal) => void = () => {};
  onDrop: (key: string) => void = () => {};

  constructor(private store: Store, readonly key: string, private build: string, private others: string[] = []) {}

  // Each tab keeps its own run, and a new tab goes on from the latest one of this build that no tab has open. A page on
  // plain HTTP has no locks to tell the tabs apart.
  static async open(app: string, build: string): Promise<KeptRun | "no storage" | "too many tabs"> {
    let store: Storage, tab: Storage;
    try { [store, tab] = [localStorage, sessionStorage]; } catch { return "no storage"; }
    if (!navigator.locks) return "no storage";
    const places = Array.from({ length: MOST_TABS }, (_, i) => `${app}:tab${i + 1}`), before = tab.getItem(`${app}:tab`);
    const place = (key: string) => {
      try { tab.setItem(`${app}:tab`, key); } catch { /* the next reload then takes the latest run */ }
      return new KeptRun(store, key, build, places.filter((other) => other !== key));
    };
    const reclaim = before !== null && places.includes(before);
    if (reclaim && await lock(before, { signal: AbortSignal.timeout(RECLAIM_MS) })) return place(before);
    let open: Set<string | undefined>;
    try { open = new Set((await navigator.locks.query()).held!.map((held) => held.name)); } catch { return "no storage"; }
    const closed = places.filter((key) => !open.has(`${key}:run`)), saved = (key: string) => headOf(store, key)?.savedMs ?? 0;
    if (!reclaim) {
      for (const key of closed.filter((k) => headOf(store, k)?.build === build).sort((a, b) => saved(b) - saved(a))) {
        const reloadsForMs = saved(key) + RELOAD_MS - Date.now();
        if (reloadsForMs > 0) await new Promise((done) => setTimeout(done, Math.min(reloadsForMs, RELOAD_MS)));
        if (await lock(key, { ifAvailable: true })) return place(key);
      }
    }
    for (const key of closed.sort((a, b) => saved(a) - saved(b))) {
      if (Date.now() - saved(key) < RELOAD_MS || !await lock(key, { ifAvailable: true })) continue;
      const kept = place(key);
      kept.forget();
      kept.lostPlace = reclaim;
      return kept;
    }
    return "too many tabs";
  }

  private othersChars(): number {
    let chars = 0;
    for (const key of this.others) for (let i = 0, part; (part = this.store.getItem(`${key}:run:${i}`)) !== null; i++) chars += part.length;
    return chars;
  }

  // Lets go of the oldest run that no tab has open.
  private async makeRoom() {
    this.making = true;
    this.noRoom = true;
    const savedMs = (key: string) => headOf(this.store, key)?.savedMs ?? Infinity;
    for (const key of this.others.toSorted((a, b) => savedMs(a) - savedMs(b))) {
      if (Date.now() - savedMs(key) < RELOAD_MS) continue;
      await navigator.locks.request(`${key}:run`, { ifAvailable: true }, (mine) => {
        if (!mine) return;
        new KeptRun(this.store, key, this.build).forget();
        this.onDrop(key);
        this.noRoom = false;
      }).catch(() => {});
      if (!this.noRoom) break;
    }
    this.making = false;
  }

  // Another build can take over a run that has the frame times on its tape.
  read(): Left | NothingLeft {
    if (this.lostPlace) return "another tab";
    try {
      const head = JSON.parse(this.store.getItem(`${this.key}:run`) ?? "null") as Head | null;
      const note = this.store.getItem(`${this.key}:run:note`);
      if (!head) return note === null || note === "ended" ? note : "refused";
      const tries = Number(this.store.getItem(`${this.key}:run:tries`));
      if (tries >= MOST_TRIES) return "refused";
      const tape = Array.from({ length: head.parts }, (_, i) => JSON.parse(this.store.getItem(`${this.key}:run:${i}`)!) as Entry[]).flat().slice(0, head.entries);
      if (tape.length !== head.entries) return "refused";
      const ranOn = lastBuildIn(tape) ?? head.build, otherBuild = ranOn !== this.build;
      if (otherBuild && !tape.some((e) => e[3] === "frames")) return "another build";
      validateTape(tape, head.end, "the kept run", Infinity);
      return { run: head.run, tape, end: head.end, selected: head.selected, savedMs: head.savedMs, storage: head.storage, behind: note === "behind", ranOn, otherBuild };
    } catch (e) {
      console.warn(e);
      return "refused";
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

  keep(tape: Entry[], end: Moment, savedMs = Date.now(), selected = 0, storage?: number) {
    if (tape === this.refused || this.making) return;
    if (tape !== this.tape || tape.length < this.from) {
      this.forget();
      this.tape = tape;
      this.run = this.goesOn?.tape === tape ? this.goesOn.run : crypto.randomUUID();
      this.goesOn = null;
    }
    const added = tape.slice(this.from), text = JSON.stringify(added);
    if (added.some((e) => e[3] === "by hand")) return this.refuse(tape, "by hand");
    if (this.chars + text.length > MOST_CHARS) return this.refuse(tape, "too long");
    try {
      if (this.othersChars() + this.chars + text.length > MOST_CHARS) throw new Error("the other tabs' runs take the room");
      this.store.setItem(`${this.key}:run:${this.part}`, text);
      this.store.setItem(`${this.key}:run`, JSON.stringify({ run: this.run!, build: this.build, parts: this.part + 1, entries: tape.length, end, selected, savedMs, storage } satisfies Head));
    } catch {
      if (this.noRoom || !this.others.length) return this.refuse(tape, "no room");
      this.leaveNote("behind");
      return void this.makeRoom();
    }
    this.noRoom = false;
    this.store.removeItem(`${this.key}:run:note`);
    if (text.length < PART_CHARS) return;
    this.chars += text.length;
    this.from = tape.length;
    this.part++;
  }

  private refuse(tape: Entry[], why: Refusal) {
    this.forget("refused");
    this.refused = tape;
    console.warn(`This run can't be picked up after a reload (${why}). What the app saves is still kept.`);
    this.onDrop(this.key);
    this.onRefuse(why);
  }

  forget(note?: "ended" | "refused") {
    this.tape = this.refused = this.run = null;
    this.from = this.part = this.chars = 0;
    this.noRoom = false;
    for (const what of ["", ":tries", ":note"]) this.store.removeItem(`${this.key}:run${what}`);
    for (let i = 0; this.store.getItem(`${this.key}:run:${i}`) !== null; i++) this.store.removeItem(`${this.key}:run:${i}`);
    if (note) this.leaveNote(note);
  }

  private leaveNote(note: "ended" | "refused" | "behind") {
    try { this.store.setItem(`${this.key}:run:note`, note); } catch (e) { console.warn(e); }
  }
}
