import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { strict as assert } from "node:assert";
import { Session } from "../../src/session";
import { Recorder } from "../../src/sim/record";
import { decodePNG, Canvas } from "../../src/gfx/canvas";

const out = "out/visuals/atelier-astra";
const prg = "demos/atelier-astra/bin/release/AtelierAstra.prg";
const names = ["cathedral", "astrolabe", "pagoda"];
mkdirSync(out, { recursive: true });

async function mj(name: string, args: string[]) {
  const log = Bun.file(out + "/" + name + ".log");
  const cmd = ["bun", "src/cli.ts", ...args];
  writeFileSync(out + "/" + name + ".sh", cmd.map((a) => (a.includes(" ") ? '"' + a + '"' : a)).join(" ") + "\n");
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "inherit" });
  const report = await new Response(proc.stdout).text();
  const exit = await proc.exited;
  await Bun.write(log, report);
  console.log(
    name,
    exit,
    report
      .split("\n")
      .filter((l) => /fps |findings:|warning |recorded |watch time,|budget |error|false/.test(l))
      .join("\n"),
  );
  if (
    exit ||
    report.includes('"matched":false') ||
    report.includes("warning [hazard]") ||
    report.includes("stopped at --frames")
  )
    throw new Error(name + " failed");
  return report;
}

async function gesture() {
  const steps = [
    "frames 56",
    "tap 330 360",
    "swipe up",
    "frames 8",
    "press enter",
    "frames 35",
    "expect view.row == 24",
    "expect view.mood == 1",
    "expect view.angle == 16",
  ];
  const run = JSON.parse(await mj("gesture-release", ["perf", prg, steps.join("; "), "--budget", "50", "--json"]));
  if (run.warnings.length || run.crash || run.perf.findings.found.length || run.perf.frameMs.p95 > 50)
    throw new Error(JSON.stringify([run.warnings, run.perf.findings, run.perf.frameMs]));
  console.log(run.perf.frameMs);
}

async function orbits(trial: number) {
  for (const [id, name] of names.entries()) {
    const steps = ["frames 56", "expect view.row == 24"];
    if (id !== 0) steps.push(id === 1 ? "press down" : "swipe right", "frames 26");
    steps.push("expect view.world == " + id, "tap 330 360", "frames 22", "perf 22");
    for (const [j, angle] of [16, 32, 48, 0].entries()) {
      steps.push(
        "swipe up",
        "frames 7",
        "press enter",
        "frames 34",
        "expect view.mood == " + ((j + 1) % 3),
        "expect view.angle == " + angle,
        "expect view.row == 24",
        "perf 42",
        "tap " + ["265 358", "125 165", "120 335", "350 345"][j],
        "frames 25",
        "perf 25",
      );
    }
    steps.push("perf 500");
    const result = JSON.parse(
      await mj(name + "-orbit-" + trial, ["perf", prg, steps.join("; "), "--budget", "50", "--json"]),
    );
    if (result.warnings.length || result.crash) throw new Error(JSON.stringify(result.warnings));
    for (const step of result.steps) {
      if (!step.step.startsWith("perf ")) continue;
      const { frames, frameMs, fps, findings } = step.output;
      console.log(name, frames, frameMs.p50, frameMs.p95, frameMs.max, fps, result.status.watchMs);
      if (findings.found.length || frameMs.p95 > 50 || fps < 20) throw new Error(JSON.stringify(step.output));
    }
  }
}

function sheet() {
  const gap = 20,
    size = 466;
  const canvas = new Canvas(4 * (size + gap) + gap, 3 * (size + gap) + gap);
  canvas.px.fill(0xff080911);
  for (let i = 0; i < 12; i++) {
    const frame = decodePNG(readFileSync(out + "/stop" + i + ".png"));
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        if (Math.hypot(x - 232.5, y - 232.5) > 233) continue;
        const row = gap + Math.floor(i / 4) * (size + gap) + y,
          col = gap + (i % 4) * (size + gap) + x;
        canvas.px[row * canvas.w + col] = frame.get(x, y);
      }
  }
  writeFileSync(out + "/astra-cycles-sheet.png", canvas.toPNG());
}

async function walk() {
  const steps = ["frames 68", "wait 350ms"];
  function arrive(x: number, y: number) {
    steps.push("tap " + x + " " + y, "until view.walker.moving == false 8s", "wait 420ms");
  }
  arrive(360, 345);
  steps.push("tap 105 335", "wait 900ms");
  arrive(233, 430);
  steps.push("tap 130 360", "wait 640ms", "swipe up", "frames 45");
  arrive(225, 382);
  steps.push("swipe up", "frames 49", "press up", "frames 13");
  arrive(115, 150);
  arrive(355, 302);
  arrive(345, 150);
  steps.push("swipe left", "frames 36");
  arrive(347, 355);
  steps.push("swipe left", "frames 37");
  arrive(118, 352);
  arrive(235, 420);
  steps.push("wait 500ms");
  await mj("tap-walk", ["record", prg, out + "/astra-tap-walk.mp4", steps.join("; "),
    "--frames", "1500", "--fps", "60", "--from", "2280ms"]);
}

