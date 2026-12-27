// A real watch running controller/ (MJ Link) as the buttons and touchscreen of a simulated one.
import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const TOOLS = join(import.meta.dir, "..", "..", "tools");
const EVENT_BYTES = 6;
// Garmin's WatchUi.KEY_* numbers.
const BUTTONS: Record<number, string> = { 4: "enter", 5: "back", 8: "down", 13: "up" };

export type ControllerEvent =
  | { kind: "screen"; width: number; height: number }
  | { kind: "press" | "release"; button: string }
  | { kind: "land" | "move"; x: number; y: number }
  | { kind: "lift" };

/** One packet from Radio.mc: a counter byte, then events of six bytes. `atMs` is the watch's clock, which wraps at 65,536. */
export function readPacket(packet: Uint8Array): { count: number; events: (ControllerEvent & { atMs: number })[] } {
  if (packet.length < 1 + EVENT_BYTES || (packet.length - 1) % EVENT_BYTES) throw new Error(`MJ Link sent ${packet.length} bytes, which isn't a whole packet. Install the MJ Link from this copy of mj`);
  const events = [];
  for (let i = 1; i < packet.length; i += EVENT_BYTES) {
    const [kind, low, high, p, q, r] = packet.subarray(i, i + EVENT_BYTES) as unknown as [number, number, number, number, number, number];
    events.push({ ...eventOf(kind, p | ((q & 15) << 8), (q >> 4) | (r << 4)), atMs: low | (high << 8) });
  }
  return { count: packet[0]!, events };
}

function eventOf(kind: number, a: number, b: number): ControllerEvent {
  switch (kind) {
    case 0: return { kind: "screen", width: a, height: b };
    case 1: case 2: {
      const button = BUTTONS[a];
      if (!button) throw new Error(`MJ Link sent button ${a}, which mj doesn't know`);
      return { kind: kind === 1 ? "press" : "release", button };
    }
    case 3: return { kind: "land", x: a, y: b };
    case 4: return { kind: "move", x: a, y: b };
    case 5: return { kind: "lift" };
    default: throw new Error(`MJ Link sent event ${kind}, which mj doesn't know. Install the MJ Link from this copy of mj`);
  }
}

/** What a controller can do to a simulated watch. */
export interface Hand {
  press(button: string): void;
  release(button: string): void;
  land(x: number, y: number): void;
  move(x: number, y: number): void;
  lift(): void;
}

/** Plays a controller's packets on a simulated watch, whose screen may be another size. */
export class Controller {
  private from: { width: number; height: number } | null = null;
  private held = new Set<string>();
  private touching = false;

  constructor(private hand: Hand, private to: { width: number; height: number }) {}

  hear(packet: Uint8Array) {
    for (const event of readPacket(packet).events) this.play(event);
  }

  /** Lets go of everything, as when the link drops mid-press. */
  lost() {
    for (const button of this.held) this.hand.release(button);
    this.held.clear();
    if (this.touching) this.hand.lift();
    this.touching = false;
    this.from = null;
  }

  private play(event: ControllerEvent) {
    switch (event.kind) {
      case "screen": this.from = event; return;
      case "press": this.held.add(event.button); return this.hand.press(event.button);
      case "release": if (this.held.delete(event.button)) this.hand.release(event.button); return;
      case "land": this.touching = true; return this.hand.land(...this.placeOf(event));
      case "move": if (this.touching) this.hand.move(...this.placeOf(event)); return;
      case "lift": if (this.touching) this.hand.lift(); this.touching = false;
    }
  }

  private placeOf({ x, y }: { x: number; y: number }): [number, number] {
    if (!this.from) throw new Error("MJ Link touched before it said how big its screen is");
    const scale = (at: number, from: number, to: number) => Math.min(to - 1, Math.floor((at * to) / from));
    return [scale(x, this.from.width, this.to.width), scale(y, this.from.height, this.to.height)];
  }
}

export type LinkNews =
  | { news: "ready" | "connected" | "lost" }
  | { news: "slow"; why: string }
  | { news: "failed"; why: string };

/** Lets one MJ Link connect over this computer's Bluetooth. Call the result to stop. */
export function listenForWatch(hooks: { packet(bytes: Uint8Array): void; news(news: LinkNews): void }): () => void {
  if (process.platform !== "linux") {
    hooks.news({ news: "failed", why: "A watch can only be a controller on Linux so far" });
    return () => {};
  }
  const helper = Bun.spawn(["/usr/bin/python3", "-I", join(TOOLS, "controller.py"), FAST_LINK], { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  let stopped = false;
  void (async () => {
    const wrong = new Response(helper.stderr).text();
    let rest = "", failed = false;
    for await (const chunk of helper.stdout.pipeThrough(new TextDecoderStream())) {
      const lines = (rest + chunk).split("\n");
      rest = lines.pop()!;
      for (const line of lines) {
        const said = JSON.parse(line) as LinkNews | { packet: string };
        if ("packet" in said) hooks.packet(Uint8Array.fromHex(said.packet));
        else { failed ||= said.news === "failed"; hooks.news(said); }
      }
    }
    if (!stopped && !failed) hooks.news({ news: "failed", why: (await wrong).trim().split("\n").at(-1) || "The Bluetooth helper stopped" });
  })();
  return () => { stopped = true; helper.kill(); };
}

const FAST_LINK = join(homedir(), ".monkeyjump", "controller-fast");

/** Builds the small program that asks the watch for a fast link, and gives the command that lets it. */
export function buildFastLink(): string {
  if (!existsSync(join(homedir(), ".monkeyjump"))) mkdirSync(join(homedir(), ".monkeyjump"), { mode: 0o700 });
  const built = Bun.spawnSync(["cc", "-O2", "-Wall", "-Wextra", "-Werror", "-o", FAST_LINK, join(TOOLS, "controller-fast.c")]);
  if (!built.success) throw new Error(`cc failed: ${built.stderr}`);
  return `sudo setcap cap_net_raw+ep ${FAST_LINK}`;
}
