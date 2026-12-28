import { strFromU8 } from "fflate";
import { unzipWithin } from "../bundle.ts";
import { type Entry, type Moment, tell, type Told, validateTape } from "../tape.ts";
import { button, h } from "./dom.ts";
import type { Builds } from "../builds.ts";
import type { SavedTape } from "./report.ts";

const THUMB_PX = 72;
const MOST_THUMBS = 160;
const SHOWN_INPUTS = 400;
const COPIED_MS = 1500;

export interface HistoryHooks {
  tape(): Entry[];
  before(): { tape: Entry[]; end: Moment } | null;
  now(): Moment;
  packed: Uint8Array;
  hasSource: boolean;
  isExact(): boolean;
  screen(): HTMLCanvasElement;
  goTo(tape: Entry[], end: Moment, stopAtFrame?: number): Promise<void>;
  builds: Builds | null;
  freeze(): void;
  keepLater(): void;
  forgetLater(): void;
  save(wrong: string): Promise<void>;
  text(wrong: string): string;
}

interface Recording { tape: Entry[]; end: Moment }
interface Thumb { at: Moment; root: HTMLElement }

// The player's inputs are always being kept. This tab shows them and goes back to any moment by playing them again.
export class HistoryTab {
  readonly body: HTMLElement;
  private wrong = h("textarea", { placeholder: "What went wrong? For example: the shield flickers when I turn left", rows: 2 });
  private strip = h("div", { className: "strip" });
  private list = h("div", { className: "inputs" });
  private earlier = button("The launch before", () => void this.launchBefore(), "What was played before the app last started again, such as a run that crashed");
  private sum = h("span", { className: "sum" });
  private thumbs: Thumb[] = [];
  private everyNth = 1;
  private marks = 0;
  private whole: Recording | null = null;
  private listed: Entry[] | null = null;
  private listedLength = 0;
  private cut = 0;
  private stoppedUs = 0;
  private told: Told[] = [];
  private toldOf: Entry[] | null = null;
  private toldLength = 0;
  private going = false;

  constructor(private hooks: HistoryHooks) {
    const file = h("input", { type: "file", accept: ".zip", hidden: true });
    file.addEventListener("change", () => { const [zip] = file.files ?? []; if (zip) void this.openZip(zip); file.value = ""; });
    this.body = h("div", { className: "recording" },
      h("div", { className: "report" },
        this.wrong,
        h("div", { className: "tools" },
          button("Save a report", () => void this.exact().then(() => hooks.save(this.wrong.value)), "A zip with the recording, the app, a picture and the frame's draw calls. Give it to an agent, or open it here"),
          button("Copy for an agent", (b) => void this.copy(b), "The report's text, to paste into a chat"),
          button("Open a report", () => file.click()), file),
        h("p", { className: "hint", textContent: `To show an agent a glitch, pause on it, point at it with the arrow button at the top left, then save or copy a report. A report holds the app${hooks.hasSource ? ", its source" : ""} and everything it saved.` })),
      h("div", { className: "tools" }, button("Back a frame", () => void this.back(), "Goes back to the frame before"), this.earlier, this.sum),
      this.strip, this.list);
  }

  marked() {
    this.trim();
    if (this.marks++ % this.everyNth) return;
    const { hooks } = this, screen = hooks.screen(), picture = h("canvas", { width: THUMB_PX, height: Math.round((THUMB_PX * screen.height) / screen.width) }), at = hooks.now();
    picture.getContext("2d")!.drawImage(screen, 0, 0, picture.width, picture.height);
    const root = h("button", { title: `Go back to ${(at.clockUs / 1e6).toFixed(1)} s` }, picture, h("small", { textContent: `${(at.clockUs / 1e6).toFixed(1)} s` }));
    root.addEventListener("click", () => { root.blur(); void this.goTo(at); });
    const end = this.strip.scrollLeft + this.strip.clientWidth > this.strip.scrollWidth - THUMB_PX;
    this.thumbs.push({ at, root });
    this.strip.append(root);
    if (this.thumbs.length > MOST_THUMBS) {
      this.everyNth *= 2;
      for (const thumb of this.thumbs) if (this.thumbs.indexOf(thumb) % 2) thumb.root.remove();
      this.thumbs = this.thumbs.filter((_, i) => i % 2 === 0);
    }
    if (end) this.strip.scrollLeft = this.strip.scrollWidth;
  }

  // A launch, or playing on from an earlier moment, leaves the pictures after it out of date.
  private trim() {
    if (this.whole && !this.playedOn) return;
    this.whole = null;
    this.hooks.forgetLater();
    const { clockUs } = this.hooks.now(), late = this.thumbs.filter((thumb) => thumb.at.clockUs > clockUs);
    if (!late.length) return;
    for (const { root } of late) root.remove();
    this.thumbs = this.thumbs.filter((thumb) => !late.includes(thumb));
    if (!this.thumbs.length) this.everyNth = 1;
  }

