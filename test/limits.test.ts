import { beforeAll, expect, test } from "bun:test";
import { buildAsync } from "../src/build/build.ts";
import { limitsReport, mjLimitsRun, mjWorkWithoutWatchdog, writeLimitsApp } from "../src/lab/limits.ts";
import { DEFAULT_DEVICE, loadProfile } from "../src/sim/profile.ts";

let prg = "", log = "", perPass = new Map<string, number>();
beforeAll(async () => {
  const built = await buildAsync(writeLimitsApp(), { release: true });
  if (!built.ok) throw new Error(built.raw);
  prg = built.prg;
  log = mjLimitsRun(prg, DEFAULT_DEVICE).log;
  perPass = mjWorkWithoutWatchdog(prg, DEFAULT_DEVICE).bytecodesPerPass;
}, 120_000);
const rowOf = (watch: string, name: string) => new RegExp(`^  ${name} +watch: (.*)`, "m").exec(limitsReport(watch, log, perPass))![1]!;

test("MJ Limits carries on after each watchdog trip, and its reader reads mj's own run back", () => {
  expect(rowOf(log, "held")).toMatch(/^refused at 46\.\d s, on again at 6[01]\.\d s, refused at 10[56]\.\d s/);
  expect(rowOf(log, "offAt50s")).toMatch(/^refused at 48\.\d s, off at 50\.\d s, on again at 50\.\d s$/);
  expect(rowOf(log, "plain")).toMatch(/^ran \d+ in \d+ ms, about 2[23]\dk bytecodes; closed the app at \d+, about 24\dk bytecodes/);
  for (const name of ["draw", "hash", "cipher", "join", "text"]) expect(rowOf(log, name)).toMatch(/^ran 4000 in \d+ ms, about (\d\d|1\d\d|20\d)k bytecodes; never closed the app/);
  for (const spec of ["080.3f", "080.3e", "080.3g"]) expect(log).toMatch(new RegExp(`^#L format ${spec} \\[.{80}\\]$`, "m"));
  const report = limitsReport(log, log, perPass);
  expect(log).toContain("#L exit then onStop\n");
  expect(report).not.toContain("gave up");
  expect(report).toContain("The run: opened 3 times. Everything finished");
  const lostUntilDone = `${log.slice(0, log.indexOf("#L work plain 12000 ok"))}${log.slice(log.lastIndexOf("#L launch"))}`;
  for (const name of ["plain"]) expect(rowOf(lostUntilDone, name)).toBe(rowOf(log, name));
});

test("the reader takes only the last run, and doesn't guess how an unfinished step ended", () => {
  const cut = log.slice(0, log.indexOf("#L work plain 12000 ok"));
  expect(rowOf(cut, "plain")).toMatch(/^ran 11000 .*; unfinished after 12000$/);
  const rerun = limitsReport(`${log}\n${cut}`, log, perPass);
  expect(rerun).toMatch(/The run: opened 2 times\. The short part finished\. .*'plain 12000'/);
  expect(rerun).toMatch(/held +watch: not run/);
  const other = log.replace(/#L work hash 2000 ok.*/, "#L work hash 2000 closed").replace(/#L work hash [34]000.*\n/g, "").replace("audio wav=0", "audio wav=7");
  expect(rowOf(other, "hash")).toMatch(/^ran 500 .*closed the app at 2000/);
  const refused = log.replace(/#L work draw 500 ok.*/g, "#L work draw 500 threw Out Of Memory").replace(/#L work draw [1234]000.*\n/g, "");
  expect(rowOf(refused, "draw")).toBe("work draw 500 threw Out Of Memory");
  expect(limitsReport(other, log, perPass)).toContain("watch: audio wav=7");
});

test("a stage that never gets anywhere is given up after a few launches, so the app always reaches the end", () => {
  const { watchdogCount } = loadProfile(DEFAULT_DEVICE);
  const stuck = mjLimitsRun(prg, DEFAULT_DEVICE, watchdogCount, { placeShortFirst: [10, 5, false, 3] }).log;
  expect(stuck).toContain("#L gave up on stage=10 step=5");
  expect(stuck).toEndWith("#L done");
  expect(rowOf(mjLimitsRun(prg, DEFAULT_DEVICE, watchdogCount, { placeShortFirst: [9, 0, false, 0] }).log, "plain")).toMatch(/^ran 1\d+ /);
}, 60_000);

test("the log of one opening says how it ended", () => {
  const first = log.slice(0, log.indexOf("#L launch", 10)), ended = (text: string) => limitsReport(text, log, perPass).split("\n")[0];
  expect(first).toContain("#L exit then onStop");
  expect(ended(first)).toContain("opened 1 time. The short part finished and the app closed itself");
  expect(ended(first.slice(0, first.indexOf("#L work hash 2000 ok")))).toContain("The short part didn't finish. The last thing logged is the start of 'hash 2000'");
  expect(ended(`${first.slice(0, first.indexOf("#L work hash 2000 try"))}#L onHide t=1\n#L onStop t=2`)).toContain("closed it early, without a crash");
  expect(ended(first.slice(0, first.indexOf("#L listen 2")))).toContain("still running");
});
