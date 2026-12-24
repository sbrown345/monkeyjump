import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Session } from "../src/session.ts";
import type { Simulator } from "../src/sim/sim.ts";
import { Snapshots } from "../src/sim/snapshot.ts";
import { replayReport } from "../src/tools/replay.ts";
import { fromBase64, unpackApp } from "../src/web/bundle.ts";
import { putByHand } from "../src/web/debug/values.ts";
import { reportZip } from "../src/web/debug/report.ts";
import { Track } from "../src/web/debug/timeline.ts";
import { packWebApp } from "../src/web/export.ts";
import { launcher } from "../src/web/launch.ts";
import { Deck, type Moment, screenHash } from "../src/web/tape.ts";
import { sharedPrg, type SharedApp } from "./fixtures.ts";

const APPS = ["fixtures/basic", "fixtures/zones", "fixtures/sound", "fixtures/voice", "fixtures/web", "fixtures/textpicker", "fixtures/complications", "fixtures/watchdata", "fixtures/processes", "fixtures/leaks", "demos/raycrawl", "demos/tictactoe", "demos/steps"] as const satisfies readonly SharedApp[];
const VISITOR = { epochS: 1_790_000_000, timezone: "Europe/London", randomSeed: 7 };
const tmp = mkdtempSync(join(tmpdir(), "mj-checkpoints-test-"));

beforeAll(() => { for (const app of APPS) sharedPrg(app); }, 120_000);
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function page(name: SharedApp) {
  const packed = packWebApp(new Session(sharedPrg(name), { logFile: false }).sim, { title: name, debug: true, garminFonts: true }).app;
  const app = unpackApp(packed), track = new Track(), said: string[] = [], restored: number[] = [];
  const opened = (sim: Simulator) => { track.hear(sim, () => {}); sim.onPrint = ({ text }) => said.push(text); };
  const deck = new Deck(launcher(app, mkdtempSync(join(tmp, "fonts-")), writeFileSync), { opened, back: { restored: (_, seat) => { restored.push(seat); }, also: [said] } });
  deck.checkpoints!.restPerCost = 0;
  return { deck, said, restored, track, packed, info: app.info };
}

const stateOf = ({ deck, said, track }: ReturnType<typeof page>) => ({
  now: deck.now, said: said.slice(), sims: deck.sims.map((sim) => [screenHash(sim), sim.vm.ops, sim.vm.lastObjectId, sim.memoryUsed(), sim.frames.length, track.of(sim, false).runs.length, sim.timers.length, sim.events.length, [...sim.storage.keys()]]),
});
const goTo = (deck: Deck, tape: Deck["tape"], end: Moment, early: (at: Moment) => boolean = () => true) => { for (const _ of deck.replay(tape.slice(0, end.entries), end, undefined, early)); };

function play({ deck }: { deck: Deck }, steps: number, visit: () => void = () => {}) {
  let seed = 11;
  const random = (below: number) => (seed = (seed * 48271) % 2147483647) % below, on = (ms: number) => deck.run(0, deck.now.clockUs + ms * 1000);
  for (let i = 0; i < steps && !deck.sim(0)!.crash && !deck.sim(0)!.exited; i++) {
    if (random(2)) { const key = ["enter", "up", "down"][random(3)]!; deck.act(0, "press", key); on(130); deck.act(0, "release", key); }
    else { deck.act(0, "touch", random(466), random(466)); on(60); deck.act(0, "move", random(466), 200); deck.mark(); visit(); on(60); deck.act(0, "lift"); }
    on(400);
    deck.mark();
    visit();
  }
}

for (const name of APPS) test(`${name}: a checkpoint brings back the state that playing from the start gives`, () => {
  const it = page(name), { deck } = it, moments: { at: Moment; state: unknown }[] = [];
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  play(it, 16, () => { if (!deck.sim(0)!.crash) moments.push({ at: deck.now, state: stateOf(it) }); });
  const { tape } = deck, order = moments.map((_, i) => moments[(i * 7) % moments.length]!);
  expect(deck.checkpoints!.all.length).toBeGreaterThan(3);
  for (const { at, state } of order) {
    goTo(deck, tape, at);
    expect(stateOf(it)).toEqual(state as ReturnType<typeof stateOf>);
    expect(deck.marks.filter((m) => !m.same)).toEqual([]);
  }
  expect(it.restored.length).toBeGreaterThan(order.length / 2);
}, 30_000);

