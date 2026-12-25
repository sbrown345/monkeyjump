// Races three laps with the rivals as the bot, a good player, two people who react late and make mistakes, and nobody at all.
// The players only hold a side of the screen or let go, and press DOWN. Prints the laps and frame times, and fails if a driver
// can't finish, leaves the road too often or places badly. bun demos/switchback/play.ts <prg> [driver [seed [laps]]]
import { play } from "./state.ts";

const [prg, only, seedText = "1", lapsText = "3"] = process.argv.slice(2);
const LONGEST_S = 420, LAPS = Number(lapsText), ROAD_HALF = 5.3, NODES = 592;
const DRIVERS = [["bot"], ["player"], ["human", "1"], ["beginner", "1"], ["beginner", "2"], ["nobody", "1", "1"]];
// Milliseconds between looks, from a look to the hand and of the shortest press, seconds they look ahead, how wrong an angle is judged (radians)
// and how long to hold for it (parts of the time), and how often a look or a warning to brake is missed.
type Eyes = { every: number; late: number; shortest: number; ahead: number; wrong: number; misheld: number; missed: number; deaf: number };
const EYES: Record<string, Eyes> = {
  player: { every: 100, late: 100, shortest: 50, ahead: 0.55, wrong: 0, misheld: 0, missed: 0, deaf: 0 },
  human: { every: 200, late: 300, shortest: 100, ahead: 0.7, wrong: 0.03, misheld: 0, missed: 0.08, deaf: 0 },
  beginner: { every: 250, late: 350, shortest: 200, ahead: 0.8, wrong: 0.1, misheld: 0.45, missed: 0.2, deaf: 0.35 },
};
// Milliseconds from a hand to the car, which a player gets used to.
const LAG = 90;
const TURN_PULL = 10.5, NOBODY_SLOWER = 1.4, MOST_OFF = { bot: 3, player: 3, human: 8, beginner: 25 }, WORST_PLACE = { player: 1, human: 2, beginner: 3 };

type Result = { who: string; laps: number[]; place: number; bestPlace: number; off: number; text: string };

