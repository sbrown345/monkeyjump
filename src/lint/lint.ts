// `mj lint`: static checks on a compiled app, aimed at the things that went
// wrong on a real fenix 9 Pro but looked fine in Garmin's simulator.

import { apiHas, cmpVersion, loadApi } from "../api/apimir.ts";
import { lintArity } from "./arity.ts";
import { instructionSize } from "../prg/disasm.ts";
import { loadProfile, type Profile } from "../sim/profile.ts";
import { isReleaseBuild, lineFor, prgHasPermission, type Prg } from "../prg/reader.ts";
import { OP } from "../vm/vm.ts";
import { analyzeBytecode } from "./bytecode.ts";
import { lintHidden } from "./hidden.ts";
import { lintPerformance, type PerfFinding } from "./perf.ts";
import { lintReleasePrintln, lintUpdateCalls } from "./reach.ts";
import { lintStack } from "./stack.ts";
import { lintStoreSize } from "./store-size.ts";
import { lintWeb, type Instr } from "./web.ts";

export interface Finding {
  severity: "error" | "warn" | "info";
  rule: string;
  at?: string;
  message: string;
}

export const findingLine = (f: Finding) => `${f.severity.padEnd(5)} ${f.rule.padEnd(18)} ${f.at ? f.at + "  " : ""}${f.message}`;

// Measured on the user's fenix 9 Pro 51mm unless noted.
const HAZARDS: Record<string, { rule: string; severity: Finding["severity"]; message: string }> = {
  "Sensor.getInfo": {
    rule: "slow-sensor-read",
    severity: "warn",
    message: "Sensor.getInfo() stalls 75-110 ms on the watch (accelerometer read); the Garmin simulator charges nothing. Avoid it in onUpdate/timer paths, or space reads out.",
  },
  "Sensor.registerSensorDataListener": {
    rule: "sensor-listener",
    severity: "info",
    message: "The watch refuses a :period under 1 s, treats period 0 as 1 s (Garmin's simulator never calls back then), delivers one batch per second, and allows only one listener.",
  },
  "Attention.playTone": {
    rule: "sound-start-cost",
    severity: "info",
    message: "Starting a tone blocked 20-240 ms on the watch; the Garmin simulator queues tones and plays them one by one instead.",
  },
  "Audio.Output.play": {
    rule: "sound-start-cost",
    severity: "info",
    message: "Each Audio.Output.play blocks ~80 ms (240 ms when resuming mid-file); any sound playing slows the app ~15-20% on the watch. One source at a time.",
  },
  "Graphics.BitmapTexture": {
    rule: "texture-fill",
    severity: "info",
    message: "(mj run warns at runtime when a textured fill is large.) A full-screen fill with a tiny (6x3) BitmapTexture every frame hung a fenix 9 Pro until a LIGHT-button reset (Sprite Lab, Nov 2026). Keep textured fills small, or bake the effect into a bitmap.",
  },
  "Timer.Timer": {
    rule: "timer",
    severity: "info",
    message: "The fastest timer is 50 ms (20 fps); there is a limit on running timers (3 assumed; exceeding it is a fatal Too Many Timers Error).",
  },
  "Application.Storage": {
    rule: "persisted-state",
    severity: "info",
    message: "Values saved in Storage survive reinstall-free relaunches: a saved setting that crashes the app crashes it on every launch. Test with `mj run --storage s.json` then relaunch.",
  },
};

// The compiler's name for a private member: <globals/Shop/<>mTown>.
export const PRIVATE_NAME = /<globals\/[^<>]*<>([^<>]+)>/g;

interface LintOptions {
  ciq: string;
  device?: string;
  profile?: Profile;
  stackReport?: boolean;
}

export function lint(prg: Prg, opts: LintOptions): Finding[] {
  return lintReport(prg, opts).findings;
}

