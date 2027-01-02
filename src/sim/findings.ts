import type { Profile } from "./profile.ts";
import { causeText, firstChangedFrame, type FrameStat, type ScreenDraws, type TraceView } from "./perf-trace.ts";

export const FINDING_KINDS = ["unchangedFrames", "droppedTicks", "inputLatency", "redrawnBuffers", "repeatedText", "watchdogHeadroom", "gpuBound", "gpuStalls", "smoothedBitmaps", "uncopiedResources", "offScreenDraws"] as const;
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
const WORTH_SAVING_US = 300;
const MIN_FRAMES = 5;
const LINES_NAMED = 3;
const GPU_BOUND_SHARE = 1 / 3;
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

// Work under the frame floor is free, so only frames over it can get shorter.
const overFloor = (t: TraceView) => new Set(t.frames.filter((f) => f.bound === "work").map((f) => frameKey(f.run, f.n)));

function savings(t: TraceView, kind: FindingKind, of: (d: ScreenDraws) => ScreenDraws["smoothed"], detail: (count: number, call: string, frames: number) => string, fix: string): Finding[] {
  const slow = overFloor(t), draws = t.draws.filter((d) => of(d).count && slow.has(frameKey(d.run, d.frame)));
  return groups(draws, (d) => `${d.where} ${d.call}`).flatMap(([, ds]) => {
    const us = ds.reduce((s, d) => s + of(d).savedUs, 0), count = ds.reduce((s, d) => s + of(d).count, 0), { where, call } = ds[0]!;
    const frames = new Set(ds.map((d) => frameKey(d.run, d.frame))).size;
    return frames < MIN_FRAMES || us / frames < WORTH_SAVING_US ? [] : [{ kind, count, msPerFrame: ms(us / frames), totalMs: ms(us), where, detail: detail(count, call, frames), fix }];
  });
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
  gpuBound: {
    ratchet: false,
    detect: (t) => {
      const stalledUs = new Map<string, number>();
      for (const s of t.stalls) stalledUs.set(frameKey(s.run, s.frame), (stalledUs.get(frameKey(s.run, s.frame)) ?? 0) + s.us);
      const waits = (f: FrameStat) => f.gpuUs + (stalledUs.get(frameKey(f.run, f.n)) ?? 0);
      const bound = t.frames.filter((f) => f.bound === "work" && waits(f) > frameUs(f) * GPU_BOUND_SHARE);
      if (bound.length < MIN_FRAMES) return [];
      const frames = new Set(bound.map((f) => frameKey(f.run, f.n))), us = bound.reduce((s, f) => s + waits(f), 0);
      const lines = groups(t.draws.filter((d) => frames.has(frameKey(d.run, d.frame))), (d) => `${d.call} at ${d.where}`)
        .map(([name, ds]) => ({ name, where: ds[0]!.where, us: ds.reduce((s, d) => s + d.gpuUs, 0) / bound.length })).sort((a, b) => b.us - a.us);
      return [{
        kind: "gpuBound", count: bound.length, msPerFrame: ms(us / bound.length), totalMs: ms(us), where: lines[0]?.where ?? null,
        detail: `${bound.length} of ${t.frames.length} frames spent over a third of their time waiting for the GPU. It works longest on ${lines.slice(0, LINES_NAMED).map((l) => `${l.name} (${ms(l.us)} ms a frame)`).join(", ")}`,
        fix: "The GPU pays for every pixel of a draw's box, see-through ones too. Drop or clip layers that others cover, crop empty margins, and draw turned or scaled pictures without smoothing.",
      }];
    },
  },
  gpuStalls: {
    ratchet: false,
    detect: (t) => {
      const slow = overFloor(t);
      return groups(t.stalls.filter((s) => slow.has(frameKey(s.run, s.frame))), (s) => `${s.why} ${s.where}`).flatMap(([, ss]) => {
        const us = ss.reduce((s, x) => s + x.us, 0), frames = new Set(ss.map((s) => frameKey(s.run, s.frame))).size, { why, where } = ss[0]!;
        if (frames < MIN_FRAMES || us / frames < WORTH_SAVING_US) return [];
        return [{
          kind: "gpuStalls" as const, count: ss.length, msPerFrame: ms(us / frames), totalMs: ms(us), where,
          ...(why === "buffer" ? {
            detail: `changing a buffer made the app wait for the GPU ${ss.length} times in ${frames} frames`,
            fix: "A frame's first change to any buffer waits for the GPU, and so does changing one the frame has already drawn. Change buffers only in frames that need it, all before drawing to the screen, and use one buffer for each picture.",
          } : {
            detail: `the app waited ${ss.length} times in ${frames} frames because the GPU was two lists of draws behind`,
            fix: "The watch lets the GPU fall only two lists behind. Draw fewer pixels before this line.",
          }),
        }];
      });
    },
  },
  smoothedBitmaps: {
    ratchet: false,
    detect: (t) => savings(t, "smoothedBitmaps", (d) => d.smoothed,
      (count, call, frames) => `${call} smoothed ${count} scaled or turned pictures in ${frames} frames over the frame floor. The time is the most that sharp pixels could save`,
      "Draw it with drawBitmap2 and :filterMode => Graphics.FILTER_MODE_POINT, and compare the two in motion. drawScaledBitmap always smooths, and drawBitmap2 refuses a picture with a palette."),
  },
  uncopiedResources: {
    ratchet: false,
    detect: (t) => savings(t, "uncopiedResources", (d) => d.uncopied,
      (count, call, frames) => `${call} drew straight from resources ${count} times in ${frames} frames over the frame floor`,
      "Copy the picture into a BufferedBitmap of its own size once, as the app loads, and draw that. It takes room in the graphics pool, and a see-through picture needs a buffer with alpha."),
  },
  offScreenDraws: {
    ratchet: false,
    detect: (t) => savings(t, "offScreenDraws", (d) => d.offScreen,
      (count, call, frames) => `${call} drew ${count} pictures wholly outside the screen or the clip in ${frames} frames over the frame floor`,
      "The call costs nearly as much when nothing shows. Compare the picture's place with the screen first, and skip the call."),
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
