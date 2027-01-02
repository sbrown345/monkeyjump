import type { Profile } from "../../sim/profile.ts";
import type { Simulator } from "../../sim/sim.ts";
import type { Told } from "../tape.ts";
import { button, h, ms, onPanAndPinch } from "./dom.ts";
import { around, type Cost, costsAgainst, levels, type Past, slowest, type Turn, turns, type Usual, usual } from "./timeline.ts";
import { COLORS } from "../theme.ts";
import { type Limit, limitOf, limitText, partsOf } from "./limit.ts";

const PARTS = [["callbacks", "Other callbacks", "#199e70"], ["code", "onUpdate's code", "#3987e5"], ["calls", "Its calls into the watch", "#d95926"], ["gpu", "Waiting for the GPU", "#b283f5"], ["push", "Sending it to the screen", "#6b737c"], ["idle", "Idle, at the watch's fastest", "#39414a"]] as const;
const SHORT = { callbacks: "other callbacks", code: "code", calls: "calls", gpu: "GPU", push: "screen", idle: "idle" } as const;
const INPUTS_PX = 18;
const NEAR_PX = 128;
const ALL_PX = 34;
const FIRST_SPAN_US = 8e6;
const CLOSEST_US = 20_000;
const LISTED = 8;
const COSTS_SHOWN = 8;
const STUDY_EVERY_MS = 1000;
const SLOW = 1.5;
const SPIKE = 1.15;
const MOST_COMPARED = 1000;
const ROOM_ABOVE = 2;
const { text: INK, quiet: QUIET, slime: SLIME, night: NIGHT } = COLORS, LATE = "#f2c94c";

export interface TimelineHooks {
  sim(): Simulator;
  past(): Past;
  inputs(): Told[];
  goTo(): ((frame: number) => Promise<void>) | null;
}

interface Window { from: number; to: number }

// Another watch borrows the measured one's costs, so its times say which frame is slower, not how slow it will be.
export const guessed = ({ costsFrom, id, name }: Profile) => (costsFrom === id ? "" : `Nobody has measured the ${name}, so its times are guesses: compare them with each other only.`);

const seconds = (us: number) => `${(us / 1e6).toFixed(2)} s`;
const nameOf = (turn: Turn) => (turn.frame ? `Frame ${turn.frame.n}` : turn.runs.map((r) => r.label).filter((l, i, all) => all.indexOf(l) === i).join(", "));

export class TimelineView {
  private near = h("canvas", { className: "near" });
  private all = h("canvas", { className: "all" });
  private sum = h("div", { className: "sum" });
  private tip = h("div", { className: "tip sum" });
  private about = h("div", { className: "about" });
  private list = h("div", { className: "slowest" });
  private live = button("Follow", () => { this.following = true; this.draw(); }, "Keep the newest frames in view");
  readonly body = h("div", { className: "timeline" }, this.sum, this.all, this.near,
    h("div", { className: "legend" }, ...PARTS.map(([, name, colour]) => h("span", {}, h("i", { style: { background: colour } }), name)), h("span", { className: "gap" }), button("Show all", () => this.showAll()), this.live), this.tip,
    h("div", { className: "tables" }, this.about, h("div", {}, h("h3", { textContent: "The slowest" }), this.list)));
  private turns: Turn[] = [];
  private usual: Usual = { us: 0, costs: new Map() };
  private levels = new Map<Turn, number>();
  private inView = 0;
  private view: Window = { from: 0, to: FIRST_SPAN_US };
  private following = true;
  private picked: Turn | null = null;
  private studiedAt = 0;
  private studied = 0;
  private going = false;

  constructor(private hooks: () => TimelineHooks) {
    const { near, all } = this;
    const move = (atPx: number, k: number, slidePx: number) => {
      const { from, to } = this.view, at = from + (atPx / near.clientWidth) * (to - from), slide = (slidePx / near.clientWidth) * (to - from);
      this.look({ from: at - (at - from) * k + slide, to: at + (to - at) * k + slide });
    };
    near.addEventListener("wheel", (e) => { e.preventDefault(); move(e.offsetX, Math.exp(e.deltaY * 0.0015), e.deltaX); }, { passive: false });
    onPanAndPinch(near, (at, zoom, slide) => move(at.x, zoom, slide.x), (e) => this.pick(this.under(e.offsetX), false));
    near.addEventListener("pointermove", (e) => { if (!near.hasPointerCapture(e.pointerId)) this.point(e.offsetX, e.offsetY); });
    near.addEventListener("pointerleave", () => { this.tip.textContent = ""; });
    const jump = (e: PointerEvent) => {
      const last = this.end, at = (e.offsetX / all.clientWidth) * last, half = (this.view.to - this.view.from) / 2;
      this.look({ from: at - half, to: at + half });
    };
    all.addEventListener("pointerdown", (e) => { all.setPointerCapture(e.pointerId); jump(e); });
    all.addEventListener("pointermove", (e) => { if (all.hasPointerCapture(e.pointerId)) jump(e); });
  }

