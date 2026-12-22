import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readManifest } from "../src/app/project.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";

const CLI = join(import.meta.dir, "..", "src", "cli.ts");
const tmp = mkdtempSync(join(tmpdir(), "mj-new-"));
const app = join(tmp, "trail-timer");

function mj(...args: string[]) {
  const r = Bun.spawnSync(["bun", CLI, ...args], { cwd: app });
  return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
}

afterAll(() => rmSync(tmp, { recursive: true, force: true }));

test("mj new makes an app that builds, runs, takes input and has a quiet release build", () => {
  const made = Bun.spawnSync(["bun", CLI, "new", app], { cwd: tmp });
  expect(made.exitCode).toBe(0);
  expect(made.stdout.toString()).toContain("made TrailTimer for");
  expect(mj("build", ".").code).toBe(0);
  const ran = mj("run", ".", "wait 1s; press enter; wait 500ms; shot out/after.png; expect view.mPresses == 1");
  expect(ran.code).toBe(0);
  expect(ran.out).toContain("press 1");
  expect(existsSync(join(app, "out", "after.png"))).toBe(true);
  expect(mj("build", ".", "--release").code).toBe(0);
  const release = mj("perf", "bin/release/TrailTimer.prg", "wait 1s; press enter; wait 1s", "--budget", "33.3");
  expect(release.code).toBe(0);
  expect(release.out).not.toContain("press 1");
  expect(release.out).not.toContain("warning [release]");
  expect(mj("perf-suite", "perf.json", "--write").code).toBe(0);
  expect(mj("perf-suite", "perf.json").code).toBe(0);
  expect(readFileSync(join(app, "manifest.xml"), "utf8")).not.toBe(readFileSync(join(app, "manifest-debug.xml"), "utf8"));
}, 180_000);

test("mj new won't write into a folder that has files", () => {
  const full = join(tmp, "full");
  mkdirSync(full);
  writeFileSync(join(full, "keep.txt"), "x");
  const r = Bun.spawnSync(["bun", CLI, "new", full], { cwd: tmp });
  expect(r.exitCode).toBe(1);
  expect(r.stderr.toString()).toContain("isn't empty");
  expect(readFileSync(join(full, "keep.txt"), "utf8")).toBe("x");
});

test("a watch that isn't installed gets a message that says how to get it", () => {
  const r = Bun.spawnSync(["bun", CLI, "new", join(tmp, "nowatch"), "--device", "nosuchwatch"], { cwd: tmp });
  expect(r.exitCode).toBe(1);
  expect(r.stderr.toString()).toContain(`no device files for "nosuchwatch"`);
  expect(r.stderr.toString()).toContain("SDK Manager");
});

test("mj doctor checks the setup and the app, and names the watch the app will use", () => {
  const r = Bun.spawnSync(["bun", CLI, "doctor", app, "--json"], { cwd: tmp });
  const checks = JSON.parse(r.stdout.toString()) as { name: string; status: string; detail: string }[];
  const byName = (name: string) => checks.find((c) => c.name === name);
  for (const name of ["sdk", "devices", "build and run", "app watches"]) expect(byName(name)?.status).toBe("ok");
  expect(byName("app watches")?.detail).toContain("mj uses");
  expect(checks.find((c) => c.name === "release build")).toBeUndefined();
  expect(r.exitCode).toBe(checks.some((c) => c.status === "fail") ? 1 : 0);
}, 120_000);

test("mj doctor fails an app whose manifest names a watch that isn't installed", () => {
  const broken = join(tmp, "broken");
  mkdirSync(broken);
  writeFileSync(join(broken, "manifest.xml"), '<iq:manifest xmlns:iq="http://www.garmin.com/xml/connectiq"><iq:application id="0" type="watch-app" entry="BApp"><iq:products><iq:product id="nosuchwatch"/></iq:products></iq:application></iq:manifest>');
  const r = Bun.spawnSync(["bun", CLI, "doctor", broken], { cwd: tmp });
  expect(r.exitCode).toBe(1);
  expect(r.stdout.toString()).toMatch(/fail\s+app watches\s+not installed: nosuchwatch/);
  expect(r.stdout.toString()).toMatch(/warn\s+release build/);
}, 120_000);

test("--build --release runs the release it just built, even with no debug build", () => {
  const fresh = join(tmp, "fresh");
  expect(Bun.spawnSync(["bun", CLI, "new", fresh], { cwd: tmp }).exitCode).toBe(0);
  const r = Bun.spawnSync(["bun", CLI, "run", fresh, "wait 1s; press enter; wait 500ms; expect view.mPresses == 1", "--build", "--release"], { cwd: tmp });
  expect(r.exitCode).toBe(0);
  expect(r.stdout.toString()).not.toContain("press 1");
  expect(existsSync(join(fresh, "bin", "release", "Fresh.prg"))).toBe(true);
}, 120_000);

