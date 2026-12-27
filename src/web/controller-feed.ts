import type { ControllerEvent } from "./controller.ts";

interface Tab { send(text: string): unknown }

/** Sends a controller's events to one tab at a time: the one that came into view last. */
export class ControllerFeed<T extends Tab> {
  private tab: T | undefined;
  private screen: ControllerEvent | undefined;

  follow(tab: T | undefined) {
    if (tab === this.tab) return;
    if (this.screen) this.send(null);
    this.tab = tab;
    if (this.screen) this.send([this.screen]);
  }

  leave(tab: T, others: Iterable<T>) {
    if (tab !== this.tab) return;
    const [next] = others;
    this.follow(next);
  }

  hear(events: ControllerEvent[]) {
    this.screen = events.findLast((e) => e.kind === "screen") ?? this.screen;
    this.send(events);
  }

  lost() {
    this.screen = undefined;
    this.send(null);
  }

  private send(controller: ControllerEvent[] | null) { this.tab?.send(JSON.stringify({ controller })); }
}