  private get end() { return Math.max(this.turns.at(-1)?.toUs ?? 0, this.hooks().sim().clock, 1); }

  show() {
    const past = this.hooks().past();
    this.turns = turns(past);
    if (this.picked) this.picked = this.turns.find((t) => t.toUs === this.picked!.toUs) ?? null;
    if (this.studied !== past.frames.length && performance.now() - this.studiedAt > STUDY_EVERY_MS) this.study(past.frames.length);
    this.draw();
  }

  study(frames = -1) {
    this.studiedAt = performance.now();
    this.studied = frames;
    this.usual = usual(this.turns);
    this.levels = levels(this.turns);
    const drawn = this.turns.filter((t) => t.frame), top = slowest(this.turns, LISTED), slow = drawn.filter((t) => this.isSlow(t)).length, guess = guessed(this.hooks().sim().profile);
    this.sum.textContent = drawn.length ? `${drawn.length.toLocaleString("en")} frames in ${seconds(this.end - drawn[0]!.fromUs)}. The usual one took ${ms(this.usual.us)}${slow ? `, and ${slow.toLocaleString("en")} took over ${SLOW} times as long as those around them` : ""}.${this.limits(drawn)}${guess ? ` ${guess}` : ""}` : "No frames yet.";
    this.list.replaceChildren(...top.map((turn) => {
      const [most] = this.costs(turn), b = button("", () => this.pick(turn, true));
      b.ariaPressed = String(turn.toUs === this.picked?.toUs);
      b.append(h("b", { textContent: ms(turn.us) }), h("span", { textContent: `${nameOf(turn)}, ${seconds(turn.fromUs)}` }), h("small", { textContent: most && most.us > most.usualUs ? `${most.what} +${ms(most.us - most.usualUs)}` : "" }));
      return b;
    }));
    this.explain();
  }

  private limits(drawn: Turn[]): string {
    const count = new Map<Limit, number>();
    for (const turn of drawn) { const { by } = limitOf(turn); count.set(by, (count.get(by) ?? 0) + 1); }
    const [[by, n]] = [...count].sort((a, b) => b[1] - a[1]) as [[Limit, number]], share = `${Math.round((n / drawn.length) * 100)}% of them`;
    return by === "the watch's fastest" ? ` ${share} were as fast as this watch draws.` : ` ${share} spent the most on ${by}.`;
  }

  private isSlow(turn: Turn) { return turn.us > (this.levels.get(turn) ?? Infinity) * SLOW; }
  private costs(turn: Turn): Cost[] { return costsAgainst(turn, this.usual); }

  private look({ from, to }: Window) {
    const span = Math.max(CLOSEST_US, Math.min(this.end, to - from)), start = Math.max(0, Math.min(this.end - span, (from + to - span) / 2));
    this.following = start + span >= this.end - 1;
    this.view = { from: start, to: start + span };
    this.draw();
  }

  private showAll() { this.look({ from: 0, to: this.end }); }

  private pick(turn: Turn | undefined, bring: boolean) {
    this.picked = turn ?? null;
    if (turn && bring && (turn.fromUs < this.view.from || turn.toUs > this.view.to)) {
      const half = (this.view.to - this.view.from) / 2;
      this.look({ from: turn.fromUs - half, to: turn.fromUs + half });
    }
    this.study(this.studied);
    this.draw();
  }