export function lintReport(prg: Prg, opts: LintOptions): { findings: Finding[]; perf: PerfFinding[] } {
  const api = loadApi();
  const out: Finding[] = [];
  const sym = (id: number) => prg.symbols.get(id) ?? "";
  const code = prg.code;
  const dv = new DataView(code.buffer, code.byteOffset, code.byteLength);
  const seen = new Set<string>();
  const usedModules = new Set<string>();
  const membersUsed = new Map<string, Set<string>>();
  const where = whereFor(prg);
  const modPath = (name: string): string | null => {
    const n = name.replace(/^Toybox_/, "").replace(/_/g, ".");
    if (api.scopes[`Toybox.${n}`]) return `Toybox.${n}`;
    return null;
  };
  let pc = 0;
  const instrs: Instr[] = [];
  while (pc < code.length) {
    const op = code[pc]!;
    if (op === OP.FINDFIELD) {
      const mod = modPath(sym(dv.getUint32(pc + 1)));
      const member = sym(dv.getUint32(pc + 5));
      if (mod) {
        const path = mod.replace(/^Toybox\./, "");
        usedModules.add(path.split(".")[0]!);
        usedModules.add(path);
        if (member) membersUsed.set(path, (membersUsed.get(path) ?? new Set()).add(member));
        if (member && api.scopes[`${mod}.${member}`]) usedModules.add(`${path}.${member}`);
      }
      if (mod && member) {
        const key = `${mod.replace(/^Toybox\./, "")}.${member}`;
        if (!apiHas(api, mod, member, opts.ciq)) {
          const info = api.scopes[mod]?.[member];
          const k = `api:${key}`;
          if (!seen.has(k)) {
            seen.add(k);
            out.push({
              severity: info ? "warn" : "info",
              rule: "api-level",
              at: where(pc),
              message: info
                ? `${mod}.${member} needs API ${info.minSdk}; the target runs ${opts.ciq}. Unless it sits behind a \`has\` check (lint cannot see guards), it crashes with Symbol Not Found there.`
                : `${mod}.${member} is not in the API declarations for this SDK.`,
            });
          }
        }
        const h = HAZARDS[key] ?? HAZARDS[`${mod.replace(/^Toybox\./, "")}`];
        if (h) {
          const k = `${h.rule}:${where(pc)}`;
          if (!seen.has(k)) {
            seen.add(k);
            out.push({ severity: h.severity, rule: h.rule, at: where(pc), message: h.message });
          }
        }
      }
    }
    if (op === OP.GETFIELDK || op === OP.GETLOCALFIELD) {
      const member = sym(dv.getUint32(pc + (op === OP.GETLOCALFIELD ? 2 : 1)));
      if (member === "start") {
        let p = pc + instructionSize(op);
        for (let i = 0; i < 14 && p < code.length; i++) {
          const o = code[p]!;
          let lit: number | null = null;
          if (o === OP.PUSHINT8) lit = dv.getInt8(p + 1);
          else if (o === OP.PUSHINT16) lit = dv.getInt16(p + 1);
          // Timer.start(cb, ms, repeat): the period is the literal right
          // before the repeat flag, then `invoke 4`.
          const q = p + instructionSize(o);
          const flag = code[q];
          const isFlag = flag === OP.PUSHTRUE || flag === OP.PUSHFALSE || flag === OP.PUSHBOOL;
          const inv = isFlag ? q + instructionSize(flag) : -1;
          if (lit !== null && lit > 0 && lit < 50 && isFlag && code[inv] === OP.CALL && code[inv + 1] === 4) {
            out.push({ severity: "warn", rule: "timer-period", at: where(p), message: `Timer started with ${lit} ms; the watch's fastest timer is 50 ms.` });
            break;
          }
          if (o === OP.CALL && code[p + 1] === 4) break;
          p += instructionSize(o);
        }
      }
    }
    instrs.push({ op, pc });
    pc += instructionSize(op);
  }
  out.push(...lintWeb(prg, instrs, where));
  const usesModule = (m: string) => [...seen].some((k) => k.startsWith(`api:${m}.`)) || usedModules.has(m);
  // Garmin's MapSample builds Position.Location values with no permissions.
  const FREE_MEMBERS: Record<string, string[]> = { Position: ["Location"] };
  const needsPermission = (m: string) => usesModule(m) && (!FREE_MEMBERS[m] || [...(membersUsed.get(m) ?? [])].some((x) => !FREE_MEMBERS[m]!.includes(x)));
  for (const [mod, perm] of [["Sensor", "Sensor"], ["Audio", "AudioOutput"], ["Audio.Capture", "AudioInput"], ["Position", "Positioning"], ["Communications", "Communications"], ["UserProfile", "UserProfile"], ["SensorHistory", "SensorHistory"], ["Background", "Background"], ["Notifications", "Notifications"]] as const) {
    if (needsPermission(mod) && !prgHasPermission(prg, perm)) {
      out.push({ severity: "error", rule: "permission", message: `The app calls Toybox.${mod} but manifest.xml lacks <iq:uses-permission id="${perm}"/>; the call fails at run time.` });
    }
  }
  const profile = opts.profile ?? loadProfile(opts.device);
  if (usesModule("Audio") && cmpVersion(opts.ciq, "6.0.3") < 0) {
    out.push({ severity: "info", rule: "firmware", message: `Target API ${opts.ciq}: the Audio module (sound files) needs API 6.0.3 on ${profile.name}.` });
  }
  if (usesModule("BluetoothLowEnergy")) {
    out.push({ severity: "info", rule: "simulator", message: "The app uses Toybox.BluetoothLowEnergy: pass --ble <spec.json> to simulate a peripheral in mj, or test radio behaviour on the watch." });
  }
  out.push(...lintStoreSize(prg.bytes.length, profile));
  const functions = analyzeBytecode(prg);
  out.push(...lintHidden(prg, api, functions, where));
  out.push(...lintArity(functions, api, where), ...lintUpdateCalls(functions, profile, where));
  if (isReleaseBuild(prg)) out.push(...lintReleasePrintln(functions, where));
  const onDrag = functions.filter((f) => f.name === "onDrag").map((f) => where(f.pc));
  if (onDrag.length && profile.touch) out.push(dragFinding(profile, onDrag.join(", ")));
  const perf = lintPerformance(prg, functions, profile, where);
  out.push(...lintStack(functions, profile, where, opts.stackReport ?? false), ...perf.map(({ source, ...finding }) => finding));
  const rank = { error: 0, warn: 1, info: 2 };
  const findings = groupInfoFindings(out).map((f) => ({ ...f, message: f.message.replace(PRIVATE_NAME, "$1") }));
  return { findings: findings.sort((a, b) => rank[a.severity] - rank[b.severity]), perf };
}

