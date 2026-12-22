import { parseValues, render } from "../../sim/debug.ts";
import type { Simulator } from "../../sim/sim.ts";
import { type Fn, isFn, isStr, MClass, MDict, MFloat, MMethod, MModule, MObj, type Value } from "../../vm/values.ts";
import { editInPlace, h, plain } from "./dom.ts";

interface Place {
  name: string;
  get(): Value;
  set?(v: Value): void;
}

const MOST_KIDS = 300;

export const text = (sim: Simulator, v: Value, depth = 0) => (Array.isArray(v) && v.length > 12 ? `array of ${v.length}` : plain(render(sim.vm, v, depth)).slice(0, 200));

const variables = (m: MModule) => [...m.members].filter(([, x]) => !isFn(x) && !(x instanceof MClass) && !(x instanceof MModule)) as [number, Value][];

export function placesIn(sim: Simulator, v: Value): Place[] {
  const { vm } = sim;
  if (v instanceof MObj) return [...v.f.keys()].map((k) => ({ name: plain(vm.symName(k)), get: () => v.f.get(k) ?? null, set: (x: Value) => { v.f.set(k, x); } })).sort((a, b) => a.name.localeCompare(b.name));
  if (Array.isArray(v)) return v.slice(0, MOST_KIDS).map((_, i) => ({ name: `[${i}]`, get: () => v[i] ?? null, set: (x: Value) => { v[i] = x; } }));
  if (v instanceof MDict) return v.entries().slice(0, MOST_KIDS).map(([k]) => ({ name: `[${render(vm, k, 0)}]`, get: () => v.get(k), set: (x: Value) => { v.put(k, x); } }));
  if (v instanceof MModule) return variables(v).map(([k]) => ({ name: plain(vm.symName(k)), get: () => v.members.get(k) as Value, set: (x: Value) => { v.members.set(k, x); } }));
  return [];
}

function methodsOf(sim: Simulator, v: Value): Map<string, Fn> {
  const out = new Map<string, Fn>();
  const add = (members: Map<number, Value | Fn>) => { for (const [k, x] of members) { const name = plain(sim.vm.symName(k)); if (isFn(x) && !out.has(name)) out.set(name, x as Fn); } };
  if (v instanceof MObj) for (let c: MClass | null = v.cls; c; c = c.parent) add(c.members);
  if (v instanceof MModule) add(v.members);
  return out;
}

export function modules(sim: Simulator): MModule[] {
  return [...new Set(sim.vm.moduleByOffset.values())].filter((m) => m.name !== "globals" && variables(m).length > 0);
}

function rootsOf(sim: Simulator, scope: Map<string, Value>): Map<string, () => Value> {
  const top = sim.views.at(-1), self = scope.get("self");
  const out = new Map<string, () => Value>([["view", () => top?.view ?? null], ["delegate", () => top?.delegate ?? null], ["app", () => sim.app as Value]]);
  for (const m of sim.vm.moduleByOffset.values()) out.set(m.name, () => m);
  for (const p of placesIn(sim, sim.vm.globals)) out.set(p.name, p.get);
  if (self !== undefined) for (const p of placesIn(sim, self)) out.set(p.name, p.get);
  for (const [name, v] of scope) out.set(name, () => v);
  return out;
}

