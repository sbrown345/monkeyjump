import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildCold } from "../src/build/build.ts";

const ROOT = join(import.meta.dir, "..");

/** Apps that several test files run, and the name of each one's PRG. */
const SHARED = {
  "controller": "Link",
  "demos/duat": "Duat",
  "demos/floodlit": "Floodlit",
  "demos/raycrawl": "Ray",
  "demos/station": "Station",
  "demos/skylark": "Skylark",
  "demos/steps": "Steps",
  "demos/sunflower": "Impasto",
  "demos/tinker": "Tinker",
  "demos/tictactoe": "TicTacToe",
  "demos/undercroft": "Undercroft",
  "fixtures/aa": "Aa",
  "fixtures/barrel": "Barrel",
  "fixtures/basic": "Basic",
  "fixtures/cases": "Cases",
  "fixtures/complications": "Cx",
  "fixtures/edges": "Edges",
  "fixtures/extcode": "Ext",
  "fixtures/findings": "Findings",
  "fixtures/fontsheet": "FontSheet",
  "fixtures/fractions": "Fractions",
  "fixtures/fullpool": "Full",
  "fixtures/hazards": "Hazard",
  "fixtures/initorder": "Outer.Init",
  "fixtures/leaks": "Leak",
  "fixtures/fivebits": "FiveBits",
  "fixtures/motion": "Motion",
  "fixtures/packing": "Packing",
  "fixtures/pageinput": "PageInput",
  "fixtures/pooldraw": "PoolDraw",
  "fixtures/processes": "Proc",
  "fixtures/recording": "Rec",
  "fixtures/service": "Service",
  "fixtures/semantics": "Sem",
  "fixtures/sound": "Sound",
  "fixtures/textpicker": "Text",
  "fixtures/unittests": "Ut",
  "fixtures/verify": "Vault",
  "fixtures/voice": "Voice",
  "fixtures/watchdata": "WatchData",
  "fixtures/web": "Web",
  "fixtures/zones": "Zones",
  "lab/drag": "MJDrag",
  "lab/finger": "MJFinger",
  "lab/hold": "Hold",
  "fixtures/stored-images": "StoredImages",
  "lab/lifecycle": "Life",
  "lab/mix": "Mix",
} as const;
export type SharedApp = keyof typeof SHARED;
export const SHARED_APPS = Object.keys(SHARED) as SharedApp[];

const prgPath = (app: SharedApp) => join(ROOT, app, "bin", `${SHARED[app]}.prg`);

export function isBuilt(app: SharedApp): boolean {
  const prg = prgPath(app);
  if (!existsSync(prg)) return false;
  const inputs = readdirSync(join(ROOT, app), { recursive: true, encoding: "utf8" }).filter((p) => !/^bin(\/|$)/.test(p));
  const builtMs = statSync(prg).mtimeMs;
  return inputs.every((p) => {
    const st = statSync(join(ROOT, app, p));
    return st.isDirectory() || st.mtimeMs <= builtMs;
  });
}

/**
 * The app's PRG, built only when its source is newer. Test files run at the
 * same time and monkeyc writes in place, so test/run.ts builds these first
 * and no test may rebuild one: build a changed copy, or pass another `out`.
 */
export function sharedPrg(app: SharedApp): string {
  const out = prgPath(app);
  if (!isBuilt(app)) {
    const r = buildCold(dirname(dirname(out)), { out });
    if (!r.ok) throw new Error(`${app}: ${r.raw}`);
  }
  return out;
}

if (import.meta.main) sharedPrg(process.argv[2] as SharedApp);
