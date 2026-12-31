import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Decoder, Stream } from "@garmin/fitsdk";
import { readFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BROWSER, openBrowser, type Tab } from "./browser.ts";
import { sharedPrg } from "./fixtures.ts";
import { Session } from "../src/session.ts";
import { bridge } from "../src/web/bridge.ts";
import { exportWeb, type WebExportOptions } from "../src/web/export.ts";

const UP = 13, DOWN = 8, UP_AFTER_A_LONG_HOLD = 7;
const letGoOfUp = (tab: Tab, seat = "") => tab.until("UP to be let go of", () => [UP, UP_AFTER_A_LONG_HOLD].some((key) => tab.log.includes(`${seat}released ${key}`)));
const FLAT = "accel [0, 0, -1000]";
const TOKEN = "a-token-for-mj-serve";
const PAGES = {
  plain: { page: { webmcp: true, tilt: true, watches: 1 } },
  keys: { page: { webmcp: true, watches: 1, keys: { ".": { button: "up" }, shift: { button: "down" } } } },
  two: { page: { webmcp: true, watches: 2 } },
  debug: { debug: true, page: { webmcp: true, watches: 1 } },
} satisfies Record<string, Omit<WebExportOptions, "title">>;

const PADS = `
  window.pads = []; navigator.getGamepads = () => window.pads;
  window.pad = (...down) => ({ connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: down.includes(i) })) });
  window.plug = (...pads) => { window.pads = pads; dispatchEvent(new Event("gamepadconnected")); };`;
const PAD_UP = 12, PAD_A = 0;

