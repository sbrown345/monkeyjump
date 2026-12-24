import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodeAPNG } from "../src/gfx/canvas.ts";
import { Session } from "../src/session.ts";
import { readLevel } from "./duat-level.ts";

const ROOT = join(import.meta.dir, "..");
const lv = readLevel();
const at = (x: number, y: number) => lv.rows[y]?.[x] ?? "#";

const WALL = new Set([..."#=EY%BON", ..."SQR"]);
const BLOCK = new Set([..."tuca"]);
const pushedFrom = new Map<string, [number, number]>();
const solid = (x: number, y: number) => {
  const moved = pushedFrom.get(`${x},${y}`);
  if (moved) return false;
  for (const [, to] of pushedFrom) if (to[0] === x && to[1] === y) return true;
  const c = at(x, y);
  return WALL.has(c) || BLOCK.has(c);
};

type Cell = [number, number];
function path(from: Cell, to: Cell): Cell[] | null {
  const key = (c: Cell) => c[1] * lv.w + c[0];
  const prev = new Map<number, number>([[key(from), -1]]);
  const q: Cell[] = [from];
  while (q.length) {
    const c = q.shift()!;
    if (c[0] === to[0] && c[1] === to[1]) {
      const out: Cell[] = [];
      for (let k = key(c); k !== -1; k = prev.get(k)!) out.unshift([k % lv.w, Math.floor(k / lv.w)]);
      return out.slice(1);
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const n: Cell = [c[0] + dx, c[1] + dy];
      if (!solid(n[0], n[1]) && !prev.has(key(n))) {
        prev.set(key(n), key(c));
        q.push(n);
      }
    }
  }
  return null;
}

function cellsOf(chars: string): Cell[] {
  const out: Cell[] = [];
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) if (chars.includes(at(x, y))) out.push([x, y]);
  return out;
}

const DOOR_ORDER = new Map(cellsOf("|GL").map(([x, y], i) => [`${x},${y}`, i]));
const doorOpen = (x: number, y: number) => num(`view.mWorld.mDOpen[${DOOR_ORDER.get(`${x},${y}`)}]`);
function inSight(x0: number, y0: number, x1: number, y1: number) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 32);
  for (let i = 1; i < n; i++) {
    const x = Math.floor(x0 + ((x1 - x0) * i) / n), y = Math.floor(y0 + ((y1 - y0) * i) / n);
    const c = at(x, y);
    if (solid(x, y) && !BLOCK.has(c)) return false;
    if ("|GL".includes(c) && doorOpen(x, y) < 0.6) return false;
  }
  return true;
}

type Supplies = { ammo: number; hp: number; steps: number };
const ON_THE_WAY: Supplies = { ammo: 6, hp: 70, steps: 12 };
const BEFORE_A_BIG_ROOM: Supplies = { ammo: 30, hp: 100, steps: Infinity };
type Goal = { name: string; cell: Cell; supplies?: Supplies; face?: number; push?: [Cell, Cell]; walkInto?: boolean };
const GOALS: Goal[] = [
  { name: "secret wall", cell: [11, 26], face: Math.PI, push: [[10, 26], [8, 26]] },
  { name: "sun disc", cell: [2, 28] },
  { name: "ankh key", cell: [3, 2] },
  { name: "scarab key", cell: [9, 7], supplies: BEFORE_A_BIG_ROOM },
  { name: "portal", cell: [30, 4], supplies: BEFORE_A_BIG_ROOM, face: 0, walkInto: true },
];

const prg = process.argv[2] ?? join(ROOT, "demos/duat/bin/Duat.prg");
const outDir = process.argv[3] ?? join(ROOT, "out/visuals/duat-play");
const diffPresses = Number(process.env.DUAT_DIFF_PRESSES ?? "0");
mkdirSync(outDir, { recursive: true });

const s = new Session(prg);
const frames: { px: Uint32Array; ms: number }[] = [];
let frameNo = 0;
let lastAt = 0;
const trace = process.env.DUAT_TRACE?.split("-").map(Number);
let nextTrace = trace ? trace[0]! * 1e6 : Infinity;
s.sim.onFrame = (start) => {
  if (trace && start >= nextTrace && start <= trace[1]! * 1e6) {
    nextTrace = start + 3e6;
    writeFileSync(join(outDir, `trace-${Math.round(start / 1e6)}.png`), s.sim.screenshot().toPNG());
  }
  if (frameNo++ % 3 !== 0) return;
  const shot = s.sim.screenshot();
  const half = new Uint32Array(233 * 233);
  for (let y = 0; y < 233; y++) for (let x = 0; x < 233; x++) half[y * 233 + x] = shot.px[y * 2 * shot.w + x * 2]!;
  if (frames.length) frames[frames.length - 1]!.ms = Math.max(20, (start - lastAt) / 1000);
  lastAt = start;
  frames.push({ px: half, ms: 60 });
};
s.start();

