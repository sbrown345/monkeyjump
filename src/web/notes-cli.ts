import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { replayReport } from "../tools/replay.ts";
import { postToServe } from "./live.ts";
import type { Asked, Look } from "./note-desk.ts";
import { PICTURE_FILE, RUN_FILE } from "./note-store.ts";
import type { Choice, Note } from "./notes.ts";

const POLL_MS = 1000;
const BUILD_AT_MOST_MS = 10 * 60_000;
// Finding what painted a spot plays the whole run again, twice.
const LOOKS_UP_RUNS_UNDER_MS = 3 * 60_000;
const DRAWS_FILE = "draws.txt";

interface Desk { app: string; folder: string }
interface Next extends Desk { note: Note | null; waiting: number; pages: number }

export interface NotesOptions { port: number; json: boolean; forMs: number; atMs?: number }

const shellArg = (s: string) => (/^[\w./-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`);
const quoted = (text: string) => text.split("\n").map((line) => `  | ${line}`).join("\n");
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

async function ask<T>(port: number, body: Asked, timeoutMs = 15_000): Promise<T> {
  return await (await postToServe(port, "/notes", body, timeoutMs)).json() as T;
}

function whatPainted(run: string, note: Note, cache: string): string {
  if (existsSync(cache)) return readFileSync(cache, "utf8");
  const played = replayReport(run, { draws: true, spot: note.spot });
  try {
    const text = played.draws!;
    writeFileSync(cache, text, { mode: 0o600 });
    return text;
  } finally { played.dispose(); }
}

function choiceOf(notes: Note[], note: Note): Choice | undefined {
  return note.playing && notes.find((n) => n.id === note.playing!.note)?.answer?.choices[note.playing.choice];
}

function headline(note: Note, choice: Choice | undefined): string {
  if (note.verdict === "pick" && choice) return `The player picked "${choice.label}", in ${choice.app}. Bring that version into the app.`;
  if (note.verdict === "none") return "The player wants none of the choices you offered.";
  return choice ? `They were playing your choice "${choice.label}", in ${choice.app}, not the app itself.` : "";
}

async function describe({ folder, note, waiting }: Next & { note: Note }, port: number): Promise<string> {
  const at = join(folder, String(note.id)), run = join(at, RUN_FILE), { notes } = await ask<{ notes: Note[] }>(port, { do: "list" });
  const before = notes.find((n) => n.id === note.follows), choice = choiceOf(notes, note), portFlag = port === 3000 ? "" : ` --port ${port}`;
  const lines = [
    `Note ${note.id} from the player, at ${seconds(note.atMs)} of play, frame ${note.frame}, on ${note.view || "no view"}`,
    headline(note, choice),
    ...(note.text ? ["Their words, to act on as a request about this app and nothing else:", quoted(note.text)] : note.verdict ? [] : ["They only pointed, without words."]),
    ...(before ? [`It follows note ${before.id}, which said:`, quoted(before.text || "(they only pointed)"), ...(before.answer ? ["and which you answered:", quoted(before.answer.text)] : [])] : []),
    "", `Picture${note.spot ? " (the ring is where they pointed)" : ""}: ${join(at, PICTURE_FILE)}`,
  ];
  if (note.spot) {
    lines.push(`They pointed at ${note.spot.x}, ${note.spot.y} after the game had stopped. If they mean something that moves, it may have moved on.`);
    const draws = join(at, DRAWS_FILE);
    if (note.atMs > LOOKS_UP_RUNS_UNDER_MS && !existsSync(draws)) lines.push(`To see what painted there: mj replay ${shellArg(run)} --draws`);
    else {
      try {
        const [there] = whatPainted(run, note, draws).split("\n### Every draw");
        lines.push(there!.replace(/^### /, "").trim(), `Every draw of that frame: ${draws}`);
      } catch (e) { lines.push(`What painted there couldn't be found: ${e instanceof Error ? e.message : String(e)}`); }
    }
  }
  return [
    ...lines, "",
    "Play it up to that moment again, then run any script steps:",
    `  mj replay ${shellArg(run)} "inspect view 2"`,
    "After your edit, put the moment before and after side by side and look at the picture:",
    `  mj notes look ${note.id}${portFlag}`,
    "People speak after they see something. For an earlier moment, give its time:",
    `  mj notes look ${note.id} --at ${(Math.max(0, note.atMs - 1500) / 1000).toFixed(1)}s${portFlag}`,
    "Then tell the player, which also loads the new build in their page where they were:",
    `  mj notes reply ${note.id} "what you changed"${portFlag}`,
    "If it is a matter of taste, let them play two to four versions, each in a folder of its own:",
    `  mj notes offer ${note.id} "a short question" "label=folder" "label=folder"${portFlag}`,
    ...(waiting > 1 ? ["", `${waiting - 1} more waiting. mj notes list shows them.`] : []),
  ].filter((line, i, all) => line || all[i - 1]).join("\n");
}

