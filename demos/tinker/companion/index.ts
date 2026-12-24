import { compile, type Compiled, idFor, ScriptError } from "./compile.ts";
import { askAnAi, guide, type Screen } from "./guide.ts";
import { pieces } from "./highlight.ts";
import { NEW_APP, SAMPLES } from "./samples.ts";
import style from "./style.css" with { type: "text" };

interface Watch extends Screen {
  send(message: unknown): void;
  run(ms: number): Promise<void>;
  lookAtWatch(): void;
  saved(): unknown;
  save(value: unknown): void;
}
interface Entry { id: string; name: string; source: string }
type Message = { say: "apps"; apps: { id: string; name: string }[] } | { say: "installed"; id: string; wrong: string | null } | { say: "opened" | "closed"; id: string }
  | { say: "log"; id: string; text: string } | { say: "stopped"; id: string; text: string; at: number };

const LINE_PX = 20;
const MOST_LOGGED = 200;
const CHECK_AFTER_MS = 250;
const ANSWER_AT_MOST_MS = 8000, ASK_AGAIN_MS = 250, FIRST_LOOK_MS = 1500;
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
const samples = SAMPLES.map(entryOf);

function readSaved(saved: unknown): { mine: Entry[]; at: string } {
  const { mine, at } = (saved ?? {}) as { mine?: unknown; at?: unknown };
  const good = Array.isArray(mine) ? mine.filter((e: Partial<Entry> | null): e is Entry => typeof e?.id === "string" && typeof e.name === "string" && typeof e.source === "string") : [];
  return { mine: good, at: typeof at === "string" ? at : samples[1]!.id };
}

