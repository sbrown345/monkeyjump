import type { Canvas } from "../../gfx/canvas.ts";
import type { Simulator } from "../../sim/sim.ts";
import type { BuildConstants } from "../constants.ts";
import { button, h, onPanAndPinch, paintPixels, type Spot } from "./dom.ts";
import { type LiveApp, liveApp } from "./live-app.ts";

export interface AppTab {
  name: string;
  size(app: LiveApp): [width: number, height: number] | null;
  draw(ctx: CanvasRenderingContext2D, app: LiveApp, px: number): void;
  buttons?(app: LiveApp): TabButton[];
}

// `run` is a line for the console, so what it does is recorded and replayed like one typed there.
export interface TabButton { name: string; run: string; on?: boolean }

const MARGIN_PX = 12;
const ROOMY_STAGE_PX = [780, 700] as const;
const MOST_ZOOM = 400;
const EXAMPLE = '[{ name: "Map", size: (app) => [32, 32], draw(ctx, app, px) { … } }]';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function defaultExport(source: string, name: string): Promise<unknown> {
  return (await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(`${source}\n//# sourceURL=${name}`)}`) as { default?: unknown }).default;
}

export async function readAppTabs(source: string): Promise<AppTab[]> {
  const tabs = await defaultExport(source, "devtools.js") as Partial<AppTab>[] | undefined;
  if (!Array.isArray(tabs)) throw new Error(`it has to export a list of tabs: export default ${EXAMPLE}`);
  const names = new Set<string>();
  for (const { name, size, draw, buttons } of tabs) {
    if (typeof name !== "string" || !name.trim() || typeof size !== "function" || typeof draw !== "function") throw new Error(`each tab needs a name, a size() and a draw(), as in ${EXAMPLE}`);
    if (buttons !== undefined && typeof buttons !== "function") throw new Error(`${name}: buttons has to be a function that returns [{ name, run }]`);
    if (names.has(name)) throw new Error(`two tabs are called ${name}`);
    names.add(name);
  }
  return tabs as AppTab[];
}

export async function openAppTabs(source: string): Promise<AppTab[]> {
  try {
    return await readAppTabs(source);
  } catch (e) {
    const wrong = new Error(`devtools.js can't be used: ${message(e)}`);
    return [{ name: "devtools.js", size() { throw wrong; }, draw() {} }];
  }
}

const fitting = ([w, h]: [number, number], wide: number, tall: number) => Math.max(0.001, Math.min((wide - 2 * MARGIN_PX) / w, (tall - 2 * MARGIN_PX) / h));

export const pixelSize = (size: [number, number], zoom: number) => 1 / Math.max(zoom, fitting(size, ...ROOMY_STAGE_PX));

const pictures = new WeakMap<Canvas, { version: number; image: HTMLCanvasElement }>();
function pictureOf(from: Canvas): HTMLCanvasElement {
  const kept = pictures.get(from);
  if (kept?.version === from.version) return kept.image;
  const image = kept?.image ?? h("canvas");
  paintPixels(image, from);
  pictures.set(from, { version: from.version, image });
  return image;
}

interface Camera { zoom: number; x: number; y: number }

export class AppTabView {
  readonly body: HTMLElement;
  private canvas = h("canvas");
  private wrong = h("p", { className: "hint" });
  private at = h("small");
  private row = h("div", { className: "run", hidden: true });
  private made = "";
  private stage = h("div", { className: "stage" }, this.canvas, this.wrong);
  private camera: Camera | null = null;
  private shown: Camera = { zoom: 1, x: 0, y: 0 };
  private drawn: { sim: Simulator; frame: number } | null = null;

  constructor(private tab: AppTab, private sim: () => Simulator, private constants?: BuildConstants, private evaluate?: (source: string) => unknown) {
    const { stage } = this;
    this.body = h("div", { className: "app-tab" }, this.row, stage, h("div", { className: "foot" }, button("Fit", () => { this.camera = null; this.draw(); }, "Show all of it again"), this.at));
    onPanAndPinch(stage, (at, zoom, slide) => this.move(at, 1 / zoom, slide), () => {});
    stage.addEventListener("wheel", (e) => { e.preventDefault(); this.move({ x: e.offsetX, y: e.offsetY }, Math.exp(-e.deltaY * 0.0015), { x: 0, y: 0 }); }, { passive: false });
    stage.addEventListener("pointermove", (e) => {
      const { zoom, x, y } = this.shown, digits = zoom > 4 ? 1 : 0;
      this.at.textContent = `x ${((e.offsetX - x) / zoom).toFixed(digits)}  y ${((e.offsetY - y) / zoom).toFixed(digits)}`;
    });
    new ResizeObserver(() => this.draw()).observe(stage);
  }

  frame() {
    const sim = this.sim(), { drawn } = this;
    if (drawn?.sim !== sim || drawn.frame !== sim.frameCount) this.draw();
  }

  draw() {
    const { canvas, stage, tab } = this, { clientWidth: wide, clientHeight: tall } = stage, sharp = devicePixelRatio, sim = this.sim();
    if (!wide || !tall || !sim) return;
    this.drawn = { sim, frame: sim.frameCount };
    canvas.width = wide * sharp;
    canvas.height = tall * sharp;
    this.wrong.textContent = "";
    try {
      const app = liveApp(sim, pictureOf, this.constants), size = tab.size(app);
      this.offer(tab.buttons?.(app) ?? []);
      if (!size) { this.wrong.textContent = "The app has nothing to show here yet."; return; }
      const [w, h] = size;
      if (!(w > 0 && h > 0)) throw new Error(`size() has to return [width, height], both above 0 (got ${JSON.stringify(size)})`);
      const fit = fitting(size, wide, tall);
      this.shown = this.camera ?? { zoom: fit, x: (wide - w * fit) / 2, y: (tall - h * fit) / 2 };
      const { zoom, x, y } = this.shown, ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingEnabled = zoom * sharp < 1;
      ctx.setTransform(zoom * sharp, 0, 0, zoom * sharp, x * sharp, y * sharp);
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      tab.draw(ctx, app, pixelSize(size, zoom));
    } catch (e) {
      this.wrong.textContent = `${tab.name}: ${message(e)}`;
    }
  }

  private offer(all: TabButton[]) {
    const now = JSON.stringify(all);
    if (now === this.made) return;
    this.made = now;
    this.row.hidden = all.length === 0;
    this.row.replaceChildren(...all.map(({ name, run, on }) => {
      const b = button(name, () => this.press(run), run);
      if (on !== undefined) b.ariaPressed = String(on);
      return b;
    }));
  }

  private press(run: string) {
    let wrong = "";
    try { this.evaluate?.(run); } catch (e) { wrong = `${run}: ${message(e)}`; }
    this.draw();
    if (wrong) this.wrong.textContent = wrong;
  }

  private move(at: Spot, by: number, slide: Spot) {
    const was = this.shown, zoom = Math.max(0.001, Math.min(MOST_ZOOM, was.zoom * by)), k = zoom / was.zoom;
    this.camera = { zoom, x: at.x - (at.x + slide.x - was.x) * k, y: at.y - (at.y + slide.y - was.y) * k };
    this.draw();
  }
}
