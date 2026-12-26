// Tests what has landed on origin/main, on a computer that has the Connect IQ SDK. GitHub's own runners can't have it,
// and a self-hosted runner on a public repo would also run code from strangers' pull requests: this only ever runs main.
//
//   bun tools/watch-main.ts push        type check and test main's newest commit, once per commit
//   bun tools/watch-main.ts night       verify every demo and fuzz against Garmin's simulator; report only what is new
//   bun tools/watch-main.ts install     run both from systemd user timers: push every 10 minutes, night at 03:00
//   bun tools/watch-main.ts uninstall   remove the timers
//   bun tools/watch-main.ts status      the last results
//
// It works in its own clone, ~/.monkeyjump/main, and keeps its results and logs in ~/.monkeyjump/main-results.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, homedir } from "node:os";
import { join } from "node:path";
import { signature, type Failure } from "../src/tools/verify-run.ts";

const HOME = join(homedir(), ".monkeyjump"), CLONE = join(HOME, "main"), RESULTS = join(HOME, "main-results");
const UNITS = join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "systemd", "user");
const SCHEDULE = { push: "OnCalendar=*:0/10", night: "OnCalendar=*-*-* 03:00:00" };
const ONE_RUN_AT_A_TIME = join(RESULTS, "lock");
const JOBS_PER_DEMO = 4, DEMOS_AT_ONCE = Math.max(1, Math.min(3, Math.floor(availableParallelism() / JOBS_PER_DEMO)));
const SECONDS_PER_DEMO = 120, FUZZ_ROUNDS = 10;

interface Outcome { commit: string; subject: string; at: string; ok: boolean; problems: string[]; log: string }

async function sh(command: string[], cwd: string, log?: string): Promise<{ ok: boolean; out: string }> {
  const p = Bun.spawn(command, { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, FORCE_COLOR: "0" } });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  if (log) writeFileSync(log, `$ ${command.join(" ")}\n${out}${err}\nexit ${code}\n`, { flag: "a" });
  return { ok: code === 0, out: out + err };
}

async function must(command: string[], cwd: string): Promise<string> {
  const { ok, out } = await sh(command, cwd);
  if (!ok) throw new Error(`${command.join(" ")} failed:\n${out.trim()}`);
  return out.trim();
}

async function newestMain(): Promise<{ commit: string; subject: string }> {
  mkdirSync(RESULTS, { recursive: true });
  if (!existsSync(join(CLONE, ".git"))) {
    const origin = await must(["git", "remote", "get-url", "origin"], join(import.meta.dir, ".."));
    await must(["git", "clone", "--branch", "main", origin, CLONE], HOME);
  }
  await must(["git", "fetch", "origin", "main"], CLONE);
  await must(["git", "checkout", "--detach", "--force", "origin/main"], CLONE);
  await must(["bun", "install", "--frozen-lockfile", "--ignore-scripts"], CLONE);
  const [commit, subject] = (await must(["git", "log", "-1", "--format=%H%n%s"], CLONE)).split("\n") as [string, string];
  return { commit, subject };
}

const resultFile = (kind: string) => join(RESULTS, `${kind}.json`);
const last = (kind: string): Outcome | null => (existsSync(resultFile(kind)) ? (JSON.parse(readFileSync(resultFile(kind), "utf8")) as Outcome) : null);

async function finish(kind: string, outcome: Outcome) {
  writeFileSync(resultFile(kind), JSON.stringify(outcome, null, 2) + "\n");
  console.log(describe(kind, outcome));
  if (!outcome.ok && Bun.which("notify-send")) await sh(["notify-send", "--app-name=monkeyjump", `monkeyjump ${kind}: ${outcome.problems.length} new`, outcome.problems.slice(0, 4).join("\n")], HOME);
}

const describe = (kind: string, o: Outcome) => [`${kind}: ${o.ok ? "ok" : "FAILED"} at ${o.commit.slice(0, 8)} "${o.subject}", ${o.at}`, ...o.problems.map((p) => `  ${p}`), `  log: ${o.log}`].join("\n");

async function push() {
  const { commit, subject } = await newestMain();
  if (last("push")?.commit === commit) return console.log(`${commit.slice(0, 8)} is already tested`);
  const log = join(RESULTS, `push-${commit.slice(0, 8)}.log`);
  rmSync(log, { force: true });
  const types = await sh(["bunx", "tsc", "--noEmit", "-p", "."], CLONE, log), tests = await sh(["bun", "run", "test"], CLONE, log);
  const failed = [...tests.out.matchAll(/^\(fail\) (.*?)(?: \[[\d.]+ms\])?$/gm)].map((m) => m[1]!);
  const problems = [...(types.ok ? [] : ["the type check fails"]), ...new Set(failed), ...(tests.ok || failed.length ? [] : ["the tests stopped without naming a failure"])];
  await finish("push", { commit, subject, at: new Date().toISOString(), ok: !problems.length, problems, log });
}

