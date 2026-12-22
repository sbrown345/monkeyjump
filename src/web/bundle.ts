import { strFromU8, strToU8, unzip, type Unzipped, unzipSync, zipSync } from "fflate";
import type { ApiIndex } from "../api/apimir.ts";
import type { Finding } from "../lint/lint.ts";
import type { LineEntry, LocalVar } from "../prg/reader.ts";
import type { PhoneOptions } from "../sim/phone.ts";
import type { Profile } from "../sim/profile.ts";
import type { AppFacts } from "./app-facts.ts";
import type { KeyMap } from "./keys.ts";

interface DebugInfo {
  files: Record<string, string>;
  lines: LineEntry[];
  locals: LocalVar[];
  lint?: Finding[];
  tests?: { lines: LineEntry[]; run: boolean };
  tabs?: string;
}

export interface AppInfo extends AppFacts {
  title: string;
  controls: Record<string, string>;
  icons?: Record<string, string>;
  keys: KeyMap;
  storageKey: string;
  watches?: 1 | 2;
  tiltControl: boolean;
  webmcp: boolean;
  profile: Profile;
  api: ApiIndex;
  apiSymbols: [number, string][];
  ciq?: string;
  storage?: Record<string, unknown>;
  watch?: [key: string, value: string][];
  link?: PhoneOptions;
  debug?: DebugInfo;
}

export interface WebApp {
  info: AppInfo;
  prg: Uint8Array;
  tests?: Uint8Array;
  micWav?: Uint8Array;
  fonts: Record<string, Uint8Array>;
}

export function packApp({ info, prg, tests, micWav, fonts }: WebApp): string {
  const files = { "app.json": strToU8(JSON.stringify(info)), "app.prg": prg, ...(tests && { "tests.prg": tests }), ...(micWav && { "mic.wav": micWav }), ...Object.fromEntries(Object.entries(fonts).map(([name, bytes]) => [`fonts/${name}`, bytes])) };
  return Buffer.from(zipSync(files, { level: 9, mtime: "1980-01-01T00:00:00" })).toString("base64");
}

const UNPACKED_AT_MOST = 256 << 20;

function withinLimit() {
  let bytes = 0;
  return { filter: ({ originalSize }: { originalSize: number }) => {
    bytes += originalSize;
    if (bytes > UNPACKED_AT_MOST) throw new Error(`it unpacks to more than ${UNPACKED_AT_MOST >> 20} MB`);
    return true;
  } };
}

export const unzipWithin = (zip: Uint8Array): Unzipped => unzipSync(zip, withinLimit());

export function fromBase64(base64: string): Uint8Array {
  const text = atob(base64), bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

export const unpackApp = (base64: string): WebApp => appIn(unzipWithin(fromBase64(base64)));

// Unzips in workers, so the page keeps drawing.
export function unpackAside(zip: Uint8Array): Promise<WebApp> {
  return new Promise((done, failed) => unzip(zip, withinLimit(), (wrong, files) => (wrong ? failed(wrong) : done(appIn(files)))));
}

function appIn(files: Unzipped): WebApp {
  const fonts = Object.fromEntries(Object.entries(files).filter(([name]) => name.startsWith("fonts/")).map(([name, bytes]) => [name.slice("fonts/".length), bytes]));
  return { info: JSON.parse(strFromU8(files["app.json"]!)) as AppInfo, prg: files["app.prg"]!, tests: files["tests.prg"], micWav: files["mic.wav"], fonts };
}
