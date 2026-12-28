import { expect, test } from "bun:test";
import { join } from "node:path";

const PYTHON = "/usr/bin/python3";
const canRun = process.platform === "linux" && !!Bun.which("dbus-daemon")
  && Bun.spawnSync(["/bin/sh", "-c", `${PYTHON} -c 'import dbus, gi'`], { stderr: "ignore" }).success;

async function* lines(from: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of from) {
    const whole = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = whole.pop()!;
    yield* whole;
  }
}

async function until(output: AsyncGenerator<string>, wanted: string) {
  for (let line = await output.next(); !line.done; line = await output.next()) if (line.value.includes(wanted)) return;
  throw new Error(`it ended before it said ${wanted}`);
}

test.skipIf(!canRun).each(["SIGINT", "SIGTERM", "SIGHUP", "its stdin closing"] as const)("the watch is let go on %s, so that it finds the next mj serve", async (end) => {
  const daemon = Bun.spawn(["dbus-daemon", "--session", "--nofork", "--print-address"], { stdout: "pipe" });
  const busLines = lines(daemon.stdout), address = (await busLines.next()).value as string;
  const env = { ...process.env, DBUS_SYSTEM_BUS_ADDRESS: address };
  const bluez = Bun.spawn([PYTHON, join(import.meta.dir, "fake-bluez.py")], { env, stdout: "pipe" }), said = lines(bluez.stdout);
  try {
    await until(said, "running");
    const helper = Bun.spawn([PYTHON, "-I", join(import.meta.dir, "../tools/controller.py"), "/no-fast-link"], { env, stdin: "pipe", stdout: "pipe" });
    await until(lines(helper.stdout), "packet");
    if (end === "its stdin closing") helper.stdin.end();
    else helper.kill(end);
    await until(said, "disconnected");
    expect(await helper.exited).toBe(0);
  } finally {
    bluez.kill();
    daemon.kill();
  }
});
