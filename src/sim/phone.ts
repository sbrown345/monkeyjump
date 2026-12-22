import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";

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

export function routeFilePath(dir: string | undefined, file: string): string {
  const path = resolve(dir ?? ".", file);
  if (dir !== undefined) {
    const root = realpathSync(dir);
    const real = realpathSync(path);
    if (real !== root && !real.startsWith(root + sep)) {
      throw new Error(`route file ${file} is outside ${dir}`);
    }
  }
  return path;
}

export function loadRoutesFile(path: string): PhoneOptions {
  const abs = resolve(path);
  const raw = JSON.parse(readFileSync(abs, "utf8")) as unknown;
  const dir = dirname(abs);
  if (Array.isArray(raw)) return { routes: raw as WebRoute[], routesDir: dir };
  if (!raw || typeof raw !== "object") throw new Error(`${path}: expected an object or list of routes`);
  const j = raw as Record<string, unknown>;
  if (j.live !== undefined || j.allowHttp !== undefined) {
    throw new Error(`${path}: live and allowHttp aren't allowed in a routes file; pass --phone, --lte or --allow-http on the command line`);
  }
  return {
    ...(Array.isArray(j.routes) ? { routes: j.routes as WebRoute[] } : {}),
    ...(j.oauth && typeof j.oauth === "object" && !Array.isArray(j.oauth) ? { oauth: j.oauth as Record<string, string> } : {}),
    routesDir: dir,
  };
}

export function linkOptions(o: { web?: string; phone?: boolean; lte?: boolean; allowHttp?: boolean }): { phone?: PhoneOptions; lte?: PhoneOptions } {
  if (!o.web && !o.phone && !o.lte) return {};
  const base: PhoneOptions = o.web ? loadRoutesFile(o.web) : {};
  const net = (live: boolean): PhoneOptions => ({ ...base, live, allowHttp: !!o.allowHttp });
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
  if (r.file !== undefined) return { body: new Uint8Array(readFileSync(routeFilePath(dir, r.file))), contentType: r.contentType ?? "application/octet-stream" };
  if (r.base64 !== undefined) return { body: new Uint8Array(Buffer.from(r.base64, "base64")), contentType: r.contentType ?? "application/octet-stream" };
  if (r.text !== undefined) return { body: new TextEncoder().encode(r.text), contentType: r.contentType ?? "text/plain" };
  if (r.json !== undefined) return { body: new TextEncoder().encode(JSON.stringify(r.json)), contentType: r.contentType ?? "application/json" };
  return { body: new Uint8Array(0), contentType: r.contentType ?? "application/json" };
}

