import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Session } from "../src/session.ts";
import { valueToJson } from "../src/sim/sim.ts";
import { sharedPrg } from "./fixtures.ts";

const LEFT = " left by the last launch: ";

function open(storage?: Record<string, unknown>) {
  const s = new Session(sharedPrg("fixtures/stored-images"), { storage });
  s.start();
  s.run("wait 3s");
  expect(s.sim.crash).toBeNull();
  const saved = Object.fromEntries([...s.sim.storage].map(([k, v]) => [k, valueToJson(v)]));
  return { s, saved: JSON.parse(JSON.stringify(saved)) as Record<string, unknown>, said: s.sim.log.map((l) => l.text) };
}

test("storage takes loaded images and ids, refuses drawn ones, and gives them back after a relaunch, as Garmin's simulator does", () => {
  const garmin = readFileSync(join(import.meta.dir, "..", "fixtures/stored-images/expected-garmin.txt"), "utf8").trimEnd().split("\n");
  const first = open(), second = open(first.saved);
  expect(first.said.filter((l) => !l.includes(LEFT))).toEqual(garmin.filter((l) => !l.includes(LEFT)));
  expect(second.said).toEqual(garmin);
  expect(second.s.sim.screenshot().px).toEqual(first.s.sim.screenshot().px);
}, 60_000);

test("stored images count towards the storage limit", () => {
  const { s, saved } = open();
  const most = s.sim.profile.facts!.storageLimitBytes as number;
  const full: Record<string, unknown> = { ...saved, filler: { $b: Buffer.alloc(most - 50_000).toString("base64") } };
  delete full.image10;
  expect(open(full).said.find((l) => l.startsWith("big ref:"))).toContain("storage limit exceeded");
}, 60_000);
