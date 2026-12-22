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
  launch(visitor: Visitor): Simulator;
}

export function handlesMenu({ prg, vm }: Simulator): boolean {
  return [...prg.classdefs.values()].some((c) => c.fields.some((f) => vm.symName(f.sym) === "onMenu"));
}

export function openApp(packed: string): Player {
  const { info, prg, fonts } = unpackApp(packed);
  const { profile } = info;
  useApi(info.api);
  useApiSymbols(profile.id, new Map(info.apiSymbols));
  const fontDir = join(ciqHome(), "Fonts");
  for (const [name, bytes] of Object.entries(fonts)) files.set(join(fontDir, name), bytes);
  for (const font of profile.fonts) font.file = join(fontDir, font.file);
  return {
    info,
    launch({ epochS, timezone, randomSeed, storage = info.storage }) {
      const sim = new Simulator(prg, { profile, ciq: info.ciq, storage, randomSeed, logFile: false });
      if (info.debug) Object.assign(sim.prg, { lines: info.debug.lines, locals: info.debug.locals });
      sim.randomSalt = String(randomSeed);
      sim.epochS = epochS;
      setWatch(sim, "timezone", timezone);
      for (const [key, value] of info.watch ?? []) setWatch(sim, key, value);
      return sim;
    },
  };
}
