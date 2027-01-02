import { detectFindings, type Finding, type FindingKind } from "../../sim/findings.ts";
import type { PerfTrace } from "../../sim/perf-trace.ts";
import type { Simulator } from "../../sim/sim.ts";
import { h, ms } from "./dom.ts";
import { linkPlaces, type OpenSource } from "./places.ts";
import type { Draw, Shot } from "./recorder.ts";
import { hiddenDraws, playFrame, usWithout } from "./what-if.ts";

const TITLES: Record<FindingKind, string> = {
  unchangedFrames: "Frames that changed nothing",
  droppedTicks: "Timer ticks lost",
  inputLatency: "Slow to answer a press",
  redrawnBuffers: "A buffer drawn again, the same",
  repeatedText: "The same text drawn every frame",
  watchdogHeadroom: "Close to the watchdog",
  gpuBound: "Waiting for the GPU",
  gpuStalls: "Stopped for the GPU mid-draw",
  smoothedBitmaps: "Smoothed pictures",
  uncopiedResources: "Drawn straight from resources",
  offScreenDraws: "Drawn off the screen",
};
const STUDY_EVERY_MS = 1000;
const LINES_NAMED = 4;
const LAST_PLACE = /[^\s/]+\.mc:\d+$/;

interface Advice { key: string; title: string; cost: string; where: string; detail: string; fix: string }

export interface AdviceHooks { sim(): Simulator; perf(): PerfTrace | null; files: string[]; openSource: OpenSource }

export const adviceOn = (sim: Simulator, perf: PerfTrace): Finding[] => detectFindings(perf.view({ run: sim.traceRun }), sim.profile).sort((a, b) => (b.totalMs ?? 0) - (a.totalMs ?? 0));

const lineOf = (d: Draw) => `${d.file}:${d.line}`;

function hiddenAdvice(shot: Shot, round: boolean): Advice[] {
  const hidden = hiddenDraws(shot, round);
  if (!hidden.length) return [];
  const before = playFrame(shot.plan).us, saved = before - usWithout(shot, hidden), lines = [...new Set(hidden.map(lineOf))], one = hidden.length === 1;
  return [{
    key: "hidden", title: "Drawn where nobody sees", cost: ms(saved), where: lines.slice(0, LINES_NAMED).join(", ") + (lines.length > LINES_NAMED ? ` and ${lines.length - LINES_NAMED} more lines` : ""),
    detail: `${hidden.length} ${one ? "draw" : "draws"} of frame ${shot.frame} ${one ? "leaves" : "leave"} no pixel in the picture. Without ${one ? "it" : "them"} the frame would take ${ms(before - saved)} instead of ${ms(before)}.`,
    fix: "Leave out what later draws cover, or what falls outside the glass.",
  }];
}

export class AdviceView {
  private list = h("div", { className: "checks" });
  readonly body = h("div", { className: "advice" }, h("h3", { textContent: "What would help" }), this.list);
  private opened = new Set<string>();
  private showing = "";
  private studiedAt = -Infinity;

  constructor(private hooks: AdviceHooks) {}

  show(shot: Shot | null, now = performance.now()) {
    if (now - this.studiedAt < STUDY_EVERY_MS) return;
    this.studiedAt = now;
    const sim = this.hooks.sim(), perf = this.hooks.perf();
    if (!perf) return;
    const all: Advice[] = [
      ...adviceOn(sim, perf).map((f) => ({ key: `${f.kind} ${f.where}`, title: TITLES[f.kind], cost: f.msPerFrame === undefined ? `${f.count}×` : `${ms(f.msPerFrame * 1000)} a frame`, where: f.where ?? "", detail: `${f.detail[0]!.toUpperCase()}${f.detail.slice(1)}.`, fix: f.fix })),
      ...(shot ? hiddenAdvice(shot, sim.profile.round) : []),
    ];
    const showing = JSON.stringify(all);
    if (showing === this.showing) return;
    this.showing = showing;
    this.list.replaceChildren(...(all.length ? all.map((a) => this.row(a)) : [h("p", { className: "hint", textContent: "Nothing stands out in the frames since DevTools opened." })]));
  }

  private row({ key, title, cost, where, detail, fix }: Advice): HTMLElement {
    const linked = (text: string) => h("p", {}, ...linkPlaces(text, this.hooks.files, this.hooks.openSource));
    const row = h("details", { className: "rule", open: this.opened.has(key) }, h("summary", {}, h("span", { textContent: title }), h("small", { textContent: [LAST_PLACE.exec(where)?.[0], cost].filter(Boolean).join(", ") })),
      h("div", {}, where && linked(where), linked(detail), h("p", { textContent: fix })));
    row.addEventListener("toggle", () => { if (row.open) this.opened.add(key); else this.opened.delete(key); });
    return row;
  }
}
