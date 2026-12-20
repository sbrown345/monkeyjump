import { afterEach, expect, test } from "bun:test";
import { applyBoost, parseBoost } from "../src/sim/boost.ts";
import { loadProfile } from "../src/sim/profile.ts";

const saved = process.env.MJ_BOOST;
afterEach(() => {
  if (saved === undefined) delete process.env.MJ_BOOST;
  else process.env.MJ_BOOST = saved;
});

test("parseBoost reads cpu, sizes and watchdog", () => {
  expect(parseBoost("cpu=4,mem=4M,pool=2048K,watchdog=500000")).toEqual({ cpu: 4, memBytes: 4 << 20, poolBytes: 2 << 20, watchdog: 500000 });
  expect(parseBoost("")).toBeNull();
  expect(() => parseBoost("cpu=0")).toThrow();
  expect(() => parseBoost("speed=2")).toThrow();
});

test("a boost divides compute costs and leaves the panel, radio and flash alone", () => {
  delete process.env.MJ_BOOST;
  const p = loadProfile();
  const b = applyBoost(p, { cpu: 4, memBytes: 4 << 20 });
  expect(b.costs["op.array"]!.us).toBeCloseTo(p.costs["op.array"]!.us / 4);
  expect(b.costs["Dc.fillPolygon"]!.us).toBeCloseTo(p.costs["Dc.fillPolygon"]!.us / 4);
  expect(b.costs["framePresent"]!.us).toBe(p.costs["framePresent"]!.us);
  expect(b.costs["Storage.setValue"]!.us).toBe(p.costs["Storage.setValue"]!.us);
  expect(b.memoryTotal).toBe(4 << 20);
  expect(b.watchdogCount).toBe(p.watchdogCount * 4);
  expect(b.gaps.some((g) => g.includes("hypothetical"))).toBe(true);
});

test("MJ_BOOST reaches loadProfile", () => {
  process.env.MJ_BOOST = "cpu=2,pool=8M";
  const p = loadProfile();
  expect(p.boost?.cpu).toBe(2);
  expect(p.graphicsPool).toBe(8 << 20);
});
