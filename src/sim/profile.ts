// Device profile: screen, limits and the cost table that turns work into
// watch time. Hardware facts come from the SDK's device folder; costs come
// from profiles/<device>.json, which `mj lab read` / `mj probe read` write
// from runs on that watch. A device without one borrows MEASURED_DEVICE's
// costs and says so (Profile.costsFrom, Profile.gaps).

import { holdShortcutsOf, type HoldShortcuts } from "./hold-shortcuts.ts";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { cmpVersion } from "../api/apimir.ts";
import { applyBoost, parseBoost, type Boost } from "./boost.ts";
import type { FontSpec } from "../gfx/font.ts";
import type { Packing } from "./resources.ts";

// A fork may change DEFAULT_DEVICE, but not whose costs others borrow.
export const MEASURED_DEVICE = "fenix9pro51mm";
export const DEFAULT_DEVICE: string = MEASURED_DEVICE;

// The fenix 9 Pro keeps the current .TXT and one rotated .BAK.
export const WATCH_LOG_FILE_KB = 64;
export const WATCH_LOG_KB = 2 * WATCH_LOG_FILE_KB;
// The fenix 7X (firmware 22.06) rotates at 5 KB, so no other watch is trusted with a long log until it is measured.
export const keepsLongLogs = (device: string) => device === MEASURED_DEVICE;

export interface Cost {
  us: number;
  perVertex?: number;
  perPixel?: number; // per destination pixel touched
  maxPixels?: number; // perPixel stops growing past this many pixels
  curve?: [number, number][]; // µs by pixels, piecewise linear from (0, 0), flat past the last point; instead of perPixel
  perRow?: number;
  perChar?: number;
  perSpace?: number;
  perMissingChar?: number;
  perGlyphPixel?: number;
  perTextureCopy?: number;
  perByte?: number;
  perItem?: number;
  perItemSquared?: number;
  timedToItems?: number;
  perList?: number; // how many of these fill one of the GPU's command lists
  playingFactor?: number;
  source: "watch" | "estimate" | "sdk";
  olderFirmware?: string;
  note?: string;
}

export function formatCost(name: string, c: Cost): string {
  const extra = [c.perVertex ? `+${c.perVertex}/vertex` : "", c.perChar ? `+${c.perChar}/char` : "", c.perSpace ? `+${c.perSpace}/space` : "", c.perMissingChar ? `+${c.perMissingChar}/missing char` : "", c.perGlyphPixel ? `+${c.perGlyphPixel}/glyph px` : "", c.perTextureCopy ? `+${c.perTextureCopy}/texture copy` : "", c.perPixel ? `+${c.perPixel}/px` : "", c.perRow ? `+${c.perRow}/row` : "", c.perByte ? `+${c.perByte}/byte` : "", c.perItem ? `+${c.perItem}/item` : "", c.perItemSquared ? `+${c.perItemSquared}/item²` : "", c.perList ? `${c.perList} a list` : ""].filter(Boolean).join(" ");
  return `${name.padEnd(30)} ${String(c.us).padStart(7)} ${extra.padEnd(14)} ${c.source.padEnd(8)} ${c.olderFirmware ? `[firmware ${c.olderFirmware}] ` : ""}${c.note ?? ""}`;
}

export const DECODE_COST: Record<Packing, string> = {
  raw: "Resource.decode",
  zip: "Resource.decodeZip",
  pal: "Resource.decodePalette",
  png: "Resource.decodePng",
  jpg: "Resource.decodeJpeg",
  yuv: "Resource.decodeYuv",
};

export function curveAt(curve: [number, number][], x: number): number {
  let px0 = 0, us0 = 0;
  for (const [px, us] of curve) {
    if (x <= px) return us0 + ((us - us0) * (x - px0)) / Math.max(1, px - px0);
    px0 = px;
    us0 = us;
  }
  return us0;
}

function mergeCost(estimate: Cost | undefined, measured: Cost): Cost {
  return measured.source === "watch" ? measured : { ...(estimate ?? {}), ...measured };
}

export function keptFromFirmware(costs: Record<string, Cost>, firmware: string): Record<string, Cost> {
  return Object.fromEntries(Object.entries(costs).map(([key, c]) => [key, { ...c, olderFirmware: c.olderFirmware ?? firmware }]));
}

const GPU_TIME = ["Gpu.afterUpdate", "Gpu.wait"];

export const costBehind = <C extends { source: string }>(costs: Record<string, C>, key: string): C | undefined => costs[GPU_TIME.includes(key) ? "Gpu.frameStart" : key];

export function costMeasured(p: Profile, key: string): boolean {
  return p.costsFrom === p.id && costBehind(p.costs, key)?.source === "watch";
}

export interface CostSizes { vertices?: number; pixels?: number; rows?: number; chars?: number; spaces?: number; missingChars?: number; glyphPixels?: number; textureCopies?: number; bytes?: number; items?: number }

