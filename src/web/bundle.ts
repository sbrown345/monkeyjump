import { strFromU8, strToU8, unzip, type Unzipped, unzipSync, zipSync } from "fflate";
import type { ApiIndex } from "../api/apimir.ts";
import type { Finding } from "../lint/lint.ts";
import type { LineEntry, LocalVar } from "../prg/reader.ts";
import type { PhoneOptions } from "../sim/phone.ts";
import type { Profile } from "../sim/profile.ts";
import type { AppFacts } from "./app-facts.ts";
import type { BuildConstants } from "./constants.ts";
import type { KeyMap } from "./keys.ts";

interface DebugInfo {
  files: Record<string, string>;
  lines: LineEntry[];
  locals: LocalVar[];
  lint?: Finding[];
  tests?: { lines: LineEntry[]; run: boolean };
  tabs?: string;
  constants?: BuildConstants;
}

export interface AppInfo extends AppFacts {
  title: string;
  controls: Record<string, string>;
  icons?: Record<string, string>;
  highlight?: string[];
  keys: KeyMap;
  storageKey: string;
  watches?: 1 | 2;
  tiltControl: boolean;
  webmcp: boolean;
  profile: Profile;
  api: ApiIndex;
  lackingApis: string[];
  apiSymbols: [number, string][];
  ciq?: string;
  storage?: Record<string, unknown>;
  watch?: [key: string, value: string][];
  link?: PhoneOptions;
  companion?: string;
  debug?: DebugInfo;
}

export interface WebApp {
  info: AppInfo;
  prg: Uint8Array;
  tests?: Uint8Array;
  micWav?: Uint8Array;
  fonts: Record<string, Uint8Array>;
}

export type Squeeze = 0 | 1 | 9;

export const appFiles = ({ info, prg, tests, micWav, fonts }: WebApp): Unzipped => ({ "app.json": strToU8(JSON.stringify(info)), "app.prg": prg, ...(tests && { "tests.prg": tests }), ...(micWav && { "mic.wav": micWav }), ...Object.fromEntries(Object.entries(fonts).map(([name, bytes]) => [`fonts/${name}`, bytes])) }) as Unzipped;

export function packApp(app: WebApp, level: Squeeze = 9): string {
  const files = appFiles(app);
  return Buffer.from(zipSync(files, { level, mtime: "1980-01-01T00:00:00" })).toString("base64");
}

export const UNPACKED_AT_MOST = 256 << 20;
const MAX_ZIP_ENTRIES = 4096;

function withinLimit() {
  let bytes = 0, entries = 0;
  return { filter: ({ originalSize }: { originalSize: number }) => {
    if (++entries > MAX_ZIP_ENTRIES) throw new Error(`it holds more than ${MAX_ZIP_ENTRIES} files`);
    bytes += originalSize;
    if (bytes > UNPACKED_AT_MOST) throw new Error(`it unpacks to more than ${UNPACKED_AT_MOST >> 20} MB`);
    return true;
  } };
}

function checkUnpacked(files: Unzipped): Unzipped {
  let total = 0;
  for (const data of Object.values(files)) {
    total += data.byteLength;
    if (total > UNPACKED_AT_MOST) throw new Error(`it unpacks to more than ${UNPACKED_AT_MOST >> 20} MB`);
  }
  return files;
}

export const unzipWithin = (zip: Uint8Array): Unzipped => {
  if (zip.byteLength > UNPACKED_AT_MOST) throw new Error(`it is larger than ${UNPACKED_AT_MOST >> 20} MB`);
  return checkUnpacked(unzipSync(zip, withinLimit()));
};

export function fromBase64(base64: string): Uint8Array {
  const text = atob(base64), bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

export const unpackAppBytes = (zip: Uint8Array): WebApp => appIn(unzipWithin(zip));

export const unpackApp = (base64: string): WebApp => unpackAppBytes(fromBase64(base64));

// Unzips in workers, so the page keeps drawing.
export function unzipAside(zip: Uint8Array): Promise<Unzipped> {
  if (zip.byteLength > UNPACKED_AT_MOST) return Promise.reject(new Error(`it is larger than ${UNPACKED_AT_MOST >> 20} MB`));
  return new Promise((done, failed) => unzip(zip, withinLimit(), (wrong, files) => {
    if (wrong) return failed(wrong);
    try { done(checkUnpacked(files)); } catch (e) { failed(e); }
  }));
}

export const unpackAside = async (zip: Uint8Array): Promise<WebApp> => appIn(await unzipAside(zip));

export function appIn(files: Unzipped): WebApp {
  const fonts = Object.fromEntries(Object.entries(files).filter(([name]) => name.startsWith("fonts/")).map(([name, bytes]) => [name.slice("fonts/".length), bytes]));
  return { info: JSON.parse(strFromU8(files["app.json"]!)) as AppInfo, prg: files["app.prg"]!, tests: files["tests.prg"], micWav: files["mic.wav"], fonts };
}
