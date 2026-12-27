import { parseValues } from "../../sim/debug.ts";
import { type Simulator, valueToJson } from "../../sim/sim.ts";
import { storageKey, storedKey } from "../../toybox/ui.ts";
import { isStr, MDict, MSym, StoredObject, type Value } from "../../vm/values.ts";
import { storedObjectBytes } from "../../toybox/ui.ts";
import { button, h, iconButton, kb } from "./dom.ts";
import { ObjectTree, typeName } from "./objects.ts";

const SETTING = "prop:";
const SURE_FOR_MS = 3000;

export interface StorageHooks {
  save(): void;
  setting(name: string, ...value: [unknown?]): void;
  restart(): void;
}

interface Item {
  root: HTMLElement;
  kind: HTMLElement;
  size: HTMLElement;
  tree: ObjectTree;
  name: string;
  get(): Value;
}

function typed(sim: Simulator, source: string): Value {
  try {
    const [value, ...more] = parseValues(sim.vm, source);
    if (value !== undefined && !more.length && !(value instanceof MSym)) return value;
  } catch {}
  return source;
}

function bytesOf(v: Value): number {
  if (isStr(v)) return new TextEncoder().encode(String(v)).length + 3;
  if (v instanceof Uint8Array) return v.length + 5;
  if (v instanceof StoredObject) return storedObjectBytes(v) + 5;
  if (Array.isArray(v)) return v.reduce((sum: number, x) => sum + bytesOf(x), 5);
  if (v instanceof MDict) return v.entries().reduce((sum, [k, x]) => sum + bytesOf(k) + bytesOf(x), 5);
  return v === null ? 1 : typeof v === "boolean" ? 2 : 5;
}

export class StorageTab {
  private find = h("input", { placeholder: "Filter", spellcheck: false });
  private key = h("input", { placeholder: "Key", spellcheck: false });
  private value = h("input", { placeholder: "Value: 3, 1.5, true, \"text\", [1, 2]", spellcheck: false });
  private head = h("div", { className: "sum" });
  private rows = h("div", { className: "rows" });
  private clear: HTMLButtonElement;
  private items: Item[] = [];
  private of: Simulator | null = null;
  private shape = "";
  readonly body: HTMLElement;

  constructor(private sim: () => Simulator, private hooks: StorageHooks) {
    let sure = 0;
    this.clear = button("Clear all", () => {
      if (performance.now() > sure) {
        sure = performance.now() + SURE_FOR_MS;
        this.clear.textContent = "Click again to clear";
        setTimeout(() => { this.clear.textContent = "Clear all"; }, SURE_FOR_MS);
        return;
      }
      sure = 0;
      this.clear.textContent = "Clear all";
      this.sim().storage.clear();
      this.changed();
    }, "Deletes everything the app saved, and puts its settings back to their defaults");
    const copyAll = async () => {
      try {
        // A page on plain http has no navigator.clipboard.
        await navigator.clipboard.writeText(JSON.stringify(Object.fromEntries([...this.sim().storage].map(([k, v]) => [k, valueToJson(v)])), null, 2));
        return "Copied";
      } catch {
        return "The browser refused";
      }
    };
    const copy = button("Copy JSON", async (b) => {
      b.textContent = await copyAll();
      setTimeout(() => { b.textContent = "Copy JSON"; }, 1500);
    }, "Copies it in the form mj's --seed reads");
    const add = h("form", { className: "add" }, this.key, this.value, h("button", { type: "submit", textContent: "Add to Storage" }));
    add.addEventListener("submit", (e) => { e.preventDefault(); this.add(); });
    this.find.addEventListener("input", () => this.filter());
    this.body = h("div", { className: "storage" },
      h("div", { className: "tools" }, this.find, copy, this.clear, button("Restart app", () => hooks.restart(), "Opens the app again with this storage, for values it only reads at the start")),
      this.head, this.rows, add);
  }

