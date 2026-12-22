import type { Simulator } from "../../sim/sim.ts";
import { h, hue, ms } from "./dom.ts";
import type { Shot, Span } from "./recorder.ts";

const ROW = 19;
const HISTORY = 160;
const WAITING = "Waiting for the GPU and the screen";
const AFTER_THE_CODE = ["Gpu.afterUpdate", "framePresent"];

export class TimeTab {
  private flame = h("canvas", { className: "flame" });
  private history = h("canvas", { className: "history" });
  private legend = h("div", { className: "sum" });
  private tip = h("div", { className: "sum" });
  private cpu = h("div");
  private gpu = h("div");
  readonly body = h("div", { className: "time" }, h("h3", { textContent: "The last frames" }), this.legend, this.history,
    h("h3", { textContent: "Inside this frame" }), this.tip, h("div", { className: "scroll" }, this.flame), 
    h("div", { className: "tables" }, h("div", {}, h("h3", { textContent: "The processor, by function" }), this.cpu), h("div", {}, h("h3", { textContent: "The GPU, by line of code" }), this.gpu)));
  private shot: Shot | null = null;
  private view = { from: 0, to: 1 };

  constructor(private sim: () => Simulator, openSource: (file: string, line: number) => void) {
    this.flame.addEventListener("click", (e) => {
      const hit = this.at(e), draw = hit?.draws[0], start = hit?.kind === "code" ? this.sim().prg.lines.find((l) => l.pc >= hit.pc) : draw;
      if (start) openSource(start.file, start.line);
    });
    this.flame.addEventListener("pointermove", (e) => this.point(e));
    this.flame.addEventListener("wheel", (e) => {
      e.preventDefault();
      const at = this.view.from + (e.offsetX / this.flame.clientWidth) * (this.view.to - this.view.from), k = Math.exp(e.deltaY * 0.0015);
      this.view = { from: Math.max(0, at - (at - this.view.from) * k), to: Math.min(1, at + (this.view.to - at) * k) };
      this.draw();
    }, { passive: false });
  }

  show(shot: Shot | null) {
    this.showHistory();
    if (!shot || shot === this.shot) return;
    this.shot = shot;
    this.draw();
    const gpu = new Map<string, { us: number; calls: number }>();
    for (const d of shot.screen.draws) {
      const name = `${d.fn}${d.line ? `, line ${d.line}` : ""}: ${d.call}`, t = gpu.get(name) ?? { us: 0, calls: 0 };
      t.us += d.gpuUs;
      t.calls++;
      gpu.set(name, t);
    }
    const self = new Map<string, { us: number; calls: number; kind: Span["kind"] }>();
    // Spans arrive as they end, children first, so each parent can take its children's time off.
    const inside: number[] = [];
    for (const s of shot.spans) {
      const us = s.to - s.from, own = us - (inside[s.depth + 1] ?? 0);
      inside[s.depth + 1] = 0;
      inside[s.depth] = (inside[s.depth] ?? 0) + us;
      const t = self.get(s.name) ?? { us: 0, calls: 0, kind: s.kind };
      t.us += own;
      t.calls++;
      self.set(s.name, t);
    }
    this.rank(this.cpu, [...self].map(([name, t]) => [name, t, this.colour(name, t.kind)]));
    this.rank(this.gpu, [...gpu].map(([name, t]) => [name, t, "#8f9aff"]));
  }

  private rank(table: HTMLElement, rows: [string, { us: number; calls: number }, string][]) {
    const top = rows.sort((a, b) => b[1].us - a[1].us).slice(0, 24), most = Math.max(1, top[0]?.[1].us ?? 1);
    table.replaceChildren(...top.map(([name, t, colour]) => h("div", { className: "spent" }, h("span", { textContent: name }), h("small", { textContent: `${t.calls}×` }), h("small", { textContent: ms(t.us) }),
      h("i", { style: { width: `${(t.us / most) * 100}%`, background: colour } }))));
  }

  private colour(name: string, kind: Span["kind"]) {
    return kind === "code" ? `hsl(${hue(name.split(".")[0]!)} 55% 55%)` : kind === "draw" ? "#ff9a6b" : "#7d8590";
  }