test("playing on from an earlier moment drops the checkpoints after it, and a restart keeps the launch before", () => {
  const it = page("fixtures/basic"), { deck } = it;
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  play(it, 20);
  const { tape, now: end } = deck, middle = deck.checkpoints!.all[4]!, last = stateOf(it);
  goTo(deck, tape, middle);
  goTo(deck, tape, end);
  expect(stateOf(it)).toEqual(last);
  goTo(deck, tape, middle);
  deck.act(0, "press", "up");
  deck.run(0, deck.now.clockUs + 300_000);
  deck.mark();
  expect(deck.checkpoints!.all.every((c) => c.clockUs <= deck.now.clockUs)).toBe(true);
  const branch = stateOf(it);
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  play(it, 3);
  goTo(deck, deck.before!.tape, deck.before!.end);
  expect(stateOf(it)).toEqual(branch);
});

test("two linked watches go back together", () => {
  const it = page("demos/tictactoe"), { deck } = it;
  for (const seat of [0, 1]) { deck.act(seat, "open", { ...VISITOR, randomSeed: 7 + seat }); deck.act(seat, "start"); }
  const moments: { at: Moment; state: unknown }[] = [];
  play(it, 8, () => moments.push({ at: deck.now, state: stateOf(it) }));
  const { tape } = deck;
  for (const { at, state } of moments.toReversed()) { goTo(deck, tape, at); expect(stateOf(it)).toEqual(state as ReturnType<typeof stateOf>); }
  expect(it.restored).toContain(1);
});

test("a report saved after going back, with an object changed in DevTools, replays to the same state", () => {
  const it = page("fixtures/basic"), { deck } = it;
  deck.act(0, "open", VISITOR);
  deck.act(0, "start");
  play(it, 12);
  goTo(deck, deck.tape, deck.checkpoints!.all[5]!);
  const { view } = deck.sim(0)!.views[0]!;
  deck.act(0, "put", view.id, ["frames"], "4000");
  deck.act(0, "redraw");
  deck.run(0, deck.now.clockUs + 700_000);
  deck.mark();
  const path = join(tmp, "changed.zip"), sim = deck.sim(0)!;
  writeFileSync(path, reportZip({ info: it.info, sim, tape: deck.tape, end: deck.now, said: [], shot: null, spot: null, wrong: "" }, "changed.zip", fromBase64(it.packed), []));
  const r = replayReport(path), played = r.session.sim;
  r.dispose();
  expect(r.checks!.same).toBe(r.checks!.of);
  expect([played.clock, played.vm.ops, screenHash(played)]).toEqual([sim.clock, sim.vm.ops, screenHash(sim)]);
  const frames = (s: Simulator) => [...s.views[0]!.view.f].find(([k]) => s.vm.symName(k).includes("frames"))![1];
  expect(frames(played)).toBe(frames(sim));
  expect(Number(frames(sim))).toBeGreaterThan(4000);
  expect(() => putByHand(sim, view.id, ["nothing"], "1")).toThrow("isn't there any more");
});

test("packed snapshots restore exact bytes, share what didn't change, and give their memory back", async () => {
  const keep = new Snapshots(), px = new Uint32Array(200_000).map((_, i) => i * 7), grown = { list: [1, 2] as unknown[], extra: undefined as unknown };
  const first = keep.take([px, grown]), alone = keep.bytes;
  px[5] = 1;
  grown.list.push(-0, NaN);
  const second = keep.take([px, grown]);
  expect(keep.bytes).toBeLessThan(alone * 1.1);
  await Bun.sleep(200);
  expect(keep.bytes).toBeLessThan(alone);
  px.fill(9);
  keep.restore(first);
  expect([px[5], px[199_999], grown.list]).toEqual([35, 199_999 * 7, [1, 2]]);
  keep.restore(second);
  expect([px[5], px[6], grown.list]).toEqual([1, 42, [1, 2, -0, NaN]]);
  keep.drop(first);
  keep.drop(second);
  expect(keep.bytes).toBe(0);
  expect(() => keep.take([new (class Unheard {})()])).toThrow("doesn't know what a Unheard holds");
});

test("a Toybox module keeps what changes in sim.keep, where a checkpoint finds it", () => {
  const dir = join(import.meta.dir, "../src/toybox"), loose: string[] = [];
  for (const file of readdirSync(dir)) {
    for (const [, body] of readFileSync(join(dir, file), "utf8").matchAll(/^(?:export )?function install\w*\(.*?\{\n(.*?)^\}/gms)) {
      for (const [line] of body!.matchAll(/^ {2}(?:let .*|const \w+(?:: [^=]*)? = (?:new (?:Weak)?(?:Map|Set)\b.*|\[\];|\{\};))$/gm)) loose.push(`${file}: ${line.trim()}`);
    }
  }
  expect(loose).toEqual([]);
});
