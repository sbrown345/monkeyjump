type Flags = Record<string, string | boolean>;

export type FailureCode = "UNKNOWN_COMMAND" | "UNKNOWN_FLAG" | "USAGE" | "BUILD_FAILED" | "COMMAND_FAILED"
  | "STEP_FAILED" | "APP_CRASH" | "BUDGET_EXCEEDED";

export class CliError extends Error {
  constructor(readonly code: FailureCode, message: string, readonly hint?: string) {
    super(message);
  }
}

export const BOOLEAN_FLAGS = new Set(["json", "quiet", "full", "audio", "release", "profile", "help", "cold", "no-log-file", "phone", "lte", "wall-clock", "allow-http", "offline", "crash", "rebuild", "fresh", "stack-report", "write-perf-baseline", "write-ratchet", "build", "glance", "background", "write", "partial", "new-signer", "replace", "try", "show", "garmin-fonts", "debug", "no-source", "split", "tests", "tilt", "webmcp", "no-webmcp", "draws", "full-pool", "controller", "setup"]);
export const VALUE_FLAGS = new Set(["at", "watches", "actions", "activity", "app", "assume", "ble", "boost", "budget", "by", "cases", "ciq", "compare", "controls", "demo", "depth", "device", "env", "episodes", "fatal", "filter", "fn", "for", "fps", "frames", "from", "full-pool-at", "garmin-from", "get", "jobs", "jungle", "layers", "margin", "name", "measure", "mic", "new-threshold-ms", "only", "out", "page", "peer", "port", "perf-baseline", "pictures", "prg", "ratchet", "rounds", "saves", "secs", "seed", "session", "sheet", "spec", "state", "storage", "timeline", "tolerance-ms", "tolerance-pct", "top", "trace", "trace-frames", "trace-from", "type", "typecheck", "url", "values", "voice", "walk", "watch", "web"]);

export function parseArgs(argv: string[]) {
  const pos: string[] = [];
  const flags: Flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith("--")) {
      const k = a.slice(2);
      if (!BOOLEAN_FLAGS.has(k) && !VALUE_FLAGS.has(k)) {
        const near = suggest(k, [...BOOLEAN_FLAGS, ...VALUE_FLAGS]);
        throw new CliError("UNKNOWN_FLAG", `unknown flag --${k}${near ? ` (did you mean --${near}?)` : ""}`);
      }
      const next = argv[i + 1];
      if ((k === "assume" || k === "state" || k === "peer") && next !== undefined && !next.startsWith("--")) {
        flags[k] = typeof flags[k] === "string" ? `${flags[k]}${k === "state" ? ";" : ","}${next}` : next;
        i++;
      } else if (next !== undefined && !next.startsWith("--") && !BOOLEAN_FLAGS.has(k)) {
        flags[k] = next;
        i++;
      } else if (BOOLEAN_FLAGS.has(k)) flags[k] = true;
      else throw new CliError("USAGE", `--${k} takes a value`);
    } else if (/^-[a-z]$/i.test(a)) throw new CliError("UNKNOWN_FLAG", `unknown flag ${a}`);
    else pos.push(a);
  }
  return { pos, flags };
}

export function suggest(word: string, choices: string[]) {
  return choices.filter((c) => Math.abs(c.length - word.length) <= 2)
    .map((c) => ({ c, distance: editDistance(c, word) }))
    .filter((x) => x.distance <= 2).sort((a, b) => a.distance - b.distance)[0]?.c;
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}

const EVERYWHERE = ["json", "quiet", "boost"];
const LAUNCH = ["ciq", "storage", "seed", "glance", "background", "no-log-file", "web", "phone", "lte", "allow-http", "mic", "activity", "ble", "wall-clock", "state"];
const RUN = [...LAUNCH, "build", "release", "device", "for", "budget", "full", "full-pool-at", "trace", "trace-frames", "trace-from", "timeline", "peer", "assume"];
const WEB_FLAGS = ["name", "controls", "get", "page", "watches", "web", "debug", "no-source", "split", "tests", "tilt", "webmcp", "no-webmcp", "url", "garmin-fonts", "seed", "mic", "state", "ciq", "device", "build", "release", "try"];

interface Use {
  flags: string[];
  // It doesn't take --json, --quiet and --boost too.
  only?: true;
  // The most words it takes after the command. A script takes any number.
  words?: number;
}

