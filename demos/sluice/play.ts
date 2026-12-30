// Players that find their own way with only the buttons and a finger on the glass, so what the in-game bot is spared can hurt them.
// "whole" takes the lift to the rockets, finds the secret, pauses, is covered and gets out. "straight" makes for the way out. "wade" stands in the coolant until it dies, then tries again.
// bun demos/sluice/play.ts [prg] [folder for screenshots]
import { join } from "node:path";
import { player, spread, together } from "../playtest.ts";

type Spot = { x: number; y: number };

const [prg = join(import.meta.dir, "bin/Sluice.prg"), folder = "", only] = process.argv.slice(2);
const TITLE = 0, PLAY = 1, PAUSE = 2, DEAD = 3, WON = 5;
const GUN = 0, LAUNCHER = 1;
const WIDE = 26, HIGH = 15, FINE = 10;
const FLOOR = 1, EXIT_CELL = 3, DOOR = 10;
const LIFT: Spot = { x: 4.5, y: 12.5 }, LEDGE: Spot = { x: 6.5, y: 12.5 }, SECRET: Spot = { x: 11.5, y: 9.5 }, OUT: Spot = { x: 20.5, y: 1.5 };
const PRESS: Spot = { x: 21.5, y: 6.5 }, PRESS_WAITS_FROM = 2.4, PRESS_CLEAR = 0.9;
const MONSTER_WIDE = 0.5, BRUTE = 1;
const TURNS_A_SECOND = 2.2;
const KEEPS_OFF_WALLS = 0.36, KEEPS_ON_WALKWAY = 0.2, LOOKS_AHEAD = 0.6;
const LONGEST_S = 240;
const SEEDS = [1, 2, 3, 4];

type Route = "whole" | "straight" | "wade";

if (only === undefined) {
  const said = await together([...SEEDS.map((n) => `whole,${n}`), ...SEEDS.map((n) => `straight,${n}`), "wade,1"], prg, folder);
  for (const route of ["whole", "straight"]) {
    if (!said.some((text) => text.startsWith(route) && text.includes("got out"))) throw new Error(`no player on the ${route} route got out`);
  }
  process.exit();
}

const [route, seed] = only.split(",") as [Route, string];
const { session: s, step: run, raw, read, numbers, each, shot, fail, expect, warnings } = player(prg, folder, only, Number(seed));
const frameMs: number[] = [];
let lastFrame = 0;
const inPlay = () => read("view.at") === PLAY && raw("view.walls") !== null;

function step(text: string) {
  const before = inPlay();
  run(text);
  const drawn = s.sim.frames.filter((f) => f.n > lastFrame);
  lastFrame = s.sim.frames.at(-1)?.n ?? lastFrame;
  if (before && inPlay()) frameMs.push(...drawn.map((f) => f.us / 1000));
}

const world = (path: string) => read(`view.world.${path}`);
const here = (): Spot => ({ x: world("x"), y: world("y") });
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const spot = (path: string): Spot => ({ x: read(`${path}.x`), y: read(`${path}.y`) });

const tank = numbers("$.TANK"), walkway = each("$.WALKWAY").map(numbers);

function overCoolant({ x, y }: Spot, margin: number) {
  if (x < tank[0]! || y < tank[1]! || x >= tank[2]! || y >= tank[3]!) return false;
  return !walkway.some(([x0, y0, x1, y1, half]) => {
    const alongX = x1! - x0!, alongY = y1! - y0!, long = alongX ** 2 + alongY ** 2;
    const t = long ? Math.min(1, Math.max(0, ((x - x0!) * alongX + (y - y0!) * alongY) / long)) : 0;
    return Math.hypot(x - x0! - t * alongX, y - y0! - t * alongY) < half! - margin;
  });
}

const map = () => numbers("view.world.level.cells");
const isOpen = (cell: number) => cell === FLOOR || cell === EXIT_CELL || cell >= DOOR;

