import type { Canvas } from "../../gfx/canvas.ts";
import { PerfTrace } from "../../sim/perf-trace.ts";
import type { LogLine, Simulator } from "../../sim/sim.ts";
import type { NotificationLaunch } from "../../toybox/background.ts";
import type { AppInfo } from "../bundle.ts";
import type { Seat } from "../seat.ts";
import { saveReport } from "../report-dialog.ts";
import type { Action, Deck, Entry, Moment } from "../tape.ts";
import { adviceOn } from "./advice.ts";
import { type AppTab, AppTabView } from "./app-tabs.ts";
import type { BuildConstants } from "../constants.ts";
import { colorVariables } from "../theme.ts";
import { type HeldBitmap, heldBitmaps } from "./bitmaps.ts";
import { ChecksTab } from "./checks.ts";
import { ConsoleTab } from "./console.ts";
import css from "./debugger.css" with { type: "text" };
import { button, h, iconButton, slime } from "./dom.ts";
import { ElementsTab } from "./elements.ts";
import { HistoryTab } from "./history.ts";
import { LayersTab } from "./layers.ts";
import { limitOf } from "./limit.ts";
import { MemoryTab } from "./memory.ts";
import { ApplicationTab, type Changed } from "./objects.ts";
import { Overlay, renderingMenu } from "./overlay.ts";
import { ProcessList } from "./processes.ts";
import { type Edit, Recorder } from "./recorder.ts";
import type { Builds } from "../builds.ts";
import { type ReportOf, reportText, type Said } from "./report.ts";
import { type SensorHooks, SensorsTab } from "./sensors.ts";
import { SourcesTab } from "./sources.ts";
import { StorageTab } from "./storage.ts";
import { Stepper } from "./stepper.ts";
import { TestsTab } from "./tests.ts";
import { TimeTab } from "./time.ts";
import { guessed } from "./timeline-view.ts";
import { costsAgainst, slowest, Track, turns, usual } from "./timeline.ts";
import type { Tools } from "./tools.ts";
import { missingName, pathTo, text } from "./values.ts";

const HELD_FOR_MS = 700;
const FRAMES_STUDIED = 600;
const LIVE_TREE_EVERY_MS = 250;
const WORTH_TELLING_US = 100;
const NARROWEST = 360;
const TAP_PX = 6;
const ROOM_FOR_WATCH = { right: 380, bottom: 260 };
const PHONE = matchMedia("(pointer: coarse) and (max-width: 560px), (pointer: coarse) and (max-height: 560px)");
const PHONE_SHARE = 0.55;
const AFTER_TOUCH_MS = 500;
const SAVED = "mj-devtools-dock";
const TABS = { elements: "Elements", layers: "Layers", console: "Console", sources: "Sources", network: "Network", recorder: "Recorder", performance: "Performance", memory: "Memory", application: "Application", storage: "Storage", sensors: "Sensors", tests: "Tests", checks: "Checks" } as const;
type TabName = keyof typeof TABS | `app:${string}`;
type PerTab<T> = Record<keyof typeof TABS, T> & Record<TabName, T | undefined>;

export interface PageHooks {
  info: AppInfo;
  packed: Uint8Array;
  deck: Deck;
  said: Said[];
  seat(): Seat;
  screens(): HTMLCanvasElement[];
  act(...action: Action): unknown;
  restart(notification?: NotificationLaunch): void;
  halt(): void;
  goTo(tape: Entry[], end: Moment, stopAtFrame?: number): Promise<void>;
  builds: Builds | null;
  network: HTMLElement | undefined;
  sensors: SensorHooks;
  freshTest: (() => Simulator) | undefined;
  sleepingFace: (() => Simulator) | undefined;
  loadAppTabs?: () => Promise<AppTab[]>;
  constants?: BuildConstants;
}

type Side = "right" | "bottom";
interface Dock { side?: Side; right?: number; bottom?: number; tab: TabName }

