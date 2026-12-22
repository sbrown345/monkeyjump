import { h } from "./debug/dom.ts";
import type { Lean } from "./motion.ts";

const LAYERS = 7;
const REPAINT_MS = 120;

export class TiltView {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private face: HTMLCanvasElement;
  private paintedAt = 0;

  constructor(size: number, round: boolean, shape: number, drag: { turn(by: Lean): void; end(): void }) {
    const width = size * 0.74 * Math.min(1, shape), height = width / shape, radius = round ? "50%" : "14%", lift = size * 0.018;
    const plate = (at: number, background: string) => h("i", { style: { position: "absolute", inset: `${-size * 0.045}px`, borderRadius: radius, background, transform: `translateZ(${at}px)` } });
    this.face = h("canvas", { width: Math.round(width * 2), height: Math.round(height * 2), style: { position: "absolute", inset: "0", width: "100%", height: "100%", borderRadius: radius, background: "#000", transform: `translateZ(${(LAYERS * lift) / 2 + 0.5}px)`, pointerEvents: "none" } });
    this.body = h("div", { style: { position: "relative", width: `${width}px`, height: `${height}px`, transformStyle: "preserve-3d" } },
      ...Array.from({ length: LAYERS }, (_, i) => plate((i - LAYERS / 2 + 1) * lift, i === LAYERS - 1 ? "#6a717b" : i ? "#3a3f46" : "#22252a")), this.face);
    this.root = h("div", { className: "tilt-view", title: "Drag to tilt the watch. Double-click to lay it flat", style: { width: `${size}px`, height: `${size}px`, display: "grid", placeItems: "center", perspective: `${size * 3.2}px`, cursor: "grab", touchAction: "none" } }, this.body);
    let last: [number, number] | null = null;
    const { root } = this;
    root.addEventListener("pointerdown", (e) => { root.setPointerCapture(e.pointerId); last = [e.clientX, e.clientY]; });
    root.addEventListener("pointermove", (e) => {
      if (!last) return;
      const perPixel = 110 / size;
      drag.turn({ roll: (e.clientX - last[0]) * perPixel, pitch: (e.clientY - last[1]) * perPixel });
      last = [e.clientX, e.clientY];
    });
    for (const type of ["pointerup", "pointercancel"]) root.addEventListener(type, () => { last = null; drag.end(); });
  }

  show({ pitch, roll }: Lean, screen: HTMLCanvasElement, now = performance.now()) {
    const transform = `rotateX(${-pitch}deg) rotateY(${roll}deg)`;
    if (this.body.style.transform !== transform) this.body.style.transform = transform;
    if (now - this.paintedAt < REPAINT_MS) return;
    this.paintedAt = now;
    this.face.getContext("2d")!.drawImage(screen, 0, 0, this.face.width, this.face.height);
  }
}
