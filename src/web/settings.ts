import { readFileSync, realpathSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import type { AppKind } from "./app-facts.ts";
import { type KeyMap, readKeyName, readKeyTarget, isButton, SIDES, WATCH_BUTTONS } from "./keys.ts";
import { loadRoutesFile } from "../sim/phone.ts";
import { formatButtons, hasButton, type Profile } from "../sim/profile.ts";

export const SETTINGS_FILE = "web.json";
export const DEFAULT_THEME = { background: "#111316", accent: "#ff9a6b" };

export interface PageLink {
  text: string;
  url: string;
}

export interface PageSettings {
  title?: string;
  about?: string;
  controls?: Record<string, string>;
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
export function ownRoutes(settingsFile: string, routes: string): string {
  const folder = realpathSync(dirname(settingsFile)), path = resolve(folder, routes);
  const check = (file: string) => { if (!realpathSync(file).startsWith(folder + sep)) throw new Error(`${settingsFile} asks for ${file}, which is outside the app's folder. If you want it in the page, pass --web ${path}`); };
  check(path);
  for (const { file } of loadRoutesFile(path).routes ?? []) if (file !== undefined) check(resolve(dirname(path), file));
  return path;
}

const isTouch = (input: string) => input === "touch" || Object.hasOwn(SIDES, input);

function inputName(input: string): string {
  const [, hold, name = ""] = /^\s*(hold\s+)?(\w+)\s*$/i.exec(input) ?? [];
  const key = name.toLowerCase() === "start" ? "enter" : name.toLowerCase();
  if (isTouch(key) ? hold : !WATCH_BUTTONS.includes(key)) throw new Error(`the controls name "${input.trim()}": use light, up, down, start or back, any of them after "hold", or touch, left, right, top or bottom`);
  return hold ? `hold ${key}` : key;
}

const isOn = (profile: Profile, input: string) => (isTouch(input) ? profile.touch : hasButton(profile, input.replace("hold ", "")));

export function parseControls(text: string, ...profiles: Profile[]): Record<string, string> {
  return Object.fromEntries(text.split(",").map((entry) => {
    const [, input, action] = /^([^=]+)=\s*(.*\S)\s*$/.exec(entry) ?? [];
    if (!input || !action) throw new Error(`--controls takes input=action pairs, such as "up=Jump, hold up=Pause, touch=Tap to aim" (got "${entry.trim()}")`);
    const name = inputName(input);
    if (!profiles.some((profile) => isOn(profile, name))) throw new Error(`the controls name "${input.trim()}", which ${profiles.map(({ id, buttons, touch }) => `${id} doesn't have (buttons: ${formatButtons(buttons)}${touch ? "; and touch" : ""})`).join(", and ")}`);
    return [name, action];
  }));
}

const FIELD_CONTROLS = { enter: "Start / pause", back: "Lap" };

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

const READERS: { [K in keyof Required<PageSettings>]: (value: unknown) => PageSettings[K] } = {
  title: (v) => text("title", v),
  about: (v) => text("about", v),
  controls: (v) => Object.fromEntries(entries("controls", v).map(([input, action]) => [inputName(input), text(input, action)])),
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
};

export function readSettings(file: string): PageSettings {
  try {
    return Object.fromEntries(entries("the file", JSON.parse(readFileSync(file, "utf8"))).map(([key, value]) => {
      if (!Object.hasOwn(READERS, key)) throw new Error(`"${key}" isn't a setting; it takes ${Object.keys(READERS).join(", ")}`);
      return [key, READERS[key as keyof PageSettings](value)];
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
    ...(watch === false ? [] : [{ text: "Get the watch", url: watch ?? watchShop(profile.name) }]),
    ...links,
  ];
}

export function readableOn(background: string): string {
  const [r, g, b] = [1, 3, 5].map((at) => (parseInt(background.slice(at, at + 2), 16) / 255) ** 2.2) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "#16181b" : "#f1f3f5";
}
