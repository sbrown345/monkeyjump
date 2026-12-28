import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fitJsonLoads } from "../src/lab/loads.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE, type Cost } from "../src/sim/profile.ts";
import { RES_TYPE } from "../src/sim/resources.ts";
import { loadResource } from "../src/toybox/ui.ts";
import { sharedPrg } from "./fixtures.ts";
import { MResourceId } from "../src/vm/values.ts";

const read = (...path: string[]) => JSON.parse(readFileSync(join(import.meta.dir, "..", "profiles", ...path), "utf8"));
const samples = read("samples", `${DEFAULT_DEVICE}-json-loads.json`);

test("the fitted cost gives each table the time its first load took on the watch", () => {
  const { costs } = read(`${DEFAULT_DEVICE}.json`) as { costs: Record<string, Cost> };
  const { "Resource.json": json } = fitJsonLoads(samples, samples.device, samples.firmware, costs);
  for (const numbers of new Set((samples.loads as [number, number, number[]][]).map(([n]) => n))) {
    const first = (samples.loads as [number, number, number[]][]).filter(([n]) => n === numbers).map(([, ms]) => ms);
    const watchMs = first.reduce((sum, ms) => sum + ms, 0) / first.length;
    const mjMs = (costs["WatchUi.loadResource"]!.us + json!.us + json!.perByte! * numbers * 5) / 1000;
    expect(Math.abs(mjMs - watchMs)).toBeLessThan(2.5);
  }
  expect(() => fitJsonLoads(samples, samples.device, "other", costs)).toThrow(/firmware/);
});

test("a jsonData load is charged by its size, on top of the load itself", () => {
  const { sim } = new Session(sharedPrg("fixtures/basic"));
  const tables = [...sim.res.bySymbol.keys()].filter((id) => sim.res.type(id) === RES_TYPE.JSON);
  const load = sim.profile.costs["WatchUi.loadResource"]!, json = sim.profile.costs["Resource.json"]!;
  expect(tables.length).toBe(2);
  for (const id of tables) {
    sim.profNative.clear();
    loadResource(sim.vm, sim, new MResourceId(id, "table"));
    const charged = [...sim.profNative.values()].reduce((sum, { us }) => sum + us, 0);
    expect(charged).toBeCloseTo(load.us + json.us + json.perByte! * sim.res.jsonBytes(id), 3);
  }
});
