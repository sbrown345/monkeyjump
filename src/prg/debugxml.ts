// Symbol names and line tables for release builds. `monkeyc -r` drops the
// PRG's SYMBOLS and line sections, but always writes <app>.prg.debug.xml, and
// the device folder has <device>.api.debug.xml naming every API symbol.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ciqHome } from "../sim/profile.ts";
import { codePc, type LineEntry, type LocalVar, type Prg, VT } from "./reader.ts";

const unescape = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

export function readSymbolTable(xml: string): Map<number, string> {
  const out = new Map<number, string>();
  const start = xml.indexOf("<symbolTable>");
  const end = xml.indexOf("</symbolTable>");
  if (start < 0 || end < 0) return out;
  const body = xml.slice(start, end);
  const re = /<entry\b[^>]*?\bid="(\d+)"[^>]*?\bsymbol="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) out.set(Number(m[1]), unescape(m[2]!));
  return out;
}

export function readLines(xml: string, prg: Prg): LineEntry[] {
  const start = xml.indexOf("<pcToLineNum>");
  const end = xml.indexOf("</pcToLineNum>");
  if (start < 0 || end < 0) return [];
  const body = xml.slice(start, end);
  const out: LineEntry[] = [];
  const re = /<entry\b([^>]*)\/>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const a = m[1]!;
    const get = (k: string) => new RegExp(`\\b${k}="([^"]*)"`).exec(a)?.[1];
    const pc = Number(get("pc"));
    if (!Number.isFinite(pc)) continue;
    out.push({ pc: codePc(prg, pc), file: get("filename") ?? "?", symbol: unescape(get("symbol") ?? "?"), line: Number(get("lineNum") ?? 0) });
  }
  out.sort((x, y) => x.pc - y.pc);
  return out;
}

export function readLocals(xml: string, prg: Prg): LocalVar[] {
  const start = xml.indexOf("<localVars>");
  const end = xml.indexOf("</localVars>");
  if (start < 0 || end < 0) return [];
  const out: LocalVar[] = [];
  const re = /<entry\b([^>]*)\/>/g;
  const body = xml.slice(start, end);
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const a = m[1]!;
    const get = (k: string) => new RegExp(`\\b${k}="([^"]*)"`).exec(a)?.[1];
    const slot = Number(get("stackId")), s = Number(get("startPc")), e = Number(get("endPc"));
    if (Number.isFinite(slot) && Number.isFinite(s) && Number.isFinite(e)) out.push({ name: unescape(get("name") ?? "?"), slot, start: codePc(prg, s), end: codePc(prg, e) });
  }
  return out;
}

const apiCache = new Map<string, Map<number, string>>();
export function apiSymbols(deviceId: string): Map<number, string> {
  let m = apiCache.get(deviceId);
  if (m) return m;
  const f = join(ciqHome(), "Devices", deviceId, `${deviceId}.api.debug.xml`);
  m = existsSync(f) ? readSymbolTable(readFileSync(f, "utf8")) : new Map();
  apiCache.set(deviceId, m);
  return m;
}

export function enrichPrg(prg: Prg, prgPath: string | null, deviceId: string, bundled?: Map<number, string>) {
  const add = (id: number, name: string) => {
    if (!prg.symbols.has(id)) prg.symbols.set(id, name);
    if (!prg.symbolIds.has(name)) prg.symbolIds.set(name, id);
  };
  const dbg = prgPath ? `${prgPath}.debug.xml` : null;
  if (dbg && existsSync(dbg)) {
    const xml = readFileSync(dbg, "utf8");
    for (const [id, name] of readSymbolTable(xml)) add(id, name);
    if (prg.lines.length === 0 || prg.lines.some((l) => /^\?\d+$/.test(l.file))) prg.lines = readLines(xml, prg);
    prg.locals = readLocals(xml, prg);
  }
  for (const [id, name] of bundled ?? apiSymbols(deviceId)) add(id, name);
  if (!bundled && !prg.symbolIds.has("Toybox_Application")) for (const [id, name] of harvestedApiSymbols()) add(id, name);
  nameModules(prg, add);
}

