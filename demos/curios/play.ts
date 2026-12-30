// Twelve players look at a curio each: they get there with the buttons, do what START and a tap do, stay long enough for it to come round, and are covered. A thirteenth hurries through them all.
// bun demos/curios/play.ts [prg] [folder for screenshots]
import { join } from "node:path";
import { player, spread, together } from "../playtest.ts";

const [prg = join(import.meta.dir, "bin/Curios.prg"), folder = "", only] = process.argv.slice(2);
const STAYS_S = 20;

// The field that START changes, and what a tap changes where it does something else.
const CURIOS = [
  { name: "Lantern & sonar", start: "mLantern" },
  { name: "Palette depth", start: "mShow" },
  { name: "Sideways rays", start: "mLoop", endsAt: 0 },
  { name: "Turning tower", start: "mWay" },
  { name: "Rolling log", start: "mDark" },
  { name: "Ridge cards", start: "mRoll", endsAt: 0 },
  { name: "Tiny planet", start: "mUp", endsAt: 0 },
  { name: "Toy city", start: "mDark" },
  { name: "Doorway postcards", start: "mHall" },
  { name: "Night drive", start: "mWet", tap: "mWant" },
  { name: "Floor that remembers", start: "mFloor", tap: "mX" },
  { name: "Focus pull", start: "mGoal" },
] as { name: string; start: string; tap?: string; endsAt?: number }[];

if (only === undefined) {
  await together([...CURIOS.keys(), "hurry"].map(String), prg, folder);
  process.exit();
}

const { session: s, step, raw, read, numbers, shot, expect, check, warnings } = player(prg, folder, only);
const shown = () => read("view.mAt");
const loaded = () => raw("view.mCurio") !== null;

// Returns the seconds that one press took to load the next curio.
function press(way: "up" | "down", wanted: number) {
  const from = s.sim.clock;
  step(`press ${way}; until view.mCurio != null 8s`);
  expect(`curio ${wanted}`, shown() === wanted);
  return (s.sim.clock - from) / 1e6;
}

// With whichever button is nearer, and without waiting for those on the way.
function goTo(n: number) {
  const many = CURIOS.length, up = (many - n) % many, way = n > 0 && n <= many / 2 ? "down" : "up";
  for (let i = 1; i < (way === "down" ? n : up || many); i++) step(`press ${way}`);
  step("until view.mCurio != null 8s");
  return press(way, n);
}

if (only === "hurry") {
  step("until view.mCurio != null 8s");
  for (let i = 1; i <= CURIOS.length; i++) {
    step("press down; press start; tap 120 233; until view.mCurio != null 8s; press start; tap 340 233; wait 200ms");
    expect(`curio ${i % CURIOS.length}`, shown() === i % CURIOS.length);
  }
  step("press up; until view.mCurio != null 8s");
  expect("UP on the first to lead to the last", shown() === CURIOS.length - 1);
  step("press up; wait 50ms; suspend 5s; until view.mCurio != null 8s");
  expect("the one before after being covered while it loads", shown() === CURIOS.length - 2);
  for (let i = 0; i < 40; i++) step(i % 3 ? "press down 30ms" : "press up 30ms");
  step("until view.mCurio != null 8s; press back; wait 500ms");
  expect("BACK to leave", s.sim.exited);
  console.log("hurry: went round all twelve, and BACK left");
} else {
  const n = Number(only), { name, start, tap, endsAt } = CURIOS[n]!;
  const seconds = goTo(n);
  step("wait 1s");
  shot("before");

  // Something that START sets off must come to its end too. The rest stays as it was left.
  const does = (input: string, field: string) => {
    // Sparks come by themselves too, but not where the finger was.
    const value = () => (field === "mFloor" ? raw("view.mCurio.mFloor") : field === "mX" ? numbers("view.mCurio.mX").includes(120) : read(`view.mCurio.${field}`));
    const was = value();
    step(`${input}; wait 200ms`);
    check(`${input} to change ${field} in ${name}`, value() !== was);
  };
  const ends = () => { if (endsAt !== undefined) step(`until view.mCurio.${start} <= ${endsAt} 15s`); };

  does("press start", start);
  step("wait 300ms");
  shot("started");
  ends();
  const firstFrame = s.sim.frames.at(-1)!.n, from = s.sim.clock;
  step(`wait ${STAYS_S}s`);
  const drawn = s.sim.frames.filter((f) => f.n > firstFrame), ms = drawn.map((f) => f.us / 1000);
  const fps = drawn.length / ((s.sim.clock - from) / 1e6);
  does(tap ? "tap 120 233" : "tap 233 233", tap ?? start);
  ends();
  for (let i = 0; i < 12; i++) step(`${i % 2 ? "press start" : `tap ${90 + i * 26} ${380 - i * 20}`}; wait 130ms`);
  shot("busy");
  step("suspend 5s; wait 500ms");
  expect(`${name} to still be there after being covered`, shown() === n && loaded());
  ends();
  does("press start", start);
  console.log(`${String(n).padStart(2)} ${name}: loaded in ${seconds.toFixed(1)} s, ${fps.toFixed(0)} fps, ${spread(ms)}`);
}
warnings();
