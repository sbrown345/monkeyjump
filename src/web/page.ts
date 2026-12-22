import type { Simulator } from "../sim/sim.ts";
import { DebugPanel } from "./debug/debugger.ts";
import { openApp } from "./player.ts";
import { recall, remember } from "./remember.ts";
import { SCREEN_SIDES, Seat } from "./seat.ts";
import { Speaker } from "./speaker.ts";

const KEYS: Record<string, string> = {
  ArrowUp: "up", ArrowDown: "down", Enter: "enter", " ": "enter", Control: "enter", ArrowRight: "enter", Escape: "back", Backspace: "back", ArrowLeft: "back", l: "light",
};
const FRAME_BUDGET_MS = 24;
const MAX_LAG_MS = 250;
const STEP_AT_MOST_US = 500_000;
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

const mute = byId("mute", HTMLButtonElement);
const volume = byId("volume", HTMLInputElement);
const expand = byId("expand", HTMLButtonElement);
const fullscreen = byId("fullscreen", HTMLButtonElement);
const second = byId("second", HTMLButtonElement);
const chooser = byId("chooser", HTMLElement);
const bar = byId("bar", HTMLDivElement);
const stage = byId("stage", HTMLDivElement);

const firstRoot = stage.querySelector<HTMLElement>(".seat")!;
const blankRoot = firstRoot.cloneNode(true) as HTMLElement;
const menuHeldOn = profile.buttons.find((b) => b.id === "menu" && b.hold)?.holdOn;
const menuKey = info.menu ? (menuHeldOn === "esc" ? "back" : menuHeldOn) : undefined;
const speaker = new Speaker();
const seats: Seat[] = [];
let selected = addSeat(firstRoot);
const debug = info.debug && new DebugPanel(selected.screen, profile.round, () => selected.sim, info.debug.files, { save: () => selected.save(), restart: () => restart(selected) });
let startedAt = 0;
let tickedAt = performance.now();
let ticking = 0;
launch(selected);
byId("debug", HTMLButtonElement).hidden = !debug;
byId("debug", HTMLButtonElement).addEventListener("click", () => debug?.toggle());

function addSeat(root: HTMLElement): Seat {
  const number = seats.length + 1;
  const seat = new Seat(root, {
    profile, title: info.title, controls: info.controls, menuKey,
    storageKey: number === 1 ? info.storageKey : `${info.storageKey}:${number}`,
    touched: (s) => { select(s); speaker.wake(); },
    restart,
  });
  seats.push(seat);
  return seat;
}

function launch(seat: Seat, storage = seat.stored(info.storage)) {
  const old: Simulator | undefined = seat.sim, number = seats.indexOf(seat) + 1, from = number > 1 ? `${number}: ` : "";
  old?.air.leave(old);
  const sim = player.launch({
    epochS: Date.now() / 1000,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    randomSeed: Math.floor(Math.random() * 0x7fffffff),
    storage,
  }, seats.find((s) => s !== seat)?.sim);
  sim.onPrint = ({ text }) => console.log(from + text);
  debug?.hear(sim, from, !!old);
  seat.use(sim);
  runTogether();
  sim.start();
  startedAt = performance.now() - sim.clock / 1000;
}

function runTogether() {
  const sims = seats.map((s) => s.sim);
  for (const sim of sims) sim.group = sims.length > 1 ? sims : null;
}

function restart(seat: Seat) {
  speaker.halt();
  launch(seat, seat.storageNow());
  if (seat === selected) debug?.restarted();
  nextTick();
}

function select(seat: Seat) {
  if (seat === selected) return;
  selected.releaseAll();
  selected = seat;
  speaker.halt();
  debug?.follow(seat.screen);
  showSeats();
}

function showSeats() {
  const two = seats.length > 1;
  document.body.classList.toggle("two", two);
  second.ariaPressed = String(two);
  chooser.hidden = !two;
  for (const id of ["choose-keys", "untried"]) byId(id, HTMLElement).hidden = !two;
  for (const [i, seat] of seats.entries()) {
    seat.root.classList.toggle("selected", seat === selected);
    chooser.children[i]!.ariaPressed = String(seat === selected);
  }
}

function toggleSecond() {
  const [first, other] = seats;
  if (other) {
    select(first!);
    other.releaseAll();
    other.save();
    other.sim.air.leave(other.sim);
    other.root.remove();
    seats.pop();
    runTogether();
  } else {
    const root = blankRoot.cloneNode(true) as HTMLElement;
    stage.append(root);
    launch(addSeat(root));
  }
  showSeats();
  fit();
  nextTick();
}

second.hidden = info.watches === undefined;
second.addEventListener("click", toggleSecond);
for (const [i, button] of [...chooser.children].entries()) button.addEventListener("click", () => select(seats[i]!));

function nextTick() {
  cancelAnimationFrame(ticking);
  ticking = requestAnimationFrame(tick);
}

function stepFrame(sim: Simulator, now: number) {
  const from = sim.frameCount;
  sim.runUntil(sim.clock + STEP_AT_MOST_US, () => sim.frameCount > from || !!debug?.paused);
  startedAt = now - sim.clock / 1000;
}