const USES: Record<string, Use> = {
  "doctor": { flags: [], words: 1 },
  "new": { flags: ["name", "type", "device", "from"], words: 1 },
  "build": { flags: ["release", "profile", "device", "try", "cold", "typecheck", "jungle", "out"], words: 1 },
  "export": { flags: ["setup", "name", "env", "pictures", "json"], only: true, words: 1 },
  "version": { flags: [], words: 0 },
  "update": { flags: [], only: true, words: 0 },
  "run": { flags: [...RUN, "demo", "name", "garmin-fonts"] },
  "shot": { flags: RUN },
  "record": { flags: [...RUN, "fps", "frames", "audio", "from", "sheet", "layers", "by", "margin", "values"] },
  "perf": { flags: RUN },
  "serve": { flags: ["device", "port", "controller"], only: true, words: 1 },
  "notes": { flags: ["port", "for", "at", "json"], only: true },
  "live": { flags: ["port", "session", "json"], only: true },
  "web": { flags: WEB_FLAGS },
  "play": { flags: ["port"], only: true, words: 2 },
  "replay": { flags: ["voice", "app", "compare", "from", "build", "release", "at", "draws", "json", "quiet", "full", "device"], only: true },
  "test": { flags: ["filter", "jobs", "device", "prg", "typecheck", "no-log-file"], words: 1 },
  "lint": { flags: ["ciq", "device", "stack-report", "perf-baseline", "write-perf-baseline"], words: 1 },
  "eval": { flags: ["device", "for", "out", "typecheck", "json"], only: true },
  "check": { flags: ["device", "secs", "jobs", "full", "spec", "json"], only: true, words: 1 },
  "docs": { flags: ["device", "full", "json"], only: true },
  "has": { flags: ["app", "device", "ciq"] },
  "verify": { flags: [...LAUNCH, "build", "release", "device", "secs", "depth", "walk", "spec", "actions", "saves", "full-pool", "jobs", "out"], words: 1 },
  "diff": { flags: ["secs", "show", "garmin-from", "device"] },
  "fuzz": { flags: ["seed", "rounds", "cases", "fatal", "secs", "device"], words: 0 },
  "fuzz app": { flags: ["seed", "rounds", "episodes", "device"], words: 0 },
  "fuzz watch": { flags: ["fresh", "rebuild", "device"], words: 0 },
  "disasm": { flags: ["fn", "device"], words: 1 },
  "prof": { flags: [...LAUNCH, "build", "release", "device", "assume", "by", "top", "frames", "measure", "compare", "watch", "ratchet", "write-ratchet", "tolerance-pct", "tolerance-ms", "new-threshold-ms"] },
  "perf-suite": { flags: ["jobs", "only", "write", "device"], words: 1 },
  "profile": { flags: ["device"], words: 0 },
  "similar": { flags: [], words: 1 },
  "device": { flags: [], words: 0 },
  "device wait": { flags: [], words: 1 },
  "device ls": { flags: [], words: 1 },
  "device push": { flags: ["new-signer", "replace"], words: 1 },
  "device installed": { flags: [], words: 0 },
  "device put": { flags: [], words: 3 },
  "device pull": { flags: [], words: 2 },
  "device get": { flags: [], words: 2 },
  "device logs": { flags: [], words: 2 },
  "device crashes": { flags: [], words: 1 },
  "device touch": { flags: [], words: 2 },
  "device del": { flags: [], words: 1 },
  "probe": { flags: [], words: 0 },
  "probe build": { flags: ["device"], words: 0 },
  "probe push": { flags: ["rebuild", "device"], words: 0 },
  "probe read": { flags: ["partial", "prg", "rebuild", "device"], words: 1 },
  "probe compare": { flags: ["partial", "prg", "rebuild", "device"], words: 1 },
  "probe sim": { flags: ["rebuild", "device"], words: 0 },
  "probe cards": { flags: ["out", "rebuild", "device"], words: 0 },
  "probe risky": { flags: ["device"], words: 1 },
  "probe read-risky": { flags: ["device"], words: 1 },
  "lab": { flags: ["device", "crash"] },
  "lab build": { flags: ["device", "crash", "from"] },
  "lab push": { flags: ["device", "crash", "from"] },
  "lab read": { flags: ["device", "crash", "offline"] },
  "lab read cadence": { flags: ["from", "write", "device"], words: 0 },
  "lab read loads": { flags: ["from", "write", "device"], words: 0 },
};

const NEEDS: Record<string, [flag: string, needs: string][]> = {
  "export": [["name", "setup"]],
  "run": [["name", "demo"], ["garmin-fonts", "demo"], ["release", "build"]],
  "shot": [["release", "build"]],
  "record": [["release", "build"]],
  "perf": [["release", "build"]],
  "prof": [["release", "build"]],
  "verify": [["release", "build"]],
};

export function usage(cmd: string, pos: string[]) {
  const path = [`${cmd} ${pos[0]} ${pos[1]}`, `${cmd} ${pos[0]}`, cmd].find((p) => Object.hasOwn(USES, p)) ?? cmd;
  const use = USES[path] ?? { flags: [] };
  return { path, words: use.words, takes: [...use.flags, ...(use.only ? [] : EVERYWHERE)] };
}

export function checkArgs(cmd: string, pos: string[], flags: Flags) {
  const { path, words, takes } = usage(cmd, pos);
  const refuse = (message: string) => new CliError("USAGE", message, `Try mj help ${path}`);
  const extra = Object.keys(flags).filter((f) => !takes.includes(f)).join(", --");
  if (extra) throw refuse(cmd === "web" ? `mj web can't put --${extra} in a page; it takes ${takes.map((f) => `--${f}`).join(", ")}` : `mj ${path} takes no --${extra}`);
  const left = words === undefined ? [] : pos.slice(path.split(" ").length - 1 + words);
  if (left.length) throw refuse(`mj ${path} doesn't take ${left.map((w) => JSON.stringify(w)).join(" ")}`);
  for (const [flag, needs] of NEEDS[cmd] ?? []) if (flags[flag] !== undefined && flags[needs] === undefined) throw refuse(`--${flag} needs --${needs}`);
}
