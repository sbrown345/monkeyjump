import type { Profile, ScreenFraction } from "../sim/profile.ts";

export interface Pusher {
  x: number; // 0 to 1 across the watch's case
  y: number;
  turnDeg: number; // the way it sticks out: 0 is right, 90 is down
}

const CORNER = 0.12;
const HALF_HOUR_DEG = 15;

function placeOnScreen({ buttons }: Pick<Profile, "buttons">, key: string): ScreenFraction | undefined {
  const find = (id: string) => buttons.find((b) => b.id === id && !b.hold)?.at;
  if (key !== "light") return find(key === "back" ? "esc" : key);
  // Garmin's device files leave LIGHT out. On the watch it is opposite START.
  const start = find("enter");
  return find("light") ?? (start && { x: 1 - start.x, y: start.y });
}

export function pusherFor(profile: Pick<Profile, "buttons" | "round">, key: string): Pusher | undefined {
  const at = placeOnScreen(profile, key);
  if (!at) return undefined;
  const x = at.x - 0.5, y = at.y - 0.5;
  if (profile.round) {
    const turnDeg = Math.round((Math.atan2(y, x) * 180) / Math.PI / HALF_HOUR_DEG) * HALF_HOUR_DEG, turn = (turnDeg * Math.PI) / 180;
    return { x: 0.5 + Math.cos(turn) / 2, y: 0.5 + Math.sin(turn) / 2, turnDeg };
  }
  const along = (part: number) => Math.max(CORNER, Math.min(1 - CORNER, part));
  if (Math.abs(x) >= Math.abs(y)) return x > 0 ? { x: 1, y: along(at.y), turnDeg: 0 } : { x: 0, y: along(at.y), turnDeg: 180 };
  return y > 0 ? { x: along(at.x), y: 1, turnDeg: 90 } : { x: along(at.x), y: 0, turnDeg: -90 };
}