// A release PRG alone doesn't name "globals/Rez", but the field that holds it in "globals" is the API's own symbol Rez.
function nameModules(prg: Prg, add: (id: number, name: string) => void) {
  const modules = new Map([...prg.classdefs.values()].filter((c) => c.moduleSym).map((c) => [c.moduleSym, c]));
  const named = new Set([prg.symbolIds.get("globals") ?? 0]);
  for (const id of named) {
    for (const f of modules.get(id)?.fields ?? []) {
      const name = prg.symbols.get(f.sym);
      if (f.type !== VT.MODULE || name === undefined) continue;
      add(f.value, `${prg.symbols.get(id)}/${name}`);
      named.add(f.value);
    }
  }
}

// The full API symbol table (including generated names like
// "Toybox_Application") is only in the SYMBOLS section of a *debug* PRG.
// Build a tiny app once per SDK and cache what it carries.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { parsePrg } from "./reader.ts";
import { Canvas } from "../gfx/canvas.ts";
import { DEFAULT_DEVICE, sdkPath } from "../sim/profile.ts";
import { ensureDevKey } from "../build/keys.ts";

let harvested: Map<number, string> | null = null;
export function harvestedApiSymbols(): Map<number, string> {
  if (harvested) return harvested;
  const sdk = sdkPath();
  const ver = sdk.split("/").pop()!;
  const cacheDir = join(import.meta.dir, "..", "..", ".cache");
  const cacheFile = join(cacheDir, `api-symbols-${ver}.json`);
  if (existsSync(cacheFile)) {
    harvested = new Map(JSON.parse(readFileSync(cacheFile, "utf8")) as [number, string][]);
    return harvested;
  }
  mkdirSync(cacheDir, { recursive: true });
  // perf-suite workers can all get here at once in a fresh clone, so each builds in its own folder.
  const dir = mkdtempSync(join(cacheDir, "harvest-"));
  mkdirSync(join(dir, "source"), { recursive: true });
  writeFileSync(
    join(dir, "manifest.xml"),
    `<?xml version="1.0"?><iq:manifest version="3" xmlns:iq="http://www.garmin.com/xml/connectiq"><iq:application id="0f1e2d3c4b5a69788796a5b4c3d2e1f0" type="watch-app" name="@Strings.N" entry="HApp" launcherIcon="@Drawables.I" minApiLevel="1.0.0"><iq:products><iq:product id="${DEFAULT_DEVICE}"/></iq:products><iq:permissions/><iq:languages/><iq:barrels/></iq:application></iq:manifest>`,
  );
  writeFileSync(join(dir, "monkey.jungle"), "project.manifest = manifest.xml\n");
  mkdirSync(join(dir, "resources"), { recursive: true });
  writeFileSync(join(dir, "resources", "d.xml"), `<resources><drawables><bitmap id="I" filename="i.png"/></drawables><strings><string id="N">H</string></strings></resources>`);
  writeFileSync(join(dir, "resources", "i.png"), new Canvas(65, 65, false).toPNG());
  writeFileSync(
    join(dir, "source", "HApp.mc"),
    `import Toybox.Application;\nimport Toybox.WatchUi;\nclass HApp extends Application.AppBase {\n function initialize() { AppBase.initialize(); }\n function getInitialView() { return [new WatchUi.View()]; }\n}\n`,
  );
  const out = join(dir, "H.prg");
  execFileSync(join(sdk, "bin", "monkeyc"), ["-f", join(dir, "monkey.jungle"), "-d", DEFAULT_DEVICE, "-o", out, "-y", ensureDevKey()], { stdio: "pipe" });
  const prg = parsePrg(new Uint8Array(readFileSync(out)));
  harvested = new Map([...prg.symbols].filter(([id]) => id >= 0x800000));
  const finished = join(dir, "symbols.json");
  writeFileSync(finished, JSON.stringify([...harvested]));
  renameSync(finished, cacheFile);
  rmSync(dir, { recursive: true });
  return harvested;
}
