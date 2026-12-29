import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildAsync } from "../build/build.ts";
import { USER_KEY } from "../build/keys.ts";
import { Session } from "../session.ts";
import { firmwareNotice } from "../device/firmware.ts";
import { ciqHome, DEFAULT_DEVICE, deviceInstalled, formatButtons, formatTier, loadProfile, MEASURED_DEVICE, sdkPath, timingsFrom } from "../sim/profile.ts";
import { hasPodman, linuxSimulator, missingLibraries } from "../tools/garmin-sim.ts";
import { newApp } from "./new.ts";
import { appDir, chooseDevice } from "./project.ts";

export type CheckStatus = "ok" | "warn" | "fail";

export interface Check {
  name: string;
  status: CheckStatus;
  detail: string;
  fix?: string;
}

const ROOT = resolve(import.meta.dir, "..", "..");
const ok = (name: string, detail: string): Check => ({ name, status: "ok", detail });
const warn = (name: string, detail: string, fix: string): Check => ({ name, status: "warn", detail, fix });
const fail = (name: string, detail: string, fix: string): Check => ({ name, status: "fail", detail, fix });

function run(cmd: string, ...args: string[]): { ok: boolean; out: string } {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 20_000 });
  return { ok: !r.error && r.status === 0, out: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() };
}

function realpath(path: string): string | null {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
}

function checkSdk(): Check {
  let sdk: string;
  try {
    sdk = sdkPath();
  } catch {
    return fail("sdk", "no Connect IQ SDK found", "install it with Garmin's SDK Manager, or set CIQ_SDK to its folder");
  }
  if (!existsSync(join(sdk, "bin", "monkeyc"))) return fail("sdk", `${sdk} has no bin/monkeyc`, "reinstall the SDK with Garmin's SDK Manager, or point CIQ_SDK at a complete one");
  return ok("sdk", sdk);
}