export const shortFile = (file: string) => file.split("/").slice(-2).join("/");

function whereFor(prg: Prg): (pc: number) => string {
  return (pc) => {
    const l = lineFor(prg, pc);
    return l ? `${shortFile(l.file)}:${l.line}` : `pc ${pc}`;
  };
}

export function lintRelease(prg: Prg): Finding[] {
  return isReleaseBuild(prg) ? lintReleasePrintln(analyzeBytecode(prg), whereFor(prg)) : [];
}

function dragFinding(profile: Profile, at: string): Finding {
  const eventUs = profile.costs["drag.event"]?.us ?? 0, moveUs = profile.costs["drag.moveInterval"]?.us ?? Infinity;
  const cpuShareWhileMoving = Math.min(0.95, eventUs / moveUs);
  const onFirmware = profile.measuredOn ? ` on firmware ${profile.measuredOn.firmware}` : "";
  const from = profile.costsFrom === profile.id ? `the ${profile.name}${onFirmware}` : `the ${profile.costsFrom}${onFirmware} (this watch isn't measured)`;
  return {
    severity: "warn",
    rule: "drag-cost",
    at,
    message: `The app handles onDrag. On ${from} every drag event costs ${(eventUs / 1000).toFixed(1)} ms of firmware time outside the app, whether or not the app handles it, and a moving finger sends one every ${(moveUs / 1000).toFixed(1)} ms: ${Math.round(cpuShareWhileMoving * 100)}% of the CPU, so a busy frame takes ${(1 / (1 - cpuShareWhileMoving)).toFixed(1)}x as long while the finger moves. Continuous drag control (steering, scrubbing) slows a game 2-4x on the watch; prefer buttons, taps or a finger held still. A \`drag\` step in \`mj run\` shows the cost in perf as drag.event.`,
  };
}

function groupInfoFindings(findings: Finding[]): Finding[] {
  const grouped: Finding[] = [];
  const byRule = new Map<string, Finding>();
  for (const f of findings) {
    if (f.severity !== "info" || !f.at || f.rule === "stack-depth") {
      grouped.push(f);
      continue;
    }
    const g = byRule.get(f.rule);
    if (g) g.at += `, ${f.at.replace(/^.*\//, "")}`;
    else {
      const c = { ...f };
      byRule.set(f.rule, c);
      grouped.push(c);
    }
  }
  return grouped;
}
