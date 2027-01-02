import { h, hue, ms, onPanAndPinch } from "./dom.ts";
import type { Draw, Shot, Span } from "./recorder.ts";
import { type AdviceHooks, AdviceView } from "./advice.ts";
import { type TimelineHooks, TimelineView } from "./timeline-view.ts";
import { type GpuList, type Played, playFrame, type Wait } from "./what-if.ts";

const ROW = 19;
const GPU = "#b283f5", STOPPED = "#f2c94c", PUSH = "#5d6670", IDLE = "#39414a";

interface Block { name: string; row: number; fromUs: number; toUs: number; colour: string; says: string; open?: { file: string; line: number } }

const gpuUs = (d: Draw) => d.gpuUs;
const at = (d: Draw | undefined) => (d?.file ? ` at ${d.file}:${d.line}` : "");

function gpuBlock({ fromUs, toUs, draws }: GpuList, row: number): Block {
  const dearest = draws.toSorted((a, b) => gpuUs(b) - gpuUs(a))[0], count = `${draws.length} ${draws.length === 1 ? "draw" : "draws"}`;
  return { name: `GPU: ${count}`, row, fromUs, toUs, colour: GPU, open: dearest,
    says: `The GPU draws ${count} in ${ms(toUs - fromUs)}${dearest?.gpuUs ? `. The longest is ${dearest.call}${at(dearest)}, ${ms(dearest.gpuUs)}` : ""}` };
}

const waitBlock = ({ fromUs, toUs, why, draw }: Wait, row: number): Block => ({ name: "Stopped for the GPU", row, fromUs, toUs, colour: STOPPED, open: draw,
  says: `The app stops for ${ms(toUs - fromUs)}${at(draw)}: ${why === "buffer" ? "it changes a buffer, so the watch first draws everything asked for so far, and then takes time to switch" : "the GPU is two lists of draws behind"}` });

export class TimeTab {
  private timeline: TimelineView = new TimelineView(() => this.hooks);
  private advice: AdviceView;
  private flame = h("canvas", { className: "flame" });
  private inside = h("h3");
  private tip = h("div", { className: "sum" });
  private cpu = h("div");
  private gpu = h("div");
  readonly body: HTMLElement;
  private blocks: Block[] = [];
  private shot: Shot | null = null;
  private view = { from: 0, to: 1 };

  constructor(private hooks: TimelineHooks, advice: AdviceHooks) {
    this.advice = new AdviceView(advice);
    this.body = h("div", { className: "time" }, this.timeline.body, this.advice.body,
      this.inside, this.tip, h("div", { className: "scroll" }, this.flame),
      h("div", { className: "tables" }, h("div", {}, h("h3", { textContent: "The processor, by function" }), this.cpu), h("div", {}, h("h3", { textContent: "The GPU, by line of code" }), this.gpu)));
    const tap = (e: MouseEvent) => {
      const open = this.at(e)?.open;
      if (open?.file) advice.openSource(open.file, open.line);
    };
    this.flame.addEventListener("pointermove", (e) => this.point(e));
    const move = (atPx: number, k: number, slidePx: number) => {
      const { from, to } = this.view, wide = to - from, perPx = wide / this.flame.clientWidth, at = from + atPx * perPx, span = Math.min(1, wide * k);
      const start = Math.max(0, Math.min(1 - span, at - (at - from) * (span / wide) + slidePx * perPx));
      this.view = { from: start, to: start + span };
      this.draw();
    };
    this.flame.addEventListener("wheel", (e) => { e.preventDefault(); move(e.offsetX, Math.exp(e.deltaY * 0.0015), e.deltaX); }, { passive: false });
    onPanAndPinch(this.flame, (at, zoom, slide) => move(at.x, zoom, slide.x), tap);
  }

  stopped() { this.timeline.study(); }