function play(sim: Simulator, now: number) {
  if (now - startedAt - sim.clock / 1000 > MAX_LAG_MS) startedAt = now - sim.clock / 1000;
  const deadline = performance.now() + FRAME_BUDGET_MS;
  sim.runUntil((now - startedAt) * 1000, () => performance.now() > deadline || !!debug?.frozen);
}

function tick(now: number) {
  const leading = selected.down ? seats.find((s) => !s.down) : selected;
  if (!leading) return;
  if (debug) startedAt += (now - tickedAt) * (debug.frozen ? 1 : 1 - debug.speed);
  tickedAt = now;
  const stepping = !!debug?.frozen;
  if (debug && stepping) {
    if (debug.steps === 0) return nextTick();
    debug.steps--;
  }
  try {
    if (stepping) stepFrame(leading.sim, now);
    else play(leading.sim, now);
  } catch (e) {
    console.error(e);
    for (const seat of seats) seat.show(`The simulator stopped: ${e instanceof Error ? e.message : String(e)}\n\nTap to restart`);
    return;
  }
  if (debug?.paused) debug.update();
  for (const seat of seats) if (!seat.down) afterRun(seat, stepping);
  nextTick();
}

function afterRun(seat: Seat, stepping: boolean) {
  const { sim } = seat, chosen = seat === selected;
  if (seat.paintIfDrawn(stepping) && chosen) debug?.update();
  if (!chosen) sim.sounds.length = 0;
  else if (!stepping) speaker.play(sim);
  sim.log.length = 0;
  sim.notes.length = 0;
  seat.saveIfWritten();
  if (sim.crash) {
    for (const w of sim.warnings) console.warn(`[${w.kind}] ${w.text}`);
    console.error(sim.crash);
    if (chosen) debug?.crashed();
    seat.show(`${info.title} crashed\n${sim.crash.kind}\n${sim.crash.detail}\n\nTap to restart`);
  } else if (sim.exited) seat.show(`${info.title} closed\n\nTap to open it again`);
  if (seat.down) sim.air.leave(sim);
}

byId("sides", HTMLSpanElement).hidden = !profile.touch;
const touchHint = byId("touch", HTMLParagraphElement);
touchHint.hidden = !profile.touch;
touchHint.textContent = info.controls.touch ?? "Tap, hold or swipe the screen";

document.addEventListener("keydown", (e) => {
  // Ctrl is Start, so the watch's other keys have to work while it's down. Ctrl with a letter stays the browser's.
  const browserShortcut = e.ctrlKey && (e.key.length === 1 || !(e.key in KEYS));
  if (browserShortcut || e.metaKey || e.altKey) return;
  if ((e.key === "Enter" || e.key === " ") && e.target instanceof HTMLButtonElement && (bar.contains(e.target) || chooser.contains(e.target))) return;
  const shortcut = SHORTCUTS[e.key.toLowerCase()];
  if (shortcut) return e.repeat ? undefined : shortcut();
  const step = VOLUME_STEPS[e.key];
  if (step) return setVolume(volume.valueAsNumber + step);
  const key = KEYS[e.key];
  if (!key || (e.target === volume && e.key.startsWith("Arrow"))) return;
  if (selected.down && e.key === "Enter") return;
  e.preventDefault();
  speaker.wake();
  if (!e.repeat && !(e.key in SCREEN_SIDES && selected.pressSide(e.key))) selected.press(key);
});
document.addEventListener("keyup", (e) => {
  const key = selected.holds(e.key) ? e.key : KEYS[e.key];
  if (key) selected.release(key);
});

const releaseAll = () => { for (const seat of seats) seat.releaseAll(); };
addEventListener("blur", releaseAll);
addEventListener("contextmenu", (e) => { if ((e as PointerEvent).pointerType !== "mouse") e.preventDefault(); });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  releaseAll();
  for (const seat of seats) seat.save();
  speaker.halt();
});

let expanded = false;

function fit() {
  const full = document.fullscreenElement !== null;
  document.body.classList.toggle("big", expanded || full);
  expand.ariaPressed = String(expanded);
  expand.hidden = full;
  fullscreen.ariaPressed = String(full);
  // The browser keeps Esc for itself in full screen.
  for (const cap of document.querySelectorAll<HTMLElement>(`[data-key="back"] kbd:first-child`)) cap.hidden = full;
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

const SHORTCUTS: Record<string, () => void> = { m: toggleMute, e: toggleExpand, f: toggleFullscreen, 1: () => select(seats[0]!), 2: () => select(seats[1] ?? seats[0]!) };

fullscreen.hidden = !document.fullscreenEnabled;
document.addEventListener("fullscreenchange", fit);
expand.addEventListener("click", toggleExpand);
fullscreen.addEventListener("click", toggleFullscreen);
// A mouse click leaves focus on the button, where Enter and Space would press it again instead of the watch's Start.
for (const buttons of [bar, chooser]) buttons.addEventListener("click", (e) => { if (e.detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur(); });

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

if (info.watches === 2) toggleSecond();
else showSeats();
nextTick();
