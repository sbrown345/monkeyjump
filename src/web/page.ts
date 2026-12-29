import { type BackgroundRun, type ServiceEvent, syncText } from "../sim/processes.ts";
import { CannotSave } from "../sim/saved-state.ts";
import type { Simulator } from "../sim/sim.ts";
import { CannotSwap } from "../sim/swap.ts";
import type { NotificationLaunch } from "../toybox/background.ts";
import { agentTools, offerTools } from "./agent.ts";
import { boldParts } from "./bold.ts";
import { Clip, download, homeScreenIcon, LONGEST_CLIP_S, type Look, takePicture } from "./capture.ts";
import { openAppTabs } from "./debug/app-tabs.ts";
import { CompanionPanel, readCompanion } from "./companion-panel.ts";
import { DebugPanel } from "./debug/debugger.ts";
import { h } from "./debug/dom.ts";
import { Gamepads } from "./gamepad.ts";
import { readKnob } from "./knobs.ts";
import { leftBy, type Visitor } from "./launch.ts";
import { capOf, isSwipe, type KeyTarget, pageKeys, SIDES } from "./keys.ts";
import { KeptRun, type Left, textHash } from "./kept-run.ts";
import { Keyboard, keyLabels } from "./keyboard.ts";
import { connectTab } from "./live-tab.ts";
import { WebLink } from "./link.ts";
import { FLAT_MG, type Pose, Tilt } from "./motion.ts";
import { Builds, deltaIn, engineOf, wayTo } from "./builds.ts";
import { fromBase64 } from "./bundle.ts";
import { launchInPage, openAside } from "./player.ts";
import { recall, remember } from "./remember.ts";
import { reportZip, type SavedTape } from "./debug/report.ts";
import { SignInCard } from "./sign-in-card.ts";
import { ReportDialog, saveReport } from "./report-dialog.ts";
import { ScreenLight } from "./screen-light.ts";
import { Seat } from "./seat.ts";
import { howItWent, serviceButtons } from "./service-buttons.ts";
import { SimulatePanel } from "./simulate.ts";
import { Speaker } from "./speaker.ts";
import { StateStore } from "./state-store.ts";
import { type Action, buildsIn, Deck, type Entry, type Moment, tooLong } from "./tape.ts";
import { fetchMoment, post, TalkPanel, triedInAddress } from "./talk.ts";
import { TiltView } from "./tilt-view.ts";
import { VoiceRecording } from "./voice.ts";

declare const MJ_SERVE_TOKEN: string;

const FRAME_BUDGET_MS = 24;
const MAX_LAG_MS = 250;
const STEP_AT_MOST_US = 500_000;
const VOLUME_KEY = "mj-volume";
const FIRST_VOLUME = 50;
const KEYBOARD_KEY = "mj-keyboard";
const PAGE_FOR_KEYBOARD_AND_FULL_WATCH = { width: 900, height: 1130 };
const PAGE_FOR_KEYBOARD = { width: 700, height: 600 };
const NOTE_MS = 6000;
const LONG_NOTE_MS = 15_000;
const OFF_GRID_PX = 0.1;
const TILT_PX = 104;
const MARK_EVERY_US = 500_000;
const KEEP_LINES = 200;
const KEEP_RUN_EVERY_MS = 1000;
const SAVE_STATE_EVERY_MS = 10_000;
const TRY_AGAIN_MS = 250;
const HIDDEN_SLICE_MS = 500;
const FACE_AWAKE_MS = 1000;
const SLEEP_DRAW_MS = 50;
const LEAD_IN_MS = 3000;
const STARTING_DRAWN_WITHIN_MS = 200;
const VOLUME_STEPS: Record<string, number> = { "-": -10, _: -10, "=": 10, "+": 10 };

declare global {
  interface Window { mjApp?: Promise<Uint8Array> }
}

function byId<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`the page has no #${id}`);
  return element;
}

// Unpacking a big app freezes the page for a second or more. The spinner keeps turning if it was drawn before that.
function showStarting() {
  const loading = document.querySelector(".loading")!;
  loading.classList.add("starting");
  loading.querySelector("span")!.textContent = "Starting";
  return new Promise<void>((done) => {
    requestAnimationFrame(() => setTimeout(done));
    setTimeout(done, STARTING_DRAWN_WITHIN_MS);
  });
}

const builds = [...document.querySelectorAll<HTMLScriptElement>("script.mj-app")];
const askedFor = new URLSearchParams(location.hash.slice(1)).get("watch");
const build = builds.find((b) => b.dataset.device === askedFor) ?? builds[0]!;
const bar = byId("bar", HTMLDivElement);

function fitBar() {
  bar.classList.remove("crowded");
  const inMenu = getComputedStyle(byId("menu", HTMLButtonElement)).display !== "none";
  bar.classList.toggle("crowded", !inMenu && [bar, ...bar.querySelectorAll("h1, #links")].some((part) => part.scrollWidth > part.clientWidth));
}

new ResizeObserver(fitBar).observe(byId("page", HTMLDivElement));

const beside = await window.mjApp;
await showStarting();
const packed = beside ?? fromBase64(build.text);
const player = await openAside(packed);
const { info } = player;
const trying = MJ_SERVE_TOKEN ? triedInAddress() : null;
// What the player only tries must not change what the app itself saved.
if (trying) info.storageKey += ":trying";
const { profile, kind } = info;
const keys = pageKeys(info.keys);

for (const [name, px] of [["--wide", profile.width], ["--tall", profile.height]] as const) document.documentElement.style.setProperty(name, String(px));
for (const name of document.querySelectorAll(".watch-name")) name.textContent = profile.name;
const shop = document.querySelector<HTMLAnchorElement>("#links .shop");
if (shop) shop.href = build.dataset.shop!;
const device = byId("device", HTMLSelectElement);
device.hidden = builds.length < 2;
device.append(...builds.map((b) => new Option(b.dataset.name, b.dataset.device, false, b === build)));
device.addEventListener("change", () => { location.hash = String(new URLSearchParams({ watch: device.value })); });
addEventListener("hashchange", () => location.reload());

const mute = byId("mute", HTMLButtonElement);
const volume = byId("volume", HTMLInputElement);
const exact = byId("exact", HTMLButtonElement);
const expand = byId("expand", HTMLButtonElement);
const fullscreen = byId("fullscreen", HTMLButtonElement);
const second = byId("second", HTMLButtonElement);
const chooser = byId("chooser", HTMLElement);
const row = byId("row", HTMLDivElement);
const record = byId("record", HTMLButtonElement);
const sleep = byId("sleep", HTMLButtonElement);
const glance = byId("glance", HTMLButtonElement);
const motion = byId("motion", HTMLButtonElement);
const note = byId("note", HTMLParagraphElement);
const stage = byId("stage", HTMLDivElement);

