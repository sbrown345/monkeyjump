import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DIFF = join(import.meta.dir, "..", "src", "tools", "diff.ts");

test("waiters taking over a dead holder's Garmin lock run one at a time", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-lock-test-"));
  const lock = join(dir, "lock");
  const log = join(dir, "log");
  const dead = spawnSync("true").pid!;
  mkdirSync(lock);
  writeFileSync(join(lock, "pid"), String(dead));
  writeFileSync(log, "");
  const script = `import { appendFileSync } from "node:fs"; import { withGarmin } from ${JSON.stringify(DIFF)};
await withGarmin(async () => { appendFileSync(${JSON.stringify(log)}, "in\\n"); await Bun.sleep(150); appendFileSync(${JSON.stringify(log)}, "out\\n"); });`;
  const procs = Array.from({ length: 4 }, () => Bun.spawn(["bun", "-e", script], { env: { ...process.env, MJ_GARMIN_LOCK: lock }, stderr: "pipe" }));
  for (const p of procs) expect(await p.exited).toBe(0);
  expect(readFileSync(log, "utf8").trim().split("\n")).toEqual(Array(4).fill(["in", "out"]).flat());
}, 30_000);
