import { plain } from "../../sim/debug.ts";
import { LEAKED, type Simulator } from "../../sim/sim.ts";
import type { Value } from "../../vm/values.ts";
import { button, h, hue, iconButton, kb } from "./dom.ts";
import { type Changed, ObjectTree } from "./objects.ts";
import type { Place } from "./values.ts";

const EVERY_MS = 700;
const ROWS = 14;
const WORTH_A_ROW = 0.01;
const MOST_LISTED = 200;

export interface HeapPart { name: string; bytes: number; count?: number }
export interface HeapThing { path: string; kind: string; bytes: number; value: Value }
export interface HeapUse { used: number; peak: number; limit: number; holders: HeapPart[]; kinds: HeapPart[]; things: HeapThing[] }
export interface Picked { by: "holder" | "kind"; name: string }

const largest = (parts: Iterable<HeapPart>) => [...parts].sort((a, b) => b.bytes - a.bytes);

export function foldSmall(byPath: Map<string, number>, least: number): HeapPart[] {
  const left = new Map(byPath);
  for (const path of [...left.keys()].sort((a, b) => b.split(".").length - a.split(".").length)) {
    const parent = path.slice(0, path.lastIndexOf(".")), bytes = left.get(path)!;
    if (bytes >= least || !left.has(parent)) continue;
    left.set(parent, left.get(parent)! + bytes);
    left.delete(path);
  }
  return [...left].map(([name, bytes]) => ({ name, bytes }));
}

export function heapUse(sim: Simulator): HeapUse {
  const holders = new Map<string, number>(), kinds = new Map<string, HeapPart & { count: number }>(), things: HeapThing[] = [];
  const used = sim.memoryUsed((holder, kind, bytes, value) => {
    const path = plain(holder), of = kinds.get(kind) ?? { name: kind, bytes: 0, count: 0 };
    holders.set(path, (holders.get(path) ?? 0) + bytes);
    of.bytes += bytes;
    of.count++;
    kinds.set(kind, of);
    things.push({ path, kind, bytes, value: value as Value });
  });
  const { code, data } = sim.loadedBytes();
  const fixed = [{ name: "code", bytes: code }, { name: "constants and class tables", bytes: data }, { name: "the system's own", bytes: sim.systemHeap() }];
  return { used, peak: sim.peakHeap, limit: sim.memoryLimit(), holders: largest([...fixed, ...foldSmall(holders, used * WORTH_A_ROW)]), kinds: largest(kinds.values()), things };
}

// A path names one object, but a root such as "view" or "leaked" can name several.
export function pickedThings({ things }: HeapUse, { by, name }: Picked): HeapThing[] {
  if (by === "kind") return things.filter((t) => t.kind === name).sort((a, b) => b.bytes - a.bytes);
  const at = things.filter((t) => t.path === name);
  return name.includes(".") ? at.slice(0, 1) : at;
}

const colour = (name: string) => `hsl(${hue(name)} 70% 60%)`;

export class HeapView {
  private sum = h("div", { className: "sum" });
  private meter = h("div", { className: "meter" });
  private holders = h("div");
  private kinds = h("div");
  private leaks = h("div");
  private about = h("span");
  private tree: ObjectTree;
  private inside: HTMLElement;
  readonly head = h("div", {}, this.sum, this.meter);
  readonly body: HTMLElement;
  private at = -Infinity;
  private of: Simulator | null = null;
  private use: HeapUse | null = null;
  private picked: Picked | null = null;
  private whole = { holder: false, kind: false };

  constructor(sim: () => Simulator, changed: Changed) {
    this.tree = new ObjectTree(sim, changed);
    this.inside = h("div", { className: "inside", hidden: true }, h("h3", {}, this.about, iconButton("close", "Close", () => { this.close(); this.list(); })), this.tree.body);
    this.body = h("div", {}, h("div", { className: "tables" },
      h("div", {}, h("h3", { textContent: "App memory, by what holds it" }), this.holders),
      h("div", {}, h("h3", { textContent: "Objects, by type" }), this.kinds)), this.inside, this.leaks);
    this.body.addEventListener("pointerdown", () => { this.at = performance.now(); });
  }

  show(sim: Simulator) {
    const now = performance.now();
    if (sim !== this.of) this.close();
    else if (now - this.at < EVERY_MS) return;
    this.at = now;
    this.of = sim;
    this.use = heapUse(sim);
    const { used, peak, limit, holders } = this.use;
    this.sum.replaceChildren(h("b", { textContent: `About ${kb(used)} of ${kb(limit)} of app memory.` }), ` The most so far was ${kb(peak)}.`);
    this.meter.replaceChildren(...holders.map(({ name, bytes }) => h("i", { title: `${name}: ${kb(bytes)}`, style: { width: `${(bytes / Math.max(used, limit)) * 100}%`, background: colour(name) } })));
    this.list();
    this.tree.refresh();
    const told = holders.some((p) => p.name.split(".")[0] === LEAKED) ? sim.warnings.filter((w) => w.kind === "leak") : [];
    this.leaks.replaceChildren(...told.map((w) => h("p", { className: "leak", textContent: w.text })));
  }

  private list() {
    this.holders.replaceChildren(...this.rows("holder", this.use!.holders));
    this.kinds.replaceChildren(...this.rows("kind", this.use!.kinds));
  }

  private rows(by: Picked["by"], parts: HeapPart[]): HTMLElement[] {
    const most = parts[0]?.bytes ?? 1, first = this.whole[by] ? parts : parts.slice(0, ROWS), small = parts.slice(ROWS);
    const row = ({ name, bytes, count }: HeapPart) => {
      const root = h("div", { className: "spent" }, h("i", { style: { width: `${(bytes / most) * 100}%`, background: colour(name) } }),
        h("span", { textContent: name }), h("small", { textContent: count ? `× ${count}` : "" }), h("small", { textContent: kb(bytes) }));
      if (!pickedThings(this.use!, { by, name }).length) return root;
      const on = this.picked?.by === by && this.picked.name === name;
      root.classList.add("opens");
      root.classList.toggle("on", on);
      root.addEventListener("click", () => { if (on) this.close(); else this.open({ by, name }); this.list(); });
      return root;
    };
    const rest = button(this.whole[by] ? "Show fewer" : `${small.length} smaller, ${kb(small.reduce((sum, p) => sum + p.bytes, 0))}`, () => { this.whole[by] = !this.whole[by]; this.list(); });
    return [...first.map(row), ...(small.length ? [rest] : [])];
  }

  private open(picked: Picked) {
    const all = pickedThings(this.use!, picked), listed = all.slice(0, MOST_LISTED);
    this.picked = picked;
    this.about.textContent = `${picked.name}${all.length > 1 ? `, ${listed.length < all.length ? `the largest ${listed.length} of ` : ""}${all.length} when you clicked` : ""}`;
    const places = listed.map(({ path, bytes, value }): Place => ({ name: `${path}, ${kb(bytes)}`, get: () => value }));
    this.tree.set(places, places.length === 1 ? [places[0]!.name] : []);
    this.inside.hidden = false;
    this.inside.scrollIntoView({ block: "nearest" });
  }

  private close() {
    this.picked = null;
    this.tree.set([]);
    this.inside.hidden = true;
  }
}
