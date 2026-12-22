import { roundSpans } from "../gfx/canvas.ts";
import { hasButton } from "../sim/profile.ts";
import { type Finger, type Simulator, valueToJson } from "../sim/sim.ts";
import { DebugPanel } from "./debug/debugger.ts";
import { handlesMenu, openApp } from "./player.ts";
import { Speaker } from "./speaker.ts";

const KEYS: Record<string, string> = {
  ArrowUp: "up", ArrowDown: "down", Enter: "enter", " ": "enter", Control: "enter", ArrowRight: "enter", Escape: "back", Backspace: "back", ArrowLeft: "back", l: "light",
};
const KEY_CAPS: Record<string, string[]> = { light: ["L"], up: ["↑"], down: ["↓"], enter: ["Enter", "Ctrl"], back: ["Esc", "Backspace"] };
const SCREEN_SIDES: Record<string, number> = { ArrowLeft: 0.2, ArrowRight: 0.8 };
const RIM_PX = 3;
const FRAME_BUDGET_MS = 24;
const MAX_LAG_MS = 250;
const STEP_AT_MOST_US = 500_000;
const DOWN_SHORTCUT_MS = 600;
const VOLUME_KEY = "mj-volume";
const FIRST_VOLUME = 50;
const VOLUME_STEPS: Record<string, number> = { "-": -10, _: -10, "=": 10, "+": 10 };

function byId<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`the page has no #${id}`);
  return element;
}

const player = openApp(byId("mj-app", HTMLScriptElement).text);
const { info } = player;
const { profile } = info;

const screen = byId("screen", HTMLCanvasElement);
const message = byId("message", HTMLButtonElement);
const mute = byId("mute", HTMLButtonElement);
const volume = byId("volume", HTMLInputElement);
const expand = byId("expand", HTMLButtonElement);
const fullscreen = byId("fullscreen", HTMLButtonElement);
const bar = byId("bar", HTMLDivElement);
const context = screen.getContext("2d")!;
screen.width = profile.width;
screen.height = profile.height;
screen.classList.toggle("round", profile.round);

function recall<T>(key: string, read: (saved: string) => T, otherwise: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved === null ? otherwise : read(saved);
  } catch {
    return otherwise;
  }
}

function remember(key: string, text: () => string) {
  try {
    localStorage.setItem(key, text());
  } catch {
    // A sandboxed or private page has no localStorage; the app still runs.
  }
}

const storageNow = () => Object.fromEntries([...sim.storage].map(([k, v]) => [k, valueToJson(v)]));

function saveStorage() {
  remember(info.storageKey, () => JSON.stringify(storageNow()));
}

function launch(storage?: Record<string, unknown>): Simulator {
  const next = player.launch({
    epochS: Date.now() / 1000,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    randomSeed: Date.now() & 0x7fffffff,
    storage: storage ?? recall(info.storageKey, (saved) => JSON.parse(saved) as Record<string, unknown>, info.storage),
  });
  next.onPrint = ({ text }) => console.log(text);
  debug?.hear(next);
  next.start();
  return next;
}

const debug = info.debug && new DebugPanel(screen, profile.round, () => sim, info.debug.files, { save: saveStorage, restart });
const speaker = new Speaker();
let sim = launch();
let startedAt = performance.now();
let drawn = -1;
let savedWrites = 0;
let tickedAt = performance.now();
let ticking = 0;
byId("debug", HTMLButtonElement).hidden = !debug;
byId("debug", HTMLButtonElement).addEventListener("click", () => debug?.toggle());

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

const rim = profile.round ? rimPixels(profile.width, profile.height) : [];

function paint() {
  const { px } = sim.screenshot();
  const image = context.createImageData(profile.width, profile.height);
  const out = new Uint32Array(image.data.buffer);
  for (let i = 0; i < px.length; i++) {
    const c = px[i]!;
    out[i] = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >>> 16) & 255);
  }
  for (const { at, from } of rim) out[at] = out[from]!;
  context.putImageData(image, 0, 0);
}

function show(text: string) {
  message.textContent = text;
  message.hidden = false;
}

function nextTick() {
  cancelAnimationFrame(ticking);
  ticking = requestAnimationFrame(tick);
}

function stepFrame(now: number) {
  const from = sim.frameCount;
  sim.runUntil(sim.clock + STEP_AT_MOST_US, () => sim.frameCount > from || !!debug?.paused);
  startedAt = now - sim.clock / 1000;
}

function play(now: number) {
  if (now - startedAt - sim.clock / 1000 > MAX_LAG_MS) startedAt = now - sim.clock / 1000;
  const deadline = performance.now() + FRAME_BUDGET_MS;
  sim.runUntil((now - startedAt) * 1000, () => performance.now() > deadline || !!debug?.frozen);
}

