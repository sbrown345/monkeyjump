// The bot plays every floor several times, starting at different moments so that chance falls differently. Prints how each ended and the frame times, and fails if a floor can't be finished.
// bun demos/undercroft/play.ts <prg>
import { play } from "./state.ts";

const [prg, only] = process.argv.slice(2);
const FLOORS = [0, 1, 2], TRIES = [1, 2, 3, 4, 5], AT_ONCE = 6, LONGEST_S = 300;

if (only === undefined) {
  const jobs = FLOORS.flatMap((floor) => TRIES.map((seed) => `${floor},${seed}`));
  const lines: string[] = [];
  const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
    const line = await new Response(Bun.spawn(["bun", import.meta.path, prg!, job], { stderr: "inherit" }).stdout).text();
    console.log(line.trim());
    lines.push(line);
  }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  const stuck = FLOORS.filter((floor) => !lines.some((line) => line.startsWith(`floor ${floor} `) && line.includes("climbed")));
  if (stuck.length > 0) throw new Error(`the bot never finished floor ${stuck.join(", ")}`);
} else {
  const [floor, seed] = only.split(",").map(Number);
  const { session: s, number } = play(prg!);
  s.run(`call view.begin ${floor} false; wait 200ms; until view.walls != null 60s; wait ${seed! * 1300}ms; call view.letBot true; wait 1s`);
  const from = s.sim.frames.length;
  const PLAY = 1, CAUGHT = 3, CLIMB = 4;
  let near = 99, seconds = 0, oil = 0, steps = 0;
  // The world is gone as soon as the climb begins, so its last numbers are kept.
  for (let t = 0; t < LONGEST_S * 4 && number("view.at") === PLAY; t++) {
    near = Math.min(near, number("view.world.nearest"));
    [seconds, oil, steps] = [number("view.world.ms") / 1000, number("view.world.oil"), number("view.world.steps")];
    s.run("wait 250ms");
    if (s.sim.crash) throw new Error(JSON.stringify(s.sim.crash));
  }
  const ms = s.sim.frames.slice(from).filter((f) => f.us > 8000).map((f) => f.us / 1000).sort((a, b) => a - b);
  const at = (p: number) => ms[Math.floor(p * (ms.length - 1))]!.toFixed(0);
  const end = { [PLAY]: "ran out of time", [CAUGHT]: "caught", [CLIMB]: "climbed out" }[number("view.at")];
  console.log(`floor ${floor} try ${seed}: ${end} at ${seconds.toFixed(0)} s, oil ${oil.toFixed(0)}, steps ${steps}, nearest enemy ${near.toFixed(1)}, frame ms p50 ${at(0.5)} p95 ${at(0.95)} max ${at(1)}`);
}