  private showHistory() {
    const c = this.history, frames = this.sim().frames.slice(-HISTORY), w = (c.width = c.clientWidth || 800), hgt = (c.height = 90), g = c.getContext("2d")!;
    const most = Math.max(50_000, ...frames.map((f) => f.us)), each = w / HISTORY;
    frames.forEach((f, i) => {
      let y = hgt;
      const waiting = AFTER_THE_CODE.reduce((t, k) => t + (f.nativeUs[k] ?? 0), 0);
      for (const [us, colour] of [[f.bytecodeUs, "#58a6d6"], [Math.max(0, f.us - f.bytecodeUs - waiting), "#ff9a6b"], [waiting, "#4a525b"]] as const) {
        const tall = (us / most) * hgt;
        g.fillStyle = colour;
        g.fillRect(i * each, y - tall, Math.max(1, each - 1), tall);
        y -= tall;
      }
    });
    g.font = "11px system-ui";
    for (const [us, text] of [[33_333, "30 fps"], [16_667, "60 fps"]] as const) {
      const y = hgt - (us / most) * hgt;
      g.fillStyle = "#ffffff99";
      g.fillRect(0, y, w, 1);
      g.fillStyle = "#15171a";
      g.fillRect(0, y - 7, 40, 14);
      g.fillStyle = "#fff";
      g.fillText(text, 4, y + 4);
    }
    const last = frames.at(-1);
    if (last) this.legend.textContent = `${ms(last.us)} for the newest. Blue is the app's own code, orange is its calls into the watch, grey is waiting for the GPU and the screen.`;
  }

  private draw() {
    const { shot, flame } = this;
    if (!shot) return;
    const depth = Math.max(1, ...shot.spans.map((s) => s.depth + 1)), ratio = devicePixelRatio, wide = flame.clientWidth || 900;
    flame.width = wide * ratio;
    flame.height = depth * ROW * ratio;
    flame.style.height = `${depth * ROW}px`;
    const g = flame.getContext("2d")!;
    g.scale(ratio, ratio);
    g.font = "11px system-ui";
    for (const s of this.blocks()) {
      const [x, w] = this.across(s, wide);
      if (w < 0.3 || x > wide || x + w < 0) continue;
      g.fillStyle = s.name === WAITING ? "#5d6670" : this.colour(s.name, s.kind);
      g.fillRect(x, s.depth * ROW, Math.max(0.5, w - 0.5), ROW - 1);
      if (w < 34) continue;
      g.save();
      g.beginPath();
      g.rect(Math.max(0, x), s.depth * ROW, x < 0 ? w + x : w - 3, ROW);
      g.clip();
      g.fillStyle = "#101214";
      g.fillText(s.name, Math.max(0, x) + 4, s.depth * ROW + 13);
      g.restore();
    }
    this.tip.textContent = `${ms(shot.to - shot.from)} on the watch, about. Point at a block for its time, click it for its code, scroll to zoom.`;
  }

  private blocks(): Span[] {
    const { shot } = this;
    if (!shot) return [];
    const done = shot.spans.reduce((t, s) => Math.max(t, s.to), shot.from);
    return [...shot.spans, { name: WAITING, kind: "native", depth: 0, from: done, to: shot.to, pc: 0, self: null, children: [], draws: [] }];
  }

  private across(s: Span, wide: number): [number, number] {
    const { from, to } = this.shot!, whole = Math.max(1, to - from), { view } = this, k = wide / (view.to - view.from);
    return [((s.from - from) / whole - view.from) * k, ((s.to - s.from) / whole) * k];
  }

  private at(e: MouseEvent): Span | undefined {
    const depth = Math.floor(e.offsetY / ROW);
    return this.blocks().find((s) => { const [x, w] = this.across(s, this.flame.clientWidth); return s.depth === depth && e.offsetX >= x && e.offsetX <= x + Math.max(1, w); });
  }

  private point(e: PointerEvent) {
    const hit = this.at(e);
    if (hit) this.tip.textContent = `${hit.name}: ${ms(hit.to - hit.from)}${hit.kind === "code" || hit.name === WAITING ? "" : hit.kind === "draw" ? ", a draw call" : ", a call into the watch"}`;
  }
}
