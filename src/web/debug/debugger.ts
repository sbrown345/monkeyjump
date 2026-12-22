import type { Canvas } from "../../gfx/canvas.ts";
import type { LogLine, Simulator } from "../../sim/sim.ts";
import type { AppInfo } from "../bundle.ts";
import type { Seat } from "../seat.ts";
import type { Action, Deck, Entry, Moment } from "../tape.ts";
import { type HeldBitmap, heldBitmaps } from "./bitmaps.ts";
import { download, fileName } from "../capture.ts";
import { ConsoleTab } from "./console.ts";
import css from "./debugger.css" with { type: "text" };
import { button, h, iconButton } from "./dom.ts";
import { ElementsTab } from "./elements.ts";
import { HistoryTab } from "./history.ts";
import { LayersTab } from "./layers.ts";
import { MemoryTab } from "./memory.ts";
import { ApplicationTab, text } from "./objects.ts";
import { Overlay, renderingMenu } from "./overlay.ts";
import { type Edit, Recorder } from "./recorder.ts";
import { type ReportOf, reportText, reportZip, type Said } from "./report.ts";
import { type SensorHooks, SensorsTab } from "./sensors.ts";
import { SourcesTab } from "./sources.ts";
import { StorageTab } from "./storage.ts";
import { Stepper } from "./stepper.ts";
import { TestsTab } from "./tests.ts";
import { TimeTab } from "./time.ts";
import type { Tools } from "./tools.ts";

const HELD_FOR_MS = 700;
const LIVE_TREE_EVERY_MS = 250;
const NARROWEST = 360;
const ROOM_FOR_WATCH = { right: 380, bottom: 260 };
const SAVED = "mj-devtools";
const TABS = { elements: "Elements", console: "Console", sources: "Sources", network: "Network", recorder: "Recorder", performance: "Performance", memory: "Memory", layers: "Layers", application: "Application", storage: "Storage", sensors: "Sensors", tests: "Tests" } as const;
type TabName = keyof typeof TABS;

export interface PageHooks {
  info: AppInfo;
  packed: string;
  deck: Deck;
  said: Said[];
  seat(): Seat;
  screens(): HTMLCanvasElement[];
  act(...action: Action): unknown;
  restart(): void;
  goTo(tape: Entry[], end: Moment, stopAtFrame?: number): Promise<void>;
  network: HTMLElement | undefined;
  sensors: SensorHooks;
  freshTest: (() => Simulator) | undefined;
}

type Side = "right" | "bottom";
interface Dock { side: Side; right: number; bottom: number; tab: TabName }

