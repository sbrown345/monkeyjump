import type { WatchFaceConfigTable } from "../prg/watchface-config.ts";
import { type ActivitySample, parseActivity } from "../sim/activity.ts";
import type { Simulator } from "../sim/sim.ts";
import { Clock } from "./clock.ts";
import { button, h, iconButton, pickFile } from "./debug/dom.ts";
import { readKnob, type Setting, settingOf } from "./knobs.ts";
import type { Action, Entry } from "./tape.ts";

const REFRESH_MS = 1000;
const nowS = () => Date.now() / 1000;

interface Row { key: string; show(value: string): void; busy(): boolean }

export class SimulatePanel {
  readonly root: HTMLElement;
  private rows: Row[] = [];
  private set = new Map<string, string>();
  private aheadS: number | null = null;
  private activity: ActivitySample[] | null = null;
  private settings: Record<string, Setting>;

  constructor(keys: string[], face: WatchFaceConfigTable | undefined, takesActivity: boolean, private sims: () => Simulator[], private act: (...action: Action) => void, more: (HTMLElement | null | undefined)[], private toggled: ((open: boolean) => void) | null) {
    this.settings = Object.fromEntries(keys.map((key) => [key, settingOf(key, face)]));
    const groups = Object.groupBy(keys, (key) => this.settings[key]!.group);
    this.root = h("aside", { id: "simulate", className: toggled ? "values floating" : "values", hidden: !!toggled, ariaLabel: "Simulate" },
      ...(toggled ? [h("header", {}, h("h2", { textContent: "Simulate" }), iconButton("close", "Close", () => this.toggle())), h("p", { textContent: "Set what the watch would measure." })] : []),
      ...Object.entries(groups).map(([name, inside]) => h("section", {}, h("h3", { textContent: name }), ...inside.map((key) => this.row(key)))),
      takesActivity && this.activityFile(),
      ...more);
    const keepUp = () => { if (this.root.offsetParent) this.refresh(); };
    new ResizeObserver(keepUp).observe(this.root);
    setInterval(keepUp, REFRESH_MS);
  }

  toggle() {
    this.root.hidden = !this.root.hidden;
    if (!this.root.hidden) this.refresh();
    this.toggled?.(!this.root.hidden);
  }

  apply(sim: Simulator, act: (...action: Action) => void) {
    if (this.aheadS !== null) act("epoch", nowS() + this.aheadS - sim.nowMs() / 1000);
    for (const [key, value] of this.set) act("set", key, value);
    if (this.activity) act("activity", this.activity);
  }

  // After a reload only the tape says what was set here. apply() puts the time in as an epoch before the start.
  takeUp(tape: Entry[], sim: Simulator) {
    let opening = false, ownTime = false;
    for (const [seat, , , ...action] of tape) {
      if (seat) continue;
      if (action[0] === "open") opening = true;
      else if (action[0] === "start") opening = false;
      else if (action[0] === "activity") this.activity = action[1].length ? action[1] : null;
      else if (action[0] === "set" && action[1] !== "time") this.set.set(action[1], action[2]);
      else if (action[0] === "set" || (action[0] === "epoch" && opening)) ownTime = true;
    }
    if (ownTime) this.keepTime(sim);
  }

  private keepTime(sim: Simulator) { this.aheadS = sim.epochS + sim.nowMs() / 1000 - nowS(); }

  turn(key: string, value: string) {
    this.act("set", key, value);
    if (key !== "time") this.set.set(key, value);
    const [first] = this.sims();
    if (key === "time" && first) this.keepTime(first);
    this.refresh();
  }

  private refresh() {
    const [sim] = this.sims();
    if (sim) for (const row of this.rows) if (!row.busy()) row.show(readKnob(sim, row.key));
  }

  private row(key: string): HTMLElement {
    const { label, control } = this.settings[key]!, turn = (value: string) => this.turn(key, value);
    if (control.kind === "place") return this.place(key, label);
    if (control.kind === "text") return this.text(key, label, control.example, turn);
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
      const clock = new Clock(label, turn);
      this.rows.push({ key, show: (v) => clock.show(v), busy: () => false });
      return clock.root;
    }
    const { min, max, step = 1, unit = "" } = control, output = h("output");
    const input = h("input", { type: "range", min: String(min), max: String(max), step: String(step) });
    const show = (v: string) => { input.value = v; output.textContent = `${Math.round(Number(v) * 10) / 10} ${unit}`.trim(); };
    input.addEventListener("input", () => { turn(input.value); show(input.value); });
    input.addEventListener("pointerup", () => input.blur());
    return h("label", { className: "knob" }, h("span", {}, label, output), add(input, show));
  }

  private text(key: string, label: string, example: string, take: (typed: string) => void, below?: HTMLElement): HTMLElement {
    const input = h("input", { spellcheck: false, placeholder: example }), problem = h("p", { className: "wrong", hidden: true });
    input.addEventListener("change", () => {
      problem.hidden = true;
      try {
        take(input.value.trim());
      } catch {
        problem.textContent = `Type it like this: ${example}`;
        problem.hidden = false;
      }
    });
    this.rows.push({ key, show: (v) => { input.value = v; }, busy: () => document.activeElement === input || !problem.hidden });
    return h("div", {}, h("label", { className: "switch" }, label, input), problem, below);
  }

  private activityFile(): HTMLElement {
    const says = h("p", { textContent: "A GPX or CSV file plays its speed, heart rate, place, cadence and power into the data field." });
    const play = (samples: ActivitySample[] | null) => { this.activity = samples; this.act("activity", samples ?? []); };
    return h("section", {}, h("h3", { textContent: "Recorded activity" }), says, h("div", { className: "buttons" },
      button("Open a file", async () => {
        const file = await pickFile(".gpx,.csv");
        if (!file) return;
        try {
          const samples = parseActivity(await file.text());
          play(samples);
          says.textContent = `${file.name}: ${Math.round(samples.at(-1)!.t / 60)} minutes, playing from its start.`;
        } catch (e) {
          says.textContent = `${file.name}: ${e instanceof Error ? e.message : String(e)}`;
        }
      }),
      button("Stop it", () => { if (this.activity) { play(null); says.textContent = "Stopped."; } })));
  }

  private place(key: string, label: string): HTMLElement {
    const problem = h("p", { className: "wrong", hidden: true });
    const move = (place: string) => {
      this.turn(key, place);
      if (this.rows.some((row) => row.key === "gps")) this.turn("gps", "true");
    };
    const here = button("Use my location", () => navigator.geolocation.getCurrentPosition(
      ({ coords }) => move(`${coords.latitude}, ${coords.longitude}`),
      (e) => { problem.textContent = `The browser gave no location: ${e.message}`; problem.hidden = false; }));
    here.hidden = !("geolocation" in navigator);
    return this.text(key, label, "51.50074, -0.12462", move, h("div", {}, h("div", { className: "buttons" }, here), problem));
  }
}