const firstRoot = stage.querySelector<HTMLElement>(".seat")!;
const blankRoot = firstRoot.cloneNode(true) as HTMLElement;
const menuHeldOn = profile.buttons.find((b) => b.id === "menu" && b.hold)?.holdOn;
const menuKey = info.menu ? (menuHeldOn === "esc" ? "back" : menuHeldOn) : undefined;
const speaker = new Speaker();
const screenLight = new ScreenLight();
const seats: Seat[] = [];
const sims = () => seats.map((s) => s.sim).filter(Boolean);
const said: { atMs: number; text: string }[] = [];
const travelled = new WeakMap<Simulator, number>();
const ownBuild = build.dataset.build!;
const earlier = MJ_SERVE_TOKEN ? new Builds(ownBuild, player.files) : null;
const deck = new Deck(earlier?.launch(player.launch, launchInPage) ?? player.launch, { opened, ...(earlier && { builds: earlier, swapped }), keepFrameTimes: !!MJ_SERVE_TOKEN, ...(info.debug && { back: { restored: sit, also: [said] } }) });
let playedAgain = false;
const act = (seat: Seat, ...action: Action) => {
  if (deck.replaying) return undefined;
  takeHold();
  return deck.act(seats.indexOf(seat), ...action);
};
const run = (sim: Simulator, untilUs: number, stop: () => boolean) => {
  takeHold();
  deck.run(sims().indexOf(sim), untilUs, stop);
};
const actOnAll = (...action: Action) => { for (const seat of seats) if (seat.sim) act(seat, ...action); };
const link = info.phone ? new WebLink(info.link, `${info.storageKey}:web`, info.web, info.companion !== undefined, (phone) => actOnAll("phone", phone)) : null;
const simulate = new SimulatePanel(info.debug ? info.knobs.filter((key) => key !== "heading") : info.knobs, info.face, kind === "field", sims, actOnAll, [serviceButtons(info, { start: startService, send: sendFromPhone }), info.debug ? undefined : link?.body], info.debug ? null : (open) => { byId("simulated", HTMLButtonElement).ariaPressed = String(open); });
let pose: Pose | null = null;
const tilt = new Tilt((next) => { pose = next; lie(selected); });
const tiltControl = info.tiltControl ? new TiltView(TILT_PX, profile.round, profile.width / profile.height, { turn: (by) => tilt.dragBy(by), end: () => tilt.letGo() }) : null;
if (tiltControl) tiltControl.root.id = "tilt";
const labels = keyLabels(profile, keys, info.controls, info.icons ?? {}, info.highlight);
const keyboard = new Keyboard();
const keyboardSwitch = byId("show-keyboard", HTMLButtonElement);
keyboardSwitch.before(keyboard.root);
let selected = addSeat(firstRoot);
const debug = info.debug && new DebugPanel({
  info, packed, deck, said,
  seat: () => selected,
  screens: () => screens(),
  act: (...action) => act(selected, ...action),
  restart: (notification) => restart(selected, notification),
  halt: () => { speaker.halt(); releaseAll(); },
  goTo(...where) {
    if (MJ_SERVE_TOKEN && !deck.replaying) voice?.startAnotherPart();
    return goTo(...where);
  },
  builds: earlier,
  network: link?.body,
  sensors: { profile, tilt, reads: info.tilt, readsHeading: info.heading, turn: (deg) => simulate.turn("heading", String(deg)), play: (samples) => act(selected, "motion", samples), screen: () => selected.screen, values: simulate.root },
  freshTest: player.forTests,
  sleepingFace: kind === "face" && profile.display === "amoled" ? sleepingFace : undefined,
  loadAppTabs: info.debug?.tabs === undefined ? undefined : () => openAppTabs(info.debug!.tabs!),
  constants: info.debug?.constants,
});
const report = new ReportDialog({
  opened: () => { speaker.halt(); releaseAll(); },
  save: (wrong) => saveReport({ info, builds: earlier, sim: seats[0]!.sim, tape: deck.tape, end: deck.now, said, shot: null, spot: null, wrong }, packed, screens()),
  tell,
});
document.body.append(report.root);
const reportProblem = () => { if (debug) debug.pauseOn("recorder"); else report.open(); };
byId("problem", HTMLButtonElement).addEventListener("click", reportProblem);
const talk = MJ_SERVE_TOKEN ? new TalkPanel(MJ_SERVE_TOKEN, {
  opened: () => { speaker.halt(); releaseAll(); },
  moment: () => ({ atMs: seats[0]!.sim.nowMs(), frame: seats[0]!.sim.frameCount, view: seats[0]!.sim.views.map((v) => v.view.cls.name).join(" > ") }),
  run(text, spot) {
    if (tooLong(deck.tape, deck.now)) throw new Error("The app has been open too long to play again. Restart it first.");
    deck.flush();
    return reportZip({ info, builds: earlier, sim: seats[0]!.sim, tape: deck.tape, end: deck.now, said, shot: null, spot, wrong: text }, "run.zip", packed, []);
  },
  screen: () => seats[0]!.screen,
  tell,
}) : null;
if (talk) {
  byId("page", HTMLDivElement).append(talk.root, talk.look);
  for (const type of ["pointerdown", "click"] as const) stage.addEventListener(type, (e) => {
    if (!talk.isWriting) return;
    e.stopPropagation();
    e.preventDefault();
    if (type === "pointerdown") talk.pointAt(e as PointerEvent);
  }, true);
}
let startedAt = 0;
let tickedAt = performance.now();
let ticking = 0;
let agentPlays = false;
let voice: VoiceRecording | null = null;
let asksForMicrophone = false;
const voiceButton = MJ_SERVE_TOKEN ? makeVoiceButton() : null;
if (talk) makeTalkButton();
const companion = info.companion === undefined ? null : await openCompanion(info.companion);
const place = info.debug?.tests?.run || trying ? null : await KeptRun.open(info.storageKey, ownBuild);
const keptRun = place instanceof KeptRun ? place : null;
const left = keptRun?.read() ?? null;
const states = keptRun && await StateStore.open(keptRun.key, engineOf(ownBuild) ?? ownBuild);
if (keptRun) {
  keptRun.onRefuse = (why) => {
    if (why !== "by hand") tell(`${why === "too long" ? "This has run too long" : "There's no room left in this browser"} to keep your place. If you reload, the app opens again with what it has saved.`);
  };
  keptRun.onDrop = (key) => { try { states?.drop(key); } catch (e) { console.warn(e); } };
}
let pickingUp: "now" | "skipped" | null = null;
let keptAtMs = 0;
let saveStateAtMs = performance.now() + SAVE_STATE_EVERY_MS;
let refusedStates = 0;
const signInCard = new SignInCard((values) => {
  const seat = seats.find((s) => s.sim.sys.signIn);
  if (deck.replaying) throw new Error(REPLAYING);
  if (!seat) return tell("The app has stopped waiting for a sign-in.");
  const ran = seat.sim.sys.runs.length;
  act(seat, "signin", values);
  seat.saveIfWritten();
  const run = seat.sim.sys.runs[ran];
  tell(run ? howItWent(run) : seat.sim.exited ? "The app gets your sign-in when it next opens." : "The app has your sign-in.");
});
byId("page", HTMLDivElement).append(signInCard.root);
launch(selected);
byId("debug", HTMLButtonElement).hidden = !debug;
byId("debug", HTMLButtonElement).addEventListener("click", () => { debug?.toggle(); if (toolsBeside()) companion?.show(false); });

// DevTools at the right and a companion at the left would leave the watch no room.
function toolsBeside() { return parseFloat(document.documentElement.style.getPropertyValue("--dock-right")) > 0; }

const REPLAYING = "the watch is playing its recording again: wait until it is done";

function startService(event: ServiceEvent) {
  if (deck.replaying) throw new Error(REPLAYING);
  serviceRan(act(selected, "service", event) as BackgroundRun);
}

