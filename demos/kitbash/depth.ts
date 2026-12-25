// Checks that nothing far is drawn over something near: every open square, 3 spots in each, 16 headings, with monsters, barrels, items, shots, rockets and blasts scattered about and doors shut, half open and open.
// bun demos/kitbash/depth.ts <debug prg> [levels, such as 0,1] [folder for pictures of the worst views, each also with the wrong pixels marked]
import { resolvePath, setPath } from "../../src/sim/debug.ts";
import type { Canvas } from "../../src/gfx/canvas.ts";
import type { Overdraw } from "../../src/sim/overdraw.ts";
import type { Simulator } from "../../src/sim/sim.ts";
import { MFloat, type Value } from "../../src/vm/values.ts";
import { play } from "./state.ts";

const [prg, levels = "0,1,2,3,4", folder = "", job] = process.argv.slice(2);
const WIDE = 18, WORKERS = 6, HEADINGS = 16, SPOTS = [[0.5, 0.5], [0.22, 0.3], [0.8, 0.72]] as const, OPEN = [0, 0.5, 1];
const EVERY_PIXELS = 2, SKY_BIT = 256, RAISED_BIT = 512, RAMP = 5, AIR = 7, STEPS = 6;
// In a hall the squares of its gallery come after those of its floor.
const HIGH = 14, CELLS = WIDE * HIGH;
// By their place in art/plan.py: the girder, the flight's side and its rail, and a hall's railing and the side of its steps.
const OPEN_PARTS = [13, 19, 20, 25, 26, 29];
// Walls are rounded to pixels and slants, and a thing is flat but stands for something round.
const SURFACE_SLACK = 0.2, THING_SLACK = 0.5, SLACK_PART = 0.05;
const CRATE = 4, EDGE_SAMPLES = 3;
const MARK = 0xffff00ff, WORST = 12, MOST_WRONG_PART = 0.0005;

interface Flight { west: number; east: number; foot: number; head: number; high: number }
interface Eye { x: number; y: number; z: number; sin: number; cos: number }

// How far along a ray, to `u` and `v` on the screen, some of a flight's steps are first met: by a front, a top or the flight's open east side.
function meets({ west, east, foot, head, high }: Flight, eye: Eye, u: number, v: number, first = 0, end = STEPS): number {
  const dx = eye.sin + u * eye.cos, dy = eye.cos - u * eye.sin, rise = high / STEPS, run = (head - foot) / STEPS;
  let near = Infinity;
  const test = (z: number, fits: (x: number, y: number, h: number) => boolean) => {
    if (z > 0.1 && z < near && fits(eye.x + dx * z, eye.y + dy * z, eye.z - v * z)) near = z;
  };
  for (let i = first; i < end; i++) {
    const y0 = foot + (i + 0.5) * run, y1 = Math.min(y0 + run, head), top = (i + 1) * rise;
    if (dy > 0) test((y0 - eye.y) / dy, (x, _, h) => x > west && x < east && h > top - rise && h < top);
    if (v > 0) test((eye.z - top) / v, (x, y) => x > west && x < east && y > y0 && y < y1);
    if (dx < 0) test((east - eye.x) / dx, (_, y, h) => y > y0 && y < y1 && h > 0 && h < top);
  }
  return near;
}

interface Truth { near: Float32Array; pond: Float32Array }
interface View { level: string; at: string; seed: number; wrong: number; pairs: Record<string, number> }

