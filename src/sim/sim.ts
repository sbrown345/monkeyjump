import { randomUUID } from "node:crypto";
import { holdWarning } from "./hold-shortcuts.ts";
import { Phone, type PhoneOptions, type WebRecord } from "./phone.ts";
import { installCommunications } from "../toybox/comm.ts";
import { installCryptography } from "../toybox/crypto.ts";
import { EPOCH0 } from "../toybox/system.ts";
import { installScanCode } from "../toybox/scancode.ts";
import { installPosition } from "../toybox/position.ts";
import { installBoundingBox } from "../toybox/boundingbox.ts";
import { installComplications } from "../toybox/complications.ts";
import { compositeLayers, installLayer } from "../toybox/layer.ts";
import { installFilters } from "../toybox/filter.ts";
import { installWatchFaceConfig } from "../toybox/watchfaceconfig.ts";
import { installPickerAndViewLoop, pickerKey, viewLoopPage } from "../toybox/picker.ts";
import { installRecording } from "../toybox/recording.ts";
import { AntAir, installAnt } from "../toybox/ant.ts";
import { installBle } from "../toybox/ble.ts";
import { installWeather } from "../toybox/weather.ts";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { apiDeclaration, apiHas, apiMember, loadApi, signatureArity, type ApiIndex } from "../api/apimir.ts";
import { unzlibSync, zlibSync } from "fflate";
import { Canvas, roundSpans } from "../gfx/canvas.ts";
import { CutTexts, type Screen } from "./cut-text.ts";
import { apisLackingOn } from "../api/deviceapi.ts";
import { isReleaseBuild, lineFor, parsePrg, prgHasPermission, type EntryPoint, type Prg } from "../prg/reader.ts";
import { enrichPrg } from "../prg/debugxml.ts";
import { installGraphics, DcState, type BufferCopies } from "../toybox/graphics.ts";
import { installLang } from "../toybox/lang.ts";
import { installSystem } from "../toybox/system.ts";
import type { DynamicClip } from "../toybox/audio.ts";
import { drawActionMenu, drawTextPicker, installUi, layoutOf } from "../toybox/ui.ts";
import { confirmationKey, confirmationTap, drawConfirmation } from "../toybox/confirmation.ts";
import { installTest } from "../toybox/test.ts";
import { installDevice } from "../toybox/device.ts";
import { installBackground } from "../toybox/background.ts";
import { MAX_BORN, McThrow, OP_COUNT, OP_NAMES, thrownAt, toNum, VM, VmError, type CodeProfile, type SimHost } from "../vm/vm.ts";
import { handleTableBytes, METHOD_BYTES, newObjectBytes, objectBytes, ownBytes, systemBytes, variablesBytes } from "./heap.ts";
import { isFn, isStr, MClass, MMethod, MModule, MObj, MSym, newBytes, newStr, StoredObject, type Fn, type Value } from "../vm/values.ts";
import { isPlainCall } from "./plain-calls.ts";
import { type Cost, costMeasured, costOf, type CostSizes, formatButtons, hasButton, loadProfile, OP_WEIGHT_BY_NAME, type Profile } from "./profile.ts";
import { OP_CLASS_OF } from "./op-class.ts";
import { Gpu, gpuWork, presentUs, type GpuDraw, type GpuStall, type GpuWork } from "./gpu.ts";
import { DecodedImages, type FullPool } from "./pool.ts";
import { Resources } from "./resources.ts";
import { propertyDefaults } from "./settings.ts";
import type { Debugger } from "./debug.ts";
import type { FramePacer } from "./frame-pacer.ts";
import { LeakFinder, objectWithId } from "./leaks.ts";
import { codeRows } from "./prof.ts";
import type { SoundEvent } from "./sound.ts";
import type { FrameTrace } from "./frame-trace.ts";
import type { Overdraw } from "./overdraw.ts";
import { frameTimesMs, type PerfTrace, type UpdateCause } from "./perf-trace.ts";
import type { MotionSample } from "./motion-file.ts";
import { activityFileName, addRecord, encodeRecording, endLap, type Lap, newRecording, type Recording, type SavedActivity, timerChanged, timesOf } from "./activity-recording.ts";
import { type ActivitySample, defaultActivity, loadActivityFile, sampleAt, type ActivityState } from "./activity.ts";
import { defaultWatch, setWatch, zoneOffsetS } from "./watch.ts";
import { ASSUMED_PREFIX, resolveAssumptions, type AssumedFn, type Assumption } from "./assume.ts";
import { fireByClock, GOALS, newAppSystem, nextByClock, runDue, runSync, SERVICE_EVENTS, SERVICE_LIMIT_US, serviceEvent, type AppSystem, type BackgroundRun, type NotificationMessage, type Process, type ServiceEvent, type SyncState } from "./processes.ts";

// Advisory threshold for spotting allocation loops, independent of the device profile.
const RENDER_ARRAY_WARNING_COUNT = 24;
const ALLOC_CHECK_BYTES = 32 * 1024;
// mj counted up to 2.6 KB less than Garmin's simulator in whole apps, and 8.7 KB less in a heap full of holes.
const LOW_MEMORY = 0.02;
const MANY_ITEMS = 1000;
const BIG_COPY_BYTES = 4096;
// The part of the device's limit that totalMemory leaves out, on every watch tried in Garmin's simulator.
const APP_LIMIT_NOT_GIVEN = 4552;
const HOLDER_DEPTH = 4;
export const LEAKED = "leaked";
export type HeapVisitor = (holder: string, kind: string, bytes: number, value: unknown) => void;
const TAP_US = 100_000;
const KEY_HOLD_US = 600_000;
const ZONE_SLIP_PX = 12;
const DRAG_SLOP_PX = 12;
const SCRIPT_SWIPE_PX = 120;
const TOUCH_HOLD_US = 500_000;
const SWIPE_WINDOW_US = 150_000;
const SWIPE_PX = 40;

export type Key = "enter" | "start" | "up" | "down" | "back" | "esc" | "light" | "menu";

// The watches of a --peer group take turns running this long, always in the
// same order, so a radio message reaches another watch at most this late.
const LOCKSTEP_US = 5_000;

// The PRG names a permission by its module; the manifest uses another id for some.
const MANIFEST_ID: Record<string, string> = { ActivityRecording: "Fit" };

const APP_TYPE_NAMES: Record<number, string> = { 0: "Watch Face", 1: "Watch App", 2: "Data Field" };
const HAS_NEEDS_PERMISSION = new Set(["ActivityRecording", "Ant", "Background", "BluetoothLowEnergy", "Communications", "FitContributor", "Notifications", "PersistedContent", "PersistedLocations", "Sensor", "SensorHistory", "SensorLogging", "UserProfile"]);

export type SwipeDirection = "up" | "down" | "left" | "right";

export interface Finger {
  state: object;
  move(x: number, y: number): void;
  lift(): void;
}

export const KEY_CODES: Record<string, number> = {
  enter: 4, start: 4, up: 13, down: 8, back: 5, esc: 5, light: 1, menu: 7,
};

export interface FrameRec {
  n: number;
  startUs: number;
  end: number;
  us: number; // duration including present
  bytecodeUs: number;
  nativeUs: Record<string, number>;
  // How much of nativeUs.framePresent only waits for frameMin.
  floorWaitUs: number;
  ops: number;
}

export interface CrashInfo {
  kind: string;
  detail: string;
  stack: string[];
  atMs: number;
  during: string;
}

export type MotionSensor = "accelerometer" | "gyroscope" | "magnetometer";
interface Reading { atUs: number; xyz: [number, number, number] }
const readingAt = (readings: Reading[], us: number) => (readings.findLast((r) => r.atUs <= us) ?? readings[0]!).xyz;

export interface LogLine {
  ms: number;
  text: string;
}

interface TimerRec {
  obj: MObj;
  cb: Value;
  periodUs: number;
  repeat: boolean;
  due: number;
  seq: number;
}

interface PendingEvent {
  at: number;
  seq: number;
  run: () => void;
  label: string;
  holds: Value;
  state?: object;
  kind?: string;
}

export interface SimOptions {
  // Set by spawn: this simulator is a process an app's simulator started.
  child?: boolean;
  prgPath?: string; // used to find <prg>.debug.xml for release builds
  profile?: Profile;
  deviceId?: string;
  ciq?: string; // emulate an older API level (firmware)
  api?: ApiIndex;
  lackingApis?: string[];
  apiSymbols?: Map<number, string>;
  randomSeed?: number; // where Math.rand starts until the app calls srand
  storageFile?: string; // persist Application.Storage across runs
  storage?: Record<string, unknown>;
  watchdog?: number;
  realtimeOps?: boolean;
  profileCode?: boolean;
  frameTrace?: FrameTrace;
  perfTrace?: PerfTrace;
  // Whether GARMIN/Apps/LOGS/<APP>.TXT exists. With it (as after mj device
  // push) println is written and costs ~7.8 ms; without it (a released app)
  // ~2 ms. Default true.
  logFile?: boolean;
  phone?: PhoneOptions;
  lte?: PhoneOptions;
  mic?: string;
  // Hold watch time to the wall clock, for a live server whose own delays
  // are real. Off, watch time runs as fast as the Mac allows.
  wallClock?: boolean;
  watch?: [key: string, value: string][];
  activityFile?: string;
  bleFile?: string;
  assume?: readonly Assumption[];
  fullPool?: FullPool;
  // Nobody will look at the screen: leave out the draws that change nothing but its pixels.
  screenUnseen?: boolean;
  process?: Process;
  // What a background process was started for.
  event?: ServiceEvent;
  // An app started in sync mode, by Communications.startSync().
  syncing?: boolean;
  system?: AppSystem;
}

export interface Warning {
  ms: number;
  kind: string;
  text: string;
}

// The share of the pool MJ Speed had locked on the fenix 9 Pro when drawing bitmaps restarted the watch.
const LOCKED_POOL_RISK = 0.85;
const LONG_ENOUGH_TO_FREE_US = 2_000_000;
const megabytes = (bytes: number) => (bytes / 1048576).toFixed(1);
const PRIVATE_NAME = /^<.*<>(.*)>$/; // the compiler's name for a private field: <globals/Shop/<>mTown>
const LEAK_WORTH_SAYING = 0.01; // of the app's memory limit

// A colour apps never draw, marking pixels onUpdate left alone on a screen that keeps nothing.
const UNDRAWN = 0xfe000000;

export class Simulator implements SimHost {
  prg: Prg;
  vm: VM;
  profile: Profile;
  api: ApiIndex;
  lackingApis: Set<string>;
  ciq: string;
  res: Resources;
  clock = 0; // µs, committed time
  private cbActive = false;
  private cbHist = new Float64Array(80);
  private cbNative = 0;
  // Bytecode time is priced from cbPriceHist at the current playback slowdown;
  // a playback change banks the time so far at the old rate.
  private cbPriceHist = new Float64Array(80);
  private cbBank = 0;
  private cbNativeBy: Record<string, number> = {};
  private firmwareUs: Record<string, number> = {};
  private assumed: Map<number, AssumedFn> | null = null;
  private assumedCalls?: VM["callTrace"];
  private callDepth = 0;
  private inAssumed: { fn: AssumedFn; depth: number; bankUs: number; nativeUs: number } | null = null;
  private cbArrayAllocations = new Map<number, number>();
  readonly cbBufferCopies: BufferCopies = new Map();
  private warnedArraySites = new Set<number>();
  private cbRepeatedArraySite = false;
  private opWeight = new Float64Array(80);
  usPerOp: number;
  screen: Canvas;
  screenDc!: DcState;
  gpu = new Gpu();
  pendingUpdate = false;
  frames: FrameRec[] = [];
  frameCount = 0;
  app: MObj | null = null;
  views: { view: MObj; delegate: MObj | null; loop?: MObj; loopDelegate?: MObj | null; laidOut?: boolean }[] = [];
  private exiting = false;
  exited = false;
  crash: CrashInfo | null = null;
  log: LogLine[] = [];
  reportedWarnings: Warning[] = [];
  private fadesAt = new Set<number>();
  private unseenFills = new Map<number, string>();
  get warnings(): Warning[] {
    const bytes = this.sys.logBytes;
    if (this.opts.child || bytes <= 2 * this.profile.logFileKb * 1024) return this.reportedWarnings;
    const text = `This run printed ${bytes} bytes. The ${this.profile.name} keeps only the last ${2 * this.profile.logFileKb} KB (.TXT and one .BAK), so the start of the log would be lost on the watch.`;
    return [...this.reportedWarnings, { ms: Math.round(this.nowMs()), kind: "log-budget", text }];
  }
  timers: TimerRec[] = [];
  events: PendingEvent[] = [];
  private seq = 0;
  storage = new Map<string, Value>();
  propertyDefaults = new Map<string, Value>();
  storageFile?: string;
  phone: Phone | null = null;
  parkedPhone: Phone | null = null;
  phoneDrops = 0;
  lte: { net: Phone; state: "standby" | "searching" | "connected"; lastUseUs: number; onUpdate: Value } | null = null;
  micFile?: string;
  private wallStartMs: number | null = null;
  // The date at watch time 0: fixed, so runs repeat, unless --wall-clock.
  epochS = EPOCH0;
  randomSalt = String(EPOCH0);
  watch = defaultWatch();
  activity: ActivityState = defaultActivity();
  recording: Recording | null = null;
  sleeping = false;
  bleHeartBeatIntervals: number[] | null = null;
  private faceTick = 0;
  private dfTickArmed = false;
  air = new AntAir();
  // The watches of a --peer run, this one included; they run in lockstep.
  group: Simulator[] | null = null;
  watchListeners: (() => void)[] = [];
  editWatchFace?: (field: string, raw: string) => void;
  webLog: WebRecord[] = [];
  onWeb?: (r: WebRecord) => void;
  // What the app sends its companion phone app, as JSON, and how a message from that phone app comes in.
  onTransmit?: (json: string) => void;
  sendFromPhone!: (json: string) => BackgroundRun | null;
  phoneAppMessage!: (json: string) => MObj;
  moveAnimations!: () => void;
  answerSignIn!: (values: Record<string, string>) => void;
  onBleWrite?: (characteristic: string, bytes: Uint8Array) => void;
  sensor = {
    moves: [{ atUs: 0, accel: [0, 0, -1000] }] as { atUs: number; accel: [number, number, number] }[],
    gyro: [{ atUs: 0, xyz: [0, 0, 0] }] as Reading[],
    mag: [{ atUs: 0, xyz: [0, 0, 0] }] as Reading[],
    heading: 0,
    replay: null as MotionSample[] | null,
    listener: null as null | { cb: Value; period: number; seconds: number; rate: number; since: number; next: number; gyroRate?: number; magRate?: number; noAccel?: boolean; timestamps?: MotionSensor[]; heartBeatIntervals?: boolean },
    enabled: [] as number[],
  };
  audio = { playing: null as null | { id: number; startedAt: number; lenUs: number; fromMs: number; clip?: object; opus?: boolean }, paused: null as null | { id: number; atMs: number; clip?: object }, handler: null as Value, quietSinceUs: null as number | null };
  sounds: SoundEvent[] = [];
  // Sources an app built at run time, by negative clip id (resources are positive).
  dynamicClips = new Map<number, DynamicClip>();
  backlightHeldSinceMs = 0;
  backlightLitUntilMs = -Infinity;
  profNative = new Map<string, { calls: number; us: number }>();
  peakHeap = 0;
  graphicsPoolPeak = 0;
  private bufferedPeak = 0;
  private bufferMadeAt = new WeakMap<object, string>();
  private peakBuffers = new Map<string, { count: number; bytes: number }>();
  private frameImages = new Set<Canvas>();
  private frameImageBytes = 0;
  readonly decodedImages = new DecodedImages();
  private buffersAtMost = 0; // pool bytes of every buffer the app has or can get back: only a new buffer raises it
  onPrint?: (l: LogLine) => void;
  onVibrate?: (onOffMs: number[]) => void;
  onActivitySaved?: (activity: SavedActivity) => void;
  // Called after each frame is drawn (mj record captures the screen here).
  onFrame?: (startUs: number, endUs: number) => void;
  frameTrace?: FrameTrace;
  perfTrace?: PerfTrace;
  overdraw?: Overdraw;
  pacer: FramePacer | null = null;
  traceRun = 0;
  private traceCalls?: VM["callTrace"];
  // Timeline, watches and breakpoints, when a session turned them on.
  debug: Debugger | null = null;
  // Event-loop turns that did work (an event, a timer, a frame), so a
  // checkpoint can replay "until break" to the same point.
  ticks = 0;
  process: Process;
  sys: AppSystem;
  backgroundExit: { data: unknown } | null = null;
  // AppBase.onStart's state: null, or {:launchedFromNotification => data} for a launch from a notification.
  launchState: Value = null;
  // A service run as the session's own process (--background): when it ended, from its start.
  serviceTimedOut = false;
  sync: SyncState | null = null;
  // The other app that exitTo() opened when this one closed.
  leftFor: string | null = null;
  serviceEndedUs: number | null = null;
  private serviceStartUs = 0;
  storageWrites = 0;
  propertyWrites = 0;
  suspended = false;
  notificationCallback: Value = null;
  private service: MObj | null = null;

  get runsFrom(): Uint8Array { return this.prgBytes; }

  readBuild(bytes: Uint8Array): Prg {
    const prg = parsePrg(bytes);
    enrichPrg(prg, null, this.profile.id, this.opts.apiSymbols);
    return prg;
  }

  runFrom(prg: Prg, bytes: Uint8Array) {
    this.prg = prg;
    this.prgBytes = bytes;
  }

  // Drops what is kept by place in the code, which another build has elsewhere.
  forgetPlaces() {
    for (const places of [this.fadesAt, this.unseenFills, this.warnedArraySites, this.cbArrayAllocations]) places.clear();
    this.heapRoom = 0;
    if (this.vm.codeProfile) this.startCodeProfile();
    if (this.assumed) this.assumed = resolveAssumptions(this.prg, this.opts.assume!);
  }

  get prgPath(): string | undefined { return this.opts.prgPath; }