  // Playing it again up to now lets DevTools watch the frame on the screen being drawn.
  async exact() {
    this.hooks.freeze();
    if (!this.hooks.isExact()) await this.goTo(this.hooks.now());
  }

  busy(far: number) { this.sum.textContent = `Playing it again… ${Math.round(far * 100)}%`; }

  show() {
    this.trim();
    const { tape } = this.recording, now = this.hooks.now();
    this.sum.textContent = `${(now.clockUs / 1e6).toFixed(1)} s and frame ${now.frame}. Click a picture or an input to go back to it.`;
    this.earlier.hidden = !this.hooks.before();
    for (const { at, root } of this.thumbs) root.classList.toggle("later", at.clockUs > now.clockUs);
    if (tape === this.listed && tape.length === this.listedLength) return;
    this.listed = tape;
    this.listedLength = tape.length;
    const told = this.inputs(), low = this.list.scrollTop + this.list.clientHeight > this.list.scrollHeight - 30;
    this.list.replaceChildren(...told.slice(-SHOWN_INPUTS).map((t) => this.row(t)));
    if (low) this.list.scrollTop = this.list.scrollHeight;
  }

  toNow() {
    this.show();
    this.thumbs.findLast((thumb) => !thumb.root.classList.contains("later"))?.root.scrollIntoView({ block: "nearest", inline: "end" });
    this.list.scrollTop = this.list.scrollHeight;
  }

  private row({ atMs, seat, what, moment }: Told) {
    const row = h("button", {}, h("small", { textContent: `${(atMs / 1000).toFixed(2)} s` }), h("span", { textContent: seat ? `watch 2: ${what}` : what }));
    row.addEventListener("click", () => { row.blur(); void this.goTo(moment); });
    return row;
  }

  private get playedOn() { return !this.going && (this.hooks.tape().length !== this.cut || this.hooks.now().clockUs > this.stoppedUs); }

  private get recording(): Recording { return this.whole && !this.playedOn ? this.whole : { tape: this.hooks.tape(), end: this.hooks.now() }; }

  inputs(): Told[] {
    const { tape } = this.recording;
    if (tape !== this.toldOf || tape.length !== this.toldLength) { this.told = tell(tape); this.toldOf = tape; this.toldLength = tape.length; }
    return this.told;
  }

  private goTo(at: Moment) { return this.go({ tape: this.recording.tape.slice(0, at.entries), end: at }); }

  async toFrame(frame: number) {
    await this.go(this.recording, frame);
  }

  async back(frames = 1) {
    const { frame } = this.hooks.now();
    if (frame > frames) await this.toFrame(frame - frames);
  }

  private async launchBefore() {
    const before = this.hooks.before();
    if (!before) return;
    await this.open(before);
  }

  private async open(recording: Recording) {
    this.hooks.forgetLater();
    await this.go(recording, undefined, true);
  }

  private async go({ tape, end }: Recording, stopAtFrame?: number, another = false) {
    if (this.going) return;
    const from = another ? { tape, end } : this.recording, whole = { ...from, tape: from.tape.slice() };
    this.going = true;
    if (!another) this.hooks.keepLater();
    try { await this.hooks.goTo(tape, end, stopAtFrame); } finally { this.going = false; }
    this.whole = whole;
    this.cut = this.hooks.tape().length;
    this.stoppedUs = this.hooks.now().clockUs;
    this.show();
  }

  private async openZip(zip: File) {
    try {
      const files = unzipWithin(new Uint8Array(await zip.arrayBuffer())), saved = JSON.parse(strFromU8(files["tape.json"] ?? new Uint8Array())) as SavedTape;
      const app = files["app.zip"]!, mine = this.hooks.packed;
      if (!app || app.length !== mine.length || app.some((b, i) => b !== mine[i])) throw new Error("it is from another build of the app. Use `mj replay` for it");
      validateTape(saved.tape, saved.end, zip.name);
      if (saved.mj > 1 && !this.hooks.builds) throw new Error("it changes builds on the way, which only a page of mj serve can play. Use `mj replay` for it");
      await this.open({ ...saved, tape: this.hooks.builds?.takeIn(files, saved) ?? saved.tape });
    } catch (e) {
      this.sum.textContent = `Can't open ${zip.name}: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  private async copy(b: HTMLButtonElement) {
    const was = b.textContent;
    try {
      // A page on plain http has no navigator.clipboard.
      // The browser allows this only right after a click, so it gets a promise while the frame is played again.
      const text = this.exact().then(() => new Blob([this.hooks.text(this.wrong.value)], { type: "text/plain" }));
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": text })]);
      b.textContent = "Copied";
    } catch {
      b.textContent = "The browser refused";
    }
    setTimeout(() => { b.textContent = was; }, COPIED_MS);
  }
}