  private explain() {
    const { picked } = this, { sim } = this.hooks(), goTo = this.hooks().goTo();
    if (!picked) { this.about.replaceChildren(h("h3", { textContent: "Pick a frame" }), h("p", { className: "hint", textContent: "Click a bar, or one of the slowest, to see what it spent its time on and to go back to it. Scroll or pinch to zoom, drag to move." })); return; }
    const { frame, us } = picked, n = frame?.n, here = n === sim().frameCount, beside = around(this.turns, picked), usualUs = beside.us, costs = costsAgainst(picked, beside), shown = costs.slice(0, COSTS_SHOWN), rest = costs.slice(COSTS_SHOWN);
    if (rest.length) shown.push({ what: `${rest.length} more`, us: rest.reduce((t, c) => t + c.us, 0), usualUs: rest.reduce((t, c) => t + c.usualUs, 0) });
    this.about.replaceChildren(
      h("h3", { textContent: `${nameOf(picked)} at ${seconds(picked.fromUs)}: ${ms(us)}` }),
      h("p", { textContent: frame && usualUs ? `${(us / usualUs).toFixed(1)} times the frames around it (${ms(usualUs)}).` : "No frame was drawn after it." }),
      h("p", { textContent: frame ? limitText(picked) : "" }),
      ...(n !== undefined && goTo && !here ? [button(this.going ? "Playing it again…" : "Go back to this frame", () => void this.go(n), "Stops the app there, so you can see its draw calls and its flame chart")] : []),
      h("table", {}, h("tr", {}, ...["What it spent", "This", "Around it"].map((t) => h("th", { textContent: t }))), ...shown.map((c) => h("tr", { className: c.us > c.usualUs * SLOW && c.us - c.usualUs > 500 ? "more" : "" }, h("td", { textContent: c.what }), h("td", { textContent: ms(c.us) }), h("td", { textContent: c.usualUs ? ms(c.usualUs) : "none" })))));
  }

  private async go(frame: number) {
    if (this.going) return;
    this.going = true;
    this.explain();
    try { await this.hooks().goTo()?.(frame); } finally { this.going = false; }
    this.show();
    this.study(this.studied);
  }

  private pen(canvas: HTMLCanvasElement, tall: number): [CanvasRenderingContext2D, number] {
    const wide = canvas.clientWidth || 800, ratio = devicePixelRatio, g = canvas.getContext("2d")!;
    canvas.width = Math.round(wide * ratio);
    canvas.height = tall * ratio;
    g.scale(ratio, ratio);
    g.font = "11px system-ui";
    return [g, wide];
  }

  private draw() {
    if (this.following) { const span = this.view.to - this.view.from, to = Math.max(this.end, span); this.view = { from: to - span, to }; }
    this.live.ariaPressed = String(this.following);
    this.drawAll();
    this.drawNear();
  }

  private get tallest() { return Math.max(50_000, this.usual.us * 3); }
  // The chart fits what is in view, so that a quick title screen doesn't squash the rest.
  private get tall() { return Math.max(50_000, this.inView * ROOM_ABOVE); }

  private drawAll() {
    const [g, wide] = this.pen(this.all, ALL_PX), { end } = this, worst = new Float64Array(Math.ceil(wide)), late = new Uint8Array(worst.length);
    for (const turn of this.turns) {
      const x = Math.min(worst.length - 1, Math.floor((turn.toUs / end) * wide));
      worst[x] = Math.max(worst[x]!, turn.us);
      if (turn.frame && this.isSlow(turn)) late[x] = 1;
    }
    worst.forEach((us, x) => { if (us) { const tall = Math.min(1, us / this.tallest) * (ALL_PX - 2); g.fillStyle = late[x] ? LATE : "#7d8590"; g.fillRect(x, ALL_PX - tall, 1, tall); } });
    const x = (this.view.from / end) * wide, w = Math.max(3, ((this.view.to - this.view.from) / end) * wide);
    g.fillStyle = `${SLIME}33`;
    g.fillRect(x, 0, w, ALL_PX);
    g.strokeStyle = SLIME;
    g.strokeRect(x + 0.5, 0.5, w - 1, ALL_PX - 1);
  }

  private drawNear() {
    const [g, wide] = this.pen(this.near, INPUTS_PX + NEAR_PX), { from, to } = this.view, seen = this.turns.filter((t) => t.frame && t.toUs > from && t.fromUs < to);
    this.inView = usual(seen).us;
    const k = wide / (to - from), floor = INPUTS_PX + NEAR_PX, now = this.hooks().sim().clock, room = NEAR_PX - 14;
    const y = (us: number) => floor - Math.min(1, us / this.tall) * room;
    g.fillStyle = "#ffffff26";
    for (const us of [33_333, 16_667]) g.fillRect(0, y(us), wide, 1);
    for (const turn of this.turns) {
      if (turn.toUs < from) continue;
      if (turn.fromUs > to) break;
      const x = (turn.fromUs - from) * k, w = (turn.toUs - turn.fromUs) * k, gap = w > 4 ? 1 : 0;
      g.globalAlpha = turn.toUs > now ? 0.4 : 1;
      this.stack(g, turn, x, Math.max(0.6, w - gap), y);
      if (turn.us > this.tall && w > 3) {
        g.fillStyle = LATE;
        g.fillRect(x, y(turn.us) - 2, Math.max(1, w - gap), 2);
        g.fillText(ms(turn.us), Math.max(2, Math.min(wide - 50, x)), y(turn.us) - 4);
      }
      if (turn.toUs === this.picked?.toUs) { g.globalAlpha = 1; g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.strokeRect(x - 1, y(turn.us) - 1, Math.max(3, w + 1), floor - y(turn.us) + 1); }
    }
    g.globalAlpha = 1;
    this.drawSpikes(g, wide, k, y, seen);
    for (const [us, name] of [[33_333, "33 ms"], [16_667, "17 ms"]] as const) {
      g.fillStyle = `${NIGHT}d0`;
      g.fillRect(0, y(us) - 7, 38, 14);
      g.fillStyle = QUIET;
      g.fillText(name, 3, y(us) + 4);
    }
    this.drawInputs(g, wide, k);
    if (now >= from && now < this.end) { g.fillStyle = "#fff"; g.fillRect((now - from) * k, 0, 1, floor); }
  }

