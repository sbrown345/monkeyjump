import type { Finding } from "../../lint/lint.ts";
import { BURN_IN_LIMITS, watchBurnIn } from "../../sim/burnin.ts";
import type { Simulator } from "../../sim/sim.ts";
import { button, h, paintPixels } from "./dom.ts";

const LENGTHS = { "10": "10 minutes", "60": "1 hour", "1440": "1 day" };
const LIT = 0xff6f7a86, LIT_LONG = 0xffff4d3d, DARK = 0xff000000;
const SLICE_MS = 40;
const SEVERITIES = { error: "Error", warn: "Warning", info: "Note" } as const;
const minutesText = (n: number) => `${n} minute${n === 1 ? "" : "s"}`;
const nextFrame = () => new Promise((done) => setTimeout(done));

export interface CheckHooks {
  lint: Finding[] | undefined;
  files: string[];
  // A copy of the face as it is now, on a watch of its own, so the one being played goes on undisturbed.
  sleepingFace: (() => Simulator) | undefined;
  openSource(file: string, line: number): void;
}

export class ChecksTab {
  readonly body: HTMLElement;
  private verdict = h("p", { className: "hint", textContent: "Puts a copy of the face to sleep and looks at its screen once a minute." });
  private asleep = h("canvas");
  private stayedLit = h("canvas");
  private pictures = h("div", { className: "faces", hidden: true },
    h("figure", {}, this.asleep, h("figcaption", { textContent: "Asleep" })),
    h("figure", {}, this.stayedLit, h("figcaption", {}, h("i", { className: "long" }), `Lit for over ${minutesText(BURN_IN_LIMITS.minutes)} in a row`)));
  private turn = 0;

  constructor(private hooks: CheckHooks) {
    this.body = h("div", { className: "checks" }, hooks.sleepingFace && this.burnIn(hooks.sleepingFace), hooks.lint && this.lint(hooks.lint));
  }

  private burnIn(sleepingFace: () => Simulator): HTMLElement {
    const length = h("select", {}, ...Object.entries(LENGTHS).map(([value, textContent]) => h("option", { value, textContent })));
    return h("section", {}, h("h3", { textContent: "Burn-in" }),
      h("div", { className: "start" }, length, button("Check the sleeping face", () => void this.check(sleepingFace, Number(length.value)))),
      this.verdict, this.pictures);
  }

  private async check(sleepingFace: () => Simulator, minutes: number) {
    const turn = ++this.turn, say = (state: "" | "passed" | "broken", text: string) => { this.verdict.className = `verdict ${state}`; this.verdict.textContent = text; };
    say("", "Starting…");
    await nextFrame();
    try {
      const sim = sleepingFace(), { width: w, height: tall } = sim.profile;
      let slice = performance.now() + SLICE_MS, last;
      for (const now of watchBurnIn(sim, minutes)) {
        last = now;
        if (performance.now() < slice) continue;
        say("", `${minutesText(now.minutes)} of ${minutes}…`);
        await nextFrame();
        if (turn !== this.turn) return;
        slice = performance.now() + SLICE_MS;
      }
      if (sim.crash) return say("broken", `The face crashed: ${sim.crash.kind}. ${sim.crash.detail}`);
      const { ok, rule, maxLuminancePct, maxLitPct, maxConsecutiveMinutes, minutesLit } = last!, { luminancePct, litPct, minutes: longest } = BURN_IN_LIMITS;
      const used = rule === "luminance" ? `At its brightest it used ${maxLuminancePct.toFixed(1)}% of the screen's luminance (Garmin's limit is ${luminancePct}%).` : `At most ${maxLitPct.toFixed(1)}% of the screen was lit (the limit is ${litPct}%), and a pixel stayed lit for up to ${minutesText(maxConsecutiveMinutes)} in a row (the limit is ${longest}).`;
      const advice = rule === "luminance" && maxConsecutiveMinutes > longest ? " The red parts are allowed on this watch, but they wear its screen the most. Moving the picture a few pixels each minute spreads that." : "";
      say(ok ? "passed" : "broken", `${ok ? "Passed" : "The watch would turn its screen off"}. ${used}${advice}`);
      paintPixels(this.asleep, sim.screenshot());
      paintPixels(this.stayedLit, { w, h: tall, px: Uint32Array.from(minutesLit, (n) => (n > BURN_IN_LIMITS.minutes ? LIT_LONG : n ? LIT : DARK)) });
      this.pictures.hidden = false;
    } catch (e) {
      say("broken", `simulator: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private lint(lint: Finding[]): HTMLElement {
    const rules = new Map<string, Finding[]>();
    for (const f of lint) rules.set(f.rule, [...(rules.get(f.rule) ?? []), f]);
    const count = (severity: Finding["severity"], name: string) => { const n = lint.filter((f) => f.severity === severity).length; return n ? [`${n} ${name}${n === 1 ? "" : "s"}`] : []; };
    return h("section", {}, h("h3", {}, "Lint", h("small", { textContent: [...count("error", "error"), ...count("warn", "warning"), ...count("info", "note")].join(", ") || "Nothing found" })),
      h("p", { className: "hint", textContent: "What mj lint found in this build when the page was exported." }),
      // Loop costs are the long list, and an app that is fast enough can leave them.
      ...[...rules].sort(([a], [b]) => Number(a.startsWith("perf-")) - Number(b.startsWith("perf-"))).map(([rule, found]) => {
        const { severity } = found[0]!;
        return h("details", { className: `rule rule-${severity}`, open: !rule.startsWith("perf-") },
          h("summary", {}, h("b", { textContent: SEVERITIES[severity] }), h("span", { textContent: rule }), h("small", { textContent: found.length > 1 ? String(found.length) : "" })),
          ...found.map((f) => h("div", {}, f.at && h("p", {}, ...f.at.split(", ").flatMap((at, i) => [i ? ", " : "", this.place(at)])), h("p", { textContent: f.message }))));
      }));
  }

  private place(at: string): Node {
    const [, name, line] = /^(.+\.mc):(\d+)$/.exec(at) ?? [], [file, another] = this.hooks.files.filter((f) => f === name || f.endsWith(`/${name}`));
    if (!file || another) return h("code", { textContent: at });
    const link = h("a", { textContent: at });
    link.addEventListener("click", () => this.hooks.openSource(file, Number(line)));
    return link;
  }
}
