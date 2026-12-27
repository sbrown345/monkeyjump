import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, extname, resolve, sep } from "node:path";
import type { AppKind } from "./app-facts.ts";
import { boldParts } from "./bold.ts";
import { type KeyMap, placeOf, readKeyName, readKeyTarget, isButton, SIDES, SWIPE_EDGES, WATCH_BUTTONS } from "./keys.ts";
import { loadRoutesFile } from "../sim/phone.ts";
import { formatButtons, hasButton, type Profile } from "../sim/profile.ts";
import { COLORS } from "./theme.ts";

export const SETTINGS_FILE = "web.json";
export const DEFAULT_THEME = { background: COLORS.night, accent: COLORS.slime };

export interface PageLink {
  text: string;
  url: string;
  tooltip?: string;
}

export interface Companion { entry: string; home: string }

export interface PageSettings {
  title?: string;
  about?: string;
  controls?: Record<string, string>;
  icons?: Record<string, string>;
  cursor?: string;
  highlight?: string[];
  keys?: KeyMap;
  get?: string;
  watch?: string | false;
  links?: PageLink[];
  background?: string;
  accent?: string;
  url?: string;
  watches?: 1 | 2;
  web?: string;
  tilt?: boolean;
  webmcp?: boolean;
  devtools?: string;
  companion?: Companion;
}

export function watchCount(name: string, value: unknown): 1 | 2 {
  if (value !== 1 && value !== 2) throw new Error(`${name} takes 1 or 2`);
  return value;
}

export function webAddress(name: string, text: string): string {
  const url = URL.parse(text);
  if (!url || !/^https?:$/.test(url.protocol)) throw new Error(`${name} takes a web address, such as https://example.com/game/ (got ${text})`);
  return url.href;
}

// Exporting someone else's app mustn't put files of yours in the page.
const isOwn = (settingsFile: string, file: string) => realpathSync(file).startsWith(realpathSync(dirname(settingsFile)) + sep);

export function ownRoutes(settingsFile: string, routes: string): string {
  const path = resolve(realpathSync(dirname(settingsFile)), routes);
  const check = (file: string) => { if (!isOwn(settingsFile, file)) throw new Error(`${settingsFile} asks for ${file}, which is outside the app's folder. If you want it in the page, pass --web ${path}`); };
  check(path);
  for (const { file } of loadRoutesFile(path).routes ?? []) if (file !== undefined) check(resolve(dirname(path), file));
  return path;
}

function ownFile(settingsFile: string, setting: string, name: string): string {
  const path = resolve(dirname(settingsFile), name);
  if (!existsSync(path)) throw new Error(`"${setting}" names ${name}, and there is no ${path}`);
  if (!isOwn(settingsFile, path)) throw new Error(`"${setting}" names ${name}, which is outside the app's folder`);
  return path;
}

function tabsScript(settingsFile: string, name: string): string {
  if (extname(name) !== ".js") throw new Error(`"devtools" takes a .js file (got ${name})`);
  const source = readFileSync(ownFile(settingsFile, "devtools", name), "utf8"), [needs] = new Bun.Transpiler({ loader: "js" }).scanImports(source);
  if (needs) throw new Error(`"devtools" names ${name}, which imports ${needs.path}: the page takes one file, so put everything in it`);
  return source;
}

function companionFile(settingsFile: string, name: string): Companion {
  if (![".js", ".ts"].includes(extname(name))) throw new Error(`"companion" takes a .js or .ts file (got ${name})`);
  return { entry: realpathSync(ownFile(settingsFile, "companion", name)), home: realpathSync(dirname(settingsFile)) };
}

const PICTURES: Record<string, string> = { ".png": "png", ".svg": "svg+xml", ".webp": "webp", ".gif": "gif", ".jpg": "jpeg", ".jpeg": "jpeg" };
const LARGEST_ICON_KB = 100;

export function pictureUrl(settingsFile: string, picture: string): string {
  if (/^data:image\/[\w+.-]+;base64,[\w+/=]+$/.test(picture)) {
    const b64 = picture.slice(picture.indexOf(",") + 1);
    const bytes = Math.floor((b64.length * 3) / 4);
    if (bytes > LARGEST_ICON_KB * 1024) throw new Error(`"icons" inline image is ${Math.ceil(bytes / 1024)} KB: an icon is drawn about 24 pixels high, so keep it under ${LARGEST_ICON_KB} KB`);
    return picture;
  }
  const type = PICTURES[extname(picture).toLowerCase()];
  if (!type) throw new Error(`"icons" takes ${Object.keys(PICTURES).join(", ")} files (got ${picture})`);
  const bytes = readFileSync(ownFile(settingsFile, "icons", picture));
  if (bytes.length > LARGEST_ICON_KB * 1024) throw new Error(`"icons" names ${picture}, which is ${Math.ceil(bytes.length / 1024)} KB: an icon is drawn about 24 pixels high, so keep it under ${LARGEST_ICON_KB} KB`);
  return `data:image/${type};base64,${bytes.toString("base64")}`;
}

