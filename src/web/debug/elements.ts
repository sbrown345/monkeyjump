import type { Canvas } from "../../gfx/canvas.ts";
import { isStr, MDict, type Value } from "../../vm/values.ts";
import { colour as code } from "./highlight.ts";
import { button, css, editInPlace, h, ms, paintPixels, thumbOf } from "./dom.ts";
import { bitmapName } from "./layers.ts";
import { ObjectTree } from "./objects.ts";
import { placesIn, readAs, text } from "./values.ts";
import type { Draw, Edit, Shot, Span } from "./recorder.ts";
import type { Tools } from "./tools.ts";
import { playFrame, usWithout } from "./what-if.ts";

interface Node {
  key: string;
  parent: Node | null;
  depth: number;
  span: Span | null;
  draw: Draw | null;
  kids: Node[];
  draws: Draw[];
}

const DEEP = 4;
const FEW = 8;
const cost = (draws: Draw[]) => draws.reduce((t, d) => t + d.cpuUs + d.gpuUs, 0);
const inside = (d: Draw, x: number, y: number) => x >= d.x && y >= d.y && x < d.x + d.w && y < d.y + d.h ? d.px[(y - d.y) * d.w + x - d.x]! : 0;

export class ElementsTab {
  private tree = h("div", { className: "elements", tabIndex: 0 });
  private side = h("div", { className: "styles" });
  private crumbs = h("div", { className: "crumbs" });
  private rewind = h("input", { type: "checkbox" });
  readonly body = h("div", { className: "split" }, h("div", { className: "column" }, this.tree, h("div", { className: "foot" }, this.crumbs, h("label", { title: "The watch shows the frame as it was after the selected draw" }, this.rewind, "Stop the frame here"))), this.side);
  private shot: Shot | null = null;
  private roots: Node[] = [];
  private rows: Node[] = [];
  private flipped = new Set<string>();
  private chosen: string | null = null;
  private point: { x: number; y: number } | null = null;
  private object: ObjectTree;

  constructor(private tools: Tools) {
    this.object = new ObjectTree(tools.sim, (what, put) => { tools.act(...(put ?? ["by hand", what] as const)); tools.redraw(); });
    this.tree.addEventListener("keydown", (e) => this.key(e));
    this.tree.addEventListener("pointerleave", () => this.tools.overlay.highlight(null));
    this.rewind.addEventListener("change", () => { if (this.rewind.checked) tools.freeze(true); this.applyRewind(); });
  }

  get spot() { return this.point; }

  show(shot: Shot) {
    this.shot = shot;
    this.roots = this.build(shot.roots, null, 0);
    this.paint();
  }

  playing() {
    this.rewind.checked = false;
    this.tools.overlay.highlight(null);
    this.point = null;
    this.applyRewind();
  }

  private build(spans: Span[], parent: Node | null, depth: number): Node[] {
    const out: Node[] = [], count = new Map<string, number>();
    const node = (name: string, span: Span | null, draw: Draw | null): Node => {
      const n = count.get(name) ?? 0;
      count.set(name, n + 1);
      return { key: `${parent?.key ?? ""}/${name}#${n}`, parent, depth, span, draw, kids: [], draws: draw ? [draw] : [] };
    };
    const add = (d: Draw) => out.push(node(`${d.call}@${d.site}`, null, d));
    for (const s of spans) {
      if (s.kind === "code") {
        const n = node(s.name, s, null);
        n.kids = this.build(s.children, n, depth + 1);
        for (const d of s.draws) n.kids.push({ ...node(`${d.call}@${d.site}`, null, d), parent: n, depth: depth + 1, key: `${n.key}/own${n.kids.length}` });
        n.draws = n.kids.flatMap((k) => k.draws);
        if (n.draws.length) out.push(n);
      } else {
        s.draws.forEach(add);
        out.push(...this.build(s.children, parent, depth));
      }
    }
    return out;
  }

  private open(n: Node) { return n.kids.length > 0 && (n.depth < DEEP || n.draws.length <= FEW) !== this.flipped.has(n.key); }

