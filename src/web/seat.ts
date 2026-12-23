import { roundSpans } from "../gfx/canvas.ts";
import { hasButton, type Profile } from "../sim/profile.ts";
import { type Simulator, type SwipeDirection, valueToJson } from "../sim/sim.ts";
import type { MObj } from "../vm/values.ts";
import type { AppKind } from "./app-facts.ts";
import { capOf, capsFor, fingerAt, isButton, isSwipe, type KeyMap, type KeyTarget, menuButton, placeOf, SIDES, type Spot, SWIPE_EDGES } from "./keys.ts";
import { pusherFor } from "./pushers.ts";
import { recall, remember } from "./remember.ts";
import type { Action } from "./tape.ts";

const RIM_PX = 3;
const NO_POINTER = -1;
const DOWN_SHORTCUT_MS = 600;
const JOGGING_M_PER_S = 2.8;
const ENTER_MEANT_FOR_THE_APP_MS = 600;
// A thumb rolls between these without lifting. Sliding onto BACK would leave the app by accident.
const SLIDES_TO = new Set(["up", "down", "enter"]);

const SWIPE_ARROWS: Record<SwipeDirection, string> = { up: "↑", down: "↓", left: "←", right: "→" };

export interface SeatOptions {
  profile: Profile;
  title: string;
  controls: Record<string, string>;
  icons: Record<string, string>;
  highlight: string[];
  keys: KeyMap;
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

function named(text: string, icon: string | undefined) {
  const name = line("b", text);
  if (icon) name.prepend(Object.assign(document.createElement("img"), { src: icon, alt: "" }));
  return name;
}

// One watch on the page: its screen, buttons and message, and the simulator behind them.
export class Seat {
  readonly screen: HTMLCanvasElement;
  sim!: Simulator;
  private message: HTMLButtonElement;
  private form: HTMLFormElement;
  private input: HTMLInputElement;
  private asking: MObj | null = null;
  private askedAtMs = 0;
  private context: CanvasRenderingContext2D;
  private drawn = -1;
  private savedWrites = 0;
  private held = new Map<string, () => void>();
  private finger: number | null = null;
  private spots = new Map<string, Spot>();
  private keyFinger = false;
  private pressedBy = new Map<string, string>();

  constructor(readonly root: HTMLElement, private options: SeatOptions) {
    const { profile } = options;
    this.screen = root.querySelector<HTMLCanvasElement>(".screen")!;
    this.message = root.querySelector<HTMLButtonElement>(".message")!;
    this.form = root.querySelector<HTMLFormElement>(".typing")!;
    this.input = this.form.querySelector("input")!;
    this.context = this.screen.getContext("2d")!;
    this.screen.width = profile.width;
    this.screen.height = profile.height;
    this.screen.classList.toggle("round", profile.round);
    root.addEventListener("pointerdown", () => options.touched(this), true);
    this.message.addEventListener("click", () => options.restart(this));
    for (const button of root.querySelectorAll<HTMLButtonElement>("[data-key]")) this.wire(button);
    this.labelScreen();
    this.listen();
    this.listenForText();
  }

  get down() { return !this.message.hidden; }

  private act(...action: Action) {
    const { suspended } = this.sim, [kind] = action;
    if (suspended && (kind === "press" || kind === "touch" || kind === "swipe")) this.options.act(this, "uncover");
    else this.options.act(this, ...action);
  }

  use(sim: Simulator) {
    this.held.clear();
    this.finger = null;
    for (const button of this.root.querySelectorAll(":is([data-key], [data-pusher]).down")) button.classList.remove("down");
    this.message.hidden = true;
    this.form.hidden = true;
    this.asking = null;
    this.sim = sim;
    this.drawn = -1;
    this.savedWrites = 0;
  }

  show(text: string) {
    this.loaded();
    this.message.textContent = text;
    this.message.hidden = false;
  }

  private loaded() { this.root.querySelector(".loading")?.remove(); }

  storageNow() { return Object.fromEntries([...this.sim.storage].map(([k, v]) => [k, valueToJson(v)])); }

  stored(otherwise: Record<string, unknown> | undefined) {
    return recall(this.options.storageKey, (saved) => JSON.parse(saved) as Record<string, unknown>, otherwise);
  }

  save(): boolean { return remember(this.options.storageKey, () => JSON.stringify(this.storageNow())); }

  saveIfWritten(): boolean {
    const writes = this.sim.storageWrites + this.sim.propertyWrites;
    if (writes === this.savedWrites) return true;
    this.savedWrites = writes;
    return this.save();
  }

