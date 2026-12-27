import type { Simulator } from "../../sim/sim.ts";
import { isStr, MChar, MDict, MDouble, MFloat, MLong, MModule, MObj, StoredObject, type Value } from "../../vm/values.ts";
import { editInPlace, h, onEdit } from "./dom.ts";
import type { Action } from "../tape.ts";
import type { ProcessList } from "./processes.ts";
import { modules, type Place, placesIn, readAs, text } from "./values.ts";

export type Put = Extract<Action, ["put", ...unknown[]]>;
export type Changed = (what: string, put: Put | null) => void;

interface Row extends Place {
  up: Row | null;
  root: HTMLElement;
  out: HTMLElement;
  box: HTMLElement;
  shown: string | null;
  holds: Value;
  kids: Row[] | null;
}

export function typeName(v: Value): string {
  if (v === null) return "null";
  if (isStr(v)) return "String";
  if (typeof v === "number") return "Number";
  if (typeof v === "boolean") return "Boolean";
  if (v instanceof Uint8Array) return "ByteArray";
  if (Array.isArray(v)) return `Array (${v.length})`;
  if (v instanceof MDict) return `Dictionary (${v.size})`;
  return v instanceof MFloat ? "Float" : v instanceof MLong ? "Long" : v instanceof MDouble ? "Double" : v instanceof MChar ? "Char" : v instanceof StoredObject ? v.className.split(".").pop()! : "Object";
}

const kindOf = (v: Value) => (v === null ? "null" : isStr(v) ? "string" : typeof v === "number" || v instanceof MFloat ? "number" : typeof v === "boolean" ? "boolean" : "object");

export class ObjectTree {
  readonly body = h("div", { className: "tree" });
  private roots: Row[] = [];

  constructor(private sim: () => Simulator, private changed: Changed = () => {}) {}

  set(places: Place[], open: string[] = []) {
    this.roots = places.map((p) => this.row(p, null));
    this.body.replaceChildren(...this.roots.map((r) => r.root));
    for (const r of this.roots) if (open.includes(r.name)) this.toggle(r);
    this.refresh();
  }

  refresh() { for (const r of this.roots) this.update(r); }

  opened() { return this.roots.filter((r) => r.kids).map((r) => r.name); }

  private row(place: Place, up: Row | null): Row {
    const out = h("code"), box = h("div", { className: "kids" }), line = h("div", { className: "value" }, h("span", { textContent: place.name }), out);
    const row: Row = { ...place, up, root: h("div", {}, line, box), out, box, shown: null, holds: null, kids: null };
    line.addEventListener("click", (e) => { if (!(e.target instanceof HTMLInputElement)) this.toggle(row); });
    onEdit(out, (e) => { if (!row.set || this.opens(row.get())) return; e.stopPropagation(); this.edit(row); });
    return row;
  }

  private opens(v: Value) {
    return v instanceof MObj ? v.f.size > 0 : v instanceof MModule || ((Array.isArray(v) || v instanceof Uint8Array) && v.length > 0) || (v instanceof MDict && v.size > 0);
  }

  private toggle(row: Row) {
    const v = row.get();
    row.root.classList.toggle("open", !row.kids && this.opens(v));
    if (row.kids || !this.opens(v)) { row.kids = null; row.box.replaceChildren(); return; }
    row.holds = v;
    row.kids = placesIn(this.sim(), v).map((p) => this.row(p, row));
    row.box.replaceChildren(...row.kids.map((k) => k.root));
    for (const k of row.kids) this.update(k);
  }

  private edit(row: Row) {
    const was = row.get(), { set } = row;
    if (!set || this.opens(was)) return;
    if (typeof was === "boolean") { set(!was); this.update(row); this.changed(`${row.name} = ${!was}`, this.put(row, String(!was))); return; }
    editInPlace(row.out, text(this.sim(), was), (typed) => {
      try { set(readAs(this.sim(), typed, was)); } catch { return; }
      this.update(row);
      this.changed(`${row.name} = ${typed}`, this.put(row, typed));
    });
  }

  // The nearest object around the value and the way in from there, which a replay can find again.
  private put(row: Row, typed: string): Put | null {
    const path: string[] = [], sim = this.sim();
    for (let at = row; at.up; at = at.up) {
      const { holds } = at.up;
      path.unshift(at.name);
      if (holds instanceof MModule) return ["put", holds.path, path, typed];
      if (holds instanceof MObj) return sim.objectWithId(holds.id) === holds ? ["put", holds.id, path, typed] : null;
    }
    return null;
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
  readonly body: HTMLElement;
  private of: Simulator | null = null;

  constructor(private sim: () => Simulator, changed: Changed, private processes: ProcessList) {
    this.objects = new ObjectTree(sim, changed);
    this.body = h("div", { className: "application" }, processes.body, h("h3", { textContent: "Objects" }), this.objects.body);
  }

  show() {
    const sim = this.sim();
    if (sim !== this.of) {
      this.of = sim;
      this.objects.set([
        { name: "view", get: () => sim.views.at(-1)?.view ?? null },
        { name: "delegate", get: () => sim.views.at(-1)?.delegate ?? null },
        { name: "app", get: () => sim.app as Value },
        ...modules(sim).map((m) => ({ name: m.name, get: () => m })),
      ], ["view"]);
    }
    this.objects.refresh();
    this.processes.show();
  }
}
