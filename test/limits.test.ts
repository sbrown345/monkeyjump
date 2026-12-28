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
  expect(rowOf(log, "held")).toMatch(/^refused at 6\d\.\d s, on again at 6\d\.\d s, refused at 12\d\.\d s/);
  expect(rowOf(log, "offAt50s")).toMatch(/^off at 50\.\d s, never refused/);
  for (const name of ["plain", "hashThenPlain"]) expect(rowOf(log, name)).toMatch(/^ran \d+ in \d+ ms, about 2[23]\dk bytecodes; closed the app at \d+, about 24\dk bytecodes/);
  for (const name of ["draw", "hash", "cipher"]) expect(rowOf(log, name)).toMatch(/^ran 4000 .*never closed the app/);
  const report = limitsReport(log, log, perPass);
  expect(report).not.toContain("gave up");
  expect(report).not.toContain("didn't finish");
});

test("the reader takes only the last run, and doesn't guess how an unfinished step ended", () => {
  const cut = log.slice(0, log.indexOf("#L work plain 12000 ok"));
  expect(rowOf(cut, "plain")).toMatch(/^ran 11000 .*; unfinished after 12000$/);
  const rerun = limitsReport(`${log}\n${cut}`, log, perPass);
  expect(rerun).toContain("The run didn't finish");
  expect(rerun).toMatch(/hash +watch: not run/);
  const other = log.replace(/#L work hash 2000 ok.*/, "#L work hash 2000 closed").replace(/#L work hash [34]000.*\n/g, "").replace("audio wav=0", "audio wav=7");
  expect(rowOf(other, "hash")).toMatch(/^ran 1000 .*closed the app at 2000/);
  expect(limitsReport(other, log, perPass)).toContain("watch: audio wav=7");
});

test("a stage that never gets anywhere is given up after a few launches, so the app always reaches the end", () => {
  const { watchdogCount } = loadProfile(DEFAULT_DEVICE);
  const stuck = mjLimitsRun(prg, DEFAULT_DEVICE, watchdogCount, { place: [2, 5, false, 3] }).log;
  expect(stuck).toContain("#L gave up on stage=2 step=5");
  expect(stuck).toEndWith("#L done");
  expect(rowOf(mjLimitsRun(prg, DEFAULT_DEVICE, watchdogCount, { place: [3, 0, false, 0] }).log, "plain")).toMatch(/^ran 1\d+ /);
}, 60_000);