  constructor(
    private prgBytes: Uint8Array,
    private opts: SimOptions = {},
  ) {
    this.process = opts.process ?? "app";
    this.sys = opts.system ?? newAppSystem();
    if (opts.syncing) this.sync = { delegate: null, progress: [], complete: null, needed: false, stopped: false };
    this.prg = parsePrg(prgBytes);
    this.profile = opts.profile ?? loadProfile(opts.deviceId);
    enrichPrg(this.prg, opts.prgPath ?? null, this.profile.id, opts.apiSymbols);
    this.api = opts.api ?? loadApi();
    this.lackingApis = new Set(opts.lackingApis ?? apisLackingOn(this.profile.id, this.api));
    this.ciq = opts.ciq ?? this.profile.ciqVersion;
    this.vm = new VM(this.prg);
    this.vm.host = this;
    this.vm.longShift = this.profile.longShift;
    if (this.process !== "app") {
      const h = this.prg.header;
      const [data, code] = this.process === "background" ? [h.backgroundData, h.backgroundCode] : [h.glanceData, h.glanceCode];
      this.vm.scope = { process: this.process, data, code };
    }
    if (opts.assume?.length) {
      this.assumed = resolveAssumptions(this.prg, opts.assume);
      this.assumedCalls = this.vm.callTrace = this.assumingCalls(undefined);
    }
    this.setTrace(opts.frameTrace, opts.frameTrace?.perf ?? opts.perfTrace);
    this.vm.watchdogOpsPerCallback = opts.watchdog ?? this.profile.watchdogCount;
    for (const gap of this.profile.gaps) this.warn("device", `${this.profile.name} (${this.profile.id}): ${gap}`);
    const noLog = this.profile.costs["System.println.noLog"];
    if (opts.logFile === false && noLog) this.profile = { ...this.profile, costs: { ...this.profile.costs, "System.println": noLog } };
    this.vm.maxDepth = this.profile.maxCallDepth;
    if (this.profile.stackSlots) this.vm.stackSlots = this.profile.stackSlots;
    if (this.profile.frameSlots !== undefined) this.vm.frameSlots = this.profile.frameSlots;
    this.vm.hooks.println = (s) => this.print(s);
    this.defineEvent("watchface tick", ({ tick }: { tick: number }) => this.watchFaceTick(tick));
    this.defineEvent("datafield tick", () => this.dataFieldTick());
    this.defineEvent("activity record", () => this.recordActivity());
    this.defineEvent("temporal event", ({ registration, at }: { registration: number; at: number }) => {
      if (this.sys.registration === registration && this.sys.nextTemporalS === at) fireByClock(this, "temporal");
    });
    this.defineEvent("bedtime event", ({ name }: { name: "sleep" | "wake" }) => {
      if (this.sys.registered.includes(name)) fireByClock(this, name);
    });
    this.defineEvent("service event", () => runDue(this));
    this.defineEvent("sync", ({ message }: { message: string | null }) => {
      this.stopApp();
      runSync(this, message);
    });
    this.defineEvent("sync stopped", () => {
      const { sync } = this;
      if (!sync?.delegate || sync.complete) return;
      sync.stopped = true;
      this.callback("onStopSync", () => this.invoke(sync.delegate!, "onStopSync", []));
    });
    this.defineEvent("exit", ({ hides }: { hides: boolean }) => {
      this.exiting = !hides;
      this.stopApp();
    });
    // Opcode costs: measured per-class µs (op.simple, op.field, ...) once the
    // probe has run, else the estimated weights times bytecode.us.
    const cls = (n: string) => OP_CLASS_OF[n] ?? "simple";
    if (this.profile.costs["op.simple"]?.source === "watch") {
      this.usPerOp = 1;
      for (let i = 0; i < 80; i++) this.opWeight[i] = this.profile.costs["op." + cls(OP_NAMES[i] ?? "")]?.us ?? this.profile.costs["op.simple"]!.us;
    } else {
      this.usPerOp = this.profile.costs.bytecode?.us ?? 1;
      for (let i = 0; i < 80; i++) this.opWeight[i] = OP_WEIGHT_BY_NAME[OP_NAMES[i] ?? ""] ?? 1;
    }
    const box = this.process === "glance" ? this.profile.glance : undefined;
    this.screen = new Canvas(box?.width ?? this.profile.width, box?.height ?? this.profile.height, false);
    this.res = new Resources(this);
    this.storageFile = opts.storageFile;
    this.phone = opts.phone ? new Phone({ ...opts.phone, wallClock: opts.wallClock }) : null;
    this.lte = opts.lte ? { net: new Phone({ ...opts.lte, wallClock: opts.wallClock }), state: "standby", lastUseUs: 0, onUpdate: null } : null;
    this.micFile = opts.mic;
    if (opts.wallClock) {
      this.randomSalt = randomUUID();
      this.wallStartMs = performance.now();
      this.epochS = Math.floor(Date.now() / 1000);
    }
    if (opts.activityFile) this.activity = defaultActivity(loadActivityFile(opts.activityFile));
    for (const [k, v] of opts.watch ?? []) setWatch(this, k, v);
    if (opts.storage) for (const [k, v] of Object.entries(opts.storage)) this.storage.set(k, jsonToValue(v));
    if (this.storageFile && existsSync(this.storageFile)) {
      const j = JSON.parse(readFileSync(this.storageFile, "utf8"));
      for (const [k, v] of Object.entries(j)) this.storage.set(k, jsonToValue(v));
    }
    installLang(this.vm);
    installSystem(this.vm, this, opts.randomSeed);
    installGraphics(this.vm, this);
    installUi(this.vm, this);
    installTest(this.vm, this);
    installDevice(this.vm, this);
    installBackground(this.vm, this);
    installCommunications(this.vm, this);
    installCryptography(this.vm, this);
    installScanCode(this.vm, this);
    installPosition(this.vm);
    installBoundingBox(this.vm);
    installLayer(this.vm, this);
    installFilters(this.vm, this);
    installWatchFaceConfig(this.vm, this);
    installPickerAndViewLoop(this.vm, this);
    installRecording(this.vm, this);
    installAnt(this.vm, this);
    installBle(this.vm, this, opts.bleFile);
    installWeather(this.vm, this);
    installComplications(this.vm, this);
    this.defineDataClasses();
    this.defineApiConstants();
    this.defineApiArity();
    this.hideMissingApis();
    this.hideProtectedApis();
    if (this.process === "background") this.keepOutOfBackground();
    this.propertyDefaults = propertyDefaults(this.prg);
    this.screenDc = new DcState(this, this.screen, true);
    if (opts.profileCode) this.startCodeProfile();
  }

  setTrace(frame: FrameTrace | undefined, perf = frame?.perf ?? this.perfTrace) {
    if (perf !== this.perfTrace) {
      this.perfTrace = perf;
      this.traceRun = perf?.launch() ?? 0;
    }
    this.frameTrace = frame;
    this.traceCalls = this.assumed ? this.assumingCalls(frame) : frame ? { enter: (fn) => frame.enter(fn, this.now()), leave: () => frame.leave(this.now()) } : undefined;
  }

  assumptions(): AssumedFn[] | undefined {
    return this.assumed ? [...this.assumed.values()].map((a) => ({ ...a })) : undefined;
  }

  // Calls inside an assumed function stay off the trace: their spans would
  // outlast the fixed time that replaces them.
  private assumingCalls(trace: FrameTrace | undefined): VM["callTrace"] {
    return {
      enter: (fn) => {
        this.callDepth++;
        const a = this.assumed!.get(fn.pc);
        if (this.inAssumed) {
          if (a) a.nested++;
          return;
        }
        trace?.enter(fn, this.now());
        if (a && this.cbActive) this.enterAssumed(a);
      },
      leave: () => {
        const depth = this.callDepth--;
        if (this.inAssumed) {
          if (depth !== this.inAssumed.depth) return;
          this.leaveAssumed();
        }
        trace?.leave(this.now());
      },
    };
  }

  get assuming() { return this.inAssumed !== null; }

  private enterAssumed(fn: AssumedFn) {
    fn.calls++;
    const bankUs = this.cbBytecodeUs();
    this.cbBank = bankUs;
    this.cbPriceHist.set(this.vm.opHist);
    this.inAssumed = { fn, depth: this.callDepth, bankUs, nativeUs: this.cbNative };
    if (this.vm.codeProfile) this.vm.codeProfile.scale = 0;
    this.frameTrace?.pause();
  }

  private leaveAssumed() {
    const { fn, bankUs, nativeUs } = this.inAssumed!;
    this.inAssumed = null;
    this.cbBank = bankUs;
    this.cbPriceHist.set(this.vm.opHist);
    this.cbNative = nativeUs + fn.us;
    this.frameTrace?.resume();
    const key = ASSUMED_PREFIX + fn.fn;
    this.tally(key, fn.us);
    const profile = this.vm.codeProfile;
    if (profile) {
      profile.scale = this.slowdown();
      profile.assumedUs.set(key, (profile.assumedUs.get(key) ?? 0) + fn.us);
    }
  }

  startCodeProfile(): CodeProfile {
    const slots = this.vm.code.length + 1;
    return this.vm.codeProfile = {
      bytecodeUs: new Float64Array(slots),
      nativeUs: new Float64Array(slots),
      functionPc: new Int32Array(slots),
      functions: new Map(),
      nativeSites: new Map(),
      opUs: this.opWeight.map((w) => w * this.usPerOp),
      scale: this.slowdown(),
      pc: -1,
      assumedUs: new Map(),
    };
  }

  // --------------------------------------------------------------- time
  // Current watch time in µs, including work done so far in the running
  // callback.
  now(): number {
    return this.pacer && this.cbActive ? this.pacer.seenByApp(this.clock, this.unheldNow()) : this.unheldNow();
  }
  unheldNow(): number {
    return this.cbActive ? this.clock + this.cbBytecodeUs() + this.cbNative : this.clock;
  }
  nowMs(): number {
    return this.now() / 1000;
  }

  private cbBytecodeUs(): number {
    const h = this.vm.opHist;
    let w = 0;
    for (let i = 0; i < OP_COUNT; i++) w += (h[i]! - this.cbPriceHist[i]!) * this.opWeight[i]!;
    return this.cbBank + w * this.usPerOp * this.slowdown();
  }

  // Start or stop playback without repricing bytecodes that already ran.
  addDynamicClip(clip: DynamicClip): number {
    const id = -1 - this.dynamicClips.size;
    this.dynamicClips.set(id, clip);
    return id;
  }

  setPlaying(p: Simulator["audio"]["playing"]) {
    if (this.cbActive) {
      this.cbBank = this.cbBytecodeUs();
      this.cbPriceHist.set(this.vm.opHist);
    }
    const was = this.audio.playing;
    if (!p && was) this.audio.quietSinceUs = Math.min(this.now(), was.startedAt + was.lenUs - was.fromMs * 1000);
    this.audio.playing = p;
    if (this.vm.codeProfile && !this.inAssumed) this.vm.codeProfile.scale = this.slowdown();
  }

  soundIsOn(): boolean {
    const p = this.audio.playing;
    return p !== null && this.clock < p.startedAt + p.lenUs - p.fromMs * 1000;
  }

  slowdown(kind: "code" | "native" = "code"): number {
    const p = this.audio.playing;
    if (!p || !this.soundIsOn()) return 1;
    const opus = p.opus && this.profile.costs["Audio.opusWorkMs"];
    if (opus) return 1 + opus.us / 1000;
    const facts = this.profile.facts;
    const code = Number(facts?.musicSlowdown ?? 1.2);
    return kind === "code" ? code : Number(facts?.playSlowdownDraw ?? code);
  }

  charge(name: string, us: number, measuredWithPlayback = false) {
    if (!name.startsWith("op.")) this.nativeCharged = true;
    if (!(us > 0)) us = 0; // never move the clock backwards (or by NaN)
    if (!measuredWithPlayback && this.audio.playing !== null) {
      const slowdown = this.slowdown(name.startsWith("op.") ? "code" : "native");
      if (slowdown !== 1) us *= this.profile.costs[name]?.playingFactor ?? slowdown;
    }
    this.cbNative += us;
    if (this.inAssumed) return;
    this.tally(name, us);
    const profile = this.vm.codeProfile;
    if (profile && this.cbActive) {
      const costs = name.startsWith("op.") ? profile.bytecodeUs : profile.nativeUs;
      costs[profile.pc < 0 ? this.vm.code.length : profile.pc]! += us;
    }
  }

  queueOnGpu(draw: GpuDraw) {
    if (this.inAssumed) return;
    const waitUs = this.gpu.record(this.unheldNow(), this.gpuWork(draw));
    if (waitUs > 0) this.waitForGpu(waitUs, "behind");
  }

  private waitForGpu(us: number, why: GpuStall) {
    this.charge("Gpu.wait", us, true);
    this.perfTrace?.stall(us, why, () => this.vm.where());
  }

  gpuReads(picture: Canvas) {
    if (!this.inAssumed) this.gpu.reads(picture);
  }

  waitToChange(picture: Canvas) {
    if (this.inAssumed) return;
    const waitUs = this.gpu.waitToChange(this.unheldNow(), picture, this.cost("Gpu.firstChange"));
    if (waitUs > 0) this.waitForGpu(waitUs, "buffer");
  }

  gpuWork(draw: GpuDraw): GpuWork {
    return gpuWork(draw, this.profile.costs, this.frameTrace ? (key, size) => this.cost(key, size) : undefined);
  }

  private tally(name: string, us: number) {
    this.cbNativeBy[name] = (this.cbNativeBy[name] ?? 0) + us;
    let p = this.profNative.get(name);
    if (!p) this.profNative.set(name, (p = { calls: 0, us: 0 }));
    p.calls++;
    p.us += us;
  }

  lineKey(pc: number): string | null {
    const l = lineFor(this.prg, pc);
    return l ? `${l.file.split("/").slice(-2).join("/")}:${l.line} ${l.symbol}` : null;
  }

  cost(name: string, extra: CostSizes = {}): number {
    const c = this.profile.costs[name];
    if (!c) return 0;
    this.frameTrace?.priced(name);
    this.checkTimedTo(name, c, extra.items ?? 0);
    return costOf(c, extra);
  }

  hasCost = (name: string) => name in this.profile.costs;

  // Natives that charge their own cost set nativeCharged; the rest pay the
  // generic per-call cost the probe measured.
  nativeCharged = false;
  chargeNative(fn: Fn) {
    this.nativeCharged = false;
    const profile = this.vm.codeProfile;
    if (profile) profile.nativeSites.set(profile.pc, fn.costKey ?? fn.name);
    if (this.frameTrace?.active) this.frameTrace.nativeEnter(this.now());
    if (fn.costUs) this.charge(fn.name, fn.costUs);
  }
  // Counters used by the probe fit.
  nativeCalls = new Map<string, number>();
  strConcats = 0;
  itemsHeld = itemsHeld;
  afterNative(fn: Fn, held: number, args: Value[], result: Value) {
    this.nativeCalls.set(fn.name, (this.nativeCalls.get(fn.name) ?? 0) + 1);
    if (!this.nativeCharged) {
      // A measured entry for this exact call ("Dc.setClip",
      // "Graphics.createColor"...) wins over the generic native-call cost.
      const key = fn.costKey ?? "";
      const ownerKey = fn.ownerCostKey ?? "";
      const costs = this.profile.costs;
      const own = key ? costs[key] ?? (ownerKey ? costs[ownerKey] : undefined) : undefined;
      if (own) {
        const items = own.perItem || own.perItemSquared ? itemsWorked(key, held, args, result) : 0;
        this.checkTimedTo(key, own, items);
        this.charge(key, Math.max(0, costOf(own, { items })));
        if (this.frameTrace) this.frameTrace.priced(costs[key] ? key : ownerKey);
      } else if (fn.isPrim ?? isPrimNative(fn)) {
        // A method on a Number, Float, Char... (abs, toNumber, equals): its
        // lookup and call are priced together as op.primMethod.
      } else {
        const c = costs.nativeCall;
        if (c && c.us > 0) {
          this.charge("nativeCall", c.us);
          this.frameTrace?.priced("nativeCall");
        }
        if (this.cbActive && !this.warnedUntimed.has(key) && !isPlainCall(key)) this.checkUntimed(key, itemsWorked(key, held, args, result));
      }
    }
    if (this.frameTrace?.active) this.frameTrace.nativeLeave(fn.costKey ?? fn.name, this.now());
  }
  private warnedUntimed = new Set<string>();
  private checkUntimed(call: string, items: number) {
    if (items < MANY_ITEMS) return;
    this.warnedUntimed.add(call);
    this.warn("untimed", `${call} at ${this.vm.where()} worked through ${items} items, but mj has no time for it from a watch and charged only a plain call. The watch can take much longer: time it there before you rely on this frame or callback time.`);
  }
  private checkTimedTo(call: string, cost: Cost, items: number) {
    if (!this.cbActive || !cost.timedToItems || items <= cost.timedToItems || this.warnedUntimed.has(call)) return;
    this.warnedUntimed.add(call);
    this.warn("untimed", `${call} at ${this.vm.where()} worked through ${items} items, but was only timed on a watch up to ${cost.timedToItems}. mj charged ${(costOf(cost, { items }) / 1000).toFixed(0)} ms by the square of the length, which is a guess that far out. Work on shorter pieces.`);
  }
  callArgs = 0;
  wideArith = 0;
  onCallArgs(n: number) {
    this.callArgs += n;
    const c = this.profile.costs["op.callArg"];
    if (c && c.us > 0) this.charge("op.callArg", c.us * n);
  }
  glyphPixelsDrawn = 0;
  pixelsDrawn = 0; // every draw call's pixels (the probe fit's pixel counts)
  scopeWalks = 0;
  appModuleGets = 0;
  onScopeWalk() {
    this.scopeWalks++;
    const c = this.profile.costs["op.scopeWalk"];
    if (c && c.us > 0) this.charge("op.scopeWalk", c.us);
  }
  onAppModuleGet() {
    this.appModuleGets++;
    const c = this.profile.costs["op.appModule"];
    if (c && c.us > 0) this.charge("op.appModule", c.us);
  }
  onStringEq(where: string) {
    this.warn("hazard", `String == String at ${where} was false for two strings with the same text: == compares references in Monkey C (a literal, a concatenation, format and substring each make a new String). Use .equals() to compare text.`);
  }
  onWideArith() {
    this.wideArith++;
    const c = this.profile.costs["op.wideArith"];
    if (c && c.us > 0) this.charge("op.wideArith", c.us);
  }
  onStrConcat(length: number) {
    this.strConcats++;
    const us = this.cost("op.strConcat", { items: length });
    if (us > 0) this.charge("op.strConcat", us);
  }
  onListToText(list: Value[] | Uint8Array | MDict) {
    const [call, items] = Array.isArray(list) ? ["Array.toString", list.length] : list instanceof MDict ? ["Dictionary.toString", list.size] : ["ByteArray.toString", list.length];
    const charged = this.nativeCharged;
    if (this.hasCost(call)) this.charge(call, this.cost(call, { items }));
    this.nativeCharged = charged;
  }
  chargeOp(op: string, items: number) {
    const us = this.cost(op, { items });
    if (us > 0) this.charge(op, us);
  }

