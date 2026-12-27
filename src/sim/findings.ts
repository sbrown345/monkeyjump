import type { Profile } from "./profile.ts";
import { causeText, firstChangedFrame, type FrameStat, type TraceView } from "./perf-trace.ts";

export const FINDING_KINDS = ["unchangedFrames", "droppedTicks", "inputLatency", "redrawnBuffers", "repeatedText", "watchdogHeadroom"] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];

export interface Finding {
  kind: FindingKind;
  count: number;
  msPerFrame?: number;
  totalMs?: number;
  where: string | null;
  detail: string;
  fix: string;
  stats?: Record<string, number>;
}

interface Detector {
  ratchet: boolean;
  detect: (t: TraceView, p: Profile) => Finding[];
}

const REPEATED_TEXT_MIN_FRAMES = 10;
export const WATCHDOG_WARN_SHARE = 0.5;

const ms = (us: number) => Math.round(us / 10) / 100;
const frameUs = (f: FrameStat) => f.workUs + f.presentUs + f.floorWaitUs;
const frameKey = (run: number, n: number) => `${run}:${n}`;

function groups<T>(xs: T[], key: (x: T) => string): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    let g = m.get(k);
    if (!g) m.set(k, (g = []));
    g.push(x);
  }
  return [...m];
}

function percentile(xs: number[], p: number): number {
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0;
}

