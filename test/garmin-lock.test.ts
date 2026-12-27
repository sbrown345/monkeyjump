import { afterAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DIFF = join(import.meta.dir, "..", "src", "tools", "diff.ts");

const OLDER_MJ_LOCK_AGE_S = 60;

const dirs: string[] = [];
afterAll(() => { for (const dir of dirs) rmSync(dir, { recursive: true, force: true }); });

function setUp() {
  const dir = mkdtempSync(join(tmpdir(), "mj-lock-test-"));
  dirs.push(dir);
  const lock = join(dir, "lock"), log = join(dir, "log");
  writeFileSync(log, "");
  const heldBy = (pid: number, ageS = 0) => {
    mkdirSync(lock);
    writeFileSync(join(lock, "pid"), String(pid));
    const at = Date.now() / 1000 - ageS;
    for (const f of [join(lock, "pid"), lock]) utimesSync(f, at, at);
  };
  const user = (holdMs = 150) => Bun.spawn(["bun", "-e", `import { appendFileSync } from "node:fs"; import { withGarmin } from ${JSON.stringify(DIFF)};
await withGarmin(async () => { appendFileSync(${JSON.stringify(log)}, "in\\n"); await Bun.sleep(${holdMs}); appendFileSync(${JSON.stringify(log)}, "out\\n"); });`], { env: { ...process.env, MJ_GARMIN_LOCK: lock }, stderr: "pipe" });
  const said = () => readFileSync(log, "utf8").trim().split("\n").filter(Boolean);
  const until = async (n: number) => { while (said().length < n) await Bun.sleep(20); };
  return { lock, heldBy, user, said, until };
}
type User = ReturnType<ReturnType<typeof setUp>["user"]>;

async function finishes(user: User) {
  const code = await Promise.race([user.exited, Bun.sleep(8000).then(() => "still waiting")]);
  user.kill();
  return code;
}

const deadPid = () => spawnSync("true").pid!;

test("waiters taking over a dead holder's Garmin lock run one at a time", async () => {
  const { heldBy, user, said } = setUp();
  heldBy(deadPid());
  const users = Array.from({ length: 4 }, () => user());
  for (const u of users) expect(await u.exited).toBe(0);
  expect(said()).toEqual(Array(4).fill(["in", "out"]).flat());
}, 30_000);

test("a Garmin lock whose holder is gone never blocks the next run", async () => {
  const midTakeover = setUp(), reused = setUp(), killed = setUp();
  const dead = deadPid();
  midTakeover.heldBy(dead);
  mkdirSync(join(midTakeover.lock, `takeover-${dead}`));

  const stranger = Bun.spawn(["sleep", "30"]);
  reused.heldBy(stranger.pid, OLDER_MJ_LOCK_AGE_S);

  const holder = killed.user(30_000);
  await killed.until(1);
  holder.kill("SIGKILL");
  await holder.exited;
  try {
    expect(await Promise.all([midTakeover, reused, killed].map(({ user }) => finishes(user())))).toEqual([0, 0, 0]);
  } finally {
    stranger.kill();
  }
}, 30_000);

test("a run waits for an older mj that holds only the lock's directory", async () => {
  const { lock, heldBy, user, said } = setUp();
  const older = Bun.spawn(["sleep", "30"]);
  await Bun.sleep(1100);
  heldBy(older.pid);
  const waiting = user(0);
  try {
    await Bun.sleep(1500);
    expect(said()).toEqual([]);
    rmSync(lock, { recursive: true });
    expect(await finishes(waiting)).toBe(0);
  } finally {
    waiting.kill();
    older.kill();
  }
}, 30_000);
