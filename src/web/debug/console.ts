import { lineFor } from "../../prg/reader.ts";
import type { LogLine, Simulator } from "../../sim/sim.ts";
import type { Value } from "../../vm/values.ts";
import { h, iconButton } from "./dom.ts";
import { ObjectTree } from "./objects.ts";
import type { Tools } from "./tools.ts";
import { complete, evaluate } from "./values.ts";

type Kind = "log" | "warning" | "error" | "asked" | "answer";
const KEEP = 1000;

export class ConsoleTab {
  private list = h("div", { className: "messages" });
  private input = h("input", { className: "ask", spellcheck: false, autocomplete: "off", placeholder: "view.mFrames   view.mLevel = 3   view.next()" });
  private offers = h("div", { className: "offers", hidden: true });
  readonly body: HTMLElement;
  private history: string[] = [];
  private back = 0;
  private last: { text: string; row: HTMLElement; count: number } | null = null;
  private warned = new WeakMap<Simulator, number>();
  private chosen = 0;

  constructor(private tools: Tools) {
    this.body = h("div", { className: "console" }, h("div", { className: "bar" }, iconButton("clear", "Clear", () => this.clear())), this.list, h("div", { className: "prompt" }, "›", this.input, this.offers));
    this.input.addEventListener("keydown", (e) => this.key(e));
    this.input.addEventListener("input", () => { this.chosen = 0; this.offer(); });
    this.input.addEventListener("blur", () => { this.offers.hidden = true; });
    this.list.addEventListener("click", () => { if (!getSelection()?.toString()) this.input.focus(); });
  }

  private clear() { this.list.replaceChildren(); this.last = null; }

  note(text: string) { this.add("answer", text); }

  startedAgain(from: string) { this.add("answer", `${from}The app started again.`); }

  print(sim: Simulator, from: string, line: LogLine) {
    const at = sim.vm.frames.at(-1), place = at && lineFor(sim.prg, at.pc);
    this.add("log", from + line.text, place ? { file: place.file, line: place.line } : undefined, line.ms);
  }

  update(sim: Simulator) {
    const { reportedWarnings } = sim;
    for (const w of reportedWarnings.slice(this.warned.get(sim) ?? 0)) this.add("warning", w.text, undefined, w.ms);
    this.warned.set(sim, reportedWarnings.length);
  }

  crashed(sim: Simulator) {
    if (sim.crash) this.add("error", [`${sim.crash.kind}: ${sim.crash.detail}`, ...sim.crash.stack.map((s) => `    at ${s}`)].join("\n"), undefined, sim.crash.atMs);
  }

  private add(kind: Kind, message: string | HTMLElement, place?: { file: string; line: number }, atMs?: number) {
    const same = typeof message === "string" ? `${kind}${message}` : "";
    if (same && this.last?.text === same) {
      const badge = this.last.row.querySelector("b")!;
      badge.textContent = String(++this.last.count);
      badge.hidden = false;
      return;
    }
    const low = this.list.scrollTop + this.list.clientHeight > this.list.scrollHeight - 30;
    const row = h("div", { className: `message ${kind}` }, h("small", { textContent: atMs === undefined ? "" : `${(atMs / 1000).toFixed(2)}s` }), h("b", { hidden: true }), typeof message === "string" ? h("pre", { textContent: message }) : message);
    if (place) {
      const link = h("a", { textContent: `${place.file}:${place.line}` });
      link.addEventListener("click", (e) => { e.stopPropagation(); this.tools.openSource(place.file, place.line); });
      row.append(link);
    }
    this.list.append(row);
    this.last = { text: same, row, count: 1 };
    while (this.list.childElementCount > KEEP) this.list.firstElementChild!.remove();
    if (low) this.list.scrollTop = this.list.scrollHeight;
  }

  private scope(): Map<string, Value> {
    const { stepper } = this.tools, scope = stepper.paused && stepper.step ? stepper.scope(stepper.step.stack.length - 1) : new Map<string, Value>();
    return scope.set("$0", this.tools.selected);
  }

  // Only what changes the app goes on the tape. A replay can't stop at the same step, or select the same draw.
  evaluate(source: string): Value {
    const { tools } = this, changes = /(?<![=!<>])=(?!=)|\w\(.*\)$/s.test(source);
    if (!changes) return evaluate(tools.sim(), source, this.scope());
    const repeats = !tools.stepper.paused && !source.includes("$0");
    const value = repeats ? tools.act("eval", source) as Value : evaluate(tools.sim(), source, this.scope());
    if (!repeats) tools.act("by hand", `console: ${source}`);
    tools.redraw();
    return value;
  }

  private ask(source: string) {
    this.history.push(source);
    this.back = 0;
    this.add("asked", source);
    const sim = this.tools.sim();
    try {
      const value = this.evaluate(source);
      if (sim.crash) return this.crashed(sim);
      const tree = new ObjectTree(this.tools.sim);
      tree.set([{ name: "", get: () => value }]);
      this.add("answer", tree.body);
    } catch (e) {
      this.add("error", e instanceof Error ? e.message : String(e));
    }
  }

  private offer() {
    const { value } = this.input, { from, names } = value ? complete(this.tools.sim(), value, this.scope()) : { from: 0, names: [] };
    this.offers.hidden = names.length === 0;
    this.offers.style.left = `${from + 2}ch`;
    this.offers.replaceChildren(...names.map((name, i) => {
      const o = h("div", { textContent: name, className: i === this.chosen ? "on" : "" });
      o.addEventListener("pointerdown", (e) => { e.preventDefault(); this.chosen = i; this.take(); });
      return o;
    }));
  }

  private take() {
    const name = this.offers.children[this.chosen]?.textContent;
    if (!name) return;
    this.input.value = this.input.value.slice(0, complete(this.tools.sim(), this.input.value, this.scope()).from) + name;
    this.chosen = 0;
    this.offers.hidden = true;
  }

  private key(e: KeyboardEvent) {
    e.stopPropagation();
    const offering = !this.offers.hidden, up = e.key === "ArrowUp";
    if ((e.key === "Tab" || (e.key === "ArrowRight" && this.input.selectionStart === this.input.value.length)) && offering) { e.preventDefault(); this.take(); }
    else if (e.key === "Escape") this.offers.hidden = true;
    else if (e.key === "Enter" && this.input.value.trim()) {
      const source = this.input.value.trim();
      this.input.value = "";
      this.offers.hidden = true;
      this.ask(source);
    } else if (up || e.key === "ArrowDown") {
      e.preventDefault();
      if (offering && this.input.value) { const n = this.offers.childElementCount; this.chosen = (this.chosen + (up ? n - 1 : 1)) % n; this.offer(); return; }
      this.back = Math.max(0, Math.min(this.history.length, this.back + (up ? 1 : -1)));
      this.input.value = this.back ? this.history[this.history.length - this.back]! : "";
    }
  }
}
