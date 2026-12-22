import type { Value } from "../../vm/values.ts";
import { recall, remember } from "../remember.ts";
import { button, h, iconButton } from "./dom.ts";
import { ObjectTree } from "./objects.ts";
import { type Pin, pinOf, readPin } from "./stepper.ts";
import type { Tools } from "./tools.ts";
import { missingName, pathTo } from "./values.ts";

interface Row { pin: Pin; value: Value; tree: ObjectTree; wrong: HTMLElement; root: HTMLElement }

export class PinList {
  private list = h("div");
  private wrong = h("p", { className: "hint wrong", hidden: true });
  private input = h("input", { placeholder: "Pin a value, like mX or mFoes.size()", spellcheck: false });
  readonly body = h("div", { className: "pins" }, this.list, this.input, this.wrong);
  private rows: Row[] = [];

  constructor(private tools: Tools, private savedAs: string) {
    this.input.addEventListener("keydown", (e) => { if (e.key === "Enter") this.add(); });
    this.input.addEventListener("input", () => { this.wrong.hidden = true; });
    tools.stepper.pins = recall(savedAs, (saved) => (JSON.parse(saved) as string[]).map(pinOf), []);
  }

  private add() {
    const source = this.input.value.trim();
    if (!source) return;
    try {
      this.tools.stepper.pins = [...this.tools.stepper.pins, pinOf(source)];
    } catch (e) {
      this.wrong.textContent = e instanceof Error ? e.message : String(e);
      this.wrong.hidden = false;
      return;
    }
    this.input.value = "";
    this.changed();
  }

  changed() {
    remember(this.savedAs, () => JSON.stringify(this.tools.stepper.pins.map((p) => p.source)));
    this.fill();
  }

  private fill() {
    const { stepper, sim } = this.tools;
    this.rows = stepper.pins.map((pin) => {
      const tree = new ObjectTree(sim), wrong = h("small", { className: "wrong" });
      const off = iconButton("close", "Remove", () => { stepper.pins = stepper.pins.filter((p) => p !== pin); this.changed(); });
      const row: Row = { pin, value: null, tree, wrong, root: h("div", { className: "pin" }, h("div", {}, tree.body, wrong), off) };
      tree.set([{ name: pin.source, get: () => row.value }]);
      return row;
    });
    this.list.replaceChildren(...this.rows.map((r) => r.root));
    this.show();
  }

  private explain({ pin, wrong, tree }: Row, now: string) {
    tree.body.hidden = !!now;
    if (wrong.title === now) return;
    wrong.title = now;
    const name = now && missingName(now), path = name && pathTo(this.tools.sim(), name);
    wrong.replaceChildren(now ? `${pin.source}: ${now}` : "", path ? button(`Use ${path}`, () => this.replace(pin, pin.source.replace(new RegExp(`(?<![\\w.])${name}\\b`, "g"), path))) : "");
  }

  private replace(pin: Pin, source: string) {
    this.tools.stepper.pins = this.tools.stepper.pins.map((p) => (p === pin ? pinOf(source) : p));
    this.changed();
  }

  // While stopped, a value is the one read as that line was about to run. The app's objects have moved on since.
  show() {
    const { stepper, sim } = this.tools;
    if (!sim()) return;
    if (this.rows.length !== stepper.pins.length) return this.fill();
    for (const row of this.rows) {
      const found = stepper.step?.pinned.get(row.pin) ?? readPin(sim(), row.pin, stepper.step ? stepper.scope(stepper.step.stack.length - 1) : new Map());
      this.explain(row, "wrong" in found ? found.wrong : "");
      if ("value" in found) row.value = found.value;
      row.tree.refresh();
    }
  }
}
