import type { Simulator } from "./sim.ts";

export const BURN_IN_LIMITS = { litPct: 10, minutes: 3 };

export interface BurnIn {
  minutes: number;
  maxLitPct: number;
  avgLitPct: number;
  maxConsecutiveMinutes: number;
  ok: boolean;
}

const hundredths = (n: number) => Math.round(n * 100) / 100;

function visiblePixels({ profile: { width, height, round } }: Simulator): number[] {
  const cx = (width - 1) / 2, cy = (height - 1) / 2, r2 = (Math.min(width, height) / 2) ** 2;
  return Array.from({ length: width * height }, (_, i) => i).filter((i) => !round || ((i % width) - cx) ** 2 + (Math.floor(i / width) - cy) ** 2 <= r2);
}

// Looks at the screen once a minute, and yields after each. `minutesLit` is the longest each pixel stayed lit.
export function* watchBurnIn(sim: Simulator, minutes: number): Generator<BurnIn & { minutesLit: Uint16Array }, void> {
  const visible = visiblePixels(sim), { width, height } = sim.profile;
  const streak = new Uint16Array(width * height), minutesLit = new Uint16Array(width * height);
  let maxLit = 0, sumLit = 0, longest = 0;
  for (let minute = 1; minute <= minutes; minute++) {
    if (minute > 1) sim.runFor(60_000);
    if (minute > 1 && (sim.crash || sim.exited)) return;
    const { px } = sim.screenshot();
    let lit = 0;
    for (const i of visible) {
      if ((px[i]! & 0xffffff) === 0) { streak[i] = 0; continue; }
      lit++;
      const now = ++streak[i]!;
      if (now > minutesLit[i]!) minutesLit[i] = now;
      if (now > longest) longest = now;
    }
    const pct = (lit / Math.max(1, visible.length)) * 100;
    maxLit = Math.max(maxLit, pct);
    sumLit += pct;
    yield { minutes: minute, maxLitPct: hundredths(maxLit), avgLitPct: hundredths(sumLit / minute), maxConsecutiveMinutes: longest, ok: maxLit <= BURN_IN_LIMITS.litPct && longest <= BURN_IN_LIMITS.minutes, minutesLit };
  }
}

export function burnIn(sim: Simulator, minutes: number): BurnIn {
  const { minutesLit: _, ...result } = [...watchBurnIn(sim, minutes)].at(-1)!;
  return result;
}
