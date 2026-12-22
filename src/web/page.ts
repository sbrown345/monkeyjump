import { hasButton } from "../sim/profile.ts";
import { type Finger, type Simulator, valueToJson } from "../sim/sim.ts";
import { openApp } from "./player.ts";
import { Speaker } from "./speaker.ts";

const KEYS: Record<string, string> = {
  ArrowUp: "up", ArrowDown: "down", Enter: "enter", " ": "enter", ArrowRight: "enter", Escape: "back", Backspace: "back", ArrowLeft: "back", l: "light",
};
const FRAME_BUDGET_MS = 24;
const MAX_LAG_MS = 250;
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

function saveStorage() {
  remember(info.storageKey, () => JSON.stringify(Object.fromEntries([...sim.storage].map(([k, v]) => [k, valueToJson(v)]))));
}

function launch(): Simulator {
  const next = player.launch({
    epochS: Date.now() / 1000,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    randomSeed: Date.now() & 0x7fffffff,
    storage: recall(info.storageKey, (saved) => JSON.parse(saved) as Record<string, unknown>, info.storage),
  });
  next.onPrint = ({ text }) => console.log(text);
  next.start();
  return next;
}

const speaker = new Speaker();
let sim = launch();
let startedAt = performance.now();
let drawn = -1;
let savedWrites = 0;

function paint() {
  const { px } = sim.screenshot();
  const image = context.createImageData(profile.width, profile.height);
  const out = new Uint32Array(image.data.buffer);
  for (let i = 0; i < px.length; i++) {
    const c = px[i]!;
    out[i] = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >>> 16) & 255);
  }
  context.putImageData(image, 0, 0);
}

function show(text: string) {
  message.textContent = text;
  message.hidden = false;
}

function tick(now: number) {
  if (!message.hidden) return;
  if (now - startedAt - sim.clock / 1000 > MAX_LAG_MS) startedAt = now - sim.clock / 1000;
  const deadline = performance.now() + FRAME_BUDGET_MS;
  try {
    sim.runUntil((now - startedAt) * 1000, () => performance.now() > deadline);
  } catch (e) {
    console.error(e);
    show(`The simulator stopped: ${e instanceof Error ? e.message : String(e)}\n\nTap to restart`);
    return;
  }
  if (sim.frameCount !== drawn) {
    drawn = sim.frameCount;
    paint();
  }
  speaker.play(sim);
  sim.log.length = 0;
  sim.notes.length = 0;
  if (sim.storageWrites !== savedWrites) {
    savedWrites = sim.storageWrites;
    saveStorage();
  }
  if (sim.crash) {
    for (const w of sim.warnings) console.warn(`[${w.kind}] ${w.text}`);
    console.error(sim.crash);
    show(`${info.title} crashed\n${sim.crash.kind}\n${sim.crash.detail}\n\nTap to restart`);
  } else if (sim.exited) show(`${info.title} closed\n\nTap to open it again`);
  else requestAnimationFrame(tick);
}

function restart() {
  speaker.halt();
  held.clear();
  message.hidden = true;
  sim = launch();
  startedAt = performance.now();
  drawn = -1;
  savedWrites = 0;
  requestAnimationFrame(tick);
}

const held = new Map<string, (atUs?: number) => void>();

function press(key: string) {
  speaker.wake();
  if (held.has(key) || !message.hidden || !hasButton(profile, key)) return;
  const pressedUs = sim.clock;
  const release = sim.keyDown(key);
  // On the watch a held DOWN leaves the app for the watch's own shortcut. Here it stays, so it hears the release.
  held.set(key, key === "down" ? () => release(Math.min(sim.clock, pressedUs + (DOWN_SHORTCUT_MS - 1) * 1000)) : release);
}

function release(key: string) {
  held.get(key)?.();
  held.delete(key);
}

function releaseAll() {
  for (const key of [...held.keys()]) release(key);
}

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-key]")) {
  const key = button.dataset.key!;
  button.hidden = !hasButton(profile, key);
  button.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    press(key);
  });
  for (const type of ["pointerup", "pointercancel"]) button.addEventListener(type, () => release(key));
}

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.toLowerCase() === "m" && !e.repeat) return toggleMute();
  const step = VOLUME_STEPS[e.key];
  if (step) return setVolume(volume.valueAsNumber + step);
  const key = KEYS[e.key];
  if (!key || (e.target === volume && e.key.startsWith("Arrow"))) return;
  if (!message.hidden && e.key === "Enter") return;
  e.preventDefault();
  if (!e.repeat) press(key);
});
document.addEventListener("keyup", (e) => {
  const key = KEYS[e.key];
  if (key) release(key);
});
addEventListener("blur", releaseAll);

let finger: { id: number; touch: Finger } | null = null;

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
  if (finger || !profile.touch || typeText()) return;
  screen.setPointerCapture(e.pointerId);
  finger = { id: e.pointerId, touch: sim.touchDown(...pointAt(e)) };
});
screen.addEventListener("pointermove", (e) => {
  if (finger?.id === e.pointerId) finger.touch.move(...pointAt(e));
});
for (const type of ["pointerup", "pointercancel"] as const) {
  screen.addEventListener(type, (e) => {
    if (finger?.id !== e.pointerId) return;
    finger.touch.lift();
    finger = null;
  });
}

addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    releaseAll();
    saveStorage();
    speaker.halt();
  }
});
message.addEventListener("click", restart);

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

requestAnimationFrame(tick);