  show() {
    const sim = this.sim(), saved = [...sim.storage.keys()];
    const keys = saved.filter((k) => !k.startsWith(SETTING));
    const settings = [...new Set([...sim.propertyDefaults.keys(), ...saved.filter((k) => k.startsWith(SETTING)).map((k) => k.slice(SETTING.length))])];
    const shape = JSON.stringify([keys, settings]);
    if (sim !== this.of || shape !== this.shape) {
      this.of = sim;
      this.shape = shape;
      const stored = keys.map((k) => {
        const key = storedKey(k);
        return this.item(isStr(key) ? String(key) : sim.vm.str(key), typeName(key), () => sim.storage.get(k) ?? null, (v) => { sim.storage.set(k, v); }, () => { sim.storage.delete(k); this.changed(); }, "Delete");
      });
      const setting = (name: string) => {
        const get = () => sim.storage.get(SETTING + name) ?? sim.propertyDefaults.get(name) ?? null, inXml = sim.propertyDefaults.has(name);
        return this.item(name, "String", get, (v) => { sim.storage.set(SETTING + name, v); }, () => { this.hooks.setting(name); this.show(); }, inXml ? "Back to its default" : "Delete", () => { this.hooks.setting(name, valueToJson(get())); this.show(); });
      };
      const [set, old] = [true, false].map((inXml) => settings.filter((name) => sim.propertyDefaults.has(name) === inXml).map(setting)) as [Item[], Item[]];
      this.items = [...stored, ...set, ...old];
      const section = (name: string, about: string, items: Item[], none: string) => [
        h("div", { className: "store" }, h("b", { textContent: name }), h("small", { textContent: about })),
        ...(items.length ? [h("div", { className: "head" }, ...["Key", "Type", "Value", "Size", ""].map((t) => h("span", { textContent: t }))), ...items.map((i) => i.root)] : [h("p", { className: "hint", textContent: none })]),
      ];
      this.rows.replaceChildren(
        ...section("Application.Storage", "What the app saves for itself.", stored, "The app has saved nothing yet."),
        ...section("Application.Properties", "Its settings, which people change in Garmin Connect. A change here calls onSettingsChanged().", set, "The app has no settings: they come from a properties.xml in its resources."),
        ...(old.length ? section("AppBase.setProperty()", "The object store of old apps, from before Application.Storage.", old, "") : []));
      this.filter();
    }
    let total = 0, ofStorage = keys.length;
    for (const item of this.items) {
      const v = item.get(), bytes = bytesOf(v);
      item.tree.refresh();
      item.kind.textContent = typeName(v);
      item.size.textContent = `${bytes} B`;
      if (ofStorage-- > 0) total += bytes;
    }
    const room = sim.profile.storageCapacity;
    this.head.textContent = `${keys.length} saved ${keys.length === 1 ? "value" : "values"}, about ${total < 1024 ? `${total} B` : kb(total)}${room ? ` of ${kb(room)}` : ""}. ${settings.length} ${settings.length === 1 ? "setting" : "settings"}.`;
  }

  private item(name: string, keyType: string, get: () => Value, set: (v: Value) => void, remove: () => void, removing: string, changed = () => this.changed()): Item {
    const tree = new ObjectTree(this.sim, changed);
    tree.set([{ name: "", get, set }]);
    const kind = h("span"), size = h("span");
    const gone = iconButton("close", removing, remove);
    const root = h("div", { className: "item" }, h("span", { className: "key", textContent: name, title: `${keyType} key` }), kind, tree.body, size, gone);
    return { root, kind, size, tree, name, get };
  }

  private filter() {
    const wanted = this.find.value.toLowerCase();
    for (const { root, name, tree } of this.items) root.hidden = !`${name} ${tree.body.textContent}`.toLowerCase().includes(wanted);
  }

  private add() {
    const sim = this.sim(), key = this.key.value.trim() && storageKey(typed(sim, this.key.value.trim()));
    if (!key) return this.key.focus();
    sim.storage.set(key, typed(sim, this.value.value.trim()));
    this.key.value = this.value.value = "";
    this.key.focus();
    this.changed();
  }

  private changed() {
    this.hooks.save();
    this.show();
  }
}
