import type { Simulator } from "../../sim/sim.ts";
import { runTest, testNames, type TestResult } from "../../tools/unit-tests.ts";
import { button, h } from "./dom.ts";

const MARKS = { PASS: "✓", FAIL: "✗", ERROR: "!" } as const;
const nextFrame = () => new Promise((done) => setTimeout(done));

interface Row { name: string; index: number; root: HTMLDetailsElement; result: TestResult | null }

export class TestsTab {
  readonly body: HTMLElement;
  private rows: Row[] = [];
  private list = h("div", { className: "tests-list" });
  private sum = h("span", { className: "sum" });
  private find = h("input", { placeholder: "Filter", spellcheck: false });
  private turn = 0;

  constructor(private fresh: (() => Simulator) | undefined, private openSource: (file: string, line: number) => void) {
    const why = "This page has no tests. Export it from the app's folder with --debug, and mark the test functions with (:test).";
    this.body = h("div", { className: "tests column" },
      h("div", { className: "tools" }, button("Run all", () => void this.run()), button("Run failed", () => void this.run((r) => r.result?.status !== "PASS")), this.find, this.sum),
      this.list);
    this.find.addEventListener("input", () => { for (const row of this.rows) row.root.hidden = !this.wanted(row); });
    try {
      if (!fresh) throw new Error(why);
      this.rows = testNames(fresh()).map((name, index) => ({ name, index, root: h("details"), result: null }));
      for (const row of this.rows) this.show(row);
      this.list.append(...this.rows.map((row) => row.root));
      this.count();
    } catch (e) {
      this.list.append(h("p", { className: "hint", textContent: e instanceof Error ? e.message : String(e) }));
    }
  }

  private wanted(row: Row) { return row.name.toLowerCase().includes(this.find.value.toLowerCase()); }

  async run(which: (row: Row) => boolean = () => true) {
    const { fresh } = this, turn = ++this.turn;
    if (!fresh) return;
    const todo = this.rows.filter((row) => this.wanted(row) && which(row));
    for (const row of todo) { row.result = null; this.show(row); }
    for (const row of todo) {
      await nextFrame();
      if (turn !== this.turn) return;
      row.result = this.runOne(fresh, row);
      this.show(row);
      this.count();
    }
  }

  private runOne(fresh: () => Simulator, { index, name }: Row): TestResult {
    try {
      return runTest(fresh(), index, name);
    } catch (e) {
      return { index, name, status: "ERROR", detail: `simulator: ${e instanceof Error ? e.message : String(e)}`, watchMs: 0, ops: 0, log: [] };
    }
  }

  private count() {
    const done = this.rows.filter((r) => r.result), passed = done.filter((r) => r.result!.status === "PASS").length;
    this.sum.textContent = done.length ? `${passed} of ${done.length} passed${done.length < this.rows.length ? `, ${this.rows.length - done.length} not run` : ""}` : `${this.rows.length} tests`;
    this.sum.classList.toggle("bad", passed < done.length);
  }

  private show({ name, index, root, result }: Row) {
    const again = button("Run", () => void this.run((row) => row.index === index));
    again.addEventListener("click", (e) => e.preventDefault());
    root.className = `test ${!result ? "waiting" : result.status === "PASS" ? "passed" : "broken"}`;
    const summary = h("summary", {}, h("b", { textContent: result ? MARKS[result.status] : "·" }), h("span", { textContent: name }), h("small", { textContent: result ? `${result.watchMs.toFixed(1)} ms` : "" }), again);
    const [, file, line] = /([\w./-]+\.mc):(\d+)/.exec(result?.where ?? "") ?? [], place = h("a", { textContent: result?.where ?? "" });
    if (file) place.addEventListener("click", () => this.openSource(file, Number(line)));
    root.replaceChildren(summary, ...(result ? [
      h("p", { textContent: result.status === "PASS" ? `${result.ops.toLocaleString("en")} bytecodes` : `${result.assertion ? "assert: " : ""}${result.detail}` }), result.where ? place : "",
      result.log.length ? h("pre", { textContent: result.log.join("\n") }) : ""] : []));
    root.open = !!result && result.status !== "PASS";
  }
}
