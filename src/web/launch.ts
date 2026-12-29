import { join } from "node:path";
import type { Prg } from "../prg/reader.ts";
import type { AppSystem } from "../sim/processes.ts";
import { ciqHome } from "../sim/profile.ts";
import { Simulator } from "../sim/sim.ts";
import { setWatch } from "../sim/watch.ts";
import { launchFromNotification, type NotificationLaunch } from "../toybox/background.ts";
import type { AppInfo, WebApp } from "./bundle.ts";

export interface Visitor {
  epochS: number;
  timezone: string;
  randomSeed: number;
  build?: string;
  storage?: Record<string, unknown>;
  notification?: NotificationLaunch;
  // What the watch still holds for the app from the time before.
  left?: LeftOnWatch;
}

export type LeftOnWatch = Pick<AppSystem, "registered" | "goals" | "phoneMessages" | "pendingData" | "signIn" | "signedIn">;

export const leftBy = ({ sys: { registered, goals, phoneMessages, pendingData, signIn, signedIn } }: Simulator): LeftOnWatch => structuredClone({ registered, goals, phoneMessages, pendingData, signIn, signedIn });

export type Launch = (visitor: Visitor, beside?: Simulator) => Simulator;

export const bundledApi = (info: AppInfo) => ({ api: info.api, lackingApis: info.lackingApis, apiSymbols: new Map(info.apiSymbols) });

export const pageFontDir = () => join(ciqHome(), "Fonts");

export function launcher({ info, prg, micWav, fonts }: WebApp, fontDir: string, keepFile: (path: string, bytes: Uint8Array) => void, debug: Pick<Prg, "lines" | "locals"> | undefined = info.debug): Launch {
  const { profile } = info;
  const api = bundledApi(info);
  for (const [name, bytes] of Object.entries(fonts)) keepFile(join(fontDir, name), bytes);
  const mic = micWav && join(fontDir, "mic.wav");
  if (mic) keepFile(mic, micWav);
  for (const font of profile.fonts) font.file = join(fontDir, font.file);
  // A recording from before 2026-12-29 has no list of faces: its font files are named after them.
  const faces = profile.faces ?? Object.fromEntries(Object.keys(fonts).map((name) => [name.replace(/\.ttf$|[^a-z0-9]/gi, ""), name]));
  profile.faces = Object.fromEntries(Object.entries(faces).map(([face, file]) => [face, join(fontDir, file)]));
  return ({ epochS, timezone, randomSeed, storage = info.storage, notification, left }, beside) => {
    const sim = new Simulator(prg, { profile, ...api, ciq: info.ciq, storage, mic, randomSeed, logFile: false });
    if (debug) Object.assign(sim.prg, { lines: debug.lines, locals: debug.locals });
    sim.randomSalt = String(randomSeed);
    sim.epochS = epochS;
    if (beside) Object.assign(sim, { air: beside.air, clock: beside.clock, epochS: beside.epochS });
    setWatch(sim, "timezone", timezone, false);
    for (const [key, value] of info.watch ?? []) setWatch(sim, key, value, false);
    if (left) Object.assign(sim.sys, structuredClone(left));
    if (notification) {
      launchFromNotification(sim, notification.data);
      sim.sys.messages.push(notification.message);
    }
    return sim;
  };
}
