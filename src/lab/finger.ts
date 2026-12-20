import type { Cost } from "../sim/profile.ts";

const SWITCHED = /^#F (\w+) .* sw=(\d+) swMs=(\d+) /gm;

// Switching touch off took no time in MJ Finger, so switching it on carries the whole sum.
export function fitFinger(log: string): Record<string, Cost> | null {
  const parts = [...log.matchAll(SWITCHED)].map((m) => ({ name: m[1]!, on: Math.floor(Number(m[2]) / 2), ms: Number(m[3]) })).filter((p) => p.on > 0);
  const on = parts.reduce((n, p) => n + p.on, 0);
  if (!on || !log.includes("#F done")) return null;
  const ms = parts.reduce((sum, p) => sum + p.ms, 0) / on;
  return {
    "touch.switchOn": { us: Math.round(ms * 1000), source: "watch", note: `MJ Finger, read ${new Date().toISOString().slice(0, 10)}: ${on} times configureTouchEvents switched touch back on (${parts.map((p) => p.name).join(", ")})` },
  };
}
