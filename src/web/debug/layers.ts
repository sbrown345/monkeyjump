import type { Canvas } from "../../gfx/canvas.ts";
import type { HeldBitmap } from "./bitmaps.ts";
import { button, h, hue, iconButton, ms, paintPixels } from "./dom.ts";
import { type Draw, type Pass, type Shot, stamp } from "./recorder.ts";
import { playFrame, usWithout } from "./what-if.ts";

interface Host {
  freeze(on: boolean): void;
  openSource(file: string, line: number): void;
  hover(draws: Draw[] | null, name: string): void;
  held(): Map<Canvas, HeldBitmap>;
  source(file: string): string[] | undefined;
}

type Split = "function" | "line" | "draw";

interface Sheet {
  key: string;
  title: string;
  from: string;
  draws: Draw[];
}

interface Plane {
  sheet: Sheet;
  holder: HTMLElement;
  canvas: HTMLCanvasElement;
  row: HTMLElement;
  thumb: HTMLCanvasElement;
  numbers: HTMLElement;
  bar: HTMLElement;
  unseen: number;
}

const FORGET_AFTER = 40;
const THUMB = 92;
const TILTED = { x: -14, y: -52 };
const sum = (draws: Draw[], of: (d: Draw) => number) => draws.reduce((t, d) => t + of(d), 0);
const cost = (draws: Draw[]) => sum(draws, (d) => d.cpuUs + d.gpuUs);

export const bitmapName = (held: HeldBitmap | undefined, canvas: Canvas) => (held ? `${held.holder}${held.at}` : `${canvas.w}×${canvas.h}, not kept`);

export class LayersTab {
  readonly body: HTMLElement;
  private scene = h("div", { className: "scene" });
  private stage: HTMLElement;
  private list = h("div", { className: "list" });
  private detail = h("div", { className: "detail" });
  private saving = h("p");
  private total = h("div", { className: "sum" });
  private targets = h("div", { className: "targets" });
  private planes: Plane[] = [];
  private hidden = new Set<string>();
  private picked: string | null = null;
  private split: Split = "function";
  private chosen = false;
  private target: Canvas | null = null;
  private shot: Shot | null = null;
  private turn = { ...TILTED };
  private zoom = 0;
  private pan = { x: 0, y: 0 };
  private gap = 60;
  private upTo = 1;
  private buildFrom = 0;
  private spread: HTMLInputElement;
  private drawn: HTMLInputElement;
  private drawnOut = h("output");
  private splits: Record<Split, HTMLButtonElement>;

  constructor(round: boolean, private host: Host) {
    this.stage = h("div", { className: "stage" }, this.scene, this.targets);
    const slider = (name: string, max: number, value: number, set: (v: number) => void, out?: HTMLElement) => {
      const input = h("input", { type: "range", min: "0", max: String(max), step: "any" });
      input.value = String(value);
      input.addEventListener("input", () => set(input.valueAsNumber));
      input.addEventListener("pointerup", () => input.blur());
      return { input, label: h("label", { className: "slide" }, name, input, out ?? h("output")) };
    };
    const spread = slider("Spread", 220, this.gap, (v) => { this.gap = v; this.place(); });
    const drawn = slider("Drawn", 1, 1, (v) => { host.freeze(true); this.buildFrom = 0; this.upTo = v; this.place(); }, this.drawnOut);
    this.spread = spread.input;
    this.drawn = drawn.input;
    const by = (split: Split, text: string, title: string) => button(text, () => { this.chosen = true; if (split === "draw") host.freeze(true); this.regroup(split); }, title);
    this.splits = {
      function: by("function", "By function", "One layer for each function that draws"),
      line: by("line", "By line", "One layer for each line of code that draws"),
      draw: by("draw", "Every draw", "One layer for each draw call"),
    };
    const outside = button("Outside the glass", (b) => { b.ariaPressed = String(!this.body.classList.toggle("cut")); }, "Also show what's drawn where the round screen can't");
    outside.hidden = !round;
    const tools = h("div", { className: "tools" }, h("span", { className: "group" }, this.splits.function, this.splits.line, this.splits.draw),
      button("Build it up", () => { host.freeze(true); this.buildFrom = performance.now(); requestAnimationFrame(this.build); }, "Draw the frame again, a layer at a time"),
      button("Flat / 3D", () => this.flatten()), outside, spread.label, drawn.label);
    this.body = h("div", { className: "layers" }, this.stage, h("div", { className: "side" }, tools, this.list, this.detail, this.total));
    this.body.classList.toggle("cut", round);
    this.steer();
    this.regroup("function");
  }