  // Run app code as one device callback: account its time and catch crashes.
  callback(label: string, f: () => Value, name = label): Value {
    if (this.crash || this.exited || this.exiting) return null;
    const nested = this.cbActive;
    if (!nested) {
      this.cbActive = true;
      if (this.vm.codeProfile) this.vm.codeProfile.scale = this.slowdown();
      this.cbHist.set(this.vm.opHist);
      this.cbPriceHist.set(this.vm.opHist);
      this.cbBank = 0;
      this.cbNative = 0;
      this.cbNativeBy = {};
      this.cbArrayAllocations.clear();
      this.cbBufferCopies.clear();
      this.cbRepeatedArraySite = false;
      this.vm.watchdogBase = this.vm.ops;
    }
    try {
      return f();
    } catch (e) {
      this.recordCrash(e, label);
      return null;
    } finally {
      if (!nested) {
        if (this.unfinishedLine) this.endPrintedLine();
        this.warnRenderAllocations(label);
        if (this.vm.threwThroughInvoke && !this.crash) this.warn("hazard", `${label} caught an exception that came out of Method.invoke at ${this.vm.threwThroughInvoke}: Garmin's simulator still ends the app with "Unhandled Exception" when the callback returns. Catch it inside the invoked method. Not tested on the watch`);
        this.vm.threwThroughInvoke = null;
        const dt = this.cbBytecodeUs() + this.cbNative;
        this.lastCb = { label, us: dt, bytecodeUs: this.cbBytecodeUs(), native: this.cbNativeBy, ops: sumDelta(this.vm.opHist, this.cbHist) };
        if (this.lastCb.ops > this.maxCb.ops) this.maxCb = { ops: this.lastCb.ops, label, atMs: Math.round(this.clock / 1000) };
        const t0 = this.clock;
        this.clock = this.pacer ? this.pacer.afterWork(t0, t0 + dt) : t0 + dt;
        this.pacer?.ran(name);
        this.cbActive = false;
        this.perfTrace?.callback(this.traceRun, label, t0, dt, this.lastCb.ops);
        this.debug?.callback(label, t0, dt, this.lastCb.ops);
      }
    }
  }
  // Worst callback so far, in bytecodes (watchdog headroom).
  maxCb = { ops: 0, label: "", atMs: 0 };
  lastCb: { label: string; us: number; bytecodeUs: number; native: Record<string, number>; ops: number } | null = null;

  recordCrash(e: unknown, during: string) {
    if (e instanceof VmError && e.kind === "Exit") {
      this.vm.frames.length = 0;
      return;
    }
    if (e instanceof VmError) {
      this.crash = { kind: e.kind, detail: e.detail, stack: e.mcStack.length ? e.mcStack : this.vm.stackTrace(), atMs: this.nowMs(), during };
    } else if (e instanceof McThrow) {
      const v = e.value;
      const name = v instanceof MObj ? v.cls.name : "?";
      const msg = v instanceof MObj ? v.nat?.message ?? "" : "";
      this.crash = { kind: "Unhandled Exception", detail: `${name}${msg ? ": " + msg : ""}`, stack: thrownAt(v) ?? this.vm.stackTrace(), atMs: this.nowMs(), during };
    } else {
      const err = e as Error;
      this.crash = { kind: "Simulator Error", detail: `${err.message}`, stack: (err.stack ?? "").split("\n").slice(1, 6), atMs: this.nowMs(), during };
    }
    this.vm.frames.length = 0;
    this.debug?.crash(this.crash);
    this.logLine(`${this.crash.kind}: ${this.crash.detail}`);
    for (const s of this.crash.stack) this.logLine(`  at ${s}`);
    this.keepUnsaved("crashed", "as soon as you can");
  }

  // Simulator notes (sounds, toasts...) kept apart from the app log.
  notes: LogLine[] = [];
  note(text: string) {
    const l = { ms: Math.round(this.nowMs() * 10) / 10, text };
    this.notes.push(l);
    this.onNote?.(l);
  }
  onNote?: (l: LogLine) => void;

  print(text: string, newline = true) {
    if (this.opts.logFile !== false) this.sys.logBytes += Buffer.byteLength(text) + Number(newline);
    if (isReleaseBuild(this.prg)) this.warn("release", "this release PRG still calls println. Put logs and stats behind a (:debug)/(:release) DIAGNOSTICS constant (skills/monkeyjump/release-build.md in the monkeyjump repo)");
    this.unfinishedLine += text;
    if (newline) this.endPrintedLine();
  }

  private unfinishedLine = "";
  private endPrintedLine() {
    const text = this.unfinishedLine;
    this.unfinishedLine = "";
    this.logLine(text);
  }

  private logLine(text: string) {
    const l = { ms: Math.round(this.nowMs() * 10) / 10, text };
    this.log.push(l);
    this.onPrint?.(l);
    this.debug?.log(text);
  }

  onDiffers?: (key: string) => void;
  differs(key: string, text: string) {
    this.warn("watch-vs-garmin", text);
    this.onDiffers?.(key);
  }

  // A line that also fills with a part-see-through colour is a fade, and one end of a fade draws nothing on purpose.
  checkFillAlpha(colour: number) {
    const alpha = colour >>> 24;
    if (alpha === 255) return;
    const pc = this.vm.frames.at(-1)?.pc ?? -1;
    if (alpha > 0) {
      this.fadesAt.add(pc);
      const text = this.unseenFills.get(pc);
      if (text) this.reportedWarnings = this.reportedWarnings.filter((w) => w.text !== text);
    } else if (!this.fadesAt.has(pc) && !this.unseenFills.has(pc)) {
      const text = `setFill/setStroke(0x${colour.toString(16).padStart(6, "0")}) at ${this.vm.where()}: the top byte is alpha, so this draws nothing on the watch; use Graphics.createColor(255, r, g, b)`;
      this.unseenFills.set(pc, text);
      this.warn("hazard", text);
    }
  }

  warn(kind: string, text: string) {
    if (this.reportedWarnings.some((w) => w.kind === kind && w.text === text)) return;
    this.reportedWarnings.push({ ms: Math.round(this.nowMs()), kind, text });
  }

  // Manifest permissions (PERMISSIONS section: "Toybox_Sensor", ...).
  hasPermission(name: string): boolean {
    return prgHasPermission(this.prg, name);
  }
  requirePermission(name: string, api: string) {
    if (!this.hasPermission(name)) {
      throw new VmError("Permission Required", `${api} needs <iq:uses-permission id="${MANIFEST_ID[name] ?? name}"/> in manifest.xml`);
    }
  }

  private get appType(): string | undefined {
    return APP_TYPE_NAMES[this.prg.entryPoints[0]?.appType ?? -1];
  }

  refuseInDataField(api: string) {
    if (this.appType === "Data Field") throw new VmError("Permission Required", `a data field can't call ${api}`);
  }

  private barredModule(name: string): string | undefined {
    const appType = this.appType;
    return appType && apiMember(this.api, "Toybox", name)?.notFor?.includes(appType.replace(" ", "")) ? `Module 'Toybox.${name}' not available to '${appType}'` : undefined;
  }

  // `Toybox has :Sensor` stops an app without the permission, where the other modules answer true or false.
  refuseModule(name: string) {
    const barred = this.barredModule(name);
    if (barred) throw new VmError("Permission Required", barred);
    if (HAS_NEEDS_PERMISSION.has(name) && !this.hasPermission(name)) throw new VmError("Permission Required", `Permission for module 'Toybox.${name}' required`);
  }

  // A class mj can't construct answers false, so the app takes its fallback
  // instead of crashing on construction in mj where the watch would run it.
  apiHas(scope: string, name: string): boolean {
    const member = apiMember(this.api, scope, name);
    if (!member || member.hidden || !this.apiAllowed(scope, name)) return false;
    if (member.kind !== "class") return true;
    const c = this.vm.native.get(`${scope}.${name}`);
    if (c && !(c instanceof MClass && c.standIn)) return true;
    this.warn("api", `${scope} has :${name} answered false: the watch has it, but mj can't construct it, so the app takes its fallback branch here`);
    return false;
  }

  // For APIs this simulator implements: false when the watch's own list lacks
  // it, or --ciq emulates firmware outside the API's declared range, so
  // has-checks take the fallback branch as on that watch. Undeclared names are allowed.
  apiAllowed(scope: string, name: string): boolean {
    const found = apiDeclaration(this.api, scope, name);
    return !found || (apiHas(this.api, scope, name, this.ciq) && !this.lackingApis.has(`${found.scope}.${name}`));
  }

  memoryLimit(): number {
    if (this.process !== "app") return this.profile.memory[this.process] ?? 32768;
    return this.profile.memoryTotal ?? (this.profile.memory.watchApp ?? 786432) - APP_LIMIT_NOT_GIVEN;
  }

  // Toybox enum constants with their values (Gregorian.FORMAT_SHORT,
  // Lang.NUMBER_FORMAT_UINT16...). The compiler usually inlines them, but
  // code reached dynamically reads them from the module at run time.
  private defineDataClasses() {
    const vm = this.vm, EXCEPTION = "Toybox.Lang.Exception";
    for (const [path, members] of Object.entries(this.api.scopes)) {
      const module = path.slice(0, path.lastIndexOf(".")), name = path.slice(module.length + 1);
      if (this.api.scopes[module]?.[name]?.kind !== "class" || !(vm.native.get(module) instanceof MModule) || vm.native.has(path)) continue;
      const parent = this.api.extends[path];
      if (parent === EXCEPTION) {
        vm.nativeClass(path, EXCEPTION);
        continue;
      }
      const fields = Object.entries(members).filter(([, m]) => m.kind === "var" && !m.hidden).map(([field]) => field);
      if (parent || !fields.length || Object.entries(members).some(([member, m]) => m.kind === "function" && member !== "initialize")) continue;
      vm.defNative(vm.nativeClass(path), "initialize", (vm, self) => {
        for (const field of fields) vm.setMember(self, vm.idOf(field), null);
        return null;
      });
    }
  }

  private defineApiConstants() {
    const vm = this.vm;
    for (const [scope, members] of Object.entries(this.api.scopes)) {
      const consts = Object.entries(members).filter(([, m]) => m.kind === "const" && m.value !== undefined);
      if (!consts.length || !scope.startsWith("Toybox")) continue;
      const dot = scope.lastIndexOf(".");
      const kind = dot > 0 ? this.api.scopes[scope.slice(0, dot)]?.[scope.slice(dot + 1)]?.kind : "module";
      const existing = vm.native.get(scope);
      const owner = existing ?? (kind === "class" ? vm.nativeClass(scope) : vm.nativeModule(scope));
      if (!existing && owner instanceof MClass) owner.standIn = true;
      for (const [name, m] of consts) {
        const id = vm.idOf(name);
        if (id >= 0 && !owner.members.has(id) && !this.lackingApis.has(`${scope}.${name}`)) owner.members.set(id, m.float ? new MFloat(f32(m.value!)) : m.value!);
      }
    }
  }

  // Method.invoke is declared with no parameters but passes on any number.
  private defineApiArity() {
    for (const [path, owner] of this.vm.native) {
      for (const m of owner.members.values()) {
        if (!isFn(m) || !m.native || (path === "Toybox.Lang.Method" && m.name === "invoke")) continue;
        const sig = apiMember(this.api, path, m.name)?.signature;
        const n = sig === undefined ? undefined : signatureArity(sig);
        if (n !== undefined) m.arity = n;
      }
    }
  }

  // Unit-test mode (a PRG built with --unit-test): load and construct the
  // app (so getApp() and globals set in initialize work), no views.
  private entryClass(ep: EntryPoint): Value {
    const module = this.vm.moduleByPath.get(this.vm.symName(ep.moduleSym)) ?? this.vm.globals;
    return this.vm.lookupScoped(module, { name: "<start>", owner: module, pc: -1 }, ep.classSym);
  }

  startForTests(): boolean {
    const vm = this.vm;
    this.callback("load", () => {
      vm.link();
      vm.initModules();
      return null;
    });
    if (this.crash) return false;
    const ep = this.prg.entryPoints[0];
    const appCls = ep ? this.entryClass(ep) : null;
    if (appCls instanceof MClass)
      this.callback("AppBase.initialize", () => {
        const app = vm.newObject(appCls);
        this.app = app;
        this.invoke(app, "initialize", []);
        return null;
      });
    return !this.crash;
  }

  start() {
    const vm = this.vm;
    this.callback("load", () => {
      vm.link();
      vm.initModules();
      return null;
    });
    if (this.crash) return;
    const ep = this.prg.entryPoints[0];
    if (!ep) throw new Error("no entry point in PRG");
    const appCls = this.entryClass(ep);
    if (!(appCls instanceof MClass)) throw new Error("entry class not found");
    this.callback("AppBase.initialize", () => {
      const app = vm.newObject(appCls);
      this.app = app;
      this.invoke(app, "initialize", []);
      return null;
    });
    if (!this.app) return;
    if (this.process === "app") this.sys.momentFreeSinceStart = true;
    this.callback("onStart", () => this.invoke(this.app!, "onStart", [this.launchState]));
    if (this.exiting) return;
    if (this.process === "background") {
      this.serviceStartUs = this.clock;
      // Under an app, runBackground holds the service to its 30 s; alone, this does.
      if (!this.opts.child) {
        this.schedule(this.clock + SERVICE_LIMIT_US, "service limit", () => {
          if (this.exited || this.crash) return;
          this.serviceTimedOut = true;
          this.serviceEndedUs = SERVICE_LIMIT_US;
          this.warn("background", "the service ran 30 s without calling Background.exit() and was stopped: the watch ends a service that long");
          this.stopApp();
        });
      }
      const sd = this.callback("getServiceDelegate", () => this.invoke(this.app!, "getServiceDelegate", []));
      if (this.exiting) return;
      const delegate = Array.isArray(sd) ? sd[0] : null;
      if (!(delegate instanceof MObj)) return this.badReturn("getServiceDelegate() must return [delegate]", "getServiceDelegate");
      this.service = delegate;
      const event = this.opts.event ?? { name: "temporal" }, { calls } = SERVICE_EVENTS[event.name];
      this.callback(calls, () => this.invoke(delegate, calls, this.serviceArguments(event)));
      return;
    }
    if (this.sync) return this.startSyncing(this.sync);
    // AppBase.onBackgroundData's docs: saved data is passed after onStart completes.
    if (this.process === "app") this.deliverBackgroundData();
    const entry = this.process === "glance" ? "getGlanceView" : "getInitialView";
    const iv = this.callback(entry, () => this.invoke(this.app!, entry, []));
    if (this.crash || this.exiting) return;
    // getGlanceView's docs: null gives the default glance, the app's name. mj draws none.
    if (this.process === "glance" && iv === null) {
      this.warn("api", "getGlanceView() returned null: the watch shows its default glance (the app's name), which mj doesn't draw");
      return;
    }
    if (!Array.isArray(iv) || !(iv[0] instanceof MObj)) {
      return this.badReturn(this.process === "glance" ? "getGlanceView() returned no view: the app has no glance" : "getInitialView() must return [view] or [view, delegate]", entry);
    }
    this.pushView(iv[0] as MObj, (iv[1] as MObj) ?? null);
    if (this.process === "app") {
      this.armClockEvents();
      const top = this.views[this.views.length - 1]?.view;
      if (top && this.isDataField(top)) {
        if (this.activity.samples?.length) {
          this.startFieldActivity(this.activity.samples);
          this.applyActivityAt(0);
          this.callback("onTimerStart", () => this.invoke(top, "onTimerStart", []));
        }
        this.runDataFieldCompute(top);
      }
    }
  }

  // The SDK's Downloading Content guide has this order.
  private startSyncing(sync: SyncState) {
    const delegate = this.callback("getSyncDelegate", () => this.invoke(this.app!, "getSyncDelegate", []));
    if (this.crash || this.exiting) return;
    if (!(delegate instanceof MObj)) return this.warn("sync", "getSyncDelegate() returned no delegate, so nothing syncs. Return your own Communications.SyncDelegate");
    sync.delegate = delegate;
    sync.needed = this.callback("isSyncNeeded", () => this.invoke(delegate, "isSyncNeeded", [])) === true;
    if (sync.needed) this.callback("onStartSync", () => this.invoke(delegate, "onStartSync", []));
  }

  leaveFor(name: string, hides: boolean) {
    this.leftFor = name;
    this.systemEvent(`the app closes to open ${name}`);
    this.scheduleKind("exit", this.now(), "exit", { hides });
  }

  private serviceArguments(event: ServiceEvent): Value[] {
    if (event.name === "message") return [this.phoneAppMessage(event.json)];
    if (event.name === "goal") return [GOALS[event.goal]];
    if (event.name !== "activity") return [];
    const about = new MDict();
    for (const [key, value] of [["sport", event.sport], ["subSport", event.subSport]] as const) {
      const id = this.vm.idOf(key);
      if (id >= 0) about.put(this.vm.sym(id), value);
    }
    return [about];
  }

  isWatchFace(v: MObj): boolean {
    return v.cls.isSubclassOf(this.vm.nativeClass("Toybox.WatchUi.WatchFace"));
  }

  isDataField(v: MObj): boolean {
    return v.cls.isSubclassOf(this.vm.nativeClass("Toybox.WatchUi.DataField"));
  }

  // Awake, a watch face is redrawn on each second, and asleep on each minute (WatchFace.onEnterSleep's docs).
  private armWatchFaceTick() {
    const tick = ++this.faceTick, everyUs = this.sleeping ? 60_000_000 : 1_000_000;
    const sinceLastUs = (Math.round((this.epochS % 60) * 1e6) + this.clock) % everyUs;
    this.scheduleKind("watchface tick", Math.ceil(this.clock + everyUs - sinceLastUs), "watchface tick", { tick });
  }

  private watchFaceTick(tick: number) {
    if (tick !== this.faceTick || this.exited || this.crash || !this.shown || !this.isWatchFace(this.shown)) return;
    this.requestUpdate(this.sleeping ? "minute tick" : "second tick");
    this.armWatchFaceTick();
  }

  enterSleep() { this.changeSleep(true); }

  exitSleep() { this.changeSleep(false); }

  private changeSleep(sleeping: boolean) {
    const top = this.shown ?? this.views[this.views.length - 1]?.view, name = sleeping ? "onEnterSleep" : "onExitSleep";
    this.sleeping = sleeping;
    if (!top) return;
    this.callback(name, () => this.invoke(top, name, []));
    this.requestUpdate(sleeping ? "sleep" : "wake");
    if (this.isWatchFace(top)) this.armWatchFaceTick();
  }

  private applyActivityAt(tSec: number) {
    const samples = this.activity.samples;
    if (!samples?.length) return;
    while (this.activity.sampleIdx + 1 < samples.length && samples[this.activity.sampleIdx + 1]!.t <= tSec) {
      this.activity.sampleIdx++;
      if (samples[this.activity.sampleIdx]!.lap && this.shown && this.isDataField(this.shown)) {
        this.recordLap();
        this.callback("onTimerLap", () => this.invoke(this.shown!, "onTimerLap", []));
      }
    }
    const s = sampleAt(samples, tSec);
    if (s.speed !== undefined) this.watch.speed = s.speed;
    if (s.distance !== undefined) this.activity.distanceM = s.distance;
    if (s.heartRate !== undefined) this.watch.heartRate = Math.round(s.heartRate);
    if (s.altitude !== undefined) this.watch.altitude = s.altitude;
    if (s.cadence !== undefined) this.activity.cadence = Math.round(s.cadence);
    if (s.power !== undefined) this.activity.power = Math.round(s.power);
    if (s.lat !== undefined && s.lon !== undefined) {
      this.watch.location = [s.lat, s.lon];
      this.watch.gps = true;
    }
  }