const PART = /^(?:\.?([A-Za-z_$][\w$]*)|\[\s*(-?\d+|"[^"]*"|:\w+)\s*\])/;

function walk(sim: Simulator, path: string, scope: Map<string, Value>): { place: Place; rest: string; owner: Value } {
  let rest = path.trim(), owner: Value = null, place: Place | null = null, at = "";
  for (;;) {
    const m = PART.exec(rest);
    if (!m) break;
    const name = m[1] ?? `[${m[2]}]`;
    let next: Place | undefined;
    if (!place) {
      const get = rootsOf(sim, scope).get(name);
      next = get && { name, get };
    } else {
      owner = place.get();
      if (owner === null) throw new Error(`${at} is null`);
      next = placesIn(sim, owner).find((p) => p.name === name);
      const method = next ? undefined : methodsOf(sim, owner).get(name);
      if (method !== undefined) { const bound = new MMethod(method, owner); next = { name, get: () => bound }; }
    }
    if (!next) throw new Error(place ? `${at} has no ${name}` : `${name} is not defined`);
    place = next;
    at += m[0];
    rest = rest.slice(m[0].length);
  }
  if (!place) throw new Error(`can't read "${path}"`);
  return { place, rest: rest.trim(), owner };
}

const literal = (sim: Simulator, source: string): Value | undefined => {
  try {
    const values = parseValues(sim.vm, source);
    return values.length === 1 ? values[0] : undefined;
  } catch {
    return undefined;
  }
};

// A number typed for a Float stays a Float.
export function readAs(sim: Simulator, source: string, was: Value): Value {
  const v = literal(sim, source);
  if (v === undefined) throw new Error(`can't read "${source}" as a value`);
  return was instanceof MFloat && typeof v === "number" ? new MFloat(v) : v;
}

export function evaluate(sim: Simulator, source: string, scope: Map<string, Value>): Value {
  const value = (part: string): Value => {
    const plainValue = literal(sim, part);
    return plainValue !== undefined ? plainValue : evaluate(sim, part, scope);
  };
  if (literal(sim, source) !== undefined) return literal(sim, source)!;
  const { place, rest } = walk(sim, source, scope);
  if (!rest) return place.get();
  const assign = /^=(?!=)\s*(.+)$/s.exec(rest);
  if (assign) {
    if (!place.set) throw new Error(`${place.name} can't be changed`);
    const was = place.get(), now = value(assign[1]!);
    place.set(was instanceof MFloat && typeof now === "number" ? new MFloat(now) : now);
    return place.get();
  }
  const call = /^\((.*)\)$/s.exec(rest);
  if (!call) throw new Error(`I can read a path, call a method or set a value, but not "${rest}"`);
  const target = place.get();
  if (!(target instanceof MMethod)) throw new Error(`${place.name} is not a method`);
  const args = call[1]!.trim() ? call[1]!.split(/,(?![^[("]*[\])"])/).map((a) => value(a.trim())) : [];
  return sim.callback(`console ${place.name}`, () => sim.vm.callValue(target, args)) as Value;
}

export function complete(sim: Simulator, source: string, scope: Map<string, Value>): { from: number; names: string[] } {
  const m = /([\w$.[\]":]*?)\.?([\w$]*)$/.exec(source)!, typed = m[2]!, dotted = m[0].slice(0, m[0].length - typed.length).endsWith(".");
  let names: string[] = [];
  if (!dotted) names = m[1] ? [] : [...rootsOf(sim, scope).keys()];
  else try {
    const v = walk(sim, m[1]!, scope).place.get();
    names = [...placesIn(sim, v).map((p) => p.name).filter((n) => !n.startsWith("[")), ...[...methodsOf(sim, v).keys()].filter((n) => !n.startsWith("<")).map((n) => `${n}()`)];
  } catch {}
  return { from: source.length - typed.length, names: [...new Set(names)].filter((n) => n.startsWith(typed) && n !== typed).slice(0, 14) };
}

interface Row extends Place {
  root: HTMLElement;
  out: HTMLElement;
  box: HTMLElement;
  shown: string | null;
  holds: Value;
  kids: Row[] | null;
}

const kindOf = (v: Value) => (v === null ? "null" : isStr(v) ? "string" : typeof v === "number" || v instanceof MFloat ? "number" : typeof v === "boolean" ? "boolean" : "object");

export class ObjectTree {
  readonly body = h("div", { className: "tree" });
  private roots: Row[] = [];

  constructor(private sim: () => Simulator, private changed: () => void = () => {}) {}

  set(places: Place[], open: string[] = []) {
    this.roots = places.map((p) => this.row(p));
    this.body.replaceChildren(...this.roots.map((r) => r.root));
    for (const r of this.roots) if (open.includes(r.name)) this.toggle(r);
    this.refresh();
  }

  refresh() { for (const r of this.roots) this.update(r); }

  opened() { return this.roots.filter((r) => r.kids).map((r) => r.name); }

  private row(place: Place): Row {
    const out = h("code"), box = h("div", { className: "kids" }), line = h("div", { className: "value" }, h("span", { textContent: place.name }), out);
    const row: Row = { ...place, root: h("div", {}, line, box), out, box, shown: null, holds: null, kids: null };
    line.addEventListener("click", (e) => { if (!(e.target instanceof HTMLInputElement)) this.toggle(row); });
    out.addEventListener("dblclick", (e) => { e.stopPropagation(); this.edit(row); });
    return row;
  }

  private opens(v: Value) {
    return v instanceof MObj ? v.f.size > 0 : v instanceof MModule || (Array.isArray(v) && v.length > 0) || (v instanceof MDict && v.size > 0);
  }

  private toggle(row: Row) {
    const v = row.get();
    row.root.classList.toggle("open", !row.kids && this.opens(v));
    if (row.kids || !this.opens(v)) { row.kids = null; row.box.replaceChildren(); return; }
    row.holds = v;
    row.kids = placesIn(this.sim(), v).map((p) => this.row(p));
    row.box.replaceChildren(...row.kids.map((k) => k.root));
    for (const k of row.kids) this.update(k);
  }

  private edit(row: Row) {
    const was = row.get(), { set } = row;
    if (!set || this.opens(was)) return;
    if (typeof was === "boolean") { set(!was); this.update(row); this.changed(); return; }
    editInPlace(row.out, text(this.sim(), was), (typed) => {
      try { set(readAs(this.sim(), typed, was)); } catch { return; }
      this.update(row);
      this.changed();
    });
  }

  private update(row: Row) {
    const v = row.get();
    if (row.kids && v !== row.holds) { this.toggle(row); this.toggle(row); }
    const now = text(this.sim(), v);
    if (now !== row.shown) {
      const first = row.shown === null;
      row.shown = row.out.textContent = now;
      row.out.className = kindOf(v);
      row.root.classList.toggle("opens", this.opens(v));
      if (!first) row.out.animate([{ background: "#7c5cc4" }, { background: "transparent" }], 700);
    }
    if (row.kids) for (const k of row.kids) this.update(k);
  }
}

export class ApplicationTab {
  private objects: ObjectTree;
  private saved: ObjectTree;
  readonly body: HTMLElement;
  private of: Simulator | null = null;
  private savedKeys = "";

  constructor(private sim: () => Simulator, changed: () => void) {
    this.objects = new ObjectTree(sim, changed);
    this.saved = new ObjectTree(sim, changed);
    const none = h("p", { className: "hint", textContent: "The app has saved nothing." });
    this.body = h("div", { className: "application" }, h("h3", { textContent: "Objects" }), this.objects.body, h("h3", { textContent: "Storage" }), this.saved.body, none);
  }

  show() {
    const sim = this.sim();
    if (sim !== this.of) {
      this.of = sim;
      this.savedKeys = "";
      this.objects.set([
        { name: "view", get: () => sim.views.at(-1)?.view ?? null },
        { name: "delegate", get: () => sim.views.at(-1)?.delegate ?? null },
        { name: "app", get: () => sim.app as Value },
        ...modules(sim).map((m) => ({ name: m.name, get: () => m })),
      ], ["view"]);
    }
    const keys = [...sim.storage.keys()].join("\n");
    if (keys !== this.savedKeys) {
      this.savedKeys = keys;
      this.saved.set([...sim.storage.keys()].map((k) => ({ name: k, get: () => sim.storage.get(k) ?? null, set: (v) => { sim.storage.set(k, v); } })));
    }
    (this.body.lastElementChild as HTMLElement).hidden = keys !== "";
    this.objects.refresh();
    this.saved.refresh();
  }
}
