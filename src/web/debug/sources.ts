import { plain } from "../../sim/debug.ts";
import type { Shot } from "./recorder.ts";
import type { Fn, Value } from "../../vm/values.ts";
import { button, h, iconButton, ms } from "./dom.ts";
import { colour } from "./highlight.ts";
import { ObjectTree } from "./objects.ts";
import { PinList } from "./pins.ts";
import { pinOf } from "./stepper.ts";
import type { Tools } from "./tools.ts";
import { text } from "./values.ts";

const nameOf = (fn: Fn) => plain(fn.owner ? `${fn.owner.name}.${fn.name}` : fn.name);

const MOST_FOUND = 60;
const WIDEST_VALUES = 90;

interface BreakRow {
  place: string;
  told: HTMLElement;
  unread: boolean;
  root: HTMLElement;
}

interface Line {
  root: HTMLElement;
  cost: HTMLElement;
  values: HTMLElement;
}

export class SourcesTab {
  private files = h("div", { className: "files" });
  private find = h("input", { placeholder: "Find a file or text", spellcheck: false });
  private name = h("div", { className: "filename" });
  private page = h("div", { className: "page" });
  private side = h("div", { className: "debug" });
  private scope: ObjectTree;
  private position = h("small");
  private slider = h("input", { type: "range", min: "0", step: "1" });
  private moves: HTMLElement;
  private stack = h("div", { className: "stack" });
  private breaks = h("div");
  private paused = h("div", { hidden: true });
  readonly body: HTMLElement;
  private lines: Line[] = [];
  private file = "";
  private depth = 0;
  private rows: BreakRow[] = [];
  private pins: PinList;

  constructor(private tools: Tools, savedAs: string) {
    const { stepper } = tools;
    this.scope = new ObjectTree(tools.sim);
    this.pins = new PinList(tools, savedAs);
    const move = (icon: "over" | "into" | "out" | "back", title: string) => iconButton(icon, title, () => this.move(icon));
    this.moves = h("div", { className: "bar" }, iconButton("play", "Run to the next breakpoint (F8)", () => this.run()), move("over", "Step over (F10)"), move("into", "Step into (F11)"), move("out", "Step out (Shift+F11)"), move("back", "Step back (Shift+F10)"));
    this.slider.addEventListener("input", () => { stepper.at = this.slider.valueAsNumber; this.showStep(); });
    this.paused.append(this.moves, h("div", { className: "scrub" }, this.slider, this.position), h("h3", { textContent: "Variables", title: "A list or an object shows what is in it after the callback. Pin a value under Watch to see it at each line" }), this.scope.body, h("h3", { textContent: "Call stack" }), this.stack);
    this.side.append(h("div", { className: "bar" }, button("Step through a frame", () => this.stepThrough(), "Records the next frame line by line, so you can walk forwards and back through it")), h("h3", { textContent: "Watch" }), this.pins.body, this.paused, h("h3", { textContent: "Breakpoints" }), this.breaks);
    this.find.addEventListener("input", () => this.list());
    this.find.addEventListener("keydown", (e) => e.stopPropagation());
    this.body = h("div", { className: "sources" }, h("div", { className: "column nav" }, this.find, this.files), h("div", { className: "column" }, this.name, this.page), this.side);
    this.list();
    this.listBreaks();
    const first = [...tools.files.keys()].find((f) => /App\.mc$/.test(f)) ?? [...tools.files.keys()][0];
    if (first) this.load(first);
    else { this.find.hidden = true; this.page.append(h("p", { className: "hint", textContent: "This page was made without the app's source. You can still step through a frame and see its calls and variables." })); }
  }

  private list() {
    const typed = this.find.value.trim().toLowerCase(), names = [...this.tools.files.keys()].sort();
    const rows = names.filter((n) => n.toLowerCase().includes(typed)).map((n) => { const b = button(n, () => this.open(n, 0)); b.ariaPressed = String(n === this.file); return b; });
    if (typed.length > 1) {
      let left = MOST_FOUND;
      for (const n of names) this.tools.files.get(n)!.forEach((line, i) => {
        if (left <= 0 || !line.toLowerCase().includes(typed)) return;
        left--;
        rows.push(Object.assign(button("", () => this.open(n, i + 1)), { className: "found" }));
        rows.at(-1)!.append(h("small", { textContent: `${n}:${i + 1}` }), h("span", { textContent: line.trim().slice(0, 80) }));
      });
    }
    this.files.replaceChildren(...rows);
  }

