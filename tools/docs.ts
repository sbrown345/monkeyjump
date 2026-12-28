import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { STUBBED_APIS } from "../src/api/stubs.ts";
import { children, renderHelp, topics, workflow } from "../src/cli-help.ts";
import { MEASURED_DEVICE, type Cost } from "../src/sim/profile.ts";
import { NO_FONTS, type Watches, type WatchResult } from "./watches.ts";

const ROOT = join(import.meta.dir, "..");
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");

interface MeasuredProfile {
  device: string;
  updated: string;
  measuredOn?: { firmware: string; ciq: string; build: string };
  raw: { loops: { name: string; usPerUnit: number }[] };
  costs: Record<string, Cost>;
}
const readProfile = (file: string) => JSON.parse(read(`profiles/${file}`)) as MeasuredProfile;
const profile = readProfile(`${MEASURED_DEVICE}.json`);
const loops = new Map(profile.raw.loops.map((l) => [l.name, l.usPerUnit]));

function loopUs(name: string): number {
  const us = loops.get(name);
  if (us === undefined) throw new Error(`MJ Probe has no loop ${name}`);
  return us;
}

function cost(name: string): Cost {
  const found = profile.costs[name];
  if (!found) throw new Error(`the profile has no cost ${name}`);
  return found;
}

const number = (value: number, digits = 0) => value.toLocaleString("en-US", { maximumFractionDigits: digits });
const table = (head: string[], rows: string[][]) => [head, head.map((_, i) => (i ? "---:" : "---")), ...rows].map((cells) => `| ${cells.join(" | ")} |`).join("\n");
const list = (head: string[], rows: string[][]) => [head, head.map(() => "---"), ...rows].map((cells) => `| ${cells.join(" | ")} |`).join("\n");
const loopTable = (head: string[], rows: [string, ...(string | null)[]][]) =>
  table(head, rows.map(([label, ...names]) => [label, ...names.map((name) => (name ? number(loopUs(name)) : ""))]));

function gpuTable(): string {
  const rows: [string, string][] = [
    ["Rectangle, clear", "rect"],
    ["Filled circle, ellipse", "curve"],
    ["Filled circle, anti-aliased", "curve.aa"],
    ["Polygon", "polygon"],
    ["Polygon, anti-aliased", "polygon.aa"],
    ["Circle, arc or ellipse outline", "outline"],
    ["Bitmap from a resource", "image.resource"],
    ["Bitmap from a buffer", "image.buffer"],
    ["Palette bitmap from a resource", "image.paletted"],
  ];
  const ns = (key: string) => `${number(cost(`Gpu.${key}`).perPixel! * 1000, 1)} ns`;
  return table(["What the GPU draws", "Per pixel", "Per row", "Draws a list holds"], [
    ...rows.map(([label, key]) => {
      const { perRow, perList = cost("Gpu.image").perList } = cost(`Gpu.${key}`);
      return [label, ns(key), perRow ? `${number(perRow, 1)} µs` : "", number(perList!, 1)];
    }),
    ["Turned bitmap, added", `up to ${ns("image.rotation")}, by the sine of the angle`, "", ""],
    ["Bilinear filter on a scaled or turned bitmap", `${ns("image.bilinear")}, combined with the rest as √(a² + b²)`, "", ""],
  ]);
}

function measuredWatches(): string {
  const rows = readdirSync(join(ROOT, "profiles")).filter((f) => f.endsWith(".json")).sort().flatMap((file) => {
    const { device, updated, measuredOn } = readProfile(file);
    if (!measuredOn) return [];
    return [[`\`${file}\``, file === `${device}.json` ? "current" : "older firmware", measuredOn.firmware, measuredOn.ciq, measuredOn.build, updated.slice(0, 10)]];
  });
  return list(["Profile", "Use", "Firmware", "Connect IQ", "MJ Probe build", "Read on"], rows);
}

const { watches, sdk, checked, minLinkApi } = JSON.parse(read("profiles/watches.json")) as Watches;
const scaled = (JSON.parse(read("profiles/scaling.json")) as { devices: Record<string, unknown> }).devices;
const linkTried = JSON.parse(read("profiles/link-tried.json")) as Record<string, { firmware: string; tried: string }>;