function savedDock(): Dock {
  const usual: Dock = { tab: "elements" };
  try {
    return { ...usual, ...JSON.parse(localStorage.getItem(SAVED) ?? "{}") as Partial<Dock> };
  } catch {
    return usual;
  }
}

export class DebugPanel {
  frozen = false;
  steps = 0;
  speed = 1;
  private root: HTMLElement;
  private recorder: Recorder | null = null;
  private shown = -1;
  private treeAt = 0;
  private stepping = false;
  private dock = savedDock();
  private tabs: PerTab<HTMLButtonElement>;
  private bodies: PerTab<HTMLElement>;
  private appTabs = new Map<TabName, AppTabView>();
  private appTabsLoaded = false;
  private wantedTab: TabName | null;
  private main: HTMLElement;
  private pickButton: HTMLButtonElement;
  private freezeButton: HTMLButtonElement;
  private held: { at: number; map: Map<Canvas, HeldBitmap> } | null = null;
  private tools: Tools;
  private elements: ElementsTab;
  private console: ConsoleTab;
  private sources: SourcesTab;
  private time: TimeTab;
  private memory: MemoryTab;
  private layers: LayersTab;
  private application: ApplicationTab;
  private storage: StorageTab;
  private sensors: SensorsTab;
  private tests: TestsTab;
  private checks: ChecksTab;
  private history: HistoryTab;
  private everyFrame = false;
  private touching = false;
  private touchedAt = -Infinity;
  private nav: HTMLElement;
  private track = new Track();
  private studied: { sim: Simulator; perf: PerfTrace } | null = null;

