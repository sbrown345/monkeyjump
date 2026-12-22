import "./node/buffer.ts";
import { useApi } from "../api/apimir.ts";
import { Simulator } from "../sim/sim.ts";
import { type AppInfo, unpackApp, unpackAside, type WebApp } from "./bundle.ts";
import { bundledApi, type Launch, launcher, pageFontDir } from "./launch.ts";
import { files } from "./node/fs.ts";

export interface Player {
  info: AppInfo;
  launch: Launch;
  forTests?: () => Simulator;
}

export const openApp = (packed: string): Player => playerOf(unpackApp(packed));
export const openAside = async (packed: Uint8Array): Promise<Player> => playerOf(await unpackAside(packed));

function playerOf(app: WebApp): Player {
  const { info, tests } = app;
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
