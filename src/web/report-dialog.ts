import { download, fileName } from "./capture.ts";
import { button, h } from "./debug/dom.ts";
import { type ReportOf, reportZip } from "./debug/report.ts";
import { tooLong, validateTape } from "./tape.ts";

const HOLDS = "It holds this app, everything you pressed or typed, what the app saved, what the web answered it, any place or reading you set, your time zone and which browser you use.";

export async function saveReport(of: ReportOf, packed: Uint8Array, screens: HTMLCanvasElement[]): Promise<string> {
  const name = fileName(`${of.info.title} report`, "zip"), { tape, end } = of;
  if (tooLong(tape, end)) throw new Error("The app has been open too long to play again. Restart it, then make the problem happen again.");
  validateTape(tape, end, name);
  const pngs = await Promise.all(screens.map(async (screen) => {
    const png = await new Promise<Blob | null>((done) => screen.toBlob(done, "image/png"));
    return new Uint8Array(await (png ?? new Blob()).arrayBuffer());
  }));
  download(new File([Uint8Array.from(reportZip(of, name, packed, pngs))], name, { type: "application/zip" }));
  return name;
}

export interface ReportHooks {
  opened(): void;
  save(wrong: string): Promise<string>;
  tell(text: string): void;
}

export class ReportDialog {
  private wrong = h("textarea", { placeholder: "What went wrong? For example: I pressed Start and it froze", rows: 4, maxLength: 4000, ariaLabel: "What went wrong?" });
  private failed = h("p", { className: "wrong", hidden: true });
  readonly root = h("dialog", { id: "report", ariaLabel: "Report a problem" },
    h("h2", { textContent: "Report a problem" }),
    h("p", { textContent: "The watch waits while you write. Then this saves a file for you to send to whoever made the app, and they can watch what you did." }),
    this.wrong,
    h("p", { className: "small", textContent: `${HOLDS} Nothing is sent until you send the file yourself.` }),
    this.failed,
    h("div", {}, button("Cancel", () => this.root.close()), button("Save the report", () => void this.save())));

  constructor(private hooks: ReportHooks) {}

  get isOpen() { return this.root.open; }

  open() {
    this.hooks.opened();
    this.failed.hidden = true;
    this.root.showModal();
    this.wrong.focus();
  }

  private async save() {
    try {
      const name = await this.hooks.save(this.wrong.value);
      this.wrong.value = "";
      this.root.close();
      this.hooks.tell(`Saved ${name}. Send it to whoever made the app.`);
    } catch (e) {
      this.failed.textContent = `The report couldn't be saved. ${e instanceof Error ? e.message : String(e)}`;
      this.failed.hidden = false;
    }
  }
}
