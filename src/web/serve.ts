import { mkdtempSync, readFileSync, realpathSync, rmSync, watch } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findJungle } from "../build/build.ts";
import { listenForWatch, newsText } from "../device/controller.ts";
import { bridge } from "./bridge.ts";

function livePage(html: string, revision: number, session: string, port: number) {
  const client = `<script type="module">
const notice = document.createElement("pre");
notice.setAttribute("role", "alert");
notice.style.cssText = "position:fixed;inset:auto 0 0;z-index:2147483647;margin:0;padding:1em;max-height:32vh;overflow:auto;white-space:pre-wrap;background:#38191b;color:white";
function show(message) {
  if (notice.textContent === message) return;
  notice.textContent = message;
  if (message) document.body.append(notice);
  else notice.remove();
}
async function poll() {
  try {
    const status = await (await fetch("/status")).json();
    if (status.revision && (status.session !== "${session}" || status.revision > ${revision})) {
      if (!window.mjRecording) return location.reload();
      show(window.mjRecording === "on" ? "A new build is ready. It loads when your recording is saved." : "");
    } else show(status.error || ${revision ? '""' : '"Building watch app…"'});
  } catch {
    show("Lost connection to mj serve. Retrying…");
  }
  setTimeout(poll, 500);
}
poll();
</script>`;
  return html.replace("connect-src 'none'", `connect-src 'self' ws://127.0.0.1:${port} ws://localhost:${port}`).replace(/<\/body>\s*<\/html>\s*$/, () => client + "</body></html>");
}

export function serveApp(app: string, port: number, device: string, withController = false) {
  findJungle(app);
  const status = { session: crypto.randomUUID(), revision: 0, building: false, error: null as string | null };
  const { server, browserToken, controller, isShot, cleanup } = bridge(port, () => page, status);
  let page = livePage('<!doctype html><meta charset="utf-8"><title>mj serve</title><body></body></html>', 0, status.session, server.port!);
  process.on("exit", cleanup);
  const root = realpathSync(app);
  const scratch = mkdtempSync(join(tmpdir(), "mj-serve-"));
  const output = join(scratch, "index.html");
  let child: Bun.Subprocess | undefined;
  let timer: Timer | undefined;
  let pending = false;
  async function rebuild() {
    if (status.building) {
      pending = true;
      return;
    }
    status.building = true;
    try {
      const proc = Bun.spawn([process.execPath, join(import.meta.dir, "../cli.ts"), "web", app, output, "--build", "--debug", "--webmcp", "--device", device], {
        env: { ...process.env, MJ_SERVE_TOKEN: browserToken }, stdout: "ignore", stderr: "pipe",
      });
      child = proc;
      const diagnostics = await new Response(proc.stderr).text();
      if (diagnostics) process.stderr.write(diagnostics);
      if (await proc.exited !== 0) throw new Error(diagnostics.trim() || "mj web failed");
      page = livePage(readFileSync(output, "utf8"), status.revision + 1, status.session, server.port!);
      status.revision++;
      status.error = null;
      console.log(`Ready (revision ${status.revision})`);
    } catch (error) {
      status.error = error instanceof Error ? error.message : String(error);
    } finally {
      child = undefined;
      status.building = false;
      if (pending) {
        pending = false;
        void rebuild();
      }
    }
  }

  const watcher = watch(app, { recursive: true }, (_, file) => {
    if (!file || isShot(join(root, file)) || /(^|[\\/])(bin|out|build|node_modules|\.[^\\/]+)([\\/]|$)/.test(file)) return;
    clearTimeout(timer);
    pending = false;
    timer = setTimeout(rebuild, 200);
  });
  function stop() {
    watcher.close();
    clearTimeout(timer);
    child?.kill();
    server.stop(true);
    process.exit();
  }
  process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  console.log(`mj serve ${server.url} (${device}, debug page includes source)`);
  void rebuild();
  if (!withController) return;
  let offered = false;
  const stopListening = listenForWatch({
    heard: ({ events }) => controller.hear(events),
    news(news) {
      offered ||= news.news === "ready";
      if (news.news === "lost" || news.news === "failed") controller.lost();
      if (!("why" in news)) return console.log(newsText(news));
      console.error(newsText(news));
      if (news.news === "failed" && !offered) process.exit(1);
    },
  });
  process.on("exit", stopListening);
}