function sendFromPhone(message: unknown) {
  if (deck.replaying) throw new Error(REPLAYING);
  if (!link?.phone) throw new Error("the watch has no phone connected: turn it on under Simulate");
  if (selected.down && !selected.sim.sys.registered.includes("message")) restart(selected);
  const run = act(selected, "message", JSON.stringify(message)) as BackgroundRun | null;
  if (run) serviceRan(run);
}

function serviceRan(run: BackgroundRun) {
  selected.saveIfWritten();
  tell(howItWent(run));
}

async function openCompanion(source: string): Promise<CompanionPanel | null> {
  try {
    return new CompanionPanel(await readCompanion(source), {
      name: profile.name, width: profile.width, height: profile.height, round: profile.round,
      send(message) {
        sendFromPhone(message);
      },
      run: (ms) => (agentPlays ? advance(ms) : new Promise((done) => setTimeout(done, ms))),
    }, () => { if (toolsBeside()) debug?.toggle(); }, info.storageKey, byId("code", HTMLButtonElement));
  } catch (e) {
    console.error(e);
    setTimeout(() => tell(`The page's companion can't be used: ${e instanceof Error ? e.message : String(e)}`));
    return null;
  }
}

function addSeat(root: HTMLElement): Seat {
  const number = seats.length + 1;
  const seat = new Seat(root, {
    profile, title: info.title, controls: info.controls, icons: info.icons ?? {}, highlight: info.highlight ?? [], keys: info.keys, menuKey,
    storageKey: number === 1 ? info.storageKey : `${info.storageKey}:${number}`,
    kind, act,
    touched: select,
    restart,
    openFromGlance: (s) => restart(s),
    // Until a replay ends, the watch has older data than what is saved.
    maySave: () => !deck.replaying && !pickingUp,
    // After a crash, inputs that end before what the app saved couldn't be picked up.
    saving: keepRun,
  });
  seats.push(seat);
  return seat;
}

function sit(sim: Simulator, number: number) {
  while (seats.length <= number) addSeat(stage.appendChild(blankRoot.cloneNode(true) as HTMLElement));
  seats[number]!.use(sim);
  travelled.delete(sim);
}

function opened(sim: Simulator, number: number) {
  sit(sim, number);
  debug?.opened(sim);
  if (sim.process === "glance") return;
  const from = number ? `${number + 1}: ` : "";
  if (!number) said.length = 0;
  sim.onPrint = (line) => {
    said.push({ atMs: line.ms, text: from + line.text });
    if (said.length > KEEP_LINES) said.shift();
    if (deck.replaying) return;
    console.log(from + line.text);
    debug?.print(sim, from, line);
  };
  sim.onVibrate = (pattern) => { if (!deck.replaying && seats[number] === selected) navigator.vibrate?.(pattern); };
  sim.onTransmit = (json) => { if (!deck.replaying) companion?.receive(JSON.parse(json)); };
  sim.onWeb = (record) => {
    if (deck.replaying) return;
    link?.hear(record);
    if (record.op === "openWebPage") openPage(record.url);
    if (record.op === "makeOAuthRequest") {
      if (record.code) tell("The app wants you to sign in, but the watch has no phone connected. Turn it on under Simulate.");
      else showSignIn();
    }
  };
  sim.onActivitySaved = ({ name, bytes }) => {
    if (deck.replaying) return;
    download(new File([Uint8Array.from(bytes)], name, { type: "application/vnd.ant.fit" }));
    tell(`The app saved an activity: ${name}`);
  };
}

function swapped() {
  speaker.forgetFiles();
  debug?.swapped();
}

function putNewBuildIn(): string | null {
  try {
    deck.swap(ownBuild);
    return null;
  } catch (e) {
    if (e instanceof CannotSwap) return e.message;
    console.error(e);
    return `putting it in went wrong (${e instanceof Error ? e.message : String(e)})`;
  }
}

async function bringBuilds(ids: string[]): Promise<string | null> {
  if (ids.some((id) => engineOf(id) !== engineOf(ownBuild))) return "mj itself changed too";
  if (ids.every((id) => earlier!.has(id))) return null;
  try {
    const names = await (await post("/builds", MJ_SERVE_TOKEN)).json() as string[], ways = ids.map((id) => wayTo(id, ownBuild, names));
    if (ways.includes(null)) return "mj serve doesn't have the build you were on any more";
    const missing = [...new Set(ways.flatMap((way) => way!))].filter((name) => deltaIn(name) && !earlier!.deltas.has(name));
    await Promise.all(missing.map(async (name) => earlier!.deltas.set(name, new Uint8Array(await (await post(`/builds/${name}`, MJ_SERVE_TOKEN)).arrayBuffer()))));
    return null;
  } catch (e) {
    console.warn(e);
    return "the build you were on couldn't be fetched from mj serve";
  }
}

function visitor(epochS = Date.now() / 1000): Visitor {
  return { epochS, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, randomSeed: Math.floor(Math.random() * 0x7fffffff), ...(earlier && { build: ownBuild }) };
}

function sleepingFace(): Simulator {
  const sim = player.launch({ ...visitor(selected.sim.timeS()), storage: selected.storageNow() });
  sim.watch = structuredClone(selected.sim.watch);
  sim.start();
  sim.runFor(FACE_AWAKE_MS);
  sim.enterSleep();
  sim.runFor(SLEEP_DRAW_MS);
  return sim;
}

function launch(seat: Seat, storage = seat.stored(info.storage), notification?: NotificationLaunch, left = seat.sim ? leftBy(seat.sim) : null) {
  const again = !!seat.sim;
  if (MJ_SERVE_TOKEN && again) voice?.startAnotherPart();
  act(seat, "open", { ...visitor(), ...(storage && { storage }), ...(notification && { notification }), ...(left && { left }) });
  if (again) debug?.startedAgain(seats.indexOf(seat) ? "2: " : "");
  simulate.apply(seat.sim, (...action) => act(seat, ...action));
  if (link) act(seat, "phone", link.phone);
  lie(seat);
  act(seat, "start");
  startedAt = performance.now() - seat.sim.clock / 1000;
  if (again) showSignIn();
}

// After a recording, nobody holds what was held in it, and each watch lies as the page shows it.
function takeHold() {
  if (!playedAgain) return;
  playedAgain = false;
  deck.letGo();
  const accel = pose?.accel ?? FLAT_MG;
  for (const [seat, sim] of deck.sims.entries()) if (sim.sensor.moves.at(-1)!.accel.some((mg, axis) => mg !== accel[axis])) deck.act(seat, "tilt", ...accel);
  if (!deck.build || deck.build === ownBuild) return;
  const why = putNewBuildIn();
  tell(why ? `From here you play the build that ran at this moment. The newest one can't go in, because ${why}.` : "You went back to before the last edit. The newest build is in again from here.");
}

function lie(seat: Seat) {
  if (!pose) return;
  act(seat, "tilt", ...pose.accel);
  if (pose.heading !== undefined) act(seat, "heading", pose.heading);
}

function showGlance(seat: Seat) {
  if (deck.replaying) return;
  speaker.halt();
  seat.releaseAll();
  act(seat, "glance");
  act(seat, "start");
  debug?.restarted();
  startedAt = performance.now() - seat.sim.clock / 1000;
  nextTick();
}

