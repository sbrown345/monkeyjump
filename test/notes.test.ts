import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NoteStore } from "../src/web/note-store.ts";
import { BROWSER, openBrowser, type Tab } from "./browser.ts";
import { buildRunner } from "./runner-app.ts";

const CLI = [process.execPath, join(import.meta.dir, "../src/cli.ts")];
const PICTURES = process.env.MJ_TEST_PICTURES;
const tmp = mkdtempSync(join(tmpdir(), "mj-notes-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function form(said: object) {
  const data = new FormData();
  data.set("note", JSON.stringify({ key: crypto.randomUUID(), text: "too slow", atMs: 1200, frame: 30, view: "RunnerView", spot: null, ...said }));
  for (const name of ["run.zip", "shot.png"]) data.set(name, new Blob([name]));
  return data;
}

describe("the notes a player leaves", () => {
  const root = join(tmp, "store"), app = join(tmp, "an app");
  mkdirSync(app);

  test("a note sent twice is one note, and it comes back until it has an answer", async () => {
    const store = new NoteStore(app, root), key = crypto.randomUUID(), [first, again] = await Promise.all([store.add(form({ key })), store.add(form({ key }))]);
    expect(again.id).toBe(first.id);
    await store.add(form({ text: "and too dark" }));
    expect(store.next()).toMatchObject({ id: first.id, state: "seen" });
    const reopened = new NoteStore(app, root);
    expect(reopened.next()).toMatchObject({ id: first.id, text: "too slow" });
    reopened.answer(first.id, { text: "faster now", choices: [] });
    expect(reopened.next()!.text).toBe("and too dark");
    expect(new NoteStore(app, root).notes.map((n) => n.state)).toEqual(["answered", "seen"]);
  });

  test("an empty note and one without its run are refused", async () => {
    const store = new NoteStore(app, root), had = store.notes.length, noRun = form({});
    noRun.delete("run.zip");
    await expect(store.add(form({ text: " " }))).rejects.toThrow();
    await expect(store.add(noRun)).rejects.toThrow("needs the run");
    expect(store.notes.length).toBe(had);
  });

  test("a note whose answer couldn't be saved still waits", async () => {
    const store = new NoteStore(app, root), { id } = store.next()!, blocker = store.file(id, "note.json.new");
    mkdirSync(blocker);
    expect(() => store.answer(id, { text: "done", choices: [] })).toThrow();
    expect(store.next()!.id).toBe(id);
    rmSync(blocker, { recursive: true });
    store.answer(id, { text: "done", choices: [] });
    store.putAway(id);
    expect(new NoteStore(app, root).get(id)).toMatchObject({ state: "answered", done: true });
    store.answer(id, { text: "and now this", choices: [] });
    expect(new NoteStore(app, root).get(id).done).toBeUndefined();
  });
});

describe.skipIf(!BROWSER)("mj notes with a player in a real browser", () => {
  const app = join(tmp, "game", "runner-notes"), engine = join(tmp, "game", "engine");
  let browser: Awaited<ReturnType<typeof openBrowser>>, serve: Bun.Subprocess<"ignore", "pipe", "inherit">, tab: Tab, url = "", printed = "", folder = "";

  const waitFor = async (what: string, there: () => boolean) => {
    for (const end = Date.now() + 60_000; !there(); await Bun.sleep(50)) if (Date.now() > end) throw new Error(`waited for ${what}. mj serve said:\n${printed}`);
  };
  async function notes(...args: string[]) {
    const proc = Bun.spawn([...CLI, "notes", ...args, "--port", new URL(url).port], { stdout: "pipe", stderr: "pipe" });
    const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
    return { code: await proc.exited, out: out + err };
  }
  const says = () => tab.run<string>(`document.querySelector("#talk").innerText`).catch(() => "");
  const shows = (text: string) => tab.until(`the page to say "${text}"`, async () => (await says()).includes(text)).catch(async (e) => { throw new Error(`${e}\nThe panel says: ${await says()}\nTyped: ${await tab.run(`document.querySelector("#talk textarea").value`)}`); });
  const press = (label: string) => tab.run(`[...document.querySelectorAll("#talk :is(button, a)")].find((b) => b.textContent === ${JSON.stringify(label)}).click()`);
  const atMs = () => tab.run<number>(`mj.watch_status().then((s) => s.atMs)`).catch(() => 0);
  const saved = () => tab.run<string>(`JSON.stringify(Object.entries(localStorage).filter(([k]) => !k.includes(":trying") && !k.includes(":run")).sort())`);
  const evidence = async (name: string) => { if (PICTURES) await tab.picture(join(PICTURES, `${name}.png`)); };

  async function say(text: string) {
    await tab.key("keyDown", "n", "KeyN");
    await tab.key("keyUp", "n", "KeyN");
    await tab.type(text);
  }
  const send = async () => { await tab.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", text: "\r" }); await tab.key("keyUp", "Enter"); };

  async function start(port: string) {
    printed = "";
    serve = Bun.spawn([...CLI, "serve", app, "--port", port], { stdout: "pipe", stderr: "inherit", stdin: "ignore", env: { ...process.env, MJ_BUILDS_DIR: join(tmp, "builds") } });
    void (async () => { for await (const chunk of serve.stdout) printed += new TextDecoder().decode(chunk); })();
    await waitFor("the first build", () => printed.includes("revision 1"));
  }

  beforeAll(async () => {
    mkdirSync(join(tmp, "game"), { recursive: true });
    await buildRunner(join(tmp, "game"), "notes", { radius: 40 });
    mkdirSync(engine);
    renameSync(join(app, "source", "Runner.mc"), join(engine, "Runner.mc"));
    writeFileSync(join(app, "monkey.jungle"), "project.manifest = manifest.xml\nbase.sourcePath = source;../engine\nbase.resourcePath = resources\n");
    await start("0");
    url = /http:\/\/\S+/.exec(printed)![0];
    browser = await openBrowser();
    tab = await browser.tab(url);
  }, 90_000);
  afterAll(async () => {
    await browser?.close();
    serve?.kill();
    await serve?.exited;
    if (folder) rmSync(folder, { recursive: true, force: true });
  });

  test("a note reaches the agent with its moment, and the reply brings the new build to the same place", async () => {
    await Bun.sleep(1500);
    await say("the ball is too big");
    const stoppedAt = await atMs();
    await tab.run(`{ const c = document.querySelector(".seat .screen"), b = c.getBoundingClientRect(), { x } = b; c.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: x + b.width * 0.5, clientY: b.y + b.height * 0.5 })); }`);
    await evidence("1-writing");
    await Bun.sleep(400);
    expect(await atMs()).toBe(stoppedAt);
    await send();
    await shows("no agent is waiting");
    const listed = JSON.parse((await notes("list", "--json")).out);
    folder = listed.folder;
    const got = (await notes("wait")).out;
    expect(got).toContain("  | the ball is too big");
    expect(got).toContain("They pointed at 233, 233 ");
    expect(got).toMatch(/What painted 233, 233[\s\S]*clear\(\) at Runner\.mc:\d+/);
    expect(existsSync(/Picture.*: (.*\.png)/.exec(got)![1]!)).toBe(true);
    await shows("Your agent has it");

    const source = join(engine, "Runner.mc"), good = readFileSync(source, "utf8");
    writeFileSync(source, "class Broken {");
    expect((await notes("look", "1")).out).toContain("doesn't build");
    const refused = await notes("reply", "1", "smaller now");
    expect(refused.code).not.toBe(0);
    expect(refused.out).toContain("doesn't build");
    writeFileSync(source, good.replace("233, 40)", "233, 12)"));
    await waitFor("the new build", () => printed.includes("revision 2"));
    await shows("There is a newer build");
    const looked = await notes("look", "1");
    expect(looked.code).toBe(0);
    expect(looked.out).toContain("Pixels changed");
    expect(existsSync(/wrote (.*\.png)/.exec(looked.out)![1]!)).toBe(true);
    const earlier = await notes("look", "1", "--at", "0.5s");
    expect(earlier.out).toMatch(/at 0\.\d+ s/);
    expect(earlier.out).not.toContain("The pictures are the same");
    const playedTo = await atMs();
    expect((await notes("reply", "1", "smaller now")).out).toContain("The player has your reply");
    await shows("smaller now");
    await tab.until("the new build", async () => (await tab.note().catch(() => "")).includes("The new build is in, right where you were"));
    expect(await atMs()).toBeGreaterThanOrEqual(playedTo);
    await evidence("2-reply");

    await press("Before and after");
    await tab.until("the comparison", () => tab.run<boolean>(`document.querySelector("#look").open`));
    expect(await tab.run<string>(`document.querySelector("#look pre").textContent`)).toMatch(/at 0\.\d+ s[\s\S]*Pixels changed/);
    await evidence("3-before-after");
    await tab.click("#look button");

    const progress = await saved();
    await press("Play this moment");
    await tab.until("the moment", async () => (await tab.note().catch(() => "")).includes("just before your note"));
    expect(await atMs()).toBeLessThan(playedTo);
    await Bun.sleep(300);
    expect(await saved()).toBe(progress);
    await press("Back to the game");
    await tab.until("the game again", async () => (await tab.note().catch(() => "")).includes("Picked up where you left off"));
    expect(await atMs()).toBeGreaterThanOrEqual(playedTo);
  }, 90_000);

  test("the player plays two versions of the moment and the pick is the next note", async () => {
    await press("Not quite");
    await tab.type("still not right");
    await send();
    await shows("still not right");
    expect((await notes("wait")).out).toMatch(/It follows note 1[\s\S]*the ball is too big[\s\S]*smaller now/);
    for (const [name, radius] of [["small", 5], ["huge", 90]] as const) {
      const copy = join(tmp, name);
      cpSync(join(tmp, "game"), copy, { recursive: true });
      const source = join(copy, "engine", "Runner.mc");
      writeFileSync(source, readFileSync(source, "utf8").replace("233, 12)", `233, ${radius})`));
    }
    const offered = await notes("offer", "2", "How big?", `small=${join(tmp, "small", "runner-notes")}`, `huge=${join(tmp, "huge", "runner-notes")}`);
    expect(offered.out).toContain("play 2 versions");
    await shows("How big?");
    await press("Play huge");
    await tab.until("the choice", async () => (await tab.note().catch(() => "")).includes("just before your note"));
    const before = await saved();
    await evidence("4-choice");
    await Bun.sleep(500);
    expect(await saved()).toBe(before);
    await press("Pick this one");
    await tab.until("the game again", () => tab.run<boolean>(`location.pathname === "/" && !!window.mj`).catch(() => false));
    const picked = (await notes("wait")).out;
    expect(picked).toContain(`The player picked "huge", in ${join(tmp, "huge", "runner-notes")}`);
    expect(picked).toContain("It follows note 2");
    expect((await notes("reply", "3", "huge it is")).out).toContain("The player has your reply");
  }, 90_000);

  test("a new build doesn't go back over what another tab saved since", async () => {
    const source = join(engine, "Runner.mc");
    await tab.run(`{ const key = Object.keys(localStorage).find((k) => localStorage[k].includes('"best"')); localStorage[key] = localStorage[key].replace("30", "99"); }`);
    writeFileSync(source, readFileSync(source, "utf8").replace("233, 12)", "233, 14)"));
    await tab.until("the newer save", async () => (await tab.note().catch(() => "")).includes("What the app saved is newer"));
  }, 60_000);

  test("a half-written note is still there after mj serve starts again", async () => {
    const { port } = new URL(url);
    await say("half a thou");
    await tab.run(`window.oldPage = true`);
    serve.kill();
    await serve.exited;
    await start(port);
    await tab.until("the draft", () => tab.run<boolean>(`!window.oldPage && document.querySelector("#talk textarea").value === "half a thou" && !document.querySelector("#talk .say").hidden`).catch(() => false));
    await tab.type("ght");
    await send();
    await shows("half a thought");
  }, 60_000);

  test("only the page and the token holder reach the notes", async () => {
    expect((await fetch(`${url}notes`, { method: "POST", body: '{"do":"next"}' })).status).toBe(403);
    expect((await fetch(`${url}notes?token=wrong`, { method: "POST", headers: { Origin: url.slice(0, -1) } })).status).toBe(403);
    expect((await fetch(`${url}notes/1/tape?token=wrong`, { method: "POST", headers: { Origin: url.slice(0, -1) } })).status).toBe(403);
  });
});