  private steer() {
    const { stage } = this, fingers = new Map<number, { x: number; y: number }>();
    stage.addEventListener("pointerdown", (e) => {
      if ((e.target as Element).closest(".targets")) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener("pointermove", (e) => {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const dx = e.clientX - was.x, dy = e.clientY - was.y;
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) this.zoom = Math.max(0.15, Math.min(8, this.zoom * Math.hypot(e.clientX - other.x, e.clientY - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y))));
      else if (e.shiftKey || e.buttons & 6) this.pan = { x: this.pan.x + dx, y: this.pan.y + dy };
      else this.turn = { x: Math.max(-89, Math.min(89, this.turn.x - dy * 0.35)), y: this.turn.y + dx * 0.35 };
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.look();
    });
    for (const type of ["pointerup", "pointercancel"] as const) stage.addEventListener(type, (e) => fingers.delete(e.pointerId));
    stage.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.zoom = Math.max(0.15, Math.min(8, this.zoom * Math.exp(-e.deltaY * 0.001)));
      this.look();
    }, { passive: false });
  }

  private flatten() {
    const flat = this.gap === 0;
    this.gap = flat ? 60 : 0;
    this.turn = flat ? { ...TILTED } : { x: 0, y: 0 };
    this.spread.value = String(this.gap);
    this.place();
  }

  playing() {
    this.upTo = 1;
    this.buildFrom = 0;
    this.drawn.value = "1";
    if (this.split === "draw") this.regroup("line");
    this.place();
  }

  open(target: Canvas | null) {
    this.target = target;
    if (target) this.host.freeze(true);
    this.regroup(this.split);
  }

  has(canvas: Canvas): boolean {
    return !!this.shot?.buffers.some((b) => b.canvas === canvas && b.draws.length);
  }

  private pass(): Pass | undefined {
    const { shot } = this;
    if (!shot) return undefined;
    return (this.target && shot.buffers.find((b) => b.canvas === this.target)) || shot.screen;
  }

  private build = (now: number) => {
    if (!this.buildFrom) return;
    const t = (now - this.buildFrom) / Math.max(1500, Math.min(12000, 420 * this.planes.length));
    this.upTo = Math.max(0, Math.min(1, t));
    this.drawn.value = String(this.upTo);
    this.place();
    if (t < 1) requestAnimationFrame(this.build);
    else this.buildFrom = 0;
  };

  private sheets(draws: Draw[], split: Split): Sheet[] {
    const out: Sheet[] = [], count = new Map<string, number>();
    let run = "", first = 0;
    draws.forEach((d, i) => {
      if (split === "draw") {
        out.push({ key: `draw${i}`, title: `${i + 1}. ${d.call}`, from: `${d.fn}${d.line ? `, line ${d.line}` : ""}`, draws: [d] });
        return;
      }
      const base = `${d.caller}>${d.fn}`;
      if (base !== run) { run = base; first = out.length; count.set(base, (count.get(base) ?? 0) + 1); }
      const key = `${base}#${count.get(base)}${split === "line" ? `@${d.line || d.site}` : ""}`;
      const same = out.slice(first).find((s) => s.key === key);
      if (same) same.draws.push(d);
      else out.push({ key, title: d.fn || d.call, from: split === "line" ? `${d.line ? `line ${d.line}, ` : ""}${d.call}` : d.caller ? `from ${d.caller}` : "", draws: [d] });
    });
    return out;
  }

  private regroup(split: Split) {
    this.split = split;
    for (const [name, b] of Object.entries(this.splits)) b.ariaPressed = String(name === split);
    this.planes = [];
    this.scene.replaceChildren();
    this.list.replaceChildren();
    this.hidden.clear();
    this.pick(null);
    if (this.shot) this.show(this.shot);
  }

  private plane(sheet: Sheet, w: number, hgt: number): Plane {
    const colour = `hsl(${hue(this.split === "draw" ? sheet.draws[0]!.fn : sheet.key)} 75% 65%)`;
    const canvas = h("canvas", { className: this.split === "draw" ? "" : "whole" });
    const holder = h("div", { className: this.pass() === this.shot?.screen ? "plane" : "plane square", style: { width: `${w}px`, height: `${hgt}px`, left: `${-w / 2}px`, top: `${-hgt / 2}px` } }, canvas,
      h("i", { style: { borderColor: colour, opacity: this.split === "draw" ? "0.06" : "0.5" } }), h("b", { textContent: sheet.title, style: { color: colour } }));
    const thumb = h("canvas", { width: THUMB, height: THUMB }), numbers = h("small", { className: "numbers" }), bar = h("div", { className: "share" });
    const eye = iconButton("eye", "Show or hide", () => { if (!this.hidden.delete(sheet.key)) this.hidden.add(sheet.key); this.place(); });
    const row = h("div", { className: "row", style: { borderColor: colour } }, thumb, h("div", {}, h("span", { textContent: sheet.title }), h("small", { textContent: sheet.from }), bar), numbers, eye);
    row.addEventListener("pointerenter", () => { this.spotlight(sheet.key); this.host.hover(this.planes.find((p) => p.sheet.key === sheet.key)?.sheet.draws ?? null, sheet.title); });
    row.addEventListener("pointerleave", () => { this.place(); this.host.hover(null, ""); });
    row.addEventListener("click", (e) => { if (!eye.contains(e.target as globalThis.Node)) this.pick(this.picked === sheet.key ? null : sheet.key); });
    eye.classList.add("eye");
    this.scene.append(holder);
    return { sheet, holder, canvas, row, thumb, numbers, bar, unseen: 0 };
  }

  private spotlight(key: string) {
    for (const p of this.planes) {
      const lit = p.sheet.key === key;
      p.holder.style.opacity = lit ? "1" : "0.06";
      p.holder.classList.toggle("lit", lit);
    }
  }

  show(shot: Shot) {
    this.shot = shot;
    const pass = this.pass()!;
    const { w, h: hgt } = pass.canvas;
    if (!this.zoom && this.stage.clientWidth) this.zoom = Math.min(this.stage.clientWidth / 860, this.stage.clientHeight / 560);
    let sheets = this.sheets(pass.draws, this.split);
    if (!this.chosen && this.split === "function" && pass.draws.length > sheets.length && sheets.length < 6) return this.regroup("line");
    if (sheets.length > 400) sheets = sheets.slice(0, 400);
    const dearest = Math.max(1, ...sheets.map((s) => cost(s.draws)));
    let at = 0, moved = false;
    for (const p of this.planes) p.unseen++;
    for (const sheet of sheets) {
      let found = this.planes.findIndex((p) => p.sheet.key === sheet.key);
      if (found < 0) {
        found = Math.min(at, this.planes.length);
        this.planes.splice(found, 0, this.plane(sheet, w, hgt));
        moved = true;
      }
      at = found + 1;
      const p = this.planes[found]!;
      p.unseen = 0;
      p.sheet = sheet;
      this.paint(p, w, hgt);
      p.numbers.textContent = `${sheet.draws.length > 1 ? `${sheet.draws.length} draws\n` : ""}${Math.round((sum(sheet.draws, (d) => d.touched) / (w * hgt)) * 100)}% of it\n${ms(sum(sheet.draws, (d) => d.cpuUs))} CPU\n${ms(sum(sheet.draws, (d) => d.gpuUs))} GPU`;
      p.bar.style.width = `${(cost(sheet.draws) / dearest) * 100}%`;
    }
    for (const p of this.planes) {
      if (p.unseen === 1) { p.canvas.width = 1; p.numbers.textContent = "not in\nthis frame"; p.bar.style.width = "0"; }
      if (p.unseen > FORGET_AFTER) { p.holder.remove(); moved = true; }
    }
    this.planes = this.planes.filter((p) => p.unseen <= FORGET_AFTER);
    if (moved) this.list.replaceChildren(...[...this.planes].reverse().map((p) => p.row));
    this.total.textContent = `${pass.draws.length} draw calls. Each pixel was painted ${(sum(pass.draws, (d) => d.touched) / (w * hgt)).toFixed(1)} times on average. On the watch, about ${ms(sum(pass.draws, (d) => d.cpuUs))} of CPU and ${ms(sum(pass.draws, (d) => d.gpuUs))} of GPU.`;
    this.showTargets(shot, pass);
    if (this.picked) this.showDetail();
    this.place();
  }

  private showTargets(shot: Shot, pass: Pass) {
    const buffers = shot.buffers.filter((b) => b.draws.length);
    const key = `${pass.canvas.w} ${buffers.map((b) => b.draws.length).join()}`;
    if (this.targets.dataset.showing === key) return;
    this.targets.dataset.showing = key;
    const held = buffers.length ? this.host.held() : undefined;
    const chip = (text: string, target: Canvas | null, on: boolean) => { const b = button(text, () => this.open(target)); b.ariaPressed = String(on); return b; };
    this.targets.replaceChildren(...(buffers.length ? [chip("Screen", null, pass === shot.screen), h("small", { textContent: "Built off screen this frame:" }),
      ...buffers.slice(0, 14).map((b) => chip(`${bitmapName(held?.get(b.canvas), b.canvas)} (${b.draws.length})`, b.canvas, b === pass))] : []));
  }

  private paint(p: Plane, width: number, height: number) {
    const { sheet } = p, one = this.split === "draw" ? sheet.draws[0]! : null;
    const [x0, y0, w, hgt] = one ? [one.x, one.y, Math.max(1, one.w), Math.max(1, one.h)] : [0, 0, width, height];
    const out = one && one.w ? one.px : new Uint32Array(w * hgt);
    if (!one) for (const d of sheet.draws) stamp(out, w, d);
    paintPixels(p.canvas, { px: out, w, h: hgt });
    p.canvas.style.left = `${x0}px`;
    p.canvas.style.top = `${y0}px`;
    const small = p.thumb.getContext("2d")!, k = THUMB / Math.max(width, height);
    small.clearRect(0, 0, THUMB, THUMB);
    if (one) { const fit = Math.min(THUMB / w, THUMB / hgt, 4); small.imageSmoothingEnabled = fit < 1; small.drawImage(p.canvas, (THUMB - w * fit) / 2, (THUMB - hgt * fit) / 2, w * fit, hgt * fit); }
    else small.drawImage(p.canvas, 0, 0, w * k, hgt * k);
  }

  private pick(key: string | null) {
    this.picked = key;
    for (const p of this.planes) p.row.classList.toggle("picked", p.sheet.key === key);
    this.detail.hidden = key === null;
    if (key) this.showDetail(true);
  }

  private showDetail(fresh = false) {
    const sheet = this.planes.find((p) => p.sheet.key === this.picked)?.sheet;
    if (!sheet) return;
    this.saving.textContent = `Without ${sheet.draws.length > 1 ? "these" : "it"}, the frame would take ${ms(usWithout(this.shot!, sheet.draws))} instead of ${ms(playFrame(this.shot!.plan).us)}.`;
    const key = [...new Set(sheet.draws.map((d) => d.line))].join() + sheet.draws[0]!.facts.join();
    if (!fresh && this.detail.dataset.showing === key) return;
    this.detail.dataset.showing = key;
    const held = this.host.held(), first = sheet.draws[0]!;
    const facts = [...new Set(sheet.draws.flatMap((d) => d.facts))];
    const sources = [...new Set(sheet.draws.map((d) => d.source).filter((s) => s !== null))];
    const pictures = sources.slice(0, 12).map((s) => {
      const canvas = h("canvas");
      paintPixels(canvas, s.canvas);
      const name = bitmapName(held.get(s.canvas), s.canvas);
      return h("figure", { title: name }, canvas, h("figcaption", { textContent: name }), this.has(s.canvas) && button("See how it was built", () => this.open(s.canvas)));
    });
    const lines = [...new Set(sheet.draws.map((d) => d.line))].filter(Boolean), link = h("a", { textContent: `${first.file}:${first.line}` });
    link.addEventListener("click", () => this.host.openSource(first.file, first.line));
    const heading = h("h3", {}, sheet.title, first.file ? link : "");
    this.detail.replaceChildren(
      heading,
      this.saving,
      this.code(first.file, lines) ?? "",
      h("ul", {}, ...facts.slice(0, 9).map((f) => h("li", { textContent: f }))),
      pictures.length ? h("div", { className: "pictures" }, ...pictures) : "",
    );
  }

  private code(file: string, lines: number[]): HTMLElement | null {
    const text = this.host.source(file);
    if (!text || !lines.length) return null;
    const near = new Set(lines.flatMap((l) => (lines.length > 3 ? [l] : [l - 3, l - 2, l - 1, l, l + 1, l + 2])).filter((l) => l > 0 && l <= text.length));
    const out = h("pre");
    let last = 0;
    for (const l of [...near].sort((a, b) => a - b)) {
      if (last && l > last + 1) out.append(h("span", { textContent: "  ⋯\n" }));
      out.append(h("span", { className: lines.includes(l) ? "hit" : "", textContent: `${String(l).padStart(4)}  ${text[l - 1]!.replace(/^ {4}/, "")}\n` }));
      last = l;
    }
    return out;
  }

  private look() {
    this.scene.style.transform = `translate(${this.pan.x}px, ${this.pan.y}px) scale3d(${this.zoom},${this.zoom},${this.zoom}) rotateX(${this.turn.x}deg) rotateY(${this.turn.y}deg)`;
  }

  private place() {
    this.look();
    const n = this.planes.length, gap = this.gap * Math.min(1, 15 / Math.max(1, n)), upTo = Math.ceil(this.upTo * n);
    this.planes.forEach((p, i) => {
      const off = this.hidden.has(p.sheet.key) || i >= upTo;
      p.holder.style.transform = `translateZ(${(i - (n - 1) / 2) * gap + i * 0.02}px)`;
      p.holder.style.opacity = off ? "0" : "1";
      p.holder.classList.remove("lit");
      p.row.classList.toggle("off", off);
    });
    this.drawnOut.textContent = `${upTo} of ${n}`;
  }
}
