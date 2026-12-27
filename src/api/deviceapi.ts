import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ApiIndex, ApiMember } from "./apimir.ts";
import { ciqHome } from "../sim/profile.ts";

export interface DeviceApi {
  symbols: Set<string>;
  labels: Set<string>;
  labelsByName: Map<string, string[]>;
  functionsByParent: Map<string, Set<string>>;
}

const cached = new Map<string, DeviceApi | null>();

export function deviceApi(deviceId: string): DeviceApi | null {
  let api = cached.get(deviceId);
  if (api === undefined) cached.set(deviceId, (api = readDeviceApi(deviceId)));
  return api;
}

// The device file names a function's parent by its last segment only
// (parent="Info" for Activity.Info, Position.Info, ...).
function readDeviceApi(deviceId: string): DeviceApi | null {
  const file = join(ciqHome(), "Devices", deviceId, `${deviceId}.api.debug.xml`);
  if (!existsSync(file)) return null;
  const xml = readFileSync(file, "utf8");
  const labels = new Set<string>();
  const labelsByName = new Map<string, string[]>();
  for (const m of xml.matchAll(/<dataEntry\b[^>]*\blabel="([^"]+)"[^>]*\bsymbolId="([^"]+)"/g)) {
    labels.add(m[1]!);
    const same = labelsByName.get(m[2]!) ?? [];
    same.push(m[1]!.replace(/_/g, "."));
    labelsByName.set(m[2]!, same);
  }
  const functionsByParent = new Map<string, Set<string>>();
  for (const m of xml.matchAll(/<functionEntry\b[^>]*\bname="([^"]+)"[^>]*\bparent="([^"]+)"/g)) {
    const names = functionsByParent.get(m[2]!) ?? new Set<string>();
    names.add(m[1]!);
    functionsByParent.set(m[2]!, names);
  }
  const symbols = new Set(Array.from(xml.matchAll(/<entry\b[^>]*\bsymbol="([^"]+)"/g), (m) => m[1]!));
  return { symbols, labels, labelsByName, functionsByParent };
}

export const label = (path: string) => path.replace(/\./g, "_");
export const lastSegment = (path: string) => path.slice(path.lastIndexOf(".") + 1);

export function apisLackingOn(deviceId: string, api: ApiIndex): string[] {
  const dev = deviceApi(deviceId);
  if (!dev) return [];
  const has = (scope: string, name: string, kind: ApiMember["kind"]) =>
    kind === "module" || kind === "class" ? dev.labels.has(label(`${scope}.${name}`))
    : kind !== "function" ? dev.symbols.has(name)
    : !dev.labels.has(label(scope)) || dev.functionsByParent.get(lastSegment(scope))?.has(name);
  return Object.entries(api.scopes).flatMap(([scope, members]) => Object.entries(members).filter(([name, m]) => !has(scope, name, m.kind)).map(([name]) => `${scope}.${name}`));
}