export function costOf(c: Cost, extra?: CostSizes): number {
  if (!extra) return c.curve ? c.us + curveAt(c.curve, 0) : c.us;
  let total = c.us;
  const px = extra.pixels ?? 0;
  if (c.curve) total += curveAt(c.curve, px);
  else if (c.perPixel && px) total += c.perPixel * (c.maxPixels !== undefined && px > c.maxPixels ? c.maxPixels : px);
  if (c.perVertex && extra.vertices) total += c.perVertex * extra.vertices;
  if (c.perRow && extra.rows) total += c.perRow * extra.rows;
  if (c.perChar && extra.chars) total += c.perChar * extra.chars;
  if (c.perSpace && extra.spaces) total += c.perSpace * extra.spaces;
  if (c.perMissingChar && extra.missingChars) total += c.perMissingChar * extra.missingChars;
  if (c.perGlyphPixel && extra.glyphPixels) total += c.perGlyphPixel * extra.glyphPixels;
  if (c.perTextureCopy && extra.textureCopies) total += c.perTextureCopy * extra.textureCopies;
  if (c.perByte && extra.bytes) total += c.perByte * extra.bytes;
  if (c.perItem && extra.items) total += c.perItem * extra.items;
  if (c.perItemSquared && extra.items) total += c.perItemSquared * extra.items ** 2;
  return total;
}

// Every number says where it came from. "watch" = measured on the user's
// fenix 9 Pro 51mm (Rift Runner and Sprite Lab benchmark logs, Nov 2026).
// "estimate" = a guess, to be replaced by `mj probe` results.
export const COSTS: Record<string, Cost> = {
  bytecode: { us: 1.4, source: "estimate", note: "per simple opcode, weighted by kind (OP_WEIGHT_BY_NAME); cross-checked against Rift Runner projection stage (7.7 ms on the watch)" },
  "Dc.fillPolygon": { us: 180, perVertex: 60, source: "watch", note: "0.18 ms + 0.06 ms per corner, whatever the size" },
  "Dc.fillRectangle": { us: 120, source: "watch", note: "small rectangle 0.12 ms" },
  "Dc.drawRectangle": { us: 150, source: "estimate" },
  "Dc.fillCircle": { us: 250, source: "estimate" },
  "Dc.drawCircle": { us: 250, source: "estimate" },
  "Dc.fillEllipse": { us: 250, source: "estimate" },
  "Dc.drawEllipse": { us: 250, source: "estimate" },
  "Dc.fillRoundedRectangle": { us: 250, source: "estimate" },
  "Dc.drawRoundedRectangle": { us: 250, source: "estimate" },
  "Dc.drawArc": { us: 300, source: "estimate" },
  "Dc.drawLine": { us: 150, source: "estimate" },
  "Dc.drawPoint": { us: 60, source: "estimate" },
  "Dc.clear": { us: 400, source: "estimate" },
  "Dc.drawText": { us: 2400, source: "watch", note: "one line of text 2.4 ms" },
  "Dc.drawBitmap": { us: 150, source: "watch", note: "small bitmap 0.15 ms" },
  "Dc.drawBitmap2": { us: 200, perPixel: 0.02, source: "estimate" },
  "Dc.drawBitmap2.resource": { us: 770, source: "estimate", note: "extra when the source is a resource bitmap: assumed like drawBitmap (850 µs resource vs 84 µs buffered on the watch) until the probe times it" },
  "Dc.drawScaledBitmap": { us: 200, perPixel: 0.02, source: "estimate" },
  "Dc.setColor": { us: 8, source: "estimate" },
  "Dc.setFill": { us: 25, source: "estimate", note: "setFill measured ~3x setColor in the simulator" },
  "Dc.texturedFill": { us: 0, perPixel: 0.05, source: "estimate", note: "BitmapTexture fill, added per pixel" },
  "Dc.alphaFill": { us: 0, perPixel: 0.01, source: "estimate", note: "partial-alpha fill, added per pixel" },
  "Dc.getTextWidthInPixels": { us: 300, source: "estimate" },
  "Cryptography.randomBytes": { us: 300, source: "estimate" },
  "Cryptography.KeyPair": { us: 150000, source: "estimate" },
  "Cryptography.KeyAgreement.generateSecret": { us: 150000, source: "estimate" },
  "Cryptography.Hash.update": { us: 60, perByte: 0.2, source: "estimate" },
  "Cryptography.HashBasedMessageAuthenticationCode.update": { us: 60, perByte: 0.2, source: "estimate" },
  "Cryptography.Cipher.encrypt": { us: 80, perByte: 0.5, source: "estimate" },
  "Cryptography.Cipher.decrypt": { us: 80, perByte: 0.5, source: "estimate" },
  "Math.Filter.apply": { us: 150, source: "estimate", note: "FirFilter/IirFilter.apply per call; Math.Filter.tap adds per sample per coefficient" },
  "Array.sort": { us: 20, source: "estimate", note: "per call; Array.sort.compare (no comparator) or Array.sort.callback (a Comparator) adds per n·log2(n) compares" },
  "Array.sort.compare": { us: 1, source: "estimate", note: "one compare of sort(null)" },
  "Array.sort.callback": { us: 15, source: "estimate", note: "calling a Comparator's compare, beyond its own bytecode" },
  "FirFilter.initialize": { us: 100, source: "estimate", note: "new FirFilter with a short coefficient array" },
  "Math.Filter.tap": { us: 6, source: "estimate", note: "one multiply-add of a filter, about what the same loop costs in Monkey C" },
  "ScanCode.createQrCodeImage": { us: 15000, perPixel: 0.05, source: "estimate" },
  "Sensor.getInfo": { us: 78000, source: "watch", note: "accelerometer read stalls 75-110 ms" },
  "Sensor.getInfo.noAccel": { us: 1400, source: "watch", note: "compass heading 1.4 ms" },
  "Attention.playTone": { us: 20000, source: "watch", note: "with the watch's tones setting off" },
  "Attention.playTone.audible": { us: 80000, source: "watch", note: "a built-in tone with tones on" },
  "Attention.playTone.audibleProfile": { us: 24000, source: "watch", note: "a ToneProfile with tones on" },
  "Attention.playTone.audibleFirst": { us: 253000, source: "watch", note: "the first audible tone after launch" },
  "Audio.play": { us: 80000, source: "watch", note: "each sound start ~80 ms; resume mid-file 240 ms" },
  "Audio.playMidFile": { us: 240000, source: "watch" },
  "Audio.play.opus": { us: 12000, source: "estimate", note: "added to a play of an Ogg Opus resource" },
  "Attention.vibrate": { us: 2000, source: "estimate" },
  "WatchUi.loadResource": { us: 3000, source: "estimate" },
  "Resource.json": { us: 2500, perByte: 0.6, source: "estimate", note: "added to a load of a jsonData resource" },
  "web.roundTrip": { us: 1_000_000, perByte: 100, source: "estimate", note: "watch to phone over Bluetooth, Garmin Connect to the server and back, per request plus per byte sent and received; when the response callback runs, not CPU time" },
  "web.roundTrip.lte": { us: 700_000, perByte: 20, source: "estimate", note: "watch to the server over its own LTE modem and back, per request plus per byte sent and received; when the response callback runs" },
  "lte.connect": { us: 4_000_000, source: "estimate", note: "Communications.enableConnection of LTE to the update that says connected" },
  "Storage.getValue": { us: 1500, source: "estimate" },
  "Storage.setValue": { us: 8000, source: "estimate" },
  "System.println": { us: 400, source: "estimate" },
  "System.getTimer": { us: 5, source: "estimate" },
  framePresent: { us: 6000, source: "estimate", note: "pushing a finished frame to the AMOLED panel" },
  musicPlaying: { us: 0, source: "watch", note: "music playback slowed frames by ~20% (Opus); modelled as a multiplier" },
  "drag.event": { us: 7000, source: "estimate", note: "firmware time per drag event outside the app, whether or not the app handles onDrag" },
  "drag.moveInterval": { us: 12000, source: "estimate", note: "time between drag events while the finger moves" },
  "touch.tap": { us: 0, source: "estimate", note: "firmware time as a finger lands, and again as it lifts off a Selectable: not measured on this watch, so left out" },
  "touch.zone": { us: 0, source: "estimate", note: "added to touch.tap for each Selectable in the view's layout: not measured on this watch, so left out" },
  "touch.switchOn": { us: 150000, source: "estimate", note: "WatchUi.configureTouchEvents switching touch back on" },
  "drag.stillInterval": { us: 100000, source: "estimate", note: "time between drag events while the finger rests on the screen" },
};

