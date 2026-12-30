import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { type ApiIndex, signatureArity } from "../api/apimir.ts";
import { Canvas } from "../gfx/canvas.ts";
import { Font } from "../gfx/font.ts";
import { blit, ellipseRing, Raster } from "../gfx/raster.ts";
import { lint } from "../lint/lint.ts";
import { apiSymbols, harvestedApiSymbols } from "../prg/debugxml.ts";
import { containerStrings, isReleaseBuild, type Prg, SECTION } from "../prg/reader.ts";
import { type FontEntry } from "../sim/profile.ts";
import { routeFilePath, type PhoneOptions } from "../sim/phone.ts";
import type { Simulator } from "../sim/sim.ts";
import { decodeWav } from "../sim/sound.ts";
import { appFacts, usesAnt } from "./app-facts.ts";
import { companionScript } from "./companion.ts";
import { buildConstants } from "./constants.ts";
import { keepBuild } from "./build-store.ts";
import { appFiles, type AppInfo, packApp, type Squeeze, type WebApp } from "./bundle.ts";
import { capOf } from "./keys.ts";
import { boldParts, withoutBold } from "./bold.ts";
import { checkSwipeButtons, controlsOn, CURSOR_PX, DEFAULT_THEME, highlightsOn, iconsOn, keysOn, pageLinks, type PageSettings, readableOn, surround, watchShop } from "./settings.ts";
import { SLIME_SHAPES } from "./theme.ts";

export const LICENCES = readFileSync(join(import.meta.dir, "licenses.txt"), "utf8");
const CARD = { width: 1200, height: 630, bezel: 0xff2a2d31, bezelPx: 14 };
const DIGITS = "0123456789";
// Google's Roboto, under the Apache licence. The other fonts Garmin installs are Garmin's, or changed by it.
export const OPEN_FONT = /^Roboto(Condensed)?-(Regular|Medium|Bold|Italic)\.ttf$/;
const PRIVATE_SECTIONS: number[] = [SECTION.DEBUG, SECTION.PC_TO_LINE_NUM, SECTION.DEVELOPER_SIGNATURE, SECTION.APP_STORE_SIGNATURE];

export interface WebExportOptions {
  title: string;
  page?: PageSettings;
  debug?: boolean;
  noSource?: boolean;
  split?: boolean;
  keepIn?: string; // a folder that keeps this build for the pages of the next ones
  tests?: { prg: Prg; run: boolean };
  link?: PhoneOptions;
  garminFonts?: boolean;
  ciq?: string;
  storage?: Record<string, unknown>;
  mic?: string;
  watch?: [key: string, value: string][];
  sourceDir?: string | null;
  companion?: string;
  // 9 makes the smallest page. Less is quicker, which matters for an app with much art that is only used here.
  squeeze?: Squeeze;
}

export interface AnotherWatch { sim: Simulator; tests?: WebExportOptions["tests"] }

export interface WebExportResult {
  path: string;
  devices: { id: string; name: string; bytes: number }[];
  bytes: number;
  card?: string;
  beside: string[];
  watches?: 1 | 2;
  sourceFiles: number;
  routes: number;
  hiddenTilt: boolean;
  microphone?: "recording" | "silent";
  standIns: { font: string; drawnWith: string }[];
  garminFonts: string[];
}

// The debug sections hold the build machine's source paths, and the signature names the developer key.
export function publicPrg(prg: Prg): Uint8Array {
  const kept = prg.sections.filter((s) => !PRIVATE_SECTIONS.includes(s.sentinel)).map((s) => prg.bytes.subarray(s.offset, s.offset + 8 + s.length));
  return new Uint8Array(Buffer.concat([...kept, new Uint8Array(8)]));
}