async function verifyDemo(demo: string, seed: number, log: string): Promise<string[]> {
  const dir = join("demos", demo), out = join(RESULTS, `verify-${demo}.json`);
  rmSync(out, { force: true });
  const { ok } = await sh(["bun", "src/cli.ts", "build", dir], CLONE, log);
  if (!ok) return [`${demo}: doesn't build`];
  const prg = readdirSync(join(CLONE, dir, "bin")).find((f) => f.endsWith(".prg"));
  if (!prg) return [`${demo}: its build left no PRG in bin`];
  await sh(["bun", "src/cli.ts", "verify", join(dir, "bin", prg), "--secs", String(SECONDS_PER_DEMO), "--jobs", String(JOBS_PER_DEMO), "--seed", String(seed), "--out", out], CLONE, log);
  if (!existsSync(out)) return [`${demo}: mj verify stopped without a report`];
  return (JSON.parse(readFileSync(out, "utf8")) as { findings: Failure[] }).findings.map((f) => `${demo}: ${signature(f)}`);
}

async function night() {
  const { commit, subject } = await newestMain();
  const seed = Math.floor(Date.now() / 86_400_000), log = join(RESULTS, `night-${seed}.log`), knownFile = join(RESULTS, "known.json");
  rmSync(log, { force: true });
  const demos = readdirSync(join(CLONE, "demos")).filter((d) => existsSync(join(CLONE, "demos", d, "monkey.jungle")));
  const found: string[] = [];
  await Promise.all(Array.from({ length: DEMOS_AT_ONCE }, async () => {
    for (let demo = demos.shift(); demo; demo = demos.shift()) found.push(...(await verifyDemo(demo, seed, log)));
  }));
  const fuzz = await sh(["bun", "src/cli.ts", "fuzz", "--seed", String(seed), "--rounds", String(FUZZ_ROUNDS)], CLONE, log);
  if (!fuzz.ok) found.push("fuzz: stopped with an error");
  found.push(...[...fuzz.out.matchAll(/^ {2}DIFF (.*)$/gm)].map((m) => `fuzz: ${m[1]}`));
  const known = new Set<string>(existsSync(knownFile) ? (JSON.parse(readFileSync(knownFile, "utf8")) as string[]) : []);
  const problems = found.filter((f) => !known.has(f));
  writeFileSync(knownFile, JSON.stringify([...new Set([...known, ...found])].sort(), null, 1) + "\n");
  await finish("night", { commit, subject, at: new Date().toISOString(), ok: !problems.length, problems, log });
}

async function install() {
  if (!Bun.which("systemctl")) throw new Error("this computer has no systemd: run `bun tools/watch-main.ts push` and `night` from its own scheduler instead");
  const flock = Bun.which("flock");
  if (!flock) throw new Error("install needs flock (util-linux), which keeps the two timers from using the clone at once");
  await newestMain();
  mkdirSync(UNITS, { recursive: true });
  for (const [kind, when] of Object.entries(SCHEDULE)) {
    writeFileSync(join(UNITS, `monkeyjump-${kind}.service`), `[Unit]\nDescription=monkeyjump: test main (${kind})\n\n[Service]\nType=oneshot\nWorkingDirectory=${CLONE}\nEnvironment=PATH=${process.env.PATH}\nExecStart=${flock} ${ONE_RUN_AT_A_TIME} ${process.execPath} tools/watch-main.ts ${kind}\nNice=19\nIOSchedulingClass=idle\nTimeoutStartSec=4h\n`);
    writeFileSync(join(UNITS, `monkeyjump-${kind}.timer`), `[Unit]\nDescription=monkeyjump: test main (${kind})\n\n[Timer]\n${when}\nPersistent=true\n\n[Install]\nWantedBy=timers.target\n`);
  }
  await must(["systemctl", "--user", "daemon-reload"], HOME);
  await must(["systemctl", "--user", "enable", "--now", ...Object.keys(SCHEDULE).map((k) => `monkeyjump-${k}.timer`)], HOME);
  console.log(`installed: main is tested within 10 minutes of a push, and verified and fuzzed at 03:00. Results: bun tools/watch-main.ts status`);
}

async function uninstall() {
  const timers = Object.keys(SCHEDULE).map((k) => `monkeyjump-${k}.timer`).filter((t) => existsSync(join(UNITS, t)));
  if (!timers.length) return console.log("the timers aren't installed");
  await must(["systemctl", "--user", "disable", "--now", ...timers], HOME);
  for (const kind of Object.keys(SCHEDULE)) for (const type of ["service", "timer"]) rmSync(join(UNITS, `monkeyjump-${kind}.${type}`), { force: true });
  await must(["systemctl", "--user", "daemon-reload"], HOME);
  console.log(`removed the timers; the clone and results stay in ${CLONE} and ${RESULTS}`);
}

function status() {
  for (const kind of Object.keys(SCHEDULE)) {
    const o = last(kind);
    console.log(o ? describe(kind, o) : `${kind}: no run yet`);
  }
}

const COMMANDS: Record<string, () => void | Promise<void>> = { push, night, install, uninstall, status };
const command = COMMANDS[process.argv[2] ?? ""];
if (!command) {
  console.error(`usage: bun tools/watch-main.ts ${Object.keys(COMMANDS).join("|")}`);
  process.exit(2);
}
await command();
