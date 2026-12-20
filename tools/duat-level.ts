import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { encodePNG } from "../src/gfx/canvas.ts";

const ROOT = join(import.meta.dir, "..");
const LEVEL_SRC = join(ROOT, "demos/duat/source/Level.mc");

const WALLS: Record<string, number> = { "#": 0xb08a58, "=": 0xc8a46c, E: 0x2a4a8a, Y: 0xd8b040, "%": 0x8a1a10, B: 0xd8cca8, O: 0xfff060, N: 0x3a3a48 };
const PUSHWALLS: Record<string, string> = { S: "#", Q: "=", R: "%" };
const DOORS: Record<string, number> = { "|": 0, G: 1, L: 2 };
const BLOCKING = new Set(["t", "u", "c", "a"]);
const DECOR = new Set([...BLOCKING, "k", "v"]);
const ENEMIES: Record<string, string> = { j: "jackal", J: "jackal", m: "damned", M: "damned", F: "fiend" };
const TREASURE: Record<string, number> = { i: 100, g: 500, r: 2500 };
const ITEMS = new Set(["h", "H", "z", "o", "w", "y", "l", ...Object.keys(TREASURE)]);
const KEY_OF: Record<string, number> = { y: 1, l: 2 };

type Level = { rows: string[]; w: number; h: number };

export function readLevel(src = readFileSync(LEVEL_SRC, "utf8")): Level {
  const body = src.slice(src.indexOf("const LEVEL = ["));
  const rows = [...body.matchAll(/"([^"]*)"/g)].map((m) => m[1]!);
  return { rows, w: rows[0]?.length ?? 0, h: rows.length };
}

export function checkLevel(lv: Level) {
  const problems: string[] = [];
  const at = (x: number, y: number) => lv.rows[y]?.[x] ?? "#";
  const isWall = (c: string) => c in WALLS || c in PUSHWALLS;
  lv.rows.forEach((r, y) => {
    if (r.length !== lv.w) problems.push(`row ${y} is ${r.length} wide, not ${lv.w}`);
  });
  let start: [number, number] | null = null;
  const counts = { enemies: {} as Record<string, number>, treasure: 0, treasureScore: 0, secrets: 0, ammo: 0, health: 0, doors: 0 };
  for (let y = 0; y < lv.h; y++)
    for (let x = 0; x < lv.w; x++) {
      const c = at(x, y);
      const border = x === 0 || y === 0 || x === lv.w - 1 || y === lv.h - 1;
      if (border && !isWall(c)) problems.push(`border cell ${x},${y} is "${c}", not a wall`);
      if (c === "P") start = [x, y];
      else if (c in ENEMIES) counts.enemies[ENEMIES[c]!] = (counts.enemies[ENEMIES[c]!] ?? 0) + 1;
      else if (c in TREASURE) {
        counts.treasure++;
        counts.treasureScore += TREASURE[c]!;
      } else if (c in PUSHWALLS) counts.secrets++;
      else if (c === "o") counts.ammo++;
      else if (c === "h" || c === "H" || c === "z") counts.health++;
      else if (c in DOORS) {
        counts.doors++;
        const ns = isWall(at(x, y - 1)) && isWall(at(x, y + 1));
        const ew = isWall(at(x - 1, y)) && isWall(at(x + 1, y));
        if (ns === ew) problems.push(`door ${x},${y} needs walls on exactly one axis`);
      } else if (!(c in WALLS) && c !== "." && !DECOR.has(c) && !ITEMS.has(c)) problems.push(`unknown cell "${c}" at ${x},${y}`);
    }
  if (!start) problems.push("no player start P");

  const passable = (c: string, keys: number, secrets: boolean) => {
    if (c in DOORS) return DOORS[c] === 0 || (keys & DOORS[c]!) !== 0;
    if (c in PUSHWALLS) return secrets;
    return !isWall(c) && !BLOCKING.has(c);
  };
  const flood = (secrets: boolean) => {
    let keys = 0;
    for (;;) {
      const seen = new Set<number>();
      const q: [number, number][] = start ? [start] : [];
      while (q.length) {
        const [x, y] = q.pop()!;
        const k = y * lv.w + x;
        if (seen.has(k)) continue;
        seen.add(k);
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const)
          if (passable(at(nx, ny), keys, secrets)) q.push([nx, ny]);
      }
      let more = keys;
      for (const k of seen) more |= KEY_OF[at(k % lv.w, Math.floor(k / lv.w))] ?? 0;
      if (more === keys) return { seen, keys };
      keys = more;
    }
  };
  const plain = flood(false);
  const all = flood(true);
  const exitReachable = (seen: Set<number>) => {
    for (const k of seen) {
      const x = k % lv.w, y = Math.floor(k / lv.w);
      if ([at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].includes("O")) return true;
    }
    return false;
  };
  if (!exitReachable(plain.seen)) problems.push("the exit can't be reached without secrets");
  for (let y = 0; y < lv.h; y++)
    for (let x = 0; x < lv.w; x++) {
      const c = at(x, y);
      if ((c in ENEMIES || ITEMS.has(c)) && !all.seen.has(y * lv.w + x)) problems.push(`"${c}" at ${x},${y} can't be reached`);
      if (c in PUSHWALLS) {
        const opens = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => all.seen.has((y - dy!) * lv.w + (x - dx!)) && !isWall(at(x + dx!, y + dy!)) && !isWall(at(x + 2 * dx!, y + 2 * dy!)));
        if (!opens) problems.push(`secret ${x},${y} has no two free cells behind it to slide into`);
      }
    }
  return { problems, counts, start, reachable: all.seen.size, reachableWithoutSecrets: plain.seen.size };
}

