#!/usr/bin/env bun
// Shows what a watch running MJ Link sends. `bun tools/controller.ts setup` builds the part that makes the link fast.
import { buildFastLink, listenForWatch, readPacket } from "../src/device/controller.ts";

if (process.argv[2] === "setup") {
  console.log(`Built. Now let it set the link's speed:\n\n  ${buildFastLink()}`);
  process.exit(0);
}

let next: number | null = null;
const stop = listenForWatch({
  packet(bytes) {
    const { count, events } = readPacket(bytes);
    if (next !== null && count !== next) console.log(`LOST packets: expected ${next}, got ${count}`);
    next = (count + 1) & 255;
    for (const { atMs, kind, ...rest } of events) console.log(String(atMs).padStart(6), kind, ...Object.values(rest));
  },
  news(news) {
    if (news.news === "lost") next = null;
    console.log("why" in news ? `${news.news}: ${news.why}` : news.news);
    if (news.news === "failed") process.exitCode = 1;
    if (news.news === "slow") console.log("Presses will take about 0.4 s. Run: bun tools/controller.ts setup");
  },
});
process.once("SIGINT", () => { stop(); process.exit(0); });