// The simulator's event loop is synchronous, so a live request runs to
// completion in a child Bun before the call returns.
const FETCH_SCRIPT = `
import { lookup } from "node:dns/promises";
const req = JSON.parse(await Bun.stdin.text());
const isIpLiteral = (h) => /^\\d+\\.\\d+\\.\\d+\\.\\d+$/.test(h) || h.includes(":");
const isBlockedV4 = (ip) => {
  const p = ip.split(".").map(Number);
  return p.length === 4 && (p[0] === 0 || (p[0] === 169 && p[1] === 254));
};
const parseV6 = (raw) => {
  const ip = raw.toLowerCase();
  if (!ip.includes(":")) return null;
  let s = ip;
  const v4 = /:(\\d+\\.\\d+\\.\\d+\\.\\d+)$/.exec(s);
  if (v4) {
    const o = v4[1].split(".").map(Number);
    if (o.some((n) => !(n >= 0 && n <= 255))) return null;
    s = s.slice(0, v4.index + 1) + ((o[0] << 8) | o[1]).toString(16) + ":" + ((o[2] << 8) | o[3]).toString(16);
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves[1] ? halves[1].split(":") : [];
  const fill = halves.length === 2 ? 8 - (left.length + right.length) : 0;
  if (fill < 0 || (halves.length === 1 && left.length !== 8)) return null;
  const groups = [...left, ...Array(fill).fill("0"), ...right].map((g) => parseInt(g, 16));
  return groups.length === 8 && groups.every((n) => n >= 0 && n <= 0xffff) ? groups : null;
};
const isBlockedIp = (raw) => {
  const h = raw.replace(/^\\[|\\]$/g, "").split("%")[0].toLowerCase();
  if (isBlockedV4(h)) return true;
  const g = parseV6(h);
  if (!g) return false;
  if (g.every((n) => n === 0)) return true;
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0 && g[6] === 0 && g[7] === 1) return false;
  if ((g[0] & 0xffc0) === 0xfe80) return true;
  if (g[0] === 0xfd00 && g[1] === 0x0ec2 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0 && g[6] === 0 && g[7] === 0x0254) return true;
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && (g[5] === 0xffff || g[5] === 0)) {
    return isBlockedV4([g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255].join("."));
  }
  return false;
};
const isBlockedName = (host) => {
  const h = host.replace(/^\\[|\\]$/g, "").replace(/\\.$/, "").toLowerCase();
  return h === "metadata.google.internal" || h === "metadata.goog" || isBlockedIp(h);
};
const usesProxyFor = (u) => {
  const proxy = u.protocol === "https:" ? (process.env.HTTPS_PROXY || process.env.https_proxy) : (process.env.HTTP_PROXY || process.env.http_proxy);
  if (!proxy) return false;
  const noProxy = (process.env.NO_PROXY || process.env.no_proxy || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const host = u.hostname.replace(/^\\[|\\]$/g, "").toLowerCase();
  for (const rule of noProxy) {
    if (rule === "*") return false;
    const clean = rule.replace(/:\\d+$/, "");
    if (clean.startsWith(".") ? (host === clean.slice(1) || host.endsWith(clean)) : (host === clean || host.endsWith("." + clean))) return false;
  }
  return true;
};
try {
  let url = new URL(req.url), method = req.method, headers = { ...req.headers };
  let body = req.body === null ? undefined : Buffer.from(req.body, "base64");
  const deadline = Date.now() + req.timeoutMs;
  let r;
  for (let hops = 0; ; hops++) {
    if (url.protocol !== "https:" && !(req.allowHttp && url.protocol === "http:")) {
      throw new Error("refused redirect to " + url.protocol + "//" + url.host);
    }
    const bare = url.hostname.replace(/^\\[|\\]$/g, "");
    if (isBlockedName(bare)) throw new Error("refused request to blocked host " + url.hostname);
    let fetchUrl = url.href;
    const fetchHeaders = { ...headers };
    if (!usesProxyFor(url) && !isIpLiteral(bare)) {
      const addrs = await lookup(bare, { all: true });
      if (!addrs.length || addrs.some((a) => isBlockedIp(a.address))) throw new Error("refused request to blocked host " + url.hostname);
      if (url.protocol === "http:") {
        const pinned = new URL(url.href);
        const ip = addrs[0].address;
        pinned.hostname = ip.includes(":") ? "[" + ip + "]" : ip;
        fetchUrl = pinned.href;
        if (!Object.keys(fetchHeaders).some((k) => k.toLowerCase() === "host")) fetchHeaders.Host = url.host;
      }
    }
    const left = Math.max(1, deadline - Date.now());
    r = await fetch(fetchUrl, { method, headers: fetchHeaders, body, redirect: "manual", signal: AbortSignal.timeout(left) });
    if (r.status < 300 || r.status >= 400 || !r.headers.get("location")) break;
    if (hops >= 5) throw new Error("too many redirects");
    const next = new URL(r.headers.get("location"), url);
    if (next.origin !== url.origin) {
      for (const k of Object.keys(headers)) if (k.toLowerCase() === "authorization") delete headers[k];
    }
    if (r.status === 303 || ((r.status === 301 || r.status === 302) && method === "POST")) { method = "GET"; body = undefined; }
    url = next;
  }
  const out = Buffer.from(await r.arrayBuffer()).toString("base64");
  process.stdout.write(JSON.stringify({ ok: true, status: r.status, contentType: r.headers.get("content-type") ?? "", body: out }));
} catch (e) {
  const timeout = e && (e.name === "TimeoutError" || e.name === "AbortError");
  process.stdout.write(JSON.stringify({ ok: false, failure: timeout ? "timeout" : "unreachable", detail: String(e && e.message || e) }));
}`;

const FETCH_ENV_KEYS = ["PATH", "HOME", "TMPDIR", "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "no_proxy", "SSL_CERT_FILE", "SSL_CERT_DIR", "NODE_EXTRA_CA_CERTS"];

function minimalEnv(keys: readonly string[]): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const k of keys) if (process.env[k] !== undefined) out[k] = process.env[k];
  return out;
}

function fetchLive(req: HttpRequest, countWait: boolean, allowHttp: boolean): HttpResult {
  const t0 = performance.now();
  const input = JSON.stringify({ ...req, body: req.body ? Buffer.from(req.body).toString("base64") : null, timeoutMs: LIVE_TIMEOUT_MS, allowHttp });
  const r = spawnSync(process.execPath, ["--no-env-file", "-e", FETCH_SCRIPT], { input, encoding: "utf8", env: minimalEnv(FETCH_ENV_KEYS), maxBuffer: 64 << 20, timeout: LIVE_TIMEOUT_MS + 5000 });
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
    if (this.opts.live) return this.opts.fetch ? this.opts.fetch(req, reply) : reply(fetchLive(req, !this.opts.wallClock, !!this.opts.allowHttp));
    reply({ ok: false, failure: "no-route", detail: `no route for ${req.method} ${req.url} (add one to the --web file, or pass --phone to use the network)` });
  }
}