function open(level: string) {
  const { session } = play(prg!), { sim } = session;
  session.run(`wait 1s; call view.begin ${level} false`);
  while (resolvePath(sim, "view.walls") === null) session.run("wait 200ms");
  session.run("wait 4s");
  const sees = resolvePath(sim, "view.world.level.sees") as (number[] | null)[], cells = resolvePath(sim, "view.world.level.cells") as number[];
  const lay = resolvePath(sim, "view.world.level.lay") as number[], ramp = resolvePath(sim, "view.world.level.ramp") as number[];
  const tall = resolvePath(sim, "view.world.level.tall") === true, raised = (resolvePath(sim, "view.world.level.raised") as MFloat).v;
  const row = (i: number) => Math.floor(i / WIDE) % HIGH;
  const squares = sees.flatMap((seen, i) => (seen ? [i] : []));
  const many = Object.fromEntries(["monsters", "barrels", "items", "doors"].map((kind) => [kind, (resolvePath(sim, `view.world.${kind}`) as Value[]).length]));
  const put = (path: string, value: number) => setPath(sim, `view.world.${path}`, value.toFixed(4));

  // Holds the camera, and scatters everything over the squares near it by chance, the same for the same seed.
  function hold(at: string, seed: number) {
    let dice = seed * 7919 + 17;
    const chance = () => (dice = (dice * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const [x, y] = at.split(" ").map(Number) as [number, number], here = Math.floor(y) * WIDE + Math.floor(x);
    const near = squares.filter((i) => i !== here && (sees[here]![i >> 5]! >> (i & 31)) & 1 && Math.hypot((i % WIDE) + 0.5 - x, row(i) + 0.5 - (y % HIGH)) < 6.5);
    // The game counts the steps of a hall to its floor alone, and the squares seen from their upper half to the gallery too.
    const onFloor = (i: number) => (cells[i % CELLS] === RAMP ? i % CELLS : i);
    const cell = () => onFloor(near[Math.floor(chance() * near.length)] ?? here);
    session.run(`call view.hold ${at} ${OPEN[seed % OPEN.length]!.toFixed(1)}; call view.hang 0.0 2.0 false; call view.hang 0.0 2.0 true; call view.loose 1.0 false; call view.loose 1.0 true`);
    const place = (thing: string, i: number, off: number, height: "z" | "height", up: number) => {
      const px = (i % WIDE) + 0.5 + (chance() - 0.5) * off, py = row(i) + 0.5 + (chance() - 0.5) * off;
      put(`${thing}.x`, px);
      put(`${thing}.y`, py);
      const stands = cells[i % CELLS] === RAMP ? ((py - ramp[1]!) * raised) / (ramp[3]! - ramp[1]!) : (tall ? i >= CELLS : lay[i]! & RAISED_BIT) ? raised : 0;
      put(`${thing}.${height}`, stands + up);
      return i;
    };
    for (let i = 0; i < many.monsters!; i++) place(`monsters[${i}]`, cell(), 0.5, "z", 0);
    for (let i = 0; i < many.barrels!; i++) setPath(sim, `view.world.barrels[${i}].cell`, String(place(`barrels[${i}]`, cell(), 0, "z", 0)));
    for (let i = 0; i < many.items!; i++) setPath(sim, `view.world.items[${i}].cell`, String(place(`items[${i}]`, cell(), 0, "z", 0)));
    place("shots[0]", cell(), 0.8, "z", 0.6);
    place("shots[1]", cell(), 0.8, "z", 0.6);
    place("flying[0]", cell(), 0.8, "z", 0.5);
    place("blasts[0]", cell(), 0.8, "height", 0.5);
    // It notes where what never moves is only once a square.
    setPath(sim, "view.mCast.mHere", "-1");
    session.run("frames 1");
    if (sim.crash) throw new Error(JSON.stringify(sim.crash));
  }
  return { session, squares, hold };
}

// The steps in the place of a ramp, in a level that has them.
function flightOf(sim: Simulator): Flight | null {
  if (resolvePath(sim, "view.world.level.cellar") !== true && resolvePath(sim, "view.world.level.tall") !== true) return null;
  const [west, foot, east, head] = resolvePath(sim, "view.world.level.ramp") as [number, number, number, number];
  return { west, east, foot, head, high: (resolvePath(sim, "view.world.level.raised") as MFloat).v };
}

// Keeps, for each pixel, how far off what is painted there is, how near the nearest thing painted there was, and which they were.
class Depths {
  private shown = new Float32Array();
  private least = new Float32Array();
  private shownBy = new Uint8Array();
  private leastBy = new Uint8Array();
  private names: string[] = [];
  private canvas: Canvas | null = null;

  constructor(private sim: Simulator) {}

  begin(canvas: Canvas) {
    if (canvas !== this.sim.screen) return;
    const size = canvas.w * canvas.h;
    canvas.owner = new Uint32Array(size);
    canvas.paints = new Uint16Array(size);
    canvas.drawNo = 1;
    this.canvas = canvas;
    this.names = ["nothing"];
    this.shown = new Float32Array(size).fill(Infinity);
    this.least = new Float32Array(size).fill(Infinity);
    this.shownBy = new Uint8Array(size);
    this.leastBy = new Uint8Array(size);
  }

  finish() {}

  draw(canvas: Canvas) {
    if (canvas !== this.canvas) return;
    const no = canvas.drawNo++, surface = this.surface();
    if (!surface) return;
    const flipped = (resolvePath(this.sim, "view.walls.flip") as MFloat).v < 0, [name, depth] = flipped ? [`${surface[0]} upside down`, surface[1]] as const : surface;
    const mirrored = name.endsWith("upside down"), { shown, least, shownBy, leastBy } = this, owner = canvas.owner!;
    let which = this.names.indexOf(name);
    if (which < 0) which = this.names.push(name) - 1;
    const middle = canvas.w / 2;
    for (let y = 0; y < canvas.h; y += EVERY_PIXELS) for (let x = 0, i = y * canvas.w; x < canvas.w; x += EVERY_PIXELS, i += EVERY_PIXELS) {
      if (owner[i] !== no) continue;
      const z = depth((x + 0.5 - middle) / middle, (y + 0.5 - middle) / middle);
      shown[i] = z;
      shownBy[i] = which;
      if (!mirrored && z <= least[i]!) {
        least[i] = z;
        leastBy[i] = which;
      }
    }
  }

  // What the call that is drawing now draws, and how far off it is at a place on the screen, in halves of the screen from its middle.
  private surface(): [string, (u: number, v: number) => number] | null {
    const { vm, prg } = this.sim, frame = vm.frames[vm.frames.length - 1]!, scope = new Map<string, Value>([["self", frame.locals[0] ?? null]]);
    for (const l of prg.locals) if (l.start <= frame.pc && frame.pc <= l.end) scope.set(l.name, frame.locals[l.slot] ?? null);
    const number = (path: string) => {
      const v = resolvePath(this.sim, path, scope);
      return v instanceof MFloat ? v.v : Number(v);
    };
    const eye = { x: number("view.world.x"), y: number("view.world.y"), z: number("view.world.z") + 0.64, sin: Math.sin(number("view.world.heading")), cos: Math.cos(number("view.world.heading")) };
    // Stairs.plate draws for the step of whoever called it.
    const callersI = () => {
      const caller = vm.frames[vm.frames.length - 2]!, local = prg.locals.find((l) => l.name === "i" && l.start <= caller.pc && caller.pc <= l.end)!;
      return caller.locals[local.slot];
    };
    const fn = frame.fn.name.replace(/^<.*<>|>$/g, ""), of = frame.fn.owner?.name ?? "";
    if (of === "Stairs") {
      const flight = flightOf(this.sim)!;
      if (fn === "post") return ["the rail", () => number("z")];
      if (fn === "rail") return ["the rail", (u) => Math.max(0, (flight.east - eye.x) / (eye.sin + u * eye.cos))];
      const i = scope.has("i") ? number("i") : Number(callersI()), front = flight.foot + ((i + 0.5) * (flight.head - flight.foot)) / STEPS;
      return ["the steps", (u, v) => {
        const z = meets(flight, eye, u, v, fn === "far" ? i - 1 : i, i + 1);
        return z < Infinity ? z : Math.max(0, (front - eye.y) / (eye.cos - u * eye.sin));
      }];
    }
    if (of === "Sky" || fn === "far") return ["the sky", () => Infinity];
    if (of === "Strips" && fn === "lay") {
      const up = resolvePath(this.sim, "self.mUp", scope) === true, drop = number("drop");
      if (resolvePath(this.sim, "self.inWater", scope) === true) return ["a ceiling upside down", (_, v) => (v > 0 ? drop / v : Infinity)];
      const name = up ? "a ceiling" : Math.abs(eye.z - drop - number("view.world.level.raised")) < 0.01 ? "the raised floor" : "the low floor";
      return [name, (_, v) => (up ? (v < 0 ? drop / -v : Infinity) : v > 0 ? drop / v : Infinity)];
    }
    if (of === "Hall" && fn === "plain") return ["a ceiling", (_, v) => (v < 0 ? (number("view.world.level.raised") - eye.z) / -v : Infinity)];
    if (fn === "lean" || fn === "between") {
      const foot = (resolvePath(this.sim, "view.world.level.ramp") as number[])[1]!, rise = number("view.world.level.rise");
      return ["the ramp", (u, v) => { const z = (eye.z - (eye.y - foot) * rise) / (v + rise * (eye.cos - u * eye.sin)); return z > 0 ? z : Infinity; }];
    }
    if (of === "Walls") {
      const x0 = number("x0"), z0 = number("z0"), ax = number("ax"), az = number("az"), { fn: caller } = vm.frames[vm.frames.length - 2]!;
      const name = fn === "face" && caller.name.endsWith("leaf>") ? "a door" : "a wall";
      return [name, (u) => z0 + az * Math.min(1, Math.max(0, (u * z0 - x0) / (ax - u * az || 1e-9)))];
    }
    if (of === "Cast") {
      const ahead = (number("x") - eye.x) * eye.sin + (number("y") - eye.y) * eye.cos;
      return ["a thing", () => ahead];
    }
    return null;
  }

  count(mark = false): { wrong: number; pairs: Record<string, number> } {
    const pairs: Record<string, number> = {}, { w, h } = this.canvas!, { near: truth, pond } = this.truth();
    // The plan of the floor is made of whole pixels, so a bank is a little out on the screen.
    const beside = (i: number, fits: (mirrored: number) => boolean) => {
      for (let y = -EDGE_SAMPLES; y <= EDGE_SAMPLES; y++) for (let x = -EDGE_SAMPLES; x <= EDGE_SAMPLES; x++) if (fits(pond[i + (y * w + x) * EVERY_PIXELS]!)) return true;
      return false;
    };
    let wrong = 0;
    for (let y = 0; y < h; y += EVERY_PIXELS) for (let x = 0; x < w; x += EVERY_PIXELS) {
      if ((x + 0.5 - w / 2) ** 2 + (y + 0.5 - h / 2) ** 2 > (w / 2 - 1) ** 2) continue;
      const i = y * w + x, over = this.names[this.shownBy[i]!]!, under = this.names[this.leastBy[i]!]!;
      const slack = (near: number) => (over === "a thing" || under === "a thing" ? THING_SLACK : SURFACE_SLACK) + near * SLACK_PART;
      let why = "";
      if (over.endsWith("upside down")) {
        const z = this.shown[i]!;
        if (!beside(i, (p) => !Number.isNaN(p))) why = `${over} out of the water`;
        else if (!beside(i, (p) => Number.isNaN(p) || (z < p + slack(p) && (z > p - slack(z) || over.startsWith("a thing"))))) why = `${over} where something else is mirrored`;
      } else if (!Number.isNaN(pond[i]!) && (over === "the sky" || over === "nothing")) {
        if (!beside(i, (p) => !(p < Infinity))) why = "nothing where something is mirrored";
      } else if (this.shown[i]! > this.least[i]! + slack(this.least[i]!)) why = `${over} over ${under}`;
      else if (this.shown[i]! > truth[i]! + slack(truth[i]!)) why = `${over} where something near is missing`;
      if (!why) continue;
      wrong++;
      if (mark) for (const at of [i, i + 1, i + w, i + w + 1]) this.canvas!.px[at] = MARK;
      pairs[why] = (pairs[why] ?? 0) + 1;
    }
    return { wrong, pairs };
  }

  // How far off the level's own walls, floors and ramp are, by a ray for each pixel. The edges of walls are left out, as their pictures have rounded ones.
  // `pond` is how far off what the water there mirrors is, or not a number where there is no water in sight.
  private truth(): Truth {
    const { sim } = this, { w, h } = this.canvas!, out = new Float32Array(w * h).fill(Infinity), pond = new Float32Array(w * h).fill(NaN);
    const at = (path: string) => { const v = resolvePath(sim, `view.world.${path}`); return v instanceof MFloat ? v.v : Number(v); };
    const list = (path: string) => resolvePath(sim, path) as number[], cells = list("view.world.level.cells"), lay = list("view.world.level.lay"), ramp = list("view.world.level.ramp");
    const tallness = (resolvePath(sim, "$.TALLNESS") as Value[]).map((v) => (v as MFloat).v);
    const ex = at("x"), ey = at("y"), ez = at("z") + 0.64, sin = Math.sin(at("heading")), cos = Math.cos(at("heading"));
    const parts = list("view.world.level.parts"), flight = flightOf(sim), eye = { x: ex, y: ey, z: ez, sin, cos };
    const walls = list("view.world.level.walls").map((f) => {
      const side = (f >> 10) & 3, long = (f >> 12) & 3, [ax, ay] = [[1, 0], [-1, 0], [0, -1], [0, 1]][side]!, base = (f >> 23) / 2;
      return { x: f & 31, y: (f >> 5) & 31, ax: ax! * long, ay: ay! * long, base, top: base + tallness[parts[(f >> 14) & 15]!]!, part: parts[(f >> 14) & 15]! };
    }).filter((f) => !OPEN_PARTS.includes(f.part));
    const roof = (resolvePath(sim, "view.world.level.roof") as MFloat).v, fires = resolvePath(sim, "view.world.level.flames") as number[][];
    const raised = at("level.raised"), tall = resolvePath(sim, "view.world.level.tall") === true;
    const isRaised = tall ? (cell: number) => cells[cell + CELLS]! > 0 && cells[cell + CELLS] !== AIR : (cell: number) => (lay[cell]! & RAISED_BIT) !== 0;
    const isWater = (cell: number) => flight !== null && cells[cell] === CRATE && !fires.some(([x, y]) => y! * WIDE + x! === cell);
    const rise = ramp.length ? raised / (ramp[3]! - ramp[1]!) : 0;
    for (let x = 0; x < w; x += EVERY_PIXELS) {
      const u = (x + 0.5 - w / 2) / (w / 2), dx = sin + u * cos, dy = cos - u * sin;
      const walled = walls.flatMap((f) => {
        const det = f.ax * dy - f.ay * dx, px = f.x - ex, py = f.y - ey;
        const z = (f.ax * py - f.ay * px) / det, t = (dx * py - dy * px) / det;
        return z > 0.1 && t >= 0 && t <= 1 ? [{ z, t, base: f.base, top: f.top }] : [];
      }).sort((a, b) => a.z - b.z), hits = walled.filter(({ t }) => t > 0.03 && t < 0.97);
      for (let y = 0; y < h; y += EVERY_PIXELS) {
        const v = (y + 0.5 - h / 2) / (h / 2);
        const cell = (z: number) => Math.floor(ey + dy * z) * WIDE + Math.floor(ex + dx * z);
        let near = hits.find((f) => ez - v * f.z > f.base + 0.04 && ez - v * f.z < f.top - 0.12)?.z ?? Infinity;
        if (v > 0) {
          const low = ez / v, high = (ez - raised) / v;
          if (low < near && cells[cell(low)]! > 0) near = low;
          if (lay.length && high > 0 && high < near && isRaised(cell(high))) near = high;
        } else if (tall && ez < raised) {
          const over = (raised - ez) / -v, square = cell(over);
          if (over < near && cells[square]! > 0 && (lay[square]! & (SKY_BIT | RAISED_BIT)) !== SKY_BIT) near = over;
        }
        if (flight) near = Math.min(near, meets(flight, eye, u, v));
        else if (rise) {
          const z = (ez - (ey - ramp[1]!) * rise) / (v + rise * dy);
          if (z > 0.1 && z < near && cells[cell(z)] === RAMP) near = z;
        }
        out[y * w + x] = near;
        if (v > 0 && near === ez / v && isWater(cell(near))) {
          const up = (f: { z: number }) => v * f.z - ez;
          const met = walled.find((f) => up(f) > f.base && up(f) < f.top);
          pond[y * w + x] = met && up(met) < roof ? met.z : (ez + roof) / v;
        }
      }
    }
    return { near: out, pond };
  }
}

if (job === undefined) {
  const jobs = levels.split(",").flatMap((level) => Array.from({ length: WORKERS }, (_, w) => `${level},${w}`));
  const views: View[] = [];
  const next = async () => {
    for (let task = jobs.shift(); task; task = jobs.shift()) {
      const child = Bun.spawn(["bun", import.meta.path, prg!, levels, folder, task], { stderr: "inherit" });
      views.push(...await new Response(child.stdout).json() as View[]);
      if (await child.exited) throw new Error(`the check of ${task} failed`);
    }
  };
  await Promise.all(Array.from({ length: WORKERS }, next));
  let failed = false;
  for (const level of levels.split(",")) {
    const mine = views.filter((v) => v.level === level).sort((a, b) => b.wrong - a.wrong);
    const pairs = new Map<string, number>(), wrong = mine.reduce((sum, v) => sum + v.wrong, 0), pixels = mine.length * Math.PI * (233 / EVERY_PIXELS) ** 2;
    for (const v of mine) for (const [k, n] of Object.entries(v.pairs)) pairs.set(k, (pairs.get(k) ?? 0) + n);
    console.log(`level ${level}: ${mine.length} views, ${wrong} wrong pixels, ${((wrong / pixels) * 100).toFixed(3)}%, in ${mine.filter((v) => v.wrong > 0).length} views`);
    for (const [k, n] of [...pairs].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`  ${n} ${k}`);
    console.log(`  worst: ${mine.slice(0, WORST).map((v) => `${v.at} (${v.wrong})`).join(", ")}`);
    if (folder) {
      const { hold, session } = open(level), check = new Depths(session.sim), name = (i: number) => `${folder}/worst-${level}-${String(i).padStart(2, "0")}`;
      session.sim.overdraw = check as unknown as Overdraw;
      mine.slice(0, WORST).forEach((v, i) => {
        hold(v.at, v.seed);
        session.run(`shot ${name(i)}.png`);
        check.count(true);
        session.run(`shot ${name(i)}-marked.png`);
      });
    }
    failed ||= wrong / pixels > MOST_WRONG_PART;
  }
  if (failed) throw new Error("far things are drawn over near ones");
} else {
  const [level, worker] = job.split(",") as [string, string], { hold, squares, session } = open(level);
  const check = new Depths(session.sim), out: View[] = [];
  session.sim.overdraw = check as unknown as Overdraw;
  for (let i = Number(worker); i < squares.length; i += WORKERS) for (const [sx, sy] of SPOTS) for (let h = 0; h < HEADINGS; h++) {
    const at = `${(squares[i]! % WIDE) + sx} ${Math.floor(squares[i]! / WIDE) + sy} ${(h * 360) / HEADINGS + 4}`, seed = i * 100 + h;
    hold(at, seed);
    const { wrong, pairs } = check.count();
    out.push({ level, at, seed, wrong, pairs });
  }
  console.log(JSON.stringify(out));
}
