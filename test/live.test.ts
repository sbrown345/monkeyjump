import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bridge } from "../src/web/bridge.ts";
import { type LiveRequest, tokenPath } from "../src/web/live.ts";

const Client = WebSocket as typeof WebSocket & (new (url: string, options: Bun.WebSocketOptions) => WebSocket);

function setup(timeout?: number) {
  const { server, browserToken, cleanup, isShot } = bridge(0, () => "", {}, timeout);
  const url = server.url.origin, port = String(server.port);
  function connect(session = "", origin = url, token: string = browserToken) {
    const socket = new Client(`${url.replace("http:", "ws:")}/watch?token=${token}&session=${session}`, { headers: { Origin: origin } });
    return new Promise<{ socket: WebSocket; session: string; shortId: string }>((resolve, reject) => {
      socket.onmessage = ({ data }) => resolve({ socket, ...JSON.parse(String(data)) });
      socket.onerror = () => reject(new Error("rejected"));
    });
  }
  async function cli(...args: string[]) {
    const proc = Bun.spawn([process.execPath, join(import.meta.dir, "../src/cli.ts"), "live", "--port", port, ...args], { stdout: "pipe", stderr: "pipe" });
    return { out: await new Response(proc.stdout).text(), err: await new Response(proc.stderr).text(), code: await proc.exited };
  }
  return { url, port, cli, connect, isShot, stop() { cleanup(); server.stop(true); } };
}

test("live accepts only the local CLI and same-origin watch with separate credentials", async () => {
  const { url, port, cli, connect, stop } = setup();
  try {
    const path = tokenPath(Number(port));
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect((await fetch(url + "/live", { method: "POST" })).status).toBe(403);
    expect((await fetch(url, { headers: { Host: "elsewhere.test" } })).status).toBe(403);
    const headers = { Authorization: "Bearer " + readFileSync(path, "utf8"), Origin: url };
    expect((await fetch(url + "/live", { method: "POST", headers })).status).toBe(403);
    await expect(connect("", "https://elsewhere.test")).rejects.toThrow("rejected");
    await expect(connect("", url, "wrong")).rejects.toThrow("rejected");
    expect((await cli("status")).err).toContain("Open the mj serve URL");
    expect((await cli("inspect view.run()")).err).toContain("reads values only");
    expect((await cli("eval alert(1)")).code).toBe(1);
    expect((await cli("wait -1s")).code).toBe(1);
  } finally { stop(); }
  expect((await cli("status")).err).toContain("No mj serve");
});

test("live binds a whole script to one tab and keeps screenshot paths local", async () => {
  const { cli, connect, isShot, stop } = setup();
  const dir = mkdtempSync(join(tmpdir(), "mj-live-"));
  try {
    const first = await connect(), path = join(dir, "private name.png");
    const requests: LiveRequest[] = [];
    first.socket.onmessage = ({ data }) => {
      const request: LiveRequest = JSON.parse(String(data));
      requests.push(request);
      first.socket.send(JSON.stringify({ id: "stale", results: [] }));
      first.socket.send(JSON.stringify({ id: request.id, results: request.steps.map((s) => s.tool === "shot" ? "data:image/png;base64,iVBORw0KGgo=" : { frame: 12 }) }));
    };
    const result = await cli(`press up; wait 300ms; shot ${path}`);
    expect(result.code, result.err).toBe(0);
    expect(JSON.stringify(requests)).not.toContain("private name");
    expect(requests[0]?.steps).toEqual([{ tool: "press_button", button: "up", holdMs: 100, thenMs: 50 }, { tool: "wait", ms: 300 }, { tool: "shot" }]);
    expect(readFileSync(path).toString("hex")).toBe("89504e470d0a1a0a");
    expect(isShot(realpathSync(path))).toBe(true);
    const second = await connect(first.session);
    expect(second.session).not.toBe(first.session);
    expect(JSON.parse((await cli("sessions")).out).sessions).toHaveLength(2);
    expect((await cli("press", "up")).err).toContain("--session");
    expect((await cli("--session", first.session, "hold enter 2s; tap 4 5; pause; step; inspect; restart; resume")).code).toBe(0);
    expect(requests[1]?.steps.map((s) => s.tool)).toEqual(["press_button", "touch_screen", "pause", "step", "inspect", "restart", "hand_back"]);
    expect(requests[1]?.steps[0]).toMatchObject({ holdMs: 2000 });
    const got = Promise.withResolvers<LiveRequest>();
    second.socket.onmessage = ({ data }) => got.resolve(JSON.parse(String(data)));
    const pending = cli("--session", second.session, "pause");
    const request = await got.promise;
    first.socket.send(JSON.stringify({ id: request.id, results: [] }));
    expect((await cli("--session", second.session, "resume")).err).toContain("busy");
    second.socket.close();
    expect((await pending).err).toContain("disconnected");
    expect((await cli("--session", second.session, "status")).code).toBe(1);
    expect((await connect(second.session)).session).toBe(second.session);
  } finally { stop(); rmSync(dir, { recursive: true, force: true }); }
});

