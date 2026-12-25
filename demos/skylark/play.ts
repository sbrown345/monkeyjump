// Flies the demo with real touches and buttons, several flights side by side, and fails if one goes wrong.
//   round     take-off, all ten gates and a landing, with the frame times and graphics memory
//   controls  the same moment with and without each press, and how the plane differs
//   drift     let go in a bank, a climb and a dive, then two minutes hands off
//   wrong     always left, and random presses: these must do worse
// bun demos/skylark/play.ts <prg> [round|controls|drift|wrong ...]
import { DEGREES, open, pilot, wrap } from "./state.ts";

const [prg, ...only] = process.argv.slice(2);
const LONGEST_S = 330, LOOK_MS = 150;
const MOMENTS = [100, 250, 500, 1000];
const PRESSES: Record<string, [number, number]> = { left: [-1, 0], right: [1, 0], climb: [0, 1], dive: [0, -1], "left and climb": [-1, 1] };
// What is held, and the heading before it, so that each flight goes on along the valley.
const LET_GO: Record<string, [number, number, number]> = { "a left bank": [-1, 0, 80], "a right bank": [1, 0, 34], "a climb": [0, 1, 57], "a dive": [0, -1, 57] };
const jobs: Record<string, string[]> = {
  round: ["round"],
  controls: ["none", ...Object.keys(PRESSES), "UP", "DOWN"].map((k) => `controls:${k}`),
  drift: Object.keys(LET_GO).map((k) => `drift:${k}`),
  wrong: ["wrong:left", "wrong:random"],
};
const percentile = (all: number[], p: number) => [...all].sort((a, b) => a - b)[Math.floor(p * (all.length - 1))]!;

function round() {
  const game = open(prg!), { session, sim, number, wait } = game, fly = pilot(game);
  const from = sim.frames.length;
  session.run("press enter");
  const slow: string[] = [];
  let seen = from, highest = 0, state = 0, landed = false;
  for (let t = 0; t < (LONGEST_S * 1000) / LOOK_MS; t++) {
    const f = fly();
    wait(LOOK_MS);
    highest = Math.max(highest, f.h);
    for (const frame of sim.frames.slice(seen)) if (frame.us > 95_000) slow.push(`${(frame.us / 1000).toFixed(0)}@${f.x.toFixed(0)},${f.y.toFixed(0)}`);
    seen = sim.frames.length;
    state = f.state;
    if (state === 2) break;
    if (state === 0 && number("view.course.next") === 10 && f.speed < 1) { landed = true; break; }
    if (process.env.TRACE && t % 10 === 0) console.log(t, number("view.course.next"), JSON.stringify(f, (_, v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v)));
  }
  const ms = sim.frames.slice(from).map((f) => f.us / 1000);
  if (sim.crash) throw new Error(sim.crash.detail);
  console.log(`round: ${number("view.course.taken")} of 10 gates, landing ${number("view.course.marks")} (${number("view.course.sink").toFixed(1)} m/s down, ${number("view.course.askew")} degrees off, ${number("view.course.aside")} m aside), highest ${highest.toFixed(0)} m, ${((sim.frames.length - from) / (ms.reduce((a, b) => a + b, 0) / 1000)).toFixed(1)} fps`);
  console.log(`  frame ms p50 ${percentile(ms, 0.5).toFixed(0)} p95 ${percentile(ms, 0.95).toFixed(0)} worst ${Math.max(...ms).toFixed(0)} over ${ms.length} frames, graphics memory up to ${(sim.graphicsPoolPeak / 1048576).toFixed(1)} MB; slowest at ${slow.slice(0, 12).join(" ")}`);
  if (!landed || number("view.course.taken") < 8) throw new Error(state === 2 ? "the round ended in a crash" : "the round didn't end in a landing after 8 gates or more");
}

// Cruising over the valley floor, then one press, held for a second.
function controls(which: string) {
  const { session, hold, wait, flight } = open(prg!);
  session.run("call view.put 700 1150 150 62");
  wait(2500);
  if (which === "UP" || which === "DOWN") session.run(`press ${which.toLowerCase()}`);
  else if (which !== "none") hold(...PRESSES[which]!);
  let at = 0;
  const rows = [...MOMENTS, 2000].map((ms) => {
    if (ms === 2000) hold(0, 0);
    wait(ms - at);
    at = ms;
    return flight();
  });
  console.log(`${which}\t${JSON.stringify(rows)}`);
}

