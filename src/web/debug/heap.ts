import { plain } from "../../sim/debug.ts";
import { LEAKED, type Simulator } from "../../sim/sim.ts";
import { h, hue, kb } from "./dom.ts";

const EVERY_MS = 700;
const ROWS = 14;
const WORTH_A_ROW = 0.01;

export interface HeapPart { name: string; bytes: number; count?: number }
export interface HeapUse { used: number; peak: number; limit: number; holders: HeapPart[]; kinds: HeapPart[] }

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
  const holders = new Map<string, number>(), kinds = new Map<string, HeapPart & { count: number }>();
  const used = sim.memoryUsed((holder, kind, bytes) => {
    const path = plain(holder), of = kinds.get(kind) ?? { name: kind, bytes: 0, count: 0 };
    holders.set(path, (holders.get(path) ?? 0) + bytes);
    of.bytes += bytes;
    of.count++;
    kinds.set(kind, of);
  });
  const { code, data } = sim.loadedBytes();
  const fixed = [{ name: "code", bytes: code }, { name: "constants and class tables", bytes: data }, { name: "the system's own", bytes: sim.mem.base }];
  return { used, peak: sim.peakHeap, limit: sim.memoryLimit(), holders: largest([...fixed, ...foldSmall(holders, used * WORTH_A_ROW)]), kinds: largest(kinds.values()) };
}

const colour = (name: string) => `hsl(${hue(name)} 70% 60%)`;

function rows(parts: HeapPart[]): HTMLElement[] {
  const most = parts[0]?.bytes ?? 1, small = parts.slice(ROWS);
  const row = ({ name, bytes, count }: HeapPart) => h("div", { className: "spent" }, h("i", { style: { width: `${(bytes / most) * 100}%`, background: colour(name) } }),
    h("span", { textContent: name }), h("small", { textContent: count ? `× ${count}` : "" }), h("small", { textContent: kb(bytes) }));
  return [...parts.slice(0, ROWS).map(row), ...(small.length ? [h("div", { className: "sum", textContent: `${small.length} smaller, ${kb(small.reduce((sum, p) => sum + p.bytes, 0))}` })] : [])];
}

export class HeapView {
  private sum = h("div", { className: "sum" });
  private meter = h("div", { className: "meter" });
  private holders = h("div");
  private kinds = h("div");
  private leaks = h("div");
  readonly head = h("div", {}, this.sum, this.meter);
  readonly body = h("div", {}, h("div", { className: "tables" },
    h("div", {}, h("h3", { textContent: "App memory, by what holds it" }), this.holders),
    h("div", {}, h("h3", { textContent: "Objects, by type" }), this.kinds)), this.leaks);
  private at = -Infinity;
  private of: Simulator | null = null;

  show(sim: Simulator) {
    const now = performance.now();
    if (sim === this.of && now - this.at < EVERY_MS) return;
    this.at = now;
    this.of = sim;
    const { used, peak, limit, holders, kinds } = heapUse(sim);
    this.sum.replaceChildren(h("b", { textContent: `About ${kb(used)} of ${kb(limit)} of app memory.` }), ` The most so far was ${kb(peak)}.`);
    this.meter.replaceChildren(...holders.map(({ name, bytes }) => h("i", { title: `${name}: ${kb(bytes)}`, style: { width: `${(bytes / Math.max(used, limit)) * 100}%`, background: colour(name) } })));
    this.holders.replaceChildren(...rows(holders));
    this.kinds.replaceChildren(...rows(kinds));
    const told = holders.some((p) => p.name.split(".")[0] === LEAKED) ? sim.warnings.filter((w) => w.kind === "leak") : [];
    this.leaks.replaceChildren(...told.map((w) => h("p", { className: "leak", textContent: w.text })));
  }
}