function drive(who: string, seed: number): Result {
  const { session: s, number, ms: clock, waitUntil } = play(prg!);
  while (number("view.ready") === 0) s.run("wait 500ms");
  s.run(who === "bot" ? "call view.letBot true; press enter" : "press enter");
  if (number("view.at") !== 1) throw new Error(`${who} couldn't start the race`);
  const eyes = EYES[who], from = s.sim.frames.length, tick = eyes ? 50 : 200;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  let hands: { at: number; side: number }[] = [], done: typeof hands = [{ at: 0, side: 0 }], brakeAt = Infinity, warned = false;
  let finger: ReturnType<typeof s.sim.touchDown> | null = null, holding = 0;
  let off = 0, hits = 0, looks = 0, widest = 0, bestPlace = 4, lookAt = 0;
  const began = clock();

  for (let t = 0; t < LONGEST_S * 1000 && number("view.race.lap") <= LAPS; t = clock() - began) {
    const car = (name: string) => number(`view.race.car.${name}`);
    if (who === "nobody" && number("view.race.ms") === 0) s.run("tap 90 250");
    if (eyes && t >= lookAt) {
      lookAt += eyes.every;
      if (random() >= eyes.missed) {
        // Where the car will be and point when the hand moves, with what the hand is already about to do.
        const speed = Math.max(car("speed"), 6), rate = Math.min(1, TURN_PULL / speed), acts = t + eyes.late, from = car("heading"), node = car("node");
        let heading = from, at = t - LAG, side = done.findLast((h) => h.at <= at)?.side ?? 0;
        for (const hand of [...done.filter((h) => h.at > at), ...hands.filter((h) => h.at < acts), { at: acts, side: 0 }]) {
          heading += (side * rate * (hand.at - at)) / 1000;
          ({ at, side } = hand);
        }
        const far = (speed * (eyes.late + LAG)) / 1000, way = (from + heading) / 2, ahead = (node + 1 + Math.round((far + Math.max(9, speed * eyes.ahead)) / 4)) % NODES;
        const turned = Math.atan2(number(`view.track.xs[${ahead}]`) - car("x") - far * Math.sin(way), number(`view.track.ys[${ahead}]`) - car("y") - far * Math.cos(way)) - heading;
        const angle = Math.atan2(Math.sin(turned), Math.cos(turned)) + eyes.wrong * (random() + random() + random() - 1.5) * 1.6;
        const hold = (Math.abs(angle) / rate) * 1000 * (1 + eyes.misheld * (2 * random() - 0.9));
        hands = hands.filter((h) => h.at < acts);
        if (hold > eyes.shortest * 0.6) hands.push({ at: acts, side: Math.sign(angle) }, { at: acts + Math.max(hold, eyes.shortest), side: 0 });
        else hands.push({ at: acts, side: 0 });
      }
      const red = number("view.race.care") === 2;
      if (red && !warned && random() >= eyes.deaf) brakeAt = t + eyes.late;
      warned = red;
    }
    if (t >= brakeAt) {
      s.sim.pressKey("down", 100);
      brakeAt = Infinity;
    }
    while (hands[0] && hands[0].at <= t) {
      const { side } = hands.shift()!;
      done.push({ at: t, side });
      if (side === holding) continue;
      finger?.lift();
      finger = side === 0 ? null : s.sim.touchDown(side < 0 ? 90 : 376, 250);
      holding = side;
    }
    waitUntil(began + (Math.floor(t / tick) + 1) * tick);
    const across = car("across"), room = number(`view.track.${across < 0 ? "roomLeft" : "roomRight"}[${car("node") >> 1}]`);
    looks++;
    widest = Math.max(widest, Math.abs(across));
    if (Math.abs(across) > ROAD_HALF) off++;
    if (Math.abs(across) > room - 0.05) hits++;
    if (number("view.race.ms") > 30_000) bestPlace = Math.min(bestPlace, number("view.race.place"));
  }
  const ms = s.sim.frames.slice(from).filter((f) => f.us > 8000).map((f) => f.us / 1000).sort((a, b) => a - b);
  const at = (p: number) => ms[Math.floor(p * (ms.length - 1))]!.toFixed(0);
  const laps = Array.from({ length: Math.max(0, number("view.race.lap") - 1) }, (_, i) => number(`view.race.laps[${i}]`) / 1000);
  const percent = (n: number) => (100 * n) / looks, place = number("view.race.place");
  return {
    who, laps, place, bestPlace, off: percent(off),
    text: `${who}: laps ${laps.map((l) => l.toFixed(1)).join(" ")} s, place ${place}, rescues ${number("view.race.rescues")}, frames touching a car ${number("view.race.bumps")}, off the road ${percent(off).toFixed(1)}% of the time, widest ${widest.toFixed(1)} m, against a wall ${percent(hits).toFixed(1)}%, frame ms p50 ${at(0.5)} p95 ${at(0.95)} max ${at(1)} over ${ms.length} frames`,
  };
}

if (only !== undefined) {
  console.log(JSON.stringify(drive(only, Number(seedText))));
} else {
  const feel = Bun.spawnSync(["bun", `${import.meta.dir}/feel.ts`, prg!], { stdout: "inherit", stderr: "inherit" });
  const results = await Promise.all(DRIVERS.map(async (args) => {
    const child = Bun.spawn(["bun", import.meta.path, prg!, ...args], { stderr: "inherit" });
    const text = await new Response(child.stdout).text();
    if (await child.exited) process.exit(1);
    return JSON.parse(text) as Result;
  }));
  console.log(results.map((r) => r.text).join("\n"));
  const wrong: string[] = feel.success ? [] : ["the car doesn't answer the player well enough"], mean = (laps: number[]) => laps.reduce((a, b) => a + b, 0) / laps.length;
  const player = results.find((r) => r.who === "player")!;
  for (const { who, laps, off, place, bestPlace } of results) {
    if (who === "nobody") {
      if (laps.length > 0 && mean(laps) < NOBODY_SLOWER * mean(player.laps)) wrong.push("a car nobody drives is too quick");
      if (place < 4 || bestPlace < 4) wrong.push("a car nobody drives overtakes");
    } else if (laps.length < LAPS) wrong.push(`${who} didn't finish`);
    if (place > (WORST_PLACE[who as keyof typeof WORST_PLACE] ?? 4)) wrong.push(`${who} comes ${place}th`);
    if (off > (MOST_OFF[who as keyof typeof MOST_OFF] ?? 100)) wrong.push(`${who} is off the road too often`);
  }
  if (wrong.length > 0) {
    console.log(wrong.map((w) => `FAILED: ${w}`).join("\n"));
    process.exit(1);
  }
}