function tick(now: number) {
  if (!message.hidden) return;
  if (debug) startedAt += (now - tickedAt) * (debug.frozen ? 1 : 1 - debug.speed);
  tickedAt = now;
  const stepping = !!debug?.frozen;
  if (debug && stepping) {
    if (debug.steps === 0) return nextTick();
    debug.steps--;
  }
  try {
    if (stepping) stepFrame(now);
    else play(now);
  } catch (e) {
    console.error(e);
    show(`The simulator stopped: ${e instanceof Error ? e.message : String(e)}\n\nTap to restart`);
    return;
  }
  if (debug?.paused) debug.update();
  if (stepping || sim.frameCount !== drawn) {
    drawn = sim.frameCount;
    paint();
    debug?.update();
  }
  if (!stepping) speaker.play(sim);
  sim.log.length = 0;
  sim.notes.length = 0;
  if (sim.storageWrites !== savedWrites) {
    savedWrites = sim.storageWrites;
    saveStorage();
  }
  if (sim.crash) {
    for (const w of sim.warnings) console.warn(`[${w.kind}] ${w.text}`);
    console.error(sim.crash);
    debug?.crashed();
    show(`${info.title} crashed\n${sim.crash.kind}\n${sim.crash.detail}\n\nTap to restart`);
  } else if (sim.exited) show(`${info.title} closed\n\nTap to open it again`);
  else nextTick();
}

function restart() {
  speaker.halt();
  releaseAll();
  message.hidden = true;
  sim = launch(storageNow());
  startedAt = performance.now();
  drawn = -1;
  savedWrites = 0;
  debug?.restarted();
  nextTick();
}

const buttonFor = (key: string) => document.querySelector(`[data-key="${key}"]`);
const held = new Map<string, (atUs?: number) => void>();

function press(key: string) {
  speaker.wake();
  if (held.has(key) || !message.hidden || !hasButton(profile, key)) return;
  const pressedUs = sim.clock;
  const release = sim.keyDown(key);
  // On the watch a held DOWN leaves the app for the watch's own shortcut. Here it stays, so it hears the release.
  buttonFor(key)?.classList.add("down");
  held.set(key, key === "down" ? () => release(Math.min(sim.clock, pressedUs + (DOWN_SHORTCUT_MS - 1) * 1000)) : release);
}

function release(key: string) {
  held.get(key)?.();
  held.delete(key);
  buttonFor(key)?.classList.remove("down");
}

function releaseAll() {
  for (const key of [...held.keys()]) release(key);
  liftFinger();
}

// The arrows hold a side of the touch screen, except in the watch's own menus, where they go back and pick.
function pressSide(arrow: string): boolean {
  const { menu, picker, textPicker } = sim.views.at(-1)?.view.nat ?? {};
  if (!profile.touch || menu || picker || textPicker) return false;
  speaker.wake();
  if (finger || !message.hidden) return true;
  releaseSides();
  const touch = sim.touchDown(Math.round(profile.width * SCREEN_SIDES[arrow]!), Math.round(profile.height / 2));
  held.set(arrow, () => touch.lift());
  return true;
}

function releaseSides() {
  for (const arrow of Object.keys(SCREEN_SIDES)) release(arrow);
}

function line(tag: string, text: string, className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

const menuHeldOn = profile.buttons.find((b) => b.id === "menu" && b.hold)?.holdOn;
const menuKey = handlesMenu(sim) ? (menuHeldOn === "esc" ? "back" : menuHeldOn) : undefined;

function label(button: HTMLElement, key: string) {
  const name = button.textContent!;
  const action = info.controls[key];
  const holdAction = info.controls[`hold ${key}`] ?? (key === menuKey ? "Menu" : undefined);
  const names = line("small", action ? `${name} ` : "");
  for (const cap of KEY_CAPS[key]!) names.append(line("kbd", cap, "keys"), " ");
  button.replaceChildren(line("b", action ?? name), names, ...(holdAction ? [line("small", `Hold: ${holdAction}`)] : []));
}

byId("sides", HTMLSpanElement).hidden = !profile.touch;
const touchHint = byId("touch", HTMLParagraphElement);
touchHint.hidden = !profile.touch;
touchHint.textContent = info.controls.touch ?? "Tap, hold or swipe the screen";

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-key]")) {
  const key = button.dataset.key!;
  button.hidden = !hasButton(profile, key);
  label(button, key);
  button.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    press(key);
  });
  for (const type of ["pointerup", "pointercancel"]) button.addEventListener(type, () => release(key));
}

