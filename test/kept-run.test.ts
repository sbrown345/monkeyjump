import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Session } from "../src/session.ts";
import { useFontDir } from "../src/toybox/graphics.ts";
import { unpackApp } from "../src/web/bundle.ts";
import { packWebApp } from "../src/web/export.ts";
import { KeptRun, type Left } from "../src/web/kept-run.ts";
import { launcher } from "../src/web/launch.ts";
import { Deck, type Entry, type Moment, screenHash } from "../src/web/tape.ts";
import { sharedPrg } from "./fixtures.ts";

const tmp = mkdtempSync(join(tmpdir(), "mj-kept-run-"));
const VISITOR = { epochS: 1_790_000_000, timezone: "Europe/London", randomSeed: 7 };
const END: Moment = { entries: 0, ticks: 1, clockUs: 1, frame: 1 };
const OPEN: Entry = [0, 0, 0, "open", VISITOR];
let packed = "";

beforeAll(() => { packed = packWebApp(new Session(sharedPrg("demos/raycrawl"), { logFile: false }).sim, { title: "Raycrawl" }).app; });
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function browser(room = Infinity) {
  const items = new Map<string, string>();
  return { items, getItem: (key: string) => items.get(key) ?? null, removeItem: (key: string) => void items.delete(key), setItem(key: string, text: string) {
    if (text.length > room) throw new Error("QuotaExceededError");
    items.set(key, text);
  } };
}

function newDeck() {
  const fonts = mkdtempSync(join(tmp, "fonts-"));
  useFontDir(fonts);
  return new Deck(launcher(unpackApp(packed), fonts, writeFileSync));
}

test("a run kept as it's played comes back to the same state, with nothing still pressed", () => {
  const store = browser(), kept = new KeptRun(store, "app", "b1"), deck = newDeck();
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  for (let i = 1; i <= 40; i++) {
    if (i % 4 === 1) deck.act(0, "press", "enter");
    if (i % 4 === 3 && i < 39) deck.act(0, "release", "enter");
    deck.run(0, i * 250_000);
    deck.mark();
    kept.keep(deck.tape, deck.now);
  }
  const left = new KeptRun(store, "app", "b1").read() as Left, again = newDeck(), sim = deck.sim(0)!;
  expect(left.tape).toEqual(deck.tape);
  for (const _ of again.replay(left.tape, left.end));
  expect(again.marks.filter((m) => !m.same)).toEqual([]);
  expect([again.sim(0)!.clock, again.sim(0)!.frameCount, screenHash(again.sim(0)!)]).toEqual([sim.clock, sim.frameCount, screenHash(sim)]);
  const before = again.tape.length;
  again.letGo();
  again.letGo();
  expect(again.tape.slice(before).map((e) => e.slice(3))).toEqual([["release", "enter"]]);
});

test("a long run is kept in parts, and a new launch replaces it", () => {
  const store = browser(), kept = new KeptRun(store, "app", "b1"), tape: Entry[] = [OPEN];
  for (let i = 0; i < 10_000; i++) {
    tape.push([0, i, i, "mark", i, i]);
    if (i % 100 === 0) kept.keep(tape, END, 5);
  }
  kept.keep(tape, END, 5);
  expect(store.items.size).toBeGreaterThan(3);
  expect(new KeptRun(store, "app", "b1").read()).toEqual({ tape, end: END, savedMs: 5 });
  kept.keep([OPEN], END, 6);
  expect([...store.items.keys()].sort()).toEqual(["app:run", "app:run:0"]);
  expect(new KeptRun(store, "app", "b1").read()).toEqual({ tape: [OPEN], end: END, savedMs: 6 });
});

test("a kept run is refused when it can't play back the same", () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    const store = browser(), kept = new KeptRun(store, "app", "b1"), read = () => new KeptRun(store, "app", "b1").read();
    expect(read()).toBeNull();
    kept.keep([OPEN], END);
    expect(new KeptRun(store, "app", "b2").read()).toBe("another build");
    store.items.set("app:run:0", "[[0,");
    expect(read()).toBeNull();
    kept.keep([OPEN, [0, 1, 1, "by hand", "an edit"]], END);
    expect(store.items.size).toBe(0);
    kept.keep([OPEN], END);
    for (let i = 0; i < 2; i++) { expect(read()).not.toBeNull(); new KeptRun(store, "app", "b1").trying(); }
    expect(read()).toBeNull();
    const full = browser(10);
    new KeptRun(full, "app", "b1").keep([OPEN], END);
    expect(full.items.size).toBe(0);
  } finally { warn.mockRestore(); }
});

test("a run too long for the browser gives its room back to the app", () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    const store = browser(), kept = new KeptRun(store, "app", "b1"), tape: Entry[] = [OPEN];
    for (let i = 0; i < 100_000; i++) {
      tape.push([0, i, i, "mark", i, 4_000_000_000]);
      if (i % 1000 === 0) kept.keep(tape, END);
    }
    expect(store.items.size).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
  } finally { warn.mockRestore(); }
});
