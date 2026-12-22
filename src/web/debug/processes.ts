import { type NotificationRec, readable } from "../../sim/processes.ts";
import type { Simulator } from "../../sim/sim.ts";
import type { NotificationLaunch } from "../../toybox/background.ts";
import type { AppFacts } from "../app-facts.ts";
import type { Action } from "../tape.ts";
import { button, h, kb } from "./dom.ts";

const TIMER = { start: "Start", pause: "Pause", resume: "Resume", lap: "Lap", stop: "Stop", reset: "Reset" } as const;
const ENDED = { exit: "Background.exit", timeout: "stopped at the 30 s limit", crash: "crashed" };
const NEWEST = 20;

export interface ProcessHooks {
  facts: AppFacts;
  act(...action: Action): unknown;
  restart(notification?: NotificationLaunch): void;
}

const hint = (text: string) => h("p", { className: "hint", textContent: text });
const json = (v: unknown) => JSON.stringify(readable(v));

// What the watch does to an app from outside: another app over it, its background service, its notifications.
export class ProcessList {
  readonly body: HTMLElement;
  private cover: HTMLButtonElement;
  private due = hint("");
  private runs = h("div", { className: "runs" });
  private notes = h("div", { className: "runs" });
  private shown = "";

  constructor(private sim: () => Simulator, private hooks: ProcessHooks) {
    const { facts, act } = hooks;
    this.cover = button("", () => { act(this.sim().suspended ? "uncover" : "cover"); this.show(); }, "The view gets onHide, and onShow when it comes back. Its timers keep running");
    this.body = h("div", { className: "processes" },
      h("h3", { textContent: "On the watch" }),
      h("div", { className: "buttons" }, this.cover, button("Restart app", () => hooks.restart(), "onHide and onStop, then a new launch")),
      ...(facts.kind === "field" ? [h("h3", { textContent: "Activity timer" }), h("div", { className: "buttons" }, ...(Object.keys(TIMER) as (keyof typeof TIMER)[]).map((what) => button(TIMER[what], () => { act("timer", what); })))] : []),
      ...(facts.service ? [h("h3", { textContent: "Background service" }), h("div", { className: "buttons" }, button("Run it now", () => { act("service"); this.show(); }, "Calls onTemporalEvent in a process of its own")), this.due, facts.web ? hint("It gets the replies you mocked. Requests to the internet don't come back in time for a service here.") : null, this.runs] : []),
      ...(facts.notifies ? [h("h3", { textContent: "Notifications" }), this.notes] : []));
  }

  show() {
    const sim = this.sim(), { runs, notifications, wakeRequests, nextTemporalS, temporal } = sim.sys;
    this.cover.textContent = sim.suspended ? "Come back to the app" : "Open another app over it";
    this.cover.disabled = sim.exited || !!sim.crash;
    this.due.textContent = nextTemporalS === null ? "No event is due." : `Next in ${Math.max(0, Math.round(nextTemporalS - sim.timeS()))} s${temporal && "everyS" in temporal ? `, then every ${temporal.everyS / 60} minutes` : ""}.`;
    const shown = JSON.stringify([runs.length, notifications, wakeRequests, sim.exited]);
    if (shown === this.shown) return;
    this.shown = shown;
    this.runs.replaceChildren(...runs.slice(-NEWEST).reverse().map((run) => h("div", { className: "run" },
      h("b", { textContent: run.crash ? `${run.crash.kind}: ${run.crash.detail}` : ENDED[run.ended], className: run.ended === "exit" ? "" : "wrong" }),
      h("small", { textContent: `at ${(run.atMs / 1000).toFixed(1)} s, ran ${run.ranMs} ms, ${kb(run.peakBytes)} of ${kb(run.limitBytes)}` }),
      run.crash?.stack.length ? h("code", { textContent: run.crash.stack.join("\n") }) : null,
      run.data === null ? null : h("code", { textContent: `onBackgroundData(${json(run.data)})` }))),
    ...wakeRequests.slice(-NEWEST).reverse().map(({ ms, text }) => h("div", { className: "run" }, h("b", { textContent: `Asked to open the app: "${text}"` }), h("small", { textContent: `at ${(ms / 1000).toFixed(1)} s` }))));
    const notes = notifications.map((n, index) => this.note(n, index)).slice(-NEWEST).reverse();
    this.notes.replaceChildren(...(notes.length ? notes : [hint("The app has shown none yet.")]));
  }

  private note(n: NotificationRec, index: number): HTMLElement {
    const answer = (choice: "dismiss" | "open" | number) => () => {
      const launch = this.hooks.act("notification", index, choice) as NotificationLaunch | null;
      if (launch) this.hooks.restart(launch);
      this.show();
    };
    return h("div", { className: "run" },
      h("b", { textContent: n.title }), h("span", { textContent: [n.subTitle, n.body].filter(Boolean).join(". ") }),
      h("small", { textContent: `at ${(n.ms / 1000).toFixed(1)} s${n.from === "app" ? "" : `, from the ${n.from}`}${n.hasData ? `, with ${json(n.data)}` : ""}${n.open ? "" : ", gone"}` }),
      n.open && h("div", { className: "buttons" }, ...n.actions.map(({ label }, i) => button(label, answer(i))), button("Tap the notification", answer("open"), "The launch action every notification has"), button("Dismiss", answer("dismiss"))));
  }
}
