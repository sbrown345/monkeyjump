import { isWatchDate } from "../sim/watch.ts";
import { button, h } from "./debug/dom.ts";

const MINUTE = 60, HOUR = 3600, HALF_DAY = 12 * HOUR, DAY = 24 * HOUR;
const TURN_DEG = 360, HOUR_DEG = 30, MINUTE_DEG = 6;
const HOUR_REACH = 0.58;
const TIME_TYPED = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;
const DATE_TYPED = /^\d{4}-\d\d-\d\d$/;

export type Hand = "hour" | "minute";

type WatchLocalS = number;
const localOf = (iso: string): WatchLocalS => Date.parse(`${iso}Z`) / 1000;
const isoOf = (at: WatchLocalS) => new Date(at * 1000).toISOString().slice(0, 19);

// The watch's zone can put its date a day either side of UTC's.
const holds = (at: WatchLocalS) => isWatchDate(at - DAY) && isWatchDate(at + DAY);

const nearest = (steps: number, around: number) => steps - Math.round(steps / around) * around;

// A press picks a place on the face in the same half day or hour. A drag takes the short way round, so passing 12 carries on into the next one.
export function pointed(at: WatchLocalS, hand: Hand, deg: number, dragging: boolean): WatchLocalS {
  if (hand === "minute") {
    const now = Math.floor((at % HOUR) / MINUTE), to = Math.round(deg / MINUTE_DEG) % 60;
    return at + (dragging ? nearest(to - now, 60) : to - now) * MINUTE;
  }
  const now = Math.floor((at % HALF_DAY) / HOUR), past = (at % HOUR) / HOUR, to = (Math.round(deg / HOUR_DEG - past) + 12) % 12;
  return at + (dragging ? nearest(to - now, 12) : to - now) * HOUR;
}

function svg(tag: string, attributes: Record<string, string | number>, ...children: (Node | string)[]): SVGElement {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) e.setAttribute(name, String(value));
  e.append(...children);
  return e;
}

const spot = (deg: number, r: number) => ({ x: r * Math.sin((deg * Math.PI) / 180), y: -r * Math.cos((deg * Math.PI) / 180) });

export class Clock {
  readonly root: HTMLElement;
  private at: WatchLocalS = 0;
  private held: Hand | null = null;
  private hands: Record<Hand | "second", SVGElement>;
  private face: SVGElement;
  private time = h("input", { spellcheck: false, ariaLabel: "Time, such as 07:30", inputMode: "numeric" });
  private date = h("input", { spellcheck: false, ariaLabel: "Date, such as 2026-12-31", inputMode: "numeric" });
  private weekday = h("output");
  private half = button("", () => this.move(this.at + (this.at % DAY < HALF_DAY ? HALF_DAY : -HALF_DAY)), "Switch between morning and afternoon");

  constructor(label: string, private turn: (iso: string) => void) {
    const line = (hand: Hand | "second", length: number) => svg("g", { class: hand }, svg("line", { y1: 0, y2: -length }));
    this.hands = { hour: line("hour", 48), minute: line("minute", 74), second: line("second", 80) };
    this.face = svg("svg", { viewBox: "-100 -100 200 200", class: "face" },
      svg("circle", { r: 98, class: "dial" }),
      ...Array.from({ length: 60 }, (_, i) => {
        const outer = spot(i * MINUTE_DEG, 95), inner = spot(i * MINUTE_DEG, i % 5 ? 92 : 89);
        return svg("line", { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y, class: "tick" });
      }),
      ...Array.from({ length: 12 }, (_, i) => svg("text", spot((i + 1) * HOUR_DEG, 78), String(i + 1))),
      this.hands.hour, this.hands.minute, this.hands.second, svg("circle", { r: 4, class: "pin" }));
    this.listen();
    const typed = (input: HTMLInputElement, read: (text: string) => WatchLocalS | null) => {
      input.addEventListener("change", () => {
        const to = read(input.value.trim());
        input.classList.toggle("wrong", to === null);
        if (to !== null) this.move(to);
      });
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
      input.addEventListener("blur", () => { input.classList.remove("wrong"); this.draw(); });
    };
    typed(this.time, (text) => {
      const [, hours, minutes, seconds = 0] = TIME_TYPED.exec(text) ?? [];
      return hours ? this.at - (this.at % DAY) + Number(hours) * HOUR + Number(minutes) * MINUTE + Number(seconds) : null;
    });
    typed(this.date, (text) => {
      const day = DATE_TYPED.test(text) ? localOf(`${text}T00:00:00`) : NaN;
      return holds(day) ? day + (this.at % DAY) : null;
    });
    const step = (text: string, days: number, title: string) => button(text, () => this.move(this.at + days * DAY), title);
    this.root = h("div", { className: "clock", role: "group", ariaLabel: label }, this.face,
      h("div", { className: "digits" }, this.time, this.half, button("Now", () => turn(new Date().toISOString()), "This computer's time")),
      h("div", { className: "digits" }, step("‹", -1, "The day before"), this.date, step("›", 1, "The day after"), this.weekday));
  }

  show(iso: string) {
    if (this.held) return;
    this.at = localOf(iso);
    this.draw();
  }

  private move(to: WatchLocalS) {
    if (!holds(to)) return;
    this.at = to;
    this.draw();
    this.turn(isoOf(to));
  }

  private draw() {
    const { at } = this, iso = isoOf(at), aim = (hand: SVGElement, turns: number) => hand.setAttribute("transform", `rotate(${(turns % 1) * TURN_DEG})`);
    aim(this.hands.hour, at / HALF_DAY);
    aim(this.hands.minute, at / HOUR);
    aim(this.hands.second, at / MINUTE);
    if (document.activeElement !== this.time) this.time.value = iso.slice(11);
    if (document.activeElement !== this.date) this.date.value = iso.slice(0, 10);
    this.half.textContent = at % DAY < HALF_DAY ? "AM" : "PM";
    this.weekday.textContent = new Date(at * 1000).toLocaleDateString(undefined, { weekday: "long", timeZone: "UTC" });
  }

  private listen() {
    const { face } = this;
    const under = (e: PointerEvent) => {
      const { left, top, width, height } = face.getBoundingClientRect(), x = e.clientX - left - width / 2, y = e.clientY - top - height / 2;
      return { deg: ((Math.atan2(x, -y) * 180) / Math.PI + TURN_DEG) % TURN_DEG, hand: (Math.hypot(x, y) < (width / 2) * HOUR_REACH ? "hour" : "minute") as Hand };
    };
    const light = (hand: Hand | null) => { for (const each of ["hour", "minute"] as const) this.hands[each].classList.toggle("near", each === hand); };
    const point = (e: PointerEvent, dragging: boolean) => {
      const to = pointed(this.at, this.held!, under(e).deg, dragging);
      if (to !== this.at) this.move(to);
    };
    const drop = () => { this.held = null; light(null); };
    face.addEventListener("pointerdown", (e) => {
      if (this.held || e.button) return;
      e.preventDefault();
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      face.setPointerCapture(e.pointerId);
      this.held = under(e).hand;
      light(this.held);
      point(e, false);
    });
    face.addEventListener("pointermove", (e) => { if (this.held) point(e, true); else light(under(e).hand); });
    face.addEventListener("pointerup", drop);
    face.addEventListener("pointercancel", drop);
    face.addEventListener("pointerleave", () => { if (!this.held) light(null); });
  }
}
