// bun tools/tabshot.ts <app> "<steps>" [--tab NAME] [--out DIR]: plays a built app in a headless browser and
// screenshots the watch beside a tab from the app's devtools.js. Exits 1 if a tab shows an error.
// Steps: wait MS; press BUTTON [HOLD_MS]; tap X Y; hold X Y MS; drag X Y X Y MS; shot NAME
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";

const ROOT = join(import.meta.dir, "..");
const BROWSERS = ["chromium", "google-chrome", "chrome"];
const { positionals: [app, steps], values } = parseArgs({ allowPositionals: true, options: { tab: { type: "string", multiple: true }, out: { type: "string" } } });
if (!app || !steps) throw new Error('usage: bun tools/tabshot.ts <app> "wait 1000; press start; shot playing" [--tab NAME] [--out DIR]');
const name = basename(resolve(app)), out = resolve(values.out ?? join(ROOT, "out", "tabshot", name));
const browser = process.env.CHROME ?? BROWSERS.map((b) => Bun.which(b)).find(Boolean);
if (!browser) throw new Error(`no browser found (looked for ${BROWSERS.join(", ")}): set CHROME to one`);
mkdirSync(out, { recursive: true });

const page = join(out, "page.html");
const made = Bun.spawnSync([process.execPath, join(ROOT, "src/cli.ts"), "web", app, page, "--debug"]);
if (made.exitCode !== 0) throw new Error(made.stderr.toString() + made.stdout.toString());

const home = mkdtempSync(join(tmpdir(), "mj-tabshot-"));
const child = Bun.spawn([browser, "--headless=new", "--mute-audio", "--no-first-run", "--remote-debugging-port=0", "--window-size=1500,850", `--user-data-dir=${home}`, "about:blank"], { stdout: "ignore", stderr: "pipe" });

async function endpoint(): Promise<string> {
  let said = "";
  for await (const chunk of child.stderr) {
    said += new TextDecoder().decode(chunk);
    const port = /ws:\/\/[^:]+:(\d+)\//.exec(said)?.[1];
    if (port) {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json() as { type: string; webSocketDebuggerUrl: string }[];
      return targets.find((t) => t.type === "page")!.webSocketDebuggerUrl;
    }
  }
  throw new Error(`the browser closed: ${said}`);
}

let failed = false;
try {
  const socket = new WebSocket(await endpoint()), replies = new Map<number, (m: { result?: unknown; error?: { message: string } }) => void>();
  await new Promise((ok, no) => { socket.onopen = ok; socket.onerror = no; });
  socket.onmessage = ({ data }) => { const m = JSON.parse(String(data)); replies.get(m.id)?.(m); replies.delete(m.id); };
  let id = 0;
  const send = <T>(method: string, params: object = {}) => new Promise<T>((ok, no) => {
    replies.set(++id, (m) => (m.error ? no(new Error(m.error.message)) : ok(m.result as T)));
    socket.send(JSON.stringify({ id, method, params }));
  });
  const run = async <T>(expression: string): Promise<T> => {
    const r = await send<{ result: { value: T }; exceptionDetails?: { exception?: { description?: string } } }>("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "the page threw");
    return r.result.value;
  };
  const until = async (what: string, test: string) => {
    for (let i = 0; i < 300; i++) { if (await run<boolean>(`!!(${test})`)) return; await Bun.sleep(100); }
    throw new Error(`waited 30 s for ${what}`);
  };
  const call = async (tool: string, input: object) => {
    const r = await run<{ error?: string; crashed?: string; closed?: boolean }>(`window.mj[${JSON.stringify(tool)}](${JSON.stringify(input)})`);
    if (r?.error || r?.crashed) throw new Error(`${tool}: ${r.error ?? r.crashed}`);
    if (r?.closed) console.warn(`${name}: the app has closed after ${tool} ${JSON.stringify(input)}`);
  };

  await send("Page.enable");
  await send("Page.navigate", { url: `file://${page}` });
  await until("the app", "window.mj?.wait");
  await run(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "DevTools").click()`);
  await until("the app's tabs", `document.querySelector("#mj-devtools .app-tab")`);
  const all = await run<string[]>(`[...document.querySelectorAll("#mj-devtools nav button")].slice(0, document.querySelectorAll("#mj-devtools .app-tab").length).map((b) => b.textContent)`);
  const tabs = values.tab ?? all;

  for (const step of steps.split(";").map((s) => s.trim()).filter(Boolean)) {
    const [verb, ...args] = step.split(/\s+/), [a, b, c, d, e] = args.map(Number);
    if (verb === "wait") await call("wait", { ms: a });
    else if (verb === "press") await call("press_button", { button: args[0] === "start" ? "enter" : args[0], holdMs: b, thenMs: 100 });
    else if (verb === "tap") await call("touch_screen", { x: a, y: b, thenMs: 100 });
    else if (verb === "hold") await call("touch_screen", { x: a, y: b, holdMs: c, thenMs: 0 });
    else if (verb === "drag") await call("touch_screen", { x: a, y: b, toX: c, toY: d, holdMs: e, thenMs: 100 });
    else if (verb === "shot") for (const tab of tabs) {
      await run(`[...document.querySelectorAll("#mj-devtools nav button")].find((b) => b.textContent === ${JSON.stringify(tab)}).click()`);
      await Bun.sleep(150);
      const wrong = await run<string>(`document.querySelector("#mj-devtools .app-tab:not([hidden]) .hint").textContent`);
      if (wrong) { console.error(`${name}, ${tab}, at "${args[0]}": ${wrong}`); if (wrong.startsWith(`${tab}:`)) failed = true; }
      const { data } = await send<{ data: string }>("Page.captureScreenshot", { format: "png" });
      const file = join(out, `${args[0]}-${tab.toLowerCase().replaceAll(/\W+/g, "-")}.png`);
      await Bun.write(file, Buffer.from(data, "base64"));
      console.log(file);
    }
    else throw new Error(`no step is called ${verb}`);
  }
} finally {
  child.kill();
  await child.exited;
  rmSync(home, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
