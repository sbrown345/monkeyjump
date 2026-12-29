import type { AppCrash } from "../device/mtp.ts";
import { Session } from "../session.ts";

export const SYSTEM_LOG = "MJSYSTEM";

// A wait ends when the app closes, and the next one is the closed watch, whose service is still to come.
const UNTIL_CLOSED = "wait 80s", AFTERWARDS = "wait 40s";

export function mjSystemRun(prg: string, device: string, storage?: Record<string, unknown>): string {
  const s = new Session(prg, { deviceId: device, logFile: false, storage }), lines: string[] = [];
  s.sim.onPrint = ({ text }) => lines.push(text.replace(/^\[\w+\] /, ""));
  s.start();
  s.step(UNTIL_CLOSED);
  s.step(AFTERWARDS);
  return lines.join("\n");
}

interface Line { text: string; atMs: number }

const linesOf = (log: string): Line[] => log.split("\n").flatMap((l) => {
  const m = /^#S (.*) t=(\d+)\s*$/.exec(l);
  return m ? [{ text: m[1]!, atMs: Number(m[2]) }] : [];
});

// From the last launch that began at the first step. The app's onStart comes a line or two before it.
function lastRun(lines: Line[]): Line[] {
  const launch = lines.findLastIndex(({ text }) => / step=0\b/.test(text)), start = lines.slice(0, launch).findLastIndex(({ text }) => text === "onStart");
  return lines.slice(Math.max(0, start));
}

function howItEnded(lines: Line[], crashes: AppCrash[]): string {
  const launches = lines.filter(({ text }) => text.startsWith("launch fw="));
  if (!launches.length) return "nothing in the log: MJ System hasn't been opened";
  const startedAt = Number(/ at=(\d+)/.exec(launches[0]!.text)![1]) * 1000, said = (what: string) => lines.some(({ text }) => text.startsWith(what));
  const crash = crashes.findLast((c) => c.file.toUpperCase() === SYSTEM_LOG && Date.parse(c.time) >= startedAt);
  const tried = lines.findLast(({ text }) => text.startsWith("try "))?.text.slice(4) ?? "nothing";
  const opened = `opened ${launches.length} time${launches.length === 1 ? "" : "s"}`, service = said("service temporal") ? "the background service ran afterwards" : "the background service left nothing in the log";
  if (crash) return `${opened}. It crashed after trying '${tried}': ${crash.error}, ${crash.time}; ${service}`;
  if (said("notifySyncComplete returned") || said("try exit")) return `${opened}. It got to the end, and ${service}`;
  if (said("try startSync")) return `${opened}. It asked for a sync that never finished; the last thing tried was '${tried}', and ${service}`;
  return `${opened}. It closed early, with no crash in the watch's log; the last thing tried was '${tried}'. Open it again to carry on`;
}

const CALLBACK = /^(onStart|onStop|onShow|onHide|getSyncDelegate|isSyncNeeded|onStartSync|onStopSync|onBackgroundData|service (temporal|activityCompleted)|launch fw|try (startSync|notifySyncComplete|exit|another)|(startSync|notifySyncComplete) returned|sync alive)/;
const TIMING = /^(race (frames|callback)|launch fw|history count|cancel from)/;

export function systemReport(watch: string, mj: string, crashes: AppCrash[] = []): string {
  const [w, m] = [lastRun(linesOf(watch)), lastRun(linesOf(mj))];
  const order = (lines: Line[]) => lines.filter(({ text }) => CALLBACK.test(text)).map(({ text, atMs }) => `    ${String(atMs - lines[0]!.atMs).padStart(6)} ms  ${text}`);
  const answers = (lines: Line[]) => lines.map(({ text }) => text).filter((text) => !CALLBACK.test(text) && !TIMING.test(text) && !text.startsWith("try "));
  const [onWatch, inMj] = [answers(w), answers(m)], same = onWatch.filter((a) => inMj.includes(a)).length;
  const measured = (lines: Line[]) => lines.filter(({ text }) => TIMING.test(text) && !text.startsWith("launch")).map(({ text }) => `    ${text}`);
  return [
    `The run: ${howItEnded(w, crashes)}`,
    `Answers: ${same} of ${onWatch.length} the same`,
    ...onWatch.filter((a) => !inMj.includes(a)).map((a) => `  watch: ${a}`), ...inMj.filter((a) => !onWatch.includes(a)).map((a) => `  mj:    ${a}`),
    "Order of events:", "  watch", ...order(w), "  mj", ...order(m),
    "Animations and past activities:", "  watch", ...measured(w), "  mj", ...measured(m),
  ].join("\n");
}