  private runDataFieldCompute(view: MObj) {
    const actMod = this.vm.native.get("Toybox.Activity");
    if (!actMod) return;
    const info = this.callback("compute", () => {
      const getInfo = this.vm.member(actMod, this.vm.idOf("getActivityInfo"));
      const ai = getInfo ? this.vm.callValue(getInfo, []) : null;
      return this.invoke(view, "compute", [ai]);
    });
    if (view.cls.isSubclassOf(this.vm.nativeClass("Toybox.WatchUi.SimpleDataField"))) {
      view.nat = { ...(view.nat ?? {}), computed: info };
    }
  }

  private armDataFieldTick() {
    if (this.dfTickArmed || this.exited || this.crash) return;
    this.dfTickArmed = true;
    const nextUs = Math.floor(this.clock / 1e6 + 1) * 1e6;
    this.scheduleKind("datafield tick", nextUs, "datafield tick", {});
  }

  private dataFieldTick() {
    this.dfTickArmed = false;
    if (this.exited || this.crash || !this.shown || !this.isDataField(this.shown)) return;
    this.advanceActivity();
    this.runDataFieldCompute(this.shown);
    this.requestUpdate("datafield tick");
    this.armDataFieldTick();
  }

  advanceActivity(): ActivityState {
    const nowUs = this.now(), dtMs = Math.max(0, nowUs - this.activity.lastTickUs) / 1000;
    this.activity.lastTickUs = nowUs;
    if (this.activity.state === "running") {
      this.activity.timerMs += dtMs;
      this.activity.elapsedMs += dtMs;
      if (this.activity.samples?.length) this.applyActivityAt(this.activity.timerMs / 1000);
      else this.activity.distanceM += this.watch.speed * (dtMs / 1000);
    } else if (this.activity.state === "paused") {
      this.activity.elapsedMs += dtMs;
    }
    return this.activity;
  }

  playActivity(samples: ActivitySample[]) {
    const started = samples.length > 0 && this.shown;
    this.startFieldActivity(samples, !!started);
    if (started) this.callTimer("onTimerStart");
  }

  beginActivity(samples = this.activity.samples) {
    this.activity = { ...defaultActivity(samples), state: "stopped", lastTickUs: this.now() };
  }

  private startFieldActivity(samples: ActivitySample[], start = true) {
    this.endRecording(false);
    this.beginActivity(samples);
    this.fieldRecording();
    if (start) this.changeTimer("start");
  }

  private nowS(): number { return this.epochS + this.now() / 1e6; }

  changeTimer(action: "start" | "pause" | "resume" | "stop" | "reset") {
    if (action === "reset") return this.endRecording(true);
    const act = this.advanceActivity(), running = action === "start" || action === "resume", wasRunning = act.state === "running";
    act.used = true;
    act.state = running ? "running" : action === "pause" ? "paused" : "stopped";
    if (!this.recording || running === wasRunning) return;
    // Time stopped counts as elapsed once the timer starts again (Garmin's simulator, SDK 9.3.0).
    if (running && this.recording.stoppedS !== null) act.elapsedMs += (this.nowS() - this.recording.stoppedS) * 1000;
    timerChanged(this.recording, this.nowS(), running, action === "stop");
    act.startS = this.recording.startS;
    this.events = this.events.filter((e) => e.kind !== "activity record");
    if (running) this.recordActivity();
  }

  private recordActivity() {
    if (!this.recording) return;
    const { distanceM, cadence, power } = this.advanceActivity(), { speed, altitude, heartRate, gps, location } = this.watch;
    addRecord(this.recording, this.nowS(), { distanceM, cadence, power, speed, altitude, heartRate, place: gps ? [...location] : null });
    this.scheduleKind("activity record", this.now() + 1e6, "activity record", {});
  }

  recordLap(): Lap | null {
    const act = this.activity;
    if (!this.recording || (act.state !== "running" && act.timerMs - this.recording.lapFrom.timerMs < 1)) return null;
    return endLap(this.recording, this.nowS(), timesOf(act), act.state === "running", true);
  }

  endRecording(save: boolean) {
    const act = this.advanceActivity(), { recording } = this, atS = this.nowS();
    this.events = this.events.filter((e) => e.kind !== "activity record");
    this.beginActivity();
    this.activity.used = act.used;
    this.recording = null;
    if (!recording) return;
    recording.ended = true;
    if (recording.byWatch) this.fieldRecording().fields = recording.fields;
    if (!save || recording.startS === null) return;
    if (act.state === "running") timerChanged(recording, atS, false, true);
    endLap(recording, atS, timesOf(act), false, false);
    serviceEvent(this, { name: "activity", sport: recording.sport, subSport: recording.subSport });
    const { distanceM, timerMs } = timesOf(act);
    this.watch.activityHistory.push({ sport: recording.sport, distanceM: Math.round(distanceM), durationS: Math.round(timerMs / 1000), startS: Math.floor(recording.startS) });
    const utcOffsetS = zoneOffsetS(this.watch.timezone, atS);
    this.onActivitySaved?.({
      name: activityFileName(recording, utcOffsetS),
      bytes: encodeRecording(recording, { atS, now: timesOf(act), appId: this.prg.entryPoints[0]!.uuid, utcOffsetS }),
    });
  }

  // The activity the watch itself records around a data field.
  fieldRecording(): Recording { return (this.recording ??= { ...newRecording("Activity"), byWatch: true }); }

  activityTimer(action: "start" | "pause" | "resume" | "stop" | "lap" | "reset") {
    if (action === "lap") {
      this.advanceActivity();
      this.recordLap();
    } else {
      const top = this.topView();
      if (top && this.isDataField(top)) this.fieldRecording();
      this.changeTimer(action);
    }
    this.callTimer(`onTimer${action[0]!.toUpperCase()}${action.slice(1)}`);
  }

  private topView(): MObj | undefined { return this.shown ?? this.views[this.views.length - 1]?.view; }

  private callTimer(name: string) {
    const top = this.topView();
    if (!top) return;
    this.callback(name, () => this.invoke(top, name, []));
    if (this.isDataField(top)) this.runDataFieldCompute(top);
    this.requestUpdate("timer");
  }

  // The SDK's api.mir marks what a background process doesn't get (`disableBackground`): Toybox.Timer,
  // Attention, Audio, most of WatchUi's classes. The error a watch raises for one isn't measured; mj
  // gives the one for a member that isn't there.
  private hideMissingApis() {
    for (const name of Object.keys(this.api.scopes["Toybox"] ?? {})) {
      const module = this.vm.native.get(`Toybox.${name}`);
      if (module instanceof MModule) module.notForThisApp = this.barredModule(name);
    }
    for (const [scope, members] of Object.entries(this.api.scopes)) {
      for (const [name, m] of Object.entries(members)) {
        const lacking = this.lackingApis.has(`${scope}.${name}`);
        const tooNew = !!m.minSdk && !apiHas(this.api, scope, name, this.ciq);
        if (!lacking && !tooNew) continue;
        const why = tooNew ? `requires Connect IQ ${m.minSdk} (target is ${this.ciq})` : `the ${this.profile.name} doesn't have it`;
        if (m.kind === "module" || m.kind === "class") {
          const native = this.vm.native.get(`${scope}.${name}`);
          if (native) native.unavailable = why;
          continue;
        }
        const owner = this.vm.native.get(scope);
        const id = this.vm.idOf(name);
        const fn = owner && id >= 0 ? owner.members.get(id) : undefined;
        if (owner && fn !== undefined && fn !== null && typeof fn === "object" && "native" in fn) {
          this.vm.defNative(owner, name, () => {
            throw new VmError("Symbol Not Found Error", `${owner.name}.${name}: ${why}`);
          });
        }
      }
    }
  }

  private hideProtectedApis() {
    for (const [scope, members] of Object.entries(this.api.scopes)) {
      const cls = this.vm.native.get(scope);
      if (!(cls instanceof MClass)) continue;
      for (const [name, m] of Object.entries(members)) {
        const id = m.hidden ? this.vm.idOf(name) : -1;
        if (id >= 0) cls.hidden.set(id, cls);
      }
    }
  }

  private keepOutOfBackground() {
    for (const [scope, members] of Object.entries(this.api.scopes)) {
      for (const [name, m] of Object.entries(members)) {
        if (!m.noBackground) continue;
        const why = "the SDK keeps it out of a background process (disableBackground in api.mir)";
        if (m.kind === "module" || m.kind === "class") {
          const native = this.vm.native.get(`${scope}.${name}`);
          if (native) native.unavailable = why;
          continue;
        }
        const owner = this.vm.native.get(scope);
        const id = this.vm.idOf(name);
        const fn = owner && id >= 0 ? owner.members.get(id) : undefined;
        if (owner && fn !== undefined && fn !== null && typeof fn === "object" && "native" in fn) {
          this.vm.defNative(owner, name, () => {
            throw new VmError("Symbol Not Found Error", `${owner.name}.${name}: ${why}`);
          });
        }
      }
    }
  }

  private badReturn(detail: string, during: string) {
    if (this.crash) return;
    this.crash = { kind: "Invalid Value", detail, stack: [], atMs: this.nowMs(), during };
    this.debug?.crash(this.crash);
  }

  timeS(): number {
    return Math.floor(this.epochS + this.clock / 1e6);
  }

  spawn(as: Exclude<Process, "app"> | "sync", event?: ServiceEvent): Simulator {
    const h = this.prg.header, process = as === "sync" ? "app" : as;
    if (process !== "app" && !(process === "background" ? h.backgroundData : h.glanceData)) {
      throw new Error(`this app has no (:${process}) code: mark its AppBase class and everything the ${process} uses with (:${process})`);
    }
    const child = new Simulator(this.prgBytes, { ...this.opts, child: true, process, event, syncing: as === "sync", system: this.sys, profile: this.profile, storage: undefined, storageFile: undefined, phone: undefined, lte: undefined, wallClock: false, frameTrace: undefined, perfTrace: undefined, profileCode: false, assume: undefined, screenUnseen: false });
    child.storage = this.storage;
    child.watch = this.watch;
    child.storageFile = this.storageFile;
    child.phone = this.phone;
    child.lte = this.lte ? { net: this.lte.net, state: "standby", lastUseUs: 0, onUpdate: null } : null;
    child.epochS = this.epochS;
    child.clock = this.clock;
    child.wallStartMs = this.wallStartMs;
    child.webLog = this.webLog;
    child.onWeb = this.onWeb;
    child.onTransmit = this.onTransmit;
    child.onVibrate = this.onVibrate;
    child.onActivitySaved = this.onActivitySaved;
    child.onPrint = (l) => {
      const line = { ms: l.ms, text: `[${as}] ${l.text}` };
      this.log.push(line);
      this.onPrint?.(line);
      this.debug?.log(line.text);
    };
    return child;
  }

  exitBackground(data: unknown): never {
    this.backgroundExit = { data };
    this.serviceEndedUs = this.now() - this.serviceStartUs;
    return this.exitApp("Background.exit()");
  }

  exitApp(by: string): never {
    this.exiting = true;
    throw new VmError("Exit", by);
  }

  private deliverBackgroundData(p = this.sys.pendingData) {
    if (!p || !this.app) return;
    if (this.sys.pendingData === p) this.sys.pendingData = null;
    this.callback("onBackgroundData", () => this.invoke(this.app!, "onBackgroundData", [jsonToValue(p.data)]));
  }

  afterBackground(storageChanged: boolean, handed: AppSystem["pendingData"]) {
    if (this.exited || !this.app) return;
    if (storageChanged) this.callback("onStorageChanged", () => this.invoke(this.app!, "onStorageChanged", []));
    this.deliverBackgroundData(handed);
  }

  armClockEvents() {
    this.events = this.events.filter((e) => e.kind !== "temporal event" && e.kind !== "bedtime event");
    const next = nextByClock(this);
    if (!next || this.process !== "app" || this.exited) return;
    const { name, atS: at } = next, atUs = Math.max(this.clock, (at - this.epochS) * 1e6);
    if (name === "temporal") this.scheduleKind("temporal event", atUs, "temporal event", { registration: this.sys.registration, at });
    else this.scheduleKind("bedtime event", atUs, "bedtime event", { name });
  }

  systemEvent(text: string) {
    this.sys.onEvent?.({ ms: Math.round(this.nowMs() * 10) / 10, text });
  }

  deliverNotificationMessages() {
    const cb = this.notificationCallback;
    if (cb === null || this.exited) return;
    for (const m of this.sys.messages.splice(0)) this.callback("notification message", () => this.vm.callValue(cb, [this.notificationMessage(m)]));
  }

  private notificationMessage(m: NotificationMessage): MObj {
    const o = this.vm.newObject(this.vm.nativeClass("Toybox.Notifications.NotificationMessage"));
    for (const [k, v] of Object.entries({ type: m.type, action: jsonToValue(m.action), data: jsonToValue(m.data) })) {
      const id = this.vm.idOf(k);
      if (id >= 0) o.f.set(id, v);
    }
    return o;
  }

  private runClosed(untilUs: number) {
    for (;;) {
      const next = nextByClock(this), atUs = next ? (next.atS - this.epochS) * 1e6 : Infinity;
      if (!next || atUs > untilUs) break;
      this.pace(atUs);
      this.clock = Math.max(this.clock, atUs);
      fireByClock(this, next.name);
    }
    this.pace(untilUs);
    this.clock = Math.max(this.clock, untilUs);
  }

  // Call obj.name(args) if the method exists (bytecode or native).
  invoke(obj: Value, name: string, args: Value[]): Value {
    const id = this.vm.idOf(name);
    if (id < 0) return null;
    const m = this.vm.member(obj, id);
    if (m === undefined) return null;
    if (!(m instanceof MMethod)) return null;
    return this.vm.call(m.fn, obj, args);
  }

  hasMethod(obj: Value, name: string): boolean {
    const id = this.vm.idOf(name);
    if (id < 0 || !(obj instanceof MObj)) return false;
    const m = obj.cls.lookup(id);
    return !!m && isFn(m) && !(m as Fn).native;
  }

  // ------------------------------------------------------- view stack
  // The lifecycle as the fenix 9 Pro runs it (MJ Life traces, Nov 2026).
  // pushView / popView / switchToView queue up during a callback and run
  // together after it:
  // - push or switch: the shown view gets onHide now; the new view is marked
  //   to show.
  // - pop: the popped view gets onHide if it was shown, and the view below is
  //   marked to show. Popping a view that was pushed but never shown just
  //   cancels it: push + pop in one callback hides the old view and shows
  //   nothing, and that view stays hidden (no onUpdate) until a transition.
  // - At the end only the marked view is shown: onLayout the first time,
  //   onShow, then two onUpdates. A hidden view never draws.
  // - A view covered before it was ever shown gets its onLayout when it is.
  // - requestUpdate in the onHide, onLayout, onShow or first onUpdate of a transition adds
  //   a third onUpdate.
  // - A transition asked for in onHide, onShow or the first onUpdate runs right after that
  //   onUpdate, one asked for in onLayout after a third. The view it shows gets three too.
  shown: MObj | null = null;
  private pending: { view: MObj; fromPush: boolean } | null = null;
  private queued: ({ kind: "push" | "switch"; view: MObj; delegate: MObj | null; where?: string } | { kind: "pop"; where?: string })[] = [];
  private extraFrames = 0;
  private step: "hide" | "layout" | "show" | "firstUpdate" | null = null; // of the transition under way
  private askedAgain = false;
  private queuedDuring: "layout" | "other" | null = null;
  private afterAnother = false;
  private hiddenByPushPop = false; // the view under a cancelled push stays hidden

  queueTransition(t: Simulator["queued"][number]) {
    if (this.step) {
      this.differs("nestedTransition", `a transition asked for while another was showing its view (${this.vm.where()}): on the watch it runs after the first onUpdate, or the third when asked for in onLayout, and its view gets three; Garmin's simulator waits for two and gives two`);
      if (this.step !== "firstUpdate") this.queuedDuring ??= this.step === "layout" ? "layout" : "other";
      else if (!this.queued.length) this.runAfterAnother();
    } else if (!this.queued.length) this.schedule(this.now(), "views", () => this.runTransitions());
    this.queued.push({ ...t, where: this.vm.where() });
  }

  private runQueuedTransition() {
    if (!this.queuedDuring) return;
    this.queuedDuring = null;
    this.runAfterAnother();
  }

  private runAfterAnother() {
    this.afterAnother = true;
    this.schedule(this.now(), "views", () => this.runTransitions());
  }

  private hideShown() {
    const v = this.shown;
    if (!v) return;
    this.shown = null;
    this.debug?.view("hide", v);
    this.cutTexts.hidden();
    this.callback("onHide", () => this.invoke(v, "onHide", []));
  }

  runTransitions(ops = this.queued.splice(0)) {
    const askedBefore = this.pendingUpdate;
    this.pendingUpdate = false;
    const afterAnother = this.afterAnother;
    this.afterAnother = false;
    this.askedAgain = false;
    this.step = "hide";
    if (this.hiddenByPushPop) {
      this.differs("pushPop", "a transition after pushView + popView: Garmin's simulator hides the view it had shown again first");
      this.hiddenByPushPop = false;
    }
    for (const op of ops) {
      if (op.kind === "push" || op.kind === "switch") {
        this.hideShown();
        if (op.kind === "switch") {
          this.views.pop();
          this.leakCheckDue = true;
        }
        const page = op.view.nat?.viewLoop ? viewLoopPage(this, op.view) : null;
        if (op.view.nat?.viewLoop && !page) continue;
        const entry = page ? { ...page, loop: op.view, loopDelegate: op.delegate } : { view: op.view, delegate: op.delegate };
        this.views.push(entry);
        this.debug?.view(op.kind, entry.view);
        this.pending = { view: entry.view, fromPush: true };
      } else {
        const top = this.views.pop();
        if (!top) continue;
        this.leakCheckDue = true;
        this.debug?.view("pop", top.view);
        if (top.view === this.shown) this.hideShown();
        if (!this.suspended && this.pending?.view === top.view && this.pending.fromPush) {
          this.pending = null;
          this.hiddenByPushPop = true;
          this.differs("pushPop", `pushView then popView in one callback (${op.where ?? "?"}): on the watch the view underneath stays hidden and gets no onUpdate until the next transition; Garmin's simulator shows it again`);
        }
        else {
          const next = this.views[this.views.length - 1];
          this.pending = next ? { view: next.view, fromPush: false } : null;
        }
        if (!this.views.length) {
          this.stopApp();
          return;
        }
      }
    }
    const p = this.suspended ? null : this.pending;
    this.pending = null;
    if (!p) {
      this.step = null;
      this.pendingUpdate ||= askedBefore;
      this.runQueuedTransition();
      return;
    }
    const entry = this.views.findLast((v) => v.view === p.view);
    if (entry && !entry.laidOut) {
      entry.laidOut = true;
      this.step = "layout";
      this.callback("onLayout", () => this.invoke(p.view, "onLayout", [this.screenDc.obj()]));
    }
    this.step = "show";
    this.callback("onShow", () => this.invoke(p.view, "onShow", []));
    this.step = null;
    this.askedAgain = this.pendingUpdate || afterAnother || this.queuedDuring === "layout";
    this.shown = p.view;
    this.debug?.view("show", p.view);
    if (this.isWatchFace(p.view)) this.armWatchFaceTick();
    else if (this.isDataField(p.view)) this.armDataFieldTick();
    this.requestUpdate("view shown");
    this.extraFrames = 1; // the watch draws a newly shown view twice
  }

