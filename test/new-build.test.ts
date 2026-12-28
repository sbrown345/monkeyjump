import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BROWSER, openBrowser, type Tab } from "./browser.ts";
import { buildRunner } from "./runner-app.ts";

const CLI = [process.execPath, join(import.meta.dir, "../src/cli.ts")];
const PICTURES = process.env.MJ_TEST_PICTURES;
const FROM_THE_NEW_BUILD = 10_000;
const SKIP_TIME = "{ const now = performance.now.bind(performance); window.skippedMs = 0; performance.now = () => now() + skippedMs; }";

describe.skipIf(!BROWSER)("a game that is open when mj serve builds an edit", () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-new-build-")), builds = join(tmp, "builds"), env = { ...process.env, MJ_BUILDS_DIR: builds };
  const app = join(tmp, "runner-new"), source = join(app, "source", "Runner.mc");
  let browser: Awaited<ReturnType<typeof openBrowser>>, serve: Bun.Subprocess<"ignore", "pipe", "inherit">, tab: Tab, url = "", notes = "";

  const mj = async (...args: string[]) => {
    const proc = Bun.spawn([...CLI, ...args], { stdout: "pipe", stderr: "pipe", env }), [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
    return { code: await proc.exited, out: out + err };
  };
  const edit = (from: string, to: string) => {
    const text = readFileSync(source, "utf8");
    if (!text.includes(from)) throw new Error(`the source has no ${from}`);
    writeFileSync(source, text.replace(from, to));
  };
  const says = (text: string) => tab.until(`"${text}"`, async () => (await tab.note().catch(() => "")).includes(text));
  // Reading stops the watch's clock, and handing back lets it go on.
  const trail = async () => {
    const [, count] = /(\d+)/.exec(await tab.run<string>(`mj.evaluate({ source: "view.mTrail.size()" }).then((r) => r.value)`))!;
    const list = await tab.run<string[]>(`(async () => { const out = []; for (let i = 0; i < ${count}; i++) out.push((await mj.evaluate({ source: "view.mTrail[" + i + "]" })).value); return out; })()`);
    return list.map(Number);
  };
  const run = () => tab.run<string>(`JSON.parse(localStorage[Object.keys(localStorage).find((k) => k.endsWith(":run"))]).run`);
  const playOn = (ms: number) => tab.run(`mj.wait({ ms: ${ms} })`);
  const evidence = async (name: string) => { if (PICTURES) await tab.picture(join(PICTURES, `${name}.png`)); };
  const leaveNote = async (text: string) => {
    for (const type of ["keyDown", "keyUp"] as const) await tab.key(type, "n", "KeyN");
    await tab.type(text);
    await tab.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", text: "\r" });
    await tab.key("keyUp", "Enter");
    await tab.until("the note to be sent", () => tab.run<boolean>(`document.querySelector("#talk").innerText.includes("no agent is waiting")`));
  };
  const runZip = (n: number) => join(notes, String(n), "run.zip");

  beforeAll(async () => {
    mkdirSync(builds);
    await buildRunner(tmp, "new", {});
    serve = Bun.spawn([...CLI, "serve", app, "--port", "0"], { stdout: "pipe", stderr: "inherit", stdin: "ignore", env });
    let printed = "";
    for await (const chunk of serve.stdout.values({ preventCancel: true })) if ((printed += new TextDecoder().decode(chunk)).includes("revision 1")) break;
    url = /http:\/\/\S+/.exec(printed)![0];
    browser = await openBrowser();
    tab = await browser.tab(url, SKIP_TIME);
  }, 90_000);
  afterAll(async () => {
    await browser?.close();
    serve?.kill();
    await serve?.exited;
    for (const dir of [tmp, notes]) if (dir) rmSync(dir, { recursive: true, force: true });
  });

  test("goes on at the same moment with the edit in it, from the saved state", async () => {
    await playOn(2000);
    await tab.run(`skippedMs += 60_000`);
    await playOn(300);
    await tab.until("a saved state", () => tab.run<boolean>(`new Promise((done) => { const open = indexedDB.open("mj-states"); open.onsuccess = () => { const count = open.result.transaction("states").objectStore("states").count(); count.onsuccess = () => { open.result.close(); done(count.result > 0); }; }; })`));
    await playOn(500);
    const before = await trail(), kept = await run();
    expect(before.length).toBeGreaterThan(10);
    expect(Math.max(...before)).toBeLessThan(FROM_THE_NEW_BUILD);
    edit("mTrail.add(mX);", `mTrail.add(mX + ${FROM_THE_NEW_BUILD});`);
    await says("The new build is in, right where you were.");
    await evidence("new-build-in");
    await playOn(600);
    const after = await trail();
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after.length).toBeGreaterThan(before.length);
    expect(Math.min(...after.slice(before.length))).toBeGreaterThan(FROM_THE_NEW_BUILD);
    expect(await run()).toBe(kept);
  }, 60_000);

  test("picks up again after a reload, over the change of build", async () => {
    const before = await trail();
    await tab.reload();
    await says("Picked up where you left off");
    expect((await trail()).slice(0, before.length)).toEqual(before);
  }, 60_000);

  test("sends a note whose run plays in mj, on both builds and on another", async () => {
    await tab.run(`mj.hand_back()`);
    await leaveNote("the ball is too big");
    notes = JSON.parse((await mj("notes", "list", "--json", "--port", new URL(url).port)).out).folder;
    const [own, newest, compared] = await Promise.all([mj("replay", runZip(1)), mj("replay", runZip(1), "--app", app), mj("replay", runZip(1), "--app", app, "--compare", join(tmp, "compared.png"))]);
    expect(own.out).toMatch(/the app changed to a new build at \d+\.\d+ s, and so did this replay/);
    expect(own.out).toMatch(/the screen matched the page at all \d+ checks/);
    expect(newest.code).toBe(0);
    expect(newest.out).not.toContain("the app changed to a new build");
    expect(compared.out).toContain("The player's app changed builds 1 time on the way");
    expect(compared.code).toBe(0);
  }, 60_000);

  test("doesn't load a build while a note nobody has read waits", async () => {
    await tab.run(`window.samePage = true`);
    edit("233, 20)", "233, 12)");
    await tab.until("the build to be held", () => tab.run<boolean>(`document.querySelector("#talk").innerText.includes("There is a newer build")`));
    expect(await tab.run<boolean>(`window.samePage === true`)).toBe(true);
    expect((await mj("notes", "reply", "1", "smaller now", "--port", new URL(url).port)).out).toContain("The player has your reply");
    await says("The new build is in, right where you were.");
  }, 60_000);

  test("plays the run again from the start when the edit can't go in, and says why", async () => {
    await tab.run(`mj.hand_back()`);
    edit("mSpeed as Float = 90.0", "mSpeed as Float = 95.0");
    await says("This is the new build. It played your moves again from the start, because RunnerView.mSpeed starts with another value now, and the game can have changed it since.");
    await evidence("new-build-replayed");
    expect(Math.min(...await trail())).toBeGreaterThan(FROM_THE_NEW_BUILD);
  }, 60_000);

  test("plays the run again when mj serve doesn't have the old build any more", async () => {
    await tab.run(`mj.hand_back()`);
    const [folder] = readdirSync(builds), before = new Set(readdirSync(join(builds, folder!)));
    for (const name of before) rmSync(join(builds, folder!, name));
    edit("233, 12)", "233, 30)");
    await says("because mj serve doesn't have the build you were on any more.");
  }, 60_000);

  test("goes back to before the edit on the build that ran then, and puts the newest in again", async () => {
    await tab.run(`mj.hand_back()`);
    await Bun.sleep(1200);
    const old = (await tab.run<{ frame: number }>(`mj.watch_status()`)).frame;
    edit("233, 30)", "233, 31)");
    await says("The new build is in");
    await playOn(1500);
    await tab.run(`mj.go_back({ toFrame: ${old - 20} })`);
    expect(await tab.run<string>(`mj.evaluate({ source: "view.mSpeed" }).then((r) => r.value)`)).toMatch(/95/);
    await playOn(300);
    await says("You went back to before the last edit. The newest build is in again from here.");
  }, 60_000);
});