function speeds({ id }: WatchResult): string {
  if (existsSync(join(ROOT, "profiles", `${id}.json`))) return `**Measured**, firmware ${readProfile(`${id}.json`).measuredOn!.firmware}`;
  return id in scaled ? "Estimate, adjusted" : "Estimate";
}

function runs({ newApp, selfTest }: WatchResult): string {
  if (newApp === "ok" && selfTest === "ok") return "Yes";
  if (newApp === "ok" && selfTest.startsWith("no build")) return "Yes, self-test can't be built for it";
  return newApp === NO_FONTS ? "Not checked" : "No";
}

function linkOn({ id, link }: WatchResult): string {
  if (linkTried[id]) return `**Yes, on a real one**, firmware ${linkTried[id].firmware}`;
  if (link === "ok") return "Yes, in mj";
  if (link === NO_FONTS) return "Not checked";
  return link.includes("API Level") ? `No, needs Connect IQ ${minLinkApi}` : "No";
}

const watchTable = () => list(["Watch", "`--device`", "Screen", "Buttons", "App memory", "Connect IQ", "Runs apps", "Speeds", "MJ Link"], watches.map((w) => [
  w.name, `\`${w.id}\``, `${w.width}×${w.height}${w.round ? " round" : ""} ${w.display === "amoled" ? "AMOLED" : w.display === "mip" ? "MIP" : w.display}${w.touch ? ", touch" : ""}`,
  w.buttons.map((b) => (b === "enter" ? "START" : b.toUpperCase())).join(" "), `${w.appKb} KB`, w.ciq, runs(w), speeds(w), linkOn(w),
]));

function watchSummary(): string {
  const count = (answer: string) => watches.filter((w) => runs(w).split(",")[0] === answer).length, broken = count("No");
  return `Checked on ${checked} with SDK ${sdk}: ${watches.length} watches. Apps run on ${count("Yes")}, ${broken ? `don't run on ${broken}, ` : ""}and ${count("Not checked")} weren't checked.`;
}

function steps(paragraph: number): string {
  const lines = topics.script!.details!.split("\n\n")[paragraph]!.split("\n");
  return `\`\`\`text\n${lines.slice(lines.findIndex((l) => l.startsWith("  "))).map((l) => l.slice(2)).join("\n")}\n\`\`\``;
}

function commandUsage(name: string): string {
  const subcommands = children(name).map((path) => path.slice(name.length + 1)).filter((sub) => !sub.includes(" "));
  const lines = topics[name]!.details?.split("\n") ?? [];
  const moreFlags = lines.slice(0, lines.findIndex((line) => !line.startsWith("  ["))).map((line) => line.trim());
  const usage = [topics[name]!.usage.replace("<command>", subcommands.join("|")), ...moreFlags].join(" ");
  return `\`${usage.replaceAll("|", "\\|")}\``;
}

function commandTable(text: string): string {
  const notes = new Map([...text.matchAll(/^\| `mj ([a-z-]+)[^\n]*?` \| (.*) \|$/gm)].map((m) => [m[1]!, m[2]!]));
  const rows = children().filter((name) => name !== "script").map((name) => [commandUsage(name), notes.get(name) ?? topics[name]!.summary]);
  return list(["Command", "Use"], rows);
}