  private load(file: string) {
    this.file = file;
    this.name.textContent = file;
    let comment = false;
    this.lines = (this.tools.files.get(file) ?? []).map((source, i) => {
      const number = h("u", { textContent: String(i + 1), title: "Pause here" }), cost = h("small"), code = h("code"), values = h("em");
      comment = colour(source, code, comment);
      number.addEventListener("click", () => { this.toggle(file, i + 1); });
      return { root: h("div", { className: "line" }, number, cost, code, values), cost, values };
    });
    if (this.lines.length) this.page.replaceChildren(...this.lines.map((l) => l.root));
    this.marks();
    this.costs(this.tools.shot());
    this.list();
  }

  open(file: string, line: number) {
    if (file !== this.file) this.load(file);
    const at = this.lines[line - 1];
    if (!at) { this.name.textContent = `${file}:${line}`; return; }
    requestAnimationFrame(() => at.root.scrollIntoView({ block: "center" }));
    at.root.classList.remove("found");
    void at.root.offsetWidth;
    at.root.classList.add("found");
  }

  show(shot: Shot) { this.costs(shot); }

  private costs(shot: Shot | null) {
    const spent = new Map<number, number>();
    for (const p of shot ? [shot.screen, ...shot.buffers] : []) for (const d of p.draws) if (d.file === this.file) spent.set(d.line, (spent.get(d.line) ?? 0) + d.cpuUs + d.gpuUs);
    this.lines.forEach((l, i) => {
      const us = spent.get(i + 1), now = us ? ms(us) : "";
      if (l.cost.textContent !== now) l.cost.textContent = now;
    });
  }

  private toggle(file: string, line: number) {
    const { stepper } = this.tools, place = stepper.firstCodeAt(file, line);
    if (!place) return;
    if (stepper.breakpoints.has(place)) stepper.remove(place);
    else stepper.stopAt(place);
    this.listBreaks();
  }

  private marks() {
    this.lines.forEach((l, i) => {
      const at = this.tools.stepper.breakpoints.get(`${this.file}:${i + 1}`);
      l.root.classList.toggle("break", !!at);
      l.root.classList.toggle("asks", !!at?.when);
    });
  }

  listBreaks() {
    this.marks();
    const { stepper } = this.tools;
    this.rows = [...stepper.breakpoints].map(([place, at]) => {
      const [file, line] = place.split(":") as [string, string], told = h("small");
      const when = h("input", { value: at.when, placeholder: "Always. Or only if, like mLevel > 2", spellcheck: false, title: "Pause only when this is true as the line is about to run" });
      when.addEventListener("keydown", (e) => { if (e.key === "Enter") when.blur(); });
      const row: BreakRow = { place, told, unread: false, root: h("div", { className: "breakpoint" }, h("div", {}, button(place, () => this.open(file, Number(line))), iconButton("close", "Remove", () => { stepper.remove(place); this.listBreaks(); })), when, told) };
      when.addEventListener("input", () => { row.unread = false; });
      when.addEventListener("change", () => {
        try {
          stepper.stopAt(place, when.value.trim());
          this.listBreaks();
        } catch (e) {
          row.unread = true;
          told.className = "wrong";
          told.textContent = `${e instanceof Error ? e.message : String(e)}. Still ${at.when ? `"${at.when}"` : "pausing always"}`;
        }
      });
      return row;
    });
    this.breaks.replaceChildren(...(this.rows.length ? this.rows.map((r) => r.root) : [h("p", { className: "hint", textContent: "Click a line number to pause there." })]));
    this.countBreaks();
  }

  private countBreaks() {
    for (const { place, told, unread } of this.rows) {
      if (unread) continue;
      const { reached = 0, wrong = "" } = this.tools.stepper.breakpoints.get(place) ?? {}, now = wrong ? `Didn't pause: ${wrong}` : `Reached ${reached.toLocaleString("en")} ${reached === 1 ? "time" : "times"}`;
      if (told.textContent === now) continue;
      told.textContent = now;
      told.className = wrong ? "wrong" : "";
    }
  }

  live() {
    this.countBreaks();
    if (!this.tools.stepper.paused) this.pins.show();
  }

  pin(sources: string[]) {
    this.tools.stepper.pins = sources.map(pinOf);
    this.pins.changed();
  }