function savedDock(): Dock {
  const usual: Dock = { side: innerWidth > 1000 ? "right" : "bottom", right: Math.round(innerWidth * 0.55), bottom: Math.round(innerHeight * 0.5), tab: "elements" };
  try {
    const saved = { ...usual, ...JSON.parse(localStorage.getItem(SAVED) ?? "{}") as Partial<Dock> };
    return saved.tab in TABS ? saved : usual;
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
  private tabs: Record<TabName, HTMLButtonElement>;
  private bodies: Record<TabName, HTMLElement>;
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
  private history: HistoryTab;
  private everyFrame = false;

  constructor(private page: PageHooks) {
    const { info, deck, network } = page, { round } = info.profile, { files } = info.debug!, sim = () => this.sim();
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
    this.sources = new SourcesTab(tools);
    this.time = new TimeTab(sim, tools.openSource);
    this.memory = new MemoryTab(sim, tools.held, (canvas) => (this.layers.has(canvas) ? () => tools.openLayers(canvas) : null));
    this.layers = new LayersTab(round, { freeze: tools.freeze, held: tools.held, source: (file) => tools.files.get(file), openSource: tools.openSource, hover: (draws, name) => overlay.highlight(draws, name) });
    this.application = new ApplicationTab(sim, (what) => { page.act("by hand", what); tools.redraw(); });
    this.storage = new StorageTab(sim, { save: () => { page.act("storage", page.seat().storageNow()); page.seat().save(); }, restart: page.restart });
    this.sensors = new SensorsTab(sim, page.sensors);
    this.tests = new TestsTab(page.freshTest, tools.openSource);
    this.history = new HistoryTab({
      tape: () => deck.tape, before: () => deck.before, now: () => deck.now, packed: page.packed, screen: () => page.seat().screen, goTo: page.goTo, freeze: () => this.freeze(true),
      isExact: () => this.recorder?.latest?.frame === sim().frameCount,
      save: (wrong) => this.save(wrong), text: (wrong) => this.report(wrong),
    });
    this.bodies = { elements: this.elements.body, console: this.console.body, sources: this.sources.body, performance: this.time.body, memory: this.memory.body, layers: this.layers.body, application: this.application.body, storage: this.storage.body, sensors: this.sensors.body, network: h("div", { className: "network values" }, network), recorder: this.history.body, tests: this.tests.body };
    const names = Object.keys(TABS) as TabName[];
    this.tabs = Object.fromEntries(names.map((n) => [n, button(TABS[n], () => this.go(n))])) as Record<TabName, HTMLButtonElement>;
    this.tabs.network.hidden = !network;
    if (!network && this.dock.tab === "network") this.dock.tab = "elements";
    const speeds = ([["1×", 1], ["¼×", 1 / 4], ["1/20×", 1 / 20]] as const).map(([text, speed]) => button(text, (b) => { this.speed = speed; for (const other of speeds) other.ariaPressed = String(other === b); this.freeze(false); }, "How fast the watch's clock runs"));
    speeds[0]!.ariaPressed = "true";
    this.pickButton = iconButton("pick", "Point at something on the watch to inspect it", () => this.pick(!overlay.picking));
    this.freezeButton = iconButton("pause", "Pause or play (F8)", () => this.play());
    const dockAt = (side: Side) => iconButton(side, `Dock to the ${side}`, () => { this.dock.side = side; this.place(); });
    const edge = h("div", { className: "edge" });
    this.root = h("div", { id: "mj-devtools", hidden: true }, edge,
      h("div", { className: "top" }, this.pickButton, h("nav", {}, ...names.map((n) => this.tabs[n])), h("span", { className: "gap" }), dockAt("bottom"), dockAt("right"), iconButton("close", "Close", () => this.toggle())),
      h("div", { className: "second" }, this.freezeButton, iconButton("frame", "Next frame (F9)", () => this.next()), h("span", { className: "speeds" }, ...speeds), renderingMenu(overlay, () => overlay.show(tools.shot()))),
      h("main", {}, ...Object.values(this.bodies)));
    this.root.classList.toggle("round", round);
    edge.addEventListener("pointerdown", (e) => edge.setPointerCapture(e.pointerId));
    edge.addEventListener("pointermove", (e) => {
      if (!edge.hasPointerCapture(e.pointerId)) return;
      if (this.dock.side === "right") this.dock.right = innerWidth - e.clientX;
      else this.dock.bottom = innerHeight - e.clientY;
      this.place();
    });
    this.root.addEventListener("keydown", (e) => { if ((e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) && !/^F\d/.test(e.key)) e.stopPropagation(); });
    document.head.append(h("style", { textContent: css }));
    document.body.append(this.root);
    addEventListener("resize", () => this.place());
    document.addEventListener("keydown", (e) => this.key(e));
    setInterval(() => this.tick(), 200);
    this.go(this.dock.tab);
  }

  get paused() { return this.tools.stepper.paused; }
  get on() { return !this.root.hidden; }

  private sim() { return this.page.seat().sim; }

  print(sim: Simulator, from: string, line: LogLine) { this.console.print(sim, from, line); }
  startedAgain(from: string) { this.console.startedAgain(from); }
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

  private of(wrong: string): ReportOf {
    const { info, deck, said } = this.page;
    return { info, sim: this.sim(), tape: deck.tape, end: deck.now, said, shot: this.shot, spot: this.elements.spot, wrong };
  }

  private get reportName() { return fileName(`${this.page.info.title} report`, "zip"); }

  report(wrong: string) { return reportText(this.of(wrong)); }

  private async save(wrong: string) {
    const pngs = await Promise.all(this.page.screens().map(async (screen) => {
      const png = await new Promise<Blob | null>((done) => screen.toBlob(done, "image/png"));
      return new Uint8Array(await (png ?? new Blob()).arrayBuffer());
    }));
    download(new File([Uint8Array.from(reportZip(this.of(wrong), this.reportName, this.page.packed, pngs))], this.reportName, { type: "application/zip" }));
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

  private place() {
    const { dock } = this, page = document.documentElement.style, right = dock.side === "right";
    dock.right = Math.round(Math.max(NARROWEST, Math.min(innerWidth - ROOM_FOR_WATCH.right, dock.right)));
    dock.bottom = Math.round(Math.max(180, Math.min(innerHeight - ROOM_FOR_WATCH.bottom, dock.bottom)));
    page.setProperty("--dock-right", this.on && right ? `${dock.right}px` : "0px");
    page.setProperty("--dock-bottom", this.on && !right ? `${dock.bottom}px` : "0px");
    this.root.dataset.side = dock.side;
    try { localStorage.setItem(SAVED, JSON.stringify(dock)); } catch { /* a private page forgets the layout */ }
  }

  toggle() {
    this.root.hidden = this.on;
    this.place();
    this.pick(false);
    this.attach();
    if (this.on) this.page.act("redraw");
    else { this.freeze(false); this.speed = 1; this.tools.overlay.show(null); }
  }

  open(tab: TabName) {
    if (!this.on) this.toggle();
    this.go(tab);
  }

  runTests() {
    this.open("tests");
    void this.tests.run();
  }

  frame() { if (this.on && this.dock.tab === "sensors") this.sensors.show(); }

  follow(screen: HTMLCanvasElement) {
    this.tools.overlay.follow(screen);
    this.restarted();
  }

  restarted() {
    this.steps = 0;
    this.freeze(false);
    this.attach();
  }

  private attach(watch = this.on) {
    this.recorder?.detach();
    this.tools.stepper.detach();
    this.recorder = watch ? new Recorder(this.sim(), this.tools.edits, () => this.everyFrame || this.tools.stepper.armed) : null;
    if (this.on) this.tools.stepper.attach(this.sim());
    this.shown = -1;
    this.held = null;
  }

  private bitmaps() {
    const now = performance.now();
    if (!this.held || now - this.held.at > HELD_FOR_MS) this.held = { at: now, map: heldBitmaps(this.sim()) };
    return this.held.map;
  }

  private go(tab: TabName) {
    const { dock } = this;
    dock.tab = tab;
    for (const n of Object.keys(TABS) as TabName[]) { this.bodies[n].hidden = n !== tab; this.tabs[n].ariaPressed = String(n === tab); }
    this.shown = -1;
    this.treeAt = 0;
    this.update();
    this.tick();
    if (tab === "recorder" && this.on) this.history.toNow();
  }

  private pick(on: boolean) {
    if (on) this.freeze(true);
    this.tools.overlay.pick(on);
    this.pickButton.ariaPressed = String(on);
  }

  private play() {
    if (this.tools.stepper.paused) { this.go("sources"); this.sources.run(); } else this.freeze(!this.frozen);
  }

  private freeze(on: boolean) {
    if (!on) { this.tools.stepper.resume(); this.stepping = false; }
    if (this.frozen === on) return;
    this.frozen = on;
    this.freezeButton.replaceChildren(...iconButton(on ? "play" : "pause", "", () => {}).childNodes);
    this.freezeButton.ariaPressed = String(on);
    this.tools.overlay.paused(on);
    if (on) return;
    this.pick(false);
    this.sources.resumed();
    this.elements.playing();
    this.layers.playing();
  }

  private next() {
    if (this.tools.stepper.paused) { this.tools.stepper.resume(); this.stepping = false; this.sources.resumed(); }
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
    if (dock.tab === "elements" && !this.frozen && now - this.treeAt < LIVE_TREE_EVERY_MS) return;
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
    if (this.dock.tab === "memory") this.memory.show(this.recorder?.latest ?? null);
    if (this.dock.tab === "application") this.application.show();
    if (this.dock.tab === "storage") this.storage.show();
  }
}
