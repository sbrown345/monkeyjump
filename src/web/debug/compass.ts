import { h } from "./dom.ts";

const SIZE = 150, MIDDLE = SIZE / 2, RIM = MIDDLE - 6;
const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const TICKS = 36;

const whole = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;

function drawn(tag: string, attributes: Record<string, string | number>, text = ""): SVGElement {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) e.setAttribute(name, String(value));
  e.textContent = text;
  return e;
}

// The way 12 o'clock points: a fixed rose with a hand on it to turn.
export class Compass {
  readonly body: HTMLElement;
  private hand = drawn("path", { class: "hand", d: `M${MIDDLE} ${MIDDLE - RIM + 20}l9 30h-18z` });
  private box = h("input", { type: "number", min: "-1", max: "360", ariaLabel: "Heading in degrees" });
  private said = h("output");

  constructor(turn: (deg: number) => void) {
    const face = drawn("svg", { viewBox: `0 0 ${SIZE} ${SIZE}`, width: SIZE, height: SIZE, class: "rose" }), at = (deg: number, r: number) => [MIDDLE + r * Math.sin((deg * Math.PI) / 180), MIDDLE - r * Math.cos((deg * Math.PI) / 180)] as const;
    face.append(drawn("circle", { cx: MIDDLE, cy: MIDDLE, r: RIM }));
    for (let i = 0; i < TICKS; i++) {
      const deg = (i * 360) / TICKS, [x1, y1] = at(deg, RIM - 5), [x2, y2] = at(deg, RIM);
      face.append(drawn("path", { d: `M${x1} ${y1}L${x2} ${y2}` }));
    }
    for (const [i, name] of POINTS.entries()) if (name.length === 1) {
      const [x, y] = at(i * 45, RIM - 13);
      face.append(drawn("text", { x, y, class: name }, name));
    }
    face.append(this.hand, drawn("circle", { cx: MIDDLE, cy: MIDDLE, r: 4, class: "hub" }));
    const follow = (e: PointerEvent) => {
      const { left, top, width, height } = face.getBoundingClientRect();
      turn(whole((Math.atan2(e.clientX - left - width / 2, top + height / 2 - e.clientY) * 180) / Math.PI));
    };
    face.addEventListener("pointerdown", (e) => { face.setPointerCapture(e.pointerId); follow(e); });
    face.addEventListener("pointermove", (e) => { if (face.hasPointerCapture(e.pointerId)) follow(e); });
    this.box.addEventListener("input", () => { if (Number.isFinite(this.box.valueAsNumber)) turn(whole(this.box.valueAsNumber)); });
    this.body = h("div", { className: "compass" }, face, h("label", {}, this.box, "°", this.said));
  }

  show(radians: number) {
    const deg = whole((radians * 180) / Math.PI);
    this.hand.setAttribute("transform", `rotate(${deg} ${MIDDLE} ${MIDDLE})`);
    if (document.activeElement !== this.box) this.box.value = String(deg);
    this.said.textContent = `${POINTS[Math.round(deg / 45) % 8]}   ${radians.toFixed(2)} rad`;
  }
}
