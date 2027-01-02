import type { FrameRec } from "../../sim/sim.ts";
import { ms } from "./dom.ts";
import type { Turn } from "./timeline.ts";

export interface Parts { callbacks: number; code: number; calls: number; gpu: number; push: number; idle: number }
export type Limit = "the GPU" | "its own code" | "its calls into the watch" | "other callbacks" | "the watch's fastest";

const HELPS: Record<Exclude<Limit, "the watch's fastest">, string> = {
  "the GPU": "Drawing fewer or cheaper pixels helps most.",
  "its own code": "Doing less in Monkey C helps most, and cheaper pixels hardly do.",
  "its calls into the watch": "Fewer calls help most, such as text kept in a buffer.",
  "other callbacks": "A timer or input callback held the frame up. Doing less there helps most.",
};

export function partsOf({ runsUs, frame }: { runsUs: number; frame: FrameRec | null }): Parts {
  if (!frame) return { callbacks: runsUs, code: 0, calls: 0, gpu: 0, push: 0, idle: 0 };
  const { us, bytecodeUs, floorWaitUs, nativeUs } = frame, gpu = (nativeUs["Gpu.wait"] ?? 0) + (nativeUs["Gpu.afterUpdate"] ?? 0), push = (nativeUs.framePresent ?? 0) - floorWaitUs;
  return { callbacks: runsUs, code: bytecodeUs, calls: Math.max(0, us - bytecodeUs - gpu - push - floorWaitUs), gpu, push, idle: floorWaitUs };
}

export function limitOf(turn: Pick<Turn, "runsUs" | "frame">): { by: Limit; us: number } {
  const { callbacks, code, calls, gpu, idle } = partsOf(turn);
  const all: [Exclude<Limit, "the watch's fastest">, number][] = [["the GPU", gpu], ["its own code", code], ["its calls into the watch", calls], ["other callbacks", callbacks]];
  const [by, us] = all.reduce((most, one) => (one[1] > most[1] ? one : most));
  if (idle > 0 && by !== "other callbacks") return { by: "the watch's fastest", us: idle };
  return { by, us };
}

export function limitText(turn: Turn): string {
  const { by, us } = limitOf(turn);
  const before = turn.runsUs >= 1000 ? ` A timer or input callback before it took ${ms(turn.runsUs)} more.` : "";
  return by === "the watch's fastest" ? `As fast as this watch draws, with ${ms(us)} to spare.${before}` : `It spent the most on ${by}: ${ms(us)} of ${ms(turn.us)}. ${HELPS[by]}`;
}
