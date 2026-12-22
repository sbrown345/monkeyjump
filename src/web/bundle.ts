import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { ApiIndex } from "../api/apimir.ts";
import type { LineEntry, LocalVar } from "../prg/reader.ts";
import type { Profile } from "../sim/profile.ts";

export interface AppInfo {
  title: string;
  controls: Record<string, string>;
  storageKey: string;
  menu: boolean;
  watches?: 1 | 2;
  profile: Profile;
  api: ApiIndex;
  apiSymbols: [number, string][];
  ciq?: string;
  storage?: Record<string, unknown>;
  watch?: [key: string, value: string][];
  debug?: { files: Record<string, string>; lines: LineEntry[]; locals: LocalVar[] };
}

export interface WebApp {
  info: AppInfo;
  prg: Uint8Array;
  fonts: Record<string, Uint8Array>;
}

export function packApp({ info, prg, fonts }: WebApp): string {
  const files = { "app.json": strToU8(JSON.stringify(info)), "app.prg": prg, ...Object.fromEntries(Object.entries(fonts).map(([name, bytes]) => [`fonts/${name}`, bytes])) };
  return Buffer.from(zipSync(files, { level: 9, mtime: "1980-01-01T00:00:00" })).toString("base64");
}

export function unpackApp(base64: string): WebApp {
  const files = unzipSync(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
  const fonts = Object.fromEntries(Object.entries(files).filter(([name]) => name.startsWith("fonts/")).map(([name, bytes]) => [name.slice("fonts/".length), bytes]));
  return { info: JSON.parse(strFromU8(files["app.json"]!)) as AppInfo, prg: files["app.prg"]!, fonts };
}