function standInFor(file: string): string {
  const bold = /bold/i.test(basename(file)), medium = /medium/i.test(basename(file));
  const wanted = bold ? ["Roboto-Bold.ttf", "Roboto-Medium.ttf"] : medium ? ["Roboto-Medium.ttf"] : [];
  const found = [...wanted, "Roboto-Regular.ttf"].map((name) => join(dirname(file), name)).find((path) => existsSync(path));
  if (!found) throw new Error(`no Roboto font in ${dirname(file)} to draw ${basename(file)} with; --garmin-fonts puts Garmin's own in the page, for your use only`);
  return found;
}

function scaledStandIn(font: FontEntry): FontEntry {
  const real = new Font(font), file = standInFor(font.file);
  const probePx = 100;
  const emPx = (probePx * real.width(DIGITS)) / new Font({ file, emPx: probePx }).width(DIGITS);
  return { file, emPx, ascent: real.ascent, descent: real.descent };
}

function chooseFonts(sim: Simulator, keepGarmin: boolean) {
  const embedded: Record<string, Uint8Array> = {};
  const standIns = new Map<string, string>();
  const garminFonts = new Set<string>();
  const embed = (name: string, file: string) => (embedded[name] ??= readFileSync(file));
  const mayEmbed = (file: string) => {
    if (OPEN_FONT.test(basename(file))) return true;
    if (keepGarmin) garminFonts.add(basename(file));
    return keepGarmin;
  };
  const system = sim.profile.fonts.map((font) => {
    if (!existsSync(font.file)) return { ...font, file: basename(font.file) };
    const chosen = mayEmbed(font.file) ? font : scaledStandIn(font);
    if (chosen !== font) standIns.set(basename(font.file), basename(chosen.file));
    embed(basename(chosen.file), chosen.file);
    return { ...chosen, file: basename(chosen.file) };
  });
  const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const { strings, containers } = sim.prg;
  const named = new Set([strings, ...[...containers.values()].map((c) => containerStrings(c).strings)].flatMap((found) => [...found.values()].map(plain)));
  const { faces: onWatch, lettersFrom = {} } = sim.profile;
  const asked = Object.keys(onWatch).filter((face) => named.has(plain(face)));
  for (const face of new Set(asked.flatMap((face) => [face, ...(lettersFrom[face] ?? [])]))) {
    const file = onWatch[face];
    if (!file || !existsSync(file)) continue;
    const source = mayEmbed(file) ? file : standInFor(file);
    if (source !== file) standIns.set(basename(file), basename(source));
    embed(basename(file), source);
  }
  const faces = Object.fromEntries(Object.entries(sim.profile.faces).map(([face, file]) => [face, basename(file)]));
  return { system, faces, embedded, standIns: [...standIns].map(([font, drawnWith]) => ({ font, drawnWith })), garminFonts: [...garminFonts] };
}

function shortNames(paths: string[]): Map<string, string> {
  const parts = new Map(paths.map((path) => [path, path.replaceAll("\\", "/").split("/")]));
  const maxDepth = Math.max(1, ...[...parts.values()].map((p) => p.length));
  return new Map(paths.map((path) => {
    let depth = 1;
    const name = (p: string) => parts.get(p)!.slice(-depth).join("/");
    while (depth < maxDepth && paths.some((other) => other !== path && name(other) === name(path))) depth++;
    return [path, name(path)];
  }));
}

function insideRoot(root: string | null | undefined, file: string): boolean {
  if (root === undefined) return true;
  if (root === null) return false;
  try {
    const base = realpathSync(root), real = realpathSync(file);
    return real === base || real.startsWith(base + sep);
  } catch {
    return false;
  }
}

