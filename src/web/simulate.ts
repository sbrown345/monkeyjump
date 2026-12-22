import type { Simulator } from "../sim/sim.ts";
import { button, h, iconButton } from "./debug/dom.ts";
import { KNOBS, readKnob } from "./knobs.ts";
import type { Action } from "./tape.ts";

const REFRESH_MS = 1000;
const nowS = () => Date.now() / 1000;

interface Row { key: string; show(value: string): void; busy(): boolean }

export class SimulatePanel {
  readonly root: HTMLElement;
  private rows: Row[] = [];
  private set = new Map<string, string>();
  private aheadS: number | null = null;

  constructor(keys: string[], private sims: () => Simulator[], private act: (...action: Action) => void, link: HTMLElement | undefined, private toggled: ((open: boolean) => void) | null) {
    const groups = Object.groupBy(keys, (key) => KNOBS[key]!.group);
    this.root = h("aside", { id: "simulate", className: toggled ? "values floating" : "values", hidden: !!toggled, ariaLabel: "Simulate" },
      ...(toggled ? [h("header", {}, h("h2", { textContent: "Simulate" }), iconButton("close", "Close", () => this.toggle())), h("p", { textContent: "Set what the watch would measure." })] : []),
      ...Object.entries(groups).map(([name, inside]) => h("section", {}, h("h3", { textContent: name }), ...inside.map((key) => this.row(key)))),
      link);
    setInterval(() => { if (this.root.offsetParent) this.refresh(); }, REFRESH_MS);
  }

  toggle() {
    this.root.hidden = !this.root.hidden;
    if (!this.root.hidden) this.refresh();
    this.toggled?.(!this.root.hidden);
  }

  apply(sim: Simulator, act: (...action: Action) => void) {
    if (this.aheadS !== null) act("epoch", nowS() + this.aheadS - sim.nowMs() / 1000);
    for (const [key, value] of this.set) act("set", key, value);
  }

  turn(key: string, value: string) {
    this.act("set", key, value);
    if (key !== "time") this.set.set(key, value);
    const [first] = this.sims();
    if (key === "time" && first) this.aheadS = first.epochS + first.nowMs() / 1000 - nowS();
    this.refresh();
  }

  private refresh() {
    const [sim] = this.sims();
    if (sim) for (const row of this.rows) if (!row.busy()) row.show(readKnob(sim, row.key));
  }

  private row(key: string): HTMLElement {
    const { label, control } = KNOBS[key]!, turn = (value: string) => this.turn(key, value);
    if (control.kind === "place") return this.place(key, label);
    const add = (input: HTMLInputElement | HTMLSelectElement, show: Row["show"]) => { this.rows.push({ key, show, busy: () => document.activeElement === input }); return input; };
    if (control.kind === "switch") {
      const input = h("input", { type: "checkbox" });
      input.addEventListener("change", () => { turn(String(input.checked)); input.blur(); });
      return h("label", { className: "switch" }, label, add(input, (v) => { input.checked = v === "true"; }));
    }
    if (control.kind === "choice") {
      const select = h("select", {}, ...Object.entries(control.choices).map(([value, name]) => h("option", { value, textContent: name })));
      select.addEventListener("change", () => { turn(select.value); select.blur(); });
      return h("label", { className: "switch" }, label, add(select, (v) => { select.value = v; }));
    }
    if (control.kind === "time") {
      const input = h("input", { type: "datetime-local", step: "1" });
      input.addEventListener("change", () => { if (input.value) turn(input.value); });
      return h("label", { className: "switch" }, label, add(input, (v) => { input.value = v; }));
    }
    const { min, max, step = 1, unit = "" } = control, output = h("output");
    const input = h("input", { type: "range", min: String(min), max: String(max), step: String(step) });
    const show = (v: string) => { input.value = v; output.textContent = `${Math.round(Number(v) * 10) / 10} ${unit}`.trim(); };
    input.addEventListener("input", () => { turn(input.value); show(input.value); });
    input.addEventListener("pointerup", () => input.blur());
    return h("label", { className: "knob" }, h("span", {}, label, output), add(input, show));
  }

  private place(key: string, label: string): HTMLElement {
    const input = h("input", { spellcheck: false, placeholder: "51.50074, -0.12462" }), problem = h("p", { className: "wrong", hidden: true });
    const move = (place: string) => {
      try {
        this.turn(key, place);
        if (this.rows.some((row) => row.key === "gps")) this.turn("gps", "true");
        problem.hidden = true;
      } catch {
        problem.textContent = "Type a latitude and a longitude in degrees, such as 51.50074, -0.12462.";
        problem.hidden = false;
      }
    };
    input.addEventListener("change", () => move(input.value));
    this.rows.push({ key, show: (v) => { input.value = v; }, busy: () => document.activeElement === input });
    const here = button("Use my location", () => navigator.geolocation.getCurrentPosition(
      ({ coords }) => move(`${coords.latitude}, ${coords.longitude}`),
      (e) => { problem.textContent = `The browser gave no location: ${e.message}`; problem.hidden = false; }));
    here.hidden = !("geolocation" in navigator);
    return h("div", {}, h("label", { className: "switch" }, label, input), h("div", { className: "buttons" }, here), problem);
  }
}