function open(root: HTMLElement, watch: Watch) {
  const kept = readSaved(watch.saved());
  let { mine } = kept, at = kept.at, onWatch: { id: string; name: string }[] = [], checking = 0;
  const sent = new Map<string, Compiled>(), heard: Message[] = [];

  const pick = h("select", { ariaLabel: "App" }), remove = button("Delete", "", () => dropCurrent());
  const wish = h("input", { type: "text", placeholder: "What should an AI build or change?", ariaLabel: "What an AI should build or change" });
  const copy = button("Copy prompt", "Copies a description of the language and your wish. Paste it into any AI chat, then paste the app it writes in here", () => void copyPrompt());
  const input = h("textarea", { spellcheck: false, ariaLabel: "Code" }), shown = h("pre", { ariaHidden: "true" }), numbers = h("div", { className: "numbers", ariaHidden: "true" }), bad = h("div", { className: "badline", hidden: true });
  input.setAttribute("autocapitalize", "off");
  const editor = h("div", { className: "editor" }, h("div", { className: "sheet" }, numbers, h("div", { className: "code" }, bad, shown, input)));
  const status = h("div", { className: "status" }), log = h("ul", { className: "log", hidden: true });
  root.append(h("style", { textContent: style }),
    h("header", {}, pick, button("New", "Start another app", () => add()), remove, button("Run on the watch", "Ctrl+Enter or ⌘Enter", () => { try { run(); } catch { /* show() already says why */ } }, "main")),
    h("div", { className: "ai" }, wish, copy), editor, status, log);

  const sourceOf = (id: string) => [...mine, ...samples].find((e) => e.id === id)?.source;
  const keep = () => watch.save({ mine, at });

  function list() {
    const option = ({ id, name }: Entry) => h("option", { value: id, textContent: name, selected: id === at });
    const group = (label: string, entries: Entry[]) => { const g = h("optgroup", { label }); g.append(...entries.map(option)); return g; };
    const others = samples.filter((s) => !mine.some((m) => m.id === s.id)), own = mine.some((m) => m.id === at);
    pick.replaceChildren(...(mine.length ? [group("Yours", mine)] : []), group("Built in", others));
    remove.disabled = !own;
    const builtIn = samples.some((s) => s.id === at);
    remove.textContent = own && builtIn ? "Undo changes" : "Delete";
    remove.hidden = !own;
  }

  function select(id: string) {
    at = sourceOf(id) === undefined ? samples[0]!.id : id;
    input.value = sourceOf(at)!;
    editor.scrollTo(0, 0);
    list();
    show();
    keep();
  }

  function add(source = NEW_APP) {
    let { name } = entryOf(source);
    for (let i = 2; sourceOf(idFor(name)) !== undefined; i++) name = `${entryOf(source).name} ${i}`;
    const renamed = source.replace(/(name:\s*)(["'])(?:(?!\2).)*\2/, (_, before: string) => `${before}${JSON.stringify(name)}`);
    mine = [{ ...entryOf(renamed) }, ...mine];
    select(mine[0]!.id);
    input.focus();
  }

  function dropCurrent() {
    const gone = at, builtIn = samples.some((s) => s.id === gone);
    mine = mine.filter((e) => e.id !== gone);
    try { if (onWatch.some((a) => a.id === gone)) watch.send({ do: "remove", id: gone }); } catch (e) { note(messageOf(e), "wrong"); }
    select(builtIn ? gone : mine[0]?.id ?? samples[0]!.id);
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
    const source = input.value, count = source.split("\n").length;
    shown.replaceChildren(...pieces(source).map(({ text, as }) => (as ? h("span", { className: as, textContent: text }) : text)), "\n");
    if (numbers.childElementCount !== count) numbers.replaceChildren(...Array.from({ length: count }, (_, i) => h("div", { textContent: String(i + 1) })));
  }

  function mark(line: number | null) {
    bad.hidden = line === null;
    for (const n of numbers.querySelectorAll(".bad")) n.className = "";
    if (line === null) return;
    bad.style.top = `${(line - 1) * LINE_PX}px`;
    numbers.children[line - 1]?.classList.add("bad");
  }

  function goToLine(line: number) {
    const from = input.value.split("\n").slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
    editor.scrollTo({ top: (line - 4) * LINE_PX, left: 0 });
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

  pick.addEventListener("change", () => select(pick.value));
  status.addEventListener("click", () => { if (badLine !== null) goToLine(badLine); });
  input.addEventListener("input", () => { edited(); paint(); mark(null); clearTimeout(checking); checking = setTimeout(show, CHECK_AFTER_MS) as unknown as number; });
  input.addEventListener("paste", (e) => {
    const block = CODE_BLOCK.exec(e.clipboardData?.getData("text") ?? "")?.[1];
    if (block === undefined) return;
    e.preventDefault();
    try { add(block); } catch { input.setRangeText(block, 0, input.value.length, "start"); edited(); show(); }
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
  select(at);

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
        name: "list_apps", description: "The apps on the watch's desktop, with the ids that open_app and read_app take.", inputSchema: schema({}), annotations: { readOnlyHint: true, untrustedContentHint },
        execute: async () => ({ apps: onWatch }),
      },
      {
        name: "open_app", description: "Opens an app that is on the watch.", inputSchema: schema({ id: string("From list_apps") }, ["id"]), annotations: { untrustedContentHint },
        async execute(input: Record<string, unknown>) {
          const id = text(input, "id"), from = total();
          if (!onWatch.some((a) => a.id === id)) throw new Error(`the watch has ${onWatch.map((a) => a.id).join(", ")}`);
          watch.send({ do: "open", id });
          return { id, ...said(await answer(from, (m) => m.say === "opened" && m.id === id), id) };
        },
      },
      {
        name: "read_app", description: "The source of an app.", inputSchema: schema({ id: string("From list_apps") }, ["id"]), annotations: { readOnlyHint: true, untrustedContentHint },
        async execute(input: Record<string, unknown>) {
          const source = sourceOf(text(input, "id"));
          if (source === undefined) throw new Error(`the editor has ${[...mine, ...samples].map((e) => e.id).join(", ")}`);
          return { source };
        },
      },
    ],
  };
}

export default { name: "Code", open };
