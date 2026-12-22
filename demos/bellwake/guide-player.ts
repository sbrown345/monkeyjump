import { MFloat } from "../../src/vm/values.ts";
import { openApp } from "../../src/web/player.ts";

export interface Pose {
  x: number;
  z: number;
  heading: number;
  stride: number;
  step: number;
}

export function openGuide(app: string, capture: (layer: string, pixels: Uint32Array) => void) {
  const sim = openApp(app).launch({ epochS: 0, timezone: "UTC", randomSeed: 1 });
  sim.start();
  if (!sim.shown) throw new Error(sim.crash?.detail ?? "Bellwake did not open");
  const view = sim.shown;
  sim.onPrint = ({ text }) => capture(text, sim.screen.px);

  const float = (n: number) => new MFloat(Math.fround(n));
  return ({ x, z, heading, stride, step }: Pose) => {
    sim.invoke(view, "guidePose", [float(x), float(z), float(heading), stride, step]);
    sim.renderFrame();
    if (sim.crash) throw new Error(sim.crash.detail);
    sim.log.length = 0;
    capture("sprites", sim.screen.px);
    return sim.screenshot().px;
  };
}