function debugInfo({ prg, profile, prgPath }: Simulator, { tests, noSource, page, ciq = profile.ciqVersion, sourceDir }: WebExportOptions): AppInfo["debug"] {
  const names = shortNames([...new Set([...prg.lines, ...(tests?.prg.lines ?? [])].map((l) => l.file))]);
  const named = (lines: Prg["lines"]) => lines.map((l) => ({ ...l, file: names.get(l.file)! }));
  const lines = named(prg.lines);
  return {
    files: Object.fromEntries([...names].filter(([path]) => !noSource && path.endsWith(".mc") && existsSync(path) && insideRoot(sourceDir, path)).map(([path, name]) => [name, readFileSync(path, "utf8")])),
    lines,
    locals: prg.locals,
    ...(!noSource && { lint: lint({ ...prg, lines }, { ciq, profile }) }),
    ...(!noSource && page?.devtools !== undefined && { tabs: page.devtools, constants: buildConstants(prgPath, (source) => insideRoot(sourceDir, source)) }),
    ...(tests && { tests: { lines: named(tests.prg.lines), run: tests.run } }),
  };
}

function selfContained({ routesDir, live: _live, allowHttp: _http, ...link }: PhoneOptions): PhoneOptions {
  return { ...link, routes: link.routes?.map(({ file, ...route }) => (file === undefined ? route : { ...route, contentType: route.contentType ?? "application/octet-stream", base64: readFileSync(routeFilePath(routesDir, file)).toString("base64") })) };
}

function micRecording(sim: Simulator, file: string | undefined): Uint8Array | undefined {
  if (file === undefined) return undefined;
  if (!sim.hasPermission("AudioInput")) throw new Error("--mic: this app doesn't have the AudioInput permission, so it can't record");
  if (!existsSync(file)) throw new Error(`--mic: there is no ${file}`);
  const wav = readFileSync(file);
  if (!decodeWav(wav)) throw new Error(`--mic ${file}: not a PCM WAV file mj can read (8 or 16-bit)`);
  return wav;
}

export async function browserScript(entry: string): Promise<string> {
  const standIn = (name: string) => join(import.meta.dir, "node", `${name}.ts`);
  const built = await Bun.build({
    entrypoints: [resolve(import.meta.dir, entry)],
    target: "browser",
    format: "esm",
    minify: true,
    throw: false,
    define: { MJ_SERVE_TOKEN: JSON.stringify(process.env.MJ_SERVE_TOKEN ?? ""), "process.platform": '"linux"', "process.env.MJ_BOOST": "undefined", "process.env.CIQ_SDK": "undefined" },
    plugins: [{
      name: "node modules for a page",
      setup(build) {
        build.onResolve({ filter: /^node:(fs|os|zlib|crypto|child_process)$/ }, ({ path }) => ({ path: standIn(path.slice("node:".length)) }));
      },
    }],
  });
  if (!built.success) throw new Error(`the page's script didn't build:\n${built.logs.join("\n")}`);
  return built.outputs[0]!.text();
}

export const inlineScript = (code: string) => code.replace(/<\/script/gi, "<\\/script").replaceAll("<!--", "\\x3C!--");

const LEAVES = '<svg viewBox="0 0 12 12" role="img" aria-label="(opens in a new tab)"><path d="M4 2h6v6M10 2 2.5 9.5"/></svg>';
const sameSite = (url: string, page?: string) => page !== undefined && new URL(url).origin === new URL(page).origin;
export const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function cardImage(sim: Simulator, hex: string): Canvas {
  const { width, height, bezel, bezelPx } = CARD, background = 0xff000000 + parseInt(hex.slice(1), 16);
  const shot = sim.screenshot(), card = new Canvas(width, height, false), raster = new Raster(card);
  raster.fillRect(0, 0, width, height, { color: background });
  const x = Math.round((width - shot.w) / 2), y = Math.round((height - shot.h) / 2);
  if (sim.profile.round) {
    const src = shot.px, radius = Math.min(shot.w, shot.h) / 2;
    for (let sy = 0; sy < shot.h; sy++) for (let sx = 0; sx < shot.w; sx++) {
      if (Math.hypot(sx + 0.5 - shot.w / 2, sy + 0.5 - shot.h / 2) > radius) src[sy * shot.w + sx] = background;
    }
  }
  blit(raster, shot, x, y);
  if (sim.profile.round) raster.fill(ellipseRing(width / 2, height / 2, (shot.w + bezelPx) / 2, (shot.w + bezelPx) / 2, bezelPx), { color: bezel });
  return card;
}

