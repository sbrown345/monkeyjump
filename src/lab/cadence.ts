import { z } from "zod";
import { costOf, type Cost } from "../sim/profile.ts";

const count = z.int().positive();
const pixels = z.number().nonnegative();
const ms = z.number().positive();
const cadence = z.strictObject({
  device: z.string().min(1),
  firmware: z.string().min(1),
  run: z.string().min(1),
  frames: z.array(z.tuple([count, pixels, pixels, pixels, ms])).optional(),
  jpeg: z.strictObject({ pixels: count, frames: count, drawMs: ms }).optional(),
  opus: z.strictObject({
    switchMs: z.array(ms).min(2).optional(),
    steadyMs: z.array(ms).min(2).optional(),
    workMs: z.array(z.tuple([ms, ms])).min(3).optional(),
  }).refine(o => !!o.switchMs === !!o.steadyMs && !!(o.switchMs || o.workMs), "pair switchMs and steadyMs").optional(),
});

function median(a: number[]) {
  const sorted = a.toSorted((a, b) => a - b);
  return (sorted[(a.length - 1) >> 1]! + sorted[a.length >> 1]!) / 2;
}

export function fitCadence(input: unknown, device: string, firmware: string, costs: Record<string, Cost>) {
  const { run, frames: _, jpeg, opus, ...target } = cadence.parse(input);
  if (target.device !== device || target.firmware !== firmware) throw new Error(`cadence measurements must be from ${device} firmware ${firmware}`);
  const measured = (key: string) => {
    const c = costs[key];
    if (c?.source !== "watch") throw new Error(`measure ${key} before fitting cadence`);
    return c;
  };
  const fit: Record<string, Cost> = {};
  const note = `${run}, firmware ${firmware}`;
  if (jpeg) {
    const draw = costOf(measured("Dc.drawBitmap.resource"), { pixels: jpeg.pixels });
    const perPixel = (jpeg.drawMs * 1000 / jpeg.frames - draw) / jpeg.pixels;
    if (perPixel <= 0) throw new Error("first draw must exceed the cost of a decoded image");
    fit["Resource.decodeJpeg"] = { us: 0, perPixel: Number(perPixel.toPrecision(5)), source: "estimate", note: `${note}, ${jpeg.frames} fresh opaque JPEGs at ${jpeg.pixels} px. First draws took ${jpeg.drawMs} ms total. Other sizes extrapolated.` };
  }
  if (opus?.workMs) {
    const ratios = opus.workMs.map(([quiet, playing]) => playing / quiet);
    const us = Number(((median(ratios) - 1) * 1000).toFixed(2));
    if (us <= 0) throw new Error("no Opus slowdown in matched work");
    fit["Audio.opusWorkMs"] = { us, source: "estimate", note: `${note}, ${ratios.length} matched blocks. Median extra µs per millisecond of callback work under Opus, excluding audio calls and presentation.` };
  }
  if (opus?.switchMs && opus.steadyMs) {
    const us = (median(opus.switchMs) - median(opus.steadyMs)) * 1000 - measured("Audio.playMidFile").us;
    if (us <= 0) throw new Error("no additional Opus switch cost measured");
    fit["Audio.play.switchOpus"] = { us, source: "estimate", note: `${note}, ${opus.switchMs.length} music changes. Excess over uninterrupted playback and the ordinary seek cost.` };
  }
  for (const key in fit) if (costs[key]?.source === "watch") delete fit[key];
  return fit;
}
