import { type FSWatcher, mkdtempSync, readFileSync, realpathSync, rmSync, watch } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { findJungle } from "../build/build.ts";
import { pathsNamedIn } from "../build/slow.ts";
import { listenForWatch, newsText } from "../device/controller.ts";
import { bridge } from "./bridge.ts";
import { buildFolder } from "./build-store.ts";
import { NoteDesk } from "./note-desk.ts";

const EDITS_SETTLE_MS = 200;
// An edit reaches the watcher, which waits EDITS_SETTLE_MS for the next one.
const EDITS_SEEN_WITHIN_MS = 2 * EDITS_SETTLE_MS;
const NEVER = Infinity;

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
      const held = status.session === "${session}" && window.mjHoldBuild?.(${revision});
      if (!window.mjRecording && !held) return location.reload();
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
  const desk = new NoteDesk({ app: realpathSync(app), revision: () => status.revision, settled, build: async (dir) => livePage(await exportPage(dir), NEVER, status.session, server.port!), current: () => (status.revision ? livePage(html, NEVER, status.session, server.port!) : page) });
  const keepIn = buildFolder(app, device);
  const { server, browserToken, controller, isShot, cleanup } = bridge(port, () => page, status, undefined, undefined, undefined, desk, keepIn);
  let html = '<!doctype html><meta charset="utf-8"><title>mj serve</title><body></body></html>';
  let page = livePage(html, 0, status.session, server.port!);
  process.on("exit", cleanup);
  const root = realpathSync(app);
  const scratch = mkdtempSync(join(tmpdir(), "mj-serve-"));
  const children = new Set<Bun.Subprocess>();
  let timer: Timer | undefined;
  let pending = false;
  async function exportPage(dir: string, keep?: string): Promise<string> {
    const output = join(scratch, `${crypto.randomUUID()}.html`);
    const proc = Bun.spawn([process.execPath, join(import.meta.dir, "../cli.ts"), "web", dir, output, "--build", "--debug", "--webmcp", "--device", device], {
      env: { ...process.env, MJ_SERVE_TOKEN: browserToken, MJ_KEEP_BUILDS: keep }, stdout: "ignore", stderr: "pipe",
    });
    children.add(proc);
    try {
      const diagnostics = await new Response(proc.stderr).text();
      if (diagnostics) process.stderr.write(diagnostics);
      if (await proc.exited !== 0) throw new Error(diagnostics.trim() || "mj web failed");
      return readFileSync(output, "utf8");
    } finally {
      children.delete(proc);
      rmSync(output, { force: true });
    }
  }
  async function settled() {
    if (namedOutside().some((path) => !watchers.has(path))) void rebuild();
    await Bun.sleep(EDITS_SEEN_WITHIN_MS);
    while (timer || status.building) await Bun.sleep(50);
    return status.error;
  }
  async function rebuild() {
    timer = undefined;
    if (status.building) {
      pending = true;
      return;
    }
    status.building = true;
    try {
      watchOutside();
      html = await exportPage(app, keepIn);
      page = livePage(html, status.revision + 1, status.session, server.port!);
      status.revision++;
      status.error = null;
      console.log(`Ready (revision ${status.revision})`);
    } catch (error) {
      status.error = error instanceof Error ? error.message : String(error);
    } finally {
      status.building = false;
      if (pending) {
        pending = false;
        void rebuild();
      }
    }
  }

  const changed = (folder: string) => (_: string, file: string | null) => {
    if (!file || isShot(join(folder, file)) || /(^|[\\/])(bin|out|build|node_modules|\.[^\\/]+)([\\/]|$)/.test(file)) return;
    clearTimeout(timer);
    pending = false;
    timer = setTimeout(rebuild, EDITS_SETTLE_MS);
  };
  const watchers = new Map<string, FSWatcher>([[root, watch(root, { recursive: true }, changed(root))]]);
  const namedOutside = () => pathsNamedIn(findJungle(root)).filter((path) => !path.startsWith(root + sep));
  function watchOutside() {
    const outside = namedOutside();
    for (const [path, watcher] of watchers) if (path !== root && !outside.includes(path)) { watcher.close(); watchers.delete(path); }
    for (const path of outside) if (!watchers.has(path)) watchers.set(path, watch(path, { recursive: true }, changed(path)));
  }
  function stop() {
    for (const watcher of watchers.values()) watcher.close();
    clearTimeout(timer);
    for (const child of children) child.kill();
    desk.close();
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
