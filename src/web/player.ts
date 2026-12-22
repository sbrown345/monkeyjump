import "./node/buffer.ts";
import { join } from "node:path";
import { useApi } from "../api/apimir.ts";
import { useApiSymbols } from "../prg/debugxml.ts";
import { ciqHome } from "../sim/profile.ts";
import { Simulator } from "../sim/sim.ts";
import { setWatch } from "../sim/watch.ts";
import { type AppInfo, unpackApp } from "./bundle.ts";
import { files } from "./node/fs.ts";

export interface Visitor {
  epochS: number;
  timezone: string;
  randomSeed: number;
  storage?: Record<string, unknown>;
}

export interface Player {
  info: AppInfo;
  launch(visitor: Visitor, beside?: Simulator): Simulator;
  forTests?: () => Simulator;
}

export function openApp(packed: string): Player {
  const { info, prg, tests, fonts } = unpackApp(packed);
  const { profile } = info;
  useApi(info.api);
  useApiSymbols(profile.id, new Map(info.apiSymbols));
  const fontDir = join(ciqHome(), "Fonts");
  for (const [name, bytes] of Object.entries(fonts)) files.set(join(fontDir, name), bytes);
  for (const font of profile.fonts) font.file = join(fontDir, font.file);
  return {
    info,
    launch({ epochS, timezone, randomSeed, storage = info.storage }, beside) {
      const sim = new Simulator(prg, { profile, ciq: info.ciq, storage, randomSeed, logFile: false });
      if (info.debug) Object.assign(sim.prg, { lines: info.debug.lines, locals: info.debug.locals });
      sim.randomSalt = String(randomSeed);
      sim.epochS = epochS;
      if (beside) Object.assign(sim, { air: beside.air, clock: beside.clock, epochS: beside.epochS });
      setWatch(sim, "timezone", timezone);
      for (const [key, value] of info.watch ?? []) setWatch(sim, key, value);
      return sim;
    },
    ...(tests && {
      forTests() {
        const sim = new Simulator(tests, { profile, ciq: info.ciq, logFile: false });
        sim.prg.lines = info.debug?.tests?.lines ?? [];
        return sim;
      },
    }),
  };
}
