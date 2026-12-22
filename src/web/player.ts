import "./node/buffer.ts";
import { useApi } from "../api/apimir.ts";
import { Simulator } from "../sim/sim.ts";
import { type AppInfo, unpackApp } from "./bundle.ts";
import { bundledApi, type Launch, launcher, pageFontDir } from "./launch.ts";
import { files } from "./node/fs.ts";

export interface Player {
  info: AppInfo;
  launch: Launch;
  forTests?: () => Simulator;
}

export function openApp(packed: string): Player {
  const app = unpackApp(packed), { info, tests } = app;
  useApi(info.api);
  return {
    info,
    launch: launcher(app, pageFontDir(), (path, bytes) => files.set(path, bytes)),
    ...(tests && {
      forTests() {
        const sim = new Simulator(tests, { profile: info.profile, ...bundledApi(info), ciq: info.ciq, logFile: false });
        sim.prg.lines = info.debug?.tests?.lines ?? [];
        return sim;
      },
    }),
  };
}
