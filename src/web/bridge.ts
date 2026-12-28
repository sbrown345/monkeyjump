import type { ServerWebSocket } from "bun";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { changeComments, playPage } from "../tools/play.ts";
import { ControllerFeed } from "./controller-feed.ts";
import { earlierBuilds, readEarlier } from "./build-store.ts";
import type { NoteDesk } from "./note-desk.ts";
import { RECORDINGS, saveRecording } from "./save-recording.ts";
import { LIVE_TIMEOUT_MS, type LiveRequest, liveStep, shotKey, tokenPath } from "./live.ts";

interface Tab {
  session: string;
  visible?: boolean;
  title?: string;
  watch?: string;
  pending?: { id: string; finish(response: Response): void };
}
const command = z.object({
  session: z.string().optional(),
  lines: z.array(z.string()).min(1).max(64),
  shots: z.array(z.string()).max(8),
});
const uuid = z.uuid();
const shortId = (session: string) => session.slice(0, 8).toLowerCase();
const label = (value: unknown) => typeof value === "string" ? value.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim().slice(0, 100) || undefined : undefined;
const fail = (status: number, error: string) => new Response(error, { status });
const why = (error: unknown) => error instanceof z.ZodError ? error.issues.map((i) => i.message).join(". ") : error instanceof Error ? error.message : String(error);

