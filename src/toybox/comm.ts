import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { decode as decodeJPEG } from "jpeg-js";
import { Canvas, decodePNG } from "../gfx/canvas.ts";
import type { HttpMethod, HttpRequest, HttpResult, Phone } from "../sim/phone.ts";
import { stubWarning } from "../api/stubs.ts";
import { serviceEvent, startService } from "../sim/processes.ts";
import { answerTo, SIGN_IN_MODULES, type SignInMessage, type SignInModule, type SignInRequest } from "../sim/sign-in.ts";
import { jsonToValue, type Simulator, valueToJson } from "../sim/sim.ts";
import { isEncodable, toNum, VmError, type VM } from "../vm/vm.ts";
import { f32, isStr, MChar, MDict, MDouble, MFloat, MLong, MObj, MSym, newBytes, newStr, type Value } from "../vm/values.ts";
import { loadedBitmap, paletteColours } from "./graphics.ts";

const METHODS: Record<number, HttpMethod> = { 1: "GET", 2: "PUT", 3: "POST", 4: "DELETE" };
const REQUEST_CONTENT_TYPES: Record<number, string> = { 0: "application/x-www-form-urlencoded", 1: "application/json" };
const RESPONSE_TYPE = { JSON: 0, URL_ENCODED: 1, TEXT_PLAIN: 5, OCTET_STREAM: 10 } as const;
const ERR = {
  QUEUE_FULL: -101,
  NO_PHONE: -104,
  BAD_HEADERS: -200,
  TIMED_OUT: -300,
  BAD_BODY: -400,
  TOO_LARGE: -402,
  HTTPS_REQUIRED: -1001,
  CANCELLED: -1003,
  BAD_IMAGE: -1006,
} as const;
const IMAGE_DITHERING_NONE = 1;
const WIFI_NO_ACCESS_POINTS = 2;
const LTE = { OFF: 0, STANDBY: 3, SEARCHING: 4 } as const;
const CONNECTION_TYPE_LTE = 1;
// Communications.enableConnection's docs: an active connection is dropped
// after 5 minutes without web or image requests.
const LTE_IDLE_US = 5 * 60_000_000;
const NO_PHONE_DELAY_US = 300_000;

// fixtures/web: many.3300 and large.16k pass in Garmin's simulator, many.3500
// and large.18k fail; raw-byte replies have no limit there.
const GARMIN_SIM_MAX_RESPONSE_BYTES = 16385;
const MAX_PENDING_REQUESTS = 4;

type ParsedJson = null | boolean | string | { num: string } | ParsedJson[] | { obj: [string, ParsedJson][] };

// JSON.parse loses whether a number was written "2" or "2.0", and Garmin
// makes the first a Number and the second a Float.
function parseJson(text: string): ParsedJson {
  let i = 0;
  const ws = () => { while (i < text.length && " \t\r\n".includes(text[i]!)) i++; };
  const fail = (): never => { throw new SyntaxError(`bad JSON at ${i}`); };
  const value = (): ParsedJson => {
    ws();
    const c = text[i];
    if (c === "{") {
      i++;
      const obj: [string, ParsedJson][] = [];
      ws();
      if (text[i] === "}") { i++; return { obj }; }
      for (;;) {
        ws();
        if (text[i] !== '"') fail();
        const k = str();
        ws();
        if (text[i++] !== ":") fail();
        obj.push([k, value()]);
        ws();
        if (text[i] === ",") { i++; continue; }
        if (text[i++] === "}") return { obj };
        fail();
      }
    }
    if (c === "[") {
      i++;
      const arr: ParsedJson[] = [];
      ws();
      if (text[i] === "]") { i++; return arr; }
      for (;;) {
        arr.push(value());
        ws();
        if (text[i] === ",") { i++; continue; }
        if (text[i++] === "]") return arr;
        fail();
      }
    }
    if (c === '"') return str();
    for (const [lit, v] of [["true", true], ["false", false], ["null", null]] as const) {
      if (text.startsWith(lit, i)) { i += lit.length; return v; }
    }
    const m = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
    if (!m) fail();
    i += m![0].length;
    return { num: m![0] };
  };
  const str = (): string => {
    const m = /^"(?:[^"\\\u0000-\u001f]|\\.)*"/.exec(text.slice(i));
    if (!m) fail();
    i += m![0].length;
    return JSON.parse(m![0]) as string;
  };
  const v = value();
  ws();
  if (i !== text.length) fail();
  return v;
}

type NumberRule = "classic" | "bytes";

function jsonToMonkey(j: ParsedJson, rule: NumberRule): Value {
  if (j === null || typeof j === "boolean") return j;
  if (typeof j === "string") return newStr(j);
  if (Array.isArray(j)) return j.map((x) => jsonToMonkey(x, rule));
  if ("num" in j) {
    const x = Number(j.num);
    if (rule === "bytes") return f32(x) === x ? new MFloat(x) : new MDouble(x);
    if (/[.eE]/.test(j.num)) return new MFloat(f32(x));
    const b = BigInt(j.num);
    if (b >= -(2n ** 31n) && b < 2n ** 31n) return Number(b);
    if (b >= -(2n ** 63n) && b < 2n ** 63n) return new MLong(b);
    return new MDouble(x);
  }
  const d = new MDict();
  for (const [k, v] of j.obj) d.put(newStr(k), jsonToMonkey(v, rule));
  return d;
}

