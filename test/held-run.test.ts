import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Session } from "../src/session.ts";
import { compareValues } from "../src/tools/compare-values.ts";
import { compareReplay } from "../src/tools/replay-compare.ts";
import { fromBase64, unpackApp } from "../src/web/bundle.ts";
import { reportZip } from "../src/web/debug/report.ts";
import { packWebApp } from "../src/web/export.ts";
import { launcher } from "../src/web/launch.ts";
import { Deck, type Entry, frameTimesIn, type Moment, validateTape } from "../src/web/tape.ts";
import { buildRunner } from "./runner-app.ts";

const tmp = mkdtempSync(join(tmpdir(), "mj-held-run-"));
const VISITOR = { epochS: 1_790_000_000, timezone: "Europe/London", randomSeed: 7 };
const builds = {} as Record<"quick" | "slow", { prg: string; packed: string }>;

beforeAll(async () => {
  await Promise.all(Object.entries({ quick: {}, slow: { loops: 3000, radius: 30 } }).map(async ([name, runner]) => {
    const prg = await buildRunner(tmp, name, runner);
    builds[name as keyof typeof builds] = { prg, packed: packWebApp(new Session(prg, { logFile: false }).sim, { title: name, debug: true, garminFonts: true }).app };
  }));
}, 60_000);
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const livePage = (name: keyof typeof builds) => new Deck(launcher(unpackApp(builds[name].packed), mkdtempSync(join(tmp, "fonts-")), writeFileSync), { keepFrameTimes: true, back: { restored() {}, also: [] } });

function open(deck: Deck) {
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  return deck;
}

// A browser stops wherever its animation frame ends.
function play(deck: Deck, ms: number) {
  const sim = deck.sim(0)!, untilUs = sim.clock + ms * 1000;
  for (let slice = 1; sim.clock < untilUs && !sim.crash; slice++) {
    deck.run(0, Math.min(untilUs, sim.clock + 16_667.3), () => false);
    if (slice % 30 === 0) deck.mark();
  }
}

function playWithKeys(deck: Deck) {
  for (const ms of [900, 1130, 1210]) {
    play(deck, ms);
    deck.act(0, "press", "enter");
    play(deck, 95);
    deck.act(0, "release", "enter");
  }
  play(deck, 700);
  deck.flush();
}

function replayed(name: keyof typeof builds, tape: Entry[], end: Moment, otherBuild = false) {
  const deck = livePage(name);
  Array.from(deck.replay(tape, end, undefined, undefined, undefined, undefined, otherBuild));
  return deck;
}

const values = (a: Deck, b: Deck) => compareValues(a.sim(0)!, b.sim(0)!)!.changed.map((c) => c.path);

test("a page's recording replays exactly, with its frame times on the tape", () => {
  const deck = open(livePage("quick"));
  playWithKeys(deck);
  expect(frameTimesIn(deck.tape)!.times).toHaveLength(deck.sim(0)!.frameCount);
  const again = replayed("quick", deck.tape, deck.now);
  expect(again.marks.length).toBeGreaterThan(3);
  expect(again.marks.every((m) => m.same)).toBe(true);
  expect([again.now, again.tape]).toEqual([deck.now, deck.tape]);
  for (const each of [deck, again]) { play(each, 300); each.flush(); }
  expect(frameTimesIn(again.tape)).toEqual(frameTimesIn(deck.tape));
  expect([again.now, values(deck, again)]).toEqual([deck.now, []]);
});

test("a computer that pauses the page in the middle of a replay doesn't change where it ends", () => {
  const deck = open(livePage("quick")), { now } = performance;
  playWithKeys(deck);
  let pausedMs = 0;
  performance.now = () => now.call(performance) + (pausedMs += 100);
  try {
    const again = replayed("quick", deck.tape, deck.now);
    expect(again.marks.every((m) => m.same)).toBe(true);
    expect(again.now).toEqual(deck.now);
  } finally { performance.now = now; }
});

test("a new build carries on from the same place, and its own recording replays exactly, twice over", () => {
  const deck = open(livePage("quick"));
  playWithKeys(deck);
  const next = replayed("slow", deck.tape, deck.now, true);
  expect(values(deck, next)).toEqual([]);
  expect(next.now).toMatchObject({ clockUs: deck.now.clockUs, frame: deck.now.frame });
  playWithKeys(next);
  const reloaded = replayed("slow", next.tape, next.now);
  expect(reloaded.marks.every((m) => m.same)).toBe(true);
  expect([reloaded.now, values(next, reloaded)]).toEqual([next.now, []]);
  const back = replayed("quick", next.tape, next.now, true);
  expect(values(next, back)).toEqual([]);
});

test("a version played from the middle of another build's recording runs at its own speed from there", () => {
  const deck = open(livePage("quick"));
  playWithKeys(deck);
  const clockUs = 1.5e6, before = deck.tape.filter((e, i) => i === 0 || e[2] <= clockUs || e[3] === "frames"), tried = livePage("slow"), alone = open(livePage("slow"));
  Array.from(tried.replay(before, { entries: 0, ticks: 0, clockUs, frame: 0 }, undefined, undefined, undefined, undefined, true));
  play(alone, 1500);
  const framesIn = (it: Deck) => { const from = it.now.frame; play(it, 2400); return it.now.frame - from; };
  expect(Math.abs(framesIn(tried) - framesIn(alone))).toBeLessThanOrEqual(2);
});

test("going back to a moment in DevTools and playing on keeps the recording exact", () => {
  const deck = open(livePage("quick"));
  playWithKeys(deck);
  const next = replayed("slow", deck.tape, deck.now, true);
  playWithKeys(next);
  const at = next.tape.findIndex((e) => e[3] === "press") + 1, [, ticks, clockUs] = next.tape[at]!;
  Array.from(next.replay(next.tape.slice(0, at), { entries: at, ticks, clockUs, frame: 0 }));
  playWithKeys(next);
  const again = replayed("slow", next.tape, next.now);
  expect(again.marks.every((m) => m.same)).toBe(true);
  expect([again.now, values(next, again)]).toEqual([next.now, []]);
});

test("mj replay --compare takes a page's recording that two builds played", () => {
  const deck = open(livePage("quick"));
  playWithKeys(deck);
  const next = replayed("slow", deck.tape, deck.now, true), info = unpackApp(builds.slow.packed).info, path = join(tmp, "two.zip");
  playWithKeys(next);
  writeFileSync(path, reportZip({ info, sim: next.sim(0)!, tape: next.tape, end: next.now, said: [], shot: null, spot: null, wrong: "" }, "two.zip", fromBase64(builds.slow.packed), []));
  const c = compareReplay(path, { app: builds.quick.prg, image: join(tmp, "two.png") });
  expect(c).toMatchObject({ recording: { matchesPage: true }, values: { changed: [] }, frames: { onlyLeft: 0, onlyRight: 0 }, timesRanOutMs: { left: null, right: null } });
  expect(c.left.frame).toBe(next.now.frame);
  expect(c.pairedCost.left.typicalMs).toBeGreaterThan(c.pairedCost.right.typicalMs + 5);
});

test("a recording with broken frame times is refused", () => {
  const end = { entries: 2, ticks: 0, clockUs: 10, frame: 0 };
  for (const packed of [[1, 2], [1, 2, -3], [1, 2, NaN], "123"]) expect(() => validateTape([[0, 0, 0, "open", VISITOR], [0, 0, 0, "frames", packed]], end)).toThrow("invalid frame times");
});
