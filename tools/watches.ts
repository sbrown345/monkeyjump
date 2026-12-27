#!/usr/bin/env bun
// Tries every watch installed in Garmin's SDK Manager and records what runs, for docs/watches.md.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { newApp } from "../src/app/new.ts";
import { readManifest } from "../src/app/project.ts";
import { buildAsync } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import { hasButton, installedDevices, loadProfile, type Profile } from "../src/sim/profile.ts";
import { readPacket } from "../src/web/controller.ts";

const ROOT = join(import.meta.dir, "..");
export const RESULTS = join(ROOT, "profiles", "watches.json");
const AT_ONCE = 4;
const WATCH_BUTTONS = ["enter", "up", "down", "back"];

export const NO_FONTS = "fonts missing on the computer that checked";
/** "ok", NO_FONTS, or what went wrong. */
type Result = string;
export interface WatchResult {
  id: string; name: string; width: number; height: number; round: boolean; display: string; touch: boolean; buttons: string[];
  appKb: number; ciq: string;
  newApp: Result; selfTest: Result; link: Result;
}

const scratch = mkdtempSync(join(tmpdir(), "mj-watches-"));

function copyForEveryWatch(app: string, devices: string[], minApiLevel?: string): string {
  const dir = join(scratch, basename(app)), path = join(dir, "manifest.xml");
  cpSync(join(ROOT, app), dir, { recursive: true, filter: (file) => basename(file) !== "bin" });
  let xml = readFileSync(path, "utf8").replace(/<iq:products>[\s\S]*<\/iq:products>/, `<iq:products>${devices.map((id) => `<iq:product id="${id}"/>`).join("")}</iq:products>`);
  if (minApiLevel) xml = xml.replace(/minApiLevel="[^"]*"/, `minApiLevel="${minApiLevel}"`);
  writeFileSync(path, xml);
  return dir;
}

async function attempt(dir: string, device: string, play: (session: Session) => string | undefined, bleFile?: string): Promise<Result> {
  const built = await buildAsync(dir, { device, out: join(scratch, "out", basename(dir), device, "App.prg") });
  if (!built.ok) return `no build: ${(built.errors[0]?.message ?? built.raw).replace(/^.*\.xml: /, "").replaceAll(`'${device}'`, "it").split(". ")[0]}`;
  const session = new Session(built.prg, { deviceId: device, ...(bleFile && { bleFile }) }).start();
  if (session.sim.profile.id !== device) throw new Error(`simulated ${session.sim.profile.id} instead of ${device}`);
  const wrong = play(session), { crash } = session.sim;
  if (crash && /ENOENT.*Fonts/.test(crash.detail)) return NO_FONTS;
  return crash ? `${crash.kind}: ${crash.detail}` : wrong ?? "ok";
}

function pressEverything({ sim }: Session, buttons: string[]): string | undefined {
  sim.runFor(1500);
  for (const button of buttons) {
    if (sim.exited) break;
    sim.pressKey(button);
    sim.runFor(300);
  }
  return sim.frameCount ? undefined : "drew nothing";
}

const expected = readFileSync(join(ROOT, "fixtures/basic/expected-garmin.txt"), "utf8").trim().split("\n");
const aboutTheScreen = (line: string) => line.startsWith("DEVICE ");
function sameAsGarmin({ sim }: Session): string | undefined {
  sim.runFor(1500);
  const wrong = expected.filter((line, i) => !aboutTheScreen(line) && sim.log[i]?.text !== line);
  return wrong.length ? `${wrong.length} of ${expected.length} lines differ, first: ${wrong[0]}` : undefined;
}

function sendsInput({ sim }: Session, { width, height, touch }: Profile, buttons: string[]): string | undefined {
  const heard: string[] = [], wrong: string[] = [];
  sim.onBleWrite = (_, packet) => { for (const e of readPacket(packet).events) if (e.kind !== "move" || heard.at(-1) !== "move") heard.push("button" in e ? `${e.kind} ${e.button}` : e.kind); };
  const expect = (what: string, wanted: string[], waitMs = 300) => {
    sim.runFor(waitMs);
    if (heard.splice(0).join() !== wanted.join()) wrong.push(what);
  };
  sim.runFor(300);
  sim.pressKey("enter");
  expect("connecting", ["screen"], 1200);
  for (const button of buttons) {
    sim.pressKey(button);
    expect(button, [`press ${button}`, `release ${button}`]);
  }
  if (touch) {
    sim.tap(width * 0.3, height * 0.7);
    expect("a tap", ["land", "lift"]);
    sim.dragPath([[width * 0.2, height / 2], [width * 0.8, height / 2]], 400);
    expect("a drag", ["land", "move", "lift"], 700);
  }
  return wrong.length ? `didn't send ${wrong.join(", ")}` : undefined;
}

export interface Watches { sdk: string; checked: string; minLinkApi: string; watches: WatchResult[] }

async function main() {
  const devices = installedDevices().sort(), link = copyForEveryWatch("controller", devices), selfTest = copyForEveryWatch("fixtures/basic", devices, "1.2.0"), ble = join(scratch, "ble.json");
  writeFileSync(ble, JSON.stringify({ devices: [{ name: "mj", services: [{ uuid: "6d6a0001-6c69-4e6b-8000-00805f9b34fb", characteristics: [{ uuid: "6d6a0002-6c69-4e6b-8000-00805f9b34fb" }] }] }] }));
  const watches: WatchResult[] = [], waiting = [...devices.entries()];
  const tryNext = async (): Promise<void> => {
    const next = waiting.shift();
    if (!next) return;
    const [place, id] = next;
    const profile = loadProfile(id), buttons = WATCH_BUTTONS.filter((b) => hasButton(profile, b));
    const { name, width, height, round, display, touch, ciqVersion: ciq } = profile;
    const own = newApp(join(scratch, "new", id), { devices: [id], name: "NewApp" });
    const watch: WatchResult = {
      id, name, width, height, round, display, touch, buttons, appKb: Math.round(profile.memory.watchApp! / 1024), ciq,
      newApp: await attempt(own.dir, id, (s) => pressEverything(s, buttons)),
      selfTest: await attempt(selfTest, id, sameAsGarmin),
      link: await attempt(link, id, (s) => sendsInput(s, profile, buttons), ble),
    };
    console.log([id, watch.newApp, watch.selfTest, watch.link].join(" | "));
    watches[place] = watch;
    return tryNext();
  };
  await Promise.all(Array.from({ length: AT_ONCE }, tryNext));
  writeFileSync(RESULTS, JSON.stringify({ sdk: readSdk(), checked: new Date().toISOString().slice(0, 10), minLinkApi: readManifest(join(ROOT, "controller/manifest.xml"))!.minApiLevel, watches }, null, 1) + "\n");
}

function readSdk(): string {
  const text = Bun.spawnSync([process.execPath, join(ROOT, "src/cli.ts"), "doctor", "--json"]).stdout.toString();
  return /connectiq-sdk-\w+-(\d+\.\d+\.\d+)/.exec(text)?.[1] ?? "unknown";
}

if (import.meta.main) {
  try { await main(); }
  finally { rmSync(scratch, { recursive: true, force: true }); }
}