export function bridge(port: number, page: () => string | Promise<string>, status: object, timeoutMs = LIVE_TIMEOUT_MS, recordings = RECORDINGS, playing?: string, desk?: NoteDesk, builds?: string) {
  const token = crypto.randomUUID(), browserToken = crypto.randomUUID();
  const played = (name: string) => (name === "" ? playing : /^[\w-]+$/.test(name) ? join(recordings, name) : undefined);
  const tabs = new Map<string, ServerWebSocket<Tab>>();
  const screenshots = new Set<string>();
  const controller = new ControllerFeed<ServerWebSocket<Tab>>();
  const inView = () => [...tabs.values()].filter((tab) => tab.data.visible);
  const talkNow = () => JSON.stringify({ talk: desk!.talk });
  if (desk) desk.openPages = () => tabs.size;
  if (desk) desk.onChange = () => { for (const ws of tabs.values()) ws.send(talkNow()); };
  const server = Bun.serve({
    hostname: "127.0.0.1", port, development: false, maxRequestBodySize: 256 * 1024 * 1024, idleTimeout: 30,
    websocket: {
      data: {} as Tab,
      maxPayloadLength: 16 * 1024 * 1024,
      open(ws) {
        while (tabs.has(shortId(ws.data.session))) ws.data.session = crypto.randomUUID();
        const id = shortId(ws.data.session);
        tabs.set(id, ws);
        ws.send(JSON.stringify({ session: ws.data.session, shortId: id }));
        if (desk) ws.send(talkNow());
      },
      close(ws) {
        tabs.delete(shortId(ws.data.session));
        controller.leave(ws, inView());
        ws.data.pending?.finish(fail(503, "Watch tab disconnected. Check mj live sessions"));
      },
      message(ws, message) {
        const { pending, session } = ws.data;
        try {
          const reply = JSON.parse(String(message));
          if (typeof reply.visible === "boolean") {
            ws.data.visible = reply.visible;
            if (reply.visible) controller.follow(ws);
            else controller.leave(ws, inView());
            if (reply.title !== undefined) ws.data.title = label(reply.title);
            if (reply.watch !== undefined) ws.data.watch = label(reply.watch);
            return;
          }
          if (!pending || reply.id !== pending.id) return;
          if (typeof reply.error === "string") pending.finish(fail(409, reply.error));
          else if (Array.isArray(reply.results)) pending.finish(Response.json({ session, results: reply.results }));
          else pending.finish(fail(502, "Invalid watch reply"));
        } catch { pending?.finish(fail(502, "Invalid watch reply")); }
      },
    },
    async fetch(request, server) {
      const url = new URL(request.url), host = request.headers.get("host"), origin = request.headers.get("origin");
      if (host !== `127.0.0.1:${server.port}` && host !== `localhost:${server.port}`) return fail(403, "Invalid host");
      if (origin !== null && origin !== `http://${host}`) return fail(403, "Invalid origin");
      if (url.pathname === "/watch") {
        if (!origin || url.searchParams.get("token") !== browserToken) return fail(403, "Invalid watch token");
        const session = uuid.safeParse(url.searchParams.get("session")).data ?? crypto.randomUUID();
        if (server.upgrade(request, { data: { session } })) return;
        return fail(400, "WebSocket required");
      }
      if (url.pathname === "/recording") {
        if (!origin || url.searchParams.get("token") !== browserToken) return fail(403, "Invalid watch token");
        if (request.method !== "POST") return fail(405, "POST required");
        try {
          const path = await saveRecording(await request.formData(), recordings);
          console.log(`Saved recording ${path}`);
          return Response.json({ path });
        } catch (error) { return fail(400, String(error)); }
      }
      if (url.pathname === "/comments") {
        if (!origin || url.searchParams.get("token") !== browserToken) return fail(403, "Invalid watch token");
        if (request.method !== "POST") return fail(405, "POST required");
        const path = played(url.searchParams.get("play") ?? "");
        if (!path) return fail(404, "There is no such recording");
        try { return Response.json(changeComments(path, await request.json())); }
        catch (error) { return fail(400, String(error)); }
      }
      if (builds && /^\/builds(\/|$)/.test(url.pathname)) {
        if (!origin || url.searchParams.get("token") !== browserToken) return fail(403, "Invalid watch token");
        if (request.method !== "POST") return fail(405, "POST required");
        const name = url.pathname.slice("/builds/".length), build = name && readEarlier(builds, name);
        if (!name) return Response.json(earlierBuilds(builds));
        return build ? new Response(build) : fail(404, "That build isn't kept any more");
      }
      if (desk && url.pathname === "/notes" && !origin) {
        if (request.headers.get("authorization") !== `Bearer ${token}`) return fail(403, "Invalid live token");
        if (request.method !== "POST") return fail(405, "POST required");
        server.timeout(request, 0);
        try { return await desk.ask(await request.json()); }
        catch (error) { return fail(409, why(error)); }
      }
      if (desk && /^\/notes(\/|$)/.test(url.pathname)) {
        if (!origin || url.searchParams.get("token") !== browserToken) return fail(403, "Invalid watch token");
        if (request.method !== "POST") return fail(405, "POST required");
        const [, id, what] = /^\/notes\/(\d+)\/(tape|look|done)$/.exec(url.pathname) ?? [];
        server.timeout(request, 0);
        try {
          if (url.pathname === "/notes") return await desk.say(await request.formData());
          if (what) return what === "tape" ? desk.tape(Number(id)) : what === "done" ? desk.putAway(Number(id)) : await desk.pictureOf(Number(id));
        } catch (error) { return fail(400, why(error)); }
      }
      if (url.pathname !== "/live") {
        if (request.method !== "GET") return new Response(null, { status: 405 });
        const headers = { "Cache-Control": "no-store", "X-Frame-Options": "DENY" };
        if (url.pathname === "/status") return Response.json(status, { headers });
        const html = (text: string) => new Response(text, { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
        if (url.pathname.startsWith("/play/")) {
          const name = url.pathname.slice("/play/".length), path = name && played(name);
          if (!path) return fail(404, "There is no such recording");
          try { return html(await playPage(path, { token: browserToken, name })); }
          catch (error) { return fail(404, error instanceof Error ? error.message : String(error)); }
        }
        const { note, choice } = /^\/(?:choice\/(?<note>\d+)\/(?<choice>\d+)|moment\/(?<note>\d+))$/.exec(url.pathname)?.groups ?? {};
        if (desk && note) {
          server.timeout(request, 0);
          try { return html(choice === undefined ? desk.momentPage(Number(note)) : await desk.choicePage(Number(note), Number(choice))); }
          catch (error) { return fail(404, why(error)); }
        }
        if (url.pathname !== "/") return new Response(null, { status: 404 });
        return html(await page());
      }
      if (origin !== null || request.headers.get("authorization") !== `Bearer ${token}`) return fail(403, "Invalid live token");
      if (request.method !== "POST") return fail(405, "POST required");
      const input = command.safeParse(await request.json().catch(() => null));
      if (!input.success) return fail(400, "Expected 1–64 live steps and at most 8 shots");
      const { lines, session, shots } = input.data;
      const sessions = Array.from(tabs, ([shortId, ws]) => {
        const { session, title, watch, visible, pending } = ws.data;
        return { session, shortId, title, watch, visible, busy: !!pending };
      });
      if (lines.length === 1 && lines[0] === "sessions") return Response.json({ sessions });
      let steps;
      try { steps = lines.map(liveStep); }
      catch (error) { return fail(400, String(error)); }
      if (steps.filter((s) => s.tool === "shot").length !== shots.length) return fail(400, "Missing screenshot destination");
      if (!sessions.length) return fail(503, session && session !== "visible" ? "Session disconnected. Check mj live sessions" : "Open the mj serve URL in a browser and wait for the watch");
      function choose(reason: string) {
        const list = sessions.map(({ shortId, title, watch, visible, busy }) =>
          `  --session ${shortId}  ${title ?? "Unknown app"} · ${watch ?? "Unknown watch"} · ${visible === undefined ? "visibility unknown" : visible ? "visible" : "hidden"}${busy ? " · busy" : ""}`);
        if (sessions.filter((tab) => tab.visible).length > 1) {
          list.push("Multiple watches report being visible. Embedded browsers such as T3 Code can keep background tabs visible. Copy the session ID from mj DevTools on the intended watch and use --session ID.");
        }
        return fail(409, [reason, ...list].join("\n"));
      }
      let target = sessions[0]!;
      if (session === "visible") {
        const visible = sessions.filter((tab) => tab.visible);
        if (visible.length !== 1 || sessions.some((tab) => tab.visible === undefined)) {
          return choose("--session visible requires exactly one visible tab and known visibility for every tab. Choose a session:");
        }
        target = visible[0]!;
      } else if (session !== undefined) {
        const match = sessions.find((tab) => tab.session === session || tab.shortId === session);
        if (!match) return fail(503, "Session disconnected. Check mj live sessions");
        target = match;
      } else if (sessions.length > 1) return choose("Multiple watch tabs. Choose a session:");
      const ws = tabs.get(target.shortId)!;
      if (ws.data.pending) return fail(409, "Watch tab is busy. Wait for the current script to finish");
      const tab = ws.data;
      const call: LiveRequest = { id: crypto.randomUUID(), deadline: Date.now() + timeoutMs, steps };
      return new Promise<Response>((resolve) => {
        const cancel = () => {
          finish(fail(504, "Watch tab timed out. Check the tab before retrying"));
          ws.terminate();
        };
        const timer = setTimeout(cancel, timeoutMs);
        function finish(response: Response) {
          clearTimeout(timer);
          request.signal.removeEventListener("abort", cancel);
          delete tab.pending;
          if (response.ok && shots.length) {
            for (const key of shots) screenshots.add(key);
            setTimeout(() => { for (const key of shots) screenshots.delete(key); }, 2000);
          }
          resolve(response);
        }
        tab.pending = { id: call.id, finish };
        request.signal.addEventListener("abort", cancel);
        if (request.signal.aborted || ws.send(JSON.stringify(call)) === 0) cancel();
      });
    },
  });
  const path = tokenPath(server.port!), temporary = path + "." + process.pid;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(temporary, token, { mode: 0o600, flag: "wx" });
  renameSync(temporary, path);
  return { server, browserToken, controller, isShot: (path: string) => screenshots.size && screenshots.has(shotKey(path)), cleanup: () => rmSync(path, { force: true }) };
}