// Relative opcode weights (1 = a simple stack op).
export const OP_WEIGHT_BY_NAME: Record<string, number> = {
  call: 4,
  callself0: 4,
  newobject: 12,
  newarray: 4,
  newbytes: 4,
  newdict: 6,
  newstring: 2,
  pusharray: 6,
  pushdict: 8,
  pushbytes: 4,
  getfield: 2,
  setfield: 2,
  find: 2,
  getfieldk: 2,
  findfield: 2.5,
  getlocalfield: 2,
  getmodule: 2,
  getindex: 1.5,
  setindex: 1.5,
  setindexkeep: 1.5,
  instanceof: 2,
  has: 2,
  throw: 10,
};

export type FontEntry = FontSpec;

export interface MeasuredOn { firmware: string; ciq: string; date?: string }

export const timingsFrom = (p: { costsFrom: string; costsScale?: { source: string }; measuredOn?: MeasuredOn }) => {
  const from = p.costsScale ? `${p.costsFrom} × ${p.costsScale.source}` : p.costsFrom;
  return p.measuredOn
    ? `${from}, firmware ${p.measuredOn.firmware} (Connect IQ ${p.measuredOn.ciq})${p.measuredOn.date ? `, measured ${p.measuredOn.date}` : ""}`
    : `${from}, firmware not recorded`;
};