export function renderLevel(lv: Level, cell = 12): Uint8Array {
  const w = lv.w * cell, h = lv.h * cell;
  const px = new Uint32Array(w * h).fill(0xff1a140e);
  const paint = (x: number, y: number, rgb: number, inset = 0) => {
    for (let yy = y * cell + inset; yy < (y + 1) * cell - inset; yy++)
      for (let xx = x * cell + inset; xx < (x + 1) * cell - inset; xx++) px[yy * w + xx] = (0xff000000 | rgb) >>> 0;
  };
  for (let y = 0; y < lv.h; y++)
    for (let x = 0; x < lv.w; x++) {
      const c = lv.rows[y]![x]!;
      if (c in WALLS) paint(x, y, WALLS[c]!);
      else if (c in PUSHWALLS) paint(x, y, 0x40e0e0);
      else if (c in DOORS) paint(x, y, [0x8a5a2a, 0xffd040, 0x3a6ae0][DOORS[c]!]!, 2);
      else if (c in ENEMIES) paint(x, y, 0xff3020, 3);
      else if (c in TREASURE) paint(x, y, 0xffe080, 4);
      else if (c in KEY_OF) paint(x, y, c === "y" ? 0xffd040 : 0x3a6ae0, 3);
      else if (ITEMS.has(c)) paint(x, y, 0x40d060, 4);
      else if (BLOCKING.has(c)) paint(x, y, 0x6a5a48, 3);
      else if (c === "P") paint(x, y, 0xffffff, 2);
    }
  return encodePNG(w, h, px, false);
}

if (import.meta.main) {
  const lv = readLevel();
  const r = checkLevel(lv);
  console.log(JSON.stringify({ size: `${lv.w}x${lv.h}`, ...r.counts, reachable: r.reachable, reachableWithoutSecrets: r.reachableWithoutSecrets }, null, 1));
  const png = process.argv[2];
  if (png) {
    mkdirSync(dirname(png), { recursive: true });
    writeFileSync(png, renderLevel(lv));
    console.log(`map ${png}`);
  }
  for (const p of r.problems) console.error(p);
  process.exit(r.problems.length ? 1 : 0);
}
