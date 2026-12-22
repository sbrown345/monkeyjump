import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

export interface WebRoute {
  url: string;
  method?: HttpMethod;
  status?: number;
  contentType?: string;
  json?: unknown;
  text?: string;
  file?: string;
  base64?: string;
  delayMs?: number;
  fail?: number;
  times?: number;
}

export interface PhoneOptions {
  routes?: WebRoute[];
  live?: boolean;
  fetch?: (req: HttpRequest, reply: (res: HttpResult) => void) => void;
  // The run keeps watch time to the wall clock, so a live request's wait is counted already.
  wallClock?: boolean;
  allowHttp?: boolean;
  oauth?: Record<string, string>;
  routesDir?: string;
}

export interface HttpRequest {
  method: HttpMethod;
  url: string;
  headers: Record<string, string>;
  body: Uint8Array | null;
}

export type HttpResult =
  | { ok: true; status: number; contentType: string; body: Uint8Array; delayMs: number; from: "route" | "live" }
  | { ok: false; failure: "unreachable" | "timeout" | "no-route"; detail: string }
  | { ok: false; failure: "code"; code: number; delayMs: number; detail: string };

export interface WebRecord {
  ms: number;
  op: string;
  url: string;
  code: number;
  bytes: number;
  from: string;
}

const LIVE_TIMEOUT_MS = 30_000;

export function loadRoutesFile(path: string): PhoneOptions {
  const abs = resolve(path);
  const j = JSON.parse(readFileSync(abs, "utf8")) as PhoneOptions | WebRoute[];
  return Array.isArray(j) ? { routes: j, routesDir: dirname(abs) } : { ...j, routesDir: dirname(abs) };
}

export function linkOptions(o: { web?: string; phone?: boolean; lte?: boolean; allowHttp?: boolean }): { phone?: PhoneOptions; lte?: PhoneOptions } {
  if (!o.web && !o.phone && !o.lte) return {};
  const base: PhoneOptions = o.web ? loadRoutesFile(o.web) : {};
  const net = (live: boolean): PhoneOptions => ({ ...base, live: base.live || live, allowHttp: base.allowHttp || !!o.allowHttp });
  return {
    ...((o.phone || (o.web && !o.lte)) && { phone: net(!!o.phone) }),
    ...(o.lte && { lte: net(true) }),
  };
}

function matches(r: WebRoute, req: HttpRequest): boolean {
  if (r.method && r.method !== req.method) return false;
  const bare = req.url.split("?")[0]!;
  if (r.url.endsWith("*")) return req.url.startsWith(r.url.slice(0, -1));
  return r.url === req.url || r.url === bare;
}

function routeBody(r: WebRoute, dir: string | undefined): { body: Uint8Array; contentType: string } {
  if (r.file !== undefined) return { body: new Uint8Array(readFileSync(resolve(dir ?? ".", r.file))), contentType: r.contentType ?? "application/octet-stream" };
  if (r.base64 !== undefined) return { body: new Uint8Array(Buffer.from(r.base64, "base64")), contentType: r.contentType ?? "application/octet-stream" };
  if (r.text !== undefined) return { body: new TextEncoder().encode(r.text), contentType: r.contentType ?? "text/plain" };
  if (r.json !== undefined) return { body: new TextEncoder().encode(JSON.stringify(r.json)), contentType: r.contentType ?? "application/json" };
  return { body: new Uint8Array(0), contentType: r.contentType ?? "application/json" };
}

// The simulator's event loop is synchronous, so a live request runs to
// completion in a child Bun before the call returns.
const FETCH_SCRIPT = `
const req = JSON.parse(await Bun.stdin.text());
try {
  const r = await fetch(req.url, { method: req.method, headers: req.headers, body: req.body === null ? undefined : Buffer.from(req.body, "base64"), redirect: "follow", signal: AbortSignal.timeout(req.timeoutMs) });
  const body = Buffer.from(await r.arrayBuffer()).toString("base64");
  process.stdout.write(JSON.stringify({ ok: true, status: r.status, contentType: r.headers.get("content-type") ?? "", body }));
} catch (e) {
  const timeout = e && (e.name === "TimeoutError" || e.name === "AbortError");
  process.stdout.write(JSON.stringify({ ok: false, failure: timeout ? "timeout" : "unreachable", detail: String(e && e.message || e) }));
}`;

function fetchLive(req: HttpRequest, countWait: boolean): HttpResult {
  const t0 = performance.now();
  const input = JSON.stringify({ ...req, body: req.body ? Buffer.from(req.body).toString("base64") : null, timeoutMs: LIVE_TIMEOUT_MS });
  const r = spawnSync(process.execPath, ["-e", FETCH_SCRIPT], { input, encoding: "utf8", maxBuffer: 64 << 20, timeout: LIVE_TIMEOUT_MS + 5000 });
  if (r.status !== 0 || !r.stdout) return { ok: false, failure: "unreachable", detail: r.stderr || "fetch helper failed" };
  const j = JSON.parse(r.stdout) as { ok: true; status: number; contentType: string; body: string } | { ok: false; failure: "unreachable" | "timeout"; detail: string };
  if (!j.ok) return j;
  return { ok: true, status: j.status, contentType: j.contentType, body: new Uint8Array(Buffer.from(j.body, "base64")), delayMs: countWait ? Math.round(performance.now() - t0) : 0, from: "live" };
}

export class Phone {
  log: WebRecord[] = [];
  private hits = new Map<WebRoute, number>();
  constructor(public opts: PhoneOptions) {}

  send(req: HttpRequest, reply: (res: HttpResult) => void) {
    const route = this.opts.routes?.find((r) => matches(r, req) && (r.times === undefined || (this.hits.get(r) ?? 0) < r.times));
    if (route) this.hits.set(route, (this.hits.get(route) ?? 0) + 1);
    if (route?.fail !== undefined) return reply({ ok: false, failure: "code", code: route.fail, delayMs: route.delayMs ?? 0, detail: "route fail" });
    if (route) {
      const { body, contentType } = routeBody(route, this.opts.routesDir);
      return reply({ ok: true, status: route.status ?? 200, contentType, body, delayMs: route.delayMs ?? 0, from: "route" });
    }
    if (this.opts.live) return this.opts.fetch ? this.opts.fetch(req, reply) : reply(fetchLive(req, !this.opts.wallClock));
    reply({ ok: false, failure: "no-route", detail: `no route for ${req.method} ${req.url} (add one to the --web file, or pass --phone to use the network)` });
  }
}
