import { Session } from "../session.ts";
import type { Simulator } from "../sim/sim.ts";
import type { MObj } from "../vm/values.ts";

export function openProbe(prg: string, device: string): { sim: Simulator; view: MObj } {
  const { sim } = new Session(prg, { deviceId: device }).start();
  const probeView = () => sim.views.find((v) => v.view.cls.name === "ProbeView")?.view;
  sim.runUntil(sim.clock + 600e6, () => probeView() !== undefined);
  const view = probeView();
  if (!view) throw new Error("probe did not start in the simulator");
  return { sim, view };
}