const UNRESERVED = /[A-Za-z0-9\-._~]/;
export function encodeUrl(s: string): string {
  let out = "";
  for (const ch of s) {
    if (UNRESERVED.test(ch)) { out += ch; continue; }
    for (const b of new TextEncoder().encode(ch)) out += "%" + b.toString(16).toUpperCase().padStart(2, "0");
  }
  return out;
}

function shortestFloat(x: number): string {
  if (!Number.isFinite(x)) return String(x);
  for (let p = 1; p <= 9; p++) {
    const s = Number(x.toPrecision(p));
    if (Math.fround(s) === x) return String(s);
  }
  return String(x);
}

function numberText(v: Value): string | null {
  if (typeof v === "number") return String(v);
  if (v instanceof MLong) return v.v.toString();
  if (v instanceof MFloat) return shortestFloat(v.v);
  if (v instanceof MDouble) return String(v.v);
  return null;
}

type Kind = "json" | "text" | "form" | "bytes" | "image" | "other";
function kindOf(contentType: string): Kind {
  const base = contentType.split(";")[0]!.trim().toLowerCase();
  if (base === "application/json") return "json";
  if (base === "text/plain") return "text";
  if (base === "application/x-www-form-urlencoded") return "form";
  if (base === "application/octet-stream") return "bytes";
  if (base.startsWith("image/")) return "image";
  return "other";
}

const unescapeForm = (s: string) => s.replace(/(?:%[0-9a-f]{2})+/gi, (run) => new TextDecoder("utf-8", { ignoreBOM: true }).decode(Uint8Array.from(run.slice(1).split("%"), (hex) => parseInt(hex, 16))));

function parseForm(s: string): MDict {
  const d = new MDict();
  for (const pair of s.split("&")) {
    if (!pair) continue;
    const eq = pair.indexOf("=");
    const k = eq < 0 ? pair : pair.slice(0, eq);
    const v = eq < 0 ? "" : pair.slice(eq + 1);
    d.put(newStr(unescapeForm(k)), newStr(unescapeForm(v)));
  }
  return d;
}

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$|.*\.local$)/;

interface Pending {
  cb: Value;
  ctx: { v: Value } | null;
  cancelled: boolean;
  // Gone before the reply: the request fails as if it never had a phone.
  via?: "phone" | "lte";
  drops?: number;
}

type Decode = (body: Uint8Array, contentType: string, status: number) => Outcome;

interface Outcome {
  code: number;
  data: Value;
}