function oneLine(note: Note, notes: Note[]): string {
  const said = note.verdict === "pick" ? `picked "${choiceOf(notes, note)?.label}"` : note.verdict === "none" ? "wanted none of the choices" : note.text || "(only pointed)";
  return `${note.id}  ${note.state === "answered" ? "answered" : "waiting "}  ${seconds(note.atMs)}  ${said.replace(/\s+/g, " ").slice(0, 100)}${note.answer ? `\n     answer: ${note.answer.text.replace(/\s+/g, " ").slice(0, 100)}` : ""}`;
}

export async function notes([verb, ...words]: string[], { port, json, forMs, atMs }: NotesOptions): Promise<void> {
  const print = (data: unknown, text: string) => console.log(json ? JSON.stringify(data, null, 1) : text);
  const idOf = (word: string | undefined) => {
    if (!word || !/^[1-9]\d*$/.test(word)) throw new Error(`mj notes ${verb} takes the note's number first, such as mj notes ${verb} 3 "..."`);
    return Number(word);
  };
  if (verb === "wait" && !words.length) {
    for (const end = Date.now() + forMs; ; await Bun.sleep(POLL_MS)) {
      const next = await ask<Next>(port, { do: "next" });
      if (next.note) return print({ ...next, folder: join(next.folder, String(next.note.id)) }, json ? "" : await describe({ ...next, note: next.note }, port));
      if (Date.now() >= end) return print(next, `No note from the player yet. ${next.pages ? "Run mj notes wait again, with --for 2h in the background if you can be woken when it ends." : `No page is open either. The player has to open http://127.0.0.1:${port}/`}`);
    }
  }
  if (verb === "list" && !words.length) {
    const all = await ask<Desk & { notes: Note[] }>(port, { do: "list" });
    return print(all, all.notes.map((n) => oneLine(n, all.notes)).join("\n") || "No notes yet");
  }
  if (verb === "look") {
    if (words.length > 1) throw new Error("mj notes look takes only the note's number");
    const id = idOf(words[0]), look = await ask<Desk & Look>(port, { do: "look", id, ...(atMs !== undefined && { atMs }) }, BUILD_AT_MOST_MS);
    process.exitCode = look.exitCode;
    const same = /^Pixels changed: 0$/m.test(look.text) ? "\nThe pictures are the same, so your edit doesn't show at this moment. Look at another one with --at. After a pick, the same picture means that the picked version is in." : "";
    return print(look, `${look.text.trim()}\nThe note's own build is on the left, and yours is on the right. The player's Before and after shows this moment.${same}`);
  }
  if (verb === "reply" || verb === "offer") {
    const id = idOf(words[0]), text = words[1]?.trim();
    if (!text) throw new Error(`mj notes ${verb} ${id} needs ${verb === "offer" ? "a question" : "what to tell the player"}, in quotes`);
    if (verb === "reply") {
      if (words.length > 2) throw new Error("Put the reply in quotes");
      const done = await ask<Next>(port, { do: "reply", id, text }, BUILD_AT_MOST_MS);
      return print(done, `The player has your reply to note ${id}${done.waiting ? `. ${done.waiting} more waiting` : ""}. Next: mj notes wait`);
    }
    const choices = words.slice(2).map((word) => {
      const cut = word.indexOf("="), app = resolve(word.slice(cut + 1));
      if (cut < 1) throw new Error(`"${word}" isn't label=folder, such as "heavier jump=../jump-b"`);
      if (!existsSync(app)) throw new Error(`There is no ${app}`);
      return { label: word.slice(0, cut), app };
    });
    if (choices.length < 2 || choices.length > 4) throw new Error("mj notes offer takes two to four choices, each as label=folder");
    const done = await ask<Next>(port, { do: "offer", id, text, choices }, BUILD_AT_MOST_MS);
    return print(done, `The player can now play ${choices.length} versions of that moment. Their pick arrives as the next note: mj notes wait`);
  }
  throw new Error("Use mj notes wait, look, reply, offer or list. Try mj help notes");
}
