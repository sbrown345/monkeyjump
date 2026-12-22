import { type HttpMethod, type HttpRequest, type HttpResult, Phone, type PhoneOptions, type WebRoute } from "../sim/phone.ts";
import type { Simulator } from "../sim/sim.ts";
import { button, h, iconButton } from "./debug/dom.ts";
import { recall, remember } from "./remember.ts";

const TIMED_OUT_MS = 30_000;
const KEEP = 30;
const JSON_TYPE = "application/json", TEXT_TYPE = "text/plain";
const METHODS: (HttpMethod | "")[] = ["", "GET", "POST", "PUT", "DELETE"];
const FAILURES = { "-104": "no phone", "-300": "timed out", "-400": "bad reply", "-402": "reply too large", "-1001": "needs https" };
const NO_REPLY = { ok: false, failure: "unreachable", detail: "the browser couldn't reach it. A server has to allow requests from web pages (CORS)" } as const;

interface Saved { exported: string; on: boolean; live: boolean; routes: WebRoute[] }
interface Seen { method: string; url: string; code: number; from: string; count: number }
interface Reply { status: number; contentType: string; text: string }

const short = (url: string) => url.replace(/^https?:\/\//, "");
const isText = (contentType: string) => /json|text|xml|urlencoded/.test(contentType);

function bodyOf({ json, text, base64 }: WebRoute): string {
  if (json !== undefined) return JSON.stringify(json, null, 2);
  return text ?? (base64 === undefined ? "" : `(${Math.floor((base64.length * 3) / 4)} bytes of a file)`);
}

function isJson(text: string) {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

// The phone the watch is linked to: canned replies first, then the browser's own network when that is allowed.
export class WebLink {
  readonly body = h("section", { className: "link" });
  private saved: Saved;
  private options: PhoneOptions;
  private sims = new Set<Simulator>();
  private seen: Seen[] = [];
  private replies = new Map<string, Reply>();
  private seenList = h("div", { className: "requests" });
  private mockList = h("div");
  private phoneSwitch = h("input", { type: "checkbox" });
  private liveSwitch = h("input", { type: "checkbox" });

  constructor(private exported: PhoneOptions | undefined, private storageKey: string, usesWeb: boolean) {
    this.saved = this.recalled();
    this.options = { ...exported, fetch: (req) => this.fetch(req) };
    this.phoneSwitch.addEventListener("change", () => this.connect(this.phoneSwitch.checked));
    this.liveSwitch.addEventListener("change", () => { this.saved.live = this.liveSwitch.checked; if (this.saved.live) this.connect(true); else this.changed(); });
    this.body.append(h("h3", { textContent: "Phone and web" }), h("label", { className: "switch" }, "Phone connected", this.phoneSwitch));
    if (usesWeb) this.body.append(
      h("label", { className: "switch" }, "Send requests to the internet", this.liveSwitch),
      h("p", { textContent: "A mocked address gets the reply you write here instead." }),
      this.mockList,
      h("div", { className: "buttons" },
        button("Add a mock", () => this.add({ url: "https://", json: {} })),
        button("Copy as routes.json", async (b) => { b.textContent = await this.copy(); setTimeout(() => { b.textContent = "Copy as routes.json"; }, 1500); }, "The file mj's --web flag reads"),
        button("Undo my changes", () => { this.forget(); }, "Back to the replies the page came with")),
      h("h4", { textContent: "Requests" }), this.seenList);
    this.changed(false);
    this.listMocks();
    this.listSeen();
  }

  attach(sim: Simulator) {
    for (const old of this.sims) if (old.exited || old.crash) this.sims.delete(old);
    this.sims.add(sim);
    sim.phone = this.saved.on ? new Phone(this.options) : null;
    sim.onWeb = ({ op, url, code, from }) => this.hear({ method: op.replace(/^make(Web|Image)Request ?/, "") || "GET", url, code, from, count: 1 });
  }

  private fresh(): Saved {
    return { exported: JSON.stringify(this.exported ?? null), on: !!this.exported, live: !!this.exported?.live, routes: structuredClone(this.exported?.routes ?? []) };
  }

  // Edits kept from before the page was exported again would hide its new replies.
  private recalled(): Saved {
    const fresh = this.fresh(), kept = recall(this.storageKey, (saved) => JSON.parse(saved) as Saved, fresh);
    return kept.exported === fresh.exported ? kept : fresh;
  }

  private forget() {
    this.saved = this.fresh();
    this.connect(this.saved.on);
    this.listMocks();
  }

  private connect(on: boolean) {
    this.saved.on = on;
    this.changed();
    for (const sim of this.sims) sim.phone = on ? new Phone(this.options) : null;
    this.listSeen();
  }

  private changed(keep = true) {
    this.options.routes = this.saved.routes;
    this.options.live = this.saved.live;
    this.phoneSwitch.checked = this.saved.on;
    this.liveSwitch.checked = this.saved.live;
    if (keep) remember(this.storageKey, () => JSON.stringify(this.saved));
  }

  private async fetch({ url, method, headers, body }: HttpRequest): Promise<HttpResult> {
    try {
      const reply = await fetch(url, { method, headers, body: body && Uint8Array.from(body), credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(TIMED_OUT_MS) });
      const bytes = new Uint8Array(await reply.arrayBuffer()), contentType = reply.headers.get("content-type") ?? "";
      if (isText(contentType)) this.replies.set(`${method} ${url}`, { status: reply.status, contentType, text: new TextDecoder().decode(bytes) });
      return { ok: true, status: reply.status, contentType, body: bytes, delayMs: 0, from: "live" };
    } catch (e) {
      return e instanceof DOMException && e.name === "TimeoutError" ? { ok: false, failure: "timeout", detail: `no reply in ${TIMED_OUT_MS / 1000} s` } : NO_REPLY;
    }
  }

  private hear(record: Seen) {
    const same = this.seen.findIndex((s) => s.method === record.method && s.url === record.url);
    if (same >= 0) record.count += this.seen.splice(same, 1)[0]!.count;
    this.seen.unshift(record);
    this.seen.length = Math.min(KEEP, this.seen.length);
    this.listSeen();
  }

  private listSeen() {
    if (!this.seen.length) return this.seenList.replaceChildren(h("p", { textContent: this.saved.on ? "The app hasn't asked for anything yet." : "No phone is connected, so requests fail with code −104." }));
    this.seenList.replaceChildren(...this.seen.map(({ method, url, code, from, count }) => {
      const mocked = from.startsWith("route");
      return h("div", { className: `request${code >= 200 && code < 300 ? "" : " failed"}` },
        h("b", { textContent: String(code) }), h("span", { textContent: `${method} ${short(url)}${count > 1 ? ` ×${count}` : ""}`, title: `${url}\n${from}` }),
        mocked ? h("small", { textContent: "mocked" }) : button("Mock", () => this.mock(method, url)));
    }));
  }

  private mock(method: string, url: string) {
    const reply = this.replies.get(`${method} ${url}`), known = METHODS.find((m) => m !== "" && m === method);
    this.add({ url: url.split("?")[0]!, ...(known && { method: known }), ...(reply ? { status: reply.status, contentType: reply.contentType, text: reply.text } : { json: {} }) });
  }

  private add(route: WebRoute) {
    this.saved.routes.unshift(route);
    this.connect(true);
    this.listMocks();
    this.mockList.querySelector("details")!.open = true;
  }

  private listMocks() { this.mockList.replaceChildren(...this.saved.routes.map((route) => this.editor(route))); }

  private editor(route: WebRoute): HTMLElement {
    const title = h("summary"), wrong = h("p", { className: "wrong", textContent: "This isn't valid JSON, so the app gets nothing (null).", hidden: true });
    const method = h("select", { ariaLabel: "Method" }, ...METHODS.map((m) => h("option", { value: m, textContent: m || "Any" })));
    const url = h("input", { value: route.url, spellcheck: false, ariaLabel: "Address", title: "End it with * to match everything that starts this way" });
    const code = h("input", { type: "number", value: String(route.fail ?? route.status ?? 200), ariaLabel: "Code", title: `An HTTP status, or a watch error: ${Object.entries(FAILURES).map(([n, what]) => `${n} ${what}`).join(", ")}` });
    const type = h("select", { ariaLabel: "Kind of reply" }, h("option", { value: JSON_TYPE, textContent: "JSON" }), h("option", { value: TEXT_TYPE, textContent: "Text" }));
    const delay = h("input", { type: "number", min: "0", step: "100", value: String(route.delayMs ?? 0), ariaLabel: "Delay in milliseconds" });
    const body = h("textarea", { value: bodyOf(route), rows: 6, spellcheck: false, ariaLabel: "Reply", readOnly: route.base64 !== undefined });
    method.value = route.method ?? "";
    type.value = route.json !== undefined || /json/.test(route.contentType ?? "") ? JSON_TYPE : TEXT_TYPE;
    const describe = () => {
      title.textContent = `${route.method ?? "Any"} ${short(route.url)} → ${route.fail ?? route.status ?? 200}`;
      wrong.hidden = route.fail !== undefined || route.base64 !== undefined || type.value !== JSON_TYPE || isJson(body.value);
      body.hidden = type.hidden = route.fail !== undefined;
    };
    const change = () => {
      const n = Math.round(code.valueAsNumber || 200);
      route.url = url.value.trim();
      route.method = METHODS.find((m): m is HttpMethod => m !== "" && m === method.value);
      route.fail = n < 0 ? n : undefined;
      route.status = n < 0 ? undefined : n;
      route.delayMs = Math.max(0, delay.valueAsNumber || 0);
      if (route.base64 === undefined) Object.assign(route, { json: undefined, text: body.value, contentType: type.value });
      describe();
      this.changed();
    };
    describe();
    const editor = h("details", { className: "mock" }, title,
      h("div", { className: "where" }, method, url),
      h("div", { className: "answer" }, h("label", {}, "Code ", code), type, h("label", {}, "After ", delay, " ms")),
      body, wrong,
      h("div", { className: "buttons" }, iconButton("close", "Remove this mock", () => { this.saved.routes.splice(this.saved.routes.indexOf(route), 1); editor.remove(); this.changed(); })));
    editor.addEventListener("input", change);
    return editor;
  }

  private async copy() {
    const { allowHttp, oauth } = this.options, file = { routes: this.saved.routes, ...(allowHttp && { allowHttp }), ...(oauth && { oauth }) };
    try {
      // A page on plain http has no navigator.clipboard.
      await navigator.clipboard.writeText(JSON.stringify(file, null, 2));
      return "Copied";
    } catch {
      return "The browser refused";
    }
  }
}