export function installCommunications(vm: VM, sim: Simulator) {
  const CM = vm.nativeModule("Toybox.Communications");
  const sym = (name: string) => vm.sym(vm.idOf(name));
  const opt = (o: Value, name: string): Value => (o instanceof MDict ? o.get(sym(name)) : null);
  const hasOpt = (o: Value, name: string) => o instanceof MDict && vm.idOf(name) >= 0 && o.has(sym(name));
  const symDict = (fields: Record<string, Value>) => {
    const d = new MDict();
    for (const [k, v] of Object.entries(fields)) if (vm.idOf(k) >= 0) d.put(sym(k), v);
    return d;
  };
  const once = sim.keep(new Set<string>());
  const warnOnce = (key: string, text: string) => {
    if (once.has(key)) return;
    once.add(key);
    sim.warn("web", text);
  };
  const record = (op: string, url: string, code: number, bytes: number, from: string) => {
    const rec = { ms: Math.round(sim.nowMs() * 10) / 10, op, url, code, bytes, from };
    sim.webLog.push(rec);
    sim.onWeb?.(rec);
    sim.debug?.web(rec);
  };

  const paramText = (v: Value): string => {
    const n = numberText(v);
    if (n !== null) return n;
    if (v === null) return "null";
    if (typeof v === "boolean") return String(v);
    if (isStr(v)) return String(v);
    if (v instanceof MChar) return String.fromCodePoint(v.c);
    if (v instanceof MSym) return "";
    if (Array.isArray(v)) return "[" + v.map(paramText).join(", ") + "]";
    if (v instanceof MDict) return "{" + v.entries().map(([k, x]) => paramText(k) + "=>" + paramText(x)).join(", ") + "}";
    return vm.str(v);
  };
  // Garmin writes strings into a JSON body as they are, without escaping.
  const jsonText = (v: Value): string => {
    const n = numberText(v);
    if (n !== null) return n;
    if (v === null) return "null";
    if (typeof v === "boolean") return String(v);
    if (isStr(v)) return `"${v}"`;
    if (v instanceof MChar) return `"${String.fromCodePoint(v.c)}"`;
    if (v instanceof MSym) return "";
    if (Array.isArray(v)) return "[" + v.map(jsonText).join(", ") + "]";
    if (v instanceof MDict) return "{" + v.entries().map(([k, x]) => `"${paramText(k)}":` + jsonText(x)).join(", ") + "}";
    return `"${vm.str(v)}"`;
  };
  const messageJson = (v: Value): string => {
    if (isStr(v)) return JSON.stringify(String(v));
    if (Array.isArray(v)) return `[${v.map(messageJson).join(",")}]`;
    if (v instanceof MDict) return `{${v.entries().map(([k, x]) => `${JSON.stringify(paramText(k))}:${messageJson(x)}`).join(",")}}`;
    if ((v instanceof MFloat || v instanceof MDouble) && !Number.isFinite(v.v)) return "null";
    return v === null || typeof v === "boolean" || numberText(v) !== null ? jsonText(v) : JSON.stringify(paramText(v));
  };
  const formText = (params: MDict) => params.entries().map(([k, v]) => encodeUrl(paramText(k)) + "=" + encodeUrl(paramText(v))).join("&");
  const withQuery = (url: string, params: MDict | null) => {
    if (!params || params.size === 0) return url;
    return url + (url.includes("?") ? "&" : "?") + formText(params);
  };

  const pending = sim.keep(new Set<Pending>());
  const heard = sim.keep<Record<SignInModule, Value>>({ Communications: null, Authentication: null });
  const lteSearch = sim.keep({ run: 0 });
  const companion = sim.keep({ cb: null as Value });
  sim.nativeHolders.push(() => [...pending].flatMap((p) => [p.cb, p.ctx?.v ?? null]), () => [...Object.values(heard), companion.cb, sim.lte?.onUpdate ?? null]);
  const lostWithPhone = (what: string, drops: number) => {
    if (sim.phoneDrops === drops) return false;
    sim.warn("web", `${what} was on its way when the phone disconnected, so it is lost`);
    return true;
  };
  const startSync = (message: Value) => {
    if (sim.process === "app" && !sim.sync) sim.scheduleKind("sync", sim.now(), "sync", { message: isStr(message) ? String(message) : null });
    return null;
  };
  const PhoneAppMessage = vm.nativeClass("Toybox.Communications.PhoneAppMessage");
  sim.phoneAppMessage = (json) => {
    const msg = vm.newObject(PhoneAppMessage);
    if (vm.idOf("data") >= 0) msg.f.set(vm.idOf("data"), jsonToMonkey(parseJson(json), "classic"));
    return msg;
  };
  const deliverMessage = (json: string) => {
    const msg = sim.phoneAppMessage(json);
    sim.schedule(sim.clock, "phone message", () => {
      if (companion.cb === null) sim.sys.phoneMessages.push(json);
      else sim.callback("phone message", () => vm.callValue(companion.cb, [msg]));
    }, msg);
  };
  sim.sendFromPhone = (json) => {
    if (!sim.phone) throw new Error("no phone is connected, so its app can't send a message: start with --phone or --web routes.json");
    if (!sim.hasPermission("Communications")) throw new Error("this app doesn't have the Communications permission, so a phone app can't send it messages");
    parseJson(json);
    if (sim.exited || sim.crash) {
      if (sim.sys.registered.includes("message")) return startService(sim, { name: "message", json });
      sim.sys.phoneMessages.push(json);
      return null;
    }
    const drops = sim.phoneDrops;
    sim.schedule(sim.clock + roundTripUs({ net: sim.phone, via: "phone" }, json.length, 0) / 2, "phone message", () => {
      if (lostWithPhone("a message from the phone app", drops)) return;
      if (companion.cb === null) sim.sys.phoneMessages.push(json);
      else deliverMessage(json);
    });
    return null;
  };
  const handSignIn = (message: SignInMessage) => {
    if (sim.exited || heard[message.module] === null) {
      sim.sys.signedIn.push(message);
      serviceEvent(sim, { name: "signin" });
    } else sim.scheduleKind("signed in", sim.clock, "signed in", { message });
  };
  sim.defineEvent("signed in", ({ message }: { message: SignInMessage }) => {
    const { module, values } = message, cb = heard[module];
    if (cb === null) return handSignIn(message);
    const data = new MDict(), msg = vm.newObject(vm.nativeClass(`Toybox.${module}.OAuthMessage`));
    for (const [as, value] of values) data.put(jsonToValue(as), newStr(value));
    for (const [k, v] of [["data", data], ["responseCode", 200]] as const) if (vm.idOf(k) >= 0) msg.f.set(vm.idOf(k), v);
    sim.callback("oauth", () => vm.callValue(cb, [msg]));
  });
  sim.defineEvent("sign-in from the file", ({ message, drops }: { message: SignInMessage; drops: number }) => {
    if (!lostWithPhone("the answer to makeOAuthRequest", drops)) handSignIn(message);
  });
  sim.answerSignIn = (values) => {
    const request = sim.sys.signIn;
    if (!request) throw new Error("the app hasn't asked for a sign-in");
    if (!sim.phone) throw new Error("no phone is connected, so the sign-in's answer can't reach the watch");
    sim.sys.signIn = null;
    handSignIn(answerTo(request, values));
  };
  const signInFns = (module: SignInModule) => ({
    registerForOAuthMessages: (_vm: VM, _s: Value, a: Value[]) => {
      heard[module] = a[0] ?? null;
      if (heard[module] === null) return null;
      const { signedIn } = sim.sys, mine = signedIn.filter((m) => m.module === module);
      sim.sys.signedIn = signedIn.filter((m) => m.module !== module);
      mine.forEach(handSignIn);
      return null;
    },
    makeOAuthRequest: (_vm: VM, _s: Value, a: Value[]) => {
      const [requestUrl = null, params = null, resultUrl = null, type = null, resultKeys = null] = a;
      for (const text of [requestUrl, resultUrl]) if (!isStr(text)) vm.typeMismatch("String", text);
      if (!isEncodable(type)) vm.typeMismatch("Number/Float/Boolean/Long/Double", type);
      if (!(resultKeys instanceof MDict)) throw new VmError("Unexpected Type Error", "makeOAuthRequest needs a Dictionary of result keys");
      const url = withQuery(String(requestUrl), params instanceof MDict ? params : null);
      if (!sim.phone) {
        noPhone("makeOAuthRequest", null, null);
        record("makeOAuthRequest", url, ERR.NO_PHONE, 0, "no phone");
        return null;
      }
      const keys = resultKeys.entries().map(([name, as]): [string, unknown] => [paramText(name), valueToJson(as)]);
      const request: SignInRequest = { module, url, resultUrl: String(resultUrl), keys };
      const answer = sim.phone.opts.oauth;
      if (answer) {
        record("makeOAuthRequest", url, 0, 0, "oauth answer from --web file");
        sim.scheduleKind("sign-in from the file", sim.clock + roundTripUs({ net: sim.phone, via: "phone" }, 0, 0), "oauth", { message: answerTo(request, answer), drops: sim.phoneDrops });
        return null;
      }
      sim.sys.signIn = request;
      record("makeOAuthRequest", url, 0, 0, "waiting for a sign-in");
      sim.warn("web", `makeOAuthRequest: the phone would show the sign-in page ${url}. Open it, then give the app the address it ends on: signin ${request.resultUrl}?… Or put the values in an "oauth" object in the --web file`);
      return null;
    },
  });
  const deliver = (p: Pending, o: Outcome) => {
    pending.delete(p);
    if (p.cb === null) return;
    sim.callback("web response", () => vm.callValue(p.cb, p.ctx ? [o.code, o.data, p.ctx.v] : [o.code, o.data]));
  };
  // A queue-full or cancel answer comes back inside the call, and without
  // the :context argument (Garmin's simulator: a 3-argument callback then
  // stops the app with a wrong-argument-count error).
  const deliverNow = (cb: Value, code: number) => {
    if (cb !== null) vm.callValue(cb, [code, null]);
  };
  const later = (p: Pending, delayUs: number, o: () => Outcome) => {
    if (!p.cancelled) pending.add(p);
    sim.schedule(sim.clock + delayUs, "web response", () => {
      if (p.cancelled) return;
      deliver(p, p.via === "phone" && p.drops !== sim.phoneDrops ? { code: ERR.NO_PHONE, data: null } : o());
    }, null, p);
  };
  // Which link a request goes over: the phone when one is connected, else
  // LTE once enableConnection has it up. Which one the watch picks when it
  // has both hasn't been measured.
  type Link = { net: Phone; via: "phone" | "lte" };
  const link = (): Link | null => {
    if (sim.phone) return { net: sim.phone, via: "phone" };
    if (sim.lte?.state === "connected") {
      sim.lte.lastUseUs = sim.clock;
      return { net: sim.lte.net, via: "lte" };
    }
    return null;
  };
  const roundTripUs = (l: Link, bytes: number, extraMs: number) => sim.cost(l.via === "lte" ? "web.roundTrip.lte" : "web.roundTrip", { bytes }) + extraMs * 1000;

  const noPhone = (what: string, cb: Value, ctx: Pending["ctx"]) => {
    if (sim.lte) warnOnce("lte-down", `Communications.${what}: LTE isn't connected (call Communications.enableConnection({:type => CONNECTION_TYPE_LTE}) and wait for its update), so requests fail with -104 (BLE_CONNECTION_UNAVAILABLE).`);
    else if (!sim.parkedPhone) warnOnce("no-phone", `Communications.${what}: no phone is connected, so requests fail with -104 (BLE_CONNECTION_UNAVAILABLE). Run with --phone to reach the network, --lte for the watch's own LTE, or --web routes.json to answer from a file.`);
    later({ cb, ctx, cancelled: false }, NO_PHONE_DELAY_US, () => ({ code: ERR.NO_PHONE, data: null }));
  };

  // Checks that come before the network, in the order Garmin's simulator
  // applies them (fixtures/web: a bad header beats -1001, a URL that isn't
  // one gives -300).
  const precheck = (l: Link, url: string, op: string): number | null => {
    let u: URL;
    try {
      u = new URL(url);
      if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("scheme");
    } catch {
      record(op, url, ERR.TIMED_OUT, 0, "invalid URL");
      return ERR.TIMED_OUT;
    }
    if (u.protocol === "http:" && !l.net.opts.allowHttp) {
      warnOnce("https", `${op} ${url}: plain http fails with -1001 (SECURE_CONNECTION_REQUIRED) through the phone, as in Garmin's simulator by default. Use https, or --allow-http to lift it as Garmin's "Use Device HTTPS Requirements" setting does.`);
      record(op, url, ERR.HTTPS_REQUIRED, 0, "https required");
      return ERR.HTTPS_REQUIRED;
    }
    return null;
  };

  const outcomeOf = (l: Link, op: string, req: HttpRequest, res: HttpResult, decode: Decode): Outcome => {
    if (!res.ok) {
      if (res.failure === "code") { record(op, req.url, res.code, 0, res.detail); return { code: res.code, data: null }; }
      if (res.failure === "timeout") { record(op, req.url, ERR.TIMED_OUT, 0, res.detail); return { code: ERR.TIMED_OUT, data: null }; }
      sim.warn("web", `${req.method} ${req.url}: ${res.detail} (Garmin's simulator answers 404 when it can't reach a server)`);
      record(op, req.url, 404, 0, res.failure);
      return { code: 404, data: null };
    }
    const o = decode(res.body, res.contentType, res.status);
    record(op, req.url, o.code, res.body.length, l.via === "lte" ? `${res.from} over lte` : res.from);
    return o;
  };

  const send = (l: Link, op: string, req: HttpRequest, asked: Pick<Pending, "cb" | "ctx">, decode: Decode) => {
    const p: Pending = { ...asked, cancelled: false, via: l.via, drops: sim.phoneDrops };
    pending.add(p);
    l.net.send(req, (res) => {
      const bytes = (req.body?.length ?? 0) + (res.ok ? res.body.length : 0);
      later(p, roundTripUs(l, bytes, res.ok || res.failure === "code" ? res.delayMs : 0), () => outcomeOf(l, op, req, res, decode));
    });
  };

  const decodeReply = (bytesRoute: boolean, responseType: Value): Decode => (body, contentType, status) => {
    const kind = kindOf(contentType);
    const text = () => new TextDecoder().decode(body);
    if (body.length === 0) return { code: status, data: null };
    if (bytesRoute) {
      if (kind === "json") {
        try { return { code: status, data: jsonToMonkey(parseJson(text()), "bytes") }; } catch { return { code: status, data: null }; }
      }
      if (kind === "text") return { code: status, data: newStr(text()) };
      if (kind === "form") return { code: status, data: parseForm(text()) };
      return { code: status, data: newBytes(body) };
    }
    if (body.length > GARMIN_SIM_MAX_RESPONSE_BYTES) {
      warnOnce("too-large", `a ${body.length}-byte reply fails with -402 (NETWORK_RESPONSE_TOO_LARGE): Garmin's simulator takes at most ${GARMIN_SIM_MAX_RESPONSE_BYTES} bytes of JSON, text or form data. Raw bytes (HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM) have no such limit.`);
      return { code: ERR.TOO_LARGE, data: null };
    }
    const want = responseType === null ? kind : responseType === RESPONSE_TYPE.JSON ? "json" : responseType === RESPONSE_TYPE.TEXT_PLAIN ? "text" : responseType === RESPONSE_TYPE.URL_ENCODED ? "form" : "unsupported";
    if (want === "unsupported") {
      warnOnce(`rt${String(responseType)}`, `makeWebRequest :responseType ${String(responseType)} (FIT, GPX, audio, HLS, animation) isn't simulated: the request fails with -400`);
      return { code: ERR.BAD_BODY, data: null };
    }
    if (want === "text") return { code: status, data: newStr(text()) };
    if (want === "json" && kind === "json") {
      try { return { code: status, data: jsonToMonkey(parseJson(text()), "classic") }; } catch { return { code: status, data: null }; }
    }
    if (want === "form" && kind === "form") return { code: status, data: parseForm(text()) };
    return { code: ERR.BAD_BODY, data: null };
  };

  const makeWebRequest = (a: Value[]): Value => {
    const [urlV, params, options, cb] = [a[0] ?? null, a[1] ?? null, a[2] ?? null, a[3] ?? null];
    if (!(options instanceof MDict)) throw new VmError("Unexpected Type Error", "makeWebRequest options must be a Dictionary (null stops the app in Garmin's simulator)");
    const url = isStr(urlV) ? String(urlV) : vm.str(urlV);
    const ctx = hasOpt(options, "context") ? { v: opt(options, "context") } : null;
    const responseType = opt(options, "responseType");
    const bodyOpt = opt(options, "body");
    const bytesRoute = hasOpt(options, "body") || responseType === RESPONSE_TYPE.OCTET_STREAM;
    const method = METHODS[(opt(options, "method") as number) ?? 1] ?? "GET";
    const p = params instanceof MDict ? params : null;

    const headers: Record<string, string> = {};
    let contentType: string | null = null;
    let badHeader = false;
    const hv = opt(options, "headers");
    if (hv instanceof MDict) {
      for (const [k, v] of hv.entries()) {
        const name = paramText(k);
        if (name.toLowerCase() === "content-type") {
          if (typeof v === "number" && REQUEST_CONTENT_TYPES[v]) contentType = REQUEST_CONTENT_TYPES[v]!;
          else if (bytesRoute && isStr(v)) contentType = String(v);
          else badHeader = true;
        } else if (isStr(v)) headers[name] = String(v);
        else badHeader = true;
      }
    }
    const isJson = contentType === "application/json";
    if (bytesRoute && p && (method === "GET" || !isJson) && p.entries().some(([k, v]) => !isStr(k) || !isStr(v))) {
      vm.throwException("Toybox.Lang.InvalidValueException", "Parameters keys and values must be strings when using GET method or non-JSON content type");
    }
    const l = link();
    if (!l) { noPhone("makeWebRequest", cb, ctx); return null; }
    if (pending.size >= MAX_PENDING_REQUESTS) {
      warnOnce("queue", `more than ${MAX_PENDING_REQUESTS} web requests at once: the extra ones fail with -101 (BLE_QUEUE_FULL) before makeWebRequest returns, and without :context`);
      record("makeWebRequest", url, ERR.QUEUE_FULL, 0, "queue full");
      deliverNow(cb, ERR.QUEUE_FULL);
      return null;
    }
    const early = badHeader ? ERR.BAD_HEADERS : precheck(l, url, "makeWebRequest");
    if (early !== null) {
      if (badHeader) record("makeWebRequest", url, early, 0, "bad header");
      later({ cb, ctx, cancelled: false }, 0, () => ({ code: early, data: null }));
      return null;
    }

    let fullUrl = url;
    let body: Uint8Array | null = null;
    const enc = (s: string) => new TextEncoder().encode(s);
    if (hasOpt(options, "body")) {
      fullUrl = withQuery(url, p);
      body = bodyOpt instanceof Uint8Array ? bodyOpt : enc(isStr(bodyOpt) ? String(bodyOpt) : vm.str(bodyOpt));
    } else if (method === "GET" || (method === "DELETE" && contentType === null)) {
      fullUrl = withQuery(url, p);
    } else {
      contentType ??= REQUEST_CONTENT_TYPES[0]!;
      body = enc(p ? (contentType === "application/json" ? jsonText(p) : formText(p)) : "");
    }
    if (contentType) headers["Content-Type"] = contentType;

    send(l, "makeWebRequest " + method, { method, url: fullUrl, headers, body }, { cb, ctx }, decodeReply(bytesRoute, responseType));
    return null;
  };

  const decodeImage = (body: Uint8Array): Canvas | null => {
    try {
      if (body[0] === 0x89 && body[1] === 0x50) return decodePNG(body);
      if (body[0] === 0xff && body[1] === 0xd8) {
        const { width, height, data } = decodeJPEG(body, { useTArray: true, formatAsRGBA: true }), image = new Canvas(width, height, false);
        for (let i = 0; i < image.px.length; i++) image.px[i] = (0xff000000 | (data[4 * i]! << 16) | (data[4 * i + 1]! << 8) | data[4 * i + 2]!) >>> 0;
        return image;
      }
      return convertWithSips(body);
    } catch {
      return null;
    }
  };

  const convertWithSips = (body: Uint8Array): Canvas | null => {
    const dir = mkdtempSync(join(tmpdir(), "mj-image-"));
    try {
      writeFileSync(join(dir, "in"), body);
      const r = spawnSync("sips", ["-s", "format", "png", join(dir, "in"), "--out", join(dir, "out.png")], { encoding: "utf8" });
      return r.status === 0 ? decodePNG(new Uint8Array(readFileSync(join(dir, "out.png")))) : null;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  const shrink = (src: Canvas, maxW: number, maxH: number): Canvas => {
    const s = Math.min(1, maxW / src.w, maxH / src.h);
    if (s >= 1) return src;
    const w = Math.max(1, Math.round(src.w * s)), h = Math.max(1, Math.round(src.h * s));
    const out = new Canvas(w, h, src.hasAlpha);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const x0 = Math.floor((x * src.w) / w), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * src.w) / w));
        const y0 = Math.floor((y * src.h) / h), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * src.h) / h));
        let a = 0, r = 0, g = 0, b = 0, n = 0;
        for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
          const v = src.px[yy * src.w + xx]!;
          a += v >>> 24; r += (v >>> 16) & 255; g += (v >>> 8) & 255; b += v & 255; n++;
        }
        out.px[y * w + x] = ((Math.round(a / n) << 24) | (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n)) >>> 0;
      }
    }
    return out;
  };

  const toPalette = (c: Canvas, palette: number[], dither: boolean): Canvas => {
    const out = c.clone();
    const w = c.w, h = c.h;
    const err = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, v = c.px[i]!;
      const rgb = [((v >>> 16) & 255) + err[i * 3]!, ((v >>> 8) & 255) + err[i * 3 + 1]!, (v & 255) + err[i * 3 + 2]!];
      let best = palette[0]!, bestD = Infinity;
      for (const p of palette) {
        const d = (rgb[0]! - ((p >>> 16) & 255)) ** 2 + (rgb[1]! - ((p >>> 8) & 255)) ** 2 + (rgb[2]! - (p & 255)) ** 2;
        if (d < bestD) { bestD = d; best = p; }
      }
      out.px[i] = ((v & 0xff000000) | (best & 0xffffff)) >>> 0;
      if (!dither) continue;
      const e = [rgb[0]! - ((best >>> 16) & 255), rgb[1]! - ((best >>> 8) & 255), rgb[2]! - (best & 255)];
      for (const [dx, dy, f] of [[1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]] as const) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || xx >= w || yy >= h) continue;
        for (let k = 0; k < 3; k++) err[(yy * w + xx) * 3 + k]! += e[k]! * f;
      }
    }
    return out;
  };

  const makeImageRequest = (a: Value[]): Value => {
    const [urlV, params, options, cb] = [a[0] ?? null, a[1] ?? null, a[2] ?? null, a[3] ?? null];
    const url = isStr(urlV) ? String(urlV) : vm.str(urlV);
    const l = link();
    if (!l) { noPhone("makeImageRequest", cb, null); return null; }
    if (pending.size >= MAX_PENDING_REQUESTS) {
      record("makeImageRequest", url, ERR.QUEUE_FULL, 0, "queue full");
      deliverNow(cb, ERR.QUEUE_FULL);
      return null;
    }
    const early = precheck(l, url, "makeImageRequest");
    if (early !== null) {
      later({ cb, ctx: null, cancelled: false }, 0, () => ({ code: early, data: null }));
      return null;
    }
    try {
      if (PRIVATE_HOST.test(new URL(url).hostname)) {
        warnOnce(`img-private`, `makeImageRequest ${url}: Garmin's simulator hands image requests to Garmin's image service (api.gcs.garmin.com), which can't reach a local address; the phone app probably does too. mj fetches it directly. To fetch from a private server, use makeWebRequest with HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM.`);
      }
    } catch {}
    const fullUrl = withQuery(url, params instanceof MDict ? params : null);
    send(l, "makeImageRequest", { method: "GET", url: fullUrl, headers: {}, body: null }, { cb, ctx: null }, (body, _type, status) => {
      if (status !== 200) return { code: status, data: null };
      const img = decodeImage(body);
      if (!img) return { code: ERR.BAD_IMAGE, data: null };
      const maxW = opt(options, "maxWidth"), maxH = opt(options, "maxHeight");
      let c = shrink(img, typeof maxW === "number" ? maxW : sim.profile.width, typeof maxH === "number" ? maxH : sim.profile.height);
      const pal = opt(options, "palette");
      const palette = Array.isArray(pal) ? pal.filter((x): x is number => typeof x === "number") : null;
      c = palette?.length ? toPalette(c, palette, opt(options, "dithering") !== IMAGE_DITHERING_NONE) : c.quantised(sim.profile.channelBits);
      const o = loadedBitmap(sim, { canvas: c, kind: "resource", paletted: !!palette?.length, palette: palette?.length ? paletteColours(sim, palette) ?? undefined : undefined, bpp: undefined });
      sim.chargeGraphicsPool(o, c.w * c.h * 2);
      return { code: 200, data: o };
    });
    return null;
  };

  for (const module of SIGN_IN_MODULES) vm.defFns(vm.nativeModule(`Toybox.${module}`), signInFns(module));
  vm.defFns(CM, {
    makeWebRequest: (_vm, _s, a) => makeWebRequest(a),
    makeJsonRequest: (_vm, _s, a) => makeWebRequest([a[0] ?? null, a[1] ?? null, a[2] instanceof MDict ? a[2] : new MDict(), a[3] ?? null]),
    makeImageRequest: (_vm, _s, a) => makeImageRequest(a),
    cancelAllRequests: () => {
      // Garmin's simulator keeps cancelling until nothing is pending, so a
      // request made from a cancelled one's callback is cancelled too.
      for (let guard = 0; pending.size && guard < 1000; guard++) {
        const p = pending.values().next().value!;
        p.cancelled = true;
        pending.delete(p);
        deliverNow(p.cb, ERR.CANCELLED);
      }
      return null;
    },
    encodeURL: (_vm, _s, a) => newStr(encodeUrl(isStr(a[0]) ? String(a[0]) : vm.str(a[0] ?? null))),
    openWebPage: (_vm, _s, a) => {
      const url = withQuery(isStr(a[0]) ? String(a[0]) : vm.str(a[0] ?? null), a[1] instanceof MDict ? a[1] : null);
      if (!sim.phone) { noPhone("openWebPage", null, null); return null; }
      sim.warn("web", `openWebPage: the phone would show a notification that opens ${url}`);
      record("openWebPage", url, 0, 0, "phone notification");
      return null;
    },
    registerForPhoneAppMessages: (_vm, _s, a) => {
      companion.cb = a[0] ?? null;
      if (companion.cb !== null) sim.sys.phoneMessages.splice(0).forEach(deliverMessage);
      return null;
    },
    registerForPhoneAppMessageErrors: (_vm, _s, a) => {
      if ((a[0] ?? null) !== null) stubWarning(sim, "Toybox.Communications.registerForPhoneAppMessageErrors");
      return null;
    },
    setMailboxListener: (_vm, _s, a) => {
      if ((a[0] ?? null) !== null) stubWarning(sim, "Toybox.Communications.setMailboxListener");
      return null;
    },
    getMailbox: () => {
      stubWarning(sim, "Toybox.Communications.getMailbox");
      return vm.newObject(MailboxIterator);
    },
    emptyMailbox: () => null,
    transmit: (_vm, _s, a) => {
      const listener = a[2] ?? null;
      if (!sim.phone) {
        noPhone("transmit", null, null);
        if (listener instanceof MObj) sim.schedule(sim.clock + NO_PHONE_DELAY_US, "transmit", () => sim.callback("onError", () => sim.invoke(listener, "onError", [])), listener);
        return null;
      }
      if (!sim.onTransmit) warnOnce("transmit", "transmit: the message goes to the phone and onComplete runs; no companion app reads it in this run");
      record("transmit", "", 0, 0, "phone");
      const text = messageJson(a[0] ?? null), drops = sim.phoneDrops;
      sim.schedule(sim.clock + roundTripUs({ net: sim.phone, via: "phone" }, 0, 0), "transmit", () => {
        const arrived = sim.phoneDrops === drops, heard = arrived ? "onComplete" : "onError";
        if (arrived) sim.onTransmit?.(text);
        if (listener instanceof MObj) sim.callback(heard, () => sim.invoke(listener, heard, []));
      }, listener);
      return null;
    },
    checkWifiConnection: (_vm, _s, a) => {
      const cb = a[0] ?? null;
      if (cb !== null) sim.schedule(sim.clock, "wifi check", () => sim.callback("checkWifiConnection", () => vm.callValue(cb, [symDict({ wifiAvailable: false, errorCode: WIFI_NO_ACCESS_POINTS })])), cb);
      return null;
    },
    checkLteConnection: (_vm, _s, a) => {
      const cb = a[0] ?? null;
      const up = sim.lte?.state === "connected";
      if (cb !== null) sim.schedule(sim.clock, "lte check", () => sim.callback("checkLteConnection", () => vm.callValue(cb, [symDict({ lteAvailable: up, errorCode: up ? null : lteCode() })])), cb);
      return null;
    },
    enableConnection: (_vm, _s, a) => {
      const cb = opt(a[0] ?? null, "updateCallback");
      const lte = sim.lte;
      if (!lte) {
        if (cb !== null) sim.schedule(sim.clock, "lte update", () => sim.callback("enableConnection", () => vm.callValue(cb, [symDict({ type: CONNECTION_TYPE_LTE, connected: false, errorCode: LTE.OFF })])), cb);
        return null;
      }
      lte.onUpdate = cb;
      if (lte.state !== "standby") {
        lteUpdate();
        return null;
      }
      lte.state = "searching";
      const search = ++lteSearch.run;
      sim.note("[lte] searching");
      lteUpdate();
      sim.schedule(sim.clock + sim.cost("lte.connect"), "lte connected", () => {
        if (lte.state !== "searching" || search !== lteSearch.run) return;
        lte.state = "connected";
        lte.lastUseUs = sim.clock;
        sim.note("[lte] connected");
        lteUpdate();
        watchIdle();
      });
      return null;
    },
    disableConnection: () => {
      if (sim.lte && sim.lte.state !== "standby") dropLte("disableConnection");
      return null;
    },
    notifySyncProgress: (_vm, _s, a) => {
      const percent = toNum(a[0] ?? 0);
      if (sim.sync) {
        sim.sync.progress.push(percent);
        sim.systemEvent(`sync ${percent}%`);
      }
      return null;
    },
    notifySyncComplete: (_vm, _s, a) => {
      if (sim.sync) sim.sync.complete ??= { error: isStr(a[0]) ? String(a[0]) : null };
      return null;
    },
    startSync: () => startSync(null),
    startSync2: (_vm, _s, [options = null]) => startSync(options instanceof MDict ? options.get(vm.sym(vm.idOf("message"))) : null),
  });
  function lteCode(): number {
    if (!sim.lte) return LTE.OFF;
    return sim.lte.state === "searching" ? LTE.SEARCHING : LTE.STANDBY;
  }
  function lteUpdate() {
    const cb = sim.lte?.onUpdate ?? null;
    if (cb === null) return;
    const up = sim.lte?.state === "connected";
    sim.schedule(sim.clock, "lte update", () => sim.callback("enableConnection", () => vm.callValue(cb, [symDict({ type: CONNECTION_TYPE_LTE, connected: up, errorCode: up ? null : lteCode() })])), cb);
  }
  function dropLte(why: string) {
    sim.lte!.state = "standby";
    sim.note(`[lte] off (${why})`);
    lteUpdate();
  }
  function watchIdle() {
    const lte = sim.lte!;
    sim.schedule(lte.lastUseUs + LTE_IDLE_US, "lte idle", () => {
      if (lte.state !== "connected") return;
      if (sim.clock - lte.lastUseUs >= LTE_IDLE_US) dropLte("5 minutes without a request");
      else watchIdle();
    });
  }
  const MailboxIterator = vm.nativeClass("Toybox.Communications.MailboxIterator");
  vm.defFns(MailboxIterator, { initialize: () => null, next: () => null });
  vm.defFns(vm.nativeClass("Toybox.Communications.ConnectionListener"), { initialize: () => null });
  vm.defFns(vm.nativeClass("Toybox.Communications.SyncDelegate"), { initialize: () => null, isSyncNeeded: () => false, onStartSync: () => null, onStopSync: () => null });
}