  constructor(private page: PageHooks) {
    const { info, deck, network } = page, { round } = info.profile, { files, lint } = info.debug!, sim = () => this.sim();
    const stepper = new Stepper(() => this.recorder?.drawnSoFar ?? 0, () => this.freeze(true));
    const overlay = new Overlay(page.seat().screen, round, {
      hover: (x, y) => { const d = this.elements.pickAt(x, y); overlay.highlight(d && [d], d ? `${d.fn} ${d.call}` : ""); },
      pick: (x, y) => { this.pick(false); this.go("elements"); this.elements.choosePoint(x, y); },
      play: () => this.play(),
      next: () => this.next(),
      meter: () => { const us = this.sim().frames.slice(-60).map((f) => f.us); return { fps: us.length ? 1e6 / (us.reduce((a, b) => a + b, 0) / us.length) : 0, us }; },
    });
    this.tools = {
      sim, stepper, overlay, selected: null, edits: new Map<number, Edit>(),
      files: new Map(Object.entries(files).map(([name, text]) => [name, text.split("\n")])),
      shot: () => this.recorder?.latest ?? null,
      held: () => this.bitmaps(),
      frozen: () => this.frozen,
      freeze: (on) => this.freeze(on),
      redraw: () => { if (this.frozen) this.next(); else page.act("redraw"); },
      act: page.act,
      openSource: (file, line) => { this.go("sources"); this.sources.open(file, line); },
      openLayers: (canvas) => { this.layers.open(canvas); this.go("layers"); },
    };
    const { tools } = this;
    this.elements = new ElementsTab(tools);
    this.console = new ConsoleTab(tools);
    this.sources = new SourcesTab(tools, `${info.storageKey}:watch`);
    this.time = new TimeTab({
      sim, past: () => this.past(), inputs: () => this.history.inputs(),
      goTo: () => (deck.sim(0) === sim() ? (frame) => this.history.toFrame(frame) : null),
    }, { sim, perf: () => this.studied?.perf ?? null, files: Object.keys(files), openSource: tools.openSource });
    const byHand: Changed = (what, put) => { page.act(...(put ?? ["by hand", what] as const)); tools.redraw(); };
    this.memory = new MemoryTab(sim, tools.held, (canvas) => (this.layers.has(canvas) ? () => tools.openLayers(canvas) : null), byHand);
    this.layers = new LayersTab(round, { freeze: tools.freeze, held: tools.held, source: (file) => tools.files.get(file), openSource: tools.openSource, hover: (draws, name) => overlay.highlight(draws, name) });
    this.application = new ApplicationTab(sim, byHand, new ProcessList(sim, { facts: info, act: page.act, restart: page.restart }));
    this.storage = new StorageTab(sim, {
      save: () => { page.act("storage", page.seat().storageNow()); page.seat().save(); },
      setting: (name, ...value) => { page.act("setting", name, ...value); page.seat().save(); },
      restart: page.restart,
    });
    this.sensors = new SensorsTab(sim, page.sensors);
    this.tests = new TestsTab(page.freshTest, tools.openSource);
    this.checks = new ChecksTab({ lint, files: Object.keys(files), sleepingFace: page.sleepingFace, openSource: tools.openSource });
    this.history = new HistoryTab({
      tape: () => deck.tape, before: () => deck.before, now: () => deck.now, packed: page.packed, hasSource: Object.keys(files).length > 0, screen: () => page.seat().screen, goTo: page.goTo, builds: page.builds, freeze: () => this.freeze(true),
      keepLater: () => { const first = deck.sim(0); if (first) this.track.keep(first); }, forgetLater: () => this.track.forget(),
      isExact: () => this.recorder?.latest?.frame === sim().frameCount,
      save: (wrong) => this.save(wrong), text: (wrong) => this.report(wrong),
    });
    this.bodies = { elements: this.elements.body, console: this.console.body, sources: this.sources.body, performance: this.time.body, memory: this.memory.body, layers: this.layers.body, application: this.application.body, storage: this.storage.body, sensors: this.sensors.body, network: h("div", { className: "network values" }, network), recorder: this.history.body, tests: this.tests.body, checks: this.checks.body };
    this.wantedTab = this.dock.tab;
    const names = Object.entries(TABS) as [keyof typeof TABS, string][];
    this.tabs = Object.fromEntries(names.map(([n, text]) => [n, button(text, () => this.go(n))])) as PerTab<HTMLButtonElement>;
    this.tabs.network.hidden = !network;
    this.tabs.tests.hidden = !lint && !page.freshTest;
    this.tabs.checks.hidden = !lint && !page.sleepingFace;
    if (this.tabs[this.dock.tab]?.hidden ?? true) this.dock.tab = "elements";
    const speeds = ([["1×", 1], ["¼×", 1 / 4], ["1/20×", 1 / 20]] as const).map(([text, speed]) => button(text, (b) => { this.speed = speed; for (const other of speeds) other.ariaPressed = String(other === b); this.freeze(false); }, "How fast the watch's clock runs"));
    speeds[0]!.ariaPressed = "true";
    this.pickButton = iconButton("pick", "Point at something on the watch to inspect it", () => this.pick(!overlay.picking));
    this.freezeButton = iconButton("pause", "Pause or play (F8)", () => this.play());
    const dockAt = (side: Side) => iconButton(side, `Dock to the ${side}`, () => { this.dock.side = side; this.place(); });
    const edge = h("div", { className: "edge" });
    this.nav = h("nav", {}, ...Object.values(this.tabs));
    this.main = h("main", {}, ...Object.values(this.bodies));
    this.root = h("div", { id: "mj-devtools", hidden: true }, edge,
      h("div", { className: "top" }, h("span", { className: "brand", title: "monkeyjump DevTools" }, slime(), "mj"), this.pickButton, this.nav, h("span", { className: "gap" }), h("span", { className: "docks" }, dockAt("bottom"), dockAt("right")), iconButton("close", "Close", () => this.toggle())),
      h("div", { className: "second" }, this.freezeButton, iconButton("frame", "Next frame (F9)", () => this.next()), h("span", { className: "speeds" }, ...speeds), renderingMenu(overlay, () => overlay.show(tools.shot()))),
      this.main);
    this.root.classList.toggle("round", round);
    let pressed = { x: 0, y: 0 }, dragged = false;
    edge.addEventListener("pointerdown", (e) => { edge.setPointerCapture(e.pointerId); pressed = { x: e.clientX, y: e.clientY }; dragged = false; });
    edge.addEventListener("pointermove", (e) => {
      if (!edge.hasPointerCapture(e.pointerId)) return;
      dragged ||= Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > TAP_PX;
      if (!dragged) return;
      const { clientWidth, clientHeight } = document.documentElement;
      if (this.side === "right") this.dock.right = clientWidth - e.clientX;
      else this.dock.bottom = clientHeight - e.clientY;
      this.place();
    });
    edge.addEventListener("pointerup", () => { if (PHONE.matches && !dragged) this.fill(); });
    this.root.addEventListener("pointerdown", () => { this.touching = true; });
    for (const type of ["pointerup", "touchend", "touchcancel"]) addEventListener(type, () => { if (this.touching) this.touchedAt = performance.now(); this.touching = false; });
    this.root.addEventListener("keydown", (e) => { if ((e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) && !/^F\d/.test(e.key)) e.stopPropagation(); });
    document.head.append(h("style", { textContent: `#mj-devtools, .mj-tip, .mj-paused { ${colorVariables} }\n${css}` }));
    document.body.append(this.root);
    addEventListener("resize", () => this.place());
    document.addEventListener("keydown", (e) => this.key(e));
    setInterval(() => this.tick(), 200);
    this.go(this.dock.tab);
  }

