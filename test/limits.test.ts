import { beforeAll, expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { limitsReport, mjLimitsRun, mjWorkWithoutWatchdog, writeLimitsApp } from "../src/lab/limits.ts";
import { DEFAULT_DEVICE, loadProfile } from "../src/sim/profile.ts";
import { otherMeasuredWatches } from "./other-watches.ts";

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
  expect(report).toContain("The run: opened 3 times. The short part finished. It got to 'done'");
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
  const first = log.slice(0, log.indexOf("#L launch", 10)).replace(/ at=\d+/, " at=1000000000");
  const crash = (time: string, error: string) => ({ time, error, app: "MJ Limits", file: "MJLIMITS", at: "", firmware: "" });
  const ended = (text: string, ...crashes: ReturnType<typeof crash>[]) => limitsReport(text, log, perPass, crashes).split("\n")[0];
  const inHash = first.slice(0, first.indexOf("#L work hash 2000 ok"));
  expect(ended(first)).toContain("opened 1 time. The short part finished and the app closed itself");
  expect(ended(first.slice(0, first.indexOf("#L exit then")))).toContain("what ran after System.exit() isn't known");
  expect(ended(inHash, crash("2001-09-09T01:47:40Z", "Out Of Memory Error"))).toContain("It crashed during 'hash 2000': Out Of Memory Error");
  expect(ended(inHash, crash("2001-09-08T00:00:00Z", "Watchdog Tripped Error"))).toContain("The log stops during 'hash 2000', with no crash");
  expect(ended(`${first.slice(0, first.indexOf("#L work hash 2000 try"))}#L onHide t=1\n#L onStop t=2`)).toContain("closed it early, without a crash");
  expect(ended(first.slice(0, first.indexOf("#L listen 2")))).toContain("The log stops between steps");
  expect(ended(inHash.replace(/ at=\d+/, ""), crash("2001-09-09T01:47:40Z", "Out Of Memory Error"))).toContain("no start time to match a crash with");
  expect(ended("")).toContain("hasn't been opened");
});

test("results an earlier version or run left in Storage don't get into a new one", () => {
  const again = mjLimitsRun(prg, DEFAULT_DEVICE, undefined, { placeShortFirst: [11, 0, false, 0], closed0: "18500 closed", "closed-draw": "500 closed" }).log;
  expect(again).toStartWith("#L launch");
  expect(rowOf(again, "draw")).toMatch(/^ran 4000 .*never closed the app/);
  expect(limitsReport(again, log, perPass)).toContain("The short part finished. It got to 'done'");
  const quick = again.replace(/#L work draw 500 ok ms=\d+ passes=\d+/, "#L work draw 500 ok ms=500 passes=6000").replace(/#L work draw 2000 ok.*/, "#L work draw 2000 closed").replace(/#L work draw 4000.*\n/g, "");
  expect(rowOf(quick, "draw")).toMatch(/closed the app at 2000, about 2[12]\dk bytecodes$/);
}, 60_000);

test("joining and converting big byte arrays take the time they took on the watch", () => {
  const usPerPass = (name: string) => { const [, ms, passes] = new RegExp(`#L work ${name} 4000 ok ms=(\\d+) passes=(\\d+)`).exec(log)!; return (Number(ms) * 1000) / Number(passes); };
  const watch = { join: (4025 / 472) * 1000, text: (4032 / 880) * 1000, hash: (3541 / 8000) * 1000, cipher: (2532 / 8000) * 1000 };
  const knownGap: Record<string, number> = { join: 0.25, cipher: 0.25 };
  for (const [name, us] of Object.entries(watch)) expect(Math.abs(usPerPass(name) / us - 1)).toBeLessThan(knownGap[name] ?? 0.05);
});

test.each(otherMeasuredWatches())("MJ Limits builds for the %s and gets to its end there", async (device) => {
  const built = await buildAsync(writeLimitsApp(device), { device, release: true, out: join(tmpdir(), `mj-limits-${device}.prg`), tryDevice: true });
  if (!built.ok) throw new Error(built.raw);
  expect(mjLimitsRun(built.prg, device).log).toContain("#L done");
}, 120_000);