// Takes the watch to a moment or an earlier frame and stops it there, by playing the tape again from the nearest checkpoint.
async function goTo(tape: Entry[], end: Moment, stopAtFrame = Infinity): Promise<void> {
  if (deck.replaying) return;
  speaker.halt();
  tilt.release();
  cancelAnimationFrame(ticking);
  let caught = false;
  const last = Math.min(stopAtFrame, end.frame || Infinity);
  // A glance's frames count from 1 again.
  const opened = tape.findLastIndex(([seat, , , what]) => seat === 0 && (what === "open" || what === "glance"));
  const drawn = () => (deck.tape.length > opened ? deck.sim(0)?.frameCount ?? 0 : 0);
  const stop = () => {
    // DevTools needs to see the last frame being drawn, so it starts watching one before.
    if (!caught && drawn() >= last - 1) { caught = true; debug?.watchNextFrame(); }
    return drawn() >= stopAtFrame;
  };
  const early = (at: Moment) => at.entries <= opened || at.frame < last;
  for (const far of deck.replay(tape, end, stop, early)) {
    debug?.rewinding(far);
    await new Promise((done) => setTimeout(done));
  }
  while (seats.length > deck.sims.length) dropSecond();
  const strayed = deck.marks.find((m) => !m.same), byHand = !!debug?.hasEdits || deck.tape.some((e) => e[3] === "by hand");
  if (strayed && !byHand && deck.checkpoints?.all.length) {
    console.warn(`The screen at ${(strayed.clockUs / 1e6).toFixed(1)} s isn't the one recorded, so the recording plays again from the start.`);
    deck.checkpoints.forget();
    return goTo(tape, end, stopAtFrame);
  }
  // An input in the list says when it was, not in which frame, so the first time through only finds the frame.
  if (!caught && drawn() > 0) return goTo(tape, { ...end, frame: drawn() });
  arrived(() => debug?.rewound());
}

function arrived(tellTools: () => void) {
  playedAgain = true;
  deck.resume();
  for (const seat of seats) { seat.sim.sounds.length = 0; seat.save(); }
  startedAt = performance.now() - seats[0]!.sim.clock / 1000;
  markedUs = seats[0]!.sim.clock;
  showSeats();
  tellTools();
  for (const seat of seats) afterRun(seat, true);
  showSignIn();
  nextTick();
}

// Plays what was kept before the page was reloaded, to where it was then. A run on an earlier build is brought back on
// that build, and then this one goes in. When it can't, this build plays the whole run.
async function pickUp({ run, tape, end, selected: chosen, savedMs, behind, ranOn, otherBuild, storage }: Left): Promise<boolean> {
  pickingUp = "now";
  keptRun!.trying();
  let kept: Awaited<ReturnType<StateStore["read"]>> = null, wrong: unknown, newer = false, fromStart = false;
  const showFar = (far: number) => seats[0]!.show(`${fromStart ? "New build. Playing it to where you were" : "Picking up where you left off"}… ${Math.round(far * 100)}%\n\nTap to start again`);
  const skipped = () => pickingUp === "skipped";
  const playAgain = async (start?: Parameters<Deck["replay"]>[5]) => {
    showFar(0);
    for (const far of deck.replay(tape, end, skipped, undefined, undefined, start, fromStart)) {
      showFar(far);
      await new Promise((done) => setTimeout(done));
    }
    if (deck.marks.some((m) => !m.same)) throw new Error("the screen isn't the one it was");
  };
  const played = async (start?: Parameters<Deck["replay"]>[5]) => {
    wrong = undefined;
    try { await playAgain(start); } catch (e) { wrong = e; }
    if (wrong) deck.checkpoints?.forget();
    return !wrong;
  };
  showFar(0);
  const named = buildsIn(tape), builds = named.length ? named : [ranOn];
  let why = !otherBuild && builds.every((id) => id === ranOn) ? null : earlier ? await bringBuilds(builds) : "this page has only its own build";
  if (!why) {
    kept = await states?.read(run).catch((e: unknown) => void console.warn(e)) ?? null;
    if (kept && kept.saved.entries > tape.length) kept = null;
    if (kept) {
      const { saved, said: before } = kept;
      if (!await played({ saved, restored: () => { said.splice(0, said.length, ...before); } })) {
        console.warn("The saved state couldn't be used, so the whole run plays again.", wrong);
        kept = null;
      }
    }
    if (!kept) await played();
    if (otherBuild && !skipped()) why = wrong ? "what you played didn't come out the same on the build you were on" : putNewBuildIn();
  }
  if (why && !skipped()) {
    if (wrong) console.warn(wrong);
    kept = null;
    fromStart = true;
    deck.checkpoints?.forget();
    await played();
  }
  if (!skipped() && !wrong) newer = otherBuild ? storage !== undefined && storage !== textHash(seats[0]!.storedNow) : deck.sims.some((_, i) => seats[i]!.savedIsOther(info.storage));
  const stopped = skipped() || !!wrong || newer;
  pickingUp = null;
  if (stopped) {
    if (wrong) console.error(wrong);
    while (seats.length > 1) {
      if (deck.sims.length > 1) act(seats.at(-1)!, "close");
      dropSecond();
    }
    launch(seats[0]!);
    keepRun();
    debug?.restarted();
    if (newer) tell("What the app saved is newer than where you left off, so it opened again with that.");
    else if (wrong) tell("The page couldn't pick up where you left off, so the app opened again with what it had saved.");
    return false;
  }
  if (kept) keptRun!.goOn(run, deck.tape);
  while (seats.length > deck.sims.length) dropSecond();
  for (const seat of seats) seat.use(seat.sim);
  const awayS = (Date.now() - savedMs) / 1000;
  if (!info.watch?.some(([key]) => key === "time")) for (const seat of seats) act(seat, "epoch", seat.sim.epochS + awayS);
  simulate.takeUp(deck.tape, seats[0]!.sim);
  arrived(() => debug?.restarted());
  if (seats[chosen]) select(seats[chosen]);
  if (seats[0]!.sim.crash) return true;
  tell(fromStart ? `This is the new build. It played your moves again from the start, because ${why}. If the edit changes how the game plays, they may have led somewhere else.`
    : otherBuild ? "The new build is in, right where you were. What the game had already made keeps the values it had."
    : behind ? "Picked up a little before where you left off: this browser had no room for the rest." : "Picked up where you left off.", { label: "Start again", run: () => restartByHand(seats[0]!) });
  if (fromStart) hideNoteAfter(LONG_NOTE_MS);
  return true;
}

// Plays a note's run on this build to just before the note, and hands over.
async function playMoment({ tape, end }: SavedTape) {
  const untilUs = Math.max(0, end.clockUs - LEAD_IN_MS * 1000), before = tape.filter(([, , clockUs, what], i) => i === 0 || clockUs <= untilUs || what === "frames");
  pickingUp = "now";
  try {
    for (const far of deck.replay(before, { entries: 0, ticks: 0, clockUs: untilUs, frame: 0 }, () => pickingUp === "skipped", undefined, undefined, undefined, true)) {
      seats[0]!.show(`Playing to your note… ${Math.round(far * 100)}%\n\nTap to start again`);
      await new Promise((done) => setTimeout(done));
    }
  } finally {
    const skipped = pickingUp !== "now";
    pickingUp = null;
    if (skipped) launch(seats[0]!);
  }
  while (seats.length > deck.sims.length) dropSecond();
  for (const seat of seats) seat.use(seat.sim);
  simulate.takeUp(deck.tape, seats[0]!.sim);
  arrived(() => debug?.restarted());
  if (!seats[0]!.sim.crash) tell("This is just before your note. Play on.");
}

