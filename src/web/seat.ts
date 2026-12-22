import { roundSpans } from "../gfx/canvas.ts";
import { hasButton, type Profile } from "../sim/profile.ts";
import { type Simulator, valueToJson } from "../sim/sim.ts";
import type { AppKind } from "./app-facts.ts";
import { recall, remember } from "./remember.ts";
import type { Action } from "./tape.ts";

export const KEY_CAPS: Record<string, string[]> = { light: ["L"], up: ["↑"], down: ["↓"], enter: ["Enter", "Ctrl"], back: ["Esc", "Backspace"] };
export const SCREEN_SIDES: Record<string, number> = { ArrowLeft: 0.2, ArrowRight: 0.8 };
const RIM_PX = 3;
const NO_POINTER = -1;
const DOWN_SHORTCUT_MS = 600;
const JOGGING_M_PER_S = 2.8;

export interface SeatOptions {
  profile: Profile;
  title: string;
  controls: Record<string, string>;
  menuKey: string | undefined;
  storageKey: string;
  kind: AppKind;
  act(seat: Seat, ...action: Action): void;
  touched(seat: Seat): void;
  restart(seat: Seat): void;
  openFromGlance(seat: Seat): void;
}

// The simulator blacks out the pixels outside a round screen. Enlarged, that staircase shows inside the page's smooth
// edge, so each pixel just outside takes the colour of the nearest one inside.
function rimPixels(w: number, h: number): { at: number; from: number }[] {
  const spans = roundSpans(w, h), rim: { at: number; from: number }[] = [];
  const inside = (x: number, y: number) => x >= spans[y * 2]! && x < spans[y * 2 + 1]!;
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const away = Math.hypot(x - cx, y - cy);
      if (inside(x, y) || away > w / 2 + RIM_PX) continue;
      for (let r = away; r > 0; r -= 0.5) {
        const nx = Math.round(cx + ((x - cx) * r) / away), ny = Math.round(cy + ((y - cy) * r) / away);
        if (!inside(nx, ny)) continue;
        rim.push({ at: y * w + x, from: ny * w + nx });
        break;
      }
    }
  }
  return rim;
}

let rim: { at: number; from: number }[] | null = null;