function iconUrl(sim: Simulator): string | undefined {
  const icon = sim.res.launcherIcon();
  return icon ? `data:image/png;base64,${Buffer.from(icon.toPNG()).toString("base64")}` : undefined;
}

function cardAddress(page: string, image: string): { page: string; image: string } {
  const url = new URL(page);
  if (!url.pathname.endsWith("/") && !basename(url.pathname).includes(".")) url.pathname += "/";
  return { page: url.href, image: new URL(encodeURIComponent(image), url).href };
}

function watchesFor(sim: Simulator, asked: 1 | 2 | undefined): 1 | 2 | undefined {
  if (usesAnt(sim)) return asked ?? 1;
  if (asked === 2) throw new Error("two watches in a page talk over ANT, and this app doesn't have the Ant permission");
  return undefined;
}

// The simulator needs how many parameters a call takes, and DevTools the names of a drawing call's. The rest of the
// SDK's declaration stays out of the page.
function withoutDeclarations(api: ApiIndex): ApiIndex {
  const outline = (scope: string, signature: string) => {
    if (/^\([\w, ]*\)$/.test(signature)) return signature; // from a page that this process has opened
    const count = signatureArity(signature) ?? 0, names = [...signature.matchAll(/[(,]\s*(\w+) as /g)].map((m) => m[1]!);
    return `(${(scope === "Toybox.Graphics.Dc" && names.length === count ? names : Array(count).fill("_")).join(", ")})`;
  };
  const scopes = Object.entries(api.scopes).map(([scope, members]) => [scope, Object.fromEntries(Object.entries(members).map(([name, m]) => [name, m.signature === undefined ? m : { ...m, signature: outline(scope, m.signature) }]))]);
  return { ...api, scopes: Object.fromEntries(scopes) };
}

export function packWebApp(sim: Simulator, o: WebExportOptions, savedApart = "") {
  const { prg, profile } = sim;
  const watches = watchesFor(sim, o.page?.watches);
  const { system, faces, embedded, standIns, garminFonts } = chooseFonts(sim, !!o.garminFonts);
  const facts = appFacts(sim), tiltControl = !!o.page?.tilt;
  if (tiltControl && !facts.tilt) throw new Error("the page has no use for a tilt control: this app doesn't read the accelerometer");
  const keys = keysOn(profile, o.page?.keys ?? {}), tilting = tiltControl ? Object.keys(keys).filter((key) => "wasd".includes(key)) : [];
  if (tilting.length) throw new Error(`W, A, S and D tilt the watch on this page, so its keys can't use ${tilting.map(capOf).join(", ")}: choose others, or leave out "tilt"`);
  if (o.page) checkSwipeButtons(o.page);
  const micWav = micRecording(sim, o.mic);
  const debug = o.debug ? debugInfo(sim, o) : undefined;
  if (o.companion !== undefined && !facts.phoneMessages) throw new Error('"companion" adds a phone app that sends the watch messages, and this app never calls Communications.registerForPhoneAppMessages');
  const packed: WebApp = {
    prg: publicPrg(prg),
    tests: o.debug && o.tests ? publicPrg(o.tests.prg) : undefined,
    micWav,
    fonts: embedded,
    info: {
      title: o.title,
      controls: controlsOn(profile, facts.kind, o.page?.controls ?? {}),
      ...(o.page?.icons && { icons: iconsOn(profile, o.page.icons) }),
      ...(o.page?.highlight && { highlight: highlightsOn(profile, o.page.highlight) }),
      keys,
      storageKey: `mj:${prg.entryPoints[0]?.uuid ?? o.title}${savedApart}`,
      ...facts,
      watches,
      tiltControl,
      webmcp: o.page?.webmcp ?? !!o.debug,
      profile: { ...profile, fonts: system, faces },
      api: withoutDeclarations(sim.api),
      lackingApis: [...sim.lackingApis],
      apiSymbols: [...(isReleaseBuild(prg) ? harvestedApiSymbols() : []), ...apiSymbols(profile.id)],
      ciq: o.ciq,
      storage: o.storage,
      watch: o.watch,
      ...(o.link && { link: selfContained(o.link) }),
      ...(o.companion !== undefined && { companion: o.companion }),
      ...(debug && { debug }),
    },
  };
  return { app: packApp(packed, o.squeeze), packed, watches, usesWeb: facts.web, hasTabs: debug?.tabs !== undefined, sourceFiles: Object.keys(debug?.files ?? {}).length, hiddenTilt: facts.tilt && !tiltControl, ...(sim.hasPermission("AudioInput") && { microphone: micWav ? "recording" as const : "silent" as const }), standIns, garminFonts };
}

// The app, then the simulator that plays it. mj serve's token changes at each start, and the same two still play a kept
// run to the same state.
function buildId(app: string, script: string): string {
  const token = process.env.MJ_SERVE_TOKEN, hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);
  return `${hash(app)}-${hash(token ? script.replaceAll(token, "") : script)}`;
}

