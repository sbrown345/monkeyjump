import type { Canvas } from "../../gfx/canvas.ts";
import type { Simulator } from "../../sim/sim.ts";
import type { HeldBitmap } from "./bitmaps.ts";
import { button, h, hue, kb, paintPixels } from "./dom.ts";
import { HeapView } from "./heap.ts";
import { PaletteView } from "./palette.ts";
import type { Changed } from "./objects.ts";
import type { Shot } from "./recorder.ts";

interface Tile {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  version: number;
  bitmap: HeldBitmap;
}

const poolText = (bytes: number, pool: number | undefined) => `${kb(bytes)}${pool ? ` of ${kb(pool)}` : ""}`;

export class MemoryTab {
  private heap: HeapView;
  private wall = h("div");
  private meter = h("div", { className: "meter" });
  private head = h("div", { className: "sum" });
  private big = h("div", { className: "big", hidden: true });
  readonly body: HTMLElement;
  private tiles = new Map<Canvas, Tile>();
  private shape = "";
  private palette: PaletteView | null = null;

  constructor(private sim: () => Simulator, private held: () => Map<Canvas, HeldBitmap>, private buildOf: (canvas: Canvas) => (() => void) | null, changed: Changed) {
    this.heap = new HeapView(sim, changed);
    this.body = h("div", { className: "memory" }, h("div", {}, this.heap.head, this.head, this.meter), h("div", { className: "wall" }, this.heap.body, this.wall), this.big);
    this.big.addEventListener("click", () => { this.big.hidden = true; this.palette = null; });
  }

  show(shot: Shot | null) {
    this.palette?.refresh();
    this.heap.show(this.sim());
    const held = this.held(), { leakedPool, profile: { graphicsPool: pool } } = this.sim();
    const groups = new Map<string, HeldBitmap[]>();
    for (const b of held.values()) groups.set(b.holder, [...(groups.get(b.holder) ?? []), b]);
    const size = (list: HeldBitmap[]) => list.reduce((t, b) => t + b.bytes, 0);
    const sorted = [...groups].sort((a, b) => size(b[1]) - size(a[1]));
    const total = size([...held.values()]);
    const shape = sorted.map(([name, list]) => `${name}${list.length}`).join() + held.size;
    if (shape !== this.shape || [...held.keys()].some((canvas) => !this.tiles.has(canvas))) {
      this.shape = shape;
      const old = this.tiles;
      this.tiles = new Map();
      this.wall.replaceChildren(...sorted.map(([name, list]) => h("section", {},
        h("h3", {}, h("i", { style: { background: `hsl(${hue(name)} 70% 60%)` } }), name, h("small", { textContent: `${list.length > 1 ? `${list.length} pictures, ` : ""}${kb(size(list))}` })),
        h("div", { className: "tiles" }, ...list.map((b) => this.tile(b, old))))));
      this.meter.replaceChildren(...sorted.map(([name, list]) => h("i", { title: `${name}: ${kb(size(list))}`, style: { width: `${(size(list) / Math.max(total, pool ?? total)) * 100}%`, background: `hsl(${hue(name)} 70% 60%)` } })));
    }
    const used = new Set(shot ? [shot.screen, ...shot.buffers].flatMap((p) => p.draws.map((d) => d.source?.canvas)) : []);
    const built = new Set(shot?.buffers.filter((b) => b.draws.length).map((b) => b.canvas));
    let lit = 0;
    for (const [canvas, t] of this.tiles) {
      if (used.has(canvas)) lit++;
      t.root.classList.toggle("used", used.has(canvas));
      t.root.classList.toggle("built", built.has(canvas));
      t.root.classList.toggle("swapped", !!shot?.repainted.has(canvas));
      if (t.version !== canvas.version) { t.version = canvas.version; paintPixels(t.canvas, canvas); }
    }
    this.head.replaceChildren(h("b", { textContent: `${held.size} pictures and buffers, ${poolText(total, pool)} of graphics memory.` }), leakedPool ? ` Leaked buffers take ${kb(leakedPool)} more.` : "", ` This frame used ${lit}. `,
      h("span", { className: "key used" }, "used now"), h("span", { className: "key swapped" }, "palette swapped"), h("span", { className: "key built" }, "drawn into"));
  }

  private tile(bitmap: HeldBitmap, old: Map<Canvas, Tile>): HTMLElement {
    const { canvas } = bitmap.nat, kept = old.get(canvas);
    if (kept) { this.tiles.set(canvas, { ...kept, bitmap }); return kept.root; }
    const picture = h("canvas"), fit = Math.min(1, 150 / Math.max(canvas.w, canvas.h));
    paintPixels(picture, canvas);
    Object.assign(picture.style, { width: `${canvas.w * fit}px`, height: `${canvas.h * fit}px` });
    const root = h("div", { className: "tile", title: `${bitmap.holder}${bitmap.at}\n${canvas.w}×${canvas.h}, ${kb(bitmap.bytes)}` }, picture);
    root.addEventListener("click", () => this.enlarge(this.tiles.get(canvas)!.bitmap));
    this.tiles.set(canvas, { root, canvas: picture, version: canvas.version, bitmap });
    return root;
  }

  private enlarge({ nat, holder, at, bytes }: HeldBitmap) {
    const { canvas } = nat, build = this.buildOf(canvas);
    this.palette = nat.palette ? new PaletteView(nat) : null;
    const picture = this.palette?.picture ?? h("canvas");
    if (!this.palette) paintPixels(picture, canvas);
    const fit = Math.min(12, (innerWidth * 0.8) / canvas.w, (innerHeight * (this.palette ? 0.5 : 0.65)) / canvas.h);
    Object.assign(picture.style, { width: `${canvas.w * fit}px`, height: `${canvas.h * fit}px` });
    this.big.replaceChildren(picture, h("h3", { textContent: `${holder}${at}` }),
      h("p", { textContent: `${canvas.w}×${canvas.h}, ${kb(bytes)}, ${nat.kind === "buffered" ? "a buffer the app made" : "a picture from its resources"}${nat.paletted ? `, ${nat.palette ? `${nat.palette.length}-colour palette` : "with a palette"}` : ""}` }),
      this.palette?.body ?? "",
      build ? button("See how it was built this frame", build) : "");
    this.big.hidden = false;
  }
}
