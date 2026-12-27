import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { DEFAULT_DEVICE } from "../sim/profile.ts";

export interface AppManifest {
  path: string;
  id: string;
  name: string;
  version: string;
  type: string;
  entry: string;
  minApiLevel: string;
  products: string[];
}

export interface DeviceChoice {
  device: string;
  from: "flag" | "build" | "manifest" | "default";
  manifest?: AppManifest;
  builtFor?: string;
}

export const builtForFile = (prg: string) => `${prg}.mj.json`;

export function builtFor(prg: string): string | undefined {
  try {
    const device = (JSON.parse(readFileSync(builtForFile(prg), "utf8")) as { device?: unknown }).device;
    return typeof device === "string" ? device : undefined;
  } catch {
    return undefined;
  }
}

export function appDir(target: string): string | null {
  let dir = resolve(target);
  if (existsSync(dir) && statSync(dir).isFile()) dir = dirname(dir);
  for (let up = 0; up < 3; up++) {
    if (existsSync(join(dir, "monkey.jungle")) || existsSync(join(dir, "manifest.xml"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

export function staleSource(target: string, prgPath: string): string | null {
  const dir = resolve(target);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return null;
  const built = statSync(prgPath).mtimeMs;
  let newest: { path: string; at: number } | null = null;
  const visit = (p: string) => {
    if (!existsSync(p)) return;
    const st = statSync(p);
    if (st.isDirectory()) for (const f of readdirSync(p)) visit(join(p, f));
    else if (st.mtimeMs > built && (!newest || st.mtimeMs > newest.at)) newest = { path: p, at: st.mtimeMs };
  };
  for (const part of ["source", "resources", "manifest.xml", "monkey.jungle"]) visit(join(dir, part));
  return (newest as { path: string } | null)?.path ?? null;
}

export function manifestPath(dir: string, jungle = join(dir, "monkey.jungle")): string {
  const named = existsSync(jungle) ? /^\s*project\.manifest\s*=\s*(?:"([^"\n]+)"|([^\s#]+))/m.exec(readFileSync(jungle, "utf8")) : undefined;
  return resolve(dirname(jungle), named?.[1] ?? named?.[2] ?? "manifest.xml");
}

export function releaseJungle(target: string): string | undefined {
  const dir = appDir(target);
  const jungle = dir ? join(dir, "release.jungle") : undefined;
  return jungle && existsSync(jungle) ? jungle : undefined;
}

export const attrIn = (tag: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag)?.slice(1).find((v) => v !== undefined) ?? "";

export function readManifest(path: string): AppManifest | null {
  if (!existsSync(path)) return null;
  const xml = readFileSync(path, "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const app = /<iq:application\b([^>]*)>/.exec(xml)?.[1] ?? "";
  const attr = (name: string) => attrIn(app, name);
  return {
    path,
    id: attr("id"),
    name: attr("name"),
    version: attr("version"),
    type: attr("type"),
    entry: attr("entry"),
    minApiLevel: attr("minApiLevel"),
    products: [...new Set([...xml.matchAll(/<iq:product\b([^>]*)>/g)].map((m) => attrIn(m[1]!, "id")).filter(Boolean))],
  };
}

export function chooseDevice(target: string | undefined, flag: string | undefined, o: { jungle?: string; prg?: string } = {}): DeviceChoice {
  const built = o.prg ? builtFor(o.prg) : undefined;
  if (flag) return { device: flag, from: "flag", builtFor: built };
  if (built) return { device: built, from: "build", builtFor: built };
  const jungle = o.jungle;
  const dir = target === undefined ? null : appDir(target);
  const manifest = dir ? readManifest(manifestPath(dir, jungle)) ?? undefined : undefined;
  const products = manifest?.products ?? [];
  if (!products.length || products.includes(DEFAULT_DEVICE)) return { device: DEFAULT_DEVICE, from: "default", manifest };
  return { device: products[0]!, from: "manifest", manifest };
}

export function deviceNote(c: DeviceChoice): string | undefined {
  if (c.from === "flag" && c.builtFor && c.builtFor !== c.device) return `[device] ${c.device}, but this PRG was built for ${c.builtFor}: the real ${c.device} would refuse it, and the app may look and run differently from either watch`;
  if (c.from === "build" && c.device !== DEFAULT_DEVICE) return `[device] ${c.device}, the watch this PRG was built for: --device ID picks another`;
  if (c.from !== "manifest" || !c.manifest) return undefined;
  const others = c.manifest.products.length - 1;
  return `[device] ${c.device}, the first watch in ${relative(process.cwd(), c.manifest.path) || c.manifest.path}${others ? ` (${others} more listed)` : ""}: --device ID picks another`;
}
