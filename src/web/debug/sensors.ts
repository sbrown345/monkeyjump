import type { Profile } from "../../sim/profile.ts";
import type { Simulator } from "../../sim/sim.ts";
import type { Lean, Tilt } from "../motion.ts";
import { TiltView } from "../tilt-view.ts";
import { button, h } from "./dom.ts";

const VIEW_PX = 230;
const PLACES: Record<string, Lean> = {
  "Flat, face up": { pitch: 0, roll: 0 }, "Held up to read": { pitch: 40, roll: 0 }, "Upright": { pitch: 90, roll: 0 }, "Upside down": { pitch: -90, roll: 0 },
  "On its left edge": { pitch: 0, roll: -90 }, "On its right edge": { pitch: 0, roll: 90 }, "Face down": { pitch: 180, roll: 0 },
};
const AXES = { pitch: ["Front to back", "Lifts the 12 o'clock edge"], roll: ["Side to side", "Lowers the 3 o'clock edge"] } as const;

export interface SensorHooks { profile: Pick<Profile, "round" | "width" | "height">; tilt: Tilt; reads: boolean; screen(): HTMLCanvasElement; values: HTMLElement }

export class SensorsTab {
  readonly body: HTMLElement;
  private view: TiltView;
  private felt = h("div", { className: "felt" });
  private places = h("select", { ariaLabel: "Position" }, ...["Custom", ...Object.keys(PLACES)].map((name) => h("option", { textContent: name })));
  private inputs: { axis: keyof Lean; slide: HTMLInputElement; box: HTMLInputElement }[] = [];

  constructor(private sim: () => Simulator, private hooks: SensorHooks) {
    const { tilt, reads, values, profile: { round, width, height } } = hooks;
    this.view = new TiltView(VIEW_PX, round, width / height, { turn: ({ pitch, roll }) => tilt.layAt({ pitch: tilt.now.pitch + pitch, roll: tilt.now.roll + roll }), end() {} });
    this.view.root.addEventListener("dblclick", () => tilt.layAt(PLACES["Flat, face up"]!));
    this.places.addEventListener("change", () => { const at = PLACES[this.places.value]; if (at) tilt.layAt(at); this.places.blur(); });
    this.body = h("div", { className: "sensors" },
      h("section", { className: "orientation" },
        h("h3", { textContent: "Orientation" }),
        reads ? null : h("p", { className: "hint", textContent: "This app doesn't read the accelerometer, so tilting changes nothing in it." }),
        this.view.root,
        h("div", { className: "place" }, this.places, button("Reset", () => tilt.layAt(PLACES["Flat, face up"]!))),
        ...(Object.keys(AXES) as (keyof Lean)[]).map((axis) => this.axis(axis)), this.felt),
      values);
  }

  private axis(axis: keyof Lean): HTMLElement {
    const [label, title] = AXES[axis], { tilt } = this.hooks, set = (deg: number) => { if (Number.isFinite(deg)) tilt.layAt({ ...tilt.now, [axis]: deg }); };
    const slide = h("input", { type: "range", min: "-180", max: "179", ariaLabel: label }), box = h("input", { type: "number", min: "-180", max: "180", ariaLabel: `${label} in degrees` });
    slide.addEventListener("input", () => set(slide.valueAsNumber));
    slide.addEventListener("pointerup", () => slide.blur());
    box.addEventListener("input", () => set(box.valueAsNumber));
    this.inputs.push({ axis, slide, box });
    return h("label", { className: "axis", title }, h("span", { textContent: label }), slide, box);
  }

  show() {
    const { now } = this.hooks.tilt, whole = { pitch: Math.round(now.pitch), roll: Math.round(now.roll) };
    this.view.show(now, this.hooks.screen());
    for (const { axis, slide, box } of this.inputs) {
      slide.value = String(whole[axis]);
      if (document.activeElement !== box) box.value = String(whole[axis]);
    }
    const same = Object.entries(PLACES).find(([, at]) => Math.abs(at.pitch % 360) === Math.abs(whole.pitch) && (at.pitch === whole.pitch || Math.abs(at.pitch) === 180) && at.roll === whole.roll)?.[0];
    if (document.activeElement !== this.places) this.places.value = same ?? "Custom";
    const accel = this.sim().accelAt(this.sim().clock);
    this.felt.textContent = ["x", "y", "z"].map((name, i) => `${name} ${accel[i]}`).join("   ") + "   mg";
  }
}