  paintIfDrawn(always: boolean): boolean {
    this.askForText();
    if (!always && this.sim.frameCount === this.drawn) return false;
    this.drawn = this.sim.frameCount;
    if (this.drawn > 0) this.loaded();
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

  private light(key: string, down: boolean) {
    for (const button of this.root.querySelectorAll(`[data-key="${key}"], [data-pusher="${key}"]`)) button.classList.toggle("down", down);
  }

  press(key: string) {
    if (this.held.has(key) || this.down || !hasButton(this.options.profile, key)) return;
    const { sim } = this, pressedUs = sim.clock;
    if (this.showsGlance) return key === "enter" ? this.options.openFromGlance(this) : undefined;
    if (sim.sleeping) this.act("wake");
    const taken = this.options.kind === "field" && this.runActivity(key);
    if (!taken) this.act("press", key);
    // On the watch a held DOWN leaves the app for the watch's own shortcut. Here it stays, so it hears the release.
    this.light(key, true);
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

  release(key: string) {
    this.held.get(key)?.();
    this.held.delete(key);
    this.light(key, false);
  }

  releaseAll() {
    for (const key of [...this.held.keys()]) this.release(key);
    this.liftKeys();
    this.liftFinger();
  }

  keyDown(key: string, target: KeyTarget) {
    if (isButton(target)) return this.pressBy(key, target.button);
    if (isSwipe(target)) return this.swipe(target.swipe);
    const { menu, picker, textPicker } = this.sim.views.at(-1)?.view.nat ?? {};
    if (!this.options.profile.touch || this.showsGlance || menu || picker || textPicker) {
      const button = menuButton(target);
      return button === undefined ? undefined : this.pressBy(key, button);
    }
    if (this.finger !== null || this.down) return;
    this.spots.delete(key);
    this.spots.set(key, target);
    this.placeFinger();
    if (target.liftsAtOnce) this.keyUp(key);
  }

  keyUp(key: string) {
    if (this.spots.delete(key)) return this.placeFinger();
    const button = this.pressedBy.get(key);
    this.pressedBy.delete(key);
    if (button !== undefined) this.release(button);
  }

  private swipeButton(way: SwipeDirection) {
    const { controls, keys } = this.options, id = `swipe ${way}`, caps = Object.entries(keys).filter(([, target]) => placeOf(target) === id).map(([key]) => line("kbd", capOf(key), "keys"));
    const element = line("button", "", "spot main swipe");
    element.dataset.side = SWIPE_EDGES[way];
    element.append(line("i", SWIPE_ARROWS[way]), line("b", controls[id] ?? `Swipe ${way}`), ...caps);
    element.addEventListener("pointerdown", (e) => e.preventDefault());
    element.addEventListener("click", () => this.swipe(way));
    return element;
  }

  private swipe(way: SwipeDirection) {
    if (this.finger !== null || this.down || this.showsGlance) return;
    this.liftKeys();
    this.act("swipe", way);
  }

  private pressBy(key: string, button: string) {
    this.pressedBy.set(key, button);
    this.press(button);
  }

  // Puts the finger down again instead of sliding it, because an app may only hear where a finger lands.
  private placeFinger() {
    const { width, height } = this.options.profile, [x, y] = fingerAt(this.spots.values());
    if (this.keyFinger) this.act("lift");
    this.keyFinger = this.spots.size > 0;
    if (this.keyFinger) this.act("touch", Math.round(width * x), Math.round(height * y));
    for (const element of this.root.querySelectorAll<HTMLElement>(".spot:not(.swipe)")) {
      const down = element.dataset.keys!.split("\n").some((key) => this.spots.has(key));
      element.classList.toggle("down", down);
      if (down) element.classList.add("used");
    }
  }

  private liftKeys() {
    this.spots.clear();
    this.placeFinger();
  }

  private labelScreen() {
    const { controls, highlight, icons, keys, profile } = this.options;
    if (!profile.touch) return;
    const places = new Map<string, { spot: Spot; name: string; icon?: string; keys: string[] }>();
    for (const [side, spot] of Object.entries(SIDES)) if (controls[side] || icons[side] || highlight.includes(side)) places.set(side, { spot, name: controls[side] ?? "", icon: icons[side], keys: [] });
    for (const [key, target] of Object.entries(keys)) {
      if (isButton(target) || isSwipe(target)) continue;
      const id = placeOf(target), place = places.get(id) ?? { spot: target, name: "", keys: [] };
      place.keys.push(key);
      places.set(id, place);
    }
    for (const place of places.values()) {
      const element = line("span", "", `spot${place.name || place.icon ? "" : " keys"}`), { x, y } = place.spot;
      element.dataset.keys = place.keys.join("\n");
      element.dataset.side = Object.keys(SIDES).find((side) => SIDES[side]!.x === x && SIDES[side]!.y === y) ?? "";
      element.classList.toggle("main", highlight.includes(element.dataset.side));
      element.style.setProperty("--x", String(x ?? 0.5));
      element.style.setProperty("--y", String(y ?? 0.5));
      if (place.name || place.icon) element.append(named(place.name, place.icon));
      for (const key of place.keys) element.append(line("kbd", capOf(key), "keys"));
      this.screen.after(element);
    }
    for (const way of Object.keys(SWIPE_EDGES) as SwipeDirection[]) if (highlight.includes(`swipe ${way}`)) this.screen.after(this.swipeButton(way));
  }

  private wire(button: HTMLButtonElement) {
    const key = button.dataset.key!, { profile, controls, highlight, icons, keys, menuKey } = this.options;
    button.hidden = !hasButton(profile, key);
    const name = button.textContent!, action = controls[key];
    const holdAction = controls[`hold ${key}`] ?? (key === menuKey ? "Menu" : undefined);
    const names = line("small", action ? `${name} ` : "");
    for (const cap of capsFor(key, keys)) {
      const element = line("kbd", capOf(cap), "keys");
      element.dataset.cap = cap;
      names.append(element, " ");
    }
    button.classList.toggle("main", highlight.includes(key));
    button.classList.toggle("corner", key === "light" && profile.round && !action && !holdAction && !icons[key] && !highlight.includes(key));
    button.replaceChildren(named(action ?? name, icons[key]), names, ...(holdAction ? [line("small", `Hold: ${holdAction}`)] : []));
    this.pressWith(button, key);
    if (!button.hidden) this.addPusher(key, [action ? `${name}: ${action}` : name, ...(holdAction ? [`Hold: ${holdAction}`] : [])].join("\n"));
  }

  private addPusher(key: string, title: string) {
    const place = pusherFor(this.options.profile, key);
    if (!place) return;
    const pusher = Object.assign(document.createElement("button"), { className: "pusher", title, tabIndex: -1, ariaHidden: "true" });
    pusher.dataset.pusher = key;
    pusher.style.left = `${place.x * 100}%`;
    pusher.style.top = `${place.y * 100}%`;
    pusher.style.rotate = `${place.turnDeg}deg`;
    this.pressWith(pusher, key);
    this.screen.after(pusher);
  }

  private pressWith(button: HTMLButtonElement, key: string) {
    let under = key;
    button.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      this.press((under = key));
    });
    button.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse" || !button.hasPointerCapture(e.pointerId)) return;
      const next = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-key]")?.dataset.key;
      if (!next || next === under || !SLIDES_TO.has(next)) return;
      this.release(under);
      this.press((under = next));
    });
    for (const type of ["pointerup", "pointercancel"]) button.addEventListener(type, () => this.release(under));
  }

  private liftFinger() {
    if (this.finger !== null) this.act("lift");
    this.finger = null;
  }

  async touch(x: number, y: number, during: (move: (x: number, y: number) => void) => Promise<void>) {
    this.liftFinger();
    this.liftKeys();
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

  private askForText() {
    const top = this.sim.views.at(-1)?.view, picker = top?.nat?.textPicker ? top : null;
    if (picker === this.asking) return;
    this.asking = picker;
    this.form.hidden = picker === null;
    if (picker === null) return;
    this.askedAtMs = performance.now();
    this.input.value = picker.nat.initial;
    this.focusText();
  }

  focusText(): boolean {
    if (this.form.hidden) return false;
    if (!this.root.matches(".two .seat:not(.selected)")) this.input.focus();
    return true;
  }

  private listenForText() {
    const { form, input } = this;
    const cancel = () => { this.press("back"); this.release("back"); };
    let heldFromBefore = true;
    input.addEventListener("focus", () => { heldFromBefore = true; });
    form.addEventListener("keydown", (e) => {
      e.stopPropagation();
      heldFromBefore &&= e.repeat;
      const forTheApp = e.key === "Enter" && performance.now() - this.askedAtMs < ENTER_MEANT_FOR_THE_APP_MS;
      if (heldFromBefore || forTheApp) return e.preventDefault();
      if (e.key === "Escape") cancel();
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      form.hidden = true;
      this.act("type", input.value);
    });
    form.querySelector<HTMLButtonElement>("[type=button]")!.addEventListener("click", cancel);
  }

  private listen() {
    const { screen } = this;
    screen.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      if (this.showsGlance) return this.options.openFromGlance(this);
      if (this.sim.sleeping) this.act("wake");
      if (this.finger !== null || !this.options.profile.touch) return;
      this.liftKeys();
      screen.setPointerCapture(e.pointerId);
      this.finger = e.pointerId;
      this.root.classList.add("touched");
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
