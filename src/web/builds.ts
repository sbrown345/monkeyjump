import type { Unzipped } from "fflate";
import type { Simulator } from "../sim/sim.ts";
import { CannotSwap } from "../sim/swap.ts";
import { applyDelta } from "./build-delta.ts";
import { appIn, type WebApp } from "./bundle.ts";
import type { Launch, Visitor } from "./launch.ts";
import { type AppBuild, buildsIn, type DeckHooks, type Entry, onOneBuild } from "./tape.ts";

const HELD_AT_MOST = 400 << 20;
const DELTA = /^([0-9a-f]{1,40}(?:-[0-9a-f]{1,40})?)\.on-([0-9a-f]{1,40}(?:-[0-9a-f]{1,40})?)\.zip$/;

export const engineOf = (id: string) => id.split("-")[1];
export const deltaName = (id: string, on: string) => `${id}.on-${on}.zip`;
export function deltaIn(name: string): { id: string; on: string } | null {
  const [, id, on] = DELTA.exec(name) ?? [];
  return id && on ? { id, on } : null;
}

const IN_REPORT = "builds/";

export class NoSuchBuild extends CannotSwap {}

// The deltas that lead from the build `own` to `id`, nearest first, or null.
export function wayTo(id: string, own: string, names: Iterable<string>): string[] | null {
  const deltas = [...names].flatMap((name) => { const of = deltaIn(name); return of ? [{ name, ...of }] : []; }), ways = new Map<string, string[]>([[own, []]]);
  for (const [at, way] of ways) for (const { name, id: next, on } of deltas) if (on === at && !ways.has(next)) ways.set(next, [...way, name]);
  return ways.get(id) ?? null;
}

// Everything but the names of Garmin's API, which putting a build in compares by itself.
const around = ({ info: { profile, api, lackingApis, ciq, storage, watch }, micWav, fonts }: WebApp) => {
  const nameOf = (file: string) => file.split("/").at(-1), faces = Object.entries(profile.faces ?? {}).map(([face, file]) => [face, nameOf(file)]);
  const own = { ...profile, faces, fonts: profile.fonts.map((f) => ({ ...f, file: nameOf(f.file) })) };
  return JSON.stringify([own, api, lackingApis, ciq, storage, watch, micWav?.length, Object.entries(fonts).map(([name, bytes]) => [name, bytes.length])]);
};

// The page's own build, and earlier ones made from it when something needs them. The simulator's script is the page's,
// whichever build runs.
export class Builds implements NonNullable<DeckHooks["builds"]> {
  readonly deltas = new Map<string, Uint8Array>();
  private made = new Map<string, Unzipped>();
  private known = new Map<string, string>();

  constructor(readonly own: string, private files: Unzipped) {}

  has(id: string) { return wayTo(id, this.own, this.deltas.keys()) !== null; }

  private filesOf(id: string): Unzipped {
    if (id === this.own) return this.files;
    const held = this.made.get(id);
    if (held) return held;
    const way = wayTo(id, this.own, this.deltas.keys())?.at(-1);
    if (!way) throw new NoSuchBuild(`the build it was played on (${id}) isn't kept any more`);
    const files = applyDelta(this.filesOf(deltaIn(way)!.on), this.deltas.get(way)!);
    this.made.set(id, files);
    const bytes = () => [...this.made.values()].reduce((sum, f) => sum + (f["app.prg"]?.length ?? 0), 0);
    for (const old of this.made.keys()) if (old !== id && bytes() > HELD_AT_MOST) this.made.delete(old);
    return files;
  }

  app(id: string): WebApp { return appIn(this.filesOf(id)); }

  get(id: string): AppBuild {
    const app = this.app(id), { debug } = app.info, text = around(app), ownText = this.known.get(this.own);
    this.known.set(id, text === ownText ? ownText : text);
    return { prg: app.prg, lines: debug?.lines, locals: debug?.locals, around: this.known.get(id)! };
  }

  launch(own: Launch, launcherOf: (app: WebApp) => Launch): Launch {
    return (visitor: Visitor, beside?: Simulator) => (!visitor.build || visitor.build === this.own ? own : launcherOf(this.app(visitor.build)))(visitor, beside);
  }

  // A recording as a report holds it: beside this build's app.zip, only what is different in the earlier builds it was played on.
  forReport(tape: Entry[]): { mj: 1 | 2; build?: string; tape: Entry[]; files: Unzipped } {
    const ids = buildsIn(tape);
    if (ids.every((id) => id === this.own)) return { mj: 1, tape: onOneBuild(tape), files: {} };
    const names = new Set(ids.flatMap((id) => wayTo(id, this.own, this.deltas.keys()) ?? []));
    return { mj: 2, build: this.own, tape, files: Object.fromEntries([...names].map((name) => [`${IN_REPORT}${name}`, Uint8Array.from(this.deltas.get(name)!)])) };
  }

  // Takes in the earlier builds of a report on this same app, and gives its tape with this page's name for the app.
  takeIn(report: Unzipped, { build, tape }: { build?: string; tape: Entry[] }): Entry[] {
    const mine = (id: string) => (id === build ? this.own : id);
    for (const [path, bytes] of Object.entries(report)) {
      const delta = path.startsWith(IN_REPORT) ? deltaIn(path.slice(IN_REPORT.length)) : null;
      if (delta) this.deltas.set(deltaName(mine(delta.id), mine(delta.on)), bytes);
    }
    return tape.map((e) => (e[3] === "swap" ? [e[0], e[1], e[2], "swap", mine(e[4])] : e[3] === "open" && e[4].build ? [e[0], e[1], e[2], "open", { ...e[4], build: mine(e[4].build) }] : e));
  }
}
