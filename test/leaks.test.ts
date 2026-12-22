import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { Session } from "../src/session.ts";

const dir = join(import.meta.dir, "..", "fixtures", "leaks");
const prg = join(dir, "bin", "Leak.prg");
const built = buildCold(dir, { out: prg });
const app = () => {
  if (!built.ok) throw new Error(built.raw);
  return new Session(prg).start();
};
const said = (s: Session, kind: string) => s.sim.warnings.filter((w) => w.kind === kind).map((w) => w.text);

test("what the app drops comes back, or doesn't, as in Garmin's simulator", () => {
  const s = app();
  s.run("wait 8s");
  const expected = readFileSync(join(dir, "expected-garmin.txt"), "utf8").trim().split("\n");
  expect(s.sim.log.map((l) => l.text)).toEqual(expected);
  expect(s.sim.crash).toBeNull();
});

test("a leak warning names each circle, and nothing that was freed or is still in use", () => {
  const s = app();
  s.run("wait 8s");
  expect(said(s, "leak").map((t) => t.split(": ")[0])).toEqual([
    "Node.other -> Node.other -> Node",
    "Node.other -> Node",
    "Node.other -> method(:hello) -> Node",
    "Node.other -> an Array -> Node",
    "Node.other -> a Dictionary -> Node",
    "Page.delegate -> PageDelegate.page -> Page",
    "Page.callback -> method(:hello) -> Page",
    "Actor.scene -> Scene.actor -> Actor",
  ]);
  const { graphicsPool, memory } = s.sim.perf();
  expect(graphicsPool.leaked).toBeGreaterThan(graphicsPool.limit * 0.8);
  expect(memory.leaked).toBeGreaterThan(80_000);
});

test("a view in a circle is no leak while it is on its way to the screen or on it", () => {
  const s = app();
  s.run("until view.delegate != null 5s; wait 50ms");
  expect(said(s, "leak").filter((t) => t.startsWith("Page"))).toEqual([]);
  s.run("wait 400ms");
  expect(said(s, "leak").filter((t) => t.startsWith("Page"))).toHaveLength(1);
});

test("covering an app warns only when it keeps over half the graphics pool", () => {
  const s = app();
  s.run("press enter; press enter; press enter; suspend 2s");
  expect(said(s, "hazard")).toEqual([]);
  s.run("press enter; press enter; suspend 2s");
  expect(said(s, "hazard").join("\n")).toMatch(/kept 6\.1 of the 8\.0 MB graphics pool while another app covered it/);
});

test("filling 85% of the graphics pool with buffers warns where it happened", () => {
  const s = app();
  s.run("press enter; press enter; press enter; press enter; press enter");
  expect(said(s, "hazard")).toEqual([]);
  s.run("press enter");
  expect(said(s, "hazard").join("\n")).toMatch(/BufferedBitmaps hold 7\.\d of the 8\.0 MB graphics pool at .*LeakApp\.mc:\d+/);
});
