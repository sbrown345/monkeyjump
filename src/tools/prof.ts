import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { formatCrash, type Session } from "../session.ts";
import { codeRows, mergeCodeProfile, NO_BYTECODE_CALLER, PROFILE_GROUPS, type ProfileCost, type ProfileGroup } from "../sim/prof.ts";
import { watchProfile, type Prf } from "./prf.ts";
import { repeatedReads } from "../lint/repeats.ts";
import { possibleSavings } from "../lint/savings.ts";
import { frameTimesMs } from "../sim/perf-trace.ts";
import { detectFindings } from "../sim/findings.ts";
import { timingsFrom } from "../sim/profile.ts";

const cost = z.object({
  bytecodeMs: z.number().nonnegative(),
  nativeMs: z.number().nonnegative(),
  totalMs: z.number().nonnegative(),
});
const profileSchema = z.object({
  version: z.literal(1),
  by: z.enum(PROFILE_GROUPS),
  device: z.string(),
  costsFrom: z.string(),
  timingsFrom: z.string().optional(),
  frames: z.number().int().positive(),
  watchMs: z.number().nonnegative(),
  frameP95Ms: z.number().nonnegative().optional(),
  totals: cost,
  rows: z.array(cost.extend({ key: z.string() })),
  findings: z.array(z.object({ kind: z.string(), count: z.number().nonnegative() })).optional(),
  assumed: z.array(z.object({ fn: z.string(), us: z.number().nonnegative(), calls: z.number().int().nonnegative(), nested: z.number().int().nonnegative() })).optional(),
});

export type ProfileReport = z.infer<typeof profileSchema>;

// With frames or measure, script only sets up: the profile covers the next frames, or the measure steps.
export function captureProfile(s: Session, { script, frames, measure }: { script: string; frames?: number; measure?: string }) {
  if (frames !== undefined && measure !== undefined) throw new Error("profile either the next frames or the measure steps, not both");
  if (frames !== undefined || measure !== undefined) s.run(script);
  if (s.sim.crash) throw new Error(formatCrash(s.sim.crash));

  const sim = s.sim;
  const previous = sim.vm.codeProfile;
  const captured = sim.startCodeProfile();
  const firstFrame = sim.frameCount;
  const startedAt = sim.clock;
  const startRun = sim.traceRun;
  const callsBefore = new Map(sim.assumptions()?.map((a) => [a.fn, a]));
  try {
    s.run(measure ?? (frames === undefined ? script : `frames ${frames} ${Math.max(10, frames)}s`));
    const current = s.sim;
    if (current.crash) throw new Error(formatCrash(current.crash));
    const sameLaunch = current === sim;
    const count = current.frameCount - (sameLaunch ? firstFrame : 0);
    if (frames !== undefined && count !== frames) throw new Error(`profile drew ${count} of ${frames} requested frames`);
    if (count === 0) throw new Error("profile drew no frames");
    const profile = sameLaunch ? captured : current.vm.codeProfile;
    if (!profile) throw new Error("profile data unavailable after relaunch");
    const watchMs = (current.clock - (sameLaunch ? startedAt : 0)) / 1000;
    const trace = current.perfTrace?.view(sameLaunch ? { run: startRun, fromUs: startedAt } : { run: current.traceRun });
    const findings = trace && detectFindings(trace, current.profile);
    const frameP95Ms = trace && frameTimesMs(trace.frames.map(f => f.workUs + f.presentUs + f.floorWaitUs)).p95;
    const assumed = current.assumptions()?.map((a) => {
      const before = sameLaunch ? callsBefore.get(a.fn) : undefined;
      return { ...a, calls: a.calls - (before?.calls ?? 0), nested: a.nested - (before?.nested ?? 0) };
    });
    const report = (by: ProfileGroup): ProfileReport => {
      const rows = codeRows(current.prg, profile, by, count * 1000);
      const totals = rows.reduce((sum, row) => {
        sum.bytecodeMs += row.bytecodeMs;
        sum.nativeMs += row.nativeMs;
        sum.totalMs += row.totalMs;
        return sum;
      }, { bytecodeMs: 0, nativeMs: 0, totalMs: 0 });
      return {
        version: 1, by, device: current.profile.id, costsFrom: current.profile.costsFrom, timingsFrom: timingsFrom(current.profile),
        frames: count, watchMs, frameP95Ms, totals, rows, ...(findings ? { findings } : {}), ...(assumed ? { assumed } : {}),
      };
    };
    return Object.assign(report, {
      onWatch: (prf: Prf) => watchProfile(prf, current.prg, profile),
      repeatedReads: () => repeatedReads(current.prg, profile, count),
      possibleSavings: () => possibleSavings(current.prg, current.profile, profile, count),
    });
  } finally {
    if (previous) mergeCodeProfile(previous, captured);
    sim.vm.codeProfile = previous;
  }
}

export function readProfile(path: string, by: ProfileGroup): ProfileReport {
  const data: unknown = JSON.parse(readFileSync(path, "utf8"));
  const parsed = profileSchema.safeParse(data);
  if (!parsed.success) throw new Error(`${path}: expected version 1 JSON from mj prof`);
  const profile = parsed.data;
  if (profile.by !== by) throw new Error(`${path}: expected a profile grouped by ${by}, got ${profile.by}`);
  if (new Set(profile.rows.map(({ key }) => key)).size !== profile.rows.length) throw new Error(`${path}: duplicate profile keys`);
  return profile;
}

function checkDevice(current: ProfileReport, base: ProfileReport) {
  if (current.device !== base.device || current.costsFrom !== base.costsFrom) {
    throw new Error("profile and baseline must use the same device and cost source");
  }
}

function subtract(a: ProfileCost, b: ProfileCost): ProfileCost {
  return { bytecodeMs: a.bytecodeMs - b.bytecodeMs, nativeMs: a.nativeMs - b.nativeMs, totalMs: a.totalMs - b.totalMs };
}

export function compareProfiles(current: ProfileReport, base: ProfileReport) {
  checkDevice(current, base);
  const before = new Map(base.rows.map((row) => [row.key, row]));
  const after = new Map(current.rows.map((row) => [row.key, row]));
  const zero = { bytecodeMs: 0, nativeMs: 0, totalMs: 0 };
  const rows = [...new Set([...after.keys(), ...before.keys()])].map((key) => ({
    key, ...subtract(after.get(key) ?? zero, before.get(key) ?? zero),
  })).sort((a, b) => Math.abs(b.totalMs) - Math.abs(a.totalMs) || a.key.localeCompare(b.key, "en"));
  return { totals: subtract(current.totals, base.totals), rows };
}

export function checkRatchet(current: ProfileReport, base: ProfileReport, limits: { percent: number; ms: number; newMs: number }) {
  checkDevice(current, base);
  const before = new Map(base.rows.map((row) => [row.key, row.totalMs]));
  const regressions = current.rows.flatMap(({ key, totalMs }) => {
    if (key === NO_BYTECODE_CALLER) return [];
    const baselineMs = before.get(key);
    const limitMs = baselineMs === undefined ? limits.newMs : baselineMs + Math.max(limits.ms, baselineMs * limits.percent / 100);
    return totalMs > limitMs ? [{ key, baselineMs, totalMs, limitMs }] : [];
  });
  return { ok: regressions.length === 0, regressions };
}

export function writeRatchet(path: string, profile: ProfileReport) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  const rows = profile.rows.slice().sort((a, b) => a.key.localeCompare(b.key, "en"));
  try {
    writeFileSync(temporary, JSON.stringify({ ...profile, rows }, null, 2) + "\n");
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}