export function olderTimings(costs: Record<string, Cost>): string[] {
  return Object.entries(costs).flatMap(([key, c]) => (c.olderFirmware ? [`${key} (firmware ${c.olderFirmware})`] : []));
}

export interface DeviceButton {
  id: string;
  behavior?: string;
  hold?: boolean;
  holdOn?: string;
  at?: ScreenFraction;
}

// 0 to 1 is across the screen, so a button beside it is below 0 or above 1.
export interface ScreenFraction { x: number; y: number }

export type TimingTier = "measured" | "same-generation" | "older-generation";

export type LongShiftRule = "halves" | "signedCount";

export interface Profile {
  id: string;
  name: string;
  width: number;
  height: number;
  round: boolean;
  touch: boolean;
  bpp: number;
  display: string; // compiler.json displayType: "amoled", "mip", ...
  partNumber: string;
  channelBits: [number, number, number]; // R, G, B bits the panel shows
  buttons: DeviceButton[];
  holdShortcuts?: HoldShortcuts;
  timingTier: TimingTier;
  costsScale?: { source: string; logic?: number; memory?: number; io?: number };

  ppi: number;
  memory: Record<string, number>; // app type -> bytes
  watchdogCount: number;
  sdkWatchdogCount: number;
  graphicsPool: number;
  sdkGraphicsPool: number;
  storageCapacity: number;
  storeSpaceBytes: number | null;
  ciqVersion: string; // API level the firmware supports
  firmware: string; // e.g. "6.48"
  fonts: FontEntry[]; // index = Graphics.FONT_* value
  faces: Record<string, string>; // the font file of each face getVectorFont knows on this watch
  faceStandIns?: Record<string, string>;
  lettersFrom?: Record<string, string[]>; // the faces the watch takes a letter from when a face lacks it
  costs: Record<string, Cost>;
  costsFrom: string; // device whose probe runs measured these costs
  measuredOn?: MeasuredOn;
  logFileKb: number; // the watch keeps two log files (.TXT and .BAK) of this size
  gaps: string[]; // what mj can't model for this device (the sim warns at start)
  maxTimers: number;
  minTimerMs: number;
  maxCallDepth: number;
  stackSlots?: number; // stack budget: each frame takes 1 + locals + frameSlots
  frameSlots?: number;
  memoryTotal?: number; // totalMemory the app sees on the watch
  sensor: { minListenerPeriodS: number; maxListeners: number; maxAccelRate: number };
  audio: { sources: number; queuesTones: boolean };
  facts?: Record<string, unknown>; // raw probe findings (timers, sensors, fonts...)
  screenKept?: boolean; // does the screen keep the last frame between onUpdates? undefined: not measured
  longShift: LongShiftRule;
  glance?: { width: number; height: number; liveUpdates: boolean };
  boost?: Boost;
}

/** R, G and B of a 16-bit colour whose last bit is its alpha. */
export const ONE_BIT_ALPHA: [number, number, number] = [5, 5, 5];

export const isArgb2222 = (profile: Pick<Profile, "channelBits">) => profile.channelBits.every((bits) => bits === 2);

export function ciqHome(): string {
  return process.platform === "darwin"
    ? join(homedir(), "Library", "Application Support", "Garmin", "ConnectIQ")
    : join(homedir(), ".Garmin", "ConnectIQ");
}

export function sdkPath(): string {
  if (process.env.CIQ_SDK) return process.env.CIQ_SDK.replace(/\/$/, "");
  const cfg = join(ciqHome(), "current-sdk.cfg");
  if (existsSync(cfg)) {
    const path = readFileSync(cfg, "utf8").trim().replace(/\/$/, "");
    // SDK Manager writes the whole path, which is wrong once the folder is copied into a container.
    return existsSync(path) ? path : join(ciqHome(), "Sdks", basename(path));
  }
  throw new Error("Connect IQ SDK not found: set CIQ_SDK");
}

// What a watch's own fonts showed that its simulator.json gets wrong or leaves out.
interface FontsOnWatch {
  system: Record<string, { filename: string; size: number }>;
  faces: Record<string, { filename: string; like: string }>;
  lettersFrom: Record<string, string[]>;
}

const FONT_ORDER = [
  "xtiny", "tiny", "small", "medium", "large",
  "numberMild", "numberMedium", "numberHot", "numberThaiHot",
];

// Colour bits per channel: compiler.json's pixelFormat ("ARGB2222" on the
// fenix 7X), else by bits per pixel (16 = RGB565).
function channelBits(pixelFormat: string | undefined, bpp: number): [number, number, number] {
  const m = /^A?RGB(\d)(\d)(\d)(\d)?$/.exec(pixelFormat ?? "");
  if (m) return m[4] ? [Number(m[2]), Number(m[3]), Number(m[4])] : [Number(m[1]), Number(m[2]), Number(m[3])];
  if (bpp >= 24) return [8, 8, 8];
  if (bpp === 16) return [5, 6, 5];
  return [2, 2, 2];
}

