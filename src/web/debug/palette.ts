import type { Argb } from "../../gfx/canvas.ts";
import type { BitmapNat } from "../../toybox/graphics.ts";
import { button, css, h, paintPixels } from "./dom.ts";
import { hex } from "./recorder.ts";

const GOLDEN_ANGLE = 137.508;
const NOT_IN_PALETTE = -1;
const DIM = 0x26;
const MARKED: Argb = 0xffffe14d;

export function pixelNumbers(nat: BitmapNat): Int16Array {
  const { px, version } = nat.canvas;
  if (nat.indices && nat.indicesVersion === version) return Int16Array.from(nat.indices);
  const first = new Map<Argb, number>();
  nat.palette!.forEach((c, i) => { if (!first.has(c)) first.set(c, i); });
  return Int16Array.from(px, (c) => first.get(c) ?? NOT_IN_PALETTE);
}

export function markOnly(px: Uint32Array, numbers: Int16Array, number: number): Uint32Array {
  return px.map((c, i) => (c >>> 24 === 0 ? c : numbers[i] === number ? MARKED : ((DIM << 24) | (c & 0xffffff)) >>> 0));
}

function signalColour(number: number): Argb {
  const hueOf = (number * GOLDEN_ANGLE) % 360, light = 0.42 + (number % 3) * 0.13, a = 0.75 * Math.min(light, 1 - light);
  const channel = (n: number) => { const k = (n + hueOf / 30) % 12; return Math.round(255 * (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return ((255 << 24) | (channel(0) << 16) | (channel(8) << 8) | channel(4)) >>> 0;
}

export class PaletteView {
  readonly picture = h("canvas");
  readonly body: HTMLElement;
  private swatches: HTMLElement[];
  private says = h("p", { className: "says" });
  private numbers: Int16Array;
  private counts = new Map<number, number>();
  private version = -1;
  private pointed: number | null = null;
  private asNumbers = false;

  constructor(private nat: BitmapNat) {
    this.numbers = pixelNumbers(nat);
    this.swatches = nat.palette!.slice(0, 256).map((_, i) => {
      const swatch = h("i");
      swatch.addEventListener("pointerenter", () => this.point(i));
      return swatch;
    });
    const grid = h("div", { className: "palette" }, ...this.swatches);
    grid.addEventListener("pointerleave", () => this.point(null));
    const numbers = button("Show the stored numbers", (b) => { this.asNumbers = !this.asNumbers; b.ariaPressed = String(this.asNumbers); this.paint(); }, "Give each number its own bright colour, to see which pixels change together");
    numbers.ariaPressed = "false";
    this.body = h("div", { className: "numbered" }, this.says, grid, numbers);
    this.body.addEventListener("click", (e) => e.stopPropagation());
    this.picture.addEventListener("pointermove", (e) => {
      const { w, h: rows } = nat.canvas, box = this.picture.getBoundingClientRect();
      const x = Math.floor(((e.clientX - box.x) / box.width) * w), y = Math.floor(((e.clientY - box.y) / box.height) * rows);
      if (x >= 0 && y >= 0 && x < w && y < rows) this.point(this.numbers[y * w + x]!);
    });
    this.picture.addEventListener("pointerleave", () => this.point(null));
    this.refresh();
  }

  refresh() {
    const { nat } = this;
    if (nat.canvas.version === this.version) return;
    this.version = nat.canvas.version;
    this.numbers = pixelNumbers(nat);
    this.counts.clear();
    for (const n of this.numbers) this.counts.set(n, (this.counts.get(n) ?? 0) + 1);
    this.paint();
  }

  private point(number: number | null) {
    if (number === this.pointed) return;
    this.pointed = number;
    this.paint();
  }

  private paint() {
    const { canvas, palette } = this.nat, colours = this.asNumbers ? palette!.map((c, i) => (c >>> 24 ? signalColour(i) : c)) : palette!;
    const px = this.asNumbers ? Uint32Array.from(this.numbers, (n, i) => colours[n] ?? canvas.px[i]!) : canvas.px;
    const { pointed } = this;
    paintPixels(this.picture, { px: pointed === null ? px : markOnly(px, this.numbers, pointed), w: canvas.w, h: canvas.h });
    this.swatches.forEach((s, i) => { s.style.background = css(colours[i]!); s.classList.toggle("on", i === pointed); });
    const count = this.counts.get(pointed ?? NOT_IN_PALETTE) ?? 0;
    this.says.textContent = pointed === null ? `Each pixel is a number, and the palette gives each number its colour. ${this.counts.size} numbers in use.`
      : pointed === NOT_IN_PALETTE ? "Not one of the palette's colours" : `Number ${pointed} is ${hex(palette![pointed]!)}, in ${count.toLocaleString("en")} pixel${count === 1 ? "" : "s"}`;
  }
}
