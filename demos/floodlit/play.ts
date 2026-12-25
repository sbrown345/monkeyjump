// Runs the 100 metres with every kind of tapping, by real touches and buttons, and prints the finish times and frame times.
// Fails if a runner that nobody taps for moves, if quicker tapping is ever slower, or if a good rhythm doesn't win.
// bun demos/floodlit/play.ts <prg> [player]
import { availableParallelism } from "node:os";
import { AT, FINGER_Y, LEFT_X, open, RIGHT_X } from "./state.ts";

type Player = {
  first?: number; // ms from the gun to the first step
  every?: number; // ms between steps; without it, the runner's own pace
  pace?: number; // that part of the runner's own pace
  jitter?: number; // standard deviation of each tap, ms
  missed?: number; // part of the taps that never land
  slips?: number; // part that land on the wrong side
  oneSide?: boolean;
  random?: boolean;
  cue?: boolean; // taps when the dot on the screen says so
  holds?: number; // how long a finger stays down, as a part of the time between steps
  second?: "lost" | "late"; // what the watch might make of a finger that lands while the other is down: nothing, or a landing once the other lifts
  buttons?: boolean;
  stops?: number; // ms after the gun at which the player rests for a second
  until?: number; // ms after the gun at which the player gives up
  seed?: number;
};
const RHYTHM: Player = { first: 180 }, BEGINNER: Player = { first: 380, pace: 0.85, jitter: 55, missed: 0.07, slips: 0.04 };
const PLAYERS: Record<string, Player> = {
  "nobody": { until: 0 },
  "ten taps, then nothing": { until: 2700 },
  "3 a second": { first: 180, every: 1000 / 3 },
  "4 a second": { first: 180, every: 250 },
  "5 a second": { first: 180, every: 200 },
  "6 a second": { first: 180, every: 1000 / 6 },
  "7 a second": { first: 180, every: 1000 / 7 },
  "9 a second": { first: 180, every: 1000 / 9 },
  "12 a second": { first: 180, every: 1000 / 12 },
  "16 a second": { first: 180, every: 1000 / 16 },
  "careless mashing, 11 a second": { first: 350, every: 90, jitter: 30, slips: 0.2 },
  "left only, 2.5 a second": { first: 180, every: 400, oneSide: true },
  "left only, 5 a second": { first: 180, every: 200, oneSide: true },
  "left only, 9 a second": { first: 180, every: 1000 / 9, oneSide: true },
  "random, 5 a second": { first: 180, every: 200, random: true },
  "random, 9 a second": { first: 180, every: 1000 / 9, random: true },
  "perfect rhythm": RHYTHM,
  "perfect, off the gun in 0.30 s": { first: 300 },
  "rhythm, 25 ms jitter": { ...RHYTHM, jitter: 25 },
  "rhythm, 50 ms jitter": { ...RHYTHM, jitter: 50 },
  "rhythm, 25 ms, 5% missed": { ...RHYTHM, jitter: 25, missed: 0.05 },
  "rhythm, 25 ms, 15% missed": { ...RHYTHM, jitter: 25, missed: 0.15 },
  "follows the dot, 35 ms jitter": { ...RHYTHM, jitter: 35, cue: true },
  "follows the dot, no jitter": { ...RHYTHM, cue: true },
  "rhythm, 35 ms jitter": { ...RHYTHM, jitter: 35 },
  "rhythm, rests 1 s at 5 s": { ...RHYTHM, stops: 5000 },
  "beginner 1": { ...BEGINNER, seed: 1 },
  "beginner 2": { ...BEGINNER, seed: 2 },
  "beginner 3": { ...BEGINNER, seed: 3 },
  "buttons, 25 ms jitter": { ...RHYTHM, jitter: 25, buttons: true },
  "two fingers overlap": { ...RHYTHM, jitter: 25, holds: 1.3 },
  "two fingers, second lost": { ...RHYTHM, jitter: 25, holds: 1.3, second: "lost" },
  "two fingers, second late": { ...RHYTHM, jitter: 25, holds: 1.3, second: "late" },
};
const paceAt = (m: number) => (m < 30 ? 3.4 + m * 0.055 : m < 60 ? 5.05 + (m - 30) * 0.0217 : 5.7);

type Result = { who: string; ms: number; place: number; ran: number; top: number; steps: number; taps: number; frames: number[] };