// The nearest places that a player as wide as this fits, one every tenth of a square, or none if there is no way.
function wayTo(to: Spot): Spot[] {
  const cells = map(), wide = WIDE * FINE, from = here();
  const fits = (i: number) => {
    const x = (i % wide) / FINE, y = Math.floor(i / wide) / FINE;
    if (overCoolant({ x, y }, KEEPS_ON_WALKWAY)) return false;
    return [-1, 0, 1].every((a) => [-1, 0, 1].every((b) => {
      const atX = Math.floor(x + a * KEEPS_OFF_WALLS), atY = Math.floor(y + b * KEEPS_OFF_WALLS);
      return isOpen(cells[atY * WIDE + atX] ?? 0) || (atX === Math.floor(PRESS.x) && atY === Math.floor(PRESS.y));
    }));
  };
  const place = (p: Spot) => Math.round(p.y * FINE) * wide + Math.round(p.x * FINE);
  const start = place(from), goal = place(to), before = new Map([[start, start]]);
  let edge = [start];
  while (edge.length && !before.has(goal)) {
    const next: number[] = [];
    for (const i of edge) for (const by of [1, -1, wide, -wide, wide + 1, wide - 1, 1 - wide, -1 - wide]) {
      const n = i + by;
      if (before.has(n) || n < 0 || n >= wide * HIGH * FINE) continue;
      // From a place that is too near a wall or off the walkway, any step may lead back.
      if (!fits(n) && (fits(i) || gap({ x: (n % wide) / FINE, y: Math.floor(n / wide) / FINE }, from) > 0.8)) continue;
      before.set(n, i);
      next.push(n);
    }
    edge = next;
  }
  if (!before.has(goal)) return [];
  const way: Spot[] = [];
  for (let i = goal; i !== start; i = before.get(i)!) way.unshift({ x: (i % wide) / FINE, y: Math.floor(i / wide) / FINE });
  return way;
}

function inSight(to: Spot) {
  const cells = map(), from = here(), many = Math.ceil(gap(from, to) * 10);
  const doors = each("view.world.doors").map((d) => ({ ...spot(d), open: read(`${d}.open`) }));
  for (let i = 1; i < many; i++) {
    const x = Math.floor(from.x + ((to.x - from.x) * i) / many), y = Math.floor(from.y + ((to.y - from.y) * i) / many), cell = cells[y * WIDE + x]!;
    if (cell >= DOOR ? (doors.find((d) => d.x === x && d.y === y)?.open ?? 0) < 0.8 : cell <= 0) return false;
  }
  return true;
}

const walks = () => world("walk") !== 0;
function stop() { if (walks()) step("press up"); }
function walk() { if (!walks()) step("press up"); }

// Returns how far off the view still was before this turn.
function face(to: Spot) {
  const from = here();
  let off = Math.atan2(to.x - from.x, to.y - from.y) - world("heading");
  off = Math.atan2(Math.sin(off), Math.cos(off));
  const ms = Math.round(Math.min(500, (Math.abs(off) / TURNS_A_SECOND) * 1000));
  if (ms > 15) step(`drag ${off < 0 ? "40 150 40 150" : "426 150 426 150"} ${ms}ms`);
  return Math.abs(off);
}

let shots = 0;
// Turns to the nearest machine in sight and fires once it is in the sights. Returns whether there was one.
function fights() {
  const machines = each("view.world.monsters").filter((m) => read(`${m}.dyingFor`) < 0).map((m) => ({ ...spot(m), brute: read(`${m}.kind`) === BRUTE }));
  const target = machines.filter(inSight).sort((a, b) => gap(a, here()) - gap(b, here()))[0];
  if (!target || (world("ammo") === 0 && gap(target, here()) > 1.3)) return false;
  stop();
  const far = gap(target, here());
  const wanted = target.brute && far > 2.5 && world("rockets") > 0 ? LAUNCHER : GUN;
  if (world("weapon") !== wanted && world("swapFor") <= 0) step("swipe up; wait 400ms");
  if (face(target) * far < MONSTER_WIDE / 2 + 0.04 * far) {
    step("press start");
    shots++;
  }
  step("wait 100ms");
  return true;
}

// Whether the press leaves time to cross, which it does from when it starts to climb.
let pressWas = 0;
function pressIsSafe() {
  const foot = world("script.movers.press.foot"), climbs = foot > pressWas && foot > 0.8;
  pressWas = foot;
  return climbs;
}