function keepRun() {
  if (!keptRun || deck.replaying || pickingUp) return;
  keptAtMs = performance.now();
  if (seats[0]!.down) keptRun.forget("ended");
  else {
    deck.flush();
    keptRun.keep(deck.tape, deck.now, Date.now(), seats.indexOf(selected), textHash(seats[0]!.known));
  }
}

function saveState() {
  if (!states || performance.now() < saveStateAtMs) return;
  keepRun();
  if (!keptRun!.run) return;
  let saved = null;
  try {
    saved = deck.save(states.has);
  } catch (e) {
    if (!(e instanceof CannotSave)) {
      saveStateAtMs = Infinity;
      return console.warn("The app's state can't be saved, so a reload plays the whole run again.", e);
    }
  }
  refusedStates = saved ? 0 : refusedStates + 1;
  saveStateAtMs = performance.now() + (saved ? SAVE_STATE_EVERY_MS : Math.min(SAVE_STATE_EVERY_MS, TRY_AGAIN_MS * 2 ** refusedStates));
  if (!saved) return;
  const saving = saveStateAtMs;
  saveStateAtMs = Infinity;
  states.save(keptRun!.run, saved, said.slice()).then(() => { saveStateAtMs = saving; }, (e: unknown) => console.warn("The app's state can't be saved here, so a reload plays the whole run again.", e));
}

function dropSecond() {
  const other = seats.pop()!;
  if (selected === other) selected = seats[0]!;
  other.root.remove();
}

function restart(seat: Seat, notification?: NotificationLaunch, storage = seat.storageNow(), left?: null) {
  if (pickingUp) pickingUp = "skipped";
  if (deck.replaying) return;
  speaker.halt();
  launch(seat, storage, notification, left);
  if (seat === selected) debug?.restarted();
  nextTick();
}

function restartByHand(seat: Seat) {
  if (pickingUp) pickingUp = "skipped";
  if (deck.replaying) return;
  const which = seats.length > 1 ? `Watch ${seats.indexOf(seat) + 1}` : info.title;
  if (seat.showsGlance) showGlance(seat);
  else restart(seat);
  if (!seat.sim.storage.size) return tell(`${which} restarted.`);
  tell(`${which} restarted. What it saved is still there.`, { label: "Erase and start over", run: () => {
    restart(seat, undefined, info.storage ?? {}, null);
    seat.save();
    tell(`${which} started over.`);
  } });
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
  if (tiltControl) selected.root.querySelector('[data-key="enter"]')!.after(tiltControl.root);
  document.body.classList.toggle("two", two);
  second.ariaPressed = String(two);
  chooser.hidden = !two;
  for (const only of document.querySelectorAll<HTMLElement>("#choose-keys, .untried")) only.hidden = !two;
  drawKeyboard();
  for (const [i, seat] of seats.entries()) {
    seat.root.classList.toggle("selected", seat === selected);
    chooser.children[i]!.ariaPressed = String(seat === selected);
  }
}

