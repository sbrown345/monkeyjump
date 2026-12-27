type Listener = (event: Record<string, unknown>) => void;

class FakeContext {
  drawn = 0;
  clearRect() { this.drawn = 0; }
  putImageData() { this.drawn++; }
  drawImage() { this.drawn++; }
}

const quiet = <T extends object>(real: T): T => new Proxy(real, { get: (o, name) => (name in o ? Reflect.get(o, name) : () => ({ addColorStop() {}, width: 0 })) });

export class FakeElement {
  [name: string]: unknown;
  children: (FakeElement | string)[] = [];
  parentElement: FakeElement | null = null;
  className = "";
  hidden = false;
  width = 0;
  height = 0;
  value = "";
  offsetWidth = 100;
  offsetHeight = 100;
  offsetLeft = 0;
  offsetTop = 0;
  clientWidth = 1000;
  clientHeight = 1000;
  scrollTop = 0;
  scrollLeft = 0;
  namespaceURI = "";
  dataset: Record<string, string> = {};
  style: Record<string, unknown> = { setProperty() {} };
  readonly context = new FakeContext();
  private listeners = new Map<string, Listener[]>();

  constructor(readonly tagName: string) {}

  private get classes() { return new Set(this.className.split(" ").filter(Boolean)); }
  private set classes(names: Set<string>) { this.className = [...names].join(" "); }
  readonly classList = {
    contains: (name: string) => this.classes.has(name),
    add: (...names: string[]) => { this.classes = this.classes.union(new Set(names)); },
    remove: (...names: string[]) => { this.classes = this.classes.difference(new Set(names)); },
    toggle: (name: string, on = !this.classes.has(name)) => { this.classList[on ? "add" : "remove"](name); return on; },
  };

  get textContent(): string { return this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join(""); }
  set textContent(text: string) { this.replaceChildren(text); }
  get valueAsNumber() { return Number(this.value); }
  set valueAsNumber(n: number) { this.value = String(n); }
  get childNodes() { return this.children; }
  get firstChild(): FakeElement | string | null { return this.children[0] ?? null; }

  append(...added: (FakeElement | string)[]) {
    for (const child of added) if (child instanceof FakeElement) { child.remove(); child.parentElement = this; }
    this.children.push(...added);
  }
  replaceChildren(...now: (FakeElement | string)[]) {
    for (const child of this.children) if (child instanceof FakeElement) child.parentElement = null;
    this.children = [];
    this.append(...now);
  }
  remove() {
    if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
    this.parentElement = null;
  }
  addEventListener(type: string, listener: Listener) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]); }
  fire(type: string, event: Record<string, unknown> = {}) { for (const listener of this.listeners.get(type) ?? []) listener({ target: this, preventDefault() {}, stopPropagation() {}, ...event }); }
  setAttribute(name: string, value: string) { this[name] = value; }
  getContext() { return quiet(this.context); }
  toDataURL() { return ""; }
  getBoundingClientRect() { return { left: 0, top: 0, bottom: 100, right: 100, width: 100, height: 100, x: 0, y: 0 }; }
  scrollIntoView() {}
  animate() {}
  querySelector(what: string) { return this.all.find((e) => e !== this && (what.startsWith(".") ? e.classList.contains(what.slice(1)) : e.tagName === what)) ?? null; }
  blur() {}
  focus() {}

  get all(): FakeElement[] { return [this, ...this.children.flatMap((c) => (typeof c === "string" ? [] : c.all))]; }
  get seen(): boolean { return !this.hidden && (this.parentElement?.seen ?? true); }
}

export async function withFakePage(work: (page: { body: FakeElement; document: FakeElement; passTime(): void }) => Promise<void>) {
  const document = new FakeElement("document"), body = new FakeElement("body"), every: (() => void)[] = [];
  const make = (tag: string) => new FakeElement(tag), stays = { addListener() {}, matches: false };
  Object.assign(document, { body, head: make("head"), documentElement: make("html"), createElement: make, createElementNS: (_: string, tag: string) => make(tag) });
  const fakes: Record<string, unknown> = {
    document, matchMedia: () => stays, innerWidth: 1500, innerHeight: 900, devicePixelRatio: 1, localStorage: { getItem: () => null, setItem() {} },
    ResizeObserver: class { observe() {} unobserve() {} }, ImageData: class { data: Uint8ClampedArray; constructor(w: number, h: number) { this.data = new Uint8ClampedArray(w * h * 4); } },
    HTMLInputElement: class {}, HTMLTextAreaElement: class {}, addEventListener() {}, requestAnimationFrame() {}, setInterval: (tick: () => void) => { every.push(tick); return 0; },
  };
  const before = Object.keys(fakes).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const [name, value] of Object.entries(fakes)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  try { await work({ body, document, passTime: () => { for (const tick of every) tick(); } }); } finally {
    for (const [name, was] of before) if (was) Object.defineProperty(globalThis, name, was); else Reflect.deleteProperty(globalThis, name);
  }
}