describe.skipIf(!BROWSER)("a page in a real browser", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-page-"));
  let browser: Awaited<ReturnType<typeof openBrowser>>, server: ReturnType<typeof Bun.serve>, serve: ReturnType<typeof bridge>;
  const url = (page: keyof typeof PAGES) => `${server.url}${page}.html`;

  beforeAll(async () => {
    const prg = sharedPrg("fixtures/pageinput"), save = (name: string, options: Omit<WebExportOptions, "title">) => exportWeb(new Session(prg, { logFile: false }).sim, join(dir, `${name}.html`), { title: "Page input", ...options });
    for (const [name, options] of Object.entries(PAGES)) await save(name, options);
    await exportWeb(new Session(sharedPrg("fixtures/web"), { logFile: false }).sim, join(dir, "phone.html"), { title: "Phone", link: { routes: [] }, page: { webmcp: true } });
    await exportWeb(new Session(sharedPrg("fixtures/recording"), { logFile: false }).sim, join(dir, "recording.html"), { title: "Recording", page: { webmcp: true } });
    await exportWeb(new Session(sharedPrg("fixtures/service"), { logFile: false }).sim, join(dir, "service.html"), { title: "Service", link: { routes: [] }, page: { webmcp: true } });
    const token = process.env.MJ_SERVE_TOKEN;
    process.env.MJ_SERVE_TOKEN = TOKEN;
    try { await save("serve", PAGES.debug); } finally { if (token === undefined) delete process.env.MJ_SERVE_TOKEN; else process.env.MJ_SERVE_TOKEN = token; }
    server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (request) => new Response(Bun.file(join(dir, new URL(request.url).pathname)), { headers: { "Content-Type": "text/html; charset=utf-8" } }) });
    serve = bridge(0, () => readFileSync(join(dir, "serve.html"), "utf8").replaceAll(TOKEN, serve.browserToken).replace("connect-src 'none'", "connect-src 'self' ws:"), {}, undefined, join(dir, "recordings"));
    browser = await openBrowser();
  });
  afterAll(async () => {
    await browser?.close();
    server?.stop(true);
    serve?.server.stop(true);
    serve?.cleanup();
    rmSync(dir, { recursive: true, force: true });
  });

  const isClosed = `!document.querySelector(".message").hidden`;

  test.concurrent("a button held at the moment DevTools goes back to is let go of when the app plays on", async () => {
    const tab = await browser.tab(url("debug"));
    await tab.key("keyDown", "ArrowUp");
    await tab.hears(`pressed ${UP}`);
    await Bun.sleep(300);
    await tab.key("keyUp", "ArrowUp");
    await letGoOfUp(tab);
    await tab.click("#debug");
    await tab.run(`[...document.querySelectorAll("#mj-devtools nav button")].find((b) => b.textContent === "Recorder").click()`);
    await tab.run(`[...document.querySelectorAll(".inputs button")].find((b) => b.textContent.includes("let go of up")).click()`);
    await tab.until("the replay", () => tab.run<boolean>(`document.querySelector(".recording .sum").textContent.includes("Click a picture")`));
    tab.log.length = 0;
    await tab.key("keyDown", "F8");
    await letGoOfUp(tab);
    expect(await tab.lit()).toEqual([[]]);
  });

  test.concurrent("a watch hears the release of a button whose gamepad was unplugged", async () => {
    const tab = await browser.tab(url("two"), PADS);
    await tab.run(`plug(pad(), pad())`);
    await tab.run(`plug(pad(), pad(${PAD_UP}))`);
    await tab.hears(`2: pressed ${UP}`);
    await tab.run(`plug(pad(), null)`);
    await letGoOfUp(tab, "2: ");
    expect(await tab.lit()).toEqual([[], []]);
  });

  test.concurrent("a key is let go of when Shift has changed what it types", async () => {
    const tab = await browser.tab(url("keys"));
    await tab.key("keyDown", ".", "Period");
    await tab.hears(`pressed ${UP}`);
    await tab.key("keyDown", "Shift", "ShiftLeft");
    await tab.hears(`pressed ${DOWN}`);
    await tab.key("keyUp", ">", "Period");
    await letGoOfUp(tab);
    await tab.key("keyUp", "Shift", "ShiftLeft");
    await tab.hears(`released ${DOWN}`);
    expect(await tab.lit()).toEqual([[]]);
  });

  test.concurrent("a gamepad opens a closed app again after the player looked at another window", async () => {
    const tab = await browser.tab(url("plain"), `${PADS} window.focused = true; document.hasFocus = () => window.focused;`);
    await tab.run(`plug(pad())`);
    await tab.key("keyDown", "Escape");
    await tab.key("keyUp", "Escape");
    await tab.until("the app to close", () => tab.run<boolean>(isClosed));
    await tab.run(`focused = false; dispatchEvent(new Event("blur"))`);
    await Bun.sleep(200);
    await tab.run(`focused = true; dispatchEvent(new Event("focus")); pads = [pad(${PAD_A})]`);
    await tab.until("the app to open", () => tab.run<boolean>(`!(${isClosed})`));
  });

  test.concurrent("a clip stops at its longest though the app has closed", async () => {
    const tab = await browser.tab(url("plain"), `
      const now = performance.now.bind(performance), wait = setTimeout, repeat = setInterval; window.skippedMs = 0;
      performance.now = () => now() + skippedMs;
      window.setTimeout = (work, ms = 0, ...given) => { if (ms < 60_000) return wait(work, ms, ...given); const due = performance.now() + ms, id = repeat(() => { if (performance.now() >= due) { clearInterval(id); work(...given); } }, 20); return id; };`);
    await tab.click("#record");
    await tab.until("the clip to start", () => tab.run<boolean>(`document.querySelector("#record").ariaPressed === "true"`));
    await tab.key("keyDown", "Escape");
    await tab.key("keyUp", "Escape");
    await tab.until("the app to close", () => tab.run<boolean>(isClosed));
    await tab.run(`skippedMs = 200_000`);
    await tab.until("the clip to stop", () => tab.run<boolean>(`document.querySelector("#record").ariaPressed === "false"`));
  });

  test.concurrent("a second watch can't open while the browser asks for the microphone", async () => {
    const tab = await browser.tab(serve.server.url.href, `const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async (what) => { await new Promise((done) => { window.allow = done; }); return ask(what); };`);
    await tab.click("#voice");
    await tab.until("the question", () => tab.run<boolean>(`!!window.allow`));
    await tab.click("#second");
    expect(await tab.note()).toContain("microphone");
    await tab.run(`allow()`);
    await tab.until("the recording", () => tab.run<boolean>(`document.querySelector("#voice").ariaPressed === "true"`));
    expect(await tab.lit()).toHaveLength(1);
  });

  test.concurrent("a watch reloaded while tilted lies flat again, as the page shows it", async () => {
    const tab = await browser.tab(url("plain")), lies = () => tab.log.findLast((line) => line.startsWith("accel"));
    await tab.key("keyDown", "d", "KeyD");
    await tab.until("the tilt", () => !lies()?.startsWith(FLAT));
    await Bun.sleep(1200);
    await tab.reload();
    await tab.until("the watch to lie flat", () => !!lies()?.startsWith(FLAT));
    expect(await tab.note()).toContain("Picked up");
  });

  test.concurrent("openWebPage opens a tab, or offers a button when the browser blocks it", async () => {
    const opens = (allowed: boolean) => `window.opened = []; window.open = (url) => { window.opened.push(url); return ${allowed ? "{}" : "null"}; };`;
    const opened = (tab: Tab) => tab.run<string[]>(`window.opened`);
    for (const allowed of [true, false]) {
      const tab = await browser.tab(`${server.url}phone.html`, opens(allowed));
      await tab.hears("done");
      await tab.key("keyDown", "Enter");
      await tab.key("keyUp", "Enter");
      await tab.until("the page to be asked for", async () => (await opened(tab)).length > 0);
      expect((await opened(tab))[0]).toEndWith("/page?q=a%20b");
      expect((await tab.note()).includes("wants to open")).toBe(!allowed);
      if (allowed) continue;
      await tab.click("#note button");
      expect(await opened(tab)).toHaveLength(2);
    }
  });

  test.concurrent("a saved activity downloads as a FIT file, once", async () => {
    const tab = await browser.tab(`${server.url}recording.html`, `window.saved = []; URL.createObjectURL = (file) => { window.saved.push(new Response(file).arrayBuffer().then((bytes) => ({ name: file.name, bytes: [...new Uint8Array(bytes)] }))); return "blob:kept"; }; HTMLAnchorElement.prototype.click = () => {};`);
    await tab.hears("save true");
    const [file, ...more] = await tab.run<{ name: string; bytes: number[] }[]>(`Promise.all(window.saved)`);
    expect(more).toEqual([]);
    expect(file!.name).toMatch(/^\d{4}(-\d\d){5}-jumping\.fit$/);
    expect(await tab.note()).toContain(file!.name);
    expect(new Decoder(Stream.fromByteArray(file!.bytes)).checkIntegrity()).toBe(true);
  });

  test.concurrent("the page starts the background service, also for a phone message to a closed app", async () => {
    const tab = await browser.tab(`${server.url}service.html`), press = (label: string) => tab.run(`[...document.querySelectorAll("#simulate button")].find((b) => b.textContent === ${JSON.stringify(label)}).click()`);
    const send = async (json: string) => { await tab.run(`document.querySelector("#simulate input[placeholder*=list]").value = ${JSON.stringify(json)}`); await press("Send"); };
    await tab.run(`document.querySelector("#simulated").click()`);
    await press("1,000 steps walked");
    await tab.hears("data steps");
    expect(await tab.note()).toBe('The background service ran onSteps() and handed the app "steps"');
    await press("Step goal reached");
    await tab.hears("data goal 0");
    await send('{"n": 1}');
    await tab.hears("message {n=>1}");
    await send("{");
    expect(await tab.run<string>(`document.querySelector("#simulate .wrong:not([hidden])").textContent`)).toContain("Type JSON");
    await tab.key("keyDown", "Escape", "Escape");
    await tab.key("keyUp", "Escape", "Escape");
    await tab.until("the app to close", () => tab.run<boolean>(isClosed));
    await send('{"n": 2}');
    expect(await tab.note()).toContain("onPhoneAppMessage()");
    expect(await tab.run<boolean>(isClosed)).toBe(true);
    await tab.run(`mj.restart()`);
    await tab.hears("data message {n=>2}");
  });

  test.concurrent("a sign-in opens in a new tab, and the address pasted back gives the app its values", async () => {
    const tab = await browser.tab(`${server.url}service.html`);
    const card = <T>(what: string) => tab.run<T>(`(() => { const card = document.querySelector("#signin"); return ${what}; })()`);
    const give = async (address: string) => { await card(`card.querySelector("input").value = ${JSON.stringify(address)}`); await card(`[...card.querySelectorAll("button")].find((b) => b.textContent === "Give it to the app").click()`); };
    expect(await card<boolean>("card.hidden")).toBe(true);
    await tab.key("keyDown", "ArrowDown");
    await tab.key("keyUp", "ArrowDown");
    await tab.until("the card", () => card<boolean>("!card.hidden"));
    expect(await card<string[]>(`[card.querySelector("a").href, card.querySelector("a").target, card.querySelector("a").rel]`)).toEqual(["https://accounts.example.com/authorize?client_id=demo&scope=read%20write&redirect_uri=http%3A%2F%2Flocalhost", "_blank", "noopener noreferrer"]);
    await give("https://accounts.example.com/authorize?code=1");
    expect(await card<string>(`card.querySelector(".wrong:not([hidden])").textContent`)).toBe("That isn't the page the sign-in ends on, http://localhost.");
    await give("http://localhost/?code=abc%2F1&state=s&secret=unasked");
    await tab.hears("signed in 200 {myState=>s, myCode=>abc/1}");
    expect(await card<boolean>("card.hidden")).toBe(true);
    expect(await tab.note()).toBe("The app has your sign-in.");
  });

  test.concurrent("a sign-in finished after the app closed starts its service", async () => {
    const tab = await browser.tab(`${server.url}service.html`);
    await tab.key("keyDown", "ArrowDown");
    await tab.key("keyUp", "ArrowDown");
    await tab.until("the card", () => tab.run<boolean>(`!document.querySelector("#signin").hidden`));
    await tab.key("keyDown", "Escape", "Escape");
    await tab.key("keyUp", "Escape", "Escape");
    await tab.until("the app to close", () => tab.run<boolean>(isClosed));
    await tab.run(`{ const card = document.querySelector("#signin"); card.querySelector("input").value = "http://localhost?code=late"; card.querySelector(".buttons button").click(); }`);
    expect(await tab.note()).toBe('The background service ran onOAuthResponse() and handed the app "signed in late"');
    await tab.run(`mj.restart()`);
    await tab.hears("data signed in late");
  });

  test.concurrent("an app that starts a sync closes, and the page says how the sync went", async () => {
    const tab = await browser.tab(`${server.url}service.html`);
    await tab.run(`mj.press_button({ button: "enter" })`);
    await tab.until("the app to close", () => tab.run<boolean>(isClosed));
    expect(await tab.run<string>(`document.querySelector(".message").textContent`)).toBe("Service closed\nsync complete\n\nTap to open it again");
  });

  test.concurrent("a key ends an agent's wait, and the watch plays on in real time", async () => {
    const tab = await browser.tab(url("plain")), atMs = async () => (await tab.run<{ atMs: number }>(`mj.watch_status()`)).atMs;
    await tab.run(`void mj.press_button({ button: "up", holdMs: 600_000 }).then((result) => { window.ended = result; })`);
    await tab.hears(`pressed ${UP}`);
    await tab.key("keyDown", "x", "KeyX");
    await tab.until("the agent's turn to end", () => tab.run<boolean>(`!!window.ended`));
    expect(await tab.run<{ error: string }>(`window.ended`)).toEqual({ error: expect.stringContaining("player") });
    await tab.until("the button to be let go of", () => tab.log.some((line) => line.startsWith("released")));
    expect(await tab.lit()).toEqual([[]]);
    const from = await atMs(), started = performance.now();
    await Bun.sleep(1000);
    const playedMs = await atMs() - from;
    expect(playedMs).toBeLessThan((performance.now() - started) * 1.5);
  });

  test.concurrent("a page with DevTools has the Simulate panel there, and no button for it", async () => {
    const offered = async (page: keyof typeof PAGES) => (await browser.tab(url(page))).run<boolean>(`!document.querySelector("#simulated").hidden`);
    expect([await offered("plain"), await offered("debug")]).toEqual([true, false]);
  });

  test.concurrent.each(["plain", "debug"] as const)("dragging a hand of the clock sets the watch's time, past 12 and past midnight, on the %s page", async (page) => {
    const tab = await browser.tab(url(page)), HOUR_HAND = 0.3, MINUTE_HAND = 0.75;
    const time = async () => (await tab.run<{ simulated: { time: string } }>(`mj.watch_status()`)).simulated.time.slice(0, 16);
    if (page === "plain") await tab.click("#simulated");
    else {
      await tab.click("#debug");
      await tab.run(`[...document.querySelectorAll("#mj-devtools nav button")].find((b) => b.textContent === "Sensors").click()`);
    }
    const shown = await tab.run<string>(`new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(document.querySelector('#simulate input[aria-label^="Date"]').value))))`);
    expect(Number(shown.slice(0, 4))).toBeGreaterThan(2025);
    const face = await tab.run<{ x: number; y: number; r: number }>(`(() => { const face = document.querySelector("#simulate .face"); face.scrollIntoView({ block: "center" }); const { left, top, width } = face.getBoundingClientRect(); return { x: left + width / 2, y: top + width / 2, r: width / 2 }; })()`);
    const mouse = (type: string, reach: number, deg: number) => tab.call("Input.dispatchMouseEvent", { type, button: "left", buttons: 1, clickCount: 1, x: face.x + face.r * reach * Math.sin((deg * Math.PI) / 180), y: face.y - face.r * reach * Math.cos((deg * Math.PI) / 180) });
    const drag = async (reach: number, ...degs: number[]) => {
      await mouse("mousePressed", reach, degs[0]!);
      for (const deg of degs.slice(1)) await mouse("mouseMoved", reach, deg);
      await mouse("mouseReleased", reach, degs.at(-1)!);
      return time();
    };
    expect(face.r).toBeGreaterThan(80);
    await tab.run(`mj.simulate({ what: "time", value: "2031-05-06T09:00:00" })`);
    expect(await drag(HOUR_HAND, 270, 330, 30, 90)).toBe("2031-05-06T15:00");
    expect(await drag(MINUTE_HAND, 60)).toBe("2031-05-06T15:10");
    expect(await drag(MINUTE_HAND, 60, 350, 300)).toBe("2031-05-06T14:50");
    expect(await drag(HOUR_HAND, 85, 180, 270, 350, 55)).toBe("2031-05-07T01:50");
  });

  test.concurrent("the clock takes a typed time and date, and refuses one that isn't", async () => {
    const tab = await browser.tab(url("plain")), time = async () => (await tab.run<{ simulated: { time: string } }>(`mj.watch_status()`)).simulated.time.slice(0, 16);
    const type = async (which: "Time" | "Date", text: string) => {
      await tab.run(`(() => { const input = document.querySelector('#simulate input[aria-label^="${which}"]'); input.focus(); input.select(); })()`);
      await tab.type(text);
      await tab.key("keyDown", "Enter");
      await tab.key("keyUp", "Enter");
      return time();
    };
    await tab.click("#simulated");
    await tab.run(`mj.simulate({ what: "time", value: "2031-05-06T09:00:00" })`);
    expect(await type("Time", "22:15")).toBe("2031-05-06T22:15");
    expect(await type("Time", "25:15")).toBe("2031-05-06T22:15");
    expect(await type("Date", "2030-01-02")).toBe("2030-01-02T22:15");
    expect(await type("Date", "9999-01-02")).toBe("2030-01-02T22:15");
    await tab.run(`document.querySelector('#simulate button[title="The day before"]').click()`);
    expect(await time()).toBe("2030-01-01T22:15");
  });

  test.concurrent("simulated values stay after a reload and a restart", async () => {
    const tab = await browser.tab(url("plain")), simulated = async () => (await tab.run<{ simulated: Record<string, string> }>(`mj.watch_status()`)).simulated;
    await tab.run(`mj.simulate({ what: "heartRate", value: "150" })`);
    await tab.run(`mj.simulate({ what: "time", value: "2031-05-06T07:08:09" })`);
    await tab.run(`mj.hand_back()`);
    await Bun.sleep(1200);
    await tab.reload();
    await tab.run(`mj.restart()`);
    const { heartRate, time } = await simulated();
    expect([heartRate, time!.slice(0, 13)]).toEqual(["150", "2031-05-06T07"]);
  });
});
