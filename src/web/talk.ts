import { button, h, type Spot } from "./debug/dom.ts";
import type { SavedTape } from "./debug/report.ts";
import { type Note, NOTE_CHARS, type SaidNote, type Talk } from "./notes.ts";

const draftKey = () => `mj-note-draft:${location.pathname}`;
const RING_PX = 26;

declare global {
  // Says whether the page should stay on the build it has. Set only on pages of mj serve.
  interface Window { mjHoldBuild?: (revision: number) => boolean }
}

export type Moment = Pick<SaidNote, "atMs" | "frame" | "view">;

export interface TalkHooks {
  opened(): void;
  moment(): Moment;
  run(text: string, spot: Spot | null): Uint8Array;
  screen(): HTMLCanvasElement;
  tell(text: string): void;
}

export interface Tried { note: number; choice?: number }

export function triedInAddress(): Tried | null {
  const [, note, choice] = /^\/(?:choice|moment)\/(\d+)(?:\/(\d+))?$/.exec(location.pathname) ?? [];
  return note ? { note: Number(note), ...(choice && { choice: Number(choice) }) } : null;
}

async function ringed(screen: HTMLCanvasElement, spot: Spot | null): Promise<Blob> {
  const copy = h("canvas", { width: screen.width, height: screen.height }), to = copy.getContext("2d")!;
  to.drawImage(screen, 0, 0);
  if (spot) for (const [width, color] of [[7, "#000"], [3, "#ff2fd0"]] as const) {
    to.lineWidth = width;
    to.strokeStyle = color;
    to.beginPath();
    to.arc(spot.x, spot.y, RING_PX, 0, 2 * Math.PI);
    to.stroke();
  }
  return new Promise((done, fail) => copy.toBlob((png) => (png ? done(png) : fail(new Error("the browser made no picture"))), "image/png"));
}

export async function fetchMoment(token: string, note: number): Promise<SavedTape> {
  return await (await post(`/notes/${note}/tape`, token)).json() as SavedTape;
}

export async function post(path: string, token: string, body?: FormData): Promise<Response> {
  const response = await fetch(`${path}?token=${token}`, { method: "POST", body: body ?? null });
  if (!response.ok) throw new Error(await response.text());
  return response;
}

// Where the player says something to the agent about the moment on screen, and hears back.
export class TalkPanel {
  private tried = triedInAddress();
  private talk: Talk = { notes: [], listening: false, answeredWith: 0 };
  private writing: { key: string; follows?: number } | null = null;
  private spot: Spot | null = null;
  private sending = false;
  private heldBuild = false;
  private looking = 0;
  private words = h("textarea", { rows: 3, maxLength: NOTE_CHARS, ariaLabel: "What to tell your agent" });
  private failed = h("p", { className: "wrong", hidden: true });
  private ring = h("i", { className: "pointed", hidden: true });
  private log = h("div", { className: "log" });
  private send = button("Send", () => void this.say());
  private form = h("div", { className: "say", hidden: true }, this.words,
    h("p", { className: "small", textContent: "Click the watch to point at something. Enter sends, Esc cancels. To talk instead of typing, use your computer's dictation." }),
    this.failed, h("div", { className: "buttons" }, button("Cancel", () => this.cancel()), this.send));
  readonly root = h("section", { id: "talk", ariaLabel: "Notes to your agent", hidden: true }, this.log, this.form);
  private picture = h("img", { alt: "The moment before and after" });
  private pictureText = h("pre");
  readonly look = h("dialog", { id: "look", ariaLabel: "Before and after" }, h("p", {}, h("b", { textContent: "Before" }), h("b", { textContent: "After" })), this.picture,
    h("details", {}, h("summary", { textContent: "What changed, in numbers" }), this.pictureText), button("Close", () => this.look.close()));