function tell(lines: string[]) {
  const runs = Object.fromEntries(lines.map((l) => l.split("\t") as [string, string]).map(([k, v]) => [k, JSON.parse(v) as ReturnType<ReturnType<typeof open>["flight"]>[]]));
  const base = runs.none!;
  console.log("controls: the difference a press makes, held 1 s then let go for 1 s\npress           after     bank  heading  climb   metres  km/h");
  for (const [name, rows] of Object.entries(runs)) {
    if (name === "none") continue;
    rows.forEach((r, i) => {
      const b = base[i]!, moved = Math.hypot(r.x - b.x, r.y - b.y, r.h - b.h);
      const part = (v: number, wide: number, digits = 1) => v.toFixed(digits).padStart(wide);
      console.log(`${name.padEnd(15)} ${(i === MOMENTS.length ? "1 s after" : `${MOMENTS[i]} ms`).padEnd(9)}${part((r.bank - b.bank) * DEGREES, 5)}${part(wrap(r.heading - b.heading) * DEGREES, 8)}${part((r.climb - b.climb) * DEGREES, 8)}${part(moved, 8)}${part((r.speed - b.speed) * 3.6, 7)}`);
    });
  }
}

function drift(which: string) {
  const { session, hold, wait, flight } = open(prg!);
  const [right, up, heading] = LET_GO[which]!;
  session.run(`call view.put 420 940 260 ${heading}`);
  wait(1500);
  hold(right, up);
  wait(1500);
  const let_ = flight();
  hold(0, 0);
  wait(3000);
  const from = flight();
  let low = from.h, high = from.h, slow = from.speed, bank = 0, turned = 0, last = from, seconds = 0;
  // The land is 4 km across, about 80 s at a cruise, so the flight goes on from its start twice.
  for (let t = 0; t < 120; t++) {
    wait(1000);
    const f = flight();
    seconds++;
    turned += wrap(f.heading - last.heading);
    [low, high, slow, bank, last] = [Math.min(low, f.h), Math.max(high, f.h), Math.min(slow, f.speed), Math.max(bank, Math.abs(f.bank)), f];
    if (f.x > 3000 || f.y > 3000 || f.x < 500 || f.y < 500) session.run(`set view.flight.x ${f.x > 2000 ? 700 : 1700}.0; set view.flight.y ${f.y > 2000 ? 1050 : 1700}.0`);
  }
  console.log(`drift after ${which}: let go at bank ${(let_.bank * DEGREES).toFixed(0)}, climb ${(let_.climb * DEGREES).toFixed(0)}, heading ${(let_.heading * DEGREES).toFixed(1)}; 3 s later bank ${(from.bank * DEGREES).toFixed(1)}, climb ${(from.climb * DEGREES).toFixed(1)}, heading ${(from.heading * DEGREES).toFixed(1)}. Then ${seconds} s hands off: heading ${(turned * DEGREES).toFixed(1)}, height ${(last.h - from.h).toFixed(1)} (from ${(low - from.h).toFixed(1)} to ${(high - from.h).toFixed(1)}) m, speed ${((last.speed - from.speed) * 3.6).toFixed(0)} km/h (slowest ${(slow * 3.6).toFixed(0)}), widest bank ${(bank * DEGREES).toFixed(1)}`);
  if (Math.abs(turned * DEGREES) > 10 || high - low > 25 || last.state !== 1) throw new Error("the plane doesn't fly itself");
}

function wrong(which: string) {
  const { session, sim, number, hold, wait, flight } = open(prg!);
  session.run("press enter");
  let seed = 5, crashes = 0;
  const random = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let t = 0; t < 240; t++) {
    if (which === "left") hold(-1, 0);
    else {
      hold(Math.floor(random() * 3) - 1, Math.floor(random() * 3) - 1);
      if (random() < 0.1) session.run(`press ${random() < 0.5 ? "up" : "down"}`);
    }
    wait(500);
    if (flight().state === 2) {
      crashes++;
      hold(0, 0);
      wait(1200);
      session.run("press enter");
    }
  }
  if (sim.crash) throw new Error(sim.crash.detail);
  console.log(`${which === "left" ? "always left" : "random presses"} for 2 minutes: ${number("view.course.taken")} gates, ${crashes} crashes`);
}

if (only.length === 1 && only[0]!.includes(":") || only[0] === "round!") {
  const [job, which] = only[0]!.split(":") as [string, string];
  ({ "round!": round, controls: () => controls(which), drift: () => drift(which), wrong: () => wrong(which) })[job]!();
} else {
  const wanted = (only.length ? only : Object.keys(jobs)).flatMap((k) => jobs[k]!);
  const results = await Promise.all(wanted.map(async (job) => {
    const child = Bun.spawn(["bun", import.meta.path, prg!, job === "round" ? "round!" : job], { stderr: "inherit" });
    return { job, text: await new Response(child.stdout).text(), code: await child.exited };
  }));
  const table = results.filter((r) => r.job.startsWith("controls:"));
  for (const r of results) if (!table.includes(r)) console.log(r.text.trim());
  if (table.length) tell(table.map((r) => r.text.trim()));
  if (results.some((r) => r.code !== 0)) process.exit(1);
}