const num = (p: string) => Number(s.step(`inspect ${p}`));
const step = (cmd: string) => s.run(cmd).at(-1)?.output;
const log: string[] = [];
const note = (m: string) => {
  const line = `[${(s.sim.clock / 1e6).toFixed(1).padStart(6)} s] ${m}`;
  log.push(line);
  console.log(line);
};
const shot = (name: string) => {
  step(`shot ${join(outDir, name)}.png`);
  note(`shot ${name}.png`);
};

step("wait 6s");
for (let i = 0; i < diffPresses; i++) step("press down; wait 200ms");
step("press start; wait 400ms; press start; until view.mMode == 3 10s; wait 100ms");
shot("01-start");

type Enemy = { x: number; y: number; st: number; hp: number; kind: number };
function enemies(): Enemy[] {
  const txt = String(s.step("inspect view.mWorld.mEnemies 2"));
  return [...txt.matchAll(/Thing\{([^}]*)\}/g)].map((m) => {
    const f = Object.fromEntries(m[1]!.split(", ").map((kv) => kv.split("=") as [string, string]));
    return { x: Number(f.x), y: Number(f.y), st: Number(f.st), hp: Number(f.hp), kind: Number(f.kind) };
  });
}

const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const walking = () => num("view.mWorld.mWalkDir") > 0;
function setWalk(on: boolean) {
  if (walking() !== on) step("press up; wait 30ms");
}
function face(target: number) {
  const d = norm(target - Math.atan2(num("view.mWorld.mDy"), num("view.mWorld.mDx")));
  const taps = Math.round(d / num("view.mWorld.mTurnStep"));
  if (taps === 0) return;
  setWalk(false);
  for (let i = 0; i < Math.abs(taps) && mode() === 3; i++) step(`tap ${taps > 0 ? 406 : 60} 233; wait 20ms`);
  step(`wait ${Math.round(Math.abs(taps) * 120 + 40)}ms`);
}

let kills = 0;
function fight(): boolean {
  const px = num("view.mWorld.mPx"), py = num("view.mWorld.mPy");
  const swordOnly = num("view.mWorld.mAmmo") === 0;
  const foes = enemies()
    .filter((e) => e.st < 5)
    .map((e) => ({ ...e, d: Math.hypot(e.x - px, e.y - py) }))
    .filter((e) => e.d < (swordOnly ? 1.5 : e.st >= 2 ? 11 : 7) && inSight(px, py, e.x, e.y))
    .sort((a, b) => a.d - b.d);
  const foe = foes[0];
  if (!foe) return false;
  if (process.env.DUAT_DEBUG) note(`foe kind ${foe.kind} st ${foe.st} at ${foe.x.toFixed(2)},${foe.y.toFixed(2)} d ${foe.d.toFixed(2)}; me ${px.toFixed(2)},${py.toFixed(2)}`);
  setWalk(false);
  face(Math.atan2(foe.y - py, foe.x - px));
  const before = enemies().filter((e) => e.st >= 5).length;
  step("press start; wait 180ms");
  const after = enemies().filter((e) => e.st >= 5).length;
  if (after > before) {
    kills += after - before;
    note(`killed (${kills} total), hp ${num("view.mWorld.mHp")}, ammo ${num("view.mWorld.mAmmo")}`);
    if (kills === 1) shot("03-first-kill");
  }
  return true;
}

function mode() {
  return num("view.mMode");
}

function itemLive(c: Cell) {
  return /live=true/.test(String(s.step(`inspect view.mWorld.mItem[${c[1] * lv.w + c[0]}]`)));
}

const HEALTH = cellsOf("hHz");
const AMMO = cellsOf("o");

function detour(here: Cell, least: Supplies): Goal | null {
  const hp = num("view.mWorld.mHp"), ammo = num("view.mWorld.mAmmo");
  for (const [name, cells] of [["ammo", ammo < least.ammo ? AMMO : []], ["health", hp < least.hp ? HEALTH : []]] as const) {
    let best: { c: Cell; n: number } | null = null;
    for (const c of cells) {
      const p = path(here, c);
      if (!p || p.length > least.steps || (best && p.length >= best.n) || !itemLive(c)) continue;
      best = { c, n: p.length };
    }
    if (best) return { name, cell: best.c };
  }
  return null;
}

