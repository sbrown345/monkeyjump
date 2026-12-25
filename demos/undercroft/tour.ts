// Holds the camera in every square one can stand in, facing all four ways, at three poses of a step and two of a turn, with every door open and the enemies in place. Prints the frame times.
// bun demos/undercroft/tour.ts <prg> [oil left, 0 for a lantern that is out]
import { play } from "./state.ts";

const [prg, oil = "100", only] = process.argv.slice(2);
const POSES = [[0, 0], [1, 3], [1, 7], [4, 3], [4, 6]] as const;

if (only === undefined) {
  const lines = await Promise.all([0, 1, 2].map((level) => new Response(Bun.spawn(["bun", import.meta.path, prg!, oil, String(level)], { stderr: "inherit" }).stdout).text()));
  console.log(lines.join("").trim());
} else {
  const { session: s, number } = play(prg!);
  s.run(`call view.begin ${only} false; wait 200ms; until view.walls != null 60s; wait 1s; call view.furnish ${oil}`);
  const cells = Array.from({ length: 169 }, (_, i) => i).filter((i) => ![0, 2, 3].includes(number(`view.world.level.cells[${i}]`)));
  const views: { ms: number; at: string; slices: number }[] = [];
  for (const cell of cells) {
    for (let heading = 0; heading < 4; heading++) {
      for (const [move, tenth] of POSES) {
        s.run(`call view.hold ${cell % 13} ${Math.floor(cell / 13)} ${heading} ${move} ${tenth}; frames 2`);
        views.push({ ms: s.sim.frames.at(-1)!.us / 1000, at: `${cell % 13} ${Math.floor(cell / 13)} ${heading} ${move} ${tenth}`, slices: number("view.walls.slices") });
      }
    }
  }
  views.sort((a, b) => a.ms - b.ms);
  const at = (p: number) => views[Math.floor(p * (views.length - 1))]!;
  console.log(`floor ${only}, oil ${oil}, ${views.length} views: p50 ${at(0.5).ms.toFixed(1)} p95 ${at(0.95).ms.toFixed(1)} worst ${at(1).ms.toFixed(1)} ms at ${at(1).at}, ${at(1).slices} slices (p50 ${views.map((v) => v.slices).sort((a, b) => a - b)[views.length >> 1]})`);
}
