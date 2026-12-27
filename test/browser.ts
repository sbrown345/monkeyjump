import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findBrowser } from "../tools/find-browser.ts";

const WAIT_MS = 20_000;
const EVERY_MS = 50;

export const BROWSER = findBrowser();

interface Reply { id?: number; sessionId?: string; method?: string; params?: Record<string, unknown>; result?: unknown; error?: { message: string } }
interface Evaluated { result: { value: unknown }; exceptionDetails?: { text: string; exception?: { description?: string } } }

export type Tab = Awaited<ReturnType<Awaited<ReturnType<typeof openBrowser>>["tab"]>>;

// A real browser, for what only the page itself does. Each tab is a visitor of its own, with its own saved data.
export async function openBrowser() {
  const home = mkdtempSync(join(tmpdir(), "mj-browser-")), log = join(home, "browser.log");
  const child = Bun.spawn([BROWSER!, "--headless=new", "--mute-audio", "--no-first-run", "--disable-gpu", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--remote-debugging-port=0", `--user-data-dir=${home}`, "about:blank"], { stdout: "ignore", stderr: Bun.file(log) });
  const close = async () => {
    child.kill();
    await child.exited;
    rmSync(home, { recursive: true, force: true });
  };
  let address: string | undefined;
  for (const end = Date.now() + WAIT_MS; !address && Date.now() < end && child.exitCode === null; await Bun.sleep(EVERY_MS)) address = /ws:\/\/\S+/.exec(await Bun.file(log).text().catch(() => ""))?.[0];
  if (!address) {
    const said = await Bun.file(log).text().catch(() => "");
    await close();
    throw new Error(`the browser didn't start: ${said}`);
  }
  const socket = new WebSocket(address), replies = new Map<number, (reply: Reply) => void>(), logs = new Map<string, string[]>();
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(String(data)) as Reply;
    if (message.id !== undefined) { replies.get(message.id)?.(message); replies.delete(message.id); }
    if (message.method === "Runtime.consoleAPICalled") logs.get(message.sessionId!)?.push((message.params!.args as { value?: unknown; description?: string }[]).map((a) => a.value ?? a.description).join(" "));
  };
  let sent = 0;
  const send = <T>(method: string, params: object = {}, sessionId?: string) => new Promise<T>((done, fail) => {
    replies.set(++sent, ({ result, error }) => (error ? fail(new Error(`${method}: ${error.message}`)) : done(result as T)));
    socket.send(JSON.stringify({ id: sent, method, params, sessionId }));
  });

  async function tab(url: string, before = "") {
    const { browserContextId } = await send<{ browserContextId: string }>("Target.createBrowserContext");
    const { targetId } = await send<{ targetId: string }>("Target.createTarget", { url: "about:blank", browserContextId, newWindow: true, width: 1500, height: 1000 });
    const { sessionId } = await send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true }), log: string[] = [];
    logs.set(sessionId, log);
    const call = <T>(method: string, params: object = {}) => send<T>(method, params, sessionId);
    const run = async <T>(source: string): Promise<T> => {
      const { result, exceptionDetails: wrong } = await call<Evaluated>("Runtime.evaluate", { expression: source, awaitPromise: true, returnByValue: true, userGesture: true });
      if (wrong) throw new Error(wrong.exception?.description ?? wrong.text);
      return result.value as T;
    };
    const until = async (what: string, there: () => boolean | Promise<boolean>) => {
      for (const end = Date.now() + WAIT_MS; Date.now() < end; await Bun.sleep(EVERY_MS)) if (await there()) return;
      throw new Error(`waited ${WAIT_MS / 1000} s for ${what}. The page said:\n${log.join("\n")}`);
    };
    const ready = () => until("the app", () => run<boolean>(`!!window.mj && !document.querySelector(".loading") && document.querySelector(".seat .message").hidden`).catch(() => false));
    const key = (type: "keyDown" | "keyUp", name: string, code = name) => call("Input.dispatchKeyEvent", { type, key: name, code, ...(type === "keyDown" && name.length === 1 && { text: name }) });
    await call("Runtime.enable");
    await call("Page.enable");
    await call("Emulation.setFocusEmulationEnabled", { enabled: true });
    if (before) await call("Page.addScriptToEvaluateOnNewDocument", { source: before });
    await call("Page.navigate", { url });
    await ready();
    return {
      run, until, key, log, call,
      type: (text: string) => call("Input.insertText", { text }),
      picture: async (path: string) => { await Bun.write(path, Buffer.from((await call<{ data: string }>("Page.captureScreenshot")).data, "base64")); },
      hears: (line: string) => until(`"${line}"`, () => log.includes(line)),
      click: (selector: string) => run(`document.querySelector(${JSON.stringify(selector)}).click()`),
      lit: () => run<string[][]>(`[...document.querySelectorAll(".seat")].map((s) => [...s.querySelectorAll("[data-key].down")].map((b) => b.dataset.key))`),
      note: () => run<string>(`document.querySelector("#note").hidden ? "" : document.querySelector("#note").textContent`),
      async reload() {
        await run(`window.beforeReload = true`);
        await call("Page.reload");
        await until("the page to go", () => run<boolean>(`!window.beforeReload`).catch(() => false));
        await ready();
      },
    };
  }
  return { tab, close };
}