let shotFight = false;
function walkTo(goal: Goal): boolean {
  const main = goal;
  for (let tick = 0; tick < 900; tick++) {
    if (mode() !== 3) return false;
    if (fight()) {
      if (!shotFight && enemies().some((e) => e.st === 3)) {
        shotFight = true;
        shot("02-fight");
      }
      continue;
    }
    const px = num("view.mWorld.mPx"), py = num("view.mWorld.mPy");
    const here: Cell = [Math.floor(px), Math.floor(py)];
    const d = detour(here, main.supplies ?? ON_THE_WAY);
    if (d && d.cell.join() !== goal.cell.join()) note(`detour for ${d.name} at ${d.cell}`);
    goal = d ?? main;
    if (here[0] === goal.cell[0] && here[1] === goal.cell[1] && Math.hypot(px - goal.cell[0] - 0.5, py - goal.cell[1] - 0.5) < 0.3) return true;
    const p = path(here, goal.cell);
    if (!p) throw new Error(`no path from ${here} to ${goal.name}`);
    const next = p.length > 1 && Math.hypot(px - here[0] - 0.5, py - here[1] - 0.5) < 0.35 ? p[0]! : p.length ? p[0]! : goal.cell;
    const tx = next[0] + 0.5, ty = next[1] + 0.5;
    face(Math.atan2(ty - py, tx - px));
    const dist = Math.hypot(tx - px, ty - py);
    setWalk(true);
    step(`wait ${Math.round(Math.max(60, Math.min(400, (dist / 3) * 1000)))}ms`);
    const moved = Math.hypot(num("view.mWorld.mPx") - px, num("view.mWorld.mPy") - py);
    if (moved < 0.02) step("wait 400ms");
  }
  return false;
}

for (const g of GOALS) {
  note(`goal: ${g.name} ${g.cell}`);
  if (!walkTo(g)) break;
  if (g.face !== undefined) face(g.face);
  if (g.push) {
    setWalk(true);
    step("wait 300ms");
    setWalk(false);
    step("wait 2500ms");
    pushedFrom.set(`${g.push[0][0]},${g.push[0][1]}`, g.push[1]);
    pushedFrom.set(`${g.push[0][0] - 1},${g.push[0][1]}`, g.push[1]);
    shot("04-secret-open");
  }
  if (g.walkInto) {
    setWalk(true);
    step("wait 1s");
  }
  note(`reached ${g.name}: hp ${num("view.mWorld.mHp")}, ammo ${num("view.mWorld.mAmmo")}, keys ${num("view.mWorld.mKeys")}, weapon ${num("view.mWorld.mWeap")}`);
  if (g.name === "sun disc") shot("05-sun-disc");
  if (g.name === "ankh key") shot("06-ankh-key");
  if (g.name === "scarab key") shot("07-scarab-key");
}

const m = mode();
note(m === 6 ? "WON" : m === 5 ? "DIED" : `stopped in mode ${m}`);
step("wait 500ms");
shot("09-end");
const w = (p: string) => s.step(`inspect view.mWorld.${p}`);
const summary = {
  result: m === 6 ? "won" : m === 5 ? "died" : `mode ${m}`,
  watchSeconds: Math.round(s.sim.clock / 1e6),
  levelSeconds: Math.round(Number(w("mTime"))),
  kills: `${w("mKills")}/${w("mTotalKills")}`,
  secrets: `${w("mSecrets")}/${w("mTotalSecrets")}`,
  treasure: `${w("mTreasure")}/${w("mTotalTreasure")}`,
  score: Number(w("mScore")),
  hp: Number(w("mHp")),
  crash: s.sim.crash ? JSON.stringify(s.sim.crash) : null,
};
console.log(JSON.stringify(summary, null, 1));
writeFileSync(join(outDir, "log.txt"), log.join("\n") + "\n" + JSON.stringify(summary, null, 1) + "\n");
if (process.env.DUAT_RECORD) {
  writeFileSync(join(outDir, "playthrough.png"), encodeAPNG(233, 233, frames));
  console.log(`recording ${join(outDir, "playthrough.png")} (${frames.length} frames)`);
}
process.exit(m === 6 ? 0 : 1);
