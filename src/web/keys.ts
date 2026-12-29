import type { SwipeDirection } from "../sim/sim.ts";

export const WATCH_BUTTONS = ["light", "up", "down", "enter", "back"];

export interface Spot {
  x?: number;
  y?: number;
  liftsAtOnce?: true;
}

export type KeyTarget = { button: string } | { swipe: SwipeDirection } | Spot;
export type KeyMap = Record<string, KeyTarget>;

export const SIDES: Record<string, Spot> = { left: { x: 0.2 }, right: { x: 0.8 }, top: { y: 0.15 }, bottom: { y: 0.85 } };

export const SWIPE_EDGES: Record<SwipeDirection, string> = { up: "top", down: "bottom", left: "left", right: "right" };

const DEFAULT_KEYS: KeyMap = {
  arrowup: { button: "up" }, arrowdown: { button: "down" }, arrowleft: SIDES.left!, arrowright: SIDES.right!,
  enter: { button: "enter" }, control: { button: "enter" }, " ": { button: "enter" }, escape: { button: "back" }, backspace: { button: "back" }, l: { button: "light" },
};
const CAPS: Record<string, string> = { arrowup: "↑", arrowdown: "↓", arrowleft: "←", arrowright: "→", enter: "Enter", control: "Ctrl", " ": "Space", escape: "Esc", backspace: "Backspace", shift: "Shift" };
const NAMED: Record<string, string> = { space: " ", enter: "enter", shift: "shift", backspace: "backspace", "up arrow": "arrowup", "down arrow": "arrowdown", "left arrow": "arrowleft", "right arrow": "arrowright" };
const CAPS_SHOWN = 2;

export const capOf = (key: string) => CAPS[key] ?? key.toUpperCase();

export const isButton = (target: KeyTarget): target is { button: string } => "button" in target;
export const isSwipe = (target: KeyTarget): target is { swipe: SwipeDirection } => "swipe" in target;

export function readKeyName(name: string): string {
  const key = name.length > 1 ? name.trim().toLowerCase() : name.toLowerCase(), found = NAMED[key] ?? key;
  if (found.length !== 1 && !(key in NAMED)) throw new Error(`the keys name "${name}": use one character, such as "w", or ${Object.keys(NAMED).join(", ")}`);
  return found;
}

export function readKeyTarget(text: string): KeyTarget {
  const tapped = /^\s*tap\s+(.+)$/i.exec(text)?.[1];
  if (tapped) {
    const target = readKeyTarget(tapped);
    if (isButton(target) || isSwipe(target)) throw new Error(`the keys give "${text}": tap goes before a place on the screen, such as "tap left"`);
    return { ...target, liftsAtOnce: true };
  }
  const name = text.trim().toLowerCase(), button = name === "start" ? "enter" : name;
  if (Object.hasOwn(SIDES, name)) return SIDES[name]!;
  if (WATCH_BUTTONS.includes(button)) return { button };
  if (name === "middle") return { x: 0.5, y: 0.5 };
  const [, side, inPercent] = /^(left|right|top|bottom)\s+(\d+(?:\.\d+)?)%$/.exec(name) ?? [];
  if (side && Number(inPercent) <= 100) {
    const far = side === "right" || side === "bottom", at = (far ? 100 - Number(inPercent) : Number(inPercent)) / 100;
    return side === "left" || side === "right" ? { x: at } : { y: at };
  }
  const swipe = /^swipe\s+(up|down|left|right)$/.exec(name)?.[1];
  if (swipe) return { swipe: swipe as SwipeDirection };
  const [, x, y] = /^(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/.exec(name) ?? [];
  if (x === undefined || Number(x) > 100 || Number(y) > 100) throw new Error(`the keys give "${text}": use ${Object.keys(SIDES).join(", ")}, middle, a distance in from a side such as "bottom 5%", a spot such as "20% 70%", a tap such as "tap left", a swipe such as "swipe left", or a watch button (light, up, down, start, back)`);
  return { x: Number(x) / 100, y: Number(y) / 100 };
}

export function placeOf(target: KeyTarget): string {
  if (isButton(target)) return target.button;
  if (isSwipe(target)) return `swipe ${target.swipe}`;
  const { x, y } = target, percent = (part = 0.5) => `${Number((part * 100).toFixed(2))}%`;
  return Object.keys(SIDES).find((name) => SIDES[name]!.x === x && SIDES[name]!.y === y) ?? `${percent(x)} ${percent(y)}`;
}

// A browser closes its tab on Ctrl and W, whatever the page says, so Ctrl is no Start beside letters.
export function pageKeys(own: KeyMap): KeyMap {
  const { control, ...others } = DEFAULT_KEYS;
  return { ...(Object.keys(own).some((key) => /^[a-z]$/.test(key)) ? others : DEFAULT_KEYS), ...own };
}

export function capsFor(button: string, own: KeyMap): string[] {
  const keys = pageKeys(own), presses = (key: string) => { const target = keys[key]!; return isButton(target) && target.button === button; };
  return [...new Set([...Object.keys(own), ...Object.keys(keys)])].filter(presses).slice(0, CAPS_SHOWN);
}

export function fingerAt(oldestFirst: Iterable<Spot>): [x: number, y: number] {
  const at: Spot = {};
  for (const { x, y } of oldestFirst) { at.x = x ?? at.x; at.y = y ?? at.y; }
  return [at.x ?? 0.5, at.y ?? 0.5];
}

export function menuButton({ x, y }: Spot): string | undefined {
  if (x !== undefined && y !== undefined) return undefined;
  return x === undefined ? (y! < 0.5 ? "up" : "down") : x < 0.5 ? "back" : "enter";
}
