import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { runInGarmin } from "../src/tools/diff.ts";

const DIR = "fixtures/contracts";
const LAUNCHES = 80;
const lines: string[] = [];
let finished = false;
for (let i = 0; i < LAUNCHES && !finished; i++) {
  const out = await runInGarmin(`${DIR}/bin/Contract.prg`, DEFAULT_DEVICE, 6, /^done/m);
  lines.push(...out.filter((line) => line.startsWith("= ")).map((line) => line.slice(2)));
  finished = out.includes("done");
}
if (!finished) throw new Error(`Garmin's simulator didn't finish in ${LAUNCHES} launches; last case: ${lines.at(-1)}`);
await Bun.write(`${DIR}/expected-garmin.txt`, lines.join("\n") + "\n");
console.log(`${lines.length} cases, ${lines.filter((line) => line.endsWith(" fatal")).length} fatal`);
