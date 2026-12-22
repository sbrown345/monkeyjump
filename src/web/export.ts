import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { Canvas } from "../gfx/canvas.ts";
import { Font } from "../gfx/font.ts";
import { blit, Raster, ring } from "../gfx/raster.ts";
import { apiSymbols, harvestedApiSymbols } from "../prg/debugxml.ts";
import { isReleaseBuild, type Prg, SECTION } from "../prg/reader.ts";
import { ciqHome, type FontEntry, formatButtons, hasButton, type Profile } from "../sim/profile.ts";
import type { Simulator } from "../sim/sim.ts";
import { type AppInfo, packApp } from "./bundle.ts";

const CARD = { width: 1200, height: 630, background: 0xff15171a, bezel: 0xff2a2d31, bezelPx: 14 };
const PAGE_BUTTONS = ["light", "up", "down", "enter", "back"];
const DIGITS = "0123456789";
// Google's Roboto, under the Apache licence. The other fonts Garmin installs are Garmin's, or changed by it.
const OPEN_FONT = /^Roboto(Condensed)?-(Regular|Medium|Bold|Italic)\.ttf$/;
const PRIVATE_SECTIONS: number[] = [SECTION.DEBUG, SECTION.PC_TO_LINE_NUM, SECTION.DEVELOPER_SIGNATURE, SECTION.APP_STORE_SIGNATURE];

export interface WebExportOptions {
  title: string;
  controls?: string;
  debug?: boolean;
  url?: string;
  garminFonts?: boolean;
  ciq?: string;
  storage?: Record<string, unknown>;
  watch?: [key: string, value: string][];
}

export function parseControls(text: string, profile: Profile): Record<string, string> {
  return Object.fromEntries(text.split(",").map((entry) => {
    const [, hold = "", input = "", action] = /^\s*(hold\s+)?(\w+)\s*=\s*(.*\S)\s*$/i.exec(entry) ?? [];
    if (!action) throw new Error(`--controls takes input=action pairs, such as "up=Jump, hold up=Pause, touch=Tap to aim" (got "${entry.trim()}")`);
    const name = input.toLowerCase(), key = name === "start" ? "enter" : name;
    if (key === "touch" ? hold || !profile.touch : !PAGE_BUTTONS.includes(key) || !hasButton(profile, key)) {
      throw new Error(`--controls names "${hold}${input}", which ${profile.id} doesn't have (buttons: ${formatButtons(profile.buttons)}${profile.touch ? "; and touch" : ""})`);
    }
    return [hold ? `hold ${key}` : key, action];
  }));
}

export interface WebExportResult {
  path: string;
  bytes: number;
  card?: string;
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
  const named = new Set([...sim.prg.strings.values()].map(plain));
  const dir = join(ciqHome(), "Fonts");
  for (const name of existsSync(dir) ? readdirSync(dir) : []) {
    if (!name.endsWith(".ttf") || !named.has(plain(name.slice(0, -4)))) continue;
    const file = join(dir, name), source = mayEmbed(file) ? file : standInFor(file);
    if (source !== file) standIns.set(name, basename(source));
    embed(name, source);
  }
  return { system, embedded, standIns: [...standIns].map(([font, drawnWith]) => ({ font, drawnWith })), garminFonts: [...garminFonts] };
}

function shortNames(paths: string[]): Map<string, string> {
  const parts = new Map(paths.map((path) => [path, path.split(/[\\/]/)]));
  return new Map(paths.map((path) => {
    let depth = 1;
    const name = (p: string) => parts.get(p)!.slice(-depth).join("/");
    while (paths.some((other) => other !== path && name(other) === name(path))) depth++;
    return [path, name(path)];
  }));
}

