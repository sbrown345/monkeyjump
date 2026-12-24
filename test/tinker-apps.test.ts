import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { APPS } from "../demos/tinker/build.ts";
import { compile } from "../demos/tinker/companion/compile.ts";
import { Session } from "../src/session.ts";
import { sharedPrg } from "./fixtures.ts";

const FOLDER = join(import.meta.dir, "../demos/tinker/apps");
const files = APPS.flatMap(({ category, ids }) => ids.map((id) => `${category}/${id}`));
const sourceOf = (file: string) => readFileSync(join(FOLDER, `${file}.js`), "utf8");

const random = (seed: number) => (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const PRESSES = 120;

function play(file: string, seed: number): string | null {
  const { program, lines } = compile(sourceOf(file), file), next = random(seed), of = <X>(...xs: X[]) => xs[next(xs.length)]!;
  const session = new Session(sharedPrg("demos/tinker"), { logFile: false, phone: { routes: [] } }).start(), { sim } = session, { width, height, watchdogCount } = sim.profile;
  let stopped = "", closed = false;
  sim.onTransmit = (json) => {
    const m = JSON.parse(json) as { say: string; text: string; at: number; wrong: string | null };
    if (m.say === "stopped") stopped = `line ${lines[m.at]}: ${m.text}`;
    if (m.say === "installed" && m.wrong) stopped = m.wrong;
    if (m.say === "closed") closed = true;
  };
  session.run("wait 500ms");
  sim.sendFromPhone(JSON.stringify({ do: "install", app: program, open: true }));
  session.run("wait 1s");
  const did: string[] = [];
  for (let i = 0; i < PRESSES && !stopped && !sim.crash; i++) {
    const kind = next(20), at = (side: number) => Math.round(side * (0.12 + next(77) / 100));
    const step = kind < 11 ? `tap ${at(width)} ${at(height)}` : kind < 13 ? `swipe ${of("left", "up", "down")}` : kind < 18 ? `press ${of("up", "down", "enter")}` : kind < 19 ? "hold up" : "press back";
    did.push(step);
    session.run(`${step}; wait ${of(60, 200, 700, 3000)}ms`);
    if (closed && !stopped && !sim.crash) { closed = false; sim.sendFromPhone(JSON.stringify({ do: "open", id: program.id })); session.run("wait 500ms"); }
  }
  const most = sim.maxCb.ops / watchdogCount;
  if (!stopped && !sim.crash && most < 0.85) return null;
  return `${file}: ${stopped || (sim.crash ? `${sim.crash.kind}: ${sim.crash.detail}` : `a callback ran ${Math.round(most * 100)}% of what the watchdog allows`)} after ${did.slice(-5).join("; ")}`;
}

describe("the hundred apps", () => {
  test("there are 100, and each says what it is for", () => {
    const names = files.map((f) => compile(sourceOf(f), f).program.name);
    expect(files).toHaveLength(100);
    expect(new Set(names).size).toBe(100);
  });
  for (const { category, ids } of APPS) test(`${category} survive random presses`, () => { expect(ids.map((id, i) => play(`${category}/${id}`, i + 1)).filter(Boolean)).toEqual([]); }, 60_000);
});

// Runs a script as JavaScript, with the watch's functions replaced by plain ones, and gives what `wanted` names.
type Rules = Record<string, (...values: unknown[]) => unknown>;
function rules(file: string, wanted: string, today = 20_000, seed = 1): Rules {
  const next = random(seed), range = (n: number) => Array.from({ length: n }, (_, i) => i), nothing = () => null;
  const dayOf = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86_400_000;
  const shuffle = (a: unknown[]) => { for (let i = a.length - 1; i > 0; i--) { const j = next(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const known: Record<string, unknown> = {
    app: nothing, keep: (v: unknown) => v, keepToday: (v: unknown) => v, vibrate: nothing, beep: nothing, tone: nothing, toast: nothing, seed: nothing, setTimeout: nothing, setInterval: nothing, clearInterval: nothing, color: nothing,
    random: next, range, shuffle, copy: structuredClone, pick: (a: unknown[]) => a[next(a.length)], sum: (a: number[]) => a.reduce((x, y) => x + y, 0), count: (a: unknown[], v: unknown) => a.filter((x) => x === v).length,
    clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), today: () => today, seconds: () => today * 86_400, now: () => 0, dayOf,
    dateOf: (day: number) => { const d = new Date(day * 86_400_000); return { day: d.getUTCDate(), month: d.getUTCMonth() + 1, year: d.getUTCFullYear(), weekday: d.getUTCDay() }; },
    around: (i: number, columns: number, count: number) => [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dx, dy]) => ({ x: i % columns + dx!, to: i + dx! + dy! * columns })).filter(({ x, to }) => x >= 0 && x < columns && to >= 0 && to < count).map(({ to }) => to),
    W: 454, H: 454, ...Object.fromEntries(["RED", "ORANGE", "YELLOW", "GREEN", "TEAL", "BLUE", "PURPLE", "PINK", "WHITE", "BLACK", "GRAY", "DARK"].map((c) => [c, c])),
  };
  return new Function(...Object.keys(known), `${sourceOf(file)}\nreturn { ${wanted} };`)(...Object.values(known)) as Rules;
}

describe("the rules of the games", () => {
  test("every level of Boxes can be solved", () => {
    const { level } = rules("puzzles/boxes", "level: (n) => { my.level = n; load_(); return { count: LEVELS.length, width, cells, marks, at }; }");
    const { count } = level!(0) as { count: number };
    for (let n = 0; n < count; n++) {
      const { width, cells, marks, at } = level!(n) as { width: number; cells: number[]; marks: number[]; at: number };
      const seen = new Set<string>(), todo = [{ cells, at }];
      let solved = false;
      for (let here = todo.shift(); here && !solved; here = todo.shift()) for (const step of [-1, 1, -width, width]) {
        const to: number = here.at + step, beyond = to + step, next = [...here.cells];
        if (next[to] === 1 || (next[to] === 2 && next[beyond] !== 0)) continue;
        if (next[to] === 2) { next[to] = 0; next[beyond] = 2; }
        const key = `${next.join("")}${to}`;
        if (seen.has(key)) continue;
        seen.add(key);
        solved ||= marks.every((m) => next[m] === 2);
        todo.push({ cells: next, at: to });
      }
      expect({ level: n + 1, solved }).toEqual({ level: n + 1, solved: true });
    }
  });

  test("Lander can be landed, and Nim won from every start", () => {
    const { state, burn } = rules("games/lander", "burn, state: (s) => { if (s) [height, speed, fuel, ended] = s; return [height, speed, fuel, ended]; }");
    const seen = new Set<string>(), todo = [state!() as [number, number, number, string]];
    let landed = false;
    while (todo.length && !landed) {
      const here = todo.pop()!;
      for (const i of [0, 1, 2]) {
        state!([...here]);
        burn!(i);
        const next = state!() as [number, number, number, string], key = next.map((v) => (typeof v === "number" ? Math.round(v) : v)).join();
        if (next[3].startsWith("Landed")) landed = true;
        if (!next[3] && next[0] < 900 && !seen.has(key)) { seen.add(key); todo.push(next); }
      }
    }
    expect(landed).toBe(true);
    for (let seed = 1; seed < 40; seed++) {
      const nim = rules("games/nim", "take, left: () => sticks, wins: () => my.wins", 20_000, seed);
      while ((nim.left!() as number) > 0) nim.take!((((nim.left!() as number) - 1) % 4) || 1);
      expect(nim.wins!()).toBe(1);
    }
  });

  test("Sudoku and the puzzle of the day are made right", () => {
    for (let seed = 1; seed < 30; seed++) {
      const answer = rules("puzzles/sudoku", "answer: () => my.answer", 20_000, seed).answer!() as number[], groups = Array.from({ length: 6 }, (_, g) => [
        answer.filter((_, i) => Math.floor(i / 6) === g), answer.filter((_, i) => i % 6 === g), answer.filter((_, i) => Math.floor(i / 12) * 2 + Math.floor(i % 6 / 3) === g),
      ]).flat();
      for (const g of groups) expect([...g].sort()).toEqual([1, 2, 3, 4, 5, 6]);
      const path = rules("puzzles/daily", "path: () => path", 20_000 + seed, seed).path!() as number[];
      expect(new Set(path).size).toBe(16);
      for (let i = 1; i < 16; i++) expect(Math.abs(path[i]! % 4 - path[i - 1]! % 4) + Math.abs(Math.floor(path[i]! / 4) - Math.floor(path[i - 1]! / 4))).toBe(1);
    }
  });

  test("Poker rates hands, and Blackjack counts them", () => {
    const { rate } = rules("cards/poker", "rate: (cards) => { hand = cards; return PAYS[rate()][0]; }"), { worth } = rules("cards/blackjack", "worth");
    const card = (text: string) => "A23456789TJQK".indexOf(text[0]!) + 13 * "hdcs".indexOf(text[1]!), hand = (text: string) => text.split(" ").map(card);
    const hands = ["Ah Kh Qh Jh Th", "7h 7d 7c 7s 2h", "7h 7d 7c 2s 2h", "2h 9h 4h Jh Kh", "Ah 2d 3c 4s 5h", "7h 7d 7c 3s 2h", "7h 7d 3c 3s 2h", "Jh Jd 3c 4s 2h", "9h 9d 3c 4s 2h", "Kh Ad 2c 3s 4h"].map((h) => rate!(hand(h)));
    expect(hands).toEqual(["Straight flush", "Four of a kind", "Full house", "Flush", "Straight", "Three of a kind", "Two pairs", "Jacks or better", "Nothing", "Nothing"]);
    expect(["Ah Kh", "Ah Ad 9c", "Kh Qd 2c", "Ah 5d Tc"].map((h) => worth!(hand(h)))).toEqual([21, 21, 22, 16]);
  });

  test("Tennis scores a set, a tie-break and who serves", () => {
    const { point, match } = rules("sport/tennis", "point, match: () => my.match");
    const play = (who: number, points: number) => { for (let i = 0; i < points; i++) point!(who); };
    for (let i = 0; i < 6; i++) { play(0, 4); play(1, 4); }
    expect(match!()).toMatchObject({ games: [6, 6], serves: 0 });
    play(1, 6); play(0, 8);
    expect(match!()).toMatchObject({ games: [0, 0], sets: [[7, 6]], serves: 1 });
    play(0, 3); play(1, 4);
    expect(match!()).toMatchObject({ points: [3, 4], games: [0, 0] });
    play(0, 3);
    expect(match!()).toMatchObject({ points: [0, 0], games: [1, 0] });
  });

  test("Darts only suggests finishes that add up", () => {
    const { hint } = rules("sport/darts", "hint"), worth = (dart: string) => (dart === "Bull" ? 50 : Number(dart.slice(1)) * { S: 1, D: 2, T: 3 }[dart[0] as "S" | "D" | "T"]);
    for (let n = 2; n <= 170; n++) {
      const darts = (hint!(n) as string).split(" ").filter(Boolean);
      if (darts.length) expect({ n, sum: darts.reduce((s, d) => s + worth(d), 0), last: /^(D|Bull)/.test(darts.at(-1)!), legal: darts.every((d) => d === "Bull" || Number(d.slice(1)) <= 20) }).toEqual({ n, sum: n, last: true, legal: true });
    }
  });

  test("World's summer time agrees with the time zones' own", () => {
    const zones = { 1: "Europe/Paris", 2: "America/New_York" }, standard = { 1: 1, 2: -5 };
    for (const kind of [1, 2] as const) for (let day = Date.UTC(2026, 0, 1) / 86_400_000; day < Date.UTC(2028, 0, 1) / 86_400_000; day++) {
      const noon = new Date(day * 86_400_000 + 43_200_000), hour = Number(new Intl.DateTimeFormat("en", { timeZone: zones[kind], hour: "numeric", hourCycle: "h23" }).format(noon));
      expect({ day: noon.toISOString(), summer: rules("time/world", "summer", day).summer!(kind) }).toEqual({ day: noon.toISOString(), summer: hour === 12 + standard[kind] + 1 });
    }
  });

  test("Moon knows full moons, and Code counts places and colours", () => {
    for (const [y, m, d] of [[2024, 1, 25], [2025, 9, 7], [2026, 8, 28]] as const) expect(Math.abs((rules("time/moon", "age", Date.UTC(y, m - 1, d) / 86_400_000).age!(0) as number) - 29.53 / 2)).toBeLessThan(1.2);
    const { tryOut } = rules("puzzles/code", "tryOut: (code, ...cells) => { secret = code; tries = []; for (const c of cells) add(c); return [tries[0].right, tries[0].near]; }");
    expect([tryOut!([0, 0, 1, 2], 0, 1, 0, 3), tryOut!([1, 2, 3, 4], 4, 3, 2, 1), tryOut!([5, 5, 5, 5], 5, 5, 0, 0)]).toEqual([[1, 2], [0, 4], [2, 0]]);
  });
});