function readCalibration(deviceId: string): any | null {
  const f = join(import.meta.dir, "..", "..", "profiles", `${deviceId}.json`);
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
}

interface ScalingTable {
  source: string;
  devices: Record<string, { logic?: number; memory?: number; io?: number }>;
}

let cachedScaling: ScalingTable | null | undefined;
function readScaling(deviceId: string): { source: string; logic?: number; memory?: number; io?: number } | undefined {
  if (cachedScaling === undefined) {
    const f = join(import.meta.dir, "..", "..", "profiles", "scaling.json");
    cachedScaling = existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as ScalingTable) : null;
  }
  const entry = cachedScaling?.devices?.[deviceId];
  return entry ? { source: cachedScaling!.source, ...entry } : undefined;
}

const LOGIC_COSTS = /^(bytecode$|(op|Math|Array|ByteArray|Dictionary|String|StringUtil|Lang|Object|Symbol|Number|Long|Float|Double|Char|Method|Cryptography|FirFilter|IirFilter|ScanCode)\.)/;

function scaleCost(c: Cost, factor: number, source: string): Cost {
  const scaled = Object.fromEntries((["perVertex", "perByte", "perItem", "perItemSquared"] as const).flatMap((part) => (c[part] === undefined ? [] : [[part, Number((c[part] * factor).toPrecision(4))]])));
  return {
    ...c,
    us: Math.round(c.us * factor * 1000) / 1000,
    ...scaled,
    source: "estimate",
    note: `${c.note ? `${c.note}; ` : ""}scaled ×${factor} from ${source}`,
  };
}

export function deviceInstalled(deviceId: string): boolean {
  return basename(deviceId) === deviceId && existsSync(join(ciqHome(), "Devices", deviceId, "compiler.json"));
}

export function installedDevices(): string[] {
  const dir = join(ciqHome(), "Devices");
  return existsSync(dir) ? readdirSync(dir).filter(deviceInstalled).sort() : [];
}

function sdkDeviceRefDir(): string | null {
  try {
    const dir = join(sdkPath(), "doc", "docs", "Device_Reference");
    return existsSync(dir) ? dir : null;
  } catch {
    return null;
  }
}

export function knownSdkDevices(): string[] {
  const dir = sdkDeviceRefDir();
  if (dir) return readdirSync(dir).filter((f) => f.endsWith(".html")).map((f) => f.slice(0, -5)).sort();
  try {
    const res = join(sdkPath(), "resources", "device-reference");
    if (existsSync(res)) return readdirSync(res).sort();
  } catch {}
  return installedDevices();
}

export interface DeviceSpec {
  id: string;
  name?: string;
  width: number;
  height: number;
  round: boolean;
  touch: boolean;
  colors: number;
  buttons: string[];
  display?: string;
}

export function sdkDeviceSpec(deviceId: string): DeviceSpec | null {
  if (!/^[a-z0-9_-]+$/i.test(deviceId)) return null;
  if (deviceInstalled(deviceId)) {
    const dir = join(ciqHome(), "Devices", deviceId);
    const compiler = JSON.parse(readFileSync(join(dir, "compiler.json"), "utf8"));
    const sim = JSON.parse(readFileSync(join(dir, "simulator.json"), "utf8"));
    const keys: { id?: string }[] = Array.isArray(sim.keys) ? sim.keys : [];
    return {
      id: deviceId,
      name: compiler.displayName,
      width: sim.display.location.width,
      height: sim.display.location.height,
      round: sim.display.shape === "round",
      touch: !!sim.display.isTouch,
      colors: 1 << (compiler.bitsPerPixel ?? 16),
      buttons: keys.map((k) => k.id ?? "").filter(Boolean),
      display: compiler.displayType,
    };
  }
  const refDir = sdkDeviceRefDir();
  const htmlFile = refDir ? join(refDir, `${deviceId}.html`) : "";
  if (!htmlFile || !existsSync(htmlFile)) return null;
  const html = readFileSync(htmlFile, "utf8");
  const field = (label: string): string => {
    const re = new RegExp(`>${label}<\\/td>\\s*<td[^>]*>([^<]*)<\\/td>`, "i");
    return re.exec(html)?.[1]?.trim() ?? "";
  };
  const size = /(\d+)\s*x\s*(\d+)/i.exec(field("Screen Size"));
  if (!size) return null;
  const title = /<title>([^<]+)<\/title>/i.exec(html)?.[1]?.trim();
  return {
    id: deviceId,
    name: title || deviceId,
    width: Number(size[1]),
    height: Number(size[2]),
    round: field("Screen Shape").toLowerCase() === "round",
    touch: field("Touch").toLowerCase() === "true",
    colors: Number(field("Display Colors")) || 65536,
    buttons: field("Buttons").split(",").map((s) => s.trim()).filter(Boolean),
  };
}

export interface SimilarDevice {
  id: string;
  name: string;
  width: number;
  height: number;
  round: boolean;
  touch: boolean;
  display: string;
  buttons: string[];
  score: number;
  differences: string[];
}

