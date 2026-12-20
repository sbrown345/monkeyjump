import { encodePNG } from "../src/gfx/canvas.ts";

export const WEB_FIXTURE_PORT = 47391;

const png = (() => {
  const w = 40, h = 20;
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = x < w / 2 ? 0xffff0000 : 0xff0000ff;
  return encodePNG(w, h, px, false);
})();

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

export function startWebServer(port = WEB_FIXTURE_PORT) {
  return Bun.serve({
    port,
    hostname: "127.0.0.1",
    async fetch(req) {
      const u = new URL(req.url);
      switch (u.pathname) {
        case "/json":
          return json({ s: "hi", i: 42, big: 3000000000, f: 1.5, third: 0.1, neg: -7, t: true, n: null, arr: [1, "a", 2.25], obj: { k: "v" }, uni: "é✓" });
        case "/echo": {
          const body = await req.text();
          return json({
            method: req.method,
            query: u.search,
            ctype: req.headers.get("content-type") ?? "",
            xh: req.headers.get("x-mj") ?? "",
            body,
          });
        }
        case "/text":
          return new Response("hello\nworld", { headers: { "content-type": "text/plain" } });
        case "/bytes":
          return new Response(new Uint8Array([0, 1, 2, 255]), { headers: { "content-type": "application/octet-stream" } });
        case "/missing":
          return json({ error: "nope" }, 404);
        case "/fail":
          return new Response("boom", { status: 500, headers: { "content-type": "text/plain" } });
        case "/notjson":
          return new Response("{oops", { headers: { "content-type": "application/json" } });
        case "/html":
          return new Response("<p>hi</p>", { headers: { "content-type": "text/html" } });
        case "/urlenc":
          return new Response("a=1&b=two+words&c=%26", { headers: { "content-type": "application/x-www-form-urlencoded" } });
        case "/charset":
          return new Response(JSON.stringify({ ok: 1 }), { headers: { "content-type": "application/json; charset=utf-8" } });
        case "/array":
          return json([1, 2, 3]);
        case "/empty":
          return new Response("", { headers: { "content-type": "application/json" } });
        case "/nocontent":
          return new Response(null, { status: 204 });
        case "/redirect":
          return Response.redirect(`http://127.0.0.1:${port}/json`, 302);
        case "/large":
          return json({ pad: "x".repeat(Number(u.searchParams.get("n") ?? 1000)) });
        case "/many":
          return json(Array.from({ length: Number(u.searchParams.get("n") ?? 10) }, (_, i) => i));
        case "/zeros":
          return new Response(new Uint8Array(Number(u.searchParams.get("n") ?? 10)), { headers: { "content-type": "application/octet-stream" } });
        case "/slow":
          await Bun.sleep(Number(u.searchParams.get("ms") ?? 1500));
          return json({ slow: true });
        case "/image.png":
          return new Response(png.slice(), { headers: { "content-type": "image/png" } });
        default:
          return new Response("not found", { status: 404 });
      }
    },
  });
}

if (import.meta.main) {
  const s = startWebServer();
  console.log(`web fixture server on http://127.0.0.1:${s.port}`);
}
