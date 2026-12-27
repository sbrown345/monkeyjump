import { button, h, hue, iconButton, paintPixels } from "./dom.ts";
import { type Draw, screenAfter, type Shot } from "./recorder.ts";
import { COLORS } from "../theme.ts";

const RENDERING = {
  flash: ["Paint flashing", "Tint everything the frame draws in green"],
  borders: ["Draw borders", "Outline each draw call"],
  overdraw: ["Overdraw", "Show how many times each pixel is painted"],
  fps: ["Frame meter", "Show the frame rate the watch would reach"],
} as const;
type Rendering = keyof typeof RENDERING;

const HEAT = [0, 0, 0x66ff9040, 0x7760c040, 0x9930c0f0, 0xaa2080ff, 0xcc2020ff];

export class Overlay {
  readonly on = new Set<Rendering>();
  picking = false;
  rewind: number | null = null;
  private canvas = h("canvas", { className: "mj-overlay" });
  private tip = h("div", { className: "mj-tip", hidden: true });
  private pill: HTMLElement;
  private lit: { draws: Draw[]; name: string } | null = null;
  private shot: Shot | null = null;
  private resized = new ResizeObserver(() => this.fit());
  private meter: () => { fps: number; us: number[] } = () => ({ fps: 0, us: [] });

  constructor(private screen: HTMLCanvasElement, private round: boolean, hooks: { hover(x: number, y: number): void; pick(x: number, y: number): void; play(): void; next(): void; meter(): { fps: number; us: number[] } }) {
    this.meter = hooks.meter;
    this.canvas.width = screen.width;
    this.canvas.height = screen.height;
    this.pill = h("div", { className: "mj-paused", hidden: true }, "Paused", iconButton("play", "Play (F8)", hooks.play), iconButton("frame", "Next frame (F9)", hooks.next));
    const at = (e: PointerEvent): [number, number] => {
      const box = this.canvas.getBoundingClientRect();
      return [Math.floor(((e.clientX - box.left) / box.width) * this.canvas.width), Math.floor(((e.clientY - box.top) / box.height) * this.canvas.height)];
    };
    this.canvas.addEventListener("pointermove", (e) => hooks.hover(...at(e)));
    // A finger hides what it points at, so it can slide to the right spot before it lifts.
    this.canvas.addEventListener("pointerdown", (e) => { this.canvas.setPointerCapture(e.pointerId); hooks.hover(...at(e)); });
    this.canvas.addEventListener("pointerup", (e) => { if (e.button === 0) hooks.pick(...at(e)); });
    this.canvas.addEventListener("pointerleave", () => { if (this.picking) this.highlight(null); });
    this.follow(screen);
  }

  follow(screen: HTMLCanvasElement) {
    this.resized.unobserve(this.screen);
    this.screen = screen;
    screen.parentElement!.append(this.canvas, this.tip, this.pill);
    this.resized.observe(screen);
  }

  // A glance is a smaller canvas in the middle of the screen.
  private fit() {
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = this.screen, { width, height } = this.canvas;
    const w = (offsetWidth * width) / this.screen.width, tall = (offsetHeight * height) / this.screen.height;
    Object.assign(this.canvas.style, { left: `${offsetLeft + (offsetWidth - w) / 2}px`, top: `${offsetTop + (offsetHeight - tall) / 2}px`, width: `${w}px`, height: `${tall}px`, borderRadius: this.round && width === this.screen.width ? "50%" : "0" });
  }

  pick(on: boolean) {
    this.picking = on;
    this.canvas.classList.toggle("picking", on);
    if (!on) this.highlight(null);
  }

  paused(on: boolean) { this.pill.hidden = !on; }

  show(shot: Shot | null) {
    this.shot = shot;
    const { w, h: tall } = shot?.screen.canvas ?? { w: this.screen.width, h: this.screen.height };
    if (w !== this.canvas.width || tall !== this.canvas.height) {
      Object.assign(this.canvas, { width: w, height: tall });
      this.fit();
    }
    this.draw();
  }

  highlight(draws: Draw[] | null, name = "") {
    this.lit = draws && { draws: draws.filter((d) => d.on === this.shot?.screen.canvas && d.w > 0), name };
    this.draw();
  }

