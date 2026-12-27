import type { Entry } from "./tape.ts";

const TAP_SHOWS_US = 250_000;

export interface PressSpan { key: string; fromUs: number; toUs: number }
export interface TouchSpan { fromUs: number; toUs: number; path: [us: number, x: number, y: number][] }

const ALIAS: Record<string, string> = { esc: "back", start: "enter" };
export const buttonName = (key: string) => ALIAS[key] ?? key;

export function shownInputs(tape: Entry[]): { presses: PressSpan[]; touches: TouchSpan[] } {
  const presses: PressSpan[] = [], touches: TouchSpan[] = [], held = new Map<string, PressSpan>();
  let finger: TouchSpan | null = null;
  const until = (span: { fromUs: number; toUs: number }, us: number) => { span.toUs = Math.max(us, span.fromUs + TAP_SHOWS_US); };
  for (const [seat, , us, ...action] of tape) {
    if (seat !== 0) continue;
    if (action[0] === "press") {
      const span = { key: buttonName(action[1]), fromUs: us, toUs: Infinity };
      held.set(action[1], span);
      presses.push(span);
    } else if (action[0] === "release") {
      const span = held.get(action[1]);
      if (span) until(span, us);
      held.delete(action[1]);
    } else if (action[0] === "hold") {
      const span = { key: buttonName(action[1]), fromUs: us, toUs: 0 };
      until(span, us + action[2] * 1000);
      presses.push(span);
    } else if (action[0] === "touch") touches.push(finger = { fromUs: us, toUs: Infinity, path: [[us, action[1], action[2]]] });
    else if (action[0] === "move") finger?.path.push([us, action[1], action[2]]);
    else if (action[0] === "lift") {
      if (finger) until(finger, us);
      finger = null;
    } else if (action[0] === "tap") touches.push({ fromUs: us, toUs: us + TAP_SHOWS_US, path: [[us, action[1], action[2]]] });
    else if (action[0] === "drag") {
      const [, points, ms] = action, legUs = (ms * 1000) / (points.length - 1);
      const span: TouchSpan = { fromUs: us, toUs: 0, path: points.map(([x, y], i) => [us + i * legUs, x, y]) };
      until(span, us + ms * 1000);
      touches.push(span);
    }
  }
  return { presses, touches };
}

export function fingerAt({ path }: TouchSpan, us: number): { x: number; y: number } {
  const i = path.findLastIndex(([at]) => at <= us), [fromUs, x, y] = path[Math.max(0, i)]!, next = path[i + 1];
  if (!next) return { x, y };
  const part = (us - fromUs) / (next[0] - fromUs);
  return { x: x + (next[1] - x) * part, y: y + (next[2] - y) * part };
}
