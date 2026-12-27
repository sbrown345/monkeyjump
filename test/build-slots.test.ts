import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function worker(home: string, code: string) {
  const slots = join(import.meta.dir, "..", "src", "build", "slots.ts");
  return Bun.spawn([process.execPath, "-e", `
    import { mock } from "bun:test";
    import os from "node:os";
    import assert from "node:assert/strict";
    mock.module("node:os", () => ({ ...os, totalmem: () => 16 * 2 ** 30 }));
    const { acquireSlot, acquireSlotSync } = await import(${JSON.stringify(slots)});
    ${code}
  `], { cwd: home, env: { ...process.env, HOME: home, MJ_COMPILERS: undefined }, timeout: 5000, stderr: "inherit" });
}

test("a 16 GiB host admits two compilers and a synchronous request cannot block their release", async () => {
  const home = mkdtempSync(join(tmpdir(), "mj-slots-"));
  try {
    const child = worker(home, `
      const first = await acquireSlot();
      const second = acquireSlotSync();
      assert.throws(acquireSlotSync, /buildAsync/);
      let acquired = false;
      const pending = acquireSlot().then(release => { acquired = true; return release; });
      await Bun.sleep(150);
      assert.equal(acquired, false);
      const stop = new AbortController(), stopped = assert.rejects(acquireSlot(stop.signal), /stopped/);
      stop.abort();
      await stopped;
      first();
      const third = await pending;
      first();
      assert.throws(acquireSlotSync, /buildAsync/);
      second();
      third();
    `);
    expect(await child.exited).toBe(0);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("MJ_COMPILERS lets more compilers run at once, and a wrong value says so", async () => {
  const home = mkdtempSync(join(tmpdir(), "mj-slots-"));
  try {
    const child = worker(home, `
      process.env.MJ_COMPILERS = "3";
      const releases = [acquireSlotSync(), acquireSlotSync(), acquireSlotSync()];
      assert.throws(acquireSlotSync, /buildAsync/);
      for (const release of releases) release();
      process.env.MJ_COMPILERS = "lots";
      assert.throws(acquireSlotSync, /MJ_COMPILERS/);
    `);
    expect(await child.exited).toBe(0);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("a waiting compiler in another process can start after the holder crashes", async () => {
  const home = mkdtempSync(join(tmpdir(), "mj-slots-"));
  const holder = worker(home, `
    acquireSlotSync();
    acquireSlotSync();
    console.log("ready");
    setInterval(() => {}, 1000);
  `);
  try {
    expect((await holder.stdout.getReader().read()).done).toBe(false);
    const waiter = worker(home, `
      console.log("waiting");
      const release = acquireSlotSync();
      release();
    `);
    try {
      expect((await waiter.stdout.getReader().read()).done).toBe(false);
      await Bun.sleep(150);
      expect(waiter.exitCode).toBeNull();
      holder.kill("SIGKILL");
      await holder.exited;
      expect(holder.signalCode).toBe("SIGKILL");
      expect(await waiter.exited).toBe(0);
    } finally {
      waiter.kill();
      await waiter.exited;
    }
  } finally {
    holder.kill();
    await holder.exited;
    rmSync(home, { recursive: true, force: true });
  }
});

test("no test limits its own time, which would count its wait for a compiler slot (test/hung.ts has the limit)", () => {
  const limits = readdirSync(import.meta.dir).filter((file) => file.endsWith(".test.ts")).flatMap((file) => readFileSync(join(import.meta.dir, file), "utf8").split("\n")
    .flatMap((line, i) => (/^\s*(\}|test\(|before|after).*, \d[\d_]{3,}\);$|^setDefaultTimeout\(/.test(line) ? [`${file}:${i + 1}`] : [])));
  expect(limits).toEqual([]);
});
