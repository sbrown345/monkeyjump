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
    expect(charged).toBeCloseTo(load.us + json.us + json.perByte! * sim.res.jsonBytes(id) + sim.cost("WatchUi.loadResource.depth", { bytes: sim.res.depth(id) }), 3);
  }
});

test("a picture deep in a big app costs more to load, and most the first time", () => {
  const { sim } = new Session(sharedPrg("fixtures/basic"));
  const pictures = [...sim.res.bySymbol.keys()].filter((id) => sim.res.type(id) === RES_TYPE.BITMAP);
  const usOf = (id: number) => {
    const before = sim.profNative.get("WatchUi.loadResource")?.us ?? 0;
    loadResource(sim.vm, sim, new MResourceId(id, "picture"));
    return sim.profNative.get("WatchUi.loadResource")!.us - before;
  };
  const near = usOf(pictures[0]!);
  expect(usOf(pictures[0]!)).toBeCloseTo(near, 3);
  const deep = 40_000_000, { depth } = sim.res;
  sim.res.depth = (id) => depth.call(sim.res, id) + deep;
  const again = usOf(pictures[0]!);
  expect(again - near).toBeCloseTo(sim.cost("WatchUi.loadResource.depth", { bytes: deep }), 3);
  for (let other = 0; other < 6; other++) sim.res.loadedLately(-1 - other, 6);
  expect(usOf(pictures[0]!) - again).toBeCloseTo(sim.cost("WatchUi.loadResource.first"), 3);
});