  constructor(private token: string, private hooks: TalkHooks) {
    this.words.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void this.say(); }
    });
    addEventListener("pagehide", () => {
      if (this.writing) sessionStorage.setItem(draftKey(), JSON.stringify({ text: this.words.value, follows: this.writing.follows }));
    });
    window.mjHoldBuild = (revision) => {
      const held = !!this.writing || (this.talk.answeredWith <= revision && this.talk.notes.some((n) => n.state !== "answered"));
      if (held !== this.heldBuild) { this.heldBuild = held; this.draw(); }
      return held;
    };
  }

  get isWriting() { return !!this.writing; }

  hear(talk: Talk) {
    this.talk = talk;
    this.draw();
  }

  // A note that was being written when the page reloaded.
  takeUpDraft() {
    const draft = JSON.parse(sessionStorage.getItem(draftKey()) ?? "null") as { text: string; follows?: number } | null;
    if (!draft) return;
    sessionStorage.removeItem(draftKey());
    this.words.value = draft.text;
    this.write(draft.follows);
    this.words.setSelectionRange(draft.text.length, draft.text.length);
  }

  write(follows?: number) {
    if (this.sending) return;
    if (this.writing) return this.words.focus();
    this.hooks.opened();
    this.writing = { key: crypto.randomUUID(), ...(follows && { follows }) };
    this.failed.hidden = true;
    this.words.placeholder = this.tried?.choice !== undefined ? "What about this version?" : "What should change? For example: this jump feels floaty";
    this.draw();
    this.words.focus();
  }

  cancel() { if (!this.sending) this.stopWriting(); }

  private stopWriting() {
    this.writing = null;
    this.point(null);
    this.draw();
  }

  // Points at a place on the watch instead of touching it.
  pointAt(e: PointerEvent) {
    const box = this.hooks.screen().getBoundingClientRect(), { width, height } = this.hooks.screen();
    const on = (at: number, start: number, length: number, pixels: number) => Math.floor(((at - start) / length) * pixels);
    const x = on(e.clientX, box.left, box.width, width), y = on(e.clientY, box.top, box.height, height);
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    this.point({ x, y });
    this.words.focus();
  }

  private point(spot: Spot | null) {
    this.spot = spot;
    this.ring.hidden = !spot;
    if (!spot) return;
    const { width, height, parentElement } = this.hooks.screen();
    this.ring.style.setProperty("--x", String((spot.x + 0.5) / width));
    this.ring.style.setProperty("--y", String((spot.y + 0.5) / height));
    parentElement!.append(this.ring);
  }

  private async say(verdict?: SaidNote["verdict"]) {
    if (this.sending) return;
    const { writing, tried } = this, text = writing ? this.words.value.trim() : "", { key, follows } = writing ?? { key: crypto.randomUUID(), follows: undefined };
    if (!text && !this.spot && !verdict) return this.wrong("Write something, or click the watch to point at it.");
    this.sending = this.send.disabled = this.words.readOnly = true;
    try {
      const after = follows ?? tried?.note, playing = tried?.choice === undefined ? undefined : { note: tried.note, choice: tried.choice }, form = new FormData();
      const note: SaidNote = { key, text, ...this.hooks.moment(), spot: this.spot, ...(after && { follows: after }), ...(playing && { playing }), ...(verdict && { verdict }) };
      form.set("note", JSON.stringify(note));
      form.set("run.zip", new Blob([Uint8Array.from(this.hooks.run(text, this.spot))]));
      form.set("shot.png", await ringed(this.hooks.screen(), this.spot));
      await post("/notes", this.token, form);
      if (writing) {
        this.words.value = "";
        this.stopWriting();
      }
      if (verdict) location.assign("/");
    } catch (e) {
      const why = `The note wasn't sent. ${e instanceof Error ? e.message : String(e)}`;
      if (this.writing) this.wrong(why);
      else this.hooks.tell(why);
    } finally { this.sending = this.send.disabled = this.words.readOnly = false; }
  }

  private wrong(text: string) {
    this.failed.textContent = text;
    this.failed.hidden = false;
  }

  private async putAway(note: Note) {
    try { await post(`/notes/${note.id}/done`, this.token); }
    catch (e) { this.hooks.tell(`The answer couldn't be put away. ${e instanceof Error ? e.message : String(e)}`); }
  }

  private async lookAt(note: Note, pressed: HTMLButtonElement) {
    const label = pressed.textContent, mine = ++this.looking;
    pressed.disabled = true;
    pressed.textContent = "Playing both…";
    try {
      const { picture, text } = await (await post(`/notes/${note.id}/look`, this.token)).json() as { picture: string; text: string };
      if (mine !== this.looking) return;
      this.picture.src = picture;
      this.pictureText.textContent = text.split("\n").filter((line) => !line.startsWith("wrote ")).join("\n");
      this.hooks.opened();
      this.look.showModal();
    } catch (e) { this.hooks.tell(`The two builds couldn't be compared. ${e instanceof Error ? e.message : String(e)}`); }
    finally {
      pressed.disabled = false;
      pressed.textContent = label;
    }
  }

  private status(note: Note): string {
    if (note.state === "seen") return "Your agent has it.";
    return this.talk.listening ? "Sent." : "Saved, but no agent is waiting for notes. Tell yours to run mj notes wait.";
  }

  private entry(note: Note): HTMLElement {
    const { answer } = note, said = note.verdict === "none" ? "None of these" : note.verdict === "pick" ? "I picked one" : "";
    const words = [said, note.text].filter(Boolean).join(". ") || "(you pointed at the watch)";
    return h("article", {}, h("p", { className: "you", textContent: words }),
      ...(answer ? [
        h("p", { className: "agent", textContent: answer.text }),
        h("div", { className: "buttons" }, ...(answer.choices.length ? answer.choices.map(({ label }, i) => h("a", { href: `/choice/${note.id}/${i}`, textContent: `Play ${label}` })) : [
          button("Before and after", (b) => void this.lookAt(note, b), "The moment of your note on the old build and the new one"),
          h("a", { href: `/moment/${note.id}`, textContent: "Play this moment", title: "From three seconds before your note, on the new build" }),
          button("Not quite", () => this.write(note.id), "Say what is still wrong"),
        ]), button("Done", () => void this.putAway(note))),
      ] : [h("p", { className: "small", textContent: this.status(note) })]));
  }

  private trying({ note, choice }: Tried): HTMLElement {
    const back = h("a", { href: "/", textContent: "Back to the game" }), answer = this.talk.notes.find((n) => n.id === note)?.answer;
    return h("article", {}, h("p", { className: "agent", textContent: answer?.text ?? "" }), ...(choice === undefined ? [h("div", { className: "buttons" }, button("Not quite", () => this.write(note)), back)] : [
      h("div", { className: "buttons" }, ...(answer?.choices ?? []).map(({ label }, i) => {
        const link = h("a", { href: `/choice/${note}/${i}`, textContent: label });
        if (i === choice) link.ariaCurrent = "true";
        return link;
      })),
      h("div", { className: "buttons" }, button("Pick this one", () => void this.say("pick")), button("None of these", () => void this.say("none")), back)]));
  }

  private draw() {
    const { notes } = this.talk, { tried, writing } = this, shown = notes.filter((n) => !n.done || n.id === writing?.follows).reverse();
    const working = this.heldBuild && !writing;
    this.log.replaceChildren(...(tried ? [this.trying(tried)] : shown.map((n) => this.entry(n))),
      ...(this.heldBuild ? [h("p", { className: "small", textContent: writing ? "A new build is ready. It loads when you have sent this." : "There is a newer build. It loads when your agent says it's done." })] : []),
      ...(working ? [h("div", { className: "buttons" }, button("Load it now", () => location.reload()))] : []));
    this.form.hidden = !writing;
    this.root.hidden = !writing && !tried && !shown.length;
  }
}