  private find(key: string | null, nodes = this.roots): Node | null {
    for (const n of nodes) {
      if (n.key === key) return n;
      if (key?.startsWith(`${n.key}/`)) return this.find(key, n.kids);
    }
    return null;
  }

  pickAt(x: number, y: number): Draw | null {
    return this.shot?.screen.draws.findLast((d) => inside(d, x, y) !== 0) ?? null;
  }

  choosePoint(x: number, y: number) {
    this.point = { x, y };
    const draw = this.pickAt(x, y);
    if (draw) this.chooseDraw(draw, true);
  }

  chooseDraw(draw: Draw, keepPoint = false) {
    if (!keepPoint) this.point = null;
    const look = (nodes: Node[]): Node | null => { for (const n of nodes) { if (n.draw === draw) return n; const k = n.draws.includes(draw) ? look(n.kids) : null; if (k) return k; } return null; };
    const n = look(this.roots);
    if (!n) return;
    for (let p = n.parent; p; p = p.parent) if (!this.open(p)) this.flip(p);
    this.choose(n, keepPoint);
    this.tree.querySelector(".on")?.scrollIntoView({ block: "center" });
  }

  private flip(n: Node) { if (!this.flipped.delete(n.key)) this.flipped.add(n.key); }

  private choose(n: Node, keepPoint = false) {
    if (!keepPoint) this.point = null;
    this.chosen = n.key;
    this.tools.selected = n.span?.self ?? (n.draw?.args.find((a) => typeof a === "object" && a !== null && !isStr(a)) as Value ?? null);
    this.paint(true);
    if (this.tools.frozen()) this.tools.overlay.highlight(n.draws, n.draw?.call ?? n.span!.name);
  }

  private applyRewind() {
    const last = this.find(this.chosen)?.draws.findLast((d) => d.on === this.shot?.screen.canvas && !d.off);
    this.tools.overlay.rewind = this.rewind.checked && last && this.shot ? this.shot.screen.draws.indexOf(last) + 1 : null;
    this.tools.overlay.show(this.shot);
  }

  private paint(chose = false) {
    const { scrollTop } = this.tree;
    this.rows = [];
    const list: HTMLElement[] = [], visit = (nodes: Node[]) => { for (const n of nodes) { this.rows.push(n); list.push(this.row(n)); if (this.open(n)) visit(n.kids); } };
    visit(this.roots);
    this.tree.replaceChildren(...(list.length ? list : [h("p", { className: "hint", textContent: "Nothing drawn yet." })]));
    this.tree.scrollTop = scrollTop;
    const n = this.find(this.chosen);
    if (!(chose || this.tools.frozen()) && this.side.querySelector("input.edit")) return;
    this.paintSide(n);
    const path: Node[] = [];
    for (let p = n; p; p = p.parent) path.unshift(p);
    this.crumbs.replaceChildren(...path.map((p) => { const b = button(p.span?.name ?? p.draw!.call, () => this.choose(p)); b.ariaPressed = String(p === n); return b; }));
    this.applyRewind();
  }

  private row(n: Node): HTMLElement {
    const { draw } = n, arrow = h("u", { textContent: n.kids.length ? (this.open(n) ? "▾" : "▸") : "" });
    arrow.addEventListener("click", (e) => { e.stopPropagation(); this.flip(n); this.paint(); });
    const name = h("span", { className: "what" });
    if (draw) name.append(...this.callText(draw));
    else name.append(h("i", { className: "type", textContent: n.span!.name }), h("small", { textContent: ` ${n.draws.length} draw${n.draws.length === 1 ? "" : "s"}` }));
    const row = h("div", { className: `node${n.key === this.chosen ? " on" : ""}${draw?.off ? " off" : ""}`, style: { paddingLeft: `${6 + n.depth * 13}px` } }, arrow, name, h("small", { className: "cost", textContent: ms(cost(n.draws)) }));
    row.addEventListener("click", () => this.choose(n));
    row.addEventListener("dblclick", () => { if (n.kids.length) { this.flip(n); this.paint(); } else if (draw) this.tools.openSource(draw.file, draw.line); });
    row.addEventListener("pointerenter", () => this.tools.overlay.highlight(n.draws, draw?.call ?? n.span!.name));
    return row;
  }

