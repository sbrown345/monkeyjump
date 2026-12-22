import { hasButton, type Profile } from "../sim/profile.ts";

export interface InputDevice {
  width: number;
  height: number;
  touch: boolean;
  keys: string[];
}

export const inputDevice = (p: Profile): InputDevice => ({
  width: p.width,
  height: p.height,
  touch: p.touch,
  keys: ["enter", "up", "down", "back"].filter((k) => hasButton(p, k)),
});

export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SWIPES = ["up", "down", "left", "right"];

export function searchActions(d: InputDevice): string[] {
  return [
    ...d.keys.map((k) => `press ${k}`),
    ...(d.keys.includes("up") ? ["hold up 1s"] : []),
    ...(d.touch ? [`tap ${d.width >> 1} ${d.height >> 1}`, ...SWIPES.map((s) => `swipe ${s}`)] : []),
    "wait 1s",
    "relaunch 500ms",
  ];
}

export function randomStep(random: () => number, d: InputDevice): string {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)]!;
  const x = () => Math.floor(random() * d.width), y = () => Math.floor(random() * d.height);
  const ms = (max: number) => `${10 + Math.floor(random() * max)}ms`;
  const kinds: [weight: number, make: () => string][] = [
    [30, () => `press ${pick(d.keys)} ${ms(200)}`],
    [6, () => `hold ${pick(d.keys.filter((k) => k !== "down"))} ${ms(1500)}`],
    [14, () => `wait ${ms(1500)}`],
    [2, () => `wait ${2 + Math.floor(random() * 8)}s`],
    [2, () => "relaunch 500ms"],
    [2, () => `suspend ${ms(3000)}`],
    [2, () => `tilt ${Math.floor(random() * 2000 - 1000)} ${Math.floor(random() * 2000 - 1000)} ${Math.floor(random() * 2000 - 1000)}`],
    ...(d.touch ? [
      [20, () => `tap ${x()} ${y()}`],
      [10, () => `swipe ${pick(SWIPES)}`],
      [12, () => `drag ${x()} ${y()} ${x()} ${y()} ${ms(900)}`],
    ] as [number, () => string][] : []),
  ];
  let at = random() * kinds.reduce((sum, [w]) => sum + w, 0);
  for (const [w, make] of kinds) if ((at -= w) < 0) return make();
  return "wait 100ms";
}