export const CURSOR_PX = 64;

function sizeOf(type: string, bytes: Buffer): [width: number, height: number] {
  if (type === ".png") return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  const tag = /<svg\b[^>]*>/.exec(bytes.toString("utf8"))?.[0] ?? "", side = (name: string) => Number(new RegExp(`\\s${name}=["'](\\d+)(?:px)?["']`).exec(tag)?.[1] ?? 0);
  return [side("width"), side("height")];
}

function cursorUrl(settingsFile: string, picture: string): string {
  const type = extname(picture).toLowerCase();
  if (type !== ".png" && type !== ".svg") throw new Error(`"cursor" takes a .png or .svg file (got ${picture})`);
  const bytes = readFileSync(ownFile(settingsFile, "cursor", picture)), [width, height] = sizeOf(type, bytes);
  if (width !== CURSOR_PX || height !== CURSOR_PX) throw new Error(`"cursor" names ${picture}, which is ${width} by ${height} pixels: make it ${CURSOR_PX} by ${CURSOR_PX}, with the point it aims at in the middle${type === ".svg" ? ", and give its <svg> a width and a height" : ""}`);
  return `data:image/${PICTURES[type]};base64,${bytes.toString("base64")}`;
}

const isTouch = (input: string) => input === "touch" || input.startsWith("swipe ") || Object.hasOwn(SIDES, input);

function inputName(input: string): string {
  if (/^\s*swipe\s/i.test(input)) return placeOf(readKeyTarget(input));
  const [, hold, name = ""] = /^\s*(hold\s+)?(\w+)\s*$/i.exec(input) ?? [];
  const key = name.toLowerCase() === "start" ? "enter" : name.toLowerCase();
  if (isTouch(key) ? hold : !WATCH_BUTTONS.includes(key)) throw new Error(`the controls name "${input.trim()}": use light, up, down, start or back, any of them after "hold", or touch, left, right, top, bottom, or a swipe such as "swipe left"`);
  return hold ? `hold ${key}` : key;
}

const isOn = (profile: Profile, input: string) => (isTouch(input) ? profile.touch : hasButton(profile, input.replace("hold ", "")));

export function parseControls(text: string, ...profiles: Profile[]): Record<string, string> {
  return Object.fromEntries(text.split(",").map((entry) => {
    const [, input, action] = /^([^=]+)=\s*(.*\S)\s*$/.exec(entry) ?? [];
    if (!input || !action) throw new Error(`--controls takes input=action pairs, such as "up=Jump, hold up=Pause, touch=Tap to aim" (got "${entry.trim()}")`);
    const name = inputName(input);
    if (!profiles.some((profile) => isOn(profile, name))) throw new Error(`the controls name "${input.trim()}", which ${profiles.map(({ id, buttons, touch }) => `${id} doesn't have (buttons: ${formatButtons(buttons)}${touch ? "; and touch" : ""})`).join(", and ")}`);
    if (name === "touch") boldParts(action);
    return [name, action];
  }));
}

function iconPlace(input: string): string {
  const name = inputName(input);
  if (name === "touch" || name.startsWith("hold ")) throw new Error(`"icons" can't draw one for "${input}": use light, up, down, start, back, left, right, top or bottom`);
  return name;
}

export const highlightsOn = (profile: Profile, highlight: string[]) => highlight.filter((input) => isOn(profile, input));

const FIELD_CONTROLS = { enter: "Start / pause", back: "Lap" };

function highlightPlace(input: string): string {
  const name = inputName(input);
  if (name.startsWith("hold ")) throw new Error(`"highlight" can't point out "${input}": use light, up, down, start, back, left, right, top, bottom, touch or a swipe such as "swipe up"`);
  return name;
}

export function checkSwipeButtons({ controls = {}, icons = {}, keys = {}, highlight = [] }: PageSettings) {
  for (const [way, edge] of Object.entries(SWIPE_EDGES)) {
    const taken = edge in controls || edge in icons || highlight.includes(edge) || Object.values(keys).some((target) => placeOf(target) === edge);
    if (taken && highlight.includes(`swipe ${way}`)) throw new Error(`"highlight" puts a button for "swipe ${way}" at the watch's ${edge} edge, and another setting uses "${edge}": leave one of them out`);
  }
}

export const iconsOn = (profile: Profile, icons: Record<string, string>) => Object.fromEntries(Object.entries(icons).filter(([input]) => isOn(profile, input)));

// One settings file serves every watch, so it may name buttons that this one lacks.
export function controlsOn(profile: Profile, kind: AppKind, controls: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries({ ...(kind === "field" && FIELD_CONTROLS), ...controls }).filter(([input]) => isOn(profile, input)));
}

export function keysOn(profile: Profile, keys: KeyMap): KeyMap {
  return Object.fromEntries(Object.entries(keys).filter(([, target]) => (isButton(target) ? hasButton(profile, target.button) : profile.touch)));
}