function race(who: string): Result {
  const p = PLAYERS[who]!, { session, number, wait, until, toTheGun } = open(prg!), sim = session.sim;
  let seed = (p.seed ?? 1) * 7919;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const normal = () => Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
  random();
  toTheGun();
  const from = number("view.mFrom"), firstFrame = sim.frames.length, now = () => sim.nowMs() - from;
  const lifts: { at: number; heard: boolean; lift: () => void }[] = [];
  const goTo = (at: number) => {
    for (;;) {
      lifts.sort((a, b) => a.at - b.at);
      const next = lifts[0] && lifts[0].at < at ? lifts[0] : null;
      const to = next ? next.at : at;
      if (to > now()) wait(to - now());
      if (!next) return;
      lifts.shift();
      next.lift();
    }
  };
  let side = 0, taps = 0, beat = p.first ?? 0, rested = false;
  while (number("view.at") === AT.run && number("view.own.finish") < 0 && beat < (p.until ?? 30_000)) {
    if (p.stops && !rested && beat > p.stops) {
      rested = true;
      beat += 1000;
    }
    goTo(Math.max(now() + 1, beat + normal() * (p.jitter ?? 0)));
    const own = number("view.own.at"), gap = p.every ?? 1000 / (paceAt(own) * (p.pace ?? 1));
    const on = p.oneSide ? 0 : p.random ? Math.floor(random() * 2) : p.slips && random() < p.slips ? 1 - side : side;
    const under = p.second && lifts.find((l) => l.heard);
    if (random() >= (p.missed ?? 0)) {
      taps++;
      const until = now() + (p.holds ?? 0.45) * gap;
      const land = () => {
        const up = p.buttons ? sim.keyDown(on === 0 ? "up" : "enter") : null, finger = up ? null : sim.touchDown(on === 0 ? LEFT_X : RIGHT_X, FINGER_Y);
        lifts.push({ at: until, heard: true, lift: () => (up ? up() : finger!.lift()) });
      };
      if (!under) land();
      else if (p.second === "late") lifts.push({ at: under.at + 1, heard: false, lift: land });
    }
    side ^= 1;
    if (p.cue) {
      const steps = number("view.own.steps");
      for (let i = 0; i < 100 && number("view.own.steps") === steps; i++) goTo(now() + 5);
      const shown = number("view.own.beat");
      beat = now() + ((1 - (shown - Math.floor(shown))) % 1 || 1) * (1000 / paceAt(own));
      // A cue that near is the one just tapped for, a little early.
      if (beat < now() + 500 / paceAt(own)) beat += 1000 / paceAt(own);
    } else beat += p.random ? -gap * Math.log(random()) : gap;
  }
  goTo(now() + 1500);
  const frames = sim.frames.slice(firstFrame).map((f) => f.us / 1000);
  if (number("view.at") !== AT.done) until("view.at", AT.done, 200);
  const finish = number("view.own.finish");
  return { who, ms: finish, place: number("view.place"), ran: number("view.own.at"), top: number("view.own.topSpeed"), steps: number("view.own.steps"), taps, frames };
}

const [prg, only] = process.argv.slice(2);
if (only !== undefined) {
  console.log(JSON.stringify(race(only)));
} else {
  const waiting = Object.keys(PLAYERS), results = new Map<string, Result>();
  await Promise.all(Array.from({ length: Math.min(8, Math.ceil(availableParallelism() / 3)) }, async () => {
    for (let who = waiting.shift(); who !== undefined; who = waiting.shift()) {
      const child = Bun.spawn(["bun", import.meta.path, prg!, who], { stderr: "inherit" });
      const text = await new Response(child.stdout).text();
      if (await child.exited) process.exit(1);
      results.set(who, JSON.parse(text));
    }
  }));
  const all = Object.keys(PLAYERS).map((who) => results.get(who)!);
  console.log("| Player | Time | Place | Top speed | Steps counted / taps |\n| --- | ---: | ---: | ---: | ---: |");
  for (const r of all) console.log(`| ${r.who} | ${r.ms < 0 ? `stopped at ${r.ran.toFixed(1)} m` : (r.ms / 1000).toFixed(2)} | ${r.place || "-"} | ${r.top.toFixed(1)} | ${r.steps} / ${r.taps} |`);
  const frames = all.flatMap((r) => (r.ms < 0 ? [] : r.frames)).sort((a, b) => a - b), at = (q: number) => frames[Math.floor(q * (frames.length - 1))]!.toFixed(1);
  console.log(`frame ms p50 ${at(0.5)} p95 ${at(0.95)} worst ${at(1)} over ${frames.length} frames`);
  const got = (who: string) => results.get(who)!, wrong: string[] = [];
  if (got("nobody").ran !== 0) wrong.push("a runner nobody taps for leaves the blocks");
  if (got("ten taps, then nothing").ms >= 0) wrong.push("a runner finishes by itself");
  for (const who of ["perfect rhythm", "rhythm, 25 ms jitter"]) if (got(who).place !== 1) wrong.push(`${who} doesn't win`);
  const quicker = ["3", "4", "5", "6", "7", "9", "12", "16"].map((n) => got(`${n} a second`));
  quicker.forEach((r, i) => { if (i > 0 && r.ms > quicker[i - 1]!.ms + 30) wrong.push(`${r.who} is slower than ${quicker[i - 1]!.who}`); });
  for (const who of ["left only, 2.5 a second", "left only, 5 a second", "left only, 9 a second"]) if (got(who).place < 4) wrong.push(`${who} does too well`);
  for (const [who, r] of results) if (/fingers|buttons/.test(who) && r.ms < 0) wrong.push(`${who}: got stuck`);
  for (const seed of [1, 2, 3]) if (got(`beginner ${seed}`).place < 3 || got(`beginner ${seed}`).place > 6) wrong.push(`beginner ${seed} isn't mid-field`);
  if (wrong.length > 0) {
    console.log(wrong.map((w) => `FAILED: ${w}`).join("\n"));
    process.exit(1);
  }
}
