import { join } from "node:path";
import { useApi } from "../api/apimir.ts";
import { useApiSymbols } from "../prg/debugxml.ts";
import type { Prg } from "../prg/reader.ts";
import { ciqHome } from "../sim/profile.ts";
import { Simulator } from "../sim/sim.ts";
import { setWatch } from "../sim/watch.ts";
import { launchFromNotification, type NotificationLaunch } from "../toybox/background.ts";
import type { WebApp } from "./bundle.ts";

export interface Visitor {
  epochS: number;
  timezone: string;
  randomSeed: number;
  storage?: Record<string, unknown>;
  notification?: NotificationLaunch;
}

export type Launch = (visitor: Visitor, beside?: Simulator) => Simulator;

export const pageFontDir = () => join(ciqHome(), "Fonts");

export function launcher({ info, prg, fonts }: WebApp, fontDir: string, keepFont: (path: string, bytes: Uint8Array) => void, debug: Pick<Prg, "lines" | "locals"> | undefined = info.debug): Launch {
  const { profile } = info;
  useApi(info.api);
  useApiSymbols(profile.id, new Map(info.apiSymbols));
  for (const [name, bytes] of Object.entries(fonts)) keepFont(join(fontDir, name), bytes);
  for (const font of profile.fonts) font.file = join(fontDir, font.file);
  return ({ epochS, timezone, randomSeed, storage = info.storage, notification }, beside) => {
    const sim = new Simulator(prg, { profile, ciq: info.ciq, storage, randomSeed, logFile: false });
    if (debug) Object.assign(sim.prg, { lines: debug.lines, locals: debug.locals });
    sim.randomSalt = String(randomSeed);
    sim.epochS = epochS;
    if (beside) Object.assign(sim, { air: beside.air, clock: beside.clock, epochS: beside.epochS });
    setWatch(sim, "timezone", timezone);
    for (const [key, value] of info.watch ?? []) setWatch(sim, key, value);
    if (notification) {
      launchFromNotification(sim, notification.data);
      sim.sys.messages.push(notification.message);
    }
    return sim;
  };
}
