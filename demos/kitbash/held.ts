// Frame times with the camera held in the middle of every square at 12 headings, doors open: unlit, then lit by a shot, a fireball, both and a Warden's, a rocket in flight, or its explosion.
// bun demos/kitbash/held.ts <prg> [levels, such as 0,1] [lights, such as none,rocket]
import { play } from "./state.ts";

const [prg, levels = "0,1,2,3,4", lights, job] = process.argv.slice(2);
const WIDE = 18, HEADINGS = 12, WORKERS_PER_LEVEL = 2, SEES = 4;
const ROCKET_AHEAD = 2.5;
interface Lighting { flare?: boolean; balls?: { aside: number; ahead: number; cold: boolean }[]; loose?: boolean }
// Fireballs hang so many squares to the right and ahead.
const LIGHTS = {
  none: {},
  shot: { flare: true },
  fireball: { balls: [{ aside: -0.8, ahead: 1.6, cold: false }] },
  three: { flare: true, balls: [{ aside: -0.8, ahead: 1.6, cold: false }, { aside: 0.8, ahead: 2.2, cold: true }] },
  rocket: { loose: false },
  explosion: { loose: true },
} satisfies Record<string, Lighting>;
type Lit = keyof typeof LIGHTS;

if (job === undefined) {
  for (const lit of lights?.split(",") ?? Object.keys(LIGHTS)) {
    await Promise.all(levels.split(",").map(async (level) => {
      const parts = await Promise.all(Array.from({ length: WORKERS_PER_LEVEL }, (_, worker) =>
        new Response(Bun.spawn(["bun", import.meta.path, prg!, levels, lit, `${lit},${level},${worker}`], { stderr: "inherit" }).stdout).json() as Promise<number[]>));
      const ms = parts.flat().sort((a, b) => a - b), at = (p: number) => ms[Math.floor(p * (ms.length - 1))]!.toFixed(1);
      console.log(`${lit}, level ${level}: ${ms.length} views, p50 ${at(0.5)} p95 ${at(0.95)} max ${at(1)}`);
    }));
  }
} else {
  const [lit, level, worker] = job.split(",") as [Lit, string, string], { flare, balls = [], loose }: Lighting = LIGHTS[lit];
  const squares = (await Bun.file(`${import.meta.dir}/resources/level${level}.json`).json())[SEES] as unknown[];
  const { session: s } = play(prg!), ms: number[] = [];
  const open = (x: number, y: number) => (squares[Math.floor(y) * WIDE + Math.floor(x)] ?? null) !== null;
  s.run(`call view.begin ${level} false; wait 6s`);
  for (let i = Number(worker); i < squares.length; i += WORKERS_PER_LEVEL) {
    const x = (i % WIDE) + 0.5, y = Math.floor(i / WIDE) + 0.5;
    for (let h = 0; h < HEADINGS && open(x, y); h++) {
      const degrees = (h * 360) / HEADINGS + 0.5, sin = Math.sin((degrees * Math.PI) / 180), cos = Math.cos((degrees * Math.PI) / 180);
      s.run(`call view.hold ${x} ${y} ${degrees} 1.0`);
      if (flare) s.run("call view.flare");
      if (loose !== undefined) s.run(`call view.loose ${ROCKET_AHEAD} ${loose}`);
      for (const { aside, ahead, cold } of balls) {
        if (open(x + aside * cos + ahead * sin, y + ahead * cos - aside * sin)) s.run(`call view.hang ${aside} ${ahead} ${cold}`);
      }
      s.run("frames 3");
      if (s.sim.crash) throw new Error(JSON.stringify(s.sim.crash));
      ms.push(s.sim.frames.at(-1)!.us / 1000);
    }
  }
  console.log(JSON.stringify(ms));
}
