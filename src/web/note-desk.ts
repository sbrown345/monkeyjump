import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { strFromU8 } from "fflate";
import { z } from "zod";
import { readZip } from "../tools/replay.ts";
import { NoteStore, RUN_FILE } from "./note-store.ts";
import type { Talk } from "./notes.ts";
import type { SavedTape } from "./debug/report.ts";

const LISTENED_WITHIN_MS = 4000;
const LISTENING_CHECK_MS = 1000;
const MOST_CHOICES = 4;

const answerText = z.string().trim().min(1).max(4000);
const id = z.number().int().positive();
const asked = z.discriminatedUnion("do", [
  z.object({ do: z.literal("next") }),
  z.object({ do: z.literal("list") }),
  z.object({ do: z.literal("look"), id, atMs: z.number().nonnegative().optional() }),
  z.object({ do: z.literal("reply"), id, text: answerText }),
  z.object({ do: z.literal("offer"), id, text: answerText, choices: z.array(z.object({ label: z.string().trim().min(1).max(60), app: z.string().min(1) })).min(2).max(MOST_CHOICES) }),
]);
export type Asked = z.infer<typeof asked>;

export interface Look { image: string; text: string; exitCode: number }

export interface Workshop {
  app: string;
  revision(): number;
  // Waits for edits just made to be built, and gives what is wrong with them.
  settled(): Promise<string | null>;
  // The page of another build, which never reloads by itself.
  build(app: string): Promise<string>;
  // The newest page of the app itself, which never reloads by itself either.
  current(): string;
}

// Carries what the player says to the agent, and what the agent answers to the player's page.
export class NoteDesk {
  onChange: () => void = () => {};
  openPages: () => number = () => 0;
  private heardMs = 0;
  private listened = false;
  private answeredWith = 0;
  private choices = new Map<string, Promise<string>>();
  // The moment that shows the change, when the agent found a better one than the note's own.
  private showsAt = new Map<number, number | undefined>();
  private looks = new Map<string, Promise<Look>>();
  private timer: Timer;

  constructor(private shop: Workshop, private store = new NoteStore(shop.app)) {
    this.timer = setInterval(() => { if (this.listening !== this.listened) this.changed(); }, LISTENING_CHECK_MS);
  }

  close() { clearInterval(this.timer); }

  private get listening() { return Date.now() - this.heardMs < LISTENED_WITHIN_MS; }

  get talk(): Talk { return { notes: this.store.notes, listening: this.listening, answeredWith: this.answeredWith }; }

  private changed() {
    this.listened = this.listening;
    this.onChange();
  }

  async say(form: FormData): Promise<Response> {
    const note = await this.store.add(form);
    console.log(`Note ${note.id}${note.text ? `: ${note.text}` : ""}`);
    this.changed();
    return Response.json({ id: note.id });
  }

  tape(id: number): Response {
    this.store.get(id);
    return Response.json(JSON.parse(strFromU8(readZip(this.store.file(id, RUN_FILE))["tape.json"]!)) as SavedTape);
  }

  momentPage(id: number): string {
    this.store.get(id);
    return this.shop.current();
  }

  putAway(id: number): Response {
    this.store.putAway(id);
    this.changed();
    return Response.json({ id });
  }

  choicePage(id: number, choice: number): Promise<string> {
    const { app } = this.store.get(id).answer?.choices[choice] ?? {};
    if (!app) throw new Error("There is no such choice");
    const key = `${id}/${choice}`, built = this.choices.get(key) ?? this.shop.build(app);
    this.choices.set(key, built);
    built.catch(() => this.choices.delete(key));
    return built;
  }

  async pictureOf(id: number): Promise<Response> {
    const { image, text } = await this.look(id, this.showsAt.get(id));
    return Response.json({ picture: `data:image/png;base64,${readFileSync(image).toString("base64")}`, text });
  }

  private look(id: number, atMs?: number): Promise<Look> {
    this.store.get(id);
    const revision = this.shop.revision(), key = `${id}/${revision}/${atMs}`, look = this.looks.get(key) ?? this.compare(id, revision, atMs);
    this.looks.set(key, look);
    look.catch(() => this.looks.delete(key));
    return look;
  }

  private async compare(id: number, revision: number, atMs?: number): Promise<Look> {
    const image = this.store.file(id, `look-${revision}${atMs === undefined ? "" : `-${Math.round(atMs)}ms`}.png`);
    rmSync(image, { force: true });
    const proc = Bun.spawn([process.execPath, join(import.meta.dir, "../cli.ts"), "replay", this.store.file(id, RUN_FILE), "--app", this.shop.app, "--compare", image, ...(atMs === undefined ? [] : ["--at", `${atMs}ms`])], { stdout: "pipe", stderr: "pipe" });
    const [text, wrong] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
    const exitCode = await proc.exited;
    if (!existsSync(image)) throw new Error(wrong.trim() || text.trim() || "The two builds couldn't be compared");
    return { image, text, exitCode };
  }

  async ask(body: unknown): Promise<Response> {
    const input = asked.parse(body), { app, revision } = this.shop, { folder } = this.store;
    this.heardMs = Date.now();
    switch (input.do) {
      case "list": return Response.json({ app, folder, notes: this.store.notes });
      case "next": {
        const note = this.store.next();
        if (note || !this.listened) this.changed();
        return Response.json({ app, folder, note: note ?? null, pages: this.openPages(), waiting: this.store.notes.filter((n) => n.state !== "answered").length });
      }
      case "look": {
        this.store.get(input.id);
        const wrong = await this.shop.settled();
        if (wrong) throw new Error(`The app doesn't build:\n${wrong}`);
        const look = await this.look(input.id, input.atMs);
        this.showsAt.set(input.id, input.atMs);
        return Response.json({ app, folder, ...look });
      }
      case "reply":
      case "offer": {
        this.store.get(input.id);
        const choices = input.do === "offer" ? input.choices : [], wrong = input.do === "reply" && await this.shop.settled();
        if (wrong) throw new Error(`The app doesn't build, so the player hasn't been told. Fix this, then reply again:\n${wrong}`);
        const pages = await Promise.allSettled(choices.map((c) => this.shop.build(c.app)));
        const broken = pages.flatMap((page, i) => page.status === "rejected" ? [`${choices[i]!.label}: ${page.reason instanceof Error ? page.reason.message : String(page.reason)}`] : []);
        if (broken.length) throw new Error(`The player hasn't been asked, because a choice doesn't build:\n${broken.join("\n")}`);
        const note = this.store.answer(input.id, { text: input.text, choices });
        for (const [i, page] of pages.entries()) if (page.status === "fulfilled") this.choices.set(`${input.id}/${i}`, Promise.resolve(page.value));
        this.answeredWith = revision();
        this.heardMs = 0;
        this.changed();
        return Response.json({ app, folder, note, waiting: this.store.notes.filter((n) => n.state !== "answered").length });
      }
    }
  }
}