  // The first view, and input-driven transitions (BACK pops at once).
  pushView(view: MObj, delegate: MObj | null) {
    this.runTransitions([{ kind: "push", view, delegate }]);
    this.extraFrames = 0;
  }

  popView() {
    this.runTransitions([{ kind: "pop" }]);
  }

  // Leaving with BACK on the fenix 9 Pro: onHide, then onStop (MJ Hold, probe build f51d88cf3d).
  stopApp() {
    if (this.exited) return;
    // Garmin's simulator gives the view no onHide after System.exit() or Complications.exitTo().
    if (this.exiting) this.shown = null;
    else this.hideShown();
    this.exiting = false;
    if (this.app) this.callback("onStop", () => this.invoke(this.app!, "onStop", [null]));
    this.keepUnsaved("closed", "in onStop");
    this.exited = true;
    this.saveStorage();
    if (this.process === "app") runDue(this);
  }

  // After a crash the watch went on recording until its user left the crash screen, then saved (MJ System, firmware 8.26).
  // An app that closes by itself with an unsaved activity hasn't been seen on a watch. Garmin's simulator leaves a file that can't be read.
  private keepUnsaved(ended: "closed" | "crashed", where: string) {
    if (!this.recording || this.recording.startS === null || this.recording.byWatch) return;
    this.warn("recording", `the app ${ended} without saving or discarding the activity it was recording, so the watch saves it to its user's history${ended === "crashed" ? ", with the time they took to leave the crash screen" : " (seen after a crash, a guess for an app that closes)"}. Call save() or discard() ${where}`);
    this.endRecording(true);
  }

  finishExit() {
    if (this.exiting && !this.crash) this.stopApp();
  }

  // Opening another app on the fenix 9 Pro keeps this one suspended (MJ Hold,
  // probe build f51d88cf3d): its view gets onHide and no onStop, its timers
  // keep firing but onUpdate doesn't run, and coming back the same instance
  // gets onShow and draws again, with heap and buffers intact.
  suspendApp() {
    this.suspended = true;
    this.coveredAt = this.clock;
    this.hideShown();
  }

  private coveredAt = 0;
  resumeApp() {
    this.suspended = false;
    const { pool, referenceOnly } = this.walk(undefined, []);
    const locked = pool - referenceOnly;
    if (!this.exited && !this.shown && this.clock - this.coveredAt >= LONG_ENOUGH_TO_FREE_US && locked > this.poolCapacity() / 2) {
      this.warn("hazard", `The app kept ${megabytes(locked)} of the ${megabytes(this.poolCapacity())} MB graphics pool while another app covered it. On the fenix 9 Pro a covered app gets onHide, never onStop, and keeps its buffers and timers. Tilewind 3D came back to a black screen, out of graphics memory (firmware 8.26); whether apps share the pool isn't measured. Free big buffers a second or two after onHide and rebuild them in onShow.`);
    }
    const top = this.views[this.views.length - 1];
    if (this.exited || this.shown || !top) return;
    this.pending = { view: top.view, fromPush: false };
    this.runTransitions([]);
  }

  saveStorage() {
    if (!this.storageFile) return;
    const o: Record<string, unknown> = {};
    for (const [k, v] of this.storage) o[k] = valueToJson(v);
    writeFileSync(this.storageFile, JSON.stringify(o, null, 2));
  }

  // As when someone edits a setting in Garmin Connect; undefined puts back the default from properties.xml.
  changeSetting(name: string, value: Value | undefined) {
    if (value === undefined) this.storage.delete(`prop:${name}`);
    else this.storage.set(`prop:${name}`, value);
    this.saveStorage();
    if (this.app && !this.exited && !this.crash) this.callback("onSettingsChanged", () => this.invoke(this.app!, "onSettingsChanged", []));
  }

  readonly cutTexts = new CutTexts();
  visibleScreen(): Screen {
    return { canvas: this.screen, round: this.profile.round, channelBits: this.profile.channelBits, hasPixels: !this.opts.screenUnseen };
  }
  private warnCutTexts() {
    for (const text of this.cutTexts.stuck(this.clock, () => this.visibleScreen())) this.warn("screen", text);
  }

