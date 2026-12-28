import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { type Answer, type Note, saidNote } from "./notes.ts";

export const NOTES = join(homedir(), ".monkeyjump", "notes");
export const RUN_FILE = "run.zip", PICTURE_FILE = "shot.png";
const NOTE_FILE = "note.json";
// Each holds the whole app, which can be tens of MB.
const RUNS_KEPT = 20;

export function appFolder(app: string): string {
  const path = realpathSync(app), slug = basename(path).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "app";
  return `${slug}-${Bun.hash(path).toString(36)}`;
}

export class NoteStore {
  readonly folder: string;
  readonly notes: Note[] = [];
  private last = 0;

  constructor(app: string, root = NOTES) {
    this.folder = join(root, appFolder(app));
    if (!existsSync(this.folder)) return;
    for (const id of readdirSync(this.folder).filter((name) => /^\d+$/.test(name)).map(Number).sort((a, b) => a - b)) {
      this.last = id;
      try { this.notes.push(JSON.parse(readFileSync(this.file(id, NOTE_FILE), "utf8")) as Note); }
      catch (e) { console.error(`note ${id} can't be read: ${e instanceof Error ? e.message : String(e)}`); }
    }
  }

  file(id: number, name: string) { return join(this.folder, String(id), name); }

  get(id: number): Note {
    const note = this.notes.find((n) => n.id === id);
    if (!note) throw new Error(`There is no note ${id}. Try mj notes list`);
    return note;
  }

  async add(form: FormData): Promise<Note> {
    const said = saidNote.parse(JSON.parse(String(form.get("note")))), again = this.notes.find((n) => n.key === said.key);
    if (again) return again;
    const run = form.get(RUN_FILE), picture = form.get(PICTURE_FILE);
    if (!(run instanceof Blob) || !(picture instanceof Blob)) throw new Error("A note needs the run and a picture");
    const files = { [RUN_FILE]: new Uint8Array(await run.arrayBuffer()), [PICTURE_FILE]: new Uint8Array(await picture.arrayBuffer()) };
    const sentMeanwhile = this.notes.find((n) => n.key === said.key);
    if (sentMeanwhile) return sentMeanwhile;
    const note: Note = { ...said, id: ++this.last, saidMs: Date.now(), state: "sent" };
    mkdirSync(join(this.folder, String(note.id)), { recursive: true, mode: 0o700 });
    for (const [name, bytes] of Object.entries(files)) writeFileSync(this.file(note.id, name), bytes, { mode: 0o600 });
    this.write(note);
    this.notes.push(note);
    this.prune();
    return note;
  }

  // The oldest one without an answer. It comes back until it has one, so an agent that stopped half-way gets it again.
  next(): Note | undefined {
    const note = this.notes.find((n) => n.state !== "answered");
    return note?.state === "sent" ? this.change(note, { state: "seen" }) : note;
  }

  answer(id: number, answer: Answer): Note { return this.change(this.get(id), { state: "answered", answer, done: undefined }); }

  putAway(id: number): Note { return this.change(this.get(id), { done: true }); }

  // On disk first, so a full disk doesn't lose a note that still waits.
  private change(note: Note, to: Partial<Note>): Note {
    this.write({ ...note, ...to });
    return Object.assign(note, to);
  }

  private write(note: Note) {
    const path = this.file(note.id, NOTE_FILE);
    writeFileSync(`${path}.new`, JSON.stringify(note, null, 1), { mode: 0o600 });
    renameSync(`${path}.new`, path);
  }

  private prune() {
    const old = this.notes.slice(0, -RUNS_KEPT).filter((n) => n.state === "answered");
    for (const { id } of old) {
      rmSync(join(this.folder, String(id)), { recursive: true, force: true });
      this.notes.splice(this.notes.findIndex((n) => n.id === id), 1);
    }
  }
}
