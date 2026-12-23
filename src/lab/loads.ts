import { z } from "zod";
import type { Cost } from "../sim/profile.ts";

const ms = z.number().nonnegative();
const samples = z.strictObject({
  device: z.string().min(1),
  firmware: z.string().min(1),
  run: z.string().min(1),
  /** Numbers in the table, ms of its first load, ms of each load of it straight after. */
  loads: z.array(z.tuple([z.int().positive(), ms, z.array(ms)])).min(4),
});

/** A Number in a packed jsonData resource: a type byte and four of value. */
const NUMBER_BYTES = 5;

export function fitJsonLoads(input: unknown, device: string, firmware: string, costs: Record<string, Cost>): Record<string, Cost> {
  const { run, loads, ...target } = samples.parse(input);
  if (target.device !== device || target.firmware !== firmware) throw new Error(`load measurements must be from ${device} firmware ${firmware}`);
  const load = costs["WatchUi.loadResource"];
  if (load?.source !== "watch") throw new Error("measure WatchUi.loadResource before fitting loads");
  const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const bytes = loads.map(([numbers]) => numbers * NUMBER_BYTES), us = loads.map(([, first]) => first * 1000);
  const x = mean(bytes), y = mean(us);
  const perByte = bytes.reduce((sum, b, i) => sum + (b - x) * (us[i]! - y), 0) / bytes.reduce((sum, b) => sum + (b - x) ** 2, 0);
  const fixed = y - perByte * x - load.us;
  if (!(perByte > 0) || fixed < 0) throw new Error("a bigger table must take longer to load, and no less than a bitmap");
  const sizes = loads.map(([numbers]) => numbers);
  return {
    "Resource.json": {
      us: Math.round(fixed), perByte: Number(perByte.toPrecision(4)), source: "watch",
      note: `${run}: first loads of ${loads.length} jsonData arrays of ${Math.min(...sizes)} to ${Math.max(...sizes)} Numbers, on top of WatchUi.loadResource. Loading the same one again straight away took a third to two thirds as long, which mj does not model.`,
    },
  };
}
