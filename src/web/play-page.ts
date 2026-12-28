import { strToU8, zipSync } from "fflate";
import type { Simulator } from "../sim/sim.ts";
import { Builds } from "./builds.ts";
import { fromBase64 } from "./bundle.ts";
import { h } from "./debug/dom.ts";
import { paintScreen } from "./paint.ts";
import { launchInPage, openAside } from "./player.ts";
import { clockTime, type Comment, type PlayData, watchTimeAt } from "./recording.ts";
import { recall, remember } from "./remember.ts";
import { buttonName, fingerAt, shownInputs } from "./shown-inputs.ts";
import { Speaker } from "./speaker.ts";
import { Deck } from "./tape.ts";
import { VoiceRecording } from "./voice.ts";

const FRAME_BUDGET_MS = 24;
const LATE_US = 400_000;
const WENT_BACK_US = 1000;
const WORTH_A_CHECKPOINT_US = 2_000_000;
const SKIP_MS = 5000;
const SPEEDS = [1, 2, 4, 0.5, 0.25];
const PLAY_ICON = "M8 5v14l11-7z", PAUSE_ICON = "M8 5v14M16 5v14";
const BUTTON_TEXT: Record<string, string> = { enter: "START", back: "BACK", up: "UP", down: "DOWN", light: "LIGHT", menu: "MENU" };

function byId<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`the page has no #${id}`);
  return element;
}
const buttonById = (id: string) => byId(id, HTMLButtonElement);

const { recording, tapes, earlier, hasVoice, server, ...given } = JSON.parse(byId("mj-recording", HTMLScriptElement).text) as PlayData;
const lengthMs = recording.voiceMs;
const stage = byId("stage", HTMLElement), state = byId("state", HTMLParagraphElement), seek = byId("seek", HTMLInputElement);
const cover = buttonById("cover"), playButton = buttonById("play"), speedButton = buttonById("speed"), mute = buttonById("mute"), talkButton = buttonById("talk");
const text = byId("text", HTMLTextAreaElement), add = buttonById("add"), dots = byId("dots", HTMLDivElement);
const packed = fromBase64(byId("mj-app", HTMLScriptElement).text);
const { info, launch: ownLaunch, files } = await openAside(packed);
const changing = Object.values(tapes).find((t) => t.mj === 2), builds = changing && new Builds(changing.build!, files);
builds?.takeIn(Object.fromEntries(Object.entries(earlier).map(([name, bytes]) => [name, Uint8Array.from(fromBase64(bytes))])), changing!);
const launch = builds?.launch(ownLaunch, launchInPage) ?? ownLaunch;
const inputs = Object.fromEntries(Object.entries(tapes).map(([name, { tape }]) => [name, shownInputs(tape)]));
const sound = hasVoice ? new Audio(URL.createObjectURL(new Blob([Uint8Array.from(fromBase64(byId("mj-voice", HTMLScriptElement).text))], { type: "audio/wav" }))) : null;
const speaker = new Speaker();

interface Shown { root: HTMLElement; canvas: HTMLCanvasElement; finger: HTMLElement; sim: Simulator; drawn: number }
const watches: Shown[] = [];

function sit(sim: Simulator, seat: number) {
  const { width, height, round } = sim.profile;
  let shown = watches[seat];
  if (!shown) {
    const canvas = h("canvas", { width, height, className: round ? "round" : "" }), finger = h("div", { className: "finger", hidden: true });
    const root = h("div", { className: "watch" }, canvas, finger);
    cover.before(root);
    shown = watches[seat] = { root, canvas, finger, sim, drawn: -1 };
  }
  Object.assign(shown, { sim, drawn: -1 });
}

const deck = new Deck(launch, { opened: sit, builds, swapped: () => speaker.forgetFiles(), back: { restored: sit, also: [] } });
let run: Generator<number, void> | null = null;
let report = "";
let watchUs = 0;
let atMs = 0;
let moving = false;
let late = false;
let speed = 1;
let voice: VoiceRecording | null = null;
let replayedFromStart = false;
let comments: Comment[] = [];