function checkJava(): Check {
  const r = run("java", "-version");
  if (!r.ok) return fail("java", "java isn't on PATH", "install JDK 21 (monkeyc runs on Java)");
  const major = Number(/version "(?:1\.)?(\d+)/.exec(r.out)?.[1] ?? 0);
  if (major > 21) return warn("java", `Java ${major}`, "install JDK 21: on Java 24 and later the warm compiler can't start, so every build runs cold (1-3 s instead of under 1 s)");
  if (major < 11) return fail("java", `Java ${major || "of unknown version"}`, "install JDK 21: monkeyc needs Java 11 or later");
  return ok("java", `Java ${major}`);
}

function installedWatches(): string[] {
  const dir = join(ciqHome(), "Devices");
  return existsSync(dir) ? readdirSync(dir).filter(deviceInstalled).sort() : [];
}

function checkDevices(ids: string[]): Check[] {
  const dir = join(ciqHome(), "Devices");
  if (!ids.length) return [fail("devices", `none in ${dir}`, "download your watches in Garmin's SDK Manager")];
  const checks = [ok("devices", `${ids.length} installed: ${ids.join(", ")}`)];
  if (!ids.includes(MEASURED_DEVICE)) checks.push(warn("devices", `${MEASURED_DEVICE}, the measured watch, isn't installed`, `download ${MEASURED_DEVICE} in Garmin's SDK Manager: its costs are the ones every timing uses`));
  if (!existsSync(join(ciqHome(), "Fonts"))) checks.push(fail("fonts", `no ${join(ciqHome(), "Fonts")}`, "download the device fonts in Garmin's SDK Manager: mj draws text with them"));
  else if (ids.includes(MEASURED_DEVICE)) checks.push(checkTimings());
  return checks;
}

function checkTimings(): Check {
  const profile = loadProfile(MEASURED_DEVICE);
  const notice = firmwareNotice(profile);
  return notice ? warn("timings", timingsFrom(profile), notice) : ok("timings", timingsFrom(profile));
}

function checkKey(): Check {
  const chosen = process.env.CIQ_KEY;
  if (chosen) return existsSync(chosen) ? ok("signing key", `${chosen} (CIQ_KEY)`) : fail("signing key", `CIQ_KEY names ${chosen}, which doesn't exist`, "point CIQ_KEY at your developer key, or unset it");
  if (existsSync(USER_KEY)) return ok("signing key", USER_KEY);
  return warn("signing key", `no ${USER_KEY} yet: the first build makes one`, "if a watch already has apps you pushed from another computer, copy that computer's key here first, or their stored data is lost on the next push");
}

function checkDeps(): Check {
  if (existsSync(join(ROOT, "node_modules", "tz-lookup"))) return ok("dependencies", "node_modules installed");
  return fail("dependencies", `no node_modules in ${ROOT} (mj test workers fail without it)`, `run \`bun install\` in ${ROOT}`);
}

function checkPath(): Check {
  const found = Bun.which("mj");
  if (!found) return warn("mj on PATH", "not found", `run \`bun link\` in ${ROOT}`);
  const want = join(ROOT, "src", "cli.ts");
  const target = realpath(found);
  if (target === want) return ok("mj on PATH", `${found} -> this checkout`);
  try {
    const head = readFileSync(found, "utf8").slice(0, 512);
    if (head.startsWith("#!") && head.includes(want)) return ok("mj on PATH", `${found} -> this checkout (wrapper)`);
  } catch {}
  return warn("mj on PATH", `${found} -> ${target ?? "?"}, not this checkout (${ROOT})`, `run \`bun link\` in the checkout you want every app to use`);
}

function checkSkill(): Check {
  const inProject = [".claude", ".agents"].map((dir) => join(process.cwd(), dir, "skills", "monkeyjump")).find(existsSync);
  const dirs = [join(homedir(), ".claude", "skills"), join(homedir(), ".agents", "skills"), join(homedir(), ".gemini", "config", "skills")];
  const want = join(ROOT, "skills", "monkeyjump");
  const links = dirs.map((dir) => ({ dir, link: join(dir, "monkeyjump"), target: realpath(join(dir, "monkeyjump")) }));
  const matched = links.filter((l) => l.target === want);
  const wrong = links.filter((l) => l.target && l.target !== want);
  if (matched.length && !wrong.length) return ok("skill", `${matched.map((l) => l.link).join(", ")} -> this checkout`);
  if (wrong.length) {
    const fix = wrong.map((l) => `mkdir -p "${l.dir}" && ln -sfn "${want}" "${l.link}"`).join(" && ");
    return warn("skill", wrong.map((l) => `${l.link} -> ${l.target}, not this checkout`).join("; "), fix);
  }
  if (inProject) return ok("skill", `${inProject}, for this project only`);
  const fix = `mkdir -p ${dirs.map((d) => `"${d}"`).join(" ")} && ${links.map((l) => `ln -sfn "${want}" "${l.link}"`).join(" && ")}`;
  return warn("skill", `no monkeyjump skill in ~/.claude/skills, ~/.agents/skills or ~/.gemini/config/skills, so agents in other repos don't know mj`, fix);
}

function checkGarminSimulator(): Check {
  const name = "garmin simulator";
  const why = "only mj diff and mj fuzz need it";
  let sdk: string;
  try {
    sdk = sdkPath();
  } catch {
    return warn(name, "no SDK", "see the sdk check");
  }
  if (process.platform === "darwin") {
    return existsSync(join(sdk, "bin", "ConnectIQ.app")) ? ok(name, "ConnectIQ.app") : warn(name, "no ConnectIQ.app in the SDK", `reinstall the SDK (${why})`);
  }
  const bin = linuxSimulator(sdk);
  if (!existsSync(bin)) return warn(name, `no ${bin}`, `reinstall the SDK (${why})`);
  const missing = missingLibraries(bin);
  if (missing.length) {
    return hasPodman() ? ok(name, `${bin}, in a podman container (this system lacks ${missing.join(", ")})`) :
      warn(name, `can't start: missing ${missing.join(", ")}`, `install podman, and mj runs it in a container; ${why}`);
  }
  return ok(name, bin);
}

const GVFS_MTP = ["/usr/lib/gvfsd-mtp", "/usr/lib/gvfs/gvfsd-mtp", "/usr/libexec/gvfsd-mtp", "/usr/lib/x86_64-linux-gnu/gvfs/gvfsd-mtp", "/usr/lib/aarch64-linux-gnu/gvfs/gvfsd-mtp"];
const LIBMTP_MISSING_EXIT = 4;

function checkWatchLink(): Check {
  const name = "watch over USB";
  const linux = process.platform === "linux";
  if (linux && GVFS_MTP.some(existsSync)) return ok(name, "GVFS MTP: mj uses the file manager's mount of the watch");
  if (!existsSync("/usr/bin/python3")) return warn(name, "no /usr/bin/python3, which mj's MTP tool runs on", linux ? "install python3, or GVFS with its MTP backend (gvfs-mtp)" : "install the Xcode command line tools");
  const probe = spawnSync("/usr/bin/python3", ["-I", join(ROOT, "tools", "mtp.py"), "probe"], { encoding: "utf8", timeout: 20_000 });
  if (probe.status !== LIBMTP_MISSING_EXIT) return ok(name, "libmtp");
  return warn(name, "no libmtp", linux ? "install libmtp (pacman -S libmtp, apt install libmtp9), or GVFS with its MTP backend (gvfs-mtp)" : "brew install libmtp (or nix build nixpkgs#libmtp --no-link)");
}

function smokeWatch(installed: string[]): string | undefined {
  if (installed.includes(DEFAULT_DEVICE)) return DEFAULT_DEVICE;
  return installed.find((d) => !loadProfile(d).gaps.some((g) => /missing system font/.test(g))) ?? installed[0];
}

async function checkSmoke(installed: string[]): Promise<Check> {
  const device = smokeWatch(installed);
  if (!device) return fail("build and run", "no watch installed to build for", "see the devices check");
  const out = mkdtempSync(join(tmpdir(), "mj-doctor-"));
  try {
    const app = newApp(join(out, "app"), { name: "Doctor", devices: [device] });
    const b = await buildAsync(app.dir, { device });
    if (!b.ok) return fail("build and run", `building a new app for ${device} failed: ${b.errors[0]?.message ?? b.raw.split("\n")[0]}`, "fix the sdk, java or devices checks above");
    const s = new Session(b.prg, { deviceId: device }).start();
    s.run("wait 1s; press enter; wait 500ms");
    if (s.sim.crash) return fail("build and run", `the new app crashed on ${device}: ${s.sim.crash.kind}: ${s.sim.crash.detail}`, device === DEFAULT_DEVICE ? "report it: the simulator itself is broken" : `install ${DEFAULT_DEVICE} in Garmin's SDK Manager and run mj doctor again`);
    return ok("build and run", `mj new, built for ${device} in ${b.ms} ms${b.warm ? " (warm)" : ""}, ran and took a button press`);
  } catch (e) {
    return fail("build and run", e instanceof Error ? e.message : String(e), "fix the checks above first");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

function checkApp(target: string): Check[] {
  const dir = appDir(target);
  if (!dir) return [];
  const choice = chooseDevice(dir, undefined);
  const m = choice.manifest;
  if (!m) return [fail("app", `${dir} has no manifest`, "add a manifest.xml, or start from `mj new`")];
  const checks: Check[] = [];
  const missing = m.products.filter((p) => !deviceInstalled(p));
  checks.push(missing.length ? fail("app watches", `not installed: ${missing.join(", ")}`, "download them in Garmin's SDK Manager") : ok("app watches", `${m.products.join(", ")}; mj uses ${choice.device}`));
  if (deviceInstalled(choice.device)) {
    const p = loadProfile(choice.device);
    checks.push(ok("app watch", `${p.name} (${p.id}) ${p.width}x${p.height} ${p.round ? "round" : "rect"} ${p.display.toUpperCase()}, ${p.touch ? "touch" : "no touch"}, buttons: ${formatButtons(p.buttons)}; timings: ${formatTier(p.timingTier)}`));
    for (const gap of p.gaps) checks.push(warn("app watch", `${choice.device}: ${gap}`, /measured profile/.test(gap) ? "compare timings before and after a change; don't quote them as this watch's speed" : /missing system font/.test(gap) ? "mj draws text with them" : "mj can't model this yet: check that part on Garmin's simulator or the watch"));
  }
  if (!existsSync(join(dir, "release.jungle"))) checks.push(warn("release build", "no release.jungle: one build carries the diagnostics everywhere", "split it: skills/monkeyjump/release-build.md"));
  const source = join(dir, "source");
  const mcTexts = existsSync(source) ? readdirSync(source, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".mc")).map((f) => readFileSync(join(source, f), "utf8")) : [];
  const usesSwitch = mcTexts.some((t) => /\bDIAGNOSTICS\b/.test(t));
  if (!usesSwitch) checks.push(warn("diagnostics", "no DIAGNOSTICS switch in source/", "put logs and stats behind it: skills/monkeyjump/release-build.md"));
  if (mcTexts.some((t) => /\bBluetoothLowEnergy\b/.test(t))) {
    checks.push(warn("app gaps", "uses Toybox.BluetoothLowEnergy: real BLE radio isn't simulated", "pass --ble <spec.json> to simulate a peripheral in mj, and check pairing/radio on the watch"));
  }
  return checks;
}

export async function doctor(app?: string): Promise<Check[]> {
  const installed = installedWatches();
  const checks = [ok("bun", Bun.version), checkDeps(), checkSdk(), checkJava(), ...checkDevices(installed), checkPath(), checkSkill(), checkGarminSimulator(), checkWatchLink()];
  if (!checks.some((c) => c.status === "fail")) checks.push(await checkSmoke(installed));
  return [...checks, checkKey(), ...checkApp(app ?? ".")];
}