  // The screen keeps nothing between updates on this device (profile screenKept): what onUpdate didn't draw shows black.
  private blackenUndrawn() {
    const { w, h, px } = this.screen;
    const first = px.indexOf(UNDRAWN);
    if (first < 0) return;
    if (this.warnedUndrawn) {
      for (let i = first; i < px.length; i++) if (px[i] === UNDRAWN) px[i] = 0xff000000;
      return;
    }
    let missed = 0, inside = 0;
    if (!this.profile.round) {
      inside = px.length;
      for (let i = first; i < px.length; i++) {
        if (px[i] === UNDRAWN) {
          px[i] = 0xff000000;
          missed++;
        }
      }
    } else if (w === h) {
      const spans = roundSpans(w, h);
      const yStart = (first / w) | 0;
      for (let y = 0; y < yStart; y++) {
        const x0 = spans[y * 2]!, x1 = spans[y * 2 + 1]!;
        if (x1 > x0) inside += x1 - x0;
      }
      for (let y = yStart; y < h; y++) {
        const row = y * w, x0 = spans[y * 2]!, x1 = spans[y * 2 + 1]!;
        for (let i = row, end = row + x0; i < end; i++) if (px[i] === UNDRAWN) px[i] = 0xff000000;
        inside += x1 > x0 ? x1 - x0 : 0;
        for (let i = row + x0, end = row + x1; i < end; i++) {
          if (px[i] === UNDRAWN) {
            px[i] = 0xff000000;
            missed++;
          }
        }
        for (let i = row + x1, end = row + w; i < end; i++) if (px[i] === UNDRAWN) px[i] = 0xff000000;
      }
    } else {
      const r = Math.min(w, h) / 2;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const visible = (x + 0.5 - w / 2) ** 2 + (y + 0.5 - h / 2) ** 2 <= r * r;
          if (visible) inside++;
          if (px[i] === UNDRAWN) {
            px[i] = 0xff000000;
            if (visible) missed++;
          }
        }
    }
    if (missed > 0) {
      this.warnedUndrawn = true;
      this.warn("screen", `onUpdate left ${Math.round((missed / inside) * 100)}% of the screen undrawn (${missed} pixels, frame ${this.frameCount + 1}): the ${this.profile.name} keeps nothing between updates, so those pixels show black. Redraw the whole screen every frame (dc.clear() first).`);
    }
  }
  private warnedUndrawn = false;

  requestUpdate(by: UpdateCause["by"]) {
    if (this.process === "glance" && by === "requestUpdate" && !this.profile.glance?.liveUpdates) {
      this.warn("glance", `WatchUi.requestUpdate in a glance: ${this.profile.name} doesn't update glances live, so its glance is drawn once`);
      return;
    }
    if (this.perfTrace) this.perfTrace.request(this.traceRun, this.now(), by === "requestUpdate" ? { by, where: this.vm.where() } : { by }, this.pendingUpdate);
    this.pendingUpdate = true;
    if (this.step === "firstUpdate" && by === "requestUpdate") this.askedAgain = true;
  }

  renderFrame() {
    this.pendingUpdate = false;
    const request = this.perfTrace?.takeRequest() ?? null;
    const top = this.views[this.views.length - 1];
    if (!top || top.view !== this.shown) {
      if (this.hiddenByPushPop) this.differs("pushPop", "requestUpdate while the view stays hidden after pushView + popView: no onUpdate on the watch, one in Garmin's simulator");
      return;
    }
    if (this.pacer) this.clock = this.pacer.begin(this.clock);
    this.step = this.extraFrames > 0 ? "firstUpdate" : null;
    if (this.step) {
      this.extraFrames--;
      this.requestUpdate("view shown");
      if (this.queuedDuring === "other") this.runQueuedTransition();
    } else if (this.askedAgain) {
      this.askedAgain = false;
      this.requestUpdate("requestUpdate");
    } else this.runQueuedTransition();
    if (this.pacer) this.clock = this.pacer.start(this.clock);
    const t0 = this.clock;
    const h0 = this.vm.opHist.slice();
    this.warnCutTexts();
    this.cutTexts.frameStarts();
    this.moveAnimations();
    this.screenDc.reset();
    this.gpu.begin(this.cost("Gpu.frameStart"));
    const wiped = this.profile.screenKept === false;
    if (wiped) {
      this.screen.px.fill(UNDRAWN);
      this.screen.fullyDrawn = false;
      this.firstUndrawn = { x: 0, y: 0 };
      this.screen.version++;
    }
    this.overdraw?.begin(this.screen);
    if (this.frameTrace?.begin(this.traceRun, t0)) this.vm.callTrace = this.traceCalls;
    // The firmware draws a TextPicker, ActionMenu or Confirmation; the SDK gives them no onUpdate.
    const { textPicker, actionMenu, confirmation } = top.view.nat ?? {};
    const firmwareView = textPicker ? drawTextPicker : actionMenu ? drawActionMenu : confirmation ? drawConfirmation : null;
    try {
      if (firmwareView) firmwareView(this, top.view, this.screenDc.obj());
      else this.callback("onUpdate", () => this.invoke(top.view, "onUpdate", [this.screenDc.obj()]));
    } finally {
      this.step = null;
      this.vm.callTrace = this.assumedCalls;
      this.frameImages.clear();
      this.frameImageBytes = 0;
    }
    this.cutTexts.frameEnds();
    if (!firmwareView) compositeLayers(this, top.view);
    this.overdraw?.finish(this.screen);
    if (wiped && !this.screen.fullyDrawn) this.blackenUndrawn();
    const cb = firmwareView ? { bytecodeUs: 0, native: {} } : this.lastCb!;
    const workUs = this.clock - t0;
    const nativeUs: Record<string, number> = { ...this.firmwareUs, ...cb.native };
    this.firmwareUs = {};
    const base = this.cost("framePresent");
    const gpuUs = this.gpu.end(this.clock);
    if (gpuUs > 0) nativeUs["Gpu.afterUpdate"] = gpuUs;
    const present = presentUs(t0, this.clock, gpuUs, this.profile.costs);
    nativeUs.framePresent = base + present.floorWaitUs;
    this.clock += present.us;
    this.frameCount++;
    const rec: FrameRec = {
      n: this.frameCount,
      startUs: t0,
      end: this.clock,
      us: this.clock - t0,
      bytecodeUs: cb.bytecodeUs,
      nativeUs,
      floorWaitUs: present.floorWaitUs,
      ops: sumDelta(this.vm.opHist, h0),
    };
    this.frames.push(Object.freeze(rec));
    this.perfTrace?.frame(this.traceRun, rec, { workUs, presentUs: base + gpuUs, gpuUs, floorWaitUs: present.floorWaitUs }, this.screen.px, request);
    this.frameTrace?.end(rec, () => this.screenshot());
    if (this.frames.length > 5000) this.frames.splice(0, 1000);
    this.debug?.frame(rec);
    this.onFrame?.(t0, this.clock);
    if (this.pacer && !this.crash) this.clock = this.pacer.drew(t0, this.clock);
  }

  // What natives keep in closures, where a snapshot can't look.
  private kept: object[] = [];
  keep<T extends object>(state: T): T {
    this.kept.push(state);
    return state;
  }

  // holds: the callback or listener run will call, so the leak check knows it is in use. state: anything else that
  // can change and that only run holds, for a snapshot.
  schedule(atUs: number, label: string, run: () => void, holds: Value = null, state?: object): PendingEvent {
    const event: PendingEvent = { at: atUs, seq: this.seq++, run, label, holds, ...(state && { state }) };
    this.events.push(event);
    return event;
  }

  // Work that a saved state can bring back on another page: what it needs is in `state`, not in a closure.
  private eventKinds = new Map<string, (state: never) => void>();
  defineEvent<State extends object>(kind: string, run: (state: State) => void) { this.eventKinds.set(kind, run); }

  scheduleKind(kind: string, atUs: number, label: string, state: object, holds: Value = null) {
    const event = this.schedule(atUs, label, () => {}, holds, state);
    event.kind = kind;
    this.giveRun(event);
  }

  giveRun(event: PendingEvent) {
    const run = this.eventKinds.get(event.kind!)!, state = event.state as never;
    event.run = () => run(state);
  }

  private pace(atUs: number) {
    if (this.wallStartMs === null) return;
    const aheadMs = atUs / 1000 - (performance.now() - this.wallStartMs);
    if (aheadMs > 1) Bun.sleepSync(aheadMs);
  }

  // Advance watch time to `untilUs`, running everything due on the way.
  runUntil(untilUs: number, stop?: () => boolean) {
    const group = this.group;
    if (!group) return this.runSolo(untilUs, stop);
    let t = this.clock;
    do {
      t = Math.min(untilUs, t + LOCKSTEP_US);
      for (const sim of group) sim.runSolo(t, sim === this ? stop : undefined);
      if (stop?.()) return;
    } while (t < untilUs);
  }

  private runSolo(untilUs: number, stop?: () => boolean) {
    if (this.exited && !this.crash && this.process === "app" && !stop?.()) this.runClosed(untilUs);
    let guard = 0;
    while (!this.crash && !this.exited) {
      if (this.exiting) {
        this.finishExit();
        break;
      }
      if (stop?.()) break;
      if (++guard > 5_000_000) throw new Error("event loop guard");
      let next: { at: number; kind: "timer" | "event"; i: number } | null = null, frameWaits = false;
      for (let i = 0; i < this.timers.length; i++) {
        const t = this.timers[i]!;
        if (!next || t.due < next.at || (t.due === next.at && t.seq < this.timers[next.i]!.seq)) next = { at: t.due, kind: "timer", i };
      }
      for (let i = 0; i < this.events.length; i++) {
        const e = this.events[i]!;
        if (!next || e.at < next.at) next = { at: e.at, kind: "event", i };
      }
      if (this.sensor.listener && (!next || this.sensor.listener.next < next.at)) {
        next = { at: this.sensor.listener.next, kind: "event", i: -1 };
      }
      if (this.pacer && this.pendingUpdate && this.shown && this.views.at(-1)?.view === this.shown) {
        const beginUs = this.pacer.nextBeginUs(this.clock);
        if (beginUs !== undefined && next && next.at <= beginUs) frameWaits = true;
        else if (beginUs !== undefined) this.clock = Math.min(beginUs, Math.max(this.clock, untilUs));
      }
      if (this.clock >= untilUs && (!next || next.at > untilUs)) {
        this.pace(this.clock);
        break;
      }
      // Work that is already due (input, timers) runs before a pending
      // screen update, as on the watch; otherwise draw the frame.
      if (this.pendingUpdate && !frameWaits && (!next || next.at > this.clock)) {
        this.pace(this.clock);
        this.ticks++;
        this.renderFrame();
        this.checkMemory();
        continue;
      }
      if (!next || next.at > untilUs) {
        this.pace(untilUs);
        this.clock = Math.max(this.clock, untilUs);
        break;
      }
      this.pace(next.at);
      this.clock = Math.max(this.clock, next.at);
      this.ticks++;
      if (next.kind === "timer") {
        const t = this.timers[next.i]!;
        if (t.repeat) {
          const late = this.clock - t.due;
          if (this.perfTrace && late >= t.periodUs) this.perfTrace.dropped(this.traceRun, this.clock, this.callbackName(t.cb), Math.floor(late / t.periodUs));
          // A late repeating timer skips the ticks it missed.
          t.due += t.periodUs;
          if (t.due <= this.clock) t.due = this.clock + t.periodUs;
          t.seq = this.seq++;
        } else this.timers.splice(next.i, 1);
        this.callback("timer", () => this.vm.callValue(t.cb, []), this.methodName(t.cb));
      } else if (next.i === -1) {
        this.deliverSensorBatch();
      } else {
        const e = this.events.splice(next.i, 1)[0]!;
        e.run();
      }
      this.checkMemory();
    }
    this.warnCutTexts();
  }

  private callbackName(cb: Value): string {
    const fn = this.methodOf(cb)?.fn;
    return fn ? (fn.pc >= 0 ? this.lineKey(fn.pc) : null) ?? fn.name : "timer";
  }

  private methodName(cb: Value): string | undefined {
    const m = this.methodOf(cb), owner = m?.self instanceof MObj ? m.self.cls.name : m?.self instanceof MClass || m?.self instanceof MModule ? m.self.name : null;
    return m && (owner ? `${owner}.${m.fn.name}` : m.fn.name);
  }

  private methodOf(cb: Value): MMethod | undefined {
    const m = cb instanceof MObj && cb.nat?.bound instanceof MMethod ? cb.nat.bound : cb;
    return m instanceof MMethod ? m : undefined;
  }

  touchEnabled = true;
  private timesTouchWentOff = 0;

  switchTouch(on: boolean) {
    if (on && !this.touchEnabled) this.charge("touch.switchOn", this.cost("touch.switchOn"));
    if (!on && this.touchEnabled) this.timesTouchWentOff++;
    this.touchEnabled = on;
  }

  private scheduleTouch(at: number, label: string, run: () => void, state?: object): PendingEvent {
    return this.scheduleInput(at, label, () => {
      if (this.touchEnabled) return run();
      this.warn("touch", "a touch arrived while configureTouchEvents had touch off, so the app never hears it");
    }, state);
  }

  private scheduleInput(at: number, label: string, run: () => void, state?: object): PendingEvent {
    return this.schedule(at, label, () => {
      this.perfTrace?.input(this.traceRun, label, at, this.clock);
      run();
    }, null, state);
  }

  // The watch has no event for this: an app sees it only in phoneConnected.
  setPhone(on: boolean): boolean {
    if (!on && this.phone) {
      [this.parkedPhone, this.phone] = [this.phone, null];
      this.phoneDrops++;
    }
    else if (on && !this.phone) {
      if (!this.parkedPhone) throw new Error("phone on: this run has no phone; start it with --phone or --web");
      [this.phone, this.parkedPhone] = [this.parkedPhone, null];
    }
    return this.phone !== null;
  }

  runFor(ms: number) {
    this.runUntil(this.clock + ms * 1000);
  }

  onArrayAlloc(pc: number) {
    if (!this.cbActive || this.warnedArraySites.has(pc)) return;
    const count = (this.cbArrayAllocations.get(pc) ?? 0) + 1;
    this.cbArrayAllocations.set(pc, count);
    if (count >= RENDER_ARRAY_WARNING_COUNT) this.cbRepeatedArraySite = true;
  }

  // Free app memory as of the last heap walk, less all that was allocated since: never more than there really is.
  private heapRoom = 0;
  private allocSince = 0;
  private warnedLowMemory = false;
  // `replaces` is what goes back to the heap once the new block is filled: both are held at once.
  onAlloc(bytes: number, replaces = 0) {
    this.allocSince += bytes;
    this.heapRoom -= bytes;
    if (this.heapRoom < 0 || this.allocSince >= ALLOC_CHECK_BYTES) {
      this.allocSince = 0;
      const held = this.memoryUsed(), used = held + bytes, limit = this.memoryLimit();
      if (used > limit) throw new VmError("Out Of Memory Error", `${held} of ${limit} bytes used, and this needs ${bytes} more${replaces ? ` while the ${replaces}-byte value it replaces is still held` : ""} (estimated)`);
      this.peakHeap = Math.max(this.peakHeap, used);
      const low = limit * (1 - LOW_MEMORY);
      if (used > low && !this.warnedLowMemory) {
        this.warnedLowMemory = true;
        this.warn("memory", `app memory reached ${Math.ceil(used / 1024)} of ${Math.floor(limit / 1024)} KB at ${this.vm.where()}${replaces >= BIG_COPY_BYTES ? `, where a growing value needs room for its old and new copy (${Math.ceil(bytes / 1024)} KB) at once` : ""}. mj can count a few KB too few, so the watch may stop here with Out Of Memory. Free something first, or keep big tables in smaller pieces.`);
      }
      this.heapRoom = (this.warnedLowMemory ? limit : low) - used;
    }
    this.heapRoom += replaces;
  }
  onNewObject(cls: MClass) {
    this.onAlloc(newObjectBytes(cls));
  }
  private warnRenderAllocations(label: string) {
    if (!this.cbRepeatedArraySite || !Object.keys(this.cbNativeBy).some((name) => /^Dc\.(fill|draw|clear)/.test(name))) return;
    for (const [pc, count] of this.cbArrayAllocations) {
      if (count < RENDER_ARRAY_WARNING_COUNT) continue;
      this.warnedArraySites.add(pc);
      const where = this.lineKey(pc) ?? `pc ${pc}`;
      this.warn("perf", `Array allocation at ${where} ran ${count} times in one drawing callback (${label}). If this is scratch data, reuse an array and its inner coordinate pairs. Pass only active elements to the draw call.`);
    }
  }

  // Callbacks and listeners a native keeps outside the app's own objects.
  nativeHolders: (() => Iterable<Value>)[] = [];
  leakedPool = 0;
  leakedHeap = 0;
  private leaks = new LeakFinder((id) => this.vm.symName(id).replace(PRIVATE_NAME, "$1"));
  private warnedPoolNearlyFull = false;
  private warnedLockedDraw = false;
  private leakedBy = new Map<string, number>();
  leakCheckDue = false;

  private *held(): Generator<Value> {
    for (const [v] of this.roots()) yield v;
    for (const e of this.events) yield e.holds;
    for (const q of this.queued) if (q.kind !== "pop") yield* [q.view, q.delegate];
    for (const v of this.views) yield* [v.loop ?? null, v.loopDelegate ?? null];
    yield* [this.shown, this.pending?.view ?? null, this.launchState];
  }

  // The same in every run of the same inputs, so a recording can name an object by its id.
  objectWithId(id: number): MObj | undefined {
    return objectWithId([...this.held(), ...this.leaks.kept], id);
  }

  isAlive(v: Value): boolean {
    return this.leaks.alive(v, () => this.held(), this.vm.born);
  }

  checkLeaks() {
    this.leakCheckDue = false;
    const kept = this.leaks.kept.size;
    const found = this.leaks.check(this.held(), this.vm.born.splice(0));
    if (this.leaks.kept.size === kept && !found.length) return;
    const all = this.walk(undefined, []);
    this.buffersAtMost = Math.max(this.buffersAtMost, all.pool);
    const without = this.walk(undefined, [], new Set());
    this.leakedHeap = all.heap - without.heap;
    this.leakedPool = all.pool - all.referenceOnly - (without.pool - without.referenceOnly);
    for (const { cycle, objects } of found) {
      const more = this.walk(undefined, [], new Set(objects));
      const heap = more.heap - without.heap, pool = more.pool - more.referenceOnly - (without.pool - without.referenceOnly);
      const before = this.leakedBy.get(cycle) ?? 0;
      const total = before + heap + pool;
      this.leakedBy.set(cycle, total);
      const worthSaying = this.memoryLimit() * LEAK_WORTH_SAYING;
      if (before >= worthSaying || total < worthSaying) continue;
      const lost = `${Math.ceil(heap / 1024)} KB of app memory${pool ? ` and ${Math.ceil(pool / 1024)} KB of graphics memory` : ""}`;
      this.warn("leak", `${cycle}: the app dropped these, but they still refer to each other, so ${lost} can't be freed until the app closes. Monkey C counts references and never collects a circle. Set one of those fields to null before dropping them, or hold one side with weak().`);
    }
  }

  private memEvents = 0;
  private checkMemory() {
    const due = ++this.memEvents % 64 === 0;
    if (due || this.leakCheckDue || this.vm.born.length >= MAX_BORN) this.checkLeaks();
    if (!due) return;
    const limit = this.memoryLimit();
    const used = this.memoryUsed();
    if (used > limit && !this.crash) {
      this.crash = { kind: "Out Of Memory Error", detail: `~${used} bytes used, limit ${limit}`, stack: [], atMs: this.nowMs(), during: "" };
      this.debug?.crash(this.crash);
    }
  }

  // App memory: code + data + everything reachable from the roots of the
  // app, with the sizes in heap.ts.
  memoryUsed(each?: HeapVisitor): number {
    const { code, data } = this.loadedBytes();
    const used = code + data + this.systemHeap() + this.heapWalk(each);
    if (used > this.peakHeap) this.peakHeap = used;
    return used;
  }

  loadedBytes(): { code: number; data: number } {
    return this.vm.scope ?? { code: this.prg.extCodeBase ?? this.prg.code.length, data: this.prg.data.length };
  }

  systemHeap(): number {
    return systemBytes(this.prg.exceptions.length);
  }

  heapWalk(each?: HeapVisitor): number {
    return this.walk(each, []).heap;
  }

  graphicsPoolLive(): number {
    return this.walk(undefined, []).pool + this.frameImageBytes;
  }

  private poolCapacity(): number {
    return this.profile.graphicsPool || Infinity;
  }

  // Charges a new bitmap (not yet reachable) to the graphics pool; false if the bitmaps the app holds leave no room.
  // One it only has a BufferedBitmapReference to doesn't count: MJ Pool made 12 MB of those without an error.
  chargeGraphicsPool(bitmap: MObj, bytes: number): boolean {
    const nat = bitmap.nat as { poolBytes?: number; canvas: object };
    if (this.opts.fullPool?.refuses(() => this.vm.stackTrace())) return false;
    nat.poolBytes = bytes;
    const from = this.vm.where(1);
    this.bufferMadeAt.set(nat.canvas, `${this.vm.where()}${from && ` from ${from}`}`);
    this.buffersAtMost += bytes;
    if (this.buffersAtMost <= this.bufferedPeak && this.changesNoPeakOrLimit(this.buffersAtMost)) {
      this.leakCheckDue = true;
      return true;
    }
    const { pool, locked, held, lockedImages, poolAtMost } = this.walk(undefined, [bitmap]);
    if (locked > this.poolCapacity()) {
      nat.poolBytes = 0;
      this.buffersAtMost -= bytes;
      return false;
    }
    this.decodedImages.shrinkTo(this.poolCapacity() - pool, lockedImages);
    if (pool > this.bufferedPeak) {
      this.bufferedPeak = pool;
      this.peakBuffers.clear();
      for (const [canvas, size] of held) {
        const at = this.bufferMadeAt.get(canvas) ?? "?";
        const sum = this.peakBuffers.get(at) ?? { count: 0, bytes: 0 };
        this.peakBuffers.set(at, { count: sum.count + 1, bytes: sum.bytes + size });
      }
    }
    this.buffersAtMost = poolAtMost();
    this.leakCheckDue = true;
    if (locked >= this.poolCapacity() * LOCKED_POOL_RISK && !this.warnedPoolNearlyFull) {
      this.warnedPoolNearlyFull = true;
      this.warn("hazard", `BufferedBitmaps hold ${megabytes(locked)} of the ${megabytes(this.poolCapacity())} MB graphics pool at ${this.vm.where()}. A real fenix 9 Pro restarted, the watch and not only the app, drawing bitmaps with 85% of it held (once, firmware 7.22). Free buffers before making new ones, or make them smaller.`);
    }
    this.checkPool(pool + this.frameImageBytes);
    return true;
  }

  private changesNoPeakOrLimit(buffers: number): boolean {
    const capacity = this.poolCapacity();
    return buffers + this.frameImageBytes <= this.graphicsPoolPeak && buffers + this.decodedImages.bytes <= capacity && buffers < capacity * LOCKED_POOL_RISK;
  }

  lockedGraphics(): number {
    return this.walk(undefined, []).locked;
  }

  // What the app has locked, if that leaves too little of the pool to decode this image even with every other image evicted.
  lockedAgainst(image: Canvas, bytes: number): number | undefined {
    if (this.decodedImages.has(image) || this.buffersAtMost + this.decodedImages.bytes + bytes <= this.poolCapacity()) return undefined;
    const { locked, poolAtMost } = this.walk(undefined, []);
    this.buffersAtMost = poolAtMost();
    return locked + bytes > this.poolCapacity() ? locked : undefined;
  }

  drawImage(image: Canvas, bytes: number): ReturnType<DecodedImages["draw"]> {
    const state = this.decodedImages.draw(image, bytes);
    if (state !== "cached" && this.decodedImages.bytes + this.buffersAtMost > this.poolCapacity()) {
      const { pool, lockedImages, poolAtMost } = this.walk(undefined, []);
      this.decodedImages.shrinkTo(this.poolCapacity() - pool, lockedImages, image);
      this.buffersAtMost = poolAtMost();
    }
    const nearlyFull = this.poolCapacity() * LOCKED_POOL_RISK;
    if (state !== "cached" && this.buffersAtMost >= nearlyFull && !this.warnedLockedDraw) {
      const { locked } = this.walk(undefined, []);
      this.warnedLockedDraw = locked >= nearlyFull;
      if (this.warnedLockedDraw) this.warn("hazard", `a ${image.w}x${image.h} bitmap drawn at ${this.vm.where()} decodes into a graphics pool where locked BufferedBitmaps hold ${locked} of ${this.poolCapacity()} bytes: a real fenix 9 Pro (firmware 7.22) restarted, the watch and not only the app, when MJ Speed drew three resource bitmaps with 85% of the pool locked. It happened once and nothing between that and an empty pool was tested. Drop buffers (or keep only their BufferedBitmapReference) before drawing a bitmap that isn't decoded yet.`);
    }
    return state;
  }

  chargeImageDraw(image: Canvas, bytes: number, screen: boolean) {
    if (this.frameImages.has(image)) return;
    const workingSet = this.frameImageBytes + bytes;
    if (screen) {
      this.frameImages.add(image);
      this.frameImageBytes = workingSet;
    }
    if (this.buffersAtMost + workingSet > this.graphicsPoolPeak) {
      const { pool, poolAtMost } = this.walk(undefined, []);
      this.checkPool(pool + workingSet);
      this.buffersAtMost = poolAtMost();
    }
  }

  private checkPool(live: number) {
    if (live <= this.graphicsPoolPeak) return;
    this.graphicsPoolPeak = live;
    if (this.profile.graphicsPool && live > this.profile.graphicsPool) this.warn("memory", `graphics pool use ~${live} bytes of live bitmaps exceeds ${this.profile.graphicsPool}`);
  }

  // The first use of any of the app's resource ids sets up every Rez module.
  private *modulesInUse(): Generator<MModule> {
    const modules = [...this.vm.moduleByOffset.values()], isRez = (m: MModule) => /(^|\/)Rez(\/|$)/.test(m.path);
    const rez = modules.some((m) => m.used && isRez(m));
    for (const m of modules) if (m.used || (rez && isRez(m))) yield m;
  }

  private *roots(): Generator<[Value, string]> {
    const vm = this.vm;
    yield [this.app, "app"];
    for (const v of this.views) {
      yield [v.view, "view"];
      yield [v.delegate, "delegate"];
    }
    for (const m of this.modulesInUse()) for (const [k, v] of m.members) if (!isFn(v)) yield [v, `${m.path}.${vm.symName(k)}`];
    for (const c of vm.classByOffset.values()) for (const [k, v] of c.variables()) yield [v, `${c.name}.${vm.symName(k)}`];
    yield [this.service, "service"];
    yield [this.sync?.delegate ?? null, "sync"];
    yield [this.notificationCallback, "notifications"];
    yield [this.recording?.listener ?? null, "the activity timer"];
    for (const t of this.timers) {
      yield [t.obj, "timers"];
      yield [t.cb, "timers"];
    }
    yield [this.sensor.listener?.cb ?? null, "sensor"];
    yield [this.audio.handler, "audio"];
    for (const holder of this.nativeHolders) for (const v of holder()) yield [v, "callbacks"];
    for (const v of vm.nativeSelves) if (!(v instanceof MMethod) || v.made) yield [v, "stack"];
    for (const args of vm.nativeArgs) for (const v of args) yield [v, "stack"];
    for (const fr of vm.frames) {
      for (const v of fr.locals) yield [v, "stack"];
      for (const v of fr.st) if (!(v instanceof MMethod) || v.made) yield [v, "stack"];
    }
  }

  // Breadth first, so a visitor hears of each value under its shortest path.
  private walk(each: HeapVisitor | undefined, extraRoots: MObj[], leaked: Set<object> = this.leaks.kept): { heap: number; pool: number; referenceOnly: number; locked: number; held: Map<object, number>; lockedImages: Map<object, number>; poolAtMost: () => number } {
    const { vm } = this;
    const seen = new Set<object>();
    const held = new Map<object, number>(), referenced = new Map<object, number>(), lockedImages = new Map<object, number>();
    const charge = (n: { canvas?: object; poolBytes?: number } | undefined, by: Map<object, number>) => {
      if (n?.poolBytes && n.canvas) by.set(n.canvas, n.poolBytes);
    };
    const queue: unknown[] = [], holders: string[] = [];
    const push = (v: unknown, holder: string) => {
      if (v === null || v === undefined || typeof v === "number" || typeof v === "boolean") return;
      queue.push(v);
      if (each) holders.push(holder);
    };
    const visit = (v: unknown, holder: string): number => {
      if (typeof v === "string") return ownBytes(v);
      if (typeof v !== "object" || v === null || seen.has(v)) return 0;
      seen.add(v);
      if (Array.isArray(v)) for (const x of v) push(x, holder);
      if (v instanceof MDict) {
        for (const [k, x] of v.entries()) {
          push(k, holder);
          push(x, holder);
        }
      }
      if (v instanceof MObj) {
        const named = each && holder.split(".").length < HOLDER_DEPTH;
        for (const [k, x] of v.f) push(x, named ? `${holder}.${vm.symName(k)}` : holder);
        const n = v.nat;
        charge(n, held);
        if (n?.lockedBytes) lockedImages.set(n.canvas, n.lockedBytes);
        // A BufferedBitmapReference's bitmap: its pixels, not its heap (the reference's own size covers that).
        if (n?.ref instanceof MObj) charge(n.ref.nat, referenced);
        // Resource bitmaps' pixels live in the graphics pool, not the heap.
        if (n?.layout) push(n.layout, holder);
        if (Array.isArray(n?.items)) for (const it of n.items) push(it, holder);
        if (Array.isArray(n?.layers)) for (const layer of n.layers) push(layer, holder);
        return objectBytes(v);
      }
      if (v instanceof MMethod) {
        push(v.self, holder);
        return METHOD_BYTES;
      }
      return ownBytes(v as Value);
    };
    let heap = 0, values = 0, next = 0;
    const visitQueue = () => {
      for (; next < queue.length; next++) {
        const v = queue[next], holder = holders[next] ?? "", bytes = visit(v, holder);
        heap += bytes;
        if (bytes) values++;
        if (each && bytes) each(holder, kindOf(v), bytes, v);
      }
    };
    for (const [v, from] of this.roots()) push(v, from);
    for (const v of extraRoots) push(v, "new");
    visitQueue();
    for (const v of leaked) push(v, LEAKED);
    visitQueue();
    const variables = (holder: string, members: MModule["members"]) => {
      const bytes = variablesBytes(members);
      heap += bytes;
      values++;
      if (each) each(holder, "Variables", bytes, null);
    };
    for (const m of this.modulesInUse()) variables(m.path, m.members);
    for (const c of vm.classByOffset.values()) if (c.staticsUsed && [...c.statics.values()].some((v) => !isFn(v))) variables(c.name, c.statics);
    const table = handleTableBytes(values);
    heap += table;
    if (each && table) each("object table", "Object table", table, null);
    const total = (by: Map<object, number>) => [...by.values()].reduce((sum, b) => sum + b, 0);
    for (const canvas of held.keys()) referenced.delete(canvas);
    const referenceOnly = total(referenced);
    // With what the heap doesn't count, such as a view waiting to be pushed or the object a call is about to use: the app can get those back.
    const poolAtMost = () => {
      for (const v of this.held()) push(v, "");
      for (const m of vm.moduleByOffset.values()) for (const v of m.members.values()) if (!isFn(v)) push(v, "");
      for (const fr of vm.frames) for (const v of fr.st) push(v, "");
      visitQueue();
      return total(new Map([...referenced, ...held]));
    };
    return { heap, pool: total(held) + referenceOnly, referenceOnly, locked: total(held) + total(lockedImages), held, lockedImages, poolAtMost };
  }

  private deliverSensorBatch() {
    const l = this.sensor.listener!, t0 = l.next - l.period;
    l.next += l.period;
    const n = Math.max(1, Math.round(l.rate * l.seconds));
    const xs: Value[] = [], ys: Value[] = [], zs: Value[] = [];
    for (let i = 0; i < n; i++) {
      const a = this.accelAt(t0 + (i * l.period) / n);
      xs.push(a[0]);
      ys.push(a[1]);
      zs.push(a[2]);
    }
    const vm = this.vm;
    this.callback("sensorData", () => {
      const data = vm.newObject(vm.nativeClass("Toybox.Sensor.SensorData"));
      const acc = vm.newObject(vm.nativeClass("Toybox.Sensor.AccelerometerData"));
      vm.setMember(acc, vm.idOf("x"), xs);
      vm.setMember(acc, vm.idOf("y"), ys);
      vm.setMember(acc, vm.idOf("z"), zs);
      for (const name of ["power", "pitch", "roll"]) if (vm.idOf(name) >= 0) vm.setMember(acc, vm.idOf(name), null);
      const stamp = (o: MObj, sensor: MotionSensor, count: number) => {
        if (vm.idOf("timestamp") >= 0) vm.setMember(o, vm.idOf("timestamp"), l.timestamps?.includes(sensor) ? Array.from({ length: count }, (_, i) => Math.round((t0 - l.since + (i * l.period) / count) / 1000)) : null);
      };
      stamp(acc, "accelerometer", n);
      const sampled = (sensor: "gyroscope" | "magnetometer", cls: string, readings: Reading[], rate: number | undefined, value: (x: number) => Value): Value => {
        if (!rate) return null;
        const o = vm.newObject(vm.nativeClass(`Toybox.Sensor.${cls}`)), count = Math.max(1, Math.round(rate * l.seconds));
        const taken = Array.from({ length: count }, (_, i) => readingAt(readings, t0 + (i * l.period) / count));
        ["x", "y", "z"].forEach((axis, i) => vm.setMember(o, vm.idOf(axis), taken.map((xyz) => value(xyz[i]!))));
        stamp(o, sensor, count);
        return o;
      };
      if (vm.idOf("gyroscopeData") >= 0) vm.setMember(data, vm.idOf("gyroscopeData"), sampled("gyroscope", "GyroscopeData", this.sensor.gyro, l.gyroRate, (x) => new MFloat(Math.fround(x))));
      if (vm.idOf("magnetometerData") >= 0) vm.setMember(data, vm.idOf("magnetometerData"), sampled("magnetometer", "MagnetometerData", this.sensor.mag, l.magRate, Math.round));
      if (vm.idOf("heartRateData") >= 0) {
        if (l.heartBeatIntervals) {
          const hrd = vm.newObject(vm.nativeClass("Toybox.Sensor.HeartRateData"));
          let intervals: number[];
          if (this.bleHeartBeatIntervals?.length) {
            intervals = this.bleHeartBeatIntervals.splice(0);
          } else {
            const bpm = Math.max(30, this.watch.heartRate || 70);
            const rr = Math.round(60000 / bpm);
            const count = Math.max(1, Math.round(l.period / 1000 / rr));
            intervals = Array.from({ length: count }, () => rr);
          }
          if (vm.idOf("heartBeatIntervals") >= 0) vm.setMember(hrd, vm.idOf("heartBeatIntervals"), intervals);
          vm.setMember(data, vm.idOf("heartRateData"), hrd);
        } else {
          vm.setMember(data, vm.idOf("heartRateData"), null);
        }
      }
      vm.setMember(data, vm.idOf("accelerometerData"), l.noAccel ? null : acc);
      return vm.callValue(l.cb, [data]);
    });
  }

  setReading(sensor: "gyro" | "mag", xyz: [number, number, number]) {
    const batchFrom = Math.min(this.clock, this.sensor.listener?.next ?? this.clock) - (this.sensor.listener?.period ?? 0), known = this.sensor[sensor];
    this.sensor[sensor] = [...known.slice(Math.max(0, known.findLastIndex((r) => r.atUs <= batchFrom))), { atUs: this.clock, xyz }];
  }

  tiltTo(accel: [number, number, number]) {
    const { moves, listener } = this.sensor, batchFrom = Math.min(this.clock, listener?.next ?? this.clock) - (listener?.period ?? 0);
    this.sensor.moves = [...moves.slice(Math.max(0, moves.findLastIndex((m) => m.atUs <= batchFrom))), { atUs: this.clock, accel }];
    this.sensor.replay = null;
  }

  get heading() {
    const ms = this.clock / 1000;
    return this.sensor.replay?.findLast((s) => s.t <= ms)?.heading ?? this.sensor.heading;
  }

  accelAt(t: number): [number, number, number] {
    const r = this.sensor.replay;
    if (!r || r.length === 0) return (this.sensor.moves.findLast((m) => m.atUs <= t) ?? this.sensor.moves[0]!).accel;
    const ms = t / 1000;
    let lo = 0, hi = r.length - 1;
    if (ms <= r[0]!.t) return [r[0]!.ax, r[0]!.ay, r[0]!.az];
    if (ms >= r[hi]!.t) return [r[hi]!.ax, r[hi]!.ay, r[hi]!.az];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (r[mid]!.t <= ms) lo = mid;
      else hi = mid;
    }
    const a = r[lo]!, b = r[hi]!, f = (ms - a.t) / (b.t - a.t || 1);
    return [Math.round(a.ax + (b.ax - a.ax) * f), Math.round(a.ay + (b.ay - a.ay) * f), Math.round(a.az + (b.az - a.az) * f)];
  }

  topDelegate(): MObj | null {
    return this.views[this.views.length - 1]?.delegate ?? null;
  }

  private dispatch(handlers: [string, Value[]][]): boolean {
    const top = this.views[this.views.length - 1];
    if (isDrawnByFirmware(top?.view)) return false;
    const d = top?.delegate ?? null;
    for (const [name, args] of handlers) {
      if (!d || !this.hasMethod(d, name)) continue;
      const r = this.callback(name, () => this.invoke(d, name, args));
      if (r === true) return true;
    }
    // A ViewLoop's own delegate turns the pages the page's delegate left.
    const ld = top?.loopDelegate;
    if (!ld) return false;
    for (const [name] of handlers) {
      const turn = ({ onNextPage: "onNextView", onPreviousPage: "onPreviousView" } as Record<string, string>)[name];
      if (turn && this.callback(turn, () => this.invoke(ld, turn, [])) === true) return true;
    }
    return false;
  }

  private watchHas(cls: string): boolean {
    return !this.vm.nativeClass(cls).unavailable;
  }

  private event(cls: string, fields: Record<string, Value>): MObj {
    const vm = this.vm;
    const o = vm.newObject(vm.nativeClass(cls));
    o.nat = fields;
    return o;
  }

  // Press and release a button, as the fenix 9 Pro delivers it (MJ Input
  // bench): onKeyPressed on press; on release the behaviour (onSelect,
  // onPreviousPage...) or else onKey, then onKeyReleased. Holding UP ~600 ms
  // fires onMenu while still held, and its release is KEY_MENU with no
  // behaviour. A hold that opens the watch's own shortcut (DOWN, MJ Input;
  // START, firmware 8.26) covers the app: it gets onKeyPressed and onHide, and
  // no release, not even when it comes back.
  pressKey(key: string, holdMs = 100) {
    const at = this.clock;
    this.keyDown(key, true)(at + holdMs * 1000);
  }

  // Press a button and return the function that releases it, for live input whose length isn't known yet.
  // Someone playing in a browser stays in the app: a held button only warns.
  keyDown(key: string, holdOpensShortcut = false): (atUs?: number) => void {
    const code = KEY_CODES[key] ?? Number(key);
    if (Number.isNaN(code)) throw new Error(`unknown key ${key}`);
    if (key in KEY_CODES && !hasButton(this.profile, key)) {
      throw new Error(`${this.profile.id} has no "${key}" button (buttons: ${formatButtons(this.profile.buttons)})`);
    }
    const holdAt = this.clock + KEY_HOLD_US;
    this.scheduleInput(this.clock, `press ${key}`, () => {
      if (this.suspended) return;
      const ev = this.event("Toybox.WatchUi.KeyEvent", { key: code, type: 0 });
      this.dispatch([["onKeyPressed", [ev]]]);
    });
    const menuHoldOn = this.profile.buttons.find((b) => b.id === "menu" && b.hold)?.holdOn ?? "up";
    const keyId = key === "back" ? "esc" : key === "start" ? "enter" : key;
    const holdMenu = keyId === menuHoldOn;
    const known = this.profile.holdShortcuts, opensShortcut = holdOpensShortcut && !holdMenu && (key === "down" || known?.opens[keyId] !== undefined);
    let hold: PendingEvent | undefined;
    if (opensShortcut) {
      hold = this.schedule(holdAt, `hold ${key}`, () => {
        this.warn("hazard", holdWarning(keyId, known));
        this.suspendApp();
      });
    } else if (holdMenu) {
      hold = this.scheduleInput(holdAt, "hold up", () => {
        if (this.suspended) return;
        const top = this.views[this.views.length - 1];
        if (top?.view.nat?.menu) return;
        if (!this.dispatch([["onMenu", []]])) this.dispatch([["onKey", [this.event("Toybox.WatchUi.KeyEvent", { key: 7, type: 0 })]]]);
      });
    } else if (key !== "menu") {
      hold = this.schedule(holdAt, `hold ${key}`, () => this.warn("hazard", holdWarning(keyId, known)));
    }
    return (atUs = this.clock) => {
      const held = hold !== undefined && atUs >= holdAt;
      if (hold && !held) this.events = this.events.filter((e) => e !== hold);
      if (held && opensShortcut) this.schedule(atUs, `leave the ${key} shortcut`, () => this.resumeApp());
      else this.releaseKey(key, code, held && holdMenu, atUs);
    };
  }

  private releaseKey(key: string, code: number, heldMenu: boolean, atUs: number) {
    this.scheduleInput(atUs, `release ${key}`, () => {
      if (this.suspended) return;
      const top = this.views[this.views.length - 1];
      if (heldMenu && top?.view.nat?.menu) return;
      if (top?.view.nat?.menu) {
        this.menuKey(top.view, top.delegate, code);
        return;
      }
      if (top?.view.nat?.picker) {
        pickerKey(this, top, code);
        return;
      }
      if (top?.view.nat?.textPicker) {
        if (code === 5) {
          this.popView();
          if (top.delegate) this.callback("onCancel", () => this.invoke(top.delegate!, "onCancel", []));
        }
        return;
      }
      if (heldMenu) {
        this.dispatch([["onKeyReleased", [this.event("Toybox.WatchUi.KeyEvent", { key: 7, type: 1 })]]]);
        return;
      }
      const isMenu = key === "menu";
      const effCode = isMenu ? 7 : code;
      const ev = this.event("Toybox.WatchUi.KeyEvent", { key: effCode, type: 1 });
      const behavior: Record<number, string> = { 4: "onSelect", 5: "onBack", 13: "onPreviousPage", 8: "onNextPage", 7: "onMenu" };
      const b = behavior[effCode];
      let handled = false;
      if (effCode === 4 && this.hasActionMenuIndicator(top?.view)) handled = this.dispatch([["onActionMenu", []]]);
      if (!handled && b) handled = this.dispatch([[b, []]]);
      if (!handled) handled = this.dispatch([["onKey", [ev]]]);
      this.dispatch([["onKeyReleased", [ev]]]);
      if (!handled && effCode === 5) {
        // Unhandled BACK pops the view (exits from the last one).
        this.popView();
      }
    });
  }

  typeText(text: string) {
    this.scheduleInput(this.clock, `type ${JSON.stringify(text)}`, () => {
      const top = this.views[this.views.length - 1];
      if (!top?.view.nat?.textPicker) {
        this.warn("input", `type ${JSON.stringify(text)}: no TextPicker is on screen, so the text went nowhere`);
        return;
      }
      this.popView();
      const changed = text !== top.view.nat.initial;
      if (top.delegate) this.callback("onTextEntered", () => this.invoke(top.delegate!, "onTextEntered", [newStr(text), changed]));
    });
  }

  private hasActionMenuIndicator(view: MObj | undefined): boolean {
    const ind = view?.nat?.actionMenuIndicator;
    if (ind === null || ind === undefined) return false;
    if (ind instanceof MDict) return ind.get(this.vm.sym(this.vm.idOf("enabled"))) !== false;
    return true;
  }

  // Built-in menus (Menu2, CheckboxMenu, legacy Menu) are drawn and driven by
  // the firmware: UP/DOWN move focus, START selects, BACK leaves.
  private menuKey(menu: MObj, delegate: MObj | null, code: number) {
    const n = menu.nat;
    if (n.confirmation) return confirmationKey(this, { view: menu, delegate }, code);
    const items: MObj[] = n.items;
    if (code === 13 || code === 8) {
      if (items.length) n.focus = (n.focus + (code === 8 ? 1 : -1) + items.length) % items.length;
      this.requestUpdate("menu");
      return;
    }
    if (code === 4) {
      const item = items[n.focus];
      if (!item) return;
      if (item.nat?.toggle) item.nat.enabled = !item.nat.enabled;
      if (item.nat?.checkbox) {
        item.nat.checked = !item.nat.checked;
        item.nat.enabled = item.nat.checked;
      }
      if (item.nat?.custom) item.nat.selected = true;
      this.requestUpdate("menu");
      if (n.legacy) {
        this.popView();
        if (delegate) this.callback("onMenuItem", () => this.invoke(delegate, "onMenuItem", [item.nat.id]));
      } else if (n.actionMenu) {
        this.popView();
        if (delegate) this.callback("onSelect", () => this.invoke(delegate, "onSelect", [item]));
      } else if (delegate) {
        this.callback("onSelect", () => this.invoke(delegate, "onSelect", [item]));
      }
      if (item.nat?.custom) item.nat.selected = false;
      return;
    }
    if (code === 5) {
      if (n.actionMenu) {
        this.popView();
        if (delegate && this.hasMethod(delegate, "onBack")) this.callback("onBack", () => this.invoke(delegate, "onBack", []));
        return;
      }
      if (n.checkboxMenu && delegate && this.hasMethod(delegate, "onDone")) {
        this.callback("onDone", () => this.invoke(delegate, "onDone", []));
        return;
      }
      const handled = delegate && this.hasMethod(delegate, "onBack") ? this.callback("onBack", () => this.invoke(delegate, "onBack", [])) : false;
      if (handled !== true && !(delegate && this.hasMethod(delegate, "onBack"))) this.popView();
    }
  }

  // Text of the focused/visible menu, for agents driving menus.
  menuState() {
    const top = this.views[this.views.length - 1];
    if (!top?.view.nat?.menu) return null;
    const n = top.view.nat;
    return {
      title: n.title == null ? null : this.vm.str(n.title),
      focus: n.focus,
      items: (n.items as MObj[]).map((it) => ({
        label: this.vm.str(it.nat?.label ?? it.nat?.id ?? null),
        sub: it.nat?.sub == null ? null : this.vm.str(it.nat.sub),
        ...(it.nat?.toggle ? { on: !!it.nat.enabled } : {}),
        ...(it.nat?.checkbox ? { checked: !!it.nat.checked } : {}),
      })),
    };
  }

  // A tap on a BehaviorDelegate is onSelect on the fenix 9 Pro: onTap
  // wasn't called, though the delegate had one (MJ Input bench). When
  // onSelect returns false, onTap follows with the tap's position (an app's
  // tap: log on the watch, firmware 6.74, 2026-11-30).
  tap(x: number, y: number) {
    this.scheduleTouch(this.clock, `tap ${x},${y}`, () => {
      const top = this.views[this.views.length - 1];
      if (top && isDrawnByFirmware(top.view)) return this.firmwareTouch(top, x, y).lift();
      const zone = this.land(x, y);
      if (zone) {
        this.setZone(zone, "stateHighlighted");
        this.scheduleTouch(this.clock + TAP_US, `lift ${x},${y}`, () => this.lift(zone, true), zone);
        return;
      }
      if (this.dispatch([["onSelect", []]])) return;
      const ev = this.event("Toybox.WatchUi.ClickEvent", { coords: [x, y], type: 0 });
      this.dispatch([["onTap", [ev]]]);
    });
  }

  // A Selectable hears the finger land and lift, and the touch then sends no
  // onSelect, onTap, onHold or onRelease; its drag events still come. MJ Finger
  // on the fenix 9 Pro and Garmin's simulator agree. On the watch a touch at exactly locX misses
  // (Starwake's log, firmware 7.22). A disabled one swallows
  // the touch, and a Button's :behavior replaces the selected event (Garmin's
  // simulator only).
  private zoneUnder(x: number, y: number): MObj | null {
    const layout = this.shownLayout();
    const inside = (zone: MObj) => {
      const at = (name: string) => toNum(zone.f.get(this.vm.idOf(name)) ?? 0);
      return x > at("locX") && x < at("locX") + at("width") && y >= at("locY") && y < at("locY") + at("height");
    };
    return layout.findLast((d): d is MObj => d instanceof MObj && d.nat?.states !== undefined && inside(d)) ?? null;
  }

  private shownLayout(): Value[] {
    const top = this.views[this.views.length - 1]?.view;
    return top ? layoutOf(this.vm, top) : [];
  }

  private land(x: number, y: number): MObj | null {
    this.chargeTouch();
    return this.zoneUnder(x, y);
  }

  private chargeTouch() {
    const zones = this.shownLayout().filter((d) => d instanceof MObj && d.nat?.states !== undefined).length;
    this.chargeFirmware("touch.tap", this.cost("touch.tap"));
    this.chargeFirmware("touch.zone", this.cost("touch.zone") * zones);
  }

  private setZone(zone: MObj, state: string) {
    if (zone.nat.state === "stateDisabled") return;
    const previous = zone.nat.state;
    zone.nat.state = state;
    this.dispatch([["onSelectable", [this.event("Toybox.WatchUi.SelectableEvent", { zone, previous })]]]);
  }

  private lift(zone: MObj, stayed: boolean) {
    this.chargeTouch();
    const behavior = zone.nat.behavior;
    if (stayed && zone.nat.state !== "stateDisabled") {
      if (behavior instanceof MSym) {
        zone.nat.state = "stateSelected";
        this.dispatch([[behavior.name, []]]);
      } else this.setZone(zone, "stateSelected");
    }
    this.setZone(zone, "stateDefault");
  }

  // A swipe on the fenix 9 Pro (MJ Input bench): onDrag start, a move every
  // ~12 ms, end; then the page behaviour for up/down (onSwipe only if it
  // isn't handled), onSwipe for left and right; then onFlick after a
  // vertical one. An unhandled right swipe neither called onBack nor left
  // the view.
  swipe(dir: SwipeDirection) {
    const [dx, dy] = ({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const)[dir];
    const vertical = dir === "up" || dir === "down";
    const moves = vertical ? 8 : 4;
    const t0 = this.clock;
    for (let i = 0; i <= moves + 1; i++) {
      const type = i === 0 ? 0 : i === moves + 1 ? 2 : 1;
      const x = this.profile.width / 2 - dx * SCRIPT_SWIPE_PX / 2 + dx * 15 * i, y = this.profile.height / 2 - dy * SCRIPT_SWIPE_PX / 2 + dy * 15 * i;
      this.scheduleTouch(t0 + i * 12_000, `swipe ${dir} drag`, () => this.dragEvent(x, y, type));
    }
    this.swiped(dir, t0 + (moves + 1) * 12_000 + 1000);
  }

  // Whether a finger landing now is heard, asked again as it moves and lifts: one that touch went off under, or was off for, stays unheard.
  private hearsFinger(): () => boolean {
    const landedAfterOffs = this.touchEnabled ? this.timesTouchWentOff : -1;
    return () => landedAfterOffs === this.timesTouchWentOff;
  }

  private swiped(dir: SwipeDirection, atUs: number) {
    const code = { up: 0, right: 1, down: 2, left: 3 }[dir];
    const vertical = dir === "up" || dir === "down";
    this.scheduleTouch(atUs, `swipe ${dir}`, () => {
      const top = this.views[this.views.length - 1];
      if (top && isDrawnByFirmware(top.view)) {
        if (!vertical) return;
        const finger = this.firmwareTouch(top, this.profile.width / 2, this.profile.height / 2);
        finger.move(this.profile.width / 2, this.profile.height / 2 + (dir === "up" ? -SCRIPT_SWIPE_PX : SCRIPT_SWIPE_PX));
        return finger.lift();
      }
      const ev = this.event("Toybox.WatchUi.SwipeEvent", { direction: code });
      const b = { up: "onNextPage", down: "onPreviousPage", right: "", left: "" }[dir];
      let handled = dir === "left" && this.hasActionMenuIndicator(this.views[this.views.length - 1]?.view) ? this.dispatch([["onActionMenu", []]]) : false;
      if (!handled && b) handled = this.dispatch([[b, []]]);
      if (!handled) this.dispatch([["onSwipe", [ev]]]);
      if (vertical && this.watchHas("Toybox.WatchUi.FlickEvent")) this.dispatch([["onFlick", [this.event("Toybox.WatchUi.FlickEvent", { direction: code })]]]);
    });
  }

  // A finger followed as it moves, for live input. The distances and times that tell a tap, a hold, a drag and a swipe
  // apart are guesses: MJ Touch settled which events each one sends, not where the limits are (WATCH-PERF.md).
  touchDown(x: number, y: number): Finger {
    const top = this.views[this.views.length - 1];
    if (top && isDrawnByFirmware(top.view)) return this.firmwareTouch(top, x, y);
    const landed = { x, y, us: this.clock };
    const path = [landed];
    const heard = this.hearsFinger();
    const finger = { phase: "still" as "still" | "held" | "dragging" | "lifted", at: landed, sent: landed, path, nextMoveUs: 0, zone: null as MObj | null, moveDue: false };
    const touch = (label: string, atUs: number, run: () => void) => this.scheduleTouch(atUs, label, () => {
      if (heard()) run();
    }, finger);
    const click = (handler: string, type: number) => this.dispatch([[handler, [this.event("Toybox.WatchUi.ClickEvent", { coords: [finger.at.x, finger.at.y], type })]]]);
    touch(`land ${x},${y}`, this.clock, () => {
      finger.zone = this.land(x, y);
      if (finger.zone) this.setZone(finger.zone, "stateHighlighted");
    });
    touch("touch hold", this.clock + TOUCH_HOLD_US, () => {
      if (finger.phase !== "still") return;
      finger.phase = "held";
      if (!finger.zone) click("onHold", 1);
    });
    const sendMove = () => {
      finger.moveDue = false;
      if (finger.phase !== "dragging" || (finger.at.x === finger.sent.x && finger.at.y === finger.sent.y)) return;
      finger.sent = finger.at;
      finger.nextMoveUs = this.clock + this.cost("drag.moveInterval");
      this.dragEvent(finger.at.x, finger.at.y, 1);
    };
    return {
      state: finger,
      move: (toX, toY) => {
        if (finger.phase === "lifted") return;
        finger.at = { x: toX, y: toY, us: this.clock };
        path.push(finger.at);
        if (finger.phase !== "dragging") {
          if (Math.hypot(toX - x, toY - y) < DRAG_SLOP_PX) return;
          finger.phase = "dragging";
          touch("drag 0", this.clock, () => this.dragEvent(x, y, 0));
        }
        if (finger.moveDue) return;
        finger.moveDue = true;
        touch("drag 1", Math.max(this.clock, finger.nextMoveUs), sendMove);
      },
      lift: () => {
        const was = finger.phase;
        finger.phase = "lifted";
        touch(`lift ${finger.at.x},${finger.at.y}`, this.clock, () => {
          if (was === "dragging") this.dragEvent(finger.at.x, finger.at.y, 2);
          if (finger.zone) this.lift(finger.zone, Math.hypot(finger.at.x - x, finger.at.y - y) <= ZONE_SLIP_PX);
          else if (was === "held") click("onRelease", 2);
          else if (was === "still" && !this.dispatch([["onSelect", []]])) click("onTap", 0);
        });
        if (was !== "dragging" || !heard()) return;
        const from = path.find((p) => p.us >= this.clock - SWIPE_WINDOW_US) ?? finger.at;
        const dx = finger.at.x - from.x, dy = finger.at.y - from.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
        this.swiped(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up", this.clock);
      },
    };
  }

  // Menus and pickers scroll by swiping, and a tap picks the row under the finger.
  private firmwareTouch(top: { view: MObj; delegate: MObj | null }, x: number, y: number): Finger {
    const { menu, confirmation, picker, items, focus, itemHeight } = top.view.nat as { menu?: boolean; confirmation?: boolean; picker?: unknown; items: MObj[]; focus: number; itemHeight?: number };
    const key = (code: number) => (menu ? this.menuKey(top.view, top.delegate, code) : pickerKey(this, top, code));
    const finger = { toY: y }, heard = this.hearsFinger();
    return {
      state: finger,
      move: (_x, movedY) => {
        finger.toY = movedY;
      },
      lift: () => {
        this.scheduleTouch(this.clock, `touch ${picker ? "picker" : "menu"}`, () => {
          if (!heard() || top !== this.views[this.views.length - 1]) return;
          const height = this.profile.height, rowHeight = itemHeight ?? height / 5;
          const swiped = Math.abs(finger.toY - y) >= DRAG_SLOP_PX;
          if (confirmation) return swiped ? undefined : confirmationTap(this, top.delegate, x, y);
          if (swiped) {
            const rows = Math.max(1, Math.round(Math.abs(finger.toY - y) / rowHeight));
            for (let i = 0; i < rows; i++) key(finger.toY < y ? KEY_CODES.down! : KEY_CODES.up!);
            return;
          }
          const row = Math.round((y - height / 2) / rowHeight);
          if (menu && !items[focus + row]) return;
          if (menu) top.view.nat.focus = focus + row;
          key(menu || row === 0 ? KEY_CODES.enter! : row < 0 ? KEY_CODES.up! : KEY_CODES.down!);
        }, finger);
      },
    };
  }

  dragPath(points: [number, number][], ms = 300) {
    const t0 = this.clock, totalUs = ms * 1000, legs = points.length - 1, legUs = totalUs / legs;
    const legAt = (t: number) => Math.min(Math.floor(t / legUs + 1e-6), legs - 1);
    const still = (leg: number) => points[leg]![0] === points[leg + 1]![0] && points[leg]![1] === points[leg + 1]![1];
    const moveUs = this.cost("drag.moveInterval"), stillUs = this.cost("drag.stillInterval");
    const times: number[] = [];
    for (let t = 0; t < totalUs; ) {
      times.push(t);
      let leg = legAt(t);
      if (!still(leg)) {
        t += moveUs;
        continue;
      }
      while (leg + 1 < legs && still(leg + 1)) leg++;
      t = Math.min(t + stillUs, (leg + 1) * legUs);
    }
    times.push(totalUs);
    let zone: MObj | null = null;
    let landedAfterOffs = -1;
    times.forEach((t, i) => {
      const leg = legAt(t), f = (t - leg * legUs) / legUs;
      const [ax, ay] = points[leg]!, [bx, by] = points[leg + 1]!;
      const x = Math.round(ax + (bx - ax) * f), y = Math.round(ay + (by - ay) * f);
      const type = i === 0 ? 0 : i === times.length - 1 ? 2 : 1;
      this.scheduleTouch(t0 + t, `drag ${type}`, () => {
        if (type === 0) landedAfterOffs = this.timesTouchWentOff;
        if (landedAfterOffs !== this.timesTouchWentOff) return;
        if (type === 0 && (zone = this.land(x, y))) this.setZone(zone, "stateHighlighted");
        this.dragEvent(x, y, type);
        if (zone && type === 2) this.lift(zone, Math.hypot(x - points[0]![0], y - points[0]![1]) <= ZONE_SLIP_PX);
      });
    });
  }

  // The firmware's time per drag event is spent whatever the app does with
  // the event (MJ Drag on the fenix 9 Pro, drag.event); perf shows it with
  // the next frame.
  private dragEvent(x: number, y: number, type: number) {
    this.chargeFirmware("drag.event", this.cost("drag.event"));
    if (this.watchHas("Toybox.WatchUi.DragEvent")) this.dispatch([["onDrag", [this.event("Toybox.WatchUi.DragEvent", { coords: [x, y], type })]]]);
  }

  private chargeFirmware(name: string, us: number) {
    this.clock = this.pacer ? this.pacer.afterWork(this.clock, this.clock + us) : this.clock + us;
    this.firmwareUs[name] = (this.firmwareUs[name] ?? 0) + us;
  }

  addTimer(t: Omit<TimerRec, "seq">): boolean {
    this.timers.push({ ...t, seq: this.seq++ });
    return true;
  }

  // blackenUndrawn still needs the pixels, until it has warned or this frame has drawn every one you can see.
  get skipsScreenDraws(): boolean {
    if (!this.opts.screenUnseen || this.overdraw) return false;
    return this.profile.screenKept !== false || this.warnedUndrawn || this.screen.fullyDrawn || (this.screen.fullyDrawn = this.everyVisiblePixelDrawn());
  }

  private firstUndrawn = { x: 0, y: 0 };
  private everyVisiblePixelDrawn(): boolean {
    const { w, h, px } = this.screen, at = this.firstUndrawn;
    const spans = this.profile.round && w === h ? roundSpans(w, h) : undefined;
    for (; at.y < h; at.y++, at.x = 0) {
      const row = at.y * w, end = spans ? spans[at.y * 2 + 1]! : w;
      for (at.x = Math.max(at.x, spans ? spans[at.y * 2]! : 0); at.x < end; at.x++) if (px[row + at.x] === UNDRAWN) return false;
    }
    return true;
  }

  screenshot(): Canvas {
    if (this.opts.screenUnseen) throw new Error("this run doesn't draw the screen, so there is no picture of it (mj verify): use mj run");
    return this.screen.quantisedMasked(this.profile.channelBits, this.profile.round && this.process !== "glance");
  }

  perf(lastFrames = 60) {
    const fr = this.frames.slice(-lastFrames);
    const intervals: number[] = [];
    for (let i = 1; i < fr.length; i++) intervals.push(fr[i]!.startUs - fr[i - 1]!.startUs);
    const meanInterval = intervals.length ? intervals.reduce((a, b) => a + b, 0) / intervals.length : 0;
    const native: Record<string, number> = {};
    let bc = 0, ops = 0;
    for (const f of fr) {
      bc += f.bytecodeUs;
      ops += f.ops;
      for (const [k, v] of Object.entries(f.nativeUs)) native[k] = (native[k] ?? 0) + v;
    }
    const n = fr.length || 1;
    const breakdown: Record<string, number> = { bytecode: round2(bc / n / 1000) };
    for (const [k, v] of Object.entries(native).sort((a, b) => b[1] - a[1])) breakdown[k] = round2(v / n / 1000);
    // Share of predicted frame time that rests on unmeasured (estimated)
    // costs: all of it when the costs were measured on another watch.
    let tot = bc / n / 1000, est = costMeasured(this.profile, "bytecode") ? 0 : tot;
    for (const [k, v] of Object.entries(native)) {
      const ms = v / n / 1000;
      tot += ms;
      if (!costMeasured(this.profile, k) && !k.startsWith(ASSUMED_PREFIX)) est += ms;
    }
    return {
      ...(this.assumed ? { assumed: this.assumptions() } : {}),
      frames: fr.length,
      estimatedShare: tot ? Math.round((est / tot) * 100) / 100 : 0,
      device: this.profile.id,
      costsFrom: this.profile.costsFrom,
      measuredOn: this.profile.measuredOn,
      fps: meanInterval ? round2(1e6 / meanInterval) : 0,
      frameMs: frameTimesMs(fr.map((f) => f.us)),
      opsPerFrame: Math.round(ops / n),
      msPerFrame: breakdown,
      watchdog: { limit: this.vm.watchdogOpsPerCallback, worstFrameOps: Math.max(0, ...fr.map((f) => f.ops)) },
      memory: { usedApprox: this.memoryUsed(), limit: this.memoryLimit(), leaked: this.leakedHeap },
      graphicsPool: { peak: this.graphicsPoolPeak, limit: this.profile.graphicsPool, leaked: this.leakedPool, buffers: this.buffersAtPeak() },
    };
  }

  buffersAtPeak(): { bytes: number; by: { at: string; count: number; bytes: number }[] } {
    return { bytes: this.bufferedPeak, by: [...this.peakBuffers].map(([at, b]) => ({ at, ...b })).sort((a, b) => b.bytes - a.bytes) };
  }

  hotspots(top = 12) {
    const nat = [...this.profNative.entries()].sort((a, b) => b[1].us - a[1].us).slice(0, top);
    const lines = this.vm.codeProfile ? codeRows(this.prg, this.vm.codeProfile, "line", 1000).slice(0, top) : [];
    return {
      nativeApis: nat.map(([k, v]) => ({ api: k, calls: v.calls, totalMs: round2(v.us / 1000), avgMs: round2(v.us / v.calls / 1000) })),
      lines: lines.map(({ key, bytecodeMs, nativeMs, totalMs }) => ({
        at: key, bytecodeMs: round2(bytecodeMs), nativeMs: round2(nativeMs), totalMs: round2(totalMs),
      })),
    };
  }
}

function round2(x: number) {
  return Math.round(x * 100) / 100;
}

const PRIM_OWNERS = new Set(["Number", "Long", "Float", "Double", "Char", "Boolean"]);
export function isPrimNative(fn: Fn): boolean {
  return !!fn.owner && PRIM_OWNERS.has(fn.owner.name.split(".").pop()!);
}

const SIZED_BY_RESULT = new Set(["ByteArray.slice"]);
const SIZED_BY_ARGUMENT = new Set(["String.join"]);
const HOLDS_NO_ITEMS = -1;
const itemsHeld = (v: Value) => (typeof v === "string" || v instanceof String || v instanceof Uint8Array || Array.isArray(v) ? v.length : v instanceof MDict ? v.size : HOLDS_NO_ITEMS);
function itemsWorked(call: string, held: number, args: Value[], result: Value): number {
  if (held !== HOLDS_NO_ITEMS && !SIZED_BY_RESULT.has(call) && !SIZED_BY_ARGUMENT.has(call)) return held;
  const given = SIZED_BY_RESULT.has(call) ? HOLDS_NO_ITEMS : args.reduce<number>((most, v) => Math.max(most, itemsHeld(v)), HOLDS_NO_ITEMS);
  return Math.max(0, given === HOLDS_NO_ITEMS ? itemsHeld(result) : given);
}

function isDrawnByFirmware(view: MObj | undefined): boolean {
  return !!(view?.nat?.menu || view?.nat?.picker);
}

function sumDelta(a: Float64Array, b: Float64Array) {
  let s = 0;
  for (let i = 0; i < OP_COUNT; i++) s += a[i]! - b[i]!;
  return s;
}

// Storage values <-> JSON (keeps type tags so Floats stay Floats).
import { f32, MDict, MDouble, MFloat, MLong, MChar } from "../vm/values.ts";
export function valueToJson(v: Value): unknown {
  if (v === null || typeof v === "number" || typeof v === "boolean" || typeof v === "string") return v;
  if (v instanceof String) return v.valueOf();
  if (v instanceof MFloat) return { $f: v.v };
  if (v instanceof MDouble) return { $d: v.v };
  if (v instanceof MLong) return { $l: v.v.toString() };
  if (v instanceof MChar) return { $c: v.c };
  if (v instanceof Uint8Array) return { $b: Buffer.from(v).toString("base64") };
  if (Array.isArray(v)) return v.map(valueToJson);
  if (v instanceof MDict) {
    const entries = v.entries();
    if (entries.every(([k]) => isPlainKey(k))) return Object.fromEntries(entries.map(([k, x]) => [String(k), valueToJson(x)]));
    return { $dict: entries.map(([k, x]) => [valueToJson(k), valueToJson(x)]) };
  }
  if (v instanceof StoredObject) {
    if (!v.image) return { $object: v.className, nat: v.nat };
    const { canvas, ...how } = v.image;
    return { $object: v.className, nat: v.nat, image: { ...how, w: canvas.w, h: canvas.h, hasAlpha: canvas.hasAlpha, argb: Buffer.from(zlibSync(new Uint8Array(canvas.px.buffer, canvas.px.byteOffset, canvas.px.byteLength))).toString("base64") } };
  }
  return null;
}
function isPlainKey(k: Value): boolean {
  const s = typeof k === "string" ? k : k instanceof String ? k.valueOf() : null;
  return s !== null && !s.startsWith("$") && !/^\d+$/.test(s);
}
export function jsonToValue(j: unknown): Value {
  if (j === null || typeof j === "number" || typeof j === "boolean" || typeof j === "string") {
    if (typeof j === "number" && !Number.isInteger(j)) return new MFloat(j);
    return j as Value;
  }
  if (Array.isArray(j)) return j.map(jsonToValue);
  const o = j as Record<string, any>;
  if ("$f" in o) return new MFloat(o.$f);
  if ("$d" in o) return new MDouble(o.$d);
  if ("$l" in o) return new MLong(BigInt(o.$l));
  if ("$c" in o) return new MChar(o.$c);
  if ("$b" in o) return newBytes(Buffer.from(o.$b, "base64"));
  if ("$object" in o) {
    if (!o.image) return new StoredObject(o.$object, o.nat);
    const { w, h, hasAlpha, argb, ...how } = o.image;
    const canvas = new Canvas(w, h, hasAlpha);
    canvas.px.set(new Uint32Array(unzlibSync(Buffer.from(argb, "base64")).slice().buffer));
    return new StoredObject(o.$object, o.nat, { ...how, canvas });
  }
  const d = new MDict();
  if ("$dict" in o) for (const [k, v] of o.$dict) d.put(jsonToValue(k), jsonToValue(v));
  else for (const [k, v] of Object.entries(o)) d.put(k, jsonToValue(v));
  return d;
}

const kindOf = (v: unknown) => isStr(v) ? "String" : Array.isArray(v) ? "Array" : v instanceof Uint8Array ? "ByteArray" : v instanceof MDict ? "Dictionary" : v instanceof MObj ? v.cls.name : v instanceof MMethod ? "Method" : v instanceof MLong ? "Long" : "Double";