  show(shot: Shot | null) {
    this.timeline.show();
    this.advice.show(shot);
    if (!shot || shot === this.shot) return;
    this.shot = shot;
    this.inside.textContent = `Inside frame ${shot.frame}`;
    this.blocks = this.blocksOf(shot);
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

  private draw() {
    const { shot, flame } = this;
    if (!shot) return;
    const rows = Math.max(...this.blocks.map((b) => b.row)) + 1, ratio = devicePixelRatio, wide = flame.clientWidth || 900;
    flame.width = wide * ratio;
    flame.height = rows * ROW * ratio;
    flame.style.height = `${rows * ROW}px`;
    const g = flame.getContext("2d")!;
    g.scale(ratio, ratio);
    g.font = "11px system-ui";
    for (const b of this.blocks) {
      const [x, w] = this.across(b, wide);
      if (w < 0.3 || x > wide || x + w < 0) continue;
      g.fillStyle = b.colour;
      g.fillRect(x, b.row * ROW, Math.max(0.5, w - 0.5), ROW - 1);
      if (w < 34) continue;
      g.save();
      g.beginPath();
      g.rect(Math.max(0, x), b.row * ROW, x < 0 ? w + x : w - 3, ROW);
      g.clip();
      g.fillStyle = b.colour === IDLE ? "#e8eaed" : "#101214";
      g.fillText(b.name, Math.max(0, x) + 4, b.row * ROW + 13);
      g.restore();
    }
    this.tip.textContent = `${ms(shot.to - shot.from)} on the watch, about. The GPU works behind the app, in the purple row at the bottom. Point at a block for its time, click it for its code, scroll or pinch to zoom.`;
  }

  private blocksOf(shot: Shot): Block[] {
    const { lines } = this.hooks.sim().prg, played: Played = playFrame(shot.plan), { workedToUs, gpuDoneUs, floorWaitUs } = played, below = Math.max(0, ...shot.spans.map((s) => s.depth + 1)), pushedUs = shot.to - floorWaitUs;
    const code = shot.spans.map((s): Block => ({
      name: s.name, row: s.depth, fromUs: s.from, toUs: s.to, colour: this.colour(s.name, s.kind), open: s.kind === "code" ? lines.find((l) => l.pc >= s.pc) : s.draws[0],
      says: `${s.name}: ${ms(s.to - s.from)}${s.kind === "code" ? "" : s.kind === "draw" ? ", a draw call" : ", a call into the watch"}`,
    }));
    const after = (name: string, colour: string, fromUs: number, toUs: number): Block[] => (toUs > fromUs ? [{ name, row: 0, fromUs, toUs, colour, says: `${name}: ${ms(toUs - fromUs)}` }] : []);
    return [
      ...code,
      ...after("Waiting for the GPU to finish", STOPPED, workedToUs, gpuDoneUs),
      ...after("Sending the picture to the screen", PUSH, gpuDoneUs, pushedUs),
      ...after("Idle, at the watch's fastest", IDLE, pushedUs, shot.to),
      ...played.waits.map((w) => waitBlock(w, below)),
      ...played.lists.map((l) => gpuBlock(l, below + 1)),
    ];
  }

  private across({ fromUs, toUs }: Block, wide: number): [number, number] {
    const { from, to } = this.shot!, whole = Math.max(1, to - from), { view } = this, k = wide / (view.to - view.from);
    return [((fromUs - from) / whole - view.from) * k, ((toUs - fromUs) / whole) * k];
  }

  private at(e: MouseEvent): Block | undefined {
    const row = Math.floor(e.offsetY / ROW);
    return this.shot ? this.blocks.find((b) => { const [x, w] = this.across(b, this.flame.clientWidth); return b.row === row && e.offsetX >= x && e.offsetX <= x + Math.max(1, w); }) : undefined;
  }

  private point(e: PointerEvent) {
    const hit = this.at(e);
    if (hit) this.tip.textContent = hit.says;
  }
}
