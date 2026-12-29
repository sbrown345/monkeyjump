import { expect, test } from "bun:test";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { HUNG_WAIT_MS } from "./hung.ts";

const root = join(import.meta.dir, "..");
const cli = [process.execPath, join(root, "src/cli.ts"), "serve"];

test("serve rejects invalid ports and non-app folders", () => {
  for (const [args, message] of [
    [["--port", "65536"], "--port"],
    [["--port"], "--port"],
    [[], ".jungle"],
  ] as const) {
    const result = Bun.spawnSync([...cli, root, ...args]);
    expect(result.exitCode).toBe(1);
    expect(result.stderr.toString()).toContain(message);
  }
});

test("serve keeps the last good debug page until an edit builds again", async () => {
  const app = mkdtempSync(join(tmpdir(), "mj-serve-test-"));
  cpSync(join(root, "fixtures/basic"), app, { recursive: true, filter: (file) => !file.endsWith("/bin") });
  const builds = join(app, "..", `${basename(app)}-builds`), proc = Bun.spawn([...cli, app, "--port", "0", "--device", DEFAULT_DEVICE], { stdout: "pipe", stderr: "pipe", env: { ...process.env, MJ_BUILDS_DIR: builds } });
  try {
    const first = await proc.stdout.getReader().read();
    const url = new TextDecoder().decode(first.value).match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
    if (!url) throw new Error("mj serve did not print a loopback URL");
    type Status = { session: string; revision: number; building: boolean; error: string | null };
    async function waitFor(done: (status: Status) => boolean) {
      const deadline = Date.now() + HUNG_WAIT_MS;
      for (;;) {
        const status = await (await fetch(url + "status")).json() as Status;
        if (done(status)) return status;
        if (Date.now() > deadline) throw new Error(JSON.stringify(status));
        await Bun.sleep(100);
      }
    }
    expect((await fetch(url + "manifest.xml")).status).toBe(404);
    const initial = await waitFor((s) => !s.building);
    const { session } = initial;
    expect(session).toBeTruthy();
    expect(initial).toEqual({ session, revision: 1, building: false, error: null });
    const page = await (await fetch(url)).text();
    expect(page).toContain('id="mj-app"');
    expect(page).toContain(session);
    expect(page).toContain("/watch?token=");
    expect(page).toContain("connect-src 'self'");
    const source = join(app, "source/BasicApp.mc");
    const original = readFileSync(source, "utf8");
    writeFileSync(source, "invalid syntax");
    const failed = await waitFor((s) => !!s.error);
    expect(failed.revision).toBe(1);
    expect(failed.error).toContain("BasicApp.mc");
    expect(await (await fetch(url)).text() === page).toBe(true);
    writeFileSync(source, original);
    expect(await waitFor((s) => s.revision > 1)).toEqual({ session, revision: 2, building: false, error: null });
    writeFileSync(join(app, "web.json"), JSON.stringify({ title: "Fixed" }));
    await waitFor((s) => s.revision === 3);
    expect(await (await fetch(url)).text()).toContain("<title>Fixed</title>");
    const askFor = (name: string, token: string, headers = { Origin: new URL(url).origin }) => fetch(`${url}builds${name}?token=${token}`, { method: "POST", headers });
    const uuids = [...new Set(page.match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g))], [token] = await Promise.all(uuids.map(async (id) => ((await askFor("", id)).ok ? [id] : []))).then((ids) => ids.flat() as [string]);
    const kept = await (await askFor("", token)).json() as string[], [folder] = readdirSync(builds);
    expect(kept).toEqual(readdirSync(join(builds, folder!)).filter((name) => name.includes(".on-")));
    expect(kept).toHaveLength(1);
    expect(new Uint8Array(await (await askFor(`/${kept[0]}`, token)).arrayBuffer())).toEqual(new Uint8Array(readFileSync(join(builds, folder!, kept[0]!))));
    expect((await askFor(`/${kept[0]}`, "wrong")).status).toBe(403);
    expect((await askFor("", token, { Origin: "http://elsewhere.example" })).status).toBe(403);
    expect((await askFor("/..%2F..%2Fpasswd", token)).status).toBe(404);
    const strings = join(app, "resources/strings/strings.xml");
    writeFileSync(strings, readFileSync(strings, "utf8").replace("Basic", "Updated"));
    await waitFor((s) => s.revision === 4);
    writeFileSync(join(app, "bin/ignored.mc"), "output");
    await Bun.sleep(600);
    expect(await (await fetch(url + "status")).json()).toEqual({ session, revision: 4, building: false, error: null });
  } finally {
    proc.kill();
    await proc.exited;
    for (const dir of [app, builds]) rmSync(dir, { recursive: true, force: true });
  }
});