function playTape(name: string, us: number) {
  voice?.startAnotherPart();
  run?.return();
  speaker.halt();
  report = name;
  watchUs = us;
  const { tape, end } = tapes[name]!;
  run = deck.replay(tape, end, undefined, (at) => at.clockUs <= us, () => watchUs);
}

function follow() {
  const moment = watchTimeAt(recording, atMs), us = moment.watchMs * 1000, sim = deck.sim(0);
  const saved = sim && us - sim.clock > WORTH_A_CHECKPOINT_US && deck.checkpoints!.nearest(tapes[moment.report]!.tape, (at) => at.clockUs <= us);
  if (moment.report !== report || us < watchUs - WENT_BACK_US || (saved && saved.clockUs > sim.clock)) playTape(moment.report, us);
  watchUs = us;
  const deadline = performance.now() + FRAME_BUDGET_MS;
  while (run && performance.now() < deadline) {
    if (run.next().done) run = null;
    else if ((deck.sim(0)?.clock ?? 0) >= watchUs) break;
  }
  const strayed = deck.marks.some((m) => !m.same);
  if (strayed && !replayedFromStart && deck.checkpoints!.all.length) {
    replayedFromStart = true;
    deck.checkpoints!.forget();
    playTape(report, us);
  }
}

function describe() {
  const sim = deck.sim(0), other = deck.marks.find((m) => !m.same);
  if (late) return `Catching up: ${clockTime((sim?.clock ?? 0) / 1000)} of ${clockTime(watchUs / 1000)} on the watch`;
  if (sim?.crash) return `The app crashed: ${sim.crash.kind}. ${sim.crash.detail}`;
  if (sim?.exited) return "The app is closed";
  return other ? `From ${clockTime(other.clockUs / 1000)} on the watch, this isn't exactly what was recorded` : "";
}

function draw() {
  while (watches.length > deck.sims.length) watches.pop()!.root.remove();
  stage.style.setProperty("--watches", String(watches.length));
  for (const shown of watches) {
    if (shown.sim.frameCount === shown.drawn) continue;
    shown.drawn = shown.sim.frameCount;
    paintScreen(shown.canvas.getContext("2d")!, shown.sim);
  }
  const { presses, touches } = inputs[report]!, now = ({ fromUs, toUs }: { fromUs: number; toUs: number }) => fromUs <= watchUs && watchUs < toUs;
  const down = new Set(presses.filter(now).map((p) => p.key));
  for (const chip of byId("buttons", HTMLDivElement).querySelectorAll<HTMLElement>("[data-button]")) chip.classList.toggle("down", down.has(chip.dataset.button!));
  const touch = touches.findLast(now), first = watches[0];
  if (first) {
    first.finger.hidden = !touch;
    if (touch) {
      const { x, y } = fingerAt(touch, watchUs), { width, height } = first.sim.profile;
      Object.assign(first.finger.style, { left: `${(x / width) * 100}%`, top: `${(y / height) * 100}%` });
    }
  }
  const says = describe();
  if (state.textContent !== says) state.textContent = says;
  state.hidden = !says;
  if (document.activeElement !== seek || moving) seek.valueAsNumber = atMs;
  seek.setAttribute("aria-valuetext", clockTime(atMs));
  byId("clock", HTMLSpanElement).textContent = `${clockTime(atMs)} / ${clockTime(lengthMs)}`;
  const label = `Comment at ${clockTime(atMs)}`;
  if (add.textContent !== label) add.textContent = label;
}

function playVoice(on: boolean) {
  if (!sound || on !== sound.paused) return;
  if (on) void sound.play().catch((e: unknown) => { if (!(e instanceof DOMException && e.name === "AbortError")) { console.error(e); move(false); } });
  else sound.pause();
}

let lastFrame = performance.now();

