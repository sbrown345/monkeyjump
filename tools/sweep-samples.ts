// Build and run many Connect IQ projects in monkeyjump; report what breaks.
//
//   bun tools/sweep-samples.ts [filter]                 the SDK's samples
//   bun tools/sweep-samples.ts --root DIR [filter]      every project under DIR
//                                                       (a folder with manifest.xml)
//
// SDK samples are copied to out/sweep/sdk/<name>; projects under --root are
// built in place (they often reach shared code by relative path), into
// bin/mj-sweep.prg. Each gets the fenix 9 Pro added to its manifest if
// missing, is built (with type checks off if the strict build fails), run
// for 4 s with a few presses, and screenshotted to out/visuals/<set>/.
// The table goes to out/sweep/<set>/report.json.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { DEFAULT_DEVICE, sdkPath } from "../src/sim/profile.ts";
import { Session } from "../src/session.ts";

const ROOT = join(import.meta.dir, "..");
const args = process.argv.slice(2);
const ri = args.indexOf("--root");
const root = ri >= 0 ? resolve(args[ri + 1]!) : null;
if (ri >= 0) args.splice(ri, 2);
const filter = args[0] ? new RegExp(args[0], "i") : null;
const set = root ? basename(root) : "sdk";
const OUT = join(ROOT, "out", "sweep", set);
const SHOTS = join(ROOT, "out", "visuals", set);
mkdirSync(OUT, { recursive: true });
mkdirSync(SHOTS, { recursive: true });

// Project folders: SDK samples, or every manifest.xml under --root (not in
// build output or dependencies).
function projects(): { name: string; dir: string; copy: boolean }[] {
  if (!root) return readdirSync(join(sdkPath(), "samples")).sort().map((n) => ({ name: n, dir: join(sdkPath(), "samples", n), copy: true }));
  const out: { name: string; dir: string; copy: boolean }[] = [];
  const walk = (d: string) => {
    let entries: string[];
    try {
      entries = readdirSync(d);
    } catch {
      return;
    }
    if (entries.includes("manifest.xml") && entries.some((e) => e.endsWith(".jungle"))) out.push({ name: relative(root, d).replace(/[/\\]/g, "__"), dir: d, copy: false });
    for (const e of entries) {
      if (["node_modules", "bin", "gen", ".git", "build-mir"].includes(e)) continue;
      const p = join(d, e);
      try {
        if (statSync(p).isDirectory()) walk(p);
      } catch {}
    }
  };
  walk(root);
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

type Row = { name: string; dir: string; type?: string; build: string; typecheck0?: boolean; run?: string; frames?: number; warnings?: string[]; firstLines?: string[]; shot?: string };
const rows: Row[] = [];
for (const p of projects()) {
  if (filter && !filter.test(p.name)) continue;
  let dir = p.dir;
  if (p.copy) {
    dir = join(OUT, p.name);
    rmSync(dir, { recursive: true, force: true });
    cpSync(p.dir, dir, { recursive: true });
  }
  const man = join(dir, "manifest.xml");
  let m = readFileSync(man, "utf8");
  const type = /type="([^"]+)"/.exec(m)?.[1];
  if (!m.includes(`"${DEFAULT_DEVICE}"`)) {
    m = m.replace(/(<iq:products>)/, `$1<iq:product id="${DEFAULT_DEVICE}"/>`);
    writeFileSync(man, m);
  }
  const out = join(dir, "bin", p.copy ? `${p.name}.prg` : "mj-sweep.prg");
  let b = await buildAsync(dir, { device: DEFAULT_DEVICE, out });
  let tc0 = false;
  if (!b.ok) {
    const b0 = await buildAsync(dir, { device: DEFAULT_DEVICE, out, typecheck: 0 });
    if (b0.ok) {
      b = b0;
      tc0 = true;
    }
  }
  if (!b.ok) {
    rows.push({ name: p.name, dir, type, build: `FAILED: ${(b.errors[0] ? `${b.errors[0].file ? basename(b.errors[0].file) + ":" + b.errors[0].line + " " : ""}${b.errors[0].message}` : b.raw.slice(-200)).slice(0, 180)}` });
    console.log(`${p.name.padEnd(44)} build failed: ${rows[rows.length - 1]!.build.slice(8, 120)}`);
    continue;
  }
  const row: Row = { name: p.name, dir, type, build: "ok", typecheck0: tc0 || undefined };
  try {
    const s = new Session(b.prg, { deviceId: DEFAULT_DEVICE });
    s.start();
    s.run("wait 2s; press enter; wait 1s; press down; wait 1s");
    const c = s.sim.crash;
    row.run = c ? `CRASH ${c.kind}: ${c.detail} (${c.stack[0] ?? "?"})` : s.sim.exited ? "exited" : "ok";
    row.frames = s.sim.frameCount;
    row.warnings = [...new Set(s.sim.warnings.map((w) => `${w.kind}: ${w.text.slice(0, 140)}`))].slice(0, 5);
    row.firstLines = s.sim.log.slice(0, 3).map((l) => l.text.slice(0, 100));
    const shot = join(SHOTS, `${p.name}.png`);
    s.shot(shot);
    row.shot = shot;
  } catch (e) {
    row.run = `SIMULATOR ERROR: ${(e as Error).message.slice(0, 160)}`;
  }
  rows.push(row);
  console.log(`${p.name.padEnd(44)} ${(row.type ?? "").padEnd(12)} ${row.run}${row.warnings?.length ? `  [${row.warnings.length} warnings]` : ""}`);
}
writeFileSync(join(OUT, "report.json"), JSON.stringify(rows, null, 2));
console.log(`\n${rows.length} projects: ${rows.filter((r) => r.build === "ok").length} built, ${rows.filter((r) => r.run === "ok").length} ran without a crash. Report: ${join(OUT, "report.json")}`);
if (existsSync(join(ROOT, "out", "sdk-samples"))) console.log("(the old out/sdk-samples folder is no longer used)");