function text(name: string, value: unknown): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`"${name}" takes text`);
  return value.trim();
}

function boldText(name: string, value: unknown): string {
  const words = text(name, value);
  boldParts(words);
  return words;
}

function yesOrNo(name: string, value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error(`"${name}" takes true or false`);
  return value;
}

function colour(name: string, value: unknown): string {
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`"${name}" takes a colour such as #1b2a3c`);
  return value;
}

function entries(name: string, value: unknown): [string, unknown][] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`"${name}" takes an object`);
  return Object.entries(value);
}

const READERS: { [K in keyof Required<PageSettings>]: (value: unknown, file: string) => PageSettings[K] } = {
  title: (v) => text("title", v),
  about: (v) => boldText("about", v),
  controls: (v) => Object.fromEntries(entries("controls", v).map(([input, action]) => [inputName(input), (inputName(input) === "touch" ? boldText : text)(input, action)])),
  icons: (v, file) => Object.fromEntries(entries("icons", v).map(([input, picture]) => [iconPlace(input), pictureUrl(file, text(input, picture))])),
  cursor: (v, file) => cursorUrl(file, text("cursor", v)),
  highlight: (v) => {
    if (!Array.isArray(v)) throw new Error('"highlight" takes a list of controls, such as ["start", "touch"]');
    return v.map((input) => highlightPlace(text("highlight", input)));
  },
  keys: (v) => Object.fromEntries(entries("keys", v).map(([key, target]) => [readKeyName(key), readKeyTarget(text(key, target))])),
  get: (v) => webAddress('"get"', text("get", v)),
  watch: (v) => (v === false ? false : webAddress('"watch"', text("watch", v))),
  links: (v) => {
    if (!Array.isArray(v)) throw new Error('"links" takes a list of { "text": …, "url": … }');
    return v.map((link: unknown) => {
      const { text: label, url } = Object.fromEntries(entries("links", link));
      return { text: text("text", label), url: webAddress('"url"', text("url", url)) };
    });
  },
  background: (v) => colour("background", v),
  accent: (v) => colour("accent", v),
  url: (v) => webAddress('"url"', text("url", v)),
  watches: (v) => watchCount('"watches"', v),
  web: (v) => text("web", v),
  tilt: (v) => yesOrNo("tilt", v),
  webmcp: (v) => yesOrNo("webmcp", v),
  devtools: (v, file) => tabsScript(file, text("devtools", v)),
  companion: (v, file) => companionFile(file, text("companion", v)),
};

export function readSettings(file: string): PageSettings {
  try {
    return Object.fromEntries(entries("the file", JSON.parse(readFileSync(file, "utf8"))).map(([key, value]) => {
      if (!Object.hasOwn(READERS, key)) throw new Error(`"${key}" isn't a setting; it takes ${Object.keys(READERS).join(", ")}`);
      return [key, READERS[key as keyof PageSettings](value, file)];
    }));
  } catch (e) {
    throw new Error(`${file}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

// Garmin's shop has no address made from anything the SDK knows. Its search finds the model by its plain name, without
// the case size, and sends each visitor to their own country's shop.
export function watchShop(name: string): string {
  const model = name.split("/")[0]!.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/\(no .*?\)|\b\d+mm\b/g, "").replace(/\s+/g, " ").trim();
  return `https://www.garmin.com/search/?query=${encodeURIComponent(model)}`;
}

const STORES: Record<string, string> = { "apps.garmin.com": "Get it on Connect IQ", "github.com": "Get it on GitHub" };

export function pageLinks({ get, watch, links = [] }: PageSettings, profile: Profile): PageLink[] {
  return [
    ...(get ? [{ text: STORES[new URL(get).hostname] ?? "Get the app", url: get }] : []),
    ...(watch === false ? [] : [{ text: "Get the watch", url: watch ?? watchShop(profile.name), tooltip: "This is a real Garmin watch app. See the watch it runs on" }]),
    ...links,
  ];
}

const DARK_TEXT = "#16181b", LIGHT_TEXT = "#f1f3f5";

export function readableOn(background: string): string {
  const [r, g, b] = [1, 3, 5].map((at) => (parseInt(background.slice(at, at + 2), 16) / 255) ** 2.2) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? DARK_TEXT : LIGHT_TEXT;
}

function mix(from: string, to: string, part: number): string {
  return "#" + [1, 3, 5].map((at) => {
    const [a, b] = [from, to].map((c) => parseInt(c.slice(at, at + 2), 16)) as [number, number];
    return Math.round(a + (b - a) * part).toString(16).padStart(2, "0");
  }).join("");
}

export function surround(background: string): { middle: string; edge: string } {
  if (readableOn(background) === DARK_TEXT) return { middle: mix(background, DARK_TEXT, 0.08), edge: background };
  return { middle: mix(background, "#000000", 0.3), edge: mix(background, "#000000", 0.62) };
}
