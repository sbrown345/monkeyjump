import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { sdkPath } from "../sim/profile.ts";

const IMAGE = "mj-garmin-sim";
const CONTAINERFILE_DIR = join(import.meta.dir, "..", "..", "tools", "garmin-sim");
const MACOS_SIMULATOR = "ConnectIQ.app/Contents/MacOS/simulator";
const START_MS = 30_000;
const FIRST_MONKEYDO_PORT = 1234;

export const linuxSimulator = (sdk = sdkPath()) => join(sdk, "bin", "simulator");
const simulatorProcess = () => (process.platform === "darwin" ? MACOS_SIMULATOR : linuxSimulator());
const regexLiteral = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function missingLibraries(simulator = linuxSimulator()): string[] {
  const out = spawnSync("ldd", [simulator], { encoding: "utf8" }).stdout ?? "";
  return [...out.matchAll(/^\s*(\S+) => not found/gm)].map((m) => m[1]!);
}

export const hasPodman = () => spawnSync("podman", ["--version"]).status === 0;

function buildImage() {
  if (spawnSync("podman", ["image", "exists", IMAGE]).status === 0) return;
  console.error("building the container for Garmin's simulator (once, a few minutes)");
  const r = spawnSync("podman", ["build", "-t", IMAGE, CONTAINERFILE_DIR], { encoding: "utf8", maxBuffer: 64 << 20 });
  if (r.status !== 0) throw new Error(`podman couldn't build the container for Garmin's simulator:\n${r.stderr.trim().split("\n").slice(-5).join("\n")}`);
}

const XVFB_RUN = ["xvfb-run", "-a", "-s", "-screen 0 900x1100x24"];
const allowedProcessors = () => /^Cpus_allowed_list:\s*(\S+)$/m.exec(readFileSync("/proc/self/status", "utf8"))![1]!;
const hasDisplay = () => Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
const hasXvfbRun = () => spawnSync("sh", ["-c", "command -v xvfb-run"]).status === 0;

function startOnLinux(stderr: number): ChildProcess {
  const simulator = linuxSimulator();
  const missing = missingLibraries(simulator);
  const own = { detached: true, stdio: ["ignore", "ignore", stderr] as ["ignore", "ignore", number] };
  if (!missing.length) {
    if (hasDisplay()) return spawn(simulator, [], own);
    if (!hasXvfbRun()) throw new Error("Garmin's simulator needs a display: set DISPLAY, or install xvfb (apt install xvfb) and mj runs it on a virtual one");
    return spawn(XVFB_RUN[0]!, [...XVFB_RUN.slice(1), simulator], own);
  }
  if (!hasPodman()) throw new Error(`Garmin's simulator needs ${missing.join(", ")}, which this system lacks. Install podman and mj runs it in a container`);
  buildImage();
  const ciq = join(homedir(), ".Garmin");
  const sdk = sdkPath();
  // Podman starts a container on every processor, even when mj was started on only a few.
  const onSameProcessors = ["taskset", "-c", allowedProcessors()];
  return spawn("podman", [
    "run", "--rm", "--init", "--net=host", "-e", `HOME=${homedir()}`, "-v", `${ciq}:${ciq}:O`,
    ...(sdk.startsWith(ciq) ? [] : ["-v", `${sdk}:${sdk}:ro`]),
    IMAGE, ...onSameProcessors, ...XVFB_RUN, simulator,
  ], own);
}

async function listening(port: number): Promise<boolean> {
  try {
    (await Bun.connect({ hostname: "127.0.0.1", port, socket: { data() {} } })).end();
    return true;
  } catch {
    return false;
  }
}

export async function ensureGarminSim(): Promise<void> {
  if (spawnSync("pgrep", ["-f", regexLiteral(simulatorProcess())]).status === 0) return;
  if (process.platform === "darwin") {
    spawn("open", [join(sdkPath(), "bin", "ConnectIQ.app")], { detached: true, stdio: "ignore" }).unref();
    await Bun.sleep(4000);
    return;
  }
  const errDir = mkdtempSync(join(tmpdir(), "mj-garmin-sim-"));
  const errFile = join(errDir, "stderr.err");
  const err = openSync(errFile, "w");
  try {
    const sim = startOnLinux(err);
    sim.unref();
    const t0 = Date.now();
    while (sim.exitCode === null && Date.now() - t0 < START_MS && !(await listening(FIRST_MONKEYDO_PORT))) await Bun.sleep(250);
    if (sim.exitCode !== null) {
      const text = readFileSync(errFile, "utf8").trim();
      throw new Error(`Garmin's simulator (${simulatorProcess()}) exited with code ${sim.exitCode}${text ? `: ${text}` : ""}`);
    }
  } finally {
    closeSync(err);
    rmSync(errDir, { recursive: true, force: true });
  }
}

export async function stopGarminSim() {
  spawnSync("pkill", ["-f", regexLiteral(simulatorProcess())]);
  await Bun.sleep(1500);
}
