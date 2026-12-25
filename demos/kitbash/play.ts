// The bot plays every level four times, each with chance and the start's heading its own. Prints how each ended and the frame times, and fails if a level can't be finished.
// bun demos/kitbash/play.ts <prg>
import { resolvePath, setPath } from "../../src/sim/debug.ts";
import { play } from "./state.ts";

const [prg, only] = process.argv.slice(2);
const TRIES = [0, 1, 2, 3], LONGEST_S = 240, LEVELS = [0, 1, 2, 3, 4];

if (only === undefined) {
  const jobs = LEVELS.flatMap((level) => TRIES.map((seed) => [level, seed]));
  const lines = await Promise.all(jobs.map(([level, seed]) => new Response(Bun.spawn(["bun", import.meta.path, prg!, `${level},${seed}`], { stderr: "inherit" }).stdout).text()));
  console.log(lines.join("").trim());
  const stuck = LEVELS.filter((level) => !lines.some((line) => line.startsWith(`level ${level} `) && line.includes("cleared")));
  if (stuck.length > 0) throw new Error(`the bot never finished level ${stuck.join(", ")}`);
} else {
  const [level, seed] = only.split(",").map(Number);
  const { session: s, number } = play(prg!, 7919 * (seed! + 1));
  s.run(`wait ${seed! * 730}ms; call view.begin ${level} true`);
  while (resolvePath(s.sim, "view.walls") === null) s.run("wait 100ms");
  if (seed! > 0) setPath(s.sim, "view.world.heading", ((seed! * Math.PI) / 2).toFixed(3));
  const from = s.sim.frames.length;
  for (let t = 0; t < LONGEST_S * 4 && number("view.world.over") === 0; t++) s.run("wait 250ms");
  const ms = s.sim.frames.slice(from).filter((f) => f.us > 8000).map((f) => f.us / 1000).sort((a, b) => a - b);
  const at = (p: number) => ms[Math.floor(p * (ms.length - 1))]!.toFixed(0);
  const end = ["ran out of time", "died", "cleared"][number("view.world.over")];
  console.log(`level ${level} try ${seed! + 1}: ${end} at ${(number("view.world.ms") / 1000).toFixed(0)} s, health ${number("view.world.health")}, ammo ${number("view.world.ammo")}, kills ${number("view.world.kills")}/${number("view.world.many")}, frame ms p50 ${at(0.5)} p95 ${at(0.95)} max ${at(1)}`);
}
