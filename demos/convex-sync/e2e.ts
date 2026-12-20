import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import jsQR from "jsqr";
import { buildCold } from "../../src/build/build.ts";
import { Session } from "../../src/session.ts";

const DIR = import.meta.dir;
const SITE = process.env.SYNC_SITE_URL ?? "http://127.0.0.1:3211";
const OUT = join(DIR, "out");
mkdirSync(OUT, { recursive: true });

const up = async () => {
  try {
    return (await fetch(`${SITE}/api/pair/poll`, { method: "POST", body: "{}" })).ok;
  } catch {
    return false;
  }
};
let backend: ReturnType<typeof Bun.spawn> | null = null;
if (!(await up())) {
  backend = Bun.spawn(["bunx", "convex", "dev"], { cwd: DIR, env: { ...process.env, CONVEX_AGENT_MODE: "anonymous" }, stdout: "ignore", stderr: "ignore" });
  for (let i = 0; i < 120 && !(await up()); i++) await Bun.sleep(500);
  if (!(await up())) throw new Error(`the local Convex backend didn't come up on ${SITE}`);
}

const post = async (path: string, body: unknown) => (await fetch(SITE + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json() as Promise<Record<string, unknown>>;
const failures: string[] = [];
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures.push(what);
};

try {
  const prg = join(DIR, "watch", "bin", "Sync.prg");
  const built = buildCold(join(DIR, "watch"), { out: prg });
  if (!built.ok) throw new Error(built.raw);

  const s = new Session(prg, { phone: { live: true, allowHttp: true } });
  const shot = (name: string) => {
    const c = s.sim.screenshot();
    writeFileSync(join(OUT, name), c.toPNG());
    return c;
  };
  s.start();
  s.run("wait 2s");
  const pairLine = s.sim.log.find((l) => l.text.startsWith("pair code "))?.text ?? "";
  const [, code, url] = pairLine.split(" ").slice(1);
  check(!!code, `the watch shows a pairing code (${code})`);

  const screen = shot("1-pair.png");
  const rgba = new Uint8ClampedArray(screen.w * screen.h * 4);
  screen.px.forEach((v, i) => rgba.set([(v >>> 16) & 255, (v >>> 8) & 255, v & 255, 255], i * 4));
  const scanned = jsQR(rgba, screen.w, screen.h)?.data;
  check(scanned === url, `the QR code on the screen scans to ${scanned}`);

  const secret = `e2e-${crypto.randomUUID()}`;
  check((await post("/api/pair/confirm", { code, secret, deviceName: "monkeyjump fenix 9 Pro" })).ok === true, "the web page links the watch");
  await post("/api/web/set", { secret, key: "hello", value: "from the web" });

  s.run("wait 7s");
  check(s.sim.log.some((l) => l.text === "paired"), "the watch picks up its token");
  check(s.sim.log.some((l) => /^synced v\d+ 1 items$/.test(l.text)), "the watch pulls the web's item");
  shot("2-synced.png");

  s.run("press enter; wait 4s");
  const list = await post("/api/web/list", { secret });
  const taps = (list.items as { key: string; value: unknown }[]).find((i) => i.key === "taps")?.value;
  check(taps === 1, `a SELECT press reaches the web (taps = ${taps})`);
  shot("3-tapped.png");
  check(s.sim.crash === null, "no crash");

  console.log(`\nweb requests (${s.sim.webLog.length}):`);
  for (const r of s.sim.webLog) console.log(`  ${(r.ms / 1000).toFixed(1).padStart(5)} s  ${r.op} ${r.url.replace(SITE, "")} -> ${r.code}`);
  console.log(`\nscreenshots in ${OUT}`);
} finally {
  backend?.kill();
}
process.exit(failures.length ? 1 : 0);
