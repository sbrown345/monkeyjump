import type { Canvas } from "../../gfx/canvas.ts";

const DRAG_PX = 4;

type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Omit<HTMLElementTagNameMap[K], "style">> & { style?: Partial<CSSStyleDeclaration> } = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const { style, ...rest } = props;
  const e = document.createElement(tag);
  Object.assign(e, rest);
  if (style) Object.assign(e.style, style);
  if (tag === "input") for (const name of ["autocapitalize", "autocorrect", "autocomplete"]) e.setAttribute(name, "off");
  for (const c of children) if (c) e.append(c);
  return e;
}

export function button(text: string, click: (b: HTMLButtonElement) => void, title = ""): HTMLButtonElement {
  const b = h("button", { textContent: text, title });
  b.addEventListener("click", () => { click(b); b.blur(); });
  return b;
}

const ICONS = {
  pick: "M4 4h16v7M4 4v16h7M12 12l8 3-3.5 1.5L15 20z",
  pause: "M8 5v14M16 5v14",
  play: "M7 4.5v15l12-7.5z",
  frame: "M5 5v14l9-7zM18 5v14",
  over: "M4 13a8 8 0 0 1 15-3M19.5 5v5.5H14M12 19h.01",
  into: "M12 3v11M7.5 9.5 12 14l4.5-4.5M12 19.5h.01",
  out: "M12 14V3M7.5 7.5 12 3l4.5 4.5M12 19.5h.01",
  back: "M20 13a8 8 0 0 0-15-3M4.5 5v5.5H10M12 19h.01",
  right: "M4 5h16v14H4zM14 5v14",
  bottom: "M4 5h16v14H4zM4 13h16",
  close: "m6 6 12 12M18 6 6 18",
  clear: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M6.5 6.5l11 11",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
} as const;

export function slime(): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), use = document.createElementNS(svg.namespaceURI, "use");
  use.setAttribute("href", "#slime");
  svg.append(use);
  return svg as SVGSVGElement;
}

export function icon(name: keyof typeof ICONS): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS(svg.namespaceURI, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg as SVGSVGElement;
}

export function iconButton(name: keyof typeof ICONS, title: string, click: (b: HTMLButtonElement) => void): HTMLButtonElement {
  const b = button("", click, title);
  b.className = "icon";
  b.ariaLabel = title;
  b.append(icon(name));
  return b;
}

// A double click, or one tap: nothing on a phone says a value can be tapped twice.
export function onEdit(on: HTMLElement, edit: (e: MouseEvent) => void) {
  let tapped = false;
  on.addEventListener("pointerdown", (e) => { tapped = e.pointerType !== "mouse"; });
  on.addEventListener("click", (e) => { if (tapped) edit(e); });
  on.addEventListener("dblclick", (e) => { if (!tapped) edit(e); });
}

export interface Spot { x: number; y: number }

// Drags along with one finger or the mouse, and zooms about the middle of two fingers. A press that did neither is a tap.
export function onPanAndPinch(on: HTMLElement, move: (at: Spot, zoom: number, slide: Spot) => void, tap: (e: PointerEvent) => void) {
  const fingers = new Map<number, Spot>();
  let moved = false;
  const middle = (): Spot => { const all = [...fingers.values()], of = (axis: keyof Spot) => all.reduce((sum, f) => sum + f[axis], 0) / all.length; return { x: of("x"), y: of("y") }; };
  const apart = () => { const [a, b] = [...fingers.values()]; return a && b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 1; };
  on.addEventListener("pointerdown", (e) => {
    if (!fingers.size) moved = false;
    on.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  });
  on.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId);
    if (!was || (!moved && fingers.size === 1 && Math.hypot(e.offsetX - was.x, e.offsetY - was.y) < DRAG_PX)) return;
    moved = true;
    const middleWas = middle(), apartWas = apart();
    fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    const at = middle();
    move(at, apartWas / apart(), { x: middleWas.x - at.x, y: middleWas.y - at.y });
  });
  on.addEventListener("pointerup", (e) => { if (fingers.delete(e.pointerId) && !moved) tap(e); });
  on.addEventListener("pointercancel", (e) => fingers.delete(e.pointerId));
}

export function pickFile(accept: string): Promise<File | undefined> {
  const input = h("input", { type: "file", accept });
  return new Promise((done) => {
    input.addEventListener("change", () => done(input.files?.[0]));
    input.addEventListener("cancel", () => done(undefined));
    input.click();
  });
}

export function editInPlace(at: HTMLElement, text: string, commit: (text: string) => void) {
  const input = h("input", { value: text, className: "edit", spellcheck: false });
  input.style.width = `${Math.max(4, text.length + 2)}ch`;
  let open = true;
  const close = (save: boolean) => {
    if (!open) return;
    open = false;
    input.replaceWith(at);
    if (save && input.value !== text) commit(input.value);
  };
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") close(true);
    if (e.key === "Escape") close(false);
    const step = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    if (!step || !Number.isFinite(Number(input.value))) return;
    e.preventDefault();
    input.value = String(Math.round((Number(input.value) + step * (e.shiftKey ? 10 : 1)) * 1000) / 1000);
    commit(input.value);
  });
  input.addEventListener("blur", () => close(true));
  at.replaceWith(input);
  input.focus();
  input.select();
}

const thumbs = new WeakMap<Canvas, { version: number; url: string }>();
export function thumbOf(from: Canvas): string {
  const kept = thumbs.get(from);
  if (kept?.version === from.version) return kept.url;
  const whole = h("canvas"), small = h("canvas"), k = Math.min(1, 40 / Math.max(from.w, from.h));
  paintPixels(whole, from);
  small.width = Math.max(1, Math.round(from.w * k));
  small.height = Math.max(1, Math.round(from.h * k));
  small.getContext("2d")!.drawImage(whole, 0, 0, small.width, small.height);
  const url = small.toDataURL();
  thumbs.set(from, { version: from.version, url });
  return url;
}

export const css = (c: number) => `rgb(${(c >>> 16) & 255} ${(c >>> 8) & 255} ${c & 255} / ${(c >>> 24) / 255})`;
export const hue = (key: string) => [...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
export const ms = (us: number) => `${(us / 1000).toFixed(us < 995 ? 2 : 1)} ms`;
export const kb = (bytes: number) => (bytes < 1024 * 1000 ? `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`);

export function paintPixels(to: HTMLCanvasElement, from: Pick<Canvas, "px" | "w" | "h">) {
  const image = new ImageData(from.w, from.h), out = new Uint32Array(image.data.buffer);
  for (let i = 0; i < out.length; i++) {
    const c = from.px[i]!;
    out[i] = ((c & 0xff00ff00) | ((c & 255) << 16) | ((c >>> 16) & 255)) >>> 0;
  }
  to.width = from.w;
  to.height = from.h;
  to.getContext("2d")!.putImageData(image, 0, 0);
}