document.addEventListener("keydown", (e) => {
  // Ctrl is Start, so the watch's other keys have to work while it's down. Ctrl with a letter stays the browser's.
  const browserShortcut = e.ctrlKey && (e.key.length === 1 || !(e.key in KEYS));
  if (browserShortcut || e.metaKey || e.altKey) return;
  if ((e.key === "Enter" || e.key === " ") && e.target instanceof HTMLButtonElement && bar.contains(e.target)) return;
  const shortcut = SHORTCUTS[e.key.toLowerCase()];
  if (shortcut) return e.repeat ? undefined : shortcut();
  const step = VOLUME_STEPS[e.key];
  if (step) return setVolume(volume.valueAsNumber + step);
  const key = KEYS[e.key];
  if (!key || (e.target === volume && e.key.startsWith("Arrow"))) return;
  if (!message.hidden && e.key === "Enter") return;
  e.preventDefault();
  if (!e.repeat && !(e.key in SCREEN_SIDES && pressSide(e.key))) press(key);
});
document.addEventListener("keyup", (e) => {
  const key = held.has(e.key) ? e.key : KEYS[e.key];
  if (key) release(key);
});
addEventListener("blur", releaseAll);

let finger: { id: number; touch: Finger } | null = null;

function liftFinger() {
  finger?.touch.lift();
  finger = null;
}

function pointAt(e: PointerEvent): [number, number] {
  const box = screen.getBoundingClientRect();
  const on = (at: number, start: number, length: number, pixels: number) => Math.max(0, Math.min(pixels - 1, Math.floor(((at - start) / length) * pixels)));
  return [on(e.clientX, box.left, box.width, profile.width), on(e.clientY, box.top, box.height, profile.height)];
}

function typeText() {
  const picker = sim.views.at(-1)?.view.nat?.textPicker;
  if (!picker) return false;
  const text = prompt(info.title);
  if (text !== null) sim.typeText(text);
  return true;
}

screen.addEventListener("pointerdown", (e) => {
  speaker.wake();
  if (e.button !== 0 || finger || !profile.touch || typeText()) return;
  releaseSides();
  screen.setPointerCapture(e.pointerId);
  finger = { id: e.pointerId, touch: sim.touchDown(...pointAt(e)) };
});
screen.addEventListener("pointermove", (e) => {
  if (finger?.id === e.pointerId) finger.touch.move(...pointAt(e));
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
  screen.addEventListener(type, (e) => {
    if (finger?.id !== e.pointerId) return;
    liftFinger();
  });
}

addEventListener("contextmenu", (e) => { if ((e as PointerEvent).pointerType !== "mouse") e.preventDefault(); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    releaseAll();
    saveStorage();
    speaker.halt();
  }
});
message.addEventListener("click", restart);

let expanded = false;

function fit() {
  const full = document.fullscreenElement !== null;
  document.body.classList.toggle("big", expanded || full);
  expand.ariaPressed = String(expanded);
  expand.hidden = full;
  fullscreen.ariaPressed = String(full);
  // The browser keeps Esc for itself in full screen.
  document.querySelector<HTMLElement>(`[data-key="back"] kbd`)!.hidden = full;
}

function toggleExpand() {
  if (document.fullscreenElement) return;
  expanded = !expanded;
  fit();
}

function toggleFullscreen() {
  if (!document.fullscreenEnabled) return;
  if (document.fullscreenElement) void document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch((e: unknown) => console.warn(e));
}

const SHORTCUTS: Record<string, () => void> = { m: toggleMute, e: toggleExpand, f: toggleFullscreen };

fullscreen.hidden = !document.fullscreenEnabled;
document.addEventListener("fullscreenchange", fit);
expand.addEventListener("click", toggleExpand);
fullscreen.addEventListener("click", toggleFullscreen);
// A mouse click leaves focus on the button, where Enter and Space would press it again instead of the watch's Start.
bar.addEventListener("click", (e) => { if (e.detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur(); });

let audibleVolume = FIRST_VOLUME;

function setVolume(percent: number) {
  volume.valueAsNumber = percent;
  const now = volume.valueAsNumber;
  if (now > 0) audibleVolume = now;
  speaker.setVolume(now / 100);
  mute.setAttribute("aria-pressed", String(now === 0));
  remember(VOLUME_KEY, () => String(now));
}

function toggleMute() {
  setVolume(volume.valueAsNumber > 0 ? 0 : audibleVolume);
}

setVolume(recall(VOLUME_KEY, Number, FIRST_VOLUME));
volume.addEventListener("input", () => setVolume(volume.valueAsNumber));
// Focus left on the slider would take the arrow keys from the app.
volume.addEventListener("pointerup", () => volume.blur());
mute.addEventListener("click", toggleMute);
for (const control of [mute, volume]) control.addEventListener("pointerdown", () => speaker.wake());

nextTick();