export function similarDevices(deviceId: string, limit = 5): { target: DeviceSpec; matches: SimilarDevice[] } {
  const target = sdkDeviceSpec(deviceId);
  if (!target) throw new Error(`"${deviceId}" is not a known Garmin device id`);
  const tBtns = new Set(target.buttons);
  const matches: SimilarDevice[] = [];
  for (const id of installedDevices()) {
    if (id === deviceId) continue;
    const spec = sdkDeviceSpec(id);
    if (!spec) continue;
    const cBtns = new Set(spec.buttons);
    const missingBtns = [...tBtns].filter((b) => !cBtns.has(b));
    const extraBtns = [...cBtns].filter((b) => !tBtns.has(b));
    const sizeDiff = Math.abs(spec.width - target.width) + Math.abs(spec.height - target.height);
    const colorDiff = Math.abs(Math.log2(Math.max(2, spec.colors)) - Math.log2(Math.max(2, target.colors)));
    const score =
      (spec.round === target.round ? 0 : 1000) +
      (spec.touch === target.touch ? 0 : 400) +
      (missingBtns.length + extraBtns.length) * 120 +
      colorDiff * 40 +
      sizeDiff;
    const differences: string[] = [];
    if (spec.round !== target.round) differences.push(spec.round ? "round" : "rectangular");
    if (spec.width !== target.width || spec.height !== target.height) differences.push(`${spec.width}x${spec.height} vs ${target.width}x${target.height}`);
    if (spec.touch !== target.touch) differences.push(spec.touch ? "has touch" : "no touch");
    if (missingBtns.length) differences.push(`lacks ${missingBtns.join("/")}`);
    if (extraBtns.length) differences.push(`extra ${extraBtns.join("/")}`);
    matches.push({
      id,
      name: spec.name ?? id,
      width: spec.width,
      height: spec.height,
      round: spec.round,
      touch: spec.touch,
      display: spec.display ?? "unknown",
      buttons: spec.buttons,
      score,
      differences,
    });
  }
  matches.sort((a, b) => a.score - b.score || a.id.localeCompare(b.id));
  return { target, matches: matches.slice(0, limit) };
}

function editDist(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}

export function requireDevice(deviceId: string): void {
  if (deviceInstalled(deviceId)) return;
  const known = knownSdkDevices();
  if (known.includes(deviceId)) {
    throw new Error(`"${deviceId}" is a Garmin watch, but its device files aren't downloaded in ${join(ciqHome(), "Devices")}: download it in Garmin's SDK Manager (or run \`mj similar ${deviceId}\` for the nearest installed watch)`);
  }
  const near = known.map((id) => ({ id, d: editDist(id, deviceId) })).filter((x) => x.d <= 3).sort((a, b) => a.d - b.d).slice(0, 4).map((x) => x.id);
  const hint = near.length ? ` (did you mean ${near.join(", ")}?)` : "";
  throw new Error(`no device files for "${deviceId}" in ${join(ciqHome(), "Devices")}: unknown Garmin device id${hint}; download watches in Garmin's SDK Manager (mj doctor lists the installed ones)`);
}

interface Box { x: number; y: number; width: number; height: number }

function parseButtons(keys: unknown, screen: Box): DeviceButton[] {
  if (!Array.isArray(keys)) return [];
  const raw = keys as { id?: string; behavior?: string; isHold?: boolean; location?: Box }[];
  const pressKeys = raw.filter((k) => k.id && !k.isHold);
  return raw
    .filter((k) => typeof k.id === "string" && k.id.length > 0)
    .map((k) => {
      let holdOn: string | undefined;
      if (k.isHold && k.location) {
        holdOn = pressKeys.find((p) => p.location && Math.abs(p.location.x - k.location!.x) <= 8 && Math.abs(p.location.y - k.location!.y) <= 8)?.id;
      }
      const at = k.location && { x: (k.location.x + k.location.width / 2 - screen.x) / screen.width, y: (k.location.y + k.location.height / 2 - screen.y) / screen.height };
      return { id: k.id!, behavior: k.behavior, ...(at && { at }), ...(k.isHold ? { hold: true, ...(holdOn ? { holdOn } : {}) } : {}) };
    });
}

const DISPLAY_KEY: Record<string, string> = { esc: "back" };

export function formatButtons(buttons: readonly DeviceButton[]): string {
  const press = buttons.filter((b) => !b.hold).map((b) => DISPLAY_KEY[b.id] ?? b.id);
  const holds = buttons.filter((b) => b.hold).map((b) => `hold ${DISPLAY_KEY[b.holdOn ?? ""] ?? b.holdOn ?? "?"}: ${b.id}`);
  return [...press, ...(holds.length ? [`(${holds.join(", ")})`] : [])].join(", ").replace(", (", " (") || "none";
}

export function formatTier(tier: TimingTier): string {
  return tier === "measured" ? "measured" : tier === "same-generation" ? "same generation (borrowed timings, rough estimate)" : "older generation (borrowed timings, rough guess)";
}