  // How far each spike stands above the frames in view, and the line they are measured from.
  private drawSpikes(g: CanvasRenderingContext2D, wide: number, k: number, y: (us: number) => number, seen: Turn[]) {
    const { from } = this.view, us = this.inView;
    if (seen.length < 3 || seen.length > MOST_COMPARED) return;
    const level = y(us);
    g.fillStyle = `${INK}99`;
    for (let x = 0; x < wide; x += 7) g.fillRect(x, level, 4, 1);
    g.fillStyle = LATE;
    let free = 0;
    for (const turn of seen) {
      if (turn.us < us * SPIKE || turn.us > this.tall) continue;
      const words = `+${ms(turn.us - us)}`, room = g.measureText(words).width, x = Math.max(2, Math.min(wide - room - 2, (turn.fromUs - from) * k - room / 2));
      if (x < free) continue;
      g.fillText(words, x, y(turn.us) - 4);
      free = x + room + 6;
    }
  }

  private stack(g: CanvasRenderingContext2D, turn: Turn, x: number, w: number, y: (us: number) => number) {
    const sizes = partsOf(turn);
    let done = 0;
    for (const [part, , colour] of PARTS) {
      if (!sizes[part]) continue;
      const bottom = y(done), top = y(done += sizes[part]);
      g.fillStyle = colour;
      g.fillRect(x, top, w, Math.max(0, bottom - top - (bottom - top > 4 ? 1 : 0)));
    }
  }

  private drawInputs(g: CanvasRenderingContext2D, wide: number, k: number) {
    const { from, to } = this.view, seen = this.hooks().inputs().filter((t) => t.atMs * 1000 >= from && t.atMs * 1000 <= to);
    seen.forEach(({ atMs, what }, i) => {
      const x = (atMs * 1000 - from) * k, next = seen[i + 1], room = (next ? (next.atMs * 1000 - from) * k : wide) - x - 6;
      g.fillStyle = SLIME;
      g.fillRect(x, 0, 1, INPUTS_PX);
      if (g.measureText(what).width > room) return;
      g.fillStyle = INK;
      g.fillText(what, x + 4, 12);
    });
  }

  private under(px: number): Turn | undefined {
    const { from, to } = this.view, wide = this.near.clientWidth, at = from + (px / wide) * (to - from), reach = (3 / wide) * (to - from);
    return this.turns.find((t) => at >= t.fromUs && at <= t.toUs) ?? this.turns.find((t) => at >= t.fromUs - reach && at <= t.toUs + reach);
  }

  private point(x: number, y: number) {
    if (y < INPUTS_PX) {
      const { from, to } = this.view, at = (from + (x / this.near.clientWidth) * (to - from)) / 1000, near = (6 / this.near.clientWidth) * (to - from) / 1000;
      const input = this.hooks().inputs().findLast((t) => Math.abs(t.atMs - at) < near);
      this.tip.textContent = input ? `${(input.atMs / 1000).toFixed(2)} s: ${input.what}` : "What the player did";
      return;
    }
    const turn = this.under(x);
    if (!turn) { this.tip.textContent = ""; return; }
    const beside = around(this.turns, turn);
    if (turn.frame && turn.us > beside.us * SPIKE) {
      const more = costsAgainst(turn, beside).filter((c) => c.us - c.usualUs > 500).slice(0, 3).map((c) => `${c.what} +${ms(c.us - c.usualUs)}`);
      this.tip.textContent = `${nameOf(turn)}: ${ms(turn.us)}, ${ms(turn.us - beside.us)} more than the frames around it. ${more.join(", ")}. Click it to see all of it.`;
      return;
    }
    const parts = partsOf(turn);
    this.tip.textContent = [`${nameOf(turn)} at ${seconds(turn.fromUs)}: ${ms(turn.us)}`, ...PARTS.flatMap(([part]) => (parts[part] ? [`${SHORT[part]} ${ms(parts[part])}`] : []))].join(", ");
  }
}
