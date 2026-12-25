// Presses a side at three speeds, on a straight and in a bend, and measures how the car turns. Prints a table and fails if the car answers a finger too little,
// or doesn't go on the way it points after a lift. bun demos/switchback/feel.ts <prg>
import { callPath, setPath } from "../../src/sim/debug.ts";
import { play } from "./state.ts";

const prg = process.argv[2]!;
const LEFT = -1, RIGHT = 1, SPEEDS = [60, 100, 160], AT_MS = [100, 250, 500, 1000], SHORT_MS = 300, STEP_MS = 50, PHASES_MS = [0, 8, 16, 24, 32, 40], DEGREES = 180 / Math.PI;
const PLACES = [["straight", 40], ["bend", 130]] as const;
type Press = { place: string; kmh: number; side: number; turned: number[]; moved: number[]; atLift: number; later: number | null; wall: number | null };

// A finger lands at any moment of a frame, so each press is the mean of some that land at different ones.
function press(place: string, node: number, kmh: number, side: number): Press {
  const app = play(prg);
  while (app.number("view.ready") === 0) app.session.run("wait 500ms");
  app.session.run("press enter; wait 3500ms");
  const all = PHASES_MS.map((phase) => pressAt(app, phase, place, node, kmh, side));
  const mean = (of: (p: Press) => number) => all.reduce((sum, p) => sum + of(p), 0) / all.length;
  return {
    place, kmh, side, turned: AT_MS.map((_, i) => mean((p) => p.turned[i]!)), moved: AT_MS.map((_, i) => mean((p) => p.moved[i]!)), atLift: mean((p) => p.atLift),
    later: all.some((p) => Number.isNaN(p.later)) ? null : mean((p) => p.later!), wall: all.some((p) => Number.isFinite(p.wall)) ? Math.min(...all.map((p) => p.wall!)) : null,
  };
}

function pressAt({ session: s, number, ms, waitUntil }: ReturnType<typeof play>, phase: number, place: string, node: number, kmh: number, side: number): Press {
  const start = () => {
    const car = (name: string) => number(`view.race.car.${name}`);
    s.run(`wait ${500 + phase}ms`);
    setPath(s.sim, "view.race.moving", "true");
    [300, 304, 308].forEach((far, i) => callPath(s.sim, `view.race.rivals[${i}].put`, `${far}, 0.0`));
    callPath(s.sim, "view.race.car.put", `${node}, ${(-4 * side).toFixed(1)}`);
    setPath(s.sim, "view.race.car.gear", String([54, 82, 115, 151].filter((top) => kmh > top).length));
    setPath(s.sim, "view.race.car.speed", (kmh / 3.6).toFixed(3));
    const heading = car("heading"), x = car("x"), y = car("y");
    const landed = ms();
    return {
      finger: s.sim.touchDown(side < 0 ? 90 : 376, 250),
      turned: () => side * (car("heading") - heading) * DEGREES,
      // Milliseconds from the landing to the touch of a wall, or Infinity.
      until: (at: number) => {
        let wall = Infinity;
        while (ms() < landed + at) {
          waitUntil(Math.min(landed + at, ms() + STEP_MS));
          const across = car("across"), room = number(`view.track.${across < 0 ? "roomLeft" : "roomRight"}[${car("node") >> 1}]`);
          if (Math.abs(across) > room - 0.05) wall = Math.min(wall, ms() - landed);
        }
        return wall;
      },
      moved: () => side * ((car("x") - x) * Math.cos(heading) - (car("y") - y) * Math.sin(heading)),
    };
  };
  const long = start(), turned: number[] = [], moved: number[] = [];
  let wall = Infinity;
  for (const at of AT_MS) {
    wall = Math.min(wall, long.until(at));
    turned.push(long.turned());
    moved.push(long.moved());
  }
  long.finger.lift();
  const short = start();
  short.until(SHORT_MS);
  short.finger.lift();
  short.until(SHORT_MS + 150);
  const atLift = short.turned();
  const later = short.until(SHORT_MS + 1000) < Infinity ? NaN : short.turned();
  return { place, kmh, side, turned, moved, atLift, later, wall };
}

const [, , , place, node, kmh, side] = process.argv;
if (place !== undefined) {
  console.log(JSON.stringify(press(place, Number(node), Number(kmh), Number(side))));
} else {
  const presses = PLACES.flatMap(([name, at]) => SPEEDS.flatMap((speed) => [LEFT, RIGHT].map((way) => [name, at, speed, way].map(String))));
  const results: Press[] = [];
  const work = async () => {
    for (let next = presses.shift(); next; next = presses.shift()) {
      const child = Bun.spawn(["bun", import.meta.path, prg, ...next], { stderr: "inherit" });
      results.push(JSON.parse(await new Response(child.stdout).text()) as Press);
    }
  };
  await Promise.all(Array.from({ length: 5 }, work));
  results.sort((a, b) => a.place.localeCompare(b.place) || a.kmh - b.kmh || a.side - b.side);
  const wrong: string[] = [];
  console.log(`| Where | km/h | Held | ${AT_MS.map((at) => `${at} ms`).join(" | ")} | ${SHORT_MS} ms press: let go | 1 s after |\n|${" --- |".repeat(AT_MS.length + 5)}`);
  for (const r of results) {
    const name = `${r.place} | ${r.kmh} | ${r.side < 0 ? "left" : "right"}`, [first, early, , long] = r.turned as [number, number, number, number];
    console.log(`| ${name} | ${r.turned.map((turned, i) => `${turned.toFixed(1)}°, ${r.moved[i]!.toFixed(1)} m${AT_MS[i]! >= (r.wall ?? Infinity) ? ", wall" : ""}`).join(" | ")} | ${r.atLift.toFixed(1)}° | ${r.later === null ? "wall" : `${r.later.toFixed(1)}°`} |`);
    const least = r.kmh > 130 ? { early: 3.5, long: 13 } : { early: 5.5, long: 18 };
    if (first <= 0) wrong.push(`${name}: nothing after 100 ms`);
    if (early < least.early || (long < least.long && r.wall === null)) wrong.push(`${name}: turns too little`);
    if (r.later !== null && Math.abs(r.later - r.atLift) > 1) wrong.push(`${name}: turns by itself after the lift`);
  }
  if (wrong.length > 0) {
    console.log(wrong.map((w) => `FAILED: ${w}`).join("\n"));
    process.exit(1);
  }
}