export function hasButton(p: Pick<Profile, "buttons">, key: string): boolean {
  if (!p.buttons.length) return true;
  const ids = new Set(p.buttons.map((b) => b.id));
  if (key === "enter" || key === "start") return ids.has("enter");
  if (key === "back" || key === "esc") return ids.has("esc");
  if (key === "up") return ids.has("up");
  if (key === "down") return ids.has("down");
  if (key === "menu") return true;
  if (key === "light") return ids.has("up") && ids.has("down");
  return true;
}

export const MISSING_FONT = "Missing Font";
export const GET_FONTS = "Download this watch in Garmin's SDK Manager to get its fonts";

export function loadProfile(deviceId = DEFAULT_DEVICE, overrides: Partial<Profile> = {}): Profile {
  const p = loadMeasuredProfile(deviceId, overrides);
  const boost = parseBoost(process.env.MJ_BOOST);
  return boost ? applyBoost(p, boost) : p;
}

const GRAPHICS_POOL_SINCE = "4.0.0";

export const borrowedGpuCosts = (own: Record<string, Cost> = {}, reference: Record<string, Cost> = {}): Record<string, Cost> =>
  Object.fromEntries(Object.entries(reference).filter(([key]) => key.startsWith("Gpu.") && !own[key]).map(([key, cost]) => [key, { ...cost, source: "estimate" }]));