test("live drops an unresponsive tab at the deadline", async () => {
  const { cli, connect, stop } = setup(80);
  try {
    await connect();
    expect((await cli("status")).err).toContain("timed out");
    expect(JSON.parse((await cli("sessions")).out).sessions).toEqual([]);
  } finally { stop(); }
});

test("live reserves unique short IDs and selects only a known, sole visible watch", async () => {
  const { cli, connect, stop } = setup();
  try {
    const first = await connect("abcd0123-1111-4111-8111-111111111111");
    const second = await connect("abcd0123-2222-4222-8222-222222222222");
    expect(first.shortId).toBe("abcd0123");
    expect(second.shortId).toMatch(/^[a-f0-9]{8}$/);
    expect(second.shortId).not.toBe(first.shortId);
    const received: string[] = [];
    for (const { socket, session } of [first, second]) {
      socket.onmessage = ({ data }) => {
        received.push(session);
        socket.send(JSON.stringify({ id: JSON.parse(String(data)).id, results: [] }));
      };
    }
    const select = (id: string) => cli("--session", id, "status");
    first.socket.send(JSON.stringify({ visible: true, title: "Jump", watch: "Round" }));
    expect((await select("visible")).code).toBe(1);
    const report = (visible: boolean) => second.socket.send(JSON.stringify({ visible, title: "Run", watch: "Square" }));
    report(true);
    const hint = "Multiple watches report being visible. Embedded browsers such as T3 Code can keep background tabs visible. Copy the session ID from mj DevTools on the intended watch and use --session ID.";
    for (const result of [await cli("status"), await select("visible")]) {
      expect(result.code).toBe(1);
      expect(result.err).toContain(hint);
    }
    report(false);
    const list = JSON.parse((await cli("sessions")).out).sessions;
    expect(list[0]).toEqual({ session: first.session, shortId: first.shortId, title: "Jump", watch: "Round", visible: true, busy: false });
    const error = (await cli("status")).err;
    expect(error).not.toContain(hint);
    for (const tab of list) {
      expect(error).toContain("--session " + tab.shortId);
      expect(error).toContain(tab.title);
      expect(error).toContain(tab.watch);
    }
    expect((await select("abcd")).code).toBe(1);
    expect(received).toEqual([]);
    expect(JSON.parse((await select("visible")).out).session).toBe(first.session);
    expect(JSON.parse((await select(second.shortId)).out).session).toBe(second.session);
    first.socket.send(JSON.stringify({ visible: false }));
    expect((await select("visible")).code).toBe(1);
    report(true);
    expect(JSON.parse((await select("visible")).out).session).toBe(second.session);
    expect(received).toEqual([first.session, second.session, second.session]);
  } finally { stop(); }
});