function frame(now: number) {
  const passedMs = now - lastFrame;
  lastFrame = now;
  if (moving && !late) atMs = Math.min(lengthMs, sound ? Math.max(atMs, sound.currentTime * 1000) : atMs + passedMs * speed);
  const caughtUp = !late;
  follow();
  const sim = deck.sim(0);
  late = !!run && !!sim && !sim.crash && !sim.exited && watchUs - sim.clock > LATE_US;
  if (moving && (atMs >= lengthMs || sound?.ended)) {
    atMs = lengthMs;
    move(false);
  }
  playVoice(moving && !late);
  for (const watch of deck.sims) {
    if (watch === sim && moving && caughtUp && !late && speed === 1) speaker.play(watch);
    watch.sounds.length = watch.log.length = watch.notes.length = 0;
  }
  draw();
  if (voice) {
    voice.tick();
    talkButton.querySelector("span")!.textContent = `Stop ${voice.time}`;
  }
  requestAnimationFrame(frame);
}

function move(on: boolean) {
  if (on && atMs >= lengthMs) goTo(0);
  moving = on;
  if (on) speaker.wake();
  speaker.pause(!on);
  cover.hidden = true;
  playButton.ariaLabel = on ? "Pause" : "Play";
  playButton.querySelector("path")!.setAttribute("d", on ? PAUSE_ICON : PLAY_ICON);
}

function goTo(ms: number) {
  voice?.startAnotherPart();
  atMs = Math.max(0, Math.min(lengthMs, ms));
  if (sound) sound.currentTime = atMs / 1000;
  speaker.halt();
}

function changeSpeed() {
  speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!;
  speedButton.textContent = `${speed}×`;
  if (sound) sound.playbackRate = speed;
  if (speed !== 1) speaker.halt();
}

const keptHere = `mj-comments:${given.id}`;

async function change(edit: { add: { atMs: number; text: string } } | { remove: string }): Promise<Comment[]> {
  if (server) {
    const response = await fetch(`/comments?token=${server.token}&play=${server.name}`, { method: "POST", body: JSON.stringify(edit) });
    if (!response.ok) throw new Error(await response.text());
    return await response.json() as Comment[];
  }
  const next = "add" in edit ? [...comments, { ...edit.add, id: crypto.randomUUID(), at: clockTime(edit.add.atMs) }].sort((a, b) => a.atMs - b.atMs) : comments.filter((c) => c.id !== edit.remove);
  if (!remember(keptHere, () => JSON.stringify(next))) tellKept("This browser won't keep your comments. Copy them before you close the page.");
  return next;
}

const tellKept = (words: string) => { byId("kept", HTMLParagraphElement).textContent = words; };

function showComments(next: Comment[]) {
  comments = next;
  const jump = (c: Comment, label: string) => {
    const button = h("button", { textContent: label, title: c.text, ariaLabel: `Go to ${c.at}` });
    button.addEventListener("click", () => goTo(c.atMs));
    return button;
  };
  byId("comments", HTMLOListElement).replaceChildren(...comments.map((c) => {
    const remove = h("button", { textContent: "Delete", ariaLabel: `Delete the comment at ${c.at}` });
    remove.addEventListener("click", () => void save({ remove: c.id }));
    return h("li", {}, jump(c, c.at), h("p", { textContent: c.text }), remove);
  }));
  dots.replaceChildren(...comments.map((c) => {
    const dot = jump(c, "");
    dot.style.left = `${(c.atMs / lengthMs) * 100}%`;
    return dot;
  }));
  buttonById("copy").hidden = !comments.length;
}

async function save(edit: Parameters<typeof change>[0]) {
  add.disabled = true;
  try {
    showComments(await change(edit));
    if ("add" in edit) {
      text.value = "";
      text.blur();
    }
    if (server) tellKept("Saved. Your agent can read your comments.");
  } catch (e) {
    console.error(e);
    tellKept(`That wasn't saved: ${e instanceof Error ? e.message : String(e)}. Is mj still running?`);
  } finally { add.disabled = false; }
}

async function talk() {
  if (voice) return voice.stop();
  talkButton.disabled = true;
  try {
    voice = await VoiceRecording.start({
      app: recording.app, device: recording.device, talkedOver: true,
      watchMs: () => watchUs / 1000,
      inputs: () => ({ name: report, bytes: zipSync({ "tape.json": strToU8(JSON.stringify(tapes[report])), "app.zip": [packed, { level: 0 }] }) }),
      ended: () => void keepVoice(),
    });
    talkButton.ariaPressed = "true";
    move(true);
  } catch (e) {
    tellKept(`Your voice can't be recorded. ${e instanceof Error ? e.message : String(e)}`);
  } finally { talkButton.disabled = false; }
}