  stopped() {
    const { stepper, sim: simOf, files } = this.tools, { step } = stepper, sim = simOf();
    if (!stepper.paused || !step) return null;
    const [file, line] = this.placeOf(step.stack.length - 1);
    return {
      at: `${file}:${line}`, source: files.get(file)?.[line - 1]?.trim() ?? "", in: stepper.label, step: stepper.at + 1, of: stepper.steps.length,
      calls: step.stack.map((s, i) => `${nameOf(s.fn)} ${this.placeOf(i).join(":")}`).reverse(),
      variables: Object.fromEntries([...stepper.scope(step.stack.length - 1)].filter(([name]) => name !== "self").map(([name, v]) => [name, text(sim, v)])),
      ...(step.pinned.size && { watch: Object.fromEntries([...step.pinned].map(([{ source }, found]) => [source, "value" in found ? text(sim, found.value) : `<${found.wrong}>`])) }),
    };
  }

  stepThrough() {
    this.tools.stepper.pauseInNextFrame();
    this.tools.act("redraw");
    this.tools.freeze(false);
  }

  run() {
    if (this.tools.stepper.toBreakpoint()) this.showStep();
    else this.tools.freeze(false);
  }

  move(how: "over" | "into" | "out" | "back") {
    const { stepper } = this.tools;
    if (!stepper.paused) return this.stepThrough();
    if (stepper[how]()) this.showStep();
    else if (how !== "back") this.stepThrough();
  }

  resumed() {
    this.paused.hidden = true;
    for (const l of this.lines) { l.root.classList.remove("here", "ran"); l.values.textContent = ""; }
  }

  showStep() {
    const { stepper } = this.tools, { step } = stepper;
    if (!step) return;
    this.paused.hidden = false;
    this.slider.max = String(stepper.steps.length - 1);
    this.slider.value = String(stepper.at);
    this.position.textContent = `Line ${(stepper.at + 1).toLocaleString("en")} of ${stepper.steps.length.toLocaleString("en")} run by ${stepper.label}`;
    this.stack.replaceChildren(...step.stack.map((s, i) => {
      const at = this.placeOf(i), b = button("", () => this.look(i));
      b.append(nameOf(s.fn), h("small", { textContent: at.join(":") }));
      return b;
    }).reverse());
    this.tools.overlay.rewind = stepper.label === "onUpdate" ? step.drawn : null;
    this.tools.overlay.show(this.tools.shot());
    this.look(step.stack.length - 1);
    this.pins.show();
    this.countBreaks();
  }

  private placeOf(depth: number): [string, number] {
    const { step } = this.tools.stepper, pc = step!.stack[depth]!.pc, { lines } = this.tools.sim().prg;
    let lo = 0, hi = lines.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lines[mid]!.pc <= pc) lo = mid; else hi = mid - 1; }
    return [lines[lo]!.file, lines[lo]!.line];
  }

  private look(depth: number) {
    const { stepper } = this.tools, [file, line] = this.placeOf(depth), scope = stepper.scope(depth);
    this.depth = depth;
    [...this.stack.children].forEach((b, i) => { b.ariaPressed = String(this.stack.children.length - 1 - i === depth); });
    if (file !== this.file) this.load(file);
    this.tools.selected = scope.get("self") ?? null;
    this.scope.set([...scope].sort((a, b) => Number(a[1] === null) - Number(b[1] === null)).map(([name, v]) => ({ name, get: () => v })), this.scope.opened());
    this.annotate(scope, line);
    this.lines.forEach((l, i) => l.root.classList.toggle("here", i + 1 === line));
    const here = this.lines[line - 1]?.root, box = this.page.getBoundingClientRect(), at = here?.getBoundingClientRect();
    if (here && at && (at.top < box.top + 40 || at.bottom > box.bottom - 40)) here.scrollIntoView({ block: "center" });
  }

  private annotate(scope: Map<string, Value>, line: number) {
    const { stepper } = this.tools, { step } = stepper, fn = step!.stack[this.depth]!.fn, ran = new Set<number>();
    for (let i = stepper.at; i >= 0; i--) {
      const s = stepper.steps[i]!;
      if (s.stack.length <= this.depth) break;
      if (s.stack.length !== this.depth + 1) continue;
      if (s.fn !== fn) break;
      ran.add(Number(stepper.place(s).split(":")[1]));
    }
    const sim = this.tools.sim(), names = [...scope].filter(([n]) => n !== "self"), source = this.tools.files.get(this.file) ?? [];
    this.lines.forEach((l, i) => {
      const seen = ran.has(i + 1);
      l.root.classList.toggle("ran", seen && i + 1 !== line);
      const used = seen ? names.filter(([n]) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(source[i]!)) : [];
      const now = used.map(([n, v]) => `${n} = ${text(sim, v).slice(0, 28)}`).join("   ").slice(0, WIDEST_VALUES);
      if (l.values.textContent !== now) l.values.textContent = now;
    });
  }
}
