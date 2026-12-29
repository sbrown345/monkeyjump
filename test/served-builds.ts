import { HUNG_WAIT_MS } from "./hung.ts";

/** What an `mj serve` has printed. Wait here for a build, so that a wait on the page never includes one. */
export class ServedBuilds {
  printed = "";
  private seen = 1;

  constructor(serve: Bun.Subprocess<"ignore", "pipe", "inherit">) {
    void (async () => { for await (const chunk of serve.stdout) this.printed += new TextDecoder().decode(chunk); })();
  }

  first() { return this.revision(1); }
  next() { return this.revision(++this.seen); }

  private async revision(n: number) {
    for (const end = Date.now() + HUNG_WAIT_MS; !new RegExp(`revision ${n}\\b`).test(this.printed); await Bun.sleep(50)) if (Date.now() > end) throw new Error(`waited for revision ${n}. mj serve said:\n${this.printed}`);
  }
}