const blocks: Record<string, (old: string) => string> = {
  "command-table": commandTable,
  "steps": () => steps(0),
  "process-steps": () => steps(1),
  "debug-steps": () => steps(2),
  "stubs": () => list(["API", "In mj", "What happens"], Object.entries(STUBBED_APIS).sort(([a], [b]) => a.localeCompare(b)).map(([api, { mode, note }]) => [`\`${api.replace("Toybox.", "")}\``, mode === "stub" ? "stub" : "approximate", note])),
  "measured-watches": measuredWatches,
  "watch-table": watchTable,
  "watch-summary": watchSummary,
  "measured-on": () => {
    const { firmware, ciq, build } = profile.measuredOn!;
    return `**Measured on:** fenix 9 Pro 51 mm (\`${profile.device}\`), firmware ${firmware}, Connect IQ ${ciq}, MJ Probe build ${build}, read on ${profile.updated.slice(0, 10)}.`;
  },
  "bytecode-costs": () => table(["Bytecode, without the loop", "µs"], ([["Simple", "op.simple"], ["Array access", "op.array"], ["Field access", "op.field"], ["String concatenation, added", "op.strConcat"]] as const).map(([label, key]) => [label, number(cost(key).us, 1)])),
  "call-costs": () => loopTable(["Call", "Cost"], [
    ["`x = x + 1`", "bc.localAdd"],
    ["A function", "bc.callBc"],
    ["A function in a module", "bc.callModule"],
    ["`drawPoint`", "Dc.drawPoint"],
    ["`fillRectangle` 1×1", "Dc.rect.w1h1"],
    ["`fillRectangle` 128×32", "Dc.rect.w128h32"],
    ["`fillRectangle` 466×466", "Dc.rect.w466h466"],
    ["`clear`, whole screen", "Dc.clear"],
  ]),
  "row-costs": () => loopTable(["Shape", "Cost"], [
    ["`fillRectangle` 466×1", "Dc.rect.w466h1"],
    ["`fillRectangle` 1×466", "Dc.rect.w1h466"],
    ["`fillRectangle` 32×466", "Dc.rect.w32h466"],
    ["`fillRectangle` 128×466", "Dc.rect.w128h466"],
    ["`fillRectangle` 466×128", "Dc.rect.w466h128"],
    ["`fillEllipse` 8×200 (tall)", "Dc.ellipse.fill.a8b200"],
    ["`fillEllipse` 200×8 (wide)", "Dc.ellipse.fill.a200b8"],
    ["Horizontal line, 8 px", "Dc.line.h8"],
    ["Horizontal line, 440 px", "Dc.line.h440"],
    ["Vertical line, 440 px", "Dc.line.v440"],
    ["Diagonal line, 440 px", "Dc.line.d440"],
  ]),
  "outline-costs": () => loopTable(["Shape", "Outline", "Fill"], [
    ["Full-screen rectangle", "Dc.rect.draw.w466h466", "Dc.rect.w466h466"],
    ["Circle, r100", "Dc.circle.draw.r100", "Dc.circle.fill.r100"],
    ["Circle, r230", "Dc.circle.draw.r230", "Dc.circle.fill.r230"],
    ["Arc, r230, full circle", "Dc.arc.r230span359", null],
    ["Arc, r32, 45°", "Dc.arc.r32span45", null],
    ["Line, 200 px, pen 1", "Dc.line.d200", null],
    ["Line, 200 px, pen 3", "Dc.line.d200pen3", null],
    ["Line, 200 px, pen 8", "Dc.line.d200pen8", null],
  ]),
  "aa-costs": () => loopTable(["Shape", "Plain", "Anti-aliased"], [
    ["4-corner polygon, r230", "Dc.fillPolygon.v4big", "Dc.fillPolygon.v4bigAA"],
    ["Diagonal line, 440 px", "Dc.line.d440", "Dc.line.d440aa"],
    ["Filled circle, r80", "Dc.aa.circle.r80.off", "Dc.aa.circle.r80.on"],
  ]),
  "buffer-costs": () => loopTable(["Draw", "Into a buffer, colour set", "Into a buffer, no colour set", "On screen"], [
    ["Quad 96×40", "Buf.colour.orangeOnClear.poly.w96h40", "Buf.colour.none.poly.w96h40", "Dc.colour.orangeOnClear.poly.w96h40"],
    ["Rectangle 32×32", "Buf.colour.orangeOnClear.rect.w32h32", "Buf.colour.none.rect.w32h32", "Dc.rect.w32h32"],
    ["Diagonal line, 200 px", "Buf.colour.orangeOnClear.line.d200", "Buf.colour.none.line.d200", "Dc.colour.orangeOnClear.line.d200"],
    ["Circle, r100", "Buf.circle.fill.r100", null, "Dc.circle.fill.r100"],
  ]),
  "buffer-size-costs": () => loopTable(["Call on a buffer's Dc", "32×32", "96×96", "233×233"], [
    ["`setColor`", "Buf.setColor.dst32", "Buf.setColor.dst96", "Buf.setColor.dst233"],
    ["`clear`", "Buf.clear.dst32", "Buf.clear.dst96", "Buf.clear.dst233"],
  ]),
  "image-costs": () => loopTable(["Image drawn to the screen", "Cost"], [
    ["`drawBitmap`, 64×64 buffer", "Dc.drawBitmap.buf64"],
    ["`drawBitmap`, 32×32 resource", "Dc.drawBitmap.res32"],
    ["`drawBitmap2`, slice of a buffer", "Dc.drawBitmap2.slice"],
    ["`drawBitmap2`, 8 px slice of a 256×104 resource", "Dc.drawBitmap2.atlasW8"],
    ["`drawBitmap2`, 256 px slice of the same", "Dc.drawBitmap2.atlasW256"],
    ["`drawBitmap2`, turned resource", "Dc.drawBitmap2.resRot"],
    ["`drawScaledBitmap`, 32×32 resource to 16×16", "Dc.drawScaledBitmap.w16h16"],
    ["`drawScaledBitmap`, 32×32 resource to 466×466", "Dc.drawScaledBitmap.w466h466"],
    ["`drawScaledBitmap`, 1×64 buffer to 466×466", "Dc.gradient.scaled1x64"],
  ]),
  "gpu-costs": gpuTable,
  "text-costs": () => table(["Text, without the loop", "Per call", "Per character", "Per space", "Per character the font lacks", "Per further line"], [
    ["System `FONT_SMALL`", number(cost("Dc.drawText").us), number(cost("Dc.drawText").perChar!), number(cost("Dc.drawText").perSpace!), "", ""],
    ["Custom font, 8 or 16 px glyphs", number(cost("Dc.drawText.custom").us), number(cost("Dc.drawText.custom").perChar!), "", number(cost("Dc.drawText.custom").perMissingChar!), number(cost("Dc.drawText.custom.line").us)],
  ]),
  "digit-costs": () => loopTable(["Number font", "1 digit", "6 digits"], ["MILD", "MEDIUM", "HOT", "THAI_HOT"].map((font) => [`\`FONT_NUMBER_${font}\``, `Dc.drawText.num.${font}.1`, `Dc.drawText.num.${font}.6`])),
};