test("a manifest's commented-out watches don't count, and attributes may use either quote", () => {
  const dir = join(tmp, "commented");
  mkdirSync(dir);
  writeFileSync(join(dir, "manifest.xml"), `<iq:manifest xmlns:iq="http://www.garmin.com/xml/connectiq"><iq:application id='0' type = 'watch-app' entry="CApp"><iq:products>
    <!-- <iq:product id="nosuchwatch"/> -->
    <iq:product id = '${DEFAULT_DEVICE}'/></iq:products></iq:application></iq:manifest>`);
  const m = readManifest(join(dir, "manifest.xml"));
  expect(m?.products).toEqual([DEFAULT_DEVICE]);
  expect(m?.type).toBe("watch-app");
});

const manifestOf = (dir: string, file = "manifest.xml") => /id="([0-9a-f]{32})".*?entry="(\w+)"/.exec(readFileSync(join(dir, file), "utf8"))!.slice(1);
const run = (cwd: string, ...args: string[]) => {
  const r = Bun.spawnSync(["bun", CLI, ...args], { cwd });
  return { code: r.exitCode, text: r.stdout.toString() + r.stderr.toString() };
};

test("mj new --from makes a demo into a separate app that builds, plays and exports outside the repo", () => {
  const demo = join(import.meta.dir, "..", "demos", "firebridge"), copy = join(tmp, "ice-bridge");
  const made = run(tmp, "new", copy, "--from", "firebridge");
  expect(made.text).toContain("made Ice Bridge from the firebridge demo");
  expect(made.text).toContain("bake.ts");
  const ids = ["manifest.xml", "manifest-debug.xml"].map((f) => manifestOf(copy, f)[0]);
  expect(new Set([...ids, ...["manifest.xml", "manifest-debug.xml"].map((f) => manifestOf(demo, f)[0])]).size).toBe(4);
  expect(manifestOf(copy)[1]).toBe("IceBridgeApp");
  expect(readFileSync(join(copy, "resources", "strings", "strings.xml"), "utf8")).toContain(">Ice Bridge Debug<");
  expect(run(copy, "build", ".").text).toContain("IceBridge.prg");
  expect(run(copy, "run", ".", "wait 1s; tap 330 280; wait 500ms; shot out/start.png", "--quiet").code).toBe(0);
  expect(run(copy, "web", ".", "out/page.html", "--build", "--release").code).toBe(0);
  expect(readFileSync(join(copy, "out", "page.html"), "utf8")).toContain("<title>Ice Bridge</title>");
}, 180_000);

test("a demo that borrows another demo's files brings them along", () => {
  const copy = join(tmp, "harbour");
  expect(run(tmp, "new", copy, "--from", "tilewind-3d", "--name", "Harbour Town").code).toBe(0);
  expect(readFileSync(join(copy, "monkey.jungle"), "utf8")).not.toContain("../");
  const built = run(copy, "build", ".");
  expect(built.text).toContain("HarbourTown.prg");
  expect(built.code).toBe(0);
}, 120_000);

test("mj new --from names the demos it can copy, and won't take --type or --device", () => {
  const unknown = run(tmp, "new", join(tmp, "x"), "--from", "nosuchdemo");
  expect(unknown.code).toBe(1);
  expect(unknown.text).toContain("firebridge");
  expect(run(tmp, "new", join(tmp, "x"), "--from", "firebridge", "--type", "watchface").text).toContain("keeps the demo's type");
  expect(run(tmp, "new", join(tmp, "x"), "--from", "firebridge", "--name", "Fire & Ice").text).toContain("compiler refuses &");
  expect(existsSync(join(tmp, "x"))).toBe(false);
});

test("a new data field's distance leaves its label whole, and a long distance fits the screen", () => {
  const field = join(tmp, "field"), view = join(field, "source", "FieldView.mc");
  expect(Bun.spawnSync(["bun", CLI, "new", field, "--type", "datafield"], { cwd: tmp }).exitCode).toBe(0);
  const shoot = (name: string) => {
    const prg = join(tmp, `${name}.prg`);
    expect(Bun.spawnSync(["bun", CLI, "build", field, "--out", prg], { cwd: tmp }).exitCode).toBe(0);
    const s = new Session(prg).start();
    s.run("timer start; state speed 350; wait 65s");
    return s.sim.screenshot();
  };
  const whole = shoot("whole");
  const source = readFileSync(view, "utf8"), labelOnly = source.replace(/^.*drawText\(.*\bkm, .*$/m, "");
  expect(labelOnly).not.toBe(source);
  writeFileSync(view, labelOnly);
  const label = shoot("label");
  const lit = (px: Uint32Array) => [...px.keys()].filter((i) => (px[i]! & 0xffffff) !== 0);
  const labelPixels = lit(label.px), wholePixels = lit(whole.px);
  expect(labelPixels.length).toBeGreaterThan(0);
  expect(wholePixels.length).toBeGreaterThan(labelPixels.length);
  expect(labelPixels.filter((i) => whole.px[i] !== label.px[i])).toEqual([]);
  expect(wholePixels.filter((i) => i % whole.w === 0 || i % whole.w === whole.w - 1)).toEqual([]);
}, 120_000);