function line(tag: string, text: string, className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

// One watch on the page: its screen, buttons and message, and the simulator behind them.
export class Seat {
  readonly screen: HTMLCanvasElement;
  sim!: Simulator;
  private message: HTMLButtonElement;
  private context: CanvasRenderingContext2D;
  private drawn = -1;
  private savedWrites = 0;
  private held = new Map<string, () => void>();
  private finger: number | null = null;

  constructor(readonly root: HTMLElement, private options: SeatOptions) {
    const { profile } = options;
    this.screen = root.querySelector<HTMLCanvasElement>(".screen")!;
    this.message = root.querySelector<HTMLButtonElement>(".message")!;
    this.context = this.screen.getContext("2d")!;
    this.screen.width = profile.width;
    this.screen.height = profile.height;
    this.screen.classList.toggle("round", profile.round);
    root.addEventListener("pointerdown", () => options.touched(this), true);
    this.message.addEventListener("click", () => options.restart(this));
    for (const button of root.querySelectorAll<HTMLButtonElement>("[data-key]")) this.wire(button);
    this.listen();
  }

  get down() { return !this.message.hidden; }

  private act(...action: Action) { this.options.act(this, ...action); }

  use(sim: Simulator) {
    this.held.clear();
    this.finger = null;
    for (const button of this.root.querySelectorAll("[data-key].down")) button.classList.remove("down");
    this.message.hidden = true;
    this.sim = sim;
    this.drawn = -1;
    this.savedWrites = 0;
  }

  show(text: string) {
    this.message.textContent = text;
    this.message.hidden = false;
  }

  storageNow() { return Object.fromEntries([...this.sim.storage].map(([k, v]) => [k, valueToJson(v)])); }

  stored(otherwise: Record<string, unknown> | undefined) {
    return recall(this.options.storageKey, (saved) => JSON.parse(saved) as Record<string, unknown>, otherwise);
  }

  save() { remember(this.options.storageKey, () => JSON.stringify(this.storageNow())); }

  saveIfWritten() {
    if (this.sim.storageWrites === this.savedWrites) return;
    this.savedWrites = this.sim.storageWrites;
    this.save();
  }

  paintIfDrawn(always: boolean): boolean {
    if (!always && this.sim.frameCount === this.drawn) return false;
    this.drawn = this.sim.frameCount;
    this.paint();
    return true;
  }

  private paint() {
    const { profile } = this.options, { px, w, h } = this.sim.screenshot(), whole = w === profile.width && h === profile.height;
    const image = this.context.createImageData(w, h);
    const out = new Uint32Array(image.data.buffer);
    for (let i = 0; i < px.length; i++) {
      const c = px[i]!;
      out[i] = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >>> 16) & 255);
    }
    rim ??= profile.round ? rimPixels(profile.width, profile.height) : [];
    if (whole) for (const { at, from } of rim) out[at] = out[from]!;
    else this.context.clearRect(0, 0, profile.width, profile.height);
    this.context.putImageData(image, (profile.width - w) >> 1, (profile.height - h) >> 1);
  }

  private buttonFor(key: string) { return this.root.querySelector(`[data-key="${key}"]`); }

  press(key: string) {
    if (this.held.has(key) || this.down || !hasButton(this.options.profile, key)) return;
    const { sim } = this, pressedUs = sim.clock;
    if (this.showsGlance) return key === "enter" ? this.options.openFromGlance(this) : undefined;
    if (sim.sleeping) this.act("wake");
    const taken = this.options.kind === "field" && this.runActivity(key);
    if (!taken) this.act("press", key);
    // On the watch a held DOWN leaves the app for the watch's own shortcut. Here it stays, so it hears the release.
    this.buttonFor(key)?.classList.add("down");
    this.held.set(key, () => {
      if (taken) return;
      if (key === "down") this.act("release", key, Math.min(sim.clock, pressedUs + (DOWN_SHORTCUT_MS - 1) * 1000));
      else this.act("release", key);
    });
  }

  get showsGlance() { return this.sim.process === "glance"; }

  // In an activity START and BACK are the watch's own: they run the timer and mark laps.
  private runActivity(key: string): boolean {
    const { sim } = this, { state } = sim.activity;
    if (key === "enter") {
      if (state === "stopped" && !sim.watch.speed) { this.act("set", "speed", String(JOGGING_M_PER_S)); this.act("set", "gps", "true"); }
      this.act("timer", state === "running" ? "pause" : state === "paused" ? "resume" : "start");
    } else if (key === "back" && state === "running") this.act("timer", "lap");
    return key === "enter" || key === "back";
  }

  holds(key: string) { return this.held.has(key); }

  release(key: string) {
    this.held.get(key)?.();
    this.held.delete(key);
    this.buttonFor(key)?.classList.remove("down");
  }

  releaseAll() {
    for (const key of [...this.held.keys()]) this.release(key);
    this.liftFinger();
  }

  // The arrows hold a side of the touch screen, except in the watch's own menus, where they go back and pick.
  pressSide(arrow: string): boolean {
    const { profile } = this.options, { menu, picker, textPicker } = this.sim.views.at(-1)?.view.nat ?? {};
    if (!profile.touch || this.showsGlance || menu || picker || textPicker) return false;
    if (this.finger !== null || this.down) return true;
    this.releaseSides();
    this.act("touch", Math.round(profile.width * SCREEN_SIDES[arrow]!), Math.round(profile.height / 2));
    this.held.set(arrow, () => this.act("lift"));
    return true;
  }

  private releaseSides() {
    for (const arrow of Object.keys(SCREEN_SIDES)) this.release(arrow);
  }

  private wire(button: HTMLButtonElement) {
    const key = button.dataset.key!, { profile, controls, menuKey } = this.options;
    button.hidden = !hasButton(profile, key);
    const name = button.textContent!, action = controls[key];
    const holdAction = controls[`hold ${key}`] ?? (key === menuKey ? "Menu" : undefined);
    const names = line("small", action ? `${name} ` : "");
    for (const cap of KEY_CAPS[key]!) names.append(line("kbd", cap, "keys"), " ");
    button.replaceChildren(line("b", action ?? name), names, ...(holdAction ? [line("small", `Hold: ${holdAction}`)] : []));
    button.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      this.press(key);
    });
    for (const type of ["pointerup", "pointercancel"]) button.addEventListener(type, () => this.release(key));
  }

  private liftFinger() {
    if (this.finger !== null) this.act("lift");
    this.finger = null;
  }

  async touch(x: number, y: number, during: (move: (x: number, y: number) => void) => Promise<void>) {
    this.liftFinger();
    this.releaseSides();
    this.finger = NO_POINTER;
    this.act("touch", x, y);
    await during((toX, toY) => { if (this.finger === NO_POINTER) this.act("move", toX, toY); });
    this.liftFinger();
  }

  private pointAt(e: PointerEvent): [number, number] {
    const box = this.screen.getBoundingClientRect(), { profile } = this.options;
    const on = (at: number, start: number, length: number, pixels: number) => Math.max(0, Math.min(pixels - 1, Math.floor(((at - start) / length) * pixels)));
    return [on(e.clientX, box.left, box.width, profile.width), on(e.clientY, box.top, box.height, profile.height)];
  }

  private typeText() {
    if (!this.sim.views.at(-1)?.view.nat?.textPicker) return false;
    const text = prompt(this.options.title);
    if (text !== null) this.act("type", text);
    return true;
  }

  private listen() {
    const { screen } = this;
    screen.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      if (this.showsGlance) return this.options.openFromGlance(this);
      if (this.sim.sleeping) this.act("wake");
      if (this.finger !== null || !this.options.profile.touch || this.typeText()) return;
      this.releaseSides();
      screen.setPointerCapture(e.pointerId);
      this.finger = e.pointerId;
      this.act("touch", ...this.pointAt(e));
    });
    screen.addEventListener("pointermove", (e) => {
      if (this.finger === e.pointerId) this.act("move", ...this.pointAt(e));
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      screen.addEventListener(type, (e) => { if (this.finger === e.pointerId) this.liftFinger(); });
    }
  }
}