  private draw() {
    const g = this.canvas.getContext("2d")!, { width, height } = this.canvas, { shot, on, lit } = this;
    g.clearRect(0, 0, width, height);
    this.tip.hidden = true;
    if (!shot) return;
    const draws = shot.screen.draws;
    if (this.rewind !== null) paintPixels(this.canvas, { px: screenAfter(shot, this.rewind), w: width, h: height });
    if (on.has("overdraw")) {
      const times = new Uint8Array(width * height), px = new Uint32Array(width * height);
      for (const d of draws) for (let y = 0, s = 0; y < d.h; y++) for (let x = 0; x < d.w; x++, s++) if (d.px[s]) times[(y + d.y) * width + x + d.x]!++;
      for (let i = 0; i < px.length; i++) px[i] = HEAT[Math.min(HEAT.length - 1, times[i]!)]!;
      this.layer(g, px, width, height, 0, 0);
    }
    if (on.has("flash")) { g.fillStyle = "#3ad15a30"; for (const d of draws) g.fillRect(d.x, d.y, d.w, d.h); }
    if (on.has("flash") || on.has("borders")) for (const d of draws) {
      g.strokeStyle = on.has("borders") ? `hsl(${hue(d.fn)} 90% 65%)` : "#3ad15a";
      g.strokeRect(d.x + 0.5, d.y + 0.5, Math.max(1, d.w - 1), Math.max(1, d.h - 1));
    }
    if (on.has("fps")) this.drawMeter(g, width);
    if (lit?.draws.length) this.drawLit(g, lit.draws, lit.name);
  }

  private layer(g: CanvasRenderingContext2D, px: Uint32Array, w: number, hgt: number, x: number, y: number) {
    const image = new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer), w, hgt), c = h("canvas", { width: w, height: hgt });
    c.getContext("2d")!.putImageData(image, 0, 0);
    g.drawImage(c, x, y);
  }

  private drawMeter(g: CanvasRenderingContext2D, width: number) {
    const { fps, us } = this.meter(), w = 120, x = (width - w) / 2, y = 34, most = Math.max(50_000, ...us);
    g.fillStyle = "#000c";
    g.fillRect(x, y, w, 46);
    g.fillStyle = "#8ff0a4";
    g.font = "bold 14px system-ui";
    g.fillText(`${fps.toFixed(1)} fps`, x + 8, y + 17);
    us.slice(-52).forEach((t, i) => { g.fillStyle = t > 33_400 ? "#ff8d6b" : "#8ff0a4"; const tall = (t / most) * 20; g.fillRect(x + 8 + i * 2, y + 42 - tall, 1.5, tall); });
  }

  private drawLit(g: CanvasRenderingContext2D, draws: Draw[], name: string) {
    let x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
    for (const d of draws) { x0 = Math.min(x0, d.x); y0 = Math.min(y0, d.y); x1 = Math.max(x1, d.x + d.w); y1 = Math.max(y1, d.y + d.h); }
    const w = x1 - x0, hgt = y1 - y0, px = new Uint32Array(w * hgt);
    for (const d of draws) for (let y = 0, s = 0; y < d.h; y++) for (let x = 0; x < d.w; x++, s++) if (d.px[s]) px[(y + d.y - y0) * w + x + d.x - x0] = 0xa02ee2a6;
    this.layer(g, px, w, hgt, x0, y0);
    g.strokeStyle = COLORS.slime;
    g.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, hgt - 1);
    const k = this.screen.offsetWidth / this.screen.width;
    this.tip.replaceChildren(h("b", { textContent: name }), ` ${w} × ${hgt} at ${x0}, ${y0}`);
    this.tip.hidden = false;
    Object.assign(this.tip.style, { left: `${this.canvas.offsetLeft + ((x0 + x1) / 2) * k}px`, top: `${this.canvas.offsetTop + (y0 > 40 ? y0 * k - 30 : y1 * k + 6)}px` });
  }
}

export function renderingMenu(overlay: Overlay, changed: () => void): HTMLElement {
  return h("div", { className: "rendering" }, ...(Object.keys(RENDERING) as Rendering[]).map((name) => button(RENDERING[name][0], (b) => {
    if (!overlay.on.delete(name)) overlay.on.add(name);
    b.ariaPressed = String(overlay.on.has(name));
    changed();
  }, RENDERING[name][1])));
}