async function tour(record: boolean) {
  const steps = ["frames 56"];
  for (let i = 0; i < 3; i++) {
    if (i > 0) steps.push("press down", "frames 32");
    steps.push("expect view.world == " + i);
    for (const [column, tap] of ["355 345", "240 365", "120 165", "120 334"].entries()) {
      if (column) steps.push("swipe up", "frames 53");
      steps.push(
        "expect view.angle == " + column * 16,
        "expect view.row == 24",
        "tap " + tap,
        "until view.walker.moving == false 8s",
        "frames 5",
        "shot " + out + "/stop" + (i * 4 + column) + ".png",
      );
    }
  }
  steps.push("wait 1s");
  await mj(
    record ? "cycles-tour" : "contact",
    record
      ? [
          "record",
          prg,
          out + "/astra-cycles-tour.mp4",
          steps.join("; "),
          "--frames",
          "2500",
          "--fps",
          "60",
          "--from",
          "2200ms",
        ]
      : ["run", prg, steps.join("; ")],
  );
  sheet();
}

async function effects() {
  const steps = ["frames 68", "tap 325 360"];
  for (const [id, name] of names.entries()) {
    if (id) steps.push("press down", "frames 36");
    steps.push(
      "expect view.world == " + id,
      "expect view.rayRow == 6",
      "tap 345 343", "wait 2200ms",
      "shot " + out + "/" + name + "-sun.png",
      "press up",
      "frames 12",
      "expect view.sealRows == 8",
      "wait 1200ms",
      "swipe up",
      "frames 58",
      "expect view.angle == 16",
      "expect view.rayRow == 6",
      "press enter",
      "tap 125 330", "wait 1600ms",
      "shot " + out + "/" + name + "-rain.png",
      "wait 1200ms",
      "swipe up",
      "frames 58",
      "expect view.angle == 32",
      "expect view.sealRows == 8",
      "shot " + out + "/" + name + "-seal.png",
      "wait 1400ms",
      "press up",
      "frames 12",
      "expect view.sealRows == 0",
      "press enter",
      "wait 950ms",
      "swipe up",
      "frames 52",
      "expect view.angle == 48",
      "expect view.rayRow == 6",
      "tap 125 330", "wait 1600ms",
      "shot " + out + "/" + name + "-reverse.png",
      "press enter",
      "wait 800ms",
    );
  }
  await mj("effects", ["record", prg, out + "/astra-effects.mp4", steps.join("; "), "--frames", "2300", "--fps", "60", "--from", "2350ms"]);
}

async function transitions() {
  for (const [id, name] of names.entries()) {
    const steps = ["frames 68"];
    if (id) steps.push(id === 1 ? "press down" : "swipe right", "frames 36");
    steps.push(
      "expect view.world == " + id,
      "tap 328 351", "press enter", "frames 28", "press up", "frames 12",
      "expect view.sealRows == 8", "perf 12", "frames 60", "perf 60",
      "press up", "frames 3", "press up", "frames 9", "expect view.sealRows == 8",
      "swipe up", "frames 58", "expect view.rayRow == 6", "expect view.sealRows == 8", "perf 58",
      "press down", "frames 37", "expect view.sealRows == 0",
      "swipe right", "frames 41", "expect view.sealRows == 8", "perf 500",
    );
    const result = JSON.parse(await mj(name + "-seal", ["perf", prg, steps.join("; "), "--budget", "50", "--json"]));
    assert.deepEqual(result.warnings, []);
    assert(!result.crash);
    for (const step of result.steps) {
      if (!step.step.startsWith("perf ")) continue;
      const { frames, frameMs, fps, findings } = step.output;
      console.log(name, frames, frameMs.p50, frameMs.p95, frameMs.max, fps, result.status.watchMs);
      assert(findings.found.length === 0 && frameMs.p95 <= 50 && fps >= 20);
    }
  }
}

async function water() {
  const session = new Session(prg);
  session.start();
  session.run("frames 56");
  const reel = new Recorder(session.sim);
  let end = session.sim.clock;
  let mood = 0;
  for (const world of names.keys()) {
    if (world) session.run("press down; frames 26");
    for (const angle of [16, 32]) {
      const target = angle === 32 ? (world + 1) % 3 : 0;
      while (mood !== target) {
        session.run("press enter");
        mood = (mood + 1) % 3;
      }
      session.run(
        `swipe up; frames 43; expect view.row == 24; expect view.world == ${world}; expect view.angle == ${angle}; expect view.mood == ${mood}`,
      );
      const gap = session.sim.clock - end;
      for (const frame of reel.frames) frame.atUs += gap;
      reel.attach();
      session.run("wait 2700ms");
      reel.detach();
      end = session.sim.clock;
    }
  }
  assert(!session.sim.crash);
  assert.deepEqual(session.sim.warnings, []);
  assert(!reel.capped);
  const file = out + "/astra-water-ripple.mp4";
  const result = await reel.write(file, { fps: 60 });
  assert(result.files.includes(file));
  console.log(result);
}

if (process.argv[2] === "walk") await walk();
else if (process.argv[2] === "effects") await effects();
else if (process.argv[2] === "transitions") await transitions();
else if (process.argv[2] === "water") await water();
else if (process.argv[2] === "tour") await tour(true);
else if (process.argv[2] === "gesture") await gesture();
else if (process.argv[2] === "sheet") await tour(false);
else for (let i = 1; i <= Number(process.argv[2] ?? 1); i++) await orbits(i);