function loadMeasuredProfile(deviceId: string, overrides: Partial<Profile>): Profile {
  requireDevice(deviceId);
  const dir = join(ciqHome(), "Devices", deviceId);
  const compiler = JSON.parse(readFileSync(join(dir, "compiler.json"), "utf8"));
  const sim = JSON.parse(readFileSync(join(dir, "simulator.json"), "utf8"));
  const fontsDir = join(ciqHome(), "Fonts");
  const ppi = sim.ppi ?? 310;
  const ww = (sim.fonts as any[]).find((f) => f.fontSet === "ww")?.fonts ?? [];
  const byName = new Map<string, any>(ww.map((f: any) => [f.name, f]));
  const gaps: string[] = [], missingFonts = new Set<string>();
  const fontFor = (name: string): FontEntry => {
    const f = byName.get(name) ?? byName.get("small");
    const ttf = join(fontsDir, `${f.filename}.ttf`);
    if (existsSync(ttf) && f.size) return { file: ttf, emPx: (f.size * ppi) / 72 };
    const cft = join(fontsDir, `${f.filename}.cft`);
    if (existsSync(cft)) return { file: cft, emPx: 0 };
    missingFonts.add(f.filename);
    return { file: cft, emPx: 0 };
  };
  const fonts: FontEntry[] = FONT_ORDER.map(fontFor);
  for (const n of FONT_ORDER) {
    const sys = `system${n[0]!.toUpperCase()}${n.slice(1)}`;
    fonts.push(fontFor(byName.has(sys) ? sys : n));
  }
  fonts.push(fontFor("glanceFont"), fontFor("glanceNumberFont"));
  const cal = readCalibration(deviceId) ?? {}, onWatch = cal.fonts as FontsOnWatch | undefined;
  for (const [name, font] of Object.entries(onWatch?.system ?? {})) byName.set(name, font);
  for (const n of ["auxiliaryFont1", "auxiliaryFont2"]) fonts.push(fontFor(n));
  if (missingFonts.size) gaps.push(`missing system fonts, so the app crashes if it uses one: ${[...missingFonts].join(", ")}. ${GET_FONTS}`);
  const faces = Object.fromEntries((ww as { type: string; name: string; filename: string }[]).filter((f) => f.type === "system_ttf").map((f) => [f.name, join(fontsDir, `${f.filename}.ttf`)]));
  const faceStandIns: Record<string, string> = {};
  for (const [face, { filename, like }] of Object.entries(onWatch?.faces ?? {})) {
    const own = join(fontsDir, `${filename}.ttf`), other = join(fontsDir, `${like}.ttf`);
    faces[face] = existsSync(own) || !existsSync(other) ? own : other;
    if (faces[face] === other) faceStandIns[face] = `${face} is drawn with ${like}: Garmin's files for this watch leave out its own font, ${filename}`;
  }
  const memory: Record<string, number> = {};
  for (const t of compiler.appTypes) memory[t.type] = t.memoryLimit;
  const part = compiler.partNumbers?.[0];
  const fw = part?.firmwareVersion ?? 0;
  // Device facts (font heights, limits, heap sizes) come only from this
  // device's own runs; costs fall back to MEASURED_DEVICE's, labelled.
  const costsFrom = cal.costs ? deviceId : MEASURED_DEVICE;
  if (costsFrom !== deviceId) gaps.push(`it has no measured profile (profiles/${deviceId}.json), so timings use the ${MEASURED_DEVICE}'s costs: treat fps and frame ms as guesses`);
  const source = costsFrom === deviceId ? cal : readCalibration(costsFrom);
  const measured = source?.costs;
  const costs = { ...COSTS };
  for (const [k, v] of Object.entries(measured ?? {})) costs[k] = mergeCost(costs[k], v as Cost);
  let costsScale: Profile["costsScale"];
  if (costsFrom !== deviceId) {
    const scale = readScaling(deviceId);
    if (scale) {
      costsScale = scale;
      for (const [k, c] of Object.entries(costs)) {
        const isLogic = LOGIC_COSTS.test(k);
        const isMem = k.startsWith("op.alloc");
        const isIo = k.startsWith("Storage.");
        const factor = isMem && scale.memory !== undefined ? scale.memory : isIo && scale.io !== undefined ? scale.io : isLogic && scale.logic !== undefined ? scale.logic : undefined;
        if (factor !== undefined && factor !== 1) costs[k] = scaleCost(c, factor, scale.source);
      }
    }
  }
  if (!costs["Gpu.frameStart"]) {
    Object.assign(costs, borrowedGpuCosts(cal.costs, readCalibration(MEASURED_DEVICE)?.costs));
    gaps.push(`MJ Speed hasn't run on it, so the GPU's share of a frame uses the ${MEASURED_DEVICE}'s costs`);
  }
  const { raw: plain, ...packed } = DECODE_COST;
  if (costs[plain]) for (const key of Object.values(packed)) costs[key] ??= { ...costs[plain], source: "estimate", note: "Extrapolated from the default bitmap packing until MJ Film measures this one." };
  if (cal.facts?.missingLetter === "space") for (const font of fonts) font.missingIsSpace = true;
  const buttons = parseButtons(sim.keys, sim.display.location);
  const ciqVersion: string = part?.connectIQVersion ?? "6.0.0";
  const graphicsPool: number = cal.limits?.graphicsPool ?? sim.graphicsResourcePoolSize ?? 0;
  if (!graphicsPool && cmpVersion(ciqVersion, GRAPHICS_POOL_SINCE) >= 0) gaps.push("the SDK gives no size for its graphics pool, so mj never runs out of it: an app that makes too many BufferedBitmaps runs here and can stop on the watch");
  const hasTtf = fonts.some((f) => f.file.endsWith(".ttf"));
  const timingTier: TimingTier = costsFrom === deviceId ? "measured" : cmpVersion(ciqVersion, "6.0.0") >= 0 || hasTtf ? "same-generation" : "older-generation";
  return {
    id: deviceId,
    name: compiler.displayName,
    width: sim.display.location.width,
    height: sim.display.location.height,
    round: sim.display.shape === "round",
    touch: !!sim.display.isTouch,
    bpp: compiler.bitsPerPixel,
    display: compiler.displayType ?? "unknown",
    channelBits: channelBits(compiler.pixelFormat, compiler.bitsPerPixel),
    buttons,
    holdShortcuts: holdShortcutsOf(deviceId),
    timingTier,
    ...(costsScale ? { costsScale } : {}),
    ppi,
    memory,
    watchdogCount: cal.limits?.watchdogCount ?? sim.watchdogCount ?? 120000,
    sdkWatchdogCount: sim.watchdogCount ?? 120000,
    graphicsPool,
    sdkGraphicsPool: sim.graphicsResourcePoolSize ?? 0,
    storageCapacity: sim.appStorageCapacity ?? 0,
    storeSpaceBytes: compiler.maxPrgFilespace ?? null,
    ciqVersion,
    partNumber: part?.number ?? "",
    firmware: `${Math.floor(fw / 100)}.${String(fw % 100).padStart(2, "0")}`,
    fonts,
    faces,
    faceStandIns,
    lettersFrom: onWatch?.lettersFrom,
    costs,
    costsFrom,
    measuredOn: source?.measuredOn && { firmware: source.measuredOn.firmware, ciq: source.measuredOn.ciq, date: source.updated?.slice(0, 10) },
    gaps,
    logFileKb: cal.limits?.logFileKb ?? WATCH_LOG_FILE_KB,
    maxTimers: cal.limits?.maxTimers ?? 3,
    minTimerMs: cal.limits?.minTimerMs ?? 50,
    maxCallDepth: cal.limits?.maxCallDepth ?? 128,
    stackSlots: cal.limits?.stackSlots,
    frameSlots: cal.limits?.frameSlots,
    memoryTotal: cal.limits?.memoryTotal,
    facts: cal.facts,
    screenKept: typeof cal.facts?.screenKeptBetweenUpdates === "boolean" ? cal.facts.screenKeptBetweenUpdates : undefined,
    longShift: cal.facts?.longShift === "signedCount" ? "signedCount" : "halves",
    sensor: { minListenerPeriodS: 1, maxListeners: 1, maxAccelRate: sim.sensorSampleRate?.maxAccelRate ?? 100 },
    audio: { sources: 1, queuesTones: false },
    ...(sim.glance?.contentArea && { glance: { width: sim.glance.contentArea.width, height: sim.glance.contentArea.height, liveUpdates: !!sim.glance.liveUpdates } }),
    ...overrides,
  };
}