const deadline = s.sim.clock + LONGEST_S * 1e6;
function goTo(to: Spot, near = 0.25, what = `${to.x},${to.y}`) {
  let crossing = false;
  while (gap(here(), to) > near) {
    if (s.sim.clock > deadline) fail(`no time left on the way to ${what}, at ${here().x.toFixed(2)},${here().y.toFixed(2)}`);
    if (world("over") !== 0) return;
    if (!crossing && fights()) continue;
    const way = wayTo(to);
    if (!way.length) {
      // The lift is a wall while it is up.
      stop();
      step("wait 200ms");
      continue;
    }
    const beforePress = way.findIndex((p) => gap(p, PRESS) < PRESS_CLEAR) / FINE;
    if (beforePress < 0) crossing = false;
    else if (!crossing && beforePress < PRESS_WAITS_FROM - PRESS_CLEAR) {
      crossing = pressIsSafe();
      if (!crossing) {
        stop();
        step("wait 60ms");
        continue;
      }
    }
    const ahead = way.find((p) => gap(p, here()) > LOOKS_AHEAD) ?? to;
    const off = face(ahead);
    if (off > 0.6) stop();
    else walk();
    step(off < 0.05 ? "wait 80ms" : "wait 30ms");
  }
}

function begins() {
  step("press start");
  expect("play", read("view.at") === PLAY);
  step("until view.walls != null 30s");
}

function goStraight(to: Spot) {
  while (gap(here(), to) > 0.3 && world("over") === 0) {
    if (face(to) < 0.3) walk();
    else stop();
    step("wait 50ms");
    if (s.sim.clock > deadline) fail(`couldn't walk to ${to.x},${to.y}`);
  }
  stop();
}

function takesTheLift() {
  goTo(LIFT, 0.2, "the lift");
  stop();
  const rockets = world("rockets");
  step("until view.world.z > 0.95 10s");
  shot("lift");
  goStraight(LEDGE);
  expect("the ledge's rockets in hand", world("rockets") > rockets);
  shot("ledge");
  goStraight({ x: 6.5, y: 11 });
}

function isInterrupted() {
  step("press back");
  expect("a pause", read("view.at") === PAUSE);
  const before = { ...here(), ms: world("ms"), health: world("health") };
  step("wait 3s");
  expect("no time to pass while paused", world("ms") === before.ms && world("health") === before.health);
  step("press start; wait 300ms; suspend 8s");
  expect("being covered to pause", read("view.at") === PAUSE);
  step("until view.walls != null 30s; wait 1s; press start; wait 200ms");
  expect("play to go on", read("view.at") === PLAY && gap(here(), before) < 0.5);
}

const secondsPlayed = () => (world("ms") / 1000).toFixed(0);
function report(end: string) {
  console.log(`${route} ${seed}: ${end} at ${secondsPlayed()} s, health ${world("health")}, ammo ${world("ammo")}, rockets ${world("rockets")}, kills ${world("kills")}/${world("many")}, ${shots} shots, ${spread(frameMs)}`);
}

step("wait 1s; until view.walls != null 30s");
expect("the title", read("view.at") === TITLE);
step(`wait ${Number(seed) * 370}ms`);
begins();
if (route === "wade") {
  goTo({ x: 14, y: 7.5 }, 0.3, "the walkway");
  stop();
  while (world("over") === 0 && s.sim.clock < deadline) {
    if (!overCoolant(here(), -0.2)) { if (face({ x: 14.5, y: 4 }) < 0.3) walk(); } else stop();
    step("wait 200ms");
  }
  step("wait 200ms");
  expect("to be dead", read("view.at") === DEAD);
  report("died in the coolant");
  shot("dead");
  step("wait 1200ms");
  begins();
  expect("a fresh start", world("health") === 100 && world("ammo") === 24 && here().y < 2);
  expect("no best time", read("view.best") === 0);
} else {
  if (route === "whole") {
    takesTheLift();
    goTo(SECRET, 0.3, "the secret");
    stop();
    if (world("over") === 0) {
      expect("the secret to be found", raw("view.world.script.found") === true);
      isInterrupted();
    }
  }
  if (world("over") === 0) goTo(OUT, 0.2, "the way out");
  step("wait 300ms");
  const won = world("over") === 2;
  report(won ? "got out" : "died");
  shot("end");
  if (won) {
    expect("the winning screen", read("view.at") === WON);
    const best = read("view.best");
    expect("this time as the best", best === world("ms"));
    step("wait 1200ms; press start; wait 500ms");
    expect("the title", read("view.at") === TITLE);
    step("relaunch; wait 1s");
    expect("the best time to be kept", read("view.best") === best);
  } else expect("the losing screen", read("view.at") === DEAD);
}
warnings();
