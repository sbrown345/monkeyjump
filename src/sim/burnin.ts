import { apiHas } from "../api/apimir.ts";
import type { Simulator } from "./sim.ts";

export const BURN_IN_LIMITS = { luminancePct: 10, litPct: 10, minutes: 3 };

// Garmin's AMOLED FAQ: the original Venu shuts the screen off at 10% of its pixels lit or a pixel lit for over 3 minutes.
// Since the Venu 2 the rule is 10% of the screen's luminance, and it tells the two apart by getDisplayMode.
export type BurnInRule = "luminance" | "pixels";

export interface BurnIn {
  minutes: number;
  rule: BurnInRule;
  maxLuminancePct: number;
  maxLitPct: number;
  avgLitPct: number;
  maxConsecutiveMinutes: number;
  ok: boolean;
}

const hundredths = (n: number) => Math.round(n * 100) / 100;

// Garmin doesn't say how it measures luminance. Weighting the sRGB values as they are never comes out below the light they give.
const luminance = (c: number) => (0.2126 * ((c >>> 16) & 255) + 0.7152 * ((c >>> 8) & 255) + 0.0722 * (c & 255)) / 255;

function visiblePixels({ profile: { width, height, round } }: Simulator): number[] {
  const cx = (width - 1) / 2, cy = (height - 1) / 2, r2 = (Math.min(width, height) / 2) ** 2;
  return Array.from({ length: width * height }, (_, i) => i).filter((i) => !round || ((i % width) - cx) ** 2 + (Math.floor(i / width) - cy) ** 2 <= r2);
}

// Looks at the screen once a minute, and yields after each. `minutesLit` is the longest each pixel stayed lit.
export function* watchBurnIn(sim: Simulator, minutes: number): Generator<BurnIn & { minutesLit: Uint16Array }, void> {
  const visible = visiblePixels(sim), { width, height } = sim.profile;
  const streak = new Uint16Array(width * height), minutesLit = new Uint16Array(width * height);
  const { luminancePct, litPct, minutes: longestAllowed } = BURN_IN_LIMITS, rule: BurnInRule = apiHas(sim.api, "Toybox.System", "getDisplayMode", sim.profile.ciqVersion) ? "luminance" : "pixels";
  let maxLuminance = 0, maxLit = 0, sumLit = 0, longest = 0;
  for (let minute = 1; minute <= minutes; minute++) {
    if (minute > 1) sim.runFor(60_000);
    if (minute > 1 && (sim.crash || sim.exited)) return;
    const { px } = sim.screenshot();
    let lit = 0, light = 0;
    for (const i of visible) {
      if ((px[i]! & 0xffffff) === 0) { streak[i] = 0; continue; }
      lit++;
      light += luminance(px[i]!);
      const now = ++streak[i]!;
      if (now > minutesLit[i]!) minutesLit[i] = now;
      if (now > longest) longest = now;
    }
    const share = (n: number) => (n / Math.max(1, visible.length)) * 100, pct = share(lit);
    maxLuminance = Math.max(maxLuminance, share(light));
    maxLit = Math.max(maxLit, pct);
    sumLit += pct;
    const ok = rule === "luminance" ? hundredths(maxLuminance) < luminancePct : maxLit <= litPct && longest <= longestAllowed;
    yield { minutes: minute, rule, maxLuminancePct: hundredths(maxLuminance), maxLitPct: hundredths(maxLit), avgLitPct: hundredths(sumLit / minute), maxConsecutiveMinutes: longest, ok, minutesLit };
  }
}

export function burnIn(sim: Simulator, minutes: number): BurnIn {
  const { minutesLit: _, ...result } = [...watchBurnIn(sim, minutes)].at(-1)!;
  return result;
}