function appScript({ sim: { profile }, app }: { sim: Simulator; app: string }, i: number, script: string, split = false): string {
  const build = buildId(app, script);
  const about = { device: profile.id, name: profile.name, shop: watchShop(profile.name), build };
  return `<script id="mj-app${i ? `-${i + 1}` : ""}" class="mj-app" ${Object.entries(about).map(([key, value]) => `data-${key}="${escapeHtml(value)}"`).join(" ")} type="application/zip;base64">${split ? "" : app}</script>`;
}

export async function exportWeb(sim: Simulator, out: string, options: WebExportOptions, others: AnotherWatch[] = []): Promise<WebExportResult> {
  const { profile } = sim, { page = {} } = options;
  const o = page.companion === undefined ? options : { ...options, companion: await companionScript(page.companion) };
  const path = resolve(out);
  const { app, packed, ...first } = packWebApp(sim, o);
  // Two watches' screens differ, so what an app saved about one may not fit the other.
  const more = others.map(({ sim: other, tests }) => ({ sim: other, ...packWebApp(other, { ...o, tests }, `@${other.profile.id}`) }));
  const builds = [{ sim, app, ...first }, ...more];
  const cardPath = path.replace(/\.html?$/i, "") + ".png";
  const address = page.url === undefined ? undefined : cardAddress(page.url, basename(cardPath));
  const card = address && [
    ["og:url", address.page], ["og:image", address.image], ["og:image:width", CARD.width], ["og:image:height", CARD.height],
  ].map(([property, content]) => `<meta property="${property}" content="${escapeHtml(String(content))}">`).concat('<meta name="twitter:card" content="summary_large_image">').join("\n");
  const { background, accent } = { ...DEFAULT_THEME, ...page };
  const safeHex = (c: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : fallback);
  const bg = safeHex(background, DEFAULT_THEME.background), acc = safeHex(accent, DEFAULT_THEME.accent), { middle, edge } = surround(bg);
  // The version keeps a browser from playing a new page with the app it cached for the old one.
  const beside = o.split ? builds.map(({ sim: { profile: { id } }, app }) => {
    const zip = Buffer.from(app, "base64"), name = `${basename(path).replace(/\.html?$/i, "")}-${id}.zip`;
    const sha256 = createHash("sha256").update(zip).digest("hex");
    return { device: id, zip, sha256, path: join(dirname(path), name), url: `${encodeURIComponent(name)}?v=${Bun.hash(zip).toString(36)}` };
  }) : [];
  const hasTabs = builds.some((b) => b.hasTabs);
  const connectSrc = o.split ? "'self'" : "'none'";
  const scriptSrc = hasTabs || o.companion !== undefined ? "'unsafe-inline' data:" : "'unsafe-inline'";
  const csp = `default-src 'none'; script-src ${scriptSrc}; style-src 'unsafe-inline'; img-src 'self' data: blob:; media-src blob: data:; worker-src blob:; connect-src ${connectSrc}; object-src 'none'; base-uri 'none'; form-action 'none'`;
  const icon = iconUrl(sim), script = inlineScript(await browserScript("page.ts"));
  if (o.keepIn) {
    try { keepBuild(o.keepIn, buildId(app, script), appFiles(packed)); }
    catch (e) { console.error(`This build can't be kept in ${o.keepIn}, so an open game plays again from the start after the next edit: ${e instanceof Error ? e.message : String(e)}`); }
  }
  const values: Record<string, string> = {
    csp,
    title: escapeHtml(o.title),
    description: escapeHtml(withoutBold(page.about ?? "").replace(/\s+/g, " ") || `Play ${o.title}, a Garmin watch app, in your browser.`),
    card: card ?? "",
    tabIcon: icon ? `<link rel="icon" href="${icon}">` : "",
    icon: icon ? `<img id="icon" src="${icon}" alt="">` : "",
    width: String(profile.width),
    height: String(profile.height),
    round: profile.round ? " round" : "",
    watch: escapeHtml(profile.name),
    about: boldParts(page.about ?? "").map(({ text, bold }) => (bold ? `<strong>${escapeHtml(text)}</strong>` : escapeHtml(text))).join(""),
    links: pageLinks(page, profile).map(({ text, url, tooltip }) => {
      const as = (tooltip ? ` title="${escapeHtml(tooltip)}"` : "") + (url === page.get ? ' class="get"' : url === watchShop(profile.name) ? ' class="shop"' : "");
      return sameSite(url, page.url) ? `<a href="${escapeHtml(url)}"${as}>${escapeHtml(text)}</a>` : `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"${as}>${escapeHtml(text)}${LEAVES}</a>`;
    }).join(""),
    edge,
    slime: SLIME_SHAPES.join(""),
    theme: `--bg: ${bg}; --fg: ${readableOn(bg)}; --page-middle: ${middle}; --page-edge: ${edge}; --accent: ${acc}; --on-accent: ${readableOn(acc)};${page.cursor ? ` --cursor: url("${page.cursor}") ${CURSOR_PX / 2} ${CURSOR_PX / 2}, crosshair;` : ""}`,
    size: String(o.split ? script.length : builds.reduce((sum, b) => sum + b.app.length, script.length)),
    files: JSON.stringify(o.split ? Object.fromEntries(beside.map(({ device, url, zip, sha256 }) => [device, { url, bytes: zip.length, sha256 }])) : null).replaceAll("<", "\\u003c"),
    apps: builds.map((b, i) => appScript(b, i, script, o.split)).join("\n"),
    licences: LICENCES,
    script,
  };
  const html = readFileSync(join(import.meta.dir, "page.html"), "utf8").replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name]!);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, html);
  for (const { path: file, zip } of beside) writeFileSync(file, zip);
  if (address) writeFileSync(cardPath, cardImage(sim, bg).toPNG());
  return { path, bytes: Buffer.byteLength(html), beside: beside.map((b) => b.path), ...(address && { card: cardPath }), devices: builds.map((b) => ({ id: b.sim.profile.id, name: b.sim.profile.name, bytes: b.app.length })), ...(first.watches && { watches: first.watches }), sourceFiles: first.sourceFiles, routes: o.link?.routes?.length ?? 0, hiddenTilt: first.hiddenTilt, ...(first.microphone && { microphone: first.microphone }),
    standIns: [...new Map(builds.flatMap((b) => b.standIns).map((s) => [`${s.font} ${s.drawnWith}`, s])).values()], garminFonts: [...new Set(builds.flatMap((b) => b.garminFonts))] };
}