  showSession(id?: string) {
    this.root.querySelector(".live-session")?.remove();
    if (!id) return;
    const status = h("span", { ariaLive: "polite" }, "Copy");
    const copy = h("button", { className: "live-session", title: "Copy session ID", ariaLabel: `Copy session ID ${id}` }, id, status);
    copy.onkeydown = (event) => { if (event.key === "Enter" || event.key === " ") event.stopPropagation(); };
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(id);
        status.textContent = "Copied";
      } catch { status.textContent = "Failed"; }
      setTimeout(() => { status.textContent = "Copy"; }, 1800);
    };
    this.nav.after(copy);
  }

  get paused() { return this.tools.stepper.paused; }
  get on() { return !this.root.hidden; }
  get hasEdits() { return this.tools.edits.size > 0; }

  private sim() { return this.page.seat().sim; }

  print(sim: Simulator, from: string, line: LogLine) { this.console.print(sim, from, line); }
  opened(sim: Simulator) { this.track.hear(sim, (label) => this.tools.stepper.ended(sim, label)); }
  note(text: string) { this.console.note(text); }

  startedAgain(from: string) { this.console.startedAgain(from); if (!from) this.track.forget(); }
  private past() { const sim = this.sim(); return this.track.of(sim, sim === this.page.deck.sim(0)); }
  marked() { this.history.marked(); }

  // The shot has to be of the last frame played, however long it stayed on the screen, so this records every one.
  watchNextFrame() {
    this.everyFrame = true;
    this.attach(true);
  }

  rewinding(far: number) { this.history.busy(far); }

  rewound() {
    if (!this.everyFrame) this.attach();
    this.everyFrame = false;
    this.steps = 0;
    this.freeze(true);
    this.shown = -1;
  }

  get shot() { return this.recorder?.latest ?? null; }
  evaluate(source: string) { return text(this.sim(), this.console.evaluate(source), 2); }
  exact() { return this.history.exact(); }
  back(frames: number) { return this.history.back(frames); }
  toFrame(frame: number) { return this.history.toFrame(frame); }
  resume() { if (this.paused) this.freeze(false); }
  get stopped() { return this.sources.stopped(); }

  stopAt(file: string, line: number, when: string | null) {
    const { stepper } = this.tools;
    this.open("sources");
    const place = stepper.firstCodeAt(file, line);
    if (!place) throw new Error(`no code runs at ${file}:${line} or after it. The files are ${[...this.tools.files.keys()].join(", ")}`);
    if (when === null) stepper.remove(place); else stepper.stopAt(place, when);
    this.sources.listBreaks();
    if (when !== null) this.sources.open(file, Number(place.split(":")[1]));
  }

  get breakpoints() { return [...this.tools.stepper.breakpoints].map(([at, { when, reached, wrong }]) => ({ at, ...(when && { when }), reached, ...(wrong && { didNotStop: wrong }) })); }
  
  pin(sources: string[]) {
    this.open("sources");
    this.sources.pin(sources);
    return Object.fromEntries(sources.map((source) => {
      try { return [source, this.evaluate(source)]; } catch (e) {
        const wrong = e instanceof Error ? e.message : String(e), name = missingName(wrong), path = name && pathTo(this.sim(), name);
        return [source, `<${wrong}${path ? `. While it plays, read ${path}` : ""}>`];
      }
    }));
  }

  step(how: "over" | "into" | "out" | "back" | "breakpoint"): boolean {
    const { stepper } = this.tools, moved = how === "breakpoint" ? stepper.toBreakpoint() : stepper[how]();
    if (moved) this.sources.showStep();
    return moved;
  }

  slow(count: number) {
    const all = turns(this.past()), normal = usual(all), inputs = this.history.inputs(), guess = guessed(this.sim().profile), round = (us: number) => Math.round(us / 100) / 10;
    return {
      ...(guess && { note: guess }), frames: all.filter((t) => t.frame).length, usualMs: round(normal.us),
      ...(this.studied && { advice: adviceOn(this.studied.sim, this.studied.perf).map(({ kind, where, detail, fix }) => ({ kind, ...(where && { where }), detail, fix })) }),
      slowest: slowest(all, count).map((turn) => {
        const before = inputs.findLast((i) => i.atMs * 1000 <= turn.fromUs);
        return {
          ...(turn.frame && { frame: turn.frame.n }), atMs: Math.round(turn.fromUs / 1000), ms: round(turn.us), ...(turn.frame && { mostOn: limitOf(turn).by }),
          spent: costsAgainst(turn, normal).filter((c) => c.us >= WORTH_TELLING_US).slice(0, 5).map(({ what, us, usualUs }) => `${what} ${round(us)} ms, usually ${round(usualUs)}`),
          ...(before && { inputBefore: `${before.what} at ${Math.round(before.atMs)} ms` }),
        };
      }),
    };
  }

  private of(wrong: string): ReportOf {
    const { info, deck, said, builds } = this.page;
    return { info, builds, sim: this.sim(), tape: deck.tape, end: deck.now, said, shot: this.shot, spot: this.elements.spot, wrong };
  }

  report(wrong: string) { return reportText(this.of(wrong)); }

  private async save(wrong: string) {
    await saveReport(this.of(wrong), this.page.packed, this.page.screens());
  }

  private key(e: KeyboardEvent) {
    if (!this.on || e.ctrlKey || e.metaKey || e.altKey) return;
    const { stepper } = this.tools, step = (how: "over" | "into" | "out" | "back") => { this.go("sources"); this.sources.move(how); };
    if (e.key === "F8") this.play();
    else if (e.key === "F9") this.next();
    else if (e.key === "F10") step(e.shiftKey ? "back" : "over");
    else if (e.key === "F11" && stepper.paused) step(e.shiftKey ? "out" : "into");
    else if (e.key === "Escape" && this.tools.overlay.picking) this.pick(false);
    else return;
    e.preventDefault();
  }

  // Until someone picks a side, a turned phone or a resized window moves the panel. A phone on its side is too short for both.
  private get side(): Side { if (PHONE.matches) return innerWidth > innerHeight ? "right" : "bottom"; return this.dock.side ?? (innerWidth > innerHeight && (innerWidth > 1000 || innerHeight < 2 * ROOM_FOR_WATCH.bottom) ? "right" : "bottom"); }

  private place() {
    const { dock, side } = this, { clientWidth, clientHeight, style: page, dataset } = document.documentElement, right = side === "right", phone = PHONE.matches;
    const room = phone ? { right: 0, bottom: 0 } : ROOM_FOR_WATCH;
    const wide = Math.round(Math.max(NARROWEST, Math.min(clientWidth - room.right, dock.right ?? clientWidth * 0.55)));
    const tall = Math.round(Math.max(180, Math.min(clientHeight - room.bottom, dock.bottom ?? clientHeight * (phone ? PHONE_SHARE : 0.5))));
    if (this.on && phone) dataset.tools = "phone";
    else delete dataset.tools;
    page.setProperty("--dock-right", this.on && right ? `${wide}px` : "0px");
    page.setProperty("--dock-bottom", this.on && !right ? `${tall}px` : "0px");
    this.root.dataset.side = side;
    try { localStorage.setItem(SAVED, JSON.stringify(dock)); } catch { /* a private page forgets the layout */ }
  }

  // A tap on the handle gives a phone's whole screen to DevTools, and another brings the watch back.
  private fill() {
    const { dock } = this, side = this.side, { clientWidth, clientHeight } = document.documentElement, whole = side === "right" ? clientWidth : clientHeight;
    if ((dock[side] ?? 0) >= whole) return this.halve();
    dock[side] = whole;
    this.place();
  }

  private halve() {
    delete this.dock.right;
    delete this.dock.bottom;
    this.place();
  }

  private mountAppTabs() {
    if (this.appTabsLoaded || !this.page.loadAppTabs) return;
    this.appTabsLoaded = true;
    void this.page.loadAppTabs().then((loaded) => {
      const firstNav = this.nav.firstChild, firstMain = this.main.firstChild;
      for (const tab of loaded) {
        const key: TabName = `app:${tab.name}`;
        const view = new AppTabView(tab, () => this.sim(), this.page.constants, (source) => this.console.evaluate(source));
        const btn = button(tab.name, () => this.go(key));
        view.body.hidden = true;
        this.appTabs.set(key, view);
        this.bodies[key] = view.body;
        this.tabs[key] = btn;
        this.nav.insertBefore(btn, firstNav);
        this.main.insertBefore(view.body, firstMain);
      }
      if (this.wantedTab?.startsWith("app:") && this.tabs[this.wantedTab]) this.go(this.wantedTab);
      else this.showTab();
    });
  }

  toggle() {
    this.root.hidden = this.on;
    if (PHONE.matches) this.halve();
    this.place();
    this.pick(false);
    this.attach();
    if (this.on) { this.mountAppTabs(); this.showTab(); this.page.act("redraw"); }
    else { this.freeze(false); this.speed = 1; this.tools.overlay.show(null); }
  }

  open(tab: TabName) {
    if (!this.on) this.toggle();
    this.go(tab);
  }

  pauseOn(tab: TabName) {
    this.page.halt();
    this.freeze(true);
    this.open(tab);
  }

  runTests() {
    this.open("tests");
    void this.tests.run();
  }

  frame() {
    if (!this.on) return;
    if (this.dock.tab === "sensors") this.sensors.show();
    this.appTabs.get(this.dock.tab)?.frame();
  }

  follow(screen: HTMLCanvasElement) {
    this.tools.overlay.follow(screen);
    this.restarted();
  }

  swapped() { if (this.recorder) this.attach(true); }

  restarted() {
    this.steps = 0;
    this.freeze(false);
    this.attach();
  }

  private leaveStop() {
    const { stepper, overlay } = this.tools;
    if (!stepper.paused) return;
    stepper.resume();
    this.stepping = false;
    this.sources.resumed();
    overlay.rewind = null;
    overlay.show(this.tools.shot());
  }

  private attach(watch = this.on) {
    this.leaveStop();
    this.recorder?.detach();
    this.tools.stepper.detach();
    this.study(this.on);
    this.recorder = watch ? new Recorder(this.sim(), this.tools.edits, () => this.everyFrame || this.tools.stepper.armed) : null;
    if (this.on) this.tools.stepper.attach(this.sim());
    this.shown = -1;
    this.held = null;
  }

  private study(on: boolean) {
    if (this.studied) this.studied.sim.perfTrace = undefined;
    this.studied = on ? { sim: this.sim(), perf: new PerfTrace(FRAMES_STUDIED) } : null;
    this.studied?.sim.setTrace(undefined, this.studied.perf);
  }

  private bitmaps() {
    const now = performance.now();
    if (!this.held || now - this.held.at > HELD_FOR_MS) this.held = { at: now, map: heldBitmaps(this.sim()) };
    return this.held.map;
  }

  private go(tab: TabName) {
    const { dock } = this;
    if (this.on) this.wantedTab = null;
    dock.tab = tab;
    for (const n of Object.keys(this.tabs) as TabName[]) { this.bodies[n]!.hidden = n !== tab; this.tabs[n]!.ariaPressed = String(n === tab); }
    this.showTab();
    this.shown = -1;
    this.treeAt = 0;
    this.update();
    this.tick();
    if (tab === "recorder" && this.on) this.history.toNow();
    if (tab === "performance" && this.on) this.time.stopped();
  }

  private showTab() {
    const { nav } = this, on = this.tabs[this.dock.tab]!;
    nav.scrollLeft = on.offsetLeft - nav.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
  }

  private pick(on: boolean) {
    if (on) this.freeze(true);
    if (on && PHONE.matches) this.halve();
    this.tools.overlay.pick(on);
    this.pickButton.ariaPressed = String(on);
  }

  private play() {
    if (this.tools.stepper.paused) { this.go("sources"); this.sources.run(); } else this.freeze(!this.frozen);
  }

  private freeze(on: boolean) {
    if (!on) this.leaveStop();
    if (this.frozen === on) return;
    this.frozen = on;
    this.freezeButton.replaceChildren(...iconButton(on ? "play" : "pause", "", () => {}).childNodes);
    this.freezeButton.ariaPressed = String(on);
    this.tools.overlay.paused(on);
    if (on) return;
    this.pick(false);
    this.elements.playing();
    this.layers.playing();
  }

  private next() {
    this.leaveStop();
    this.freeze(true);
    this.steps++;
    if (this.recorder) this.recorder.wanted = true;
    this.page.act("redraw");
  }

  update() {
    const { recorder, tools, dock } = this;
    if (!this.on || !recorder) return;
    if (tools.stepper.paused && !this.stepping) {
      this.stepping = true;
      this.go("sources");
      if (recorder.latest) this.sources.show(recorder.latest);
      this.sources.showStep();
    }
    if (!recorder.latest || recorder.serial === this.shown) return;
    const shot = recorder.latest, now = performance.now();
    tools.overlay.show(shot);
    if (dock.tab === "elements" && !this.frozen && (this.touching || now - this.touchedAt < AFTER_TOUCH_MS || now - this.treeAt < LIVE_TREE_EVERY_MS)) return;
    this.treeAt = now;
    this.shown = recorder.serial;
    if (dock.tab === "elements") this.elements.show(shot);
    if (dock.tab === "layers") this.layers.show(shot);
    if (dock.tab === "performance") this.time.show(shot);
    if (dock.tab === "sources") this.sources.show(shot);
  }

  crashed() { this.console.crashed(this.sim()); if (this.on) this.go("console"); }

  private tick() {
    if (!this.on || this.page.deck.replaying) return;
    this.console.update(this.sim());
    if (this.dock.tab === "recorder") this.history.show();
    if (this.dock.tab === "sources") this.sources.live();
    if (this.dock.tab === "performance") this.time.show(this.recorder?.latest ?? null);
    if (this.dock.tab === "memory") this.memory.show(this.recorder?.latest ?? null);
    if (this.dock.tab === "application") this.application.show();
    if (this.dock.tab === "storage") this.storage.show();
  }
}
