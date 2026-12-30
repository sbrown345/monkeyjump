import type { AppIdentity, Push } from "./mtp.ts";

export type BuildKind = "debug" | "release";
/** `push` says what it is, from this computer's record of pushes or read off the watch. */
export interface WaitingPrg { prg: string; bytes: number; push?: Push }

const named = (p: { label: string | null; prg: string }) => (p.label ? `"${p.label}"` : p.prg);
const kindOf = (p: Push) => (p.build ? `${p.build === "debug" ? "DEBUG" : "release"} build of ` : "");
const when = (p: Push) => (p.at ? ` on ${p.at.slice(0, 16).replace("T", " ")} UTC` : "");

export function describePush(p: Push): string {
  return `${kindOf(p)}${named(p)}${p.source ? ` (${p.source})` : ""}`;
}

export const pushOf = (pushes: Push[], w: { prg: string; bytes: number }) => pushes.findLast((p) => p.prg === w.prg && p.bytes === w.bytes);

/** What this push would take off the watch that the user may still want, or null. */
export function lostBy(app: AppIdentity & { prg: string; build?: BuildKind }, pushes: Push[], waiting: WaitingPrg[], isInstalled: (appId: string) => boolean): string | null {
  const debugOver = (p: Push | undefined) => p?.build === "release" && app.build === "debug";
  const sameApp = (p: Push | undefined) => !!p?.appId && p.appId === app.appId;
  const mine = `This ${app.build ? `${app.build} build` : "copy"} of ${named(app)}`;
  const inTheWay = waiting.find((w) => w.prg === app.prg);
  if (inTheWay && !inTheWay.push?.appId) return `${app.prg} is already on the watch, waiting to install, and mj can't tell which app it is. ${mine} would replace it. Unplug the watch first so it installs, or pass --replace.`;
  if (inTheWay && !sameApp(inTheWay.push)) return `${app.prg} on the watch is the ${describePush(inTheWay.push!)}${when(inTheWay.push!)}, and it is still waiting to install. ${mine} would replace it. Unplug the watch first so it installs, copy this PRG to another file name, or pass --replace.`;
  const release = waiting.find((w) => sameApp(w.push) && debugOver(w.push))?.push;
  if (release) return `The ${describePush(release)}${when(release)} is still waiting to install. ${mine} has the same app id, so it would replace it. ${OWN_ID}`;
  const last = app.appId ? pushes.findLast(sameApp) : undefined;
  if (last && debugOver(last) && isInstalled(last.appId!)) return `The watch has the ${describePush(last)}${when(last)}. ${mine} has the same app id, so it would replace it. ${OWN_ID}`;
  return null;
}
const OWN_ID = "Give the debug build an app id of its own (skills/monkeyjump/release-build.md in the monkeyjump repo), or pass --replace.";

/** `rotated` is the size of <APP>.BAK: null when there is none, undefined when it couldn't be read. */
export interface LogSizes { log: number; rotated: number | null | undefined }

/** Which lines of a pulled log the last pushed build wrote, going by the log's size at the push. `joined` has the rotated log in front, as `mj device logs` saves it. */
export function logWrittenBy(p: Push, state: string, now: LogSizes, joined: Uint8Array): string {
  const what = `the ${describePush(p)} that mj pushed${when(p)}`;
  if (!state.startsWith("installed: ")) return `Not known to be from ${what}. On the watch it is ${state}.`;
  const before = p.rotatedBytes;
  if (p.logBytes === null || before === undefined) return `Can't tell which lines are from ${what}: the log's size at the push isn't known.`;
  if (now.rotated === undefined || (before !== null && now.rotated === null)) return `Can't tell which lines are from ${what}: the older part of the log is gone or couldn't be read.`;
  const rotatedSince = now.rotated !== before;
  if (!rotatedSince && now.log < p.logBytes) return `Can't tell which lines are from ${what}: the log is shorter than it was then.`;
  if (!rotatedSince && now.log === p.logBytes) return `No line is from ${what}, going by the log's size. It has logged nothing yet${p.logBytes ? ", so these are an earlier build's" : ""}.`;
  // One rotation moves the whole old log to the front. After more of them every line is newer than the push.
  const from = rotatedSince ? p.logBytes : joined.length - now.log + p.logBytes;
  if (from === 0) return `Every line is from ${what}.`;
  const line = joined.subarray(0, from).reduce((n, byte) => n + (byte === 10 ? 1 : 0), 1);
  return `Lines from ${line} on are from ${what}, going by the log's size. Earlier ones ${rotatedSince ? "may be too" : "are an earlier build's"}.`;
}
