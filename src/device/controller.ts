// Hears a real watch running MJ Link (controller/) over this computer's Bluetooth.
import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { type Packet, readPacket } from "../web/controller.ts";

const TOOLS = join(import.meta.dir, "..", "..", "tools");
const FAST_LINK = join(homedir(), ".monkeyjump", "controller-fast");

export type LinkNews =
  | { news: "ready" | "connected" | "lost" }
  | { news: "slow" | "unreadable" | "failed"; why: string };

export function newsText(news: LinkNews): string {
  switch (news.news) {
    case "ready": return "Open MJ Link on the watch to connect it";
    case "connected": return "The watch is connected";
    case "lost": return "The watch disconnected. MJ Link connects again by itself while it's open";
    case "slow": return process.platform === "linux"
      ? `The link is slow, so presses take about 0.4 s (${news.why}). To make it fast, run once: bun ${join(TOOLS, "controller.ts")} setup`
      : `The link is slow, so most presses arrive up to 0.25 s late (${news.why})`;
    case "unreadable": return news.why;
    case "failed": return `The watch can't be the controller: ${news.why}`;
  }
}

const HELPERS: Partial<Record<NodeJS.Platform, string[]>> = {
  linux: ["/usr/bin/python3", "-I", join(TOOLS, "controller.py"), FAST_LINK],
  darwin: ["/usr/bin/swift", join(TOOLS, "controller.swift")],
};

/** Lets one MJ Link connect over this computer's Bluetooth. Call the result to stop. */
export function listenForWatch(hooks: { heard(packet: Packet): void; news(news: LinkNews): void }): () => void {
  const command = HELPERS[process.platform];
  if (!command) {
    hooks.news({ news: "failed", why: "A watch can only be a controller on Linux or a Mac so far" });
    return () => {};
  }
  const helper = Bun.spawn(command, { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  let stopped = false;
  void (async () => {
    const wrong = new Response(helper.stderr).text();
    let rest = "", failed = false;
    for await (const chunk of helper.stdout.pipeThrough(new TextDecoderStream())) {
      const lines = (rest + chunk).split("\n");
      rest = lines.pop()!;
      for (const line of lines) {
        const said = JSON.parse(line) as LinkNews | { packet: string };
        if ("packet" in said) {
          let packet;
          try { packet = readPacket(Uint8Array.fromHex(said.packet)); }
          catch (error) { hooks.news({ news: "unreadable", why: (error as Error).message }); continue; }
          hooks.heard(packet);
        } else { failed ||= said.news === "failed"; hooks.news(said); }
      }
    }
    if (!stopped && !failed) hooks.news({ news: "failed", why: (await wrong).trim().split("\n").at(-1) || "The Bluetooth helper stopped" });
  })();
  return () => { stopped = true; helper.kill(); };
}

/** Builds the small program that asks the watch for a fast link, and gives the command that lets it. */
export function buildFastLink(): string {
  if (process.platform !== "linux") throw new Error("Only Linux can ask the watch for a fast link");
  if (!existsSync(join(homedir(), ".monkeyjump"))) mkdirSync(join(homedir(), ".monkeyjump"), { mode: 0o700 });
  const built = Bun.spawnSync(["cc", "-O2", "-Wall", "-Wextra", "-Werror", "-o", FAST_LINK, join(TOOLS, "controller-fast.c")]);
  if (!built.success) throw new Error(`cc failed: ${built.stderr}`);
  return `sudo setcap cap_net_raw+ep ${FAST_LINK}`;
}
