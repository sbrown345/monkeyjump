import type { AgentTool } from "./agent.ts";
import { defaultExport } from "./debug/app-tabs.ts";
import { button, h } from "./debug/dom.ts";
import { recall, remember } from "./remember.ts";

const WIDE_PAGE = "(min-width: 900px)";
const LEAST_PX = 340, WATCH_NEEDS_PX = 380;

export interface CompanionWatch {
  name: string;
  width: number;
  height: number;
  round: boolean;
  // Sends a message as a phone app does. A closed watch app is opened first, or its background service gets the message if it asked for that.
  send(message: unknown): void;
  // Lets the watch run on, also while an agent plays it and its clock stands still.
  run(ms: number): Promise<void>;
  // On a small screen, puts the watch in front.
  lookAtWatch(): void;
  saved(): unknown;
  save(value: unknown): void;
}

interface Opened { receive(message: unknown): void; tools?: AgentTool[] }
interface CompanionApp { name: string; open(root: HTMLElement, watch: CompanionWatch): Opened }

export async function readCompanion(source: string): Promise<CompanionApp> {
  const app = await defaultExport(source, "companion.js") as Partial<CompanionApp> | undefined;
  if (typeof app?.name !== "string" || typeof app.open !== "function") throw new Error("the companion has to export { name, open(root, watch) } as its default");
  return app as CompanionApp;
}

export class CompanionPanel {
  readonly tools: AgentTool[];
  private root: HTMLElement;
  private opened: Opened;
  private wide = matchMedia(WIDE_PAGE);
  private shown: boolean;

  constructor(app: CompanionApp, watch: Omit<CompanionWatch, "saved" | "save" | "lookAtWatch">, private opening: () => void, private storageKey: string, private toggle: HTMLButtonElement) {
    const inside = h("div", { className: "app" }), edge = h("div", { className: "edge", title: "Drag to make this wider or narrower" });
    const host = h("div", { className: "host" });
    host.attachShadow({ mode: "open" }).append(inside);
    this.root = h("aside", { id: "companion", ariaLabel: app.name }, host, edge, button("Back to the watch", () => this.show(false)));
    document.body.append(this.root);
    this.opened = app.open(inside, {
      ...watch,
      lookAtWatch: () => { if (!this.wide.matches) this.show(false); },
      saved: () => recall(`${storageKey}:companion`, (text) => JSON.parse(text) as unknown, null),
      save: (value) => { remember(`${storageKey}:companion`, () => JSON.stringify(value)); },
    });
    this.tools = this.opened.tools ?? [];
    toggle.hidden = false;
    toggle.querySelector("span")!.textContent = app.name;
    toggle.ariaLabel = toggle.title = app.name;
    toggle.addEventListener("click", () => this.show(!this.shown));
    this.shown = this.wide.matches;
    this.wide.addEventListener("change", () => this.show(this.wide.matches));
    edge.addEventListener("pointerdown", (e) => {
      edge.setPointerCapture(e.pointerId);
      const move = ({ clientX }: PointerEvent) => { this.width = clientX; };
      edge.addEventListener("pointermove", move);
      edge.addEventListener("lostpointercapture", () => edge.removeEventListener("pointermove", move), { once: true });
    });
    this.width = recall(`${storageKey}:companion-width`, Number, 0) || innerWidth * 0.46;
    addEventListener("resize", () => { this.width = this.px; });
    this.show(this.shown);
  }

  receive(message: unknown) { this.opened.receive(message); }

  private px = 0;
  private set width(px: number) {
    this.px = Math.round(Math.max(LEAST_PX, Math.min(innerWidth - WATCH_NEEDS_PX, px)));
    document.documentElement.style.setProperty("--companion", `${this.px}px`);
    remember(`${this.storageKey}:companion-width`, () => String(this.px));
  }

  show(on: boolean) {
    if (on) this.opening();
    this.shown = on;
    document.documentElement.classList.toggle("with-companion", on);
    this.root.inert = !on;
    this.toggle.ariaPressed = String(on);
  }
}