  private callText(d: Draw): (HTMLElement | string)[] {
    const out: (HTMLElement | string)[] = [];
    if (d.source) out.push(h("img", { src: thumbOf(d.source.canvas) }));
    else if (d.style.colour !== null) out.push(h("em", { style: { background: css(d.style.colour) } }));
    out.push(h("i", { className: "call", textContent: d.call }), "(");
    d.args.forEach((a, i) => { if (i) out.push(", "); out.push(h("i", { className: typeof a === "number" ? "number" : isStr(a) ? "string" : "", textContent: this.argText(d, a) })); });
    out.push(")");
    if (d.on !== this.shot?.screen.canvas) out.push(h("small", { textContent: ` → ${this.nameOf(d.on)}` }));
    return out;
  }

  private nameOf(canvas: Canvas) { return bitmapName(this.tools.held().get(canvas), canvas); }

  private argText(d: Draw, a: Value): string {
    if (d.source && typeof a === "object" && a !== null && !isStr(a) && !Array.isArray(a) && d.args.find((x) => typeof x === "object" && x !== null) === a) return this.nameOf(d.source.canvas);
    return a instanceof MDict ? `{ ${a.size} options }` : text(this.tools.sim(), a).slice(0, 60);
  }

  private key(e: KeyboardEvent) {
    const at = this.rows.findIndex((n) => n.key === this.chosen), n = this.rows[at];
    const go = (to: Node | undefined | null) => { if (to) { this.choose(to); this.tree.querySelector(".on")?.scrollIntoView({ block: "nearest" }); this.tools.overlay.highlight(to.draws, to.draw?.call ?? to.span!.name); } };
    if (e.key === "ArrowDown") go(this.rows[at + 1]);
    else if (e.key === "ArrowUp") go(this.rows[Math.max(0, at - 1)]);
    else if (e.key === "ArrowRight" && n) { if (n.kids.length && !this.open(n)) { this.flip(n); this.paint(); } else go(n.kids[0]); }
    else if (e.key === "ArrowLeft" && n) { if (this.open(n)) { this.flip(n); this.paint(); } else go(n.parent); }
    else if (e.key.toLowerCase() === "h" && n?.draw) this.change(n.draw, (edit) => { edit.off = !edit.off; });
    else if (e.key === "Enter" && n?.draw) this.tools.openSource(n.draw.file, n.draw.line);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  private change(d: Draw, how: (edit: Edit) => void) {
    const edit = this.tools.edits.get(d.site) ?? { args: new Map<number, Value>() };
    how(edit);
    if (!edit.off && edit.colour === undefined && !edit.args.size) this.tools.edits.delete(d.site);
    else this.tools.edits.set(d.site, edit);
    this.tools.act("by hand", `${d.call} at ${d.file}:${d.line} is changed in Elements`);
    this.tools.redraw();
  }

  private paintSide(n: Node | null) {
    if (!n) { this.side.replaceChildren(h("p", { className: "hint", textContent: "Choose a line, or press the arrow button at the top left and point at the watch." })); return; }
    const parts = n.draw ? this.drawSide(n.draw) : this.functionSide(n);
    this.side.replaceChildren(...parts);
  }

  private link(file: string, line: number) {
    const a = h("a", { textContent: `${file}:${line}` });
    a.addEventListener("click", () => this.tools.openSource(file, line));
    return a;
  }

  private functionSide(n: Node): HTMLElement[] {
    const { self, pc } = n.span!, { lines } = this.tools.sim().prg, at = lines.find((l) => l.pc >= pc);
    this.object.set(self === null ? [] : placesIn(this.tools.sim(), self), this.object.opened());
    return [
      h("section", {}, h("header", {}, h("b", { textContent: n.span!.name }), at ? this.link(at.file, at.line) : ""), this.facts([["draws", String(n.draws.length)], ["CPU, drawing", ms(n.draws.reduce((t, d) => t + d.cpuUs, 0))], ["GPU", ms(n.draws.reduce((t, d) => t + d.gpuUs, 0))], ["whole call", ms(n.span!.to - n.span!.from)], ...this.without("without its draws", n.draws)])),
      h("section", {}, h("header", {}, h("b", { textContent: "self" }), h("small", { textContent: self === null ? "" : text(this.tools.sim(), self) })), this.object.body),
    ];
  }

  private facts(list: [string, string | HTMLElement][]) {
    return h("dl", {}, ...list.flatMap(([k, v]) => [h("dt", { textContent: k }), h("dd", {}, v)]));
  }

  private value(shown: string, kind: string, commit?: (typed: string) => void): HTMLElement {
    const out = h("i", { className: `${kind}${commit ? " can" : ""}`, textContent: shown });
    if (commit) out.addEventListener("click", () => editInPlace(out, shown, commit));
    return out;
  }

  private drawSide(d: Draw): HTMLElement[] {
    const { tools } = this, sim = tools.sim(), edit = tools.edits.get(d.site), screen = this.shot!.screen.draws;
    const signature = sim.api.scopes["Toybox.Graphics.Dc"]?.[d.call]?.signature ?? "", names = signature.slice(1, -1).split(", ").filter((name) => name !== "_");
    const line = h("div", { className: "code" }), source = tools.files.get(d.file)?.[d.line - 1]?.trim();
    if (source) code(source, line);
    const on = h("input", { type: "checkbox", checked: !d.off, title: "Untick to stop this line drawing (H)" });
    on.addEventListener("change", () => this.change(d, (e) => { e.off = !on.checked; }));
    const twins = [...this.shot!.screen.draws, ...this.shot!.buffers.flatMap((b) => b.draws)].filter((x) => x.site === d.site);
    const props = d.args.map((a, i): HTMLElement => {
      const typed = typeof a === "number" || isStr(a) || (typeof a === "object" && a !== null && "v" in a && typeof a.v === "number");
      const v = this.value(this.argText(d, a), typeof a === "number" ? "number" : isStr(a) ? "string" : "", typed ? (t) => { try { const now = readAs(sim, t, a); this.change(d, (e) => { e.args.set(i, now); }); } catch {} } : undefined);
      return h("div", { className: edit?.args.has(i) ? "changed" : "" }, h("i", { className: "prop", textContent: names[i] || `arg ${i + 1}` }), ": ", v);
    });
    const { style } = d, state: HTMLElement[] = [];
    if (style.colour !== null) {
      const c = style.colour, hexed = `#${(c & 0xffffff).toString(16).padStart(6, "0")}`, well = h("input", { type: "color", value: hexed });
      const set = (t: string) => { if (/^#[\da-f]{6}$/i.test(t)) this.change(d, (e) => { e.colour = ((c & 0xff000000) | Number.parseInt(t.slice(1), 16)) >>> 0; }); };
      well.addEventListener("change", () => set(well.value));
      state.push(h("div", { className: edit?.colour !== undefined ? "changed" : "" }, h("i", { className: "prop", textContent: "colour" }), ": ", well, this.value(hexed, "string", set), c >>> 24 === 255 ? "" : ` at ${Math.round((c >>> 24) / 2.55)}%`));
    }
    const plainProp = (k: string, v: string | null) => { if (v) state.push(h("div", {}, h("i", { className: "prop", textContent: k }), ": ", this.value(v, "atom"))); };
    plainProp("pen width", style.pen === null ? null : `${style.pen} px`);
    plainProp("blend", style.blend);
    plainProp("clip", style.clip);
    plainProp("anti-alias", style.smooth ? "on" : null);
    const out = [h("section", {}, h("header", {}, on, h("b", { textContent: twins.length > 1 ? `Runs ${twins.length} times this frame` : "Runs once this frame" }), this.link(d.file, d.line)), line, h("div", { className: "props" }, ...props), d.facts.length ? h("ul", { className: "does" }, ...d.facts.map((f) => h("li", { textContent: f }))) : "")];
    if (edit) out[0]!.append(button("Undo my changes", () => { tools.edits.delete(d.site); tools.redraw(); }));
    if (state.length) out.push(h("section", {}, h("header", {}, h("b", { textContent: "Set on the screen before this draw" })), h("div", { className: "props" }, ...state)));
    if (this.point) out.push(this.stackAt(this.point));
    if (d.source) {
      const { canvas } = d.source, built = this.shot!.buffers.some((b) => b.canvas === canvas && b.draws.length), picture = h("canvas", { className: "source" });
      paintPixels(picture, canvas);
      out.push(h("section", {}, h("header", {}, h("b", { textContent: this.nameOf(canvas) }), h("small", { textContent: `${canvas.w} × ${canvas.h}` })), picture, built ? button("See how it was built", () => tools.openLayers(canvas)) : ""));
    }
    out.push(this.box(d, screen, twins));
    return out;
  }

  private stackAt({ x, y }: { x: number; y: number }): HTMLElement {
    let covered = false;
    const rows = [...this.shot!.screen.draws].reverse().filter((d) => inside(d, x, y) !== 0).map((d) => {
      const c = inside(d, x, y), row = h("div", { className: `under${covered ? " covered" : ""}` }, h("em", { style: { background: css(c) } }), h("span", { textContent: `${d.fn} ${d.call}` }), this.link(d.file, d.line));
      row.addEventListener("pointerenter", () => this.tools.overlay.highlight([d], d.call));
      row.addEventListener("click", (e) => { if (!(e.target instanceof HTMLAnchorElement)) this.chooseDraw(d, true); });
      if (c >>> 24 === 255) covered = true;
      return row;
    });
    return h("section", {}, h("header", {}, h("b", { textContent: `Painted at ${x}, ${y}` }), h("small", { textContent: "top first" })), ...rows);
  }

  private without(what: string, draws: Draw[]): [string, string][] {
    return [[what, `${ms(playFrame(this.shot!.plan).us)} → ${ms(usWithout(this.shot!, draws))}`]];
  }

  private box(d: Draw, screen: Draw[], twins: Draw[]): HTMLElement {
    const { w, h: hgt } = d.on;
    let seen = d.touched;
    if (d.on === this.shot!.screen.canvas && !d.off) {
      seen = 0;
      const over = new Uint8Array(w * hgt);
      for (const o of screen.slice(screen.indexOf(d) + 1)) for (let i = 0; i < o.px.length; i++) if (o.px[i]! >>> 24 === 255) over[(o.y + Math.floor(i / o.w)) * w + o.x + (i % o.w)] = 1;
      for (let y = d.y; y < d.y + d.h; y++) for (let x = d.x; x < d.x + d.w; x++) if (inside(d, x, y) && !over[y * w + x]) seen++;
    }
    return h("section", {}, h("header", {}, h("b", { textContent: "Layout and cost" })), this.facts([
      ["place", `${d.x}, ${d.y}`], ["size", `${d.w} × ${d.h}`], ["paints", `${d.touched} pixels, ${((d.touched / (w * hgt)) * 100).toFixed(1)}%`],
      ["still visible", d.touched ? `${Math.round((seen / d.touched) * 100)}%` : "nothing"], ["CPU", ms(d.cpuUs)], ...(d.waitUs ? [["waits for the GPU", ms(d.waitUs)] as [string, string]] : []), ["GPU", ms(d.gpuUs)],
      ...(d.off ? [] : this.without("frame without it", [d])), ...(d.off || twins.length < 2 ? [] : this.without(`without all ${twins.length}`, twins)),
    ]), h("small", { textContent: "Times are the simulator's estimates for the watch." }));
  }
}
