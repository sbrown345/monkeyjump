import { strFromU8, strToU8, type Unzipped, unzipSync, zipSync } from "fflate";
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
}

export interface AppInfo extends AppFacts {
  title: string;
  controls: Record<string, string>;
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
  fonts: Record<string, Uint8Array>;
}

export function packApp({ info, prg, tests, fonts }: WebApp): string {
  const files = { "app.json": strToU8(JSON.stringify(info)), "app.prg": prg, ...(tests && { "tests.prg": tests }), ...Object.fromEntries(Object.entries(fonts).map(([name, bytes]) => [`fonts/${name}`, bytes])) };
  return Buffer.from(zipSync(files, { level: 9, mtime: "1980-01-01T00:00:00" })).toString("base64");
}

const UNPACKED_AT_MOST = 256 << 20;

export function unzipWithin(zip: Uint8Array): Unzipped {
  let bytes = 0;
  return unzipSync(zip, { filter: ({ originalSize }) => {
    bytes += originalSize;
    if (bytes > UNPACKED_AT_MOST) throw new Error(`it unpacks to more than ${UNPACKED_AT_MOST >> 20} MB`);
    return true;
  } });
}

export function unpackApp(base64: string): WebApp {
  const files = unzipWithin(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
  const fonts = Object.fromEntries(Object.entries(files).filter(([name]) => name.startsWith("fonts/")).map(([name, bytes]) => [name.slice("fonts/".length), bytes]));
  return { info: JSON.parse(strFromU8(files["app.json"]!)) as AppInfo, prg: files["app.prg"]!, tests: files["tests.prg"], fonts };
}
