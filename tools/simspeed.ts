import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";

const ROOT = join(import.meta.dir, "..");
const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const devices = [DEFAULT_DEVICE, ...(flag("--devices")?.split(",").filter(Boolean) ?? [])];
const only = flag("--only");
const probeSeconds = Number(flag("--probe-seconds") ?? 120);

interface Workload {
  name: string;
  prg: string;
  device: string;
  steps: string[];
}

const PROBE = join(ROOT, "probe", "bin", "MJProbe.prg");
const DEMOS = ["demos/raycrawl/bin/Ray.prg", "demos/afterglow/bin/Afterglow.prg", "demos/duat/bin/Duat.prg", "demos/firebridge/bin/Firebridge.prg", "demos/lantern-camera/bin/Lantern.prg", "demos/mirage/bin/Mirage.prg", "demos/mirage2/bin/Mirage2.prg", "demos/station/bin/Station.prg", "demos/vitrine/bin/Vitrine.prg", "fixtures/aa/bin/Aa.prg", "fixtures/basic/bin/Basic.prg"];
const quarterSeconds = (n: number) => Array.from({ length: n }, () => "wait 250ms");

const workloads: Workload[] = [
  { name: `probe run, first ${probeSeconds} s`, prg: PROBE, device: DEFAULT_DEVICE, steps: quarterSeconds(probeSeconds * 4) },
  { name: "probe look pages", prg: PROBE, device: DEFAULT_DEVICE, steps: ["wait 1s; press up; wait 1s", ...Array.from({ length: 23 }, () => "press up; wait 600ms")] },
  ...devices.flatMap((device) =>
    DEMOS.filter((p) => existsSync(join(ROOT, p))).map((p) => ({ name: `${p.split("/")[1]} on ${device}`, prg: join(ROOT, p), device, steps: [...quarterSeconds(12), "press enter", ...quarterSeconds(12), "press down", ...quarterSeconds(12)] })),
  ),
];

const results: Record<string, { wallS: number; digest: string }> = {};
let total = 0;
for (const w of workloads) {
  if (only && !w.name.includes(only)) continue;
  let simMs = 0;
  let t0 = performance.now();
  const s = new Session(w.prg, { deviceId: w.device }).start();
  simMs += performance.now() - t0;
  const hash = new Bun.CryptoHasher("sha256");
  for (const step of w.steps) {
    t0 = performance.now();
    s.run(step);
    simMs += performance.now() - t0;
    hash.update(new Uint8Array(s.sim.screenshot().px.buffer));
    hash.update(String(s.sim.clock));
  }
  hash.update(s.sim.log.map((l) => `${l.ms} ${l.text}`).join("\n"));
  const wallS = simMs / 1000;
  total += wallS;
  results[w.name] = { wallS: Math.round(wallS * 10) / 10, digest: hash.digest("hex").slice(0, 16) };
  console.log(`${w.name.padEnd(36)} ${wallS.toFixed(1).padStart(6)} s  ${results[w.name]!.digest}`);
}
console.log(`${"total".padEnd(36)} ${total.toFixed(1).padStart(6)} s`);

const write = flag("--write"), check = flag("--check");
if (write) writeFileSync(write, JSON.stringify(results, null, 1) + "\n");
if (check) {
  const before = JSON.parse(readFileSync(check, "utf8")) as typeof results;
  const changed = Object.keys(results).filter((k) => before[k] && before[k].digest !== results[k]!.digest);
  const was = Object.keys(results).reduce((s, k) => s + (before[k]?.wallS ?? 0), 0);
  console.log(`against ${check}: ${was.toFixed(1)} s -> ${total.toFixed(1)} s; ${changed.length ? `CHANGED OUTPUT: ${changed.join(", ")}` : "every screen, clock and log line the same"}`);
  if (changed.length) process.exit(1);
}