function toggleSecond() {
  if (deck.replaying) return;
  if (voice) return tell("Stop recording your voice first.");
  if (asksForMicrophone) return tell("Answer the browser's question about the microphone first.");
  const [first, other] = seats;
  if (clip) void film();
  if (other) {
    select(first!);
    other.releaseAll();
    other.save();
    act(other, "close");
    dropSecond();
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
  run(sim, sim.clock + STEP_AT_MOST_US, () => sim.frameCount > from || !!debug?.paused);
  startedAt = now - sim.clock / 1000;
}

function play(sim: Simulator, now: number) {
  if (now - startedAt - sim.clock / 1000 > MAX_LAG_MS) startedAt = now - sim.clock / 1000;
  const deadline = performance.now() + FRAME_BUDGET_MS;
  run(sim, (now - startedAt) * 1000, () => performance.now() > deadline || !!debug?.frozen);
}

function moveOn(seat: Seat) {
  const { sim } = seat, second = Math.floor(sim.clock / 1e6), passed = second - (travelled.get(sim) ?? second);
  travelled.set(sim, second);
  if (passed > 0 && sim.watch.gps && sim.watch.speed) act(seat, "travel", passed);
}

let markedUs = 0;

function mark() {
  const { clock } = seats[0]!.sim;
  if (seats[0]!.down || (clock >= markedUs && clock - markedUs < MARK_EVERY_US)) return;
  markedUs = clock;
  deck.mark();
  debug?.marked();
}

function tick(now: number) {
  keepExact();
  if (deck.replaying) return;
  if (MJ_SERVE_TOKEN && voice) {
    voice.tick();
    voiceButton!.querySelector("span")!.textContent = voice.time;
  }
  if (report.isOpen || talk?.isWriting || talk?.look.open) {
    startedAt += now - tickedAt;
    tickedAt = now;
    return nextTick();
  }
  const leading = selected.down ? seats.find((s) => !s.down) : selected;
  pads.poll();
  screenLight.update(!!leading);
  if (!leading) return pads.connected ? nextTick() : undefined;
  if (debug) startedAt += (now - tickedAt) * (debug.frozen ? 1 : 1 - debug.speed);
  const passedS = Math.min(MAX_LAG_MS, now - tickedAt) / 1000;
  tickedAt = now;
  tilt.step(passedS);
  if (agentPlays) { startedAt = now - leading.sim.clock / 1000; debug?.frame(); return nextTick(); }
  const stepping = !!debug?.frozen;
  if (stepping) debug?.frame();
  if (debug && stepping) {
    if (debug.steps === 0) return nextTick();
    debug.steps--;
  }
  try {
    if (stepping) stepFrame(leading.sim, now);
    else play(leading.sim, now);
  } catch (e) {
    console.error(e);
    if (MJ_SERVE_TOKEN) voice?.tick();
    for (const seat of seats) seat.show(`The simulator stopped: ${e instanceof Error ? e.message : String(e)}\n\nTap to restart`);
    return;
  }
  settle(stepping);
  tiltControl?.show(tilt.now, selected.screen, now);
  debug?.frame();
  showMode();
  if (clip) filming(clip);
  nextTick();
}

function settle(stepping: boolean) {
  if (debug?.paused) debug.update();
  for (const seat of seats) if (!seat.down) afterRun(seat, stepping);
  if (!stepping) for (const seat of seats) if (!seat.down) moveOn(seat);
  if (MJ_SERVE_TOKEN) voice?.tick();
  mark();
  if (performance.now() - keptAtMs > KEEP_RUN_EVERY_MS || seats[0]!.down) keepRun();
  saveState();
}

// Runs the watch as fast as it goes, for an agent. A hidden tab gets no animation frames, and only one timer a second.
async function advance(ms: number) {
  const untilUs = selected.sim.clock + ms * 1000;
  while (!selected.down && !debug?.paused && selected.sim.clock < untilUs) {
    const slice = performance.now() + (document.hidden ? HIDDEN_SLICE_MS : FRAME_BUDGET_MS);
    run(selected.sim, untilUs, () => performance.now() > slice || !!debug?.paused);
    settle(false);
    await new Promise((done) => setTimeout(done));
    if (MJ_SERVE_TOKEN) liveTab?.check();
    if (!agentPlays) throw new Error("the player took over");
  }
}

function playByAgent(on: boolean) {
  if (agentPlays === on) return;
  agentPlays = on;
  if (!on) for (const seat of seats) seat.releaseAll();
  startedAt = performance.now() - selected.sim.clock / 1000;
  speaker.halt();
  tell(on ? "An agent is playing. The watch waits between its moves. Press a key or click to take over." : "");
}

let cannotSave = false;

function afterRun(seat: Seat, stepping: boolean) {
  const { sim } = seat, chosen = seat === selected;
  if (seat.paintIfDrawn(stepping) && chosen) debug?.update();
  if (!chosen) sim.sounds.length = 0;
  else if (!stepping) speaker.play(sim);
  sim.log.length = 0;
  sim.notes.length = 0;
  if (!seat.saveIfWritten() && !cannotSave) {
    cannotSave = true;
    tell("This browser won't let the page save here, so what the app saves is lost when you close it. Try it in a tab of its own.");
  }
  if (sim.crash) {
    for (const w of sim.warnings) console.warn(`[${w.kind}] ${w.text}`);
    console.error(sim.crash);
    if (chosen) debug?.crashed();
    seat.show(`${info.title} crashed\n${sim.crash.kind}\n${sim.crash.detail}\n\nTap to restart`);
    if (!debug) tell(`${info.title} crashed.`, { label: "Report a problem", run: reportProblem });
  } else if (sim.exited) {
    const synced = sim.sys.syncs.at(-1);
    seat.show(sim.leftFor ? `${info.title} opened ${sim.leftFor},\nwhich isn't on this page\n\nTap to come back` : `${info.title} closed${synced ? `\n${syncText(synced)}` : ""}\n\nTap to open it again`);
  }
  if (seat.down) act(seat, "leave");
}

const touchable = profile.touch && (info.touch || "touch" in info.controls);
byId("sides", HTMLSpanElement).hidden = !touchable || "arrowleft" in info.keys || "arrowright" in info.keys;
for (const hint of document.querySelectorAll<HTMLElement>("[data-shortcut]")) hint.hidden = hint.dataset.shortcut! in info.keys;
byId("sides", HTMLSpanElement).before(...Object.entries(info.keys).filter(([, target]) => isSwipe(target)).map(([key]) => h("span", {}, h("kbd", { textContent: capOf(key) }), ` ${labels[key]?.text} \u00a0 `)));
byId("tilt-keys", HTMLSpanElement).hidden = !tiltControl;
for (const hint of document.querySelectorAll<HTMLElement>(".touch")) {
  hint.hidden = !touchable;
  hint.classList.toggle("main", !!info.highlight?.includes("touch"));
  hint.replaceChildren(...boldParts(info.controls.touch ?? "Tap, hold or swipe the screen").map(({ text, bold }) => (bold ? h("strong", { textContent: text }) : text)));
}

function name(button: HTMLButtonElement, text: string) {
  if (button.textContent !== text) button.textContent = text;
}

function showMode() {
  name(sleep, selected.sim.sleeping ? "Wake" : "Sleep");
  name(glance, selected.showsGlance ? "Open the app" : "Glance");
  glance.hidden = !info.glance || seats.length > 1;
  for (const seat of seats) seat.root.classList.toggle("covered", seat.sim.suspended);
}

sleep.hidden = kind !== "face";
sleep.addEventListener("click", () => { act(selected, selected.sim.sleeping ? "wake" : "sleep"); });
glance.addEventListener("click", () => { if (selected.showsGlance) restart(selected); else showGlance(selected); });
motion.hidden = !tiltControl || !matchMedia("(pointer: coarse)").matches;
motion.addEventListener("click", async () => {
  const works = await tilt.usePhone();
  motion.hidden = true;
  tell(works ? "Tilt the phone to tilt the watch." : "This browser gives no motion. Drag the small watch instead.");
});

if (!debug) byId("page", HTMLDivElement).append(simulate.root);
byId("simulated", HTMLButtonElement).hidden = !!debug || (!info.knobs.length && !link && !info.events.length && kind !== "field");
byId("simulated", HTMLButtonElement).addEventListener("click", () => simulate.toggle());

let noted = 0;

function tell(text: string, ...offers: { label: string; run(): void }[]) {
  clearTimeout(noted);
  note.textContent = text;
  for (const offer of offers) {
    const button = document.createElement("button");
    button.textContent = offer.label;
    button.addEventListener("click", offer.run);
    note.append(button);
  }
  note.hidden = !text;
  hideNoteAfter(NOTE_MS);
}

function showSignIn() {
  const waiting = seats.find((seat) => seat.sim?.sys.signIn)?.sim.sys.signIn;
  if (waiting && link?.phone) signInCard.show(waiting);
  else signInCard.close();
}

function openPage(url: string) {
  if (!/^https?:\/\//i.test(url)) return tell(`The app wants to open ${url}, which isn't a web address.`);
  const opened = window.open(url, "_blank");
  if (opened) opened.opener = null;
  else tell(`The app wants to open ${url}`, { label: "Open", run: () => { window.open(url, "_blank", "noopener"); } });
}

function hideNoteAfter(ms: number) {
  clearTimeout(noted);
  noted = window.setTimeout(() => { note.hidden = true; }, ms);
}

const look: Look = { title: info.title, background: getComputedStyle(document.documentElement).getPropertyValue("--bg"), round: profile.round };
const screens = () => seats.map((s) => s.screen);
const picture = () => void takePicture(screens(), look).then(({ text, offer }) => tell(text, ...(offer ? [offer] : [])));
let clip: Clip | null = null;
let clipEnds: ReturnType<typeof setTimeout> | undefined;

function filming(now: Clip) {
  now.frame();
  record.querySelector("span")!.textContent = `${Math.floor(now.seconds / 60)}:${String(Math.floor(now.seconds % 60)).padStart(2, "0")}`;
}

async function film() {
  const done = clip;
  clearTimeout(clipEnds);
  clip = done || !Clip.supported ? null : new Clip(screens, look, speaker.stream());
  if (clip) clipEnds = setTimeout(() => void film(), LONGEST_CLIP_S * 1000);
  record.ariaPressed = String(!!clip);
  if (done) tell(await done.finish());
}

function makeVoiceButton() {
  const button = record.cloneNode(true) as HTMLButtonElement;
  Object.assign(button, { id: "voice", ariaLabel: "Record with your voice", title: "Record what you play and say, for your agent" });
  button.querySelector("svg")!.innerHTML = '<path class="off" d="M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/><path class="on" d="M7 7h10v10H7z"/>';
  button.addEventListener("click", () => void talkAloud());
  record.after(button);
  return button;
}

function makeTalkButton() {
  const button = h("button", { id: "say", ariaLabel: "Say something", title: "Tell your agent something about this moment (N)" });
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11h-8l-4.5 4v-4H4z"/></svg>';
  button.append(h("span", { textContent: "Say something" }));
  button.addEventListener("click", () => talk!.write());
  byId("code", HTMLButtonElement).before(button);
}

async function talkAloud() {
  if (voice) return voice.stop();
  if (seats.length > 1) return tell("Close the second watch first. A voice recording follows one watch.");
  if (tooLong(deck.tape, deck.now)) return tell("The app has been open too long to play again. Restart it, then record.");
  voiceButton!.disabled = asksForMicrophone = true;
  try {
    voice = await VoiceRecording.start({
      app: info.title, device: profile.id,
      watchMs: () => seats[0]!.sim.nowMs(),
      inputs: (file) => ({ name: file, bytes: reportZip({ info, builds: earlier, sim: seats[0]!.sim, tape: deck.tape, end: deck.now, said, shot: null, spot: null, wrong: "Recorded with the player's voice. RECORDING.md beside this file has the times." }, file, packed, []) }),
      ended: () => void keepVoice(),
    });
    voiceButton!.ariaPressed = "true";
    nextTick();
  } catch (e) {
    tell(`Your voice can't be recorded. ${e instanceof Error ? e.message : String(e)}`);
  } finally { voiceButton!.disabled = asksForMicrophone = false; }
}

async function keepVoice() {
  const done = voice!;
  voice = null;
  voiceButton!.ariaPressed = "false";
  voiceButton!.disabled = true;
  tell("Saving the recording…");
  try {
    const saved = await done.save(MJ_SERVE_TOKEN);
    if ("path" in saved) {
      const play = `/play/${saved.path.split(/[\\/]/).at(-1)}`;
      debug?.note(`Recording saved to ${saved.path}\nWatch it at ${location.origin}${play}`);
      tell(`Saved to ${saved.path}${saved.missing && `. ${saved.missing}`}`, { label: "Watch it", run: () => void open(play) }, { label: "Copy the path", run: () => void navigator.clipboard.writeText(saved.path) }, { label: "Close", run: () => tell("") });
      clearTimeout(noted);
    } else tell(`mj serve didn't take the recording, so the browser downloaded ${saved.downloaded}. Unzip it for your agent. ${saved.missing}`);
  } catch (e) {
    console.error(e);
    tell(`The recording couldn't be saved. ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    voiceButton!.disabled = false;
    setTimeout(() => { if (!voice) VoiceRecording.release(); }, NOTE_MS);
  }
}

record.hidden = !Clip.supported;
record.addEventListener("click", () => void film());
byId("picture", HTMLButtonElement).addEventListener("click", picture);
byId("restart", HTMLButtonElement).addEventListener("click", () => restartByHand(selected));

function drawKeyboard() {
  keyboard.show(labels, {
    p: "Picture", o: "1:1 pixels", e: "Expand", m: "Mute", "-": "Quieter", "=": "Louder",
    ...(Clip.supported && { r: "Record" }),
    ...(talk && { n: "Say something" }),
    ...(document.fullscreenEnabled && { f: "Full screen" }),
    ...(tiltControl && { w: "Tilt", a: "Tilt", s: "Tilt", d: "Tilt" }),
    ...(seats.length > 1 && { 1: "Watch 1", 2: "Watch 2" }),
  });
}

function fitKeyboard() {
  const { clientWidth, clientHeight } = byId("page", HTMLDivElement), fits = ({ width, height }: { width: number; height: number }) => clientWidth >= width && clientHeight >= height;
  const offered = kind !== "face" && !matchMedia("(pointer: coarse)").matches && fits(PAGE_FOR_KEYBOARD);
  const named = Object.keys({ ...info.controls, ...info.keys }).length > 0;
  const shown = offered && recall(KEYBOARD_KEY, (saved) => saved === "shown", named && fits(PAGE_FOR_KEYBOARD_AND_FULL_WATCH));
  keyboard.root.hidden = !shown;
  keyboardSwitch.hidden = !offered;
  keyboardSwitch.textContent = shown ? "Hide the keyboard" : "Show the keyboard";
}

keyboardSwitch.addEventListener("click", () => {
  remember(KEYBOARD_KEY, () => (keyboard.root.hidden ? "shown" : "hidden"));
  fitKeyboard();
  keyboardSwitch.blur();
});
new ResizeObserver(fitKeyboard).observe(byId("page", HTMLDivElement));

const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && e.target !== volume && e.target.matches("input, textarea, select, #companion *");

// Shift can change what a key types while it's down.
const typedByCode = new Map<string, string>();
document.addEventListener("keydown", (e) => {
  if (talk?.isWriting && e.key === "Escape") return talk.cancel();
  if (typing(e) || report.isOpen || talk?.isWriting || talk?.look.open) return;
  const key = e.key.toLowerCase(), own = key in info.keys, target = keys[key];
  // Ctrl is Start, so the watch's other keys have to work while it's down. Ctrl with a letter stays the browser's.
  const browserShortcut = e.ctrlKey && (key.length === 1 || !target);
  if (browserShortcut || e.metaKey || e.altKey) return;
  if (e.key.length === 1 && selected.focusText()) return;
  if (e.code && !e.repeat) typedByCode.set(e.code, key);
  keyboard.press(key, true);
  if ((e.key === "Enter" || e.key === " ") && e.target instanceof HTMLElement && e.target.closest("#bar, #row, #simulate")) return;
  const shortcut = own ? undefined : SHORTCUTS[key];
  if (shortcut) {
    e.preventDefault();
    return e.repeat ? undefined : shortcut();
  }
  if (tiltControl && tilt.key(key, true)) return;
  const step = own ? undefined : VOLUME_STEPS[e.key];
  if (step) return setVolume(volume.valueAsNumber + step);
  if (!target || (e.target === volume && e.key.startsWith("Arrow"))) return;
  if (selected.down && e.key === "Enter") return;
  e.preventDefault();
  speaker.wake();
  if (!e.repeat) selected.keyDown(key, target);
});
document.addEventListener("keyup", (e) => {
  const key = typedByCode.get(e.code) ?? e.key.toLowerCase();
  typedByCode.delete(e.code);
  tilt.key(key, false);
  keyboard.press(key, false);
  selected.keyUp(key);
});

const menuPress = menuHeldOn === "esc" ? "back" : menuHeldOn ?? "menu";
const seatOf = (number: number) => (number < seats.length && navigator.getGamepads().filter(Boolean).length > 1 ? seats[number]! : selected);
const padTarget = (key: string): KeyTarget => SIDES[key] ?? { button: key === "menu" ? menuPress : key };
const padSeats = new Map<string, Seat>();
const pads = new Gamepads({
  press(number, key) {
    if (MJ_SERVE_TOKEN) takeOver();
    const seat = seatOf(number);
    if (seat.down) return key === "enter" ? restart(seat) : undefined;
    padSeats.set(`${number} ${key}`, seat);
    seat.keyDown(key, padTarget(key));
  },
  release(number, key) {
    padSeats.get(`${number} ${key}`)?.keyUp(key);
  },
  ...(tiltControl && { lean: (x, y) => tilt.lean(x, y) }),
});

const releaseAll = () => {
  keyboard.releaseAll();
  tilt.release();
  for (const seat of seats) seat.releaseAll();
};
addEventListener("blur", releaseAll);
addEventListener("focus", () => { if (!pickingUp) nextTick(); });
byId("page", HTMLDivElement).addEventListener("contextmenu", (e) => { if ((e as PointerEvent).pointerType !== "mouse") e.preventDefault(); });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  releaseAll();
  for (const seat of seats) seat.saveIfWritten();
  keepRun();
  speaker.halt();
});
addEventListener("pagehide", () => {
  for (const seat of seats) seat.saveIfWritten();
  if (pickingUp) keptRun?.notStuck();
  else keepRun();
});

let expanded = false;

function fit() {
  const full = document.fullscreenElement !== null;
  document.body.classList.toggle("big", expanded || full);
  expand.ariaPressed = String(expanded);
  expand.hidden = full;
  fullscreen.ariaPressed = String(full);
  // The browser keeps Esc for itself in full screen.
  for (const cap of document.querySelectorAll<HTMLElement>('[data-cap="escape"]')) cap.hidden = full;
  fitBar();
}

function toggleExpand() {
  if (document.fullscreenElement) return;
  expanded = !expanded;
  fit();
}

function toggleFullscreen() {
  if (!document.fullscreenEnabled) return;
  if (document.fullscreenElement) void document.exitFullscreen();
  else document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch((e: unknown) => console.warn(e));
}

let wantedScale = 0;
let shownScale = 0;
let sizedFor = 0;

const mostScale = () => Math.floor((selected.root.querySelector(".room")!.getBoundingClientRect().width * devicePixelRatio + 0.5) / profile.width);
const scaleName = (scale: number) => (scale > 1 ? `${scale}×` : "1:1");

function keepExact() {
  const { classList } = document.body, ratio = devicePixelRatio, most = wantedScale && mostScale(), scale = Math.min(wantedScale, Math.max(1, most)), tight = scale > most;
  if (tight && !classList.contains("tight")) tell("There isn't room for 1:1 here, so the watch is smaller. Make the window bigger or zoom out.");
  classList.toggle("exact", scale > 0);
  classList.toggle("tight", tight);
  if (scale !== shownScale || ratio !== sizedFor) {
    document.documentElement.style.setProperty("--exact", `${(scale * profile.width) / ratio}px`);
    exact.ariaPressed = String(scale > 0);
    exact.ariaLabel = `${scaleName(scale)} pixels`;
    exact.querySelector("b")!.textContent = scaleName(scale);
    shownScale = scale;
    sizedFor = ratio;
  }
  if (scale) for (const { screen } of seats) putOnGrid(screen, screen.parentElement!.style, ratio);
}

// Off the grid, the browser draws a column or row of the watch twice and leaves out another.
function putOnGrid(screen: HTMLElement, watch: CSSStyleDeclaration, ratio: number) {
  const { x, y } = screen.getBoundingClientRect();
  for (const [side, at] of [["left", x], ["top", y]] as const) {
    const moved = parseFloat(watch[side]) || 0, unmoved = (at - moved) * ratio;
    if (Math.abs(at * ratio - Math.round(at * ratio)) > OFF_GRID_PX) watch[side] = `${(Math.round(unmoved) - unmoved) / ratio}px`;
  }
}

function nextScale() {
  wantedScale = shownScale && shownScale >= mostScale() ? 0 : shownScale + 1;
  keepExact();
}

const SHORTCUTS: Record<string, () => void> = { m: toggleMute, o: nextScale, e: toggleExpand, f: toggleFullscreen, p: picture, ...(Clip.supported && { r: () => void film() }), ...(talk && { n: () => talk.write() }), 1: () => select(seats[0]!), 2: () => select(seats[1] ?? seats[0]!) };

fullscreen.hidden = !document.fullscreenEnabled;
byId("installs", HTMLParagraphElement).hidden = document.fullscreenEnabled || !matchMedia("(pointer: coarse)").matches || matchMedia("(display-mode: standalone)").matches;
const more = byId("more", HTMLDivElement);
for (const button of more.querySelectorAll("button")) button.addEventListener("click", () => { if (more.matches(":popover-open")) more.hidePopover(); });
const icon = document.querySelector<HTMLImageElement>("#icon");
if (icon) void homeScreenIcon(icon, look.background);
document.addEventListener("fullscreenchange", fit);
exact.addEventListener("click", nextScale);
expand.addEventListener("click", toggleExpand);
fullscreen.addEventListener("click", toggleFullscreen);
// A mouse click leaves focus on the button, where Enter and Space would press it again instead of the watch's Start.
for (const buttons of [bar, row]) buttons.addEventListener("click", (e) => { if (e.detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur(); });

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
// A finger allows sound when it lifts, and a mouse when it presses.
for (const type of ["pointerdown", "pointerup", "touchend"]) addEventListener(type, () => { speaker.wake(); screenLight.extend(); }, true);

function takeOver() {
  if (MJ_SERVE_TOKEN) liveTab?.takeover();
  playByAgent(false);
}
for (const type of ["pointerdown", "keydown"]) addEventListener(type, (e) => { if (e.isTrusted) takeOver(); }, true);
if (info.webmcp) offerTools([...agentTools({
  info, said, debug,
  others: builds.filter((b) => b !== build).map((b) => ({ name: b.dataset.name!, open: `#watch=${b.dataset.device}` })),
  seat: () => selected,
  advance,
  begin: () => playByAgent(true),
  handBack: () => { debug?.restarted(); playByAgent(false); },
  restart: () => restart(selected),
  turn: (key, value) => simulate.turn(key, value),
  read: () => Object.fromEntries(info.knobs.map((key) => [key, readKnob(selected.sim, key)])),
}), ...(companion?.tools ?? []).map((tool) => ({ ...tool, execute(input: Record<string, unknown>) { playByAgent(true); return tool.execute(input); } }))]);

const liveTab = MJ_SERVE_TOKEN ? connectTab(MJ_SERVE_TOKEN, {
  title: info.title, watch: profile.name,
  hear: (heard) => talk!.hear(heard),
  showSession: (id) => debug?.showSession(id),
  screen: () => selected.screen,
  playing: () => agentPlays,
  playerInput: () => selected.hasInput,
  hand: {
    press(button) {
      takeOver();
      if (!selected.down) selected.press(button);
      else if (button === "enter") restart(selected);
    },
    release: (button) => { for (const seat of seats) seat.release(button); },
    land(x, y) {
      takeOver();
      if (selected.down) restart(selected);
      else selected.land(x, y);
    },
    move: (x, y) => { for (const seat of seats) seat.move(x, y); },
    lift: () => { for (const seat of seats) seat.lift(); },
  },
  pause: () => playByAgent(true),
  release: () => { selected.releaseAll(); playByAgent(false); },
  inspect: (source) => debug!.evaluate(source),
  step() {
    if (selected.down) throw new Error("The app isn't running. Use restart");
    playByAgent(true);
    debug?.resume();
    const { sim } = selected, before = sim.frameCount;
    act(selected, "redraw");
    stepFrame(sim, performance.now());
    settle(true);
    if (sim.frameCount === before) throw new Error("No frame drawn");
  },
}) : undefined;

const pickedUp = left !== null && typeof left !== "string" && await pickUp(left);
if (trying) {
  try { await playMoment(await fetchMoment(MJ_SERVE_TOKEN, trying.note)); }
  catch (e) { tell(`Your note's moment couldn't be played. ${e instanceof Error ? e.message : String(e)}`); }
}
const ranHere = (history.state as { ranApp?: string } | null)?.ranApp === info.storageKey;
try { history.replaceState({ ranApp: info.storageKey }, ""); } catch (e) { console.warn(e); }
if (left === "another build") tell("The app has changed, so it opened again with what it had saved.");
else if (left === "another tab") tell("Another tab has the place this one had, so the app opened again with what it had saved.");
else if (place === "too many tabs") tell("Too many tabs have this app open to keep your place in this one. If you reload it, the app opens again with what it has saved.");
else if (left === "refused" || (place && !left && ranHere)) tell("This browser couldn't keep your place, so the app opened again with what it had saved.");
if (info.watches === 2 && !pickedUp) toggleSecond();
else showSeats();
fitBar();
showMode();
if (info.debug?.tests?.run && debug) debug.runTests();
addEventListener("gamepadconnected", () => { tell("Gamepad: A is Start, B is Back, X is Light, Y opens the menu."); nextTick(); });
nextTick();
talk?.takeUpDraft();
