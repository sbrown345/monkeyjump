import type { AppIdentity, Push } from "./mtp.ts";

export type BuildKind = "debug" | "release";
export interface WaitingPrg { prg: string; bytes: number }

const named = (p: { label: string | null; prg: string }) => (p.label ? `"${p.label}"` : p.prg);
const kindOf = (p: Push) => (p.build ? `${p.build === "debug" ? "DEBUG" : "release"} build of ` : "");
const when = (p: Push) => `${p.at.slice(0, 16).replace("T", " ")} UTC`;

export function describePush(p: Push): string {
  return `${kindOf(p)}${named(p)}${p.source ? ` (${p.source})` : ""}`;
}

export const pushOf = (pushes: Push[], w: WaitingPrg) => pushes.findLast((p) => p.prg === w.prg && p.bytes === w.bytes);

/** What this push would take off the watch that the user may still want, or null. */
export function lostBy(app: AppIdentity & { prg: string; build?: BuildKind }, pushes: Push[], waiting: WaitingPrg[], isInstalled: (appId: string) => boolean): string | null {
  const file = waiting.find((w) => w.prg === app.prg), queued = file && pushOf(pushes, file);
  const debugOver = (p: Push | undefined) => p?.build === "release" && app.build === "debug";
  if (queued && ((!!queued.appId && !!app.appId && queued.appId !== app.appId) || debugOver(queued))) {
    return `${app.prg} on the watch is the ${describePush(queued)} from ${when(queued)}, and it is still waiting to install. This ${app.build ?? "other"} build of ${named(app)} would replace it. Unplug the watch first so it installs, copy this PRG to another file name, or pass --replace.`;
  }
  const last = app.appId ? pushes.findLast((p) => p.appId === app.appId) : undefined;
  if (last && debugOver(last) && isInstalled(last.appId!)) {
    return `The watch has the ${describePush(last)} from ${when(last)}, and this debug build has the same app id, so it would replace it. Give the debug build an app id of its own (skills/monkeyjump/release-build.md in the monkeyjump repo), or pass --replace.`;
  }
  return null;
}

export interface LogSizes { log: number; rotated: number | null }

/** Which lines of a pulled log the last pushed build wrote. `joined` has the rotated log in front, as `mj device logs` saves it. */
export function logWrittenBy(p: Push, state: string, now: LogSizes, joined: Uint8Array): string {
  const what = `the ${describePush(p)} that mj pushed at ${when(p)}`;
  if (!state.startsWith("installed: ")) return `Not known to be from ${what}. On the watch it is ${state}.`;
  if (p.logBytes === null || p.rotatedBytes === undefined) return `Can't tell which lines are from ${what}: its size at the push isn't known.`;
  const before = p.rotatedBytes, rotatedSince = now.rotated !== before;
  if (!rotatedSince && now.log < p.logBytes) return `Can't tell which lines are from ${what}: the log was cleared since.`;
  if (!rotatedSince && now.log === p.logBytes) return `No line is from ${what}. It has logged nothing yet${p.logBytes ? ", so these are an earlier build's" : ""}.`;
  // One rotation moves the whole old log to the front. After more of them every line is newer than the push.
  const from = rotatedSince ? p.logBytes : (now.rotated ?? 0) + p.logBytes;
  if (from === 0) return `Every line is from ${what}.`;
  if (from >= joined.length) return `Every line is from ${what}, and its first ones are gone: the watch keeps only the end of a log.`;
  const line = joined.subarray(0, from).reduce((n, byte) => n + (byte === 10 ? 1 : 0), 1);
  return `Lines from ${line} on are from ${what}. ${rotatedSince ? "Earlier ones may be too" : "Earlier ones are an earlier build's"}.`;
}
