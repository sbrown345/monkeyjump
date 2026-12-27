import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Session, splitSteps } from "../session.ts";
import type { PhoneOptions } from "../sim/phone.ts";
import type { SimOptions } from "../sim/sim.ts";
import { useFontDir } from "../toybox/graphics.ts";
import { fromBase64, unpackApp } from "../web/bundle.ts";
import { reportZip } from "../web/debug/report.ts";
import { packWebApp } from "../web/export.ts";
import { bundledApi, launcher } from "../web/launch.ts";
import type { PageSettings } from "../web/settings.ts";
import { Deck, tooLong } from "../web/tape.ts";

const MARK_EVERY_US = 500_000;
const RANDOM_SEED = 12345;
const NOT_ON_THE_TAPE = new Set(["relaunch", "open", "glance", "restore", "notification", "phone", "replay", "storage"]);

export interface DemoOptions extends Pick<SimOptions, "deviceId" | "ciq" | "storage" | "watch" | "mic"> {
  title: string;
  controls?: PageSettings["controls"];
  phone?: PhoneOptions;
  garminFonts: boolean;
}

export interface Demo { session: Session; standIns: string[]; garminFonts: string[]; save(path: string): string }

export function checkDemoScript(script: string) {
  for (const step of splitSteps(script)) {
    const [cmd = "", first] = step.split(/\s+/);
    if (/^\d+:/.test(step)) throw new Error(`--demo follows one watch, so it can't take "${step}"`);
    if (NOT_ON_THE_TAPE.has(cmd) && (cmd !== "storage" || first === "set" || first === "delete")) throw new Error(`--demo can't record "${step}" yet${cmd === "storage" ? ": give the app its saved data with --seed" : ""}`);
  }
}

// Runs the app as a page would, fonts included, so what this run draws is what the player of the file draws.
export function startDemo(prgPath: string, { title, controls, phone, garminFonts, ...options }: DemoOptions): Demo {
  const plain = new Session(prgPath, { ...options, phone, logFile: false }).sim;
  const packed = packWebApp(plain, { title, page: { controls }, garminFonts, ciq: options.ciq, storage: options.storage, watch: options.watch, mic: options.mic, link: phone });
  const app = unpackApp(packed.app), { info } = app;
  const dir = mkdtempSync(join(tmpdir(), "mj-demo-"));
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
  const launch = launcher(app, dir, writeFileSync);
  useFontDir(dir);
  const deck = new Deck(launch);
  deck.act(0, "open", { epochS: plain.epochS, timezone: plain.watch.timezone, randomSeed: RANDOM_SEED });
  if (info.link) deck.act(0, "phone", info.link);
  const sim = deck.sim(0)!, run = sim.runUntil.bind(sim);
  const session = new Session(prgPath, { profile: sim.profile, ...bundledApi(info), ciq: options.ciq, logFile: false }, sim);
  session.record = (action) => {
    const entries = deck.tape.length;
    try { return deck.act(0, ...action); }
    catch (e) {
      deck.tape.length = entries;
      throw e;
    }
  };
  let markedUs = 0, elapsing = false;
  sim.runUntil = (untilUs, stop) => {
    if (sim.exited && !sim.crash && !elapsing) {
      if (stop?.()) return;
      elapsing = true;
      try { deck.act(0, "elapse closed", untilUs); }
      finally { elapsing = false; }
      return;
    }
    run(untilUs, () => {
      if (sim.clock - markedUs >= MARK_EVERY_US) {
        markedUs = sim.clock;
        deck.mark();
      }
      return !!stop?.();
    });
  };
  return {
    session, standIns: packed.standIns.map((f) => f.font), garminFonts: packed.garminFonts,
    save(path) {
      const file = resolve(path), end = deck.now, said = sim.log.map(({ ms, text }) => ({ atMs: ms, text }));
      if (tooLong(deck.tape, end)) throw new Error("This run is too long to play again");
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, reportZip({ info, sim, tape: deck.tape, end, said, shot: null, spot: null, wrong: "Recorded by a script with mj run --demo. Nothing is reported wrong." }, path, fromBase64(packed.app), [sim.screenshot().toPNG()]));
      return file;
    },
  };
}
