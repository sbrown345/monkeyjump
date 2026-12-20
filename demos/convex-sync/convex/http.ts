import { httpRouter } from "convex/server";
import qrcode from "qrcode-generator";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";

// The watch takes at most 16385 bytes of JSON per reply (monkeyjump's
// fixtures/web, measured in Garmin's simulator); stay well under it.
const MAX_REPLY_CHARS = 12_000;
const PULL_LIMIT = 50;

const http = httpRouter();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const html = (body: string) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });
const siteUrl = () => (process.env.PUBLIC_SITE_URL ?? process.env.CONVEX_SITE_URL ?? "").replace(/\/$/, "");
const bearer = (req: Request) => req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
const readJson = async (req: Request): Promise<Record<string, unknown>> => {
  try {
    const v = await req.json();
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
const str = (v: unknown) => (typeof v === "string" ? v : "");

function qrRows(text: string): string[] {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => (qr.isDark(r, c) ? "1" : "0")).join(""));
}

http.route({
  path: "/api/pair/start",
  method: "POST",
  handler: httpAction(async (ctx) => {
    const p = await ctx.runMutation(internal.pairing.start, {});
    const url = `${siteUrl()}/pair?code=${p.code}`;
    return json({ code: `${p.code.slice(0, 4)}-${p.code.slice(4)}`, pollToken: p.pollToken, url, qr: qrRows(url), expiresIn: Math.round((p.expiresAt - Date.now()) / 1000) });
  }),
});

http.route({
  path: "/api/pair/poll",
  method: "POST",
  handler: httpAction(async (ctx, req) => json(await ctx.runQuery(internal.pairing.poll, { pollToken: str((await readJson(req)).pollToken) }))),
});

http.route({
  path: "/api/pair/confirm",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const b = await readJson(req);
    const r = await ctx.runMutation(internal.pairing.confirm, { code: str(b.code), secret: str(b.secret), deviceName: str(b.deviceName) || "Watch" });
    return json(r, r.ok ? 200 : 400);
  }),
});

http.route({
  path: "/api/sync",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const since = Number(new URL(req.url).searchParams.get("since") ?? 0) || 0;
    const r = await ctx.runQuery(internal.sync.pull, { token: bearer(req), since, limit: PULL_LIMIT });
    if (!r) return json({ error: "unpaired" }, 401);
    const items = [...r.items];
    let more = r.more;
    while (items.length > 1 && JSON.stringify(items).length > MAX_REPLY_CHARS) {
      items.pop();
      more = true;
    }
    const version = more ? (items.at(-1)?.version ?? since) : r.version;
    return json({ version, more, items });
  }),
});

http.route({
  path: "/api/sync",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const b = await readJson(req);
    const items = b.items && typeof b.items === "object" ? (b.items as Record<string, unknown>) : {};
    const r = await ctx.runMutation(internal.sync.push, { token: bearer(req), items });
    return r ? json(r) : json({ error: "unpaired" }, 401);
  }),
});

http.route({
  path: "/api/web/list",
  method: "POST",
  handler: httpAction(async (ctx, req) => json(await ctx.runMutation(internal.sync.webList, { secret: str((await readJson(req)).secret) }))),
});

http.route({
  path: "/api/web/set",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const b = await readJson(req);
    if (!str(b.secret) || !str(b.key)) return json({ error: "secret and key are required" }, 400);
    return json(await ctx.runMutation(internal.sync.webSet, { secret: str(b.secret), key: str(b.key), value: b.value ?? null }));
  }),
});

const PAGE_HEAD = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--bg:#f6f6f4;--fg:#1d1d1b;--muted:#6b6b66;--card:#fff;--line:#deded8;--accent:#1f6feb}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--fg:#ececea;--muted:#9a9a94;--card:#1f1f1d;--line:#33332f;--accent:#58a6ff}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif}
main{max-width:560px;margin:0 auto;padding:32px 16px}
h1{font-size:22px;margin:0 0 16px}.muted{color:var(--muted)}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin:16px 0}
.code{font:600 28px ui-monospace,monospace;letter-spacing:2px}
input,button{font:inherit;padding:8px 12px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg)}
button{background:var(--accent);border-color:var(--accent);color:#fff;cursor:pointer}
table{width:100%;border-collapse:collapse}td{padding:6px 4px;border-top:1px solid var(--line);vertical-align:top;word-break:break-word}
form{display:flex;gap:8px;flex-wrap:wrap}form input{flex:1;min-width:120px}
</style>
<script>
function secret(){let s=null;try{s=localStorage.getItem("sync-secret")}catch(e){}
const join=new URLSearchParams(location.search).get("join");if(join)s=join;
if(!s){s=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("")}
try{localStorage.setItem("sync-secret",s)}catch(e){}return s}
async function post(path,body){const r=await fetch(path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});return r.json()}
</script>`;

http.route({
  path: "/pair",
  method: "GET",
  handler: httpAction(async () =>
    html(`${PAGE_HEAD}<title>Link a watch</title><main>
<h1>Link a watch</h1>
<div class="card"><div class="muted">Code on the watch</div><div class="code" id="code"></div></div>
<form id="f"><input id="name" value="My watch" aria-label="Watch name"><button>Link this watch</button></form>
<p id="msg" class="muted"></p>
<script>
const code=new URLSearchParams(location.search).get("code")||"";
document.getElementById("code").textContent=code.slice(0,4)+"-"+code.slice(4);
document.getElementById("f").onsubmit=async e=>{e.preventDefault();
const r=await post("/api/pair/confirm",{code,secret:secret(),deviceName:document.getElementById("name").value});
const m=document.getElementById("msg");
if(r.ok){m.textContent="Linked. The watch picks it up in a few seconds.";setTimeout(()=>location.href="/",1500)}else m.textContent=r.error};
</script></main>`),
  ),
});

http.route({
  path: "/",
  method: "GET",
  handler: httpAction(async () =>
    html(`${PAGE_HEAD}<title>Watch sync</title><main>
<h1>Watch sync</h1>
<div class="card"><table id="items"></table><p id="empty" class="muted">Nothing synced yet.</p></div>
<form id="f"><input id="k" placeholder="key" aria-label="Key"><input id="v" placeholder="value (text or JSON)" aria-label="Value"><button>Save</button></form>
<p class="muted" id="devices"></p>
<details class="muted"><summary>Open this space in another browser</summary><p>Add <code id="join"></code> to the address.</p></details>
<script>
const s=secret();document.getElementById("join").textContent="?join="+s;
async function load(){const r=await post("/api/web/list",{secret:s});const t=document.getElementById("items");t.textContent="";
for(const it of r.items){const tr=t.insertRow();tr.insertCell().textContent=it.key;tr.insertCell().textContent=typeof it.value==="string"?it.value:JSON.stringify(it.value)}
document.getElementById("empty").hidden=r.items.length>0;
document.getElementById("devices").textContent=r.devices.length?"Linked: "+r.devices.join(", "):"No watch linked yet. Start pairing on the watch and scan its code."}
document.getElementById("f").onsubmit=async e=>{e.preventDefault();const raw=document.getElementById("v").value;let value=raw;try{value=JSON.parse(raw)}catch(e){}
await post("/api/web/set",{secret:s,key:document.getElementById("k").value,value});document.getElementById("k").value="";document.getElementById("v").value="";load()};
load();setInterval(load,5000);
</script></main>`),
  ),
});

export default http;