const FILLED = ["WATCH-PERF.md", "docs/commands.md", "docs/debugging.md", "docs/not-done.md", "docs/scripting.md", "docs/watches.md", "profiles/README.md"];
const MARKED = /(<!-- generated by `bun tools\/docs\.ts`: ([a-z-]+) -->\n)([\s\S]*?)(\n<!-- end generated -->)/g;
const unused = new Set(Object.keys(blocks));

function fill(file: string): string {
  return read(file).replace(MARKED, (_, open: string, name: string, old: string, close: string) => {
    const block = blocks[name];
    if (!block) throw new Error(`${file}: tools/docs.ts has no block ${name}`);
    unused.delete(name);
    return open + block(old) + close;
  });
}

const header = "Generated by `bun tools/docs.ts` from `src/cli-help.ts`.";
const start = "\n\n```sh\n" + workflow.join("\n") + "\n```\n";
const reference = Object.keys(topics).map((path) => `## ${path}\n\n\`\`\`text\n${renderHelp(path)}\n\`\`\`\n`);
const index = children().map((path) => `- \`mj help ${path}\`  ${topics[path]!.summary}`);

export const pages: Record<string, string> = {
  "docs/cli-reference.md": `# mj command reference\n\n${header}${start}\n${reference.join("\n")}`,
  "skills/monkeyjump/commands.md": `# mj command index\n\n${header}${start}\n${index.join("\n")}\n\nUse \`mj help all\` for the full reference.\n`,
  ...Object.fromEntries(FILLED.map((file) => [file, fill(file)])),
};
if (unused.size) throw new Error(`no page has a place for ${[...unused].join(", ")}`);

if (import.meta.main) {
  for (const [file, text] of Object.entries(pages)) await Bun.write(join(ROOT, file), text);
}
