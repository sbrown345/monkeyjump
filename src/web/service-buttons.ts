import { type BackgroundRun, readable, SERVICE_EVENTS, type ServiceEvent } from "../sim/processes.ts";
import type { AppFacts } from "./app-facts.ts";
import { button, h } from "./debug/dom.ts";

const HAPPENED = {
  steps: { "1,000 steps walked": { name: "steps" } },
  sleep: { "Bedtime": { name: "sleep" } },
  wake: { "Time to get up": { name: "wake" } },
  activity: { "Activity finished": { name: "activity", sport: 0, subSport: 0 } },
  goal: { "Step goal reached": { name: "goal", goal: "steps" }, "Floors goal reached": { name: "goal", goal: "floors" }, "Active minutes goal reached": { name: "goal", goal: "minutes" } },
} as const satisfies Record<string, Record<string, ServiceEvent>>;

export interface ServiceActs { start(event: ServiceEvent): void; send(message: unknown): void }

// The things that start this app's background service, and a message from its phone app.
export function serviceButtons({ events, phoneMessages }: Pick<AppFacts, "events" | "phoneMessages">, { start, send }: ServiceActs): HTMLElement | null {
  const problem = h("p", { className: "wrong", hidden: true }), input = h("input", { placeholder: '{"do": "list"}', spellcheck: false, ariaLabel: "Message from the phone app, as JSON" });
  const trying = (run: () => void) => () => {
    problem.hidden = true;
    try { run(); } catch (e) {
      problem.textContent = e instanceof Error ? e.message : String(e);
      problem.hidden = false;
    }
  };
  const happened = events.flatMap((name) => (name === "message" || name === "signin" ? [] : Object.entries(HAPPENED[name]).map(([label, event]) => button(label, trying(() => start(event))))));
  if (!happened.length && !phoneMessages) return null;
  return h("section", {}, h("h3", { textContent: "What happens to the watch" }),
    happened.length > 0 && h("p", { textContent: "Each one starts the app's background service, with the app open or closed." }),
    happened.length > 0 && h("div", { className: "buttons" }, ...happened),
    phoneMessages && h("h4", { textContent: "Message from the phone app" }),
    phoneMessages && h("div", { className: "buttons" }, input, button("Send", trying(() => {
      let message: unknown;
      try { message = JSON.parse(input.value) as unknown; } catch { throw new Error('Type JSON, like {"do": "list"}'); }
      send(message);
    }))),
    problem);
}

export function howItWent({ event, ended, crash, data }: BackgroundRun): string {
  const { calls } = SERVICE_EVENTS[event];
  if (crash) return `The background service crashed in ${calls}(): ${crash.kind}`;
  if (ended === "timeout") return `The background service was stopped after 30 s in ${calls}()`;
  return `The background service ran ${calls}()${data === null ? "" : ` and handed the app ${JSON.stringify(readable(data))}`}`;
}