export const FINDINGS: Record<FindingKind, Detector> = {
  unchangedFrames: {
    ratchet: true,
    detect: (t) => groups(t.frames.filter((f) => !f.changed && f.cause?.by !== "view shown"), (f) => causeText(f.cause)).map(([where, fs]) => {
      const us = fs.reduce((s, f) => s + frameUs(f), 0);
      return {
        kind: "unchangedFrames", count: fs.length, msPerFrame: ms(us / fs.length), totalMs: ms(us), where,
        detail: `${fs.length} of ${t.frames.length} frames drew the same pixels as the frame before`,
        fix: "The screen keeps nothing between updates, so an identical frame is saved only by not asking for it: call requestUpdate only when what onUpdate draws has changed.",
      };
    }),
  },
  droppedTicks: {
    ratchet: true,
    detect: (t) => groups(t.drops, (d) => d.timer).map(([where, ds]) => {
      const missed = ds.reduce((s, d) => s + d.missed, 0);
      return {
        kind: "droppedTicks", count: missed, where,
        detail: `${missed} ticks dropped over ${ds.length} late firings`,
        fix: "Repeating timer ticks don't queue on the watch: a tick due during a long frame is dropped. Keep frames shorter than the timer's period, or count elapsed time with System.getTimer() instead of ticks.",
      };
    }),
  },
  inputLatency: {
    ratchet: false,
    detect: (t, p) => {
      const floorUs = p.costs.frameMin?.us ?? 0;
      const waits = t.inputs.map((i) => i.deliveredUs - i.pressedUs);
      const late = waits.filter((w) => w > floorUs).length;
      if (!late) return [];
      const worst = t.inputs[waits.indexOf(Math.max(...waits))]!;
      const shown = t.inputs.flatMap((i, k) => {
        const f = firstChangedFrame(t, i, t.inputs[k + 1]);
        return f ? [f.startUs + frameUs(f) - i.pressedUs] : [];
      });
      const stats = {
        deliveredP50Ms: ms(percentile(waits, 0.5)), deliveredMaxMs: ms(Math.max(...waits)),
        ...(shown.length ? { shownP50Ms: ms(percentile(shown, 0.5)), shownMaxMs: ms(Math.max(...shown)) } : {}),
      };
      return [{
        kind: "inputLatency", count: late, where: `${worst.label} at ${ms(worst.pressedUs)} ms`, stats,
        detail: `${late} of ${t.inputs.length} inputs waited longer than one frame floor: press to delivery p50 ${stats.deliveredP50Ms} ms, max ${stats.deliveredMaxMs} ms` +
          (shown.length ? `; press to first changed frame p50 ${stats.shownP50Ms} ms, max ${stats.shownMaxMs} ms` : ""),
        fix: "Input waits for the frame on the watch: a press during a long frame is delivered after it ends. Keep onUpdate under frameMin minus framePresent, or spread the work over several frames.",
      }];
    },
  },
  redrawnBuffers: {
    ratchet: true,
    detect: (t) => groups(t.buffers.filter((b) => b.same), (b) => b.buffer).map(([buffer, bs]) => {
      const us = bs.reduce((s, b) => s + b.us, 0);
      return {
        kind: "redrawnBuffers", count: bs.length, msPerFrame: ms(us / bs.length), totalMs: ms(us), where: bs[0]!.where,
        detail: `${buffer} drawn into in ${bs.length} frames, each time to the pixels it already had`,
        fix: "Drawing into a BufferedBitmap is the expensive path on the watch and drawing from one is cheap: build it once, again only when its content changes, and drawBitmap it each frame.",
      };
    }),
  },
  repeatedText: {
    ratchet: false,
    detect: (t) => {
      const frames = new Map(t.frames.map((f) => [frameKey(f.run, f.n), f]));
      const perKey = groups(t.texts, (x) => x.key).flatMap(([, draws]) => {
        const streaks: (typeof draws)[] = [];
        for (const d of draws) {
          const s = streaks[streaks.length - 1];
          const prev = s?.[s.length - 1];
          if (s && prev && prev.run === d.run && (d.frame === prev.frame || d.frame === prev.frame + 1)) s.push(d);
          else streaks.push([d]);
        }
        const repeats = streaks.filter((s) => new Set(s.map((d) => d.frame)).size >= REPEATED_TEXT_MIN_FRAMES)
          .flatMap((s) => s.filter((d) => d.frame !== s[0]!.frame && frames.get(frameKey(d.run, d.frame))?.bound === "work"));
        const savedUs = repeats.reduce((s, d) => s + d.us - d.blitUs, 0);
        if (!repeats.length || savedUs <= 0) return [];
        return [{ d: repeats[0]!, count: repeats.length, savedUs }];
      });
      return groups(perKey, (x) => x.d.where ?? x.d.key).map(([, items]) => {
        const count = items.reduce((s, x) => s + x.count, 0);
        const savedUs = items.reduce((s, x) => s + x.savedUs, 0);
        const top = items.reduce((a, b) => (b.savedUs > a.savedUs ? b : a)).d;
        const more = items.length > 1 ? ` (and ${items.length - 1} other value${items.length === 2 ? "" : "s"} at this line)` : "";
        return {
          kind: "repeatedText" as const, count, msPerFrame: ms(savedUs / count), totalMs: ms(savedUs), where: top.where,
          detail: `"${top.text}"${more} drawn unchanged in ${count} work-bound frames: drawText ${ms(top.us)} ms, a cached copy drawn from a buffer about ${ms(top.blitUs)} ms`,
          fix: "drawText pays per glyph and drawing from a buffer is cheap: draw this text into a BufferedBitmap when it changes and drawBitmap that each frame. Only work-bound frames get shorter; work under the frame floor is free.",
        };
      });
    },
  },
  watchdogHeadroom: {
    ratchet: false,
    detect: (t, p) => {
      const over = t.callbacks.filter((c) => c.ops >= p.watchdogCount * WATCHDOG_WARN_SHARE);
      if (!over.length) return [];
      const worst = over.reduce((a, b) => (b.ops > a.ops ? b : a));
      return [{
        kind: "watchdogHeadroom", count: over.length, where: `${worst.label} at ${ms(worst.startUs)} ms`,
        detail: `worst callback ran ${worst.ops} bytecodes, ${Math.round((worst.ops / p.watchdogCount) * 100)}% of the ${p.watchdogCount} the watchdog allows (watchdogCount)`,
        fix: "The watchdog stops a callback that runs past watchdogCount bytecodes, and MJ Risk saw the watch trip below that: split this work into batches, each in its own callback (a one-shot timer per batch).",
      }];
    },
  },
};

export function detectFindings(t: TraceView, p: Profile): Finding[] {
  return FINDING_KINDS.flatMap((k) => FINDINGS[k].detect(t, p).sort((a, b) => (b.totalMs ?? 0) - (a.totalMs ?? 0) || b.count - a.count));
}

export function findingCounts(fs: { kind: string; count: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of fs) out[f.kind] = (out[f.kind] ?? 0) + f.count;
  return out;
}

export const RATCHETED_FINDINGS = FINDING_KINDS.filter((k) => FINDINGS[k].ratchet);
