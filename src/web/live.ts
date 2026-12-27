import { readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { parseDuration, splitSteps } from "../session.ts";
import { WATCH_BUTTONS } from "./keys.ts";

export const LIVE_TIMEOUT_MS = 15_000;
export const tokenPath = (port: number) => join(homedir(), ".monkeyjump", `live-${port}.token`);
export const shotKey = (path: string) => Bun.hash(path).toString(16);

export type LiveStep =
  | { tool: "watch_status" | "pause" | "step" | "restart" | "hand_back" | "shot" }
  | { tool: "press_button"; button: string; holdMs: number; thenMs: number }
  | { tool: "touch_screen"; x: number; y: number; thenMs: number }
  | { tool: "wait"; ms: number }
  | { tool: "inspect"; source: string };

export interface LiveRequest { id: string; deadline: number; steps: LiveStep[] }

function duration(value: string) {
  const ms = parseDuration(value);
  if (ms < 0 || ms > 600_000) throw new Error("Use a duration from 0 to 10m");
  return ms;
}

export function liveStep(line: string): LiveStep {
  const [verb, ...args] = line.split(/\s+/), [a, b] = args;
  if (!args.length) {
    if (verb === "status") return { tool: "watch_status" };
    if (verb === "resume") return { tool: "hand_back" };
    if (verb === "shot" || verb === "pause" || verb === "step" || verb === "restart") return { tool: verb };
  }
  if (verb === "inspect") {
    const source = args.join(" ") || "view";
    if (/[=()]/.test(source)) throw new Error("inspect reads values only. Try inspect view");
    return { tool: "inspect", source };
  }
  if (verb === "wait" && args.length <= 1) return { tool: "wait", ms: duration(a ?? "1s") };
  if ((verb === "press" || verb === "hold") && a && args.length <= 2) {
    if (!WATCH_BUTTONS.includes(a)) throw new Error(`Choose a button from ${WATCH_BUTTONS.join(", ")}`);
    return { tool: "press_button", button: a, holdMs: duration(b ?? (verb === "hold" ? "1s" : "100ms")), thenMs: 50 };
  }
  if (verb === "tap" && args.length === 2 && args.every((n) => Number.isFinite(Number(n)))) {
    return { tool: "touch_screen", x: Number(a), y: Number(b), thenMs: 50 };
  }
  throw new Error(`Invalid live step "${line}". Try mj help live`);
}

export async function postToServe(port: number, path: string, body: object, timeoutMs: number): Promise<Response> {
  const offline = `No mj serve on port ${port}. Start mj serve <app-dir> or check --port`;
  let token: string;
  try { token = readFileSync(tokenPath(port), "utf8"); }
  catch { throw new Error(offline); }
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(timeoutMs),
    headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body),
  }).catch((error) => { throw new Error(error.name === "TimeoutError" ? "mj serve timed out" : offline); });
  if (!response.ok) throw new Error(await response.text());
  return response;
}

export async function live(script: string, port: number, session?: string) {
  const paths = new Map<number, string>(), shots: string[] = [];
  const lines = splitSteps(script).map((line, i) => {
    if (!/^shot\b/.test(line)) return line;
    const path = line.slice(4).trim().replace(/^"(.*)"$/, "$1");
    if (!/\.png$/i.test(path)) throw new Error("Use shot file.png");
    paths.set(i, path);
    shots.push(shotKey(join(realpathSync(dirname(path)), basename(path))));
    return "shot";
  });
  const response = await postToServe(port, "/live", { lines, session, shots }, LIVE_TIMEOUT_MS + 2000);
  const result = await response.json() as { results?: unknown[] };
  for (const [i, path] of paths) {
    const image = result.results?.[i];
    if (typeof image !== "string" || !image.startsWith("data:image/png;base64,iVBORw0KGgo")) throw new Error("Missing watch PNG");
    await Bun.write(path, Buffer.from(image.split(",")[1]!, "base64"));
    result.results![i] = { shot: path };
  }
  console.log(JSON.stringify(result, null, 2));
}