async function keepVoice() {
  const done = voice!;
  voice = null;
  move(false);
  talkButton.ariaPressed = "false";
  talkButton.querySelector("span")!.textContent = "Talk over it";
  tellKept("Saving your voice…");
  try {
    const saved = await done.save(server?.token ?? "");
    tellKept(("path" in saved ? `Your voice is saved in ${saved.path}. Ask your agent to go through your last recording.` : `The browser downloaded ${saved.downloaded}. Unzip it for your agent.`) + (saved.missing && ` ${saved.missing}`));
  } catch (e) {
    console.error(e);
    tellKept(`Your voice couldn't be saved. ${e instanceof Error ? e.message : String(e)}`);
  } finally { VoiceRecording.release(); }
}

byId("about", HTMLParagraphElement).textContent = `${info.profile.name}, ${clockTime(lengthMs)}${hasVoice ? ", with voice" : ""}`;
const does = Object.fromEntries(Object.entries(info.controls).map(([key, what]) => [buttonName(key), what.replaceAll("*", "")]));
byId("buttons", HTMLDivElement).append(...info.profile.buttons.filter((b) => !b.hold).map((b) => {
  const name = buttonName(b.id), chip = h("span", { textContent: [BUTTON_TEXT[name] ?? name, does[name]].filter(Boolean).join(" · ") });
  chip.dataset.button = name;
  return chip;
}));
seek.max = String(Math.round(lengthMs));
seek.addEventListener("input", () => goTo(seek.valueAsNumber));
seek.addEventListener("change", () => seek.blur());
for (const button of [cover, playButton]) button.addEventListener("click", () => move(!moving));
buttonById("back").addEventListener("click", () => goTo(atMs - SKIP_MS));
buttonById("on").addEventListener("click", () => goTo(atMs + SKIP_MS));
speedButton.addEventListener("click", changeSpeed);
mute.addEventListener("click", () => {
  const off = mute.ariaPressed !== "true";
  mute.ariaPressed = String(off);
  mute.textContent = off ? "App sound off" : "App sound on";
  speaker.setVolume(off ? 0 : 1);
});
talkButton.addEventListener("click", () => void talk());
text.addEventListener("focus", () => { if (!voice) move(false); });
byId("say", HTMLFormElement).addEventListener("submit", (e) => {
  e.preventDefault();
  if (text.value.trim()) void save({ add: { atMs: Math.round(atMs), text: text.value.trim() } });
});
text.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
  e.preventDefault();
  byId("say", HTMLFormElement).requestSubmit();
});
buttonById("copy").addEventListener("click", () => void navigator.clipboard.writeText(`Comments on the ${recording.app} recording:\n${comments.map((c) => `${c.at} ${c.text}`).join("\n")}`).then(() => tellKept("Copied.")));
document.addEventListener("keydown", (e) => {
  if (e.target === text || e.ctrlKey || e.metaKey || e.altKey) return;
  const act = { " ": () => move(!moving), ArrowLeft: () => goTo(atMs - SKIP_MS), ArrowRight: () => goTo(atMs + SKIP_MS), c: () => text.focus() }[e.key];
  if (!act || (e.key === " " && e.target instanceof HTMLButtonElement)) return;
  e.preventDefault();
  act();
});
for (const controls of [byId("controls", HTMLDivElement), dots]) controls.addEventListener("click", (e) => { if (e.detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur(); });

showComments(server ? given.comments : recall(keptHere, (saved) => JSON.parse(saved) as Comment[], given.comments));
const asked = /[#&]t=(\d+):(\d\d)/.exec(location.hash);
if (asked) goTo((Number(asked[1]) * 60 + Number(asked[2])) * 1000);
move(false);
cover.hidden = false;
requestAnimationFrame(frame);