function sources(prg: Prg): AppInfo["debug"] {
  const names = shortNames([...new Set(prg.lines.map((l) => l.file))]);
  return {
    files: Object.fromEntries([...names].filter(([path]) => path.endsWith(".mc") && existsSync(path)).map(([path, name]) => [name, readFileSync(path, "utf8")])),
    lines: prg.lines.map((l) => ({ ...l, file: names.get(l.file)! })),
    locals: prg.locals,
  };
}

export async function browserScript(entry: string): Promise<string> {
  const standIn = (name: string) => join(import.meta.dir, "node", `${name}.ts`);
  const built = await Bun.build({
    entrypoints: [resolve(import.meta.dir, entry)],
    target: "browser",
    format: "esm",
    minify: true,
    throw: false,
    define: { "process.platform": '"linux"', "process.env.MJ_BOOST": "undefined", "process.env.CIQ_SDK": "undefined" },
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

export const inlineScript = (code: string) => code.replaceAll("</script", "<\\/script").replaceAll("<!--", "\\x3C!--");

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function cardImage(sim: Simulator): Canvas {
  const { width, height, background, bezel, bezelPx } = CARD;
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
  if (sim.profile.round) raster.fill(ring(width / 2, height / 2, (shot.w + bezelPx) / 2, bezelPx), { color: bezel });
  return card;
}

function cardAddress(page: string, image: string): { page: string; image: string } {
  const url = URL.parse(page);
  if (!url || !/^https?:$/.test(url.protocol)) throw new Error(`--url takes the page's web address, such as https://example.com/game/ (got ${page})`);
  if (!url.pathname.endsWith("/") && !basename(url.pathname).includes(".")) url.pathname += "/";
  return { page: url.href, image: new URL(encodeURIComponent(image), url).href };
}

export function packWebApp(sim: Simulator, o: WebExportOptions) {
  const { prg, profile } = sim;
  const controls = o.controls === undefined ? {} : parseControls(o.controls, profile);
  const { system, embedded, standIns, garminFonts } = chooseFonts(sim, !!o.garminFonts);
  const app = packApp({
    prg: publicPrg(prg),
    fonts: embedded,
    info: {
      title: o.title,
      controls,
      storageKey: `mj:${prg.entryPoints[0]?.uuid ?? o.title}`,
      profile: { ...profile, fonts: system },
      api: sim.api,
      apiSymbols: [...(isReleaseBuild(prg) ? harvestedApiSymbols() : []), ...apiSymbols(profile.id)],
      ciq: o.ciq,
      storage: o.storage,
      watch: o.watch,
      ...(o.debug && { debug: sources(prg) }),
    },
  });
  return { app, standIns, garminFonts };
}

export async function exportWeb(sim: Simulator, out: string, o: WebExportOptions): Promise<WebExportResult> {
  const { profile } = sim;
  const path = resolve(out);
  const { app, standIns, garminFonts } = packWebApp(sim, o);
  const cardPath = path.replace(/\.html?$/i, "") + ".png";
  const address = o.url === undefined ? undefined : cardAddress(o.url, basename(cardPath));
  const card = address && [
    ["og:url", address.page], ["og:image", address.image], ["og:image:width", CARD.width], ["og:image:height", CARD.height],
  ].map(([property, content]) => `<meta property="${property}" content="${escapeHtml(String(content))}">`).concat('<meta name="twitter:card" content="summary_large_image">').join("\n");
  const values: Record<string, string> = {
    title: escapeHtml(o.title),
    description: escapeHtml(`Play ${o.title}, a Garmin watch app, in your browser.`),
    card: card ?? "",
    width: String(profile.width),
    height: String(profile.height),
    watch: escapeHtml(profile.name),
    app,
    script: inlineScript(await browserScript("page.ts")),
  };
  const html = readFileSync(join(import.meta.dir, "page.html"), "utf8").replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name]!);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, html);
  if (address) writeFileSync(cardPath, cardImage(sim).toPNG());
  return { path, bytes: Buffer.byteLength(html), ...(address && { card: cardPath }), standIns, garminFonts };
}
