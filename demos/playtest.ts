// What the demos' playtest bots share: a player that only uses steps a person could take, and a run of many players at once.
import { join } from "node:path";
import { Session } from "../src/session.ts";
import { resolvePath } from "../src/sim/debug.ts";
import { valueToJson } from "../src/sim/sim.ts";

type Numeric = number | { $f: number };
const plain = (value: unknown) => (typeof value === "object" && value !== null && "$f" in value ? Number(value.$f) : value);

export type Player = ReturnType<typeof player>;

export function player(prg: string, folder: string, job: string, seed = 1) {
  const session = new Session(prg, { randomSeed: seed, logFile: false }).start();
  const steps: string[] = [];

  const raw = (path: string) => resolvePath(session.sim, path);
  const read = (path: string) => Number(plain(valueToJson(raw(path))));
  const numbers = (path: string) => (valueToJson(raw(path)) as Numeric[]).map((v) => Number(plain(v)));
  // The path of each thing in a list.
  const each = (path: string) => (raw(path) as unknown[]).map((_, i) => `${path}[${i}]`);

  function shot(name: string) {
    if (folder) session.run(`shot ${join(folder, `${job.replaceAll(",", "-")}-${name}.png`)}`);
  }

  function fail(why: string): never {
    shot("failed");
    console.error(`${job}: ${why}\n  its last steps: ${steps.slice(-12).join("; ")}\n  to repeat it: bun ${process.argv[1]} ${prg} ${folder || '""'} ${job}`);
    process.exit(1);
  }

  function step(text: string) {
    steps.push(text);
    try {
      session.run(text);
    } catch (e) {
      fail(String(e));
    }
    if (session.sim.crash) fail(JSON.stringify(session.sim.crash));
  }

  function expect(what: string, holds: boolean) {
    if (!holds) fail(`expected ${what}`);
  }

  // For what is wrong but leaves the rest worth playing. The run still fails in the end.
  function check(what: string, holds: boolean) {
    if (holds) return;
    console.error(`${job}: expected ${what}, after ${steps.slice(-3).join("; ")}`);
    process.exitCode = 1;
  }

  // Leaves out how often and how large, so that the same warning from two players reads the same.
  function warnings() {
    const said = session.sim.warnings.map((w) => `${w.kind}: ${w.text.split(/(?<=[a-z)])[.:] /)[0]!.replace(/^a \d+x\d+ /, "a ").replace(/ran \d+ times/, "ran many times").slice(0, 200)}`);
    for (const text of new Set(said)) console.log(`warning ${text}`);
  }

  return { session, step, raw, read, numbers, each, shot, fail, expect, check, warnings };
}

export function spread(ms: number[]) {
  const sorted = [...ms].sort((a, b) => a - b), part = (p: number) => (sorted[Math.floor(p * (sorted.length - 1))] ?? NaN).toFixed(0);
  return `frame ms p50 ${part(0.5)} p95 ${part(0.95)} max ${part(1)}`;
}

const AT_ONCE = 6;

// Runs this same script once for each job, a few at once, and prints what they say with each warning only once. Fails if any of them does.
export async function together(jobs: string[], prg: string, folder: string) {
  const runs = jobs.map((job) => ({ job, said: "", wrong: "", exit: 1 })), waiting = [...runs];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const run = Bun.spawn([process.execPath, process.argv[1]!, prg, folder, next.job], { stderr: "pipe" });
      [next.said, next.wrong, next.exit] = await Promise.all([new Response(run.stdout).text(), new Response(run.stderr).text(), run.exited]);
    }
  }));
  const warned = new Map<string, number>();
  for (const { said, wrong } of runs) {
    for (const line of said.split("\n").filter(Boolean)) {
      if (line.startsWith("warning ")) warned.set(line, (warned.get(line) ?? 0) + 1);
      else console.log(line);
    }
    process.stderr.write(wrong);
  }
  for (const [line, times] of warned) console.log(`${line} (${times} of ${runs.length} runs)`);
  const broken = runs.filter((r) => r.exit !== 0).map((r) => r.job);
  if (broken.length) {
    console.error(`FAILED: ${broken.join(" ")}`);
    process.exit(1);
  }
  return runs.map((r) => r.said);
}
