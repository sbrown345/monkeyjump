import { compile, type Compiled, idFor, MOST_IN_NAME, renamed, ScriptError } from "./compile.ts";
import { GALLERY } from "./gallery.ts";
import { askAnAi, guide, type Screen } from "./guide.ts";
import { piecesByLine } from "./highlight.ts";
import { NEW_APP } from "./new-app.ts";
import style from "./style.css" with { type: "text" };

interface Watch extends Screen {
  send(message: unknown): void;
  run(ms: number): Promise<void>;
  lookAtWatch(): void;
  saved(): unknown;
  save(value: unknown): void;
}
interface Entry { id: string; name: string; source: string }
interface Sample extends Entry { category: string; about: string; color: string; icon: number[] }
type Message = { say: "apps"; apps: { id: string; name: string }[] } | { say: "installed"; id: string; wrong: string | null } | { say: "opened" | "closed"; id: string }
  | { say: "log"; id: string; text: string } | { say: "stopped"; id: string; text: string; at: number };

const LINES_ABOVE = 3, LINE_PX = 20;
const MOST_LOGGED = 200;
const CHECK_AFTER_MS = 250;
const ANSWER_AT_MOST_MS = 8000, ASK_AGAIN_MS = 250, FIRST_LOOK_MS = 1500;
const APP_NAME = /(\bapp\(\s*\{[^}]*?\bname["']?\s*:\s*)(["'])((?:\\.|(?!\2).)*)\2/, APP_FIELDS = /\bapp\(\s*\{/;
const CODE_BLOCK = /```(?:js|javascript|jsx|ts)?[ \t]*\r?\n([\s\S]*?)```/i;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}
const button = (text: string, title: string, click: () => void, className = "") => { const b = h("button", { textContent: text, title, className }); b.addEventListener("click", click); return b; };
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

// An app is known by its name, so running it again takes the place of the one on the watch.
function entryOf(source: string): Entry {
  const { program: { id, name } } = compile(source, "App");
  return { id, name, source };
}
const samples: Sample[] = Object.entries(GALLERY).flatMap(([category, sources]) => sources.map((source) => {
  const { program: { id, name, color, icon }, about } = compile(source, "App");
  return { id, name, source, category, about, color: `#${color.toString(16).padStart(6, "0")}`, icon };
}));
const FIRST = "tic-tac";

function drawIcon([wide, ...rows]: number[]) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS("http://www.w3.org/2000/svg", "path"), size = Math.max(wide!, rows.length);
  svg.setAttribute("viewBox", `${(wide! - size) / 2} ${(rows.length - size) / 2} ${size} ${size}`);
  path.setAttribute("d", rows.flatMap((bits, y) => Array.from({ length: wide! }, (_, x) => (bits >> (wide! - 1 - x) & 1 ? `M${x} ${y}h1v1h-1z` : ""))).join(""));
  svg.append(path);
  return svg;
}

function renamedByLook(source: string, name: string): string {
  const words = JSON.stringify(name);
  if (APP_NAME.test(source)) return source.replace(APP_NAME, (_, before: string) => before + words);
  return APP_FIELDS.test(source) ? source.replace(APP_FIELDS, (start) => `${start} name: ${words},`) : `app({ name: ${words} });\n${source}`;
}

function readSaved(saved: unknown): { mine: Entry[]; at: string; wrap: boolean } {
  const { mine, at, wrap } = (saved ?? {}) as { mine?: unknown; at?: unknown; wrap?: unknown };
  const good = Array.isArray(mine) ? mine.filter((e: Partial<Entry> | null): e is Entry => typeof e?.id === "string" && typeof e.name === "string" && typeof e.source === "string") : [];
  return { mine: good, at: typeof at === "string" ? at : FIRST, wrap: wrap !== false };
}

function open(root: HTMLElement, watch: Watch) {
  const kept = readSaved(watch.saved());
  let { mine, wrap } = kept, at = kept.at, onWatch: { id: string; name: string }[] = [], checking = 0;
  const sent = new Map<string, Compiled>(), heard: Message[] = [];

  const pick = h("select", { ariaLabel: "App" }), remove = button("Delete", "", () => dropCurrent());
  const wish = h("input", { type: "text", placeholder: "What should an AI build or change?", ariaLabel: "What an AI should build or change" });
  const copy = button("Copy prompt", "Copies a description of the language and your wish. Paste it into any AI chat, then paste the app it writes in here", () => void copyPrompt());
  const input = h("textarea", { spellcheck: false, ariaLabel: "Code" }), shown = h("pre", { ariaHidden: "true" });
  input.setAttribute("autocapitalize", "off");
  const editor = h("div", { className: "editor" }, h("div", { className: "sheet" }, shown, input));
  const status = h("div", { className: "status" }), wrapLines = button("Wrap lines", "Breaks long lines to fit the editor", () => { setWrap(!wrap); keep(); }, "wrap"), log = h("ul", { className: "log", hidden: true });
  const search = h("input", { type: "search", placeholder: `Search ${samples.length} apps`, ariaLabel: "Search the apps" }), shelves = h("div", { className: "shelves" });
  const gallery = h("section", { className: "gallery", hidden: true, ariaLabel: "Apps to try" }, search, shelves);
  const browse = button("Browse", "Apps to try, change and learn from", () => showGallery(!!gallery.hidden));
  root.append(h("style", { textContent: style }),
    h("header", {}, browse, pick, button("New", "Start another app", () => add()), remove, button("Run on the watch", "Ctrl+Enter or ⌘Enter", () => { try { run(); } catch { /* show() already says why */ } }, "main")),
    h("div", { className: "ai" }, wish, copy), editor, gallery, h("footer", {}, status, wrapLines), log);

  function setWrap(on: boolean) {
    wrap = on;
    editor.classList.toggle("wrapped", on);
    wrapLines.setAttribute("aria-pressed", String(on));
  }

  function showGallery(on: boolean) {
    gallery.hidden = !on;
    editor.hidden = wrapLines.hidden = on;
    browse.setAttribute("aria-pressed", String(on));
    if (on && !shelves.childElementCount) fillGallery();
  }

  function fillGallery() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const found = samples.filter((s) => { const about = `${s.name} ${s.category} ${s.about}`.toLowerCase(); return words.every((w) => about.includes(w)); });
    const tile = (s: Sample) => {
      const b = h("button", { className: "tile" }, h("span", { className: "icon" }, drawIcon(s.icon)), h("span", {}, h("b", { textContent: s.name }), h("small", { textContent: s.about })));
      b.style.setProperty("--app", s.color);
      b.addEventListener("click", () => { select(s.id); try { run(); } catch { /* show() already says why */ } });
      return b;
    };
    const shelf = (category: string) => h("div", {}, h("h2", { textContent: category }), h("div", { className: "tiles" }, ...found.filter((s) => s.category === category).map(tile)));
    shelves.replaceChildren(...[...new Set(found.map((s) => s.category))].map(shelf), ...(found.length ? [] : [h("p", { textContent: "None of them. Write what you want above, and let an AI build it." })]));
  }

  const sourceOf = (id: string) => [...mine, ...samples].find((e) => e.id === id)?.source;
  const keep = () => watch.save({ mine, at, wrap });

  function list() {
    const option = ({ id, name }: Entry) => h("option", { value: id, textContent: name, selected: id === at });
    const group = (label: string, entries: Entry[]) => { const g = h("optgroup", { label }); g.append(...entries.map(option)); return g; };
    const others = samples.filter((s) => !mine.some((m) => m.id === s.id)), own = mine.some((m) => m.id === at), categories = [...new Set(others.map((s) => s.category))];
    pick.replaceChildren(...(mine.length ? [group("Yours", mine)] : []), ...categories.map((c) => group(c, others.filter((s) => s.category === c))));
    remove.disabled = !own;
    const builtIn = samples.some((s) => s.id === at);
    remove.textContent = own && builtIn ? "Undo changes" : "Delete";
    remove.hidden = !own;
  }

  function select(id: string) {
    at = sourceOf(id) === undefined ? FIRST : id;
    showGallery(false);
    input.value = sourceOf(at)!;
    editor.scrollTo(0, 0);
    list();
    show();
    keep();
  }

  function add(source = NEW_APP) {
    let own: string, rename = renamed;
    try { own = entryOf(source).name; } catch { rename = renamedByLook; own = APP_NAME.exec(source)?.[3]!.trim().slice(0, MOST_IN_NAME) || "App"; }
    let name = own;
    for (let i = 2; sourceOf(idFor(name)) !== undefined; i++) name = `${own.slice(0, MOST_IN_NAME - ` ${i}`.length)} ${i}`;
    const id = idFor(name);
    mine = [{ id, name, source: name === own ? source : rename(source, name) }, ...mine];
    select(id);
    input.focus();
  }

  function dropCurrent() {
    const gone = at, builtIn = samples.some((s) => s.id === gone);
    mine = mine.filter((e) => e.id !== gone);
    try { if (onWatch.some((a) => a.id === gone)) watch.send({ do: builtIn ? "revert" : "remove", id: gone }); } catch (e) { note(messageOf(e), "wrong"); }
    select(builtIn ? gone : mine[0]?.id ?? FIRST);
  }

  function edited() {
    const source = input.value, before = mine.find((e) => e.id === at);
    let next: Entry = { id: at, name: before?.name ?? samples.find((s) => s.id === at)!.name, source };
    try {
      const now = entryOf(source);
      if (now.id === at || sourceOf(now.id) === undefined) next = now;
    } catch { /* It keeps its name while it can't be compiled. */ }
    mine = before ? mine.map((e) => (e === before ? next : e)) : [next, ...mine];
    at = next.id;
    keep();
    list();
  }

  function paint() {
    const lines = piecesByLine(input.value);
    editor.style.setProperty("--digits", String(String(lines.length).length));
    shown.replaceChildren(...lines.map((line) => h("div", {}, ...line.map(({ text, as }) => (as ? h("span", { className: as, textContent: text }) : text)))));
  }

  function mark(line: number | null) {
    for (const row of shown.querySelectorAll(".bad")) row.className = "";
    if (line !== null) shown.children[line - 1]?.classList.add("bad");
  }

  function goToLine(line: number) {
    const from = input.value.split("\n").slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
    editor.scrollTo({ top: (shown.children[line - 1] as HTMLElement).offsetTop - LINES_ABOVE * LINE_PX, left: 0 });
    input.focus({ preventScroll: true });
    input.setSelectionRange(from, from);
  }

  let badLine: number | null = null;
  function show(): Compiled | null {
    clearTimeout(checking);
    paint();
    try {
      const made = compile(input.value, "App"), bytes = JSON.stringify(made.program).length;
      badLine = null;
      mark(null);
      status.className = "status";
      status.textContent = `Compiles to ${made.program.code.length} instructions, ${(bytes / 1000).toFixed(1)} KB to send`;
      return made;
    } catch (e) {
      badLine = e instanceof ScriptError ? e.line : null;
      mark(badLine);
      status.className = "status wrong";
      status.textContent = badLine === null ? messageOf(e) : `Line ${badLine}: ${messageOf(e)}`;
      return null;
    }
  }

  function note(text: string, className = "", line?: number) {
    const item = h("li", { textContent: text, className });
    if (line) item.addEventListener("click", () => goToLine(line));
    log.append(item);
    while (log.childElementCount > MOST_LOGGED) log.firstElementChild!.remove();
    log.hidden = false;
    log.scrollTop = log.scrollHeight;
  }

  function put(made: Compiled) {
    sent.set(made.program.id, made);
    watch.send({ do: "install", app: made.program, open: true });
  }

  function run() {
    const made = show();
    if (!made) throw new Error(status.textContent!);
    log.replaceChildren();
    try { put(made); } catch (e) { note(messageOf(e), "wrong"); throw e; }
    note(`Sending ${made.program.name}…`, "quiet");
    watch.lookAtWatch();
  }

  async function copyPrompt() {
    const changing = mine.some((e) => e.id === at) && wish.value.trim() && !/^(?:a |an |new |make a|build a|write a|create)/i.test(wish.value.trim());
    try {
      await navigator.clipboard.writeText(askAnAi(wish.value, watch, changing ? input.value : undefined));
      copy.textContent = "Copied";
      note(`The prompt is copied${changing ? ", with the app in the editor for the AI to change" : ""}. Paste it into an AI chat, then paste the answer into the editor.`, "quiet");
    } catch { copy.textContent = "Couldn't copy"; }
    setTimeout(() => { copy.textContent = "Copy prompt"; }, 1500);
  }

  const lineOf = (id: string, at: number) => {
    if (!sent.has(id)) { const source = samples.find((s) => s.id === id)?.source; if (source !== undefined) sent.set(id, compile(source, "App")); }
    return sent.get(id)?.lines[at];
  };

  function receive(message: Message) {
    heard.push(message);
    if (heard.length > MOST_LOGGED) heard.shift();
    switch (message.say) {
      case "apps": onWatch = message.apps; return;
      case "installed": if (message.wrong !== null) note(`The watch refused it: ${message.wrong}`, "wrong"); return;
      case "opened": return note(`${onWatch.find((a) => a.id === message.id)?.name ?? message.id} opened`, "quiet");
      case "log": return note(message.text);
      case "stopped": {
        const line = lineOf(message.id, message.at);
        if (line && message.id === at) mark((badLine = line));
        return note(`${line ? `Line ${line}: ` : ""}${message.text}`, "wrong", message.id === at ? line : undefined);
      }
    }
  }

  search.addEventListener("input", fillGallery);
  pick.addEventListener("change", () => select(pick.value));
  status.addEventListener("click", () => { if (badLine !== null) goToLine(badLine); });
  input.addEventListener("input", () => { edited(); paint(); mark(null); clearTimeout(checking); checking = setTimeout(show, CHECK_AFTER_MS) as unknown as number; });
  input.addEventListener("paste", (e) => {
    const block = CODE_BLOCK.exec(e.clipboardData?.getData("text") ?? "")?.[1];
    if (block === undefined) return;
    e.preventDefault();
    add(block);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); try { run(); } catch { /* show() already says why */ } }
  });
  input.addEventListener("keydown", (e) => {
    const { selectionStart: from, selectionEnd: to, value } = input, insert = (text: string) => { e.preventDefault(); input.setRangeText(text, from, to, "end"); input.dispatchEvent(new Event("input")); };
    if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey) insert("  ");
    if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
      const line = value.slice(value.lastIndexOf("\n", from - 1) + 1, from);
      insert(`\n${/^\s*/.exec(line)![0]}${/[{([]\s*$/.test(line) ? "  " : ""}`);
    }
  });
  setWrap(wrap);
  select(at);
  if (!mine.length) showGallery(true);

  const text = (input: Record<string, unknown>, key: string) => { const v = input[key]; if (typeof v !== "string" || !v.trim()) throw new Error(`"${key}" takes text`); return v; };
  const schema = (properties: Record<string, object>, required: string[] = []) => ({ type: "object", properties, required });
  const string = (description: string) => ({ type: "string", description });
  const untrustedContentHint = true;

  // Waits for the watch's answer, then a little longer for what the app says when it starts.
  async function answer(from: number, done: (m: Message) => boolean): Promise<Message[]> {
    const news = () => heard.slice(Math.max(0, from - (total() - heard.length)));
    for (let waited = 0; waited < ANSWER_AT_MOST_MS && !news().some(done); waited += ASK_AGAIN_MS) await watch.run(ASK_AGAIN_MS);
    if (!news().some(done)) throw new Error("the watch didn't answer: call watch_status to see what it is doing");
    await watch.run(FIRST_LOOK_MS);
    return news();
  }
  let count = 0;
  const total = () => count;
  const said = (messages: Message[], id: string) => {
    const logged = messages.flatMap((m) => (m.say === "log" && m.id === id ? [m.text] : [])), stopped = messages.find((m) => m.say === "stopped" && m.id === id) as (Message & { say: "stopped" }) | undefined;
    return { ...(logged.length && { logged }), ...(stopped && { stopped: stopped.text, line: lineOf(id, stopped.at) }) };
  };

  return {
    receive(message: unknown) { count++; receive(message as Message); },
    tools: [
      {
        name: "tinker_guide", description: "The language of Tinker's watch apps: a small JavaScript with its own drawing, input and storage functions. Read it before you write an app with run_app.",
        inputSchema: schema({}), annotations: { readOnlyHint: true }, execute: async () => ({ guide: guide(watch) }),
      },
      {
        name: "run_app", description: "Compiles an app written in the language of tinker_guide, installs it on the watch and opens it. Gives what it logs as it starts, or the error and its line. An app with the same name is replaced. Look at the result and play it with the page's other tools.",
        inputSchema: schema({ source: string("The app's complete source") }, ["source"]), annotations: { untrustedContentHint },
        async execute(input: Record<string, unknown>) {
          const source = text(input, "source"), from = total();
          let entry: Entry;
          try { entry = entryOf(source); } catch (e) { return { error: messageOf(e), ...(e instanceof ScriptError && { line: e.line }) }; }
          mine = [entry, ...mine.filter((e) => e.id !== entry.id)];
          select(entry.id);
          run();
          const messages = await answer(from, (m) => (m.say === "opened" && m.id === entry.id) || (m.say === "installed" && m.wrong !== null));
          const refused = messages.find((m) => m.say === "installed" && m.wrong !== null) as (Message & { say: "installed" }) | undefined;
          return refused ? { error: refused.wrong } : { id: entry.id, running: entry.name, ...said(messages, entry.id) };
        },
      },
      {
        name: "list_apps", description: "The apps on the watch's desktop, and the gallery of finished ones by category. open_app and read_app take their ids.", inputSchema: schema({}), annotations: { readOnlyHint: true, untrustedContentHint },
        execute: async () => ({ apps: onWatch, gallery: Object.fromEntries(Object.keys(GALLERY).map((c) => [c, samples.filter((s) => s.category === c).map(({ id, about }) => ({ id, about }))])) }),
      },
      {
        name: "open_app", description: "Opens an app that is on the watch, or puts one of the gallery there first.", inputSchema: schema({ id: string("From list_apps") }, ["id"]), annotations: { untrustedContentHint },
        async execute(input: Record<string, unknown>) {
          const id = text(input, "id"), from = total();
          if (onWatch.some((a) => a.id === id)) watch.send({ do: "open", id });
          else {
            const source = sourceOf(id);
            if (source === undefined) throw new Error(`there is no app ${id}: see list_apps`);
            put(compile(source, "App"));
          }
          return { id, ...said(await answer(from, (m) => m.say === "opened" && m.id === id), id) };
        },
      },
      {
        name: "read_app", description: "The source of an app.", inputSchema: schema({ id: string("From list_apps") }, ["id"]), annotations: { readOnlyHint: true, untrustedContentHint },
        async execute(input: Record<string, unknown>) {
          const source = sourceOf(text(input, "id"));
          if (source === undefined) throw new Error("there is no such app: see list_apps");
          return { source };
        },
      },
    ],
  };
}

export default { name: "Code", open };
