import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Turns the pictures in art/ into the watch's resources, and draws the road and its notes. Needs ImageMagick.
const ROOT = import.meta.dir, OUT = join(ROOT, "resources/drawables");
const SIZE = 466;
const TEAL = "#35E0C8", AMBER = "#FFB02E", CORAL = "#FF4B5C", BONE = "#F4E8CF";
const CAST = ["drummer", "bassist", "organist", "singer", "quartz"];
const HEIGHT: Record<string, number> = { drummer: 104, bassist: 128, organist: 116, singer: 112, quartz: 132 };

function magick(...args: string[]): string {
  const r = Bun.spawnSync(["magick", ...args]);
  if (r.exitCode !== 0) throw new Error(`magick ${args.join(" ")}\n${r.stderr}`);
  return r.stdout.toString();
}
const art = (name: string) => join(ROOT, "art", `${name}.webp`);
const out = (name: string) => join(OUT, `${name}.png`);
const svg = (name: string, w: number, h: number, body: string) => {
  const file = join(OUT, `${name}.svg`);
  writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
  magick("-background", "none", file, `PNG32:${out(name)}`);
  rmSync(file);
};

const y = (s: number) => 92 + 253 * s, x = (offset: number, s: number) => 233 + offset * s;
const NEAR = 1.48, FAR = 0.34;
const strip = (a: number, b: number, fill: string) =>
  `<polygon fill="${fill}" points="${x(a, FAR)},${y(FAR)} ${x(b, FAR)},${y(FAR)} ${x(b, NEAR)},${y(NEAR)} ${x(a, NEAR)},${y(NEAR)}"/>`;
const road = () => `
  <defs>
    <linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10201f"/><stop offset=".5" stop-color="#0a1112"/><stop offset="1" stop-color="#000"/></linearGradient>
    <linearGradient id="e" x1="0" y1="${y(FAR)}" x2="0" y2="${y(NEAR)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${AMBER}"/><stop offset=".55" stop-color="${CORAL}"/><stop offset="1" stop-color="#400d14"/></linearGradient>
    <linearGradient id="s" x1="0" y1="${y(FAR)}" x2="0" y2="${y(NEAR)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#7c8f88"/><stop offset=".6" stop-color="#4b5a57"/><stop offset="1" stop-color="#0a0f0f"/></linearGradient>
  </defs>
  ${strip(-129, 129, "url(#r)")}
  ${[-86, 0, 86].map((c) => strip(c - 1.6, c + 1.6, "url(#s)")).join("")}
  ${strip(-134, -128, "url(#e)")}${strip(128, 134, "url(#e)")}
  ${[[-86, TEAL], [0, BONE], [86, CORAL]].map(([c, colour]) => `
    <ellipse cx="${233 + Number(c)}" cy="345" rx="38" ry="20" fill="#000" stroke="#000" stroke-width="9"/>
    <ellipse cx="${233 + Number(c)}" cy="345" rx="36" ry="18.5" fill="#0c1413" stroke="${colour}" stroke-width="4.5"/>
    <ellipse cx="${233 + Number(c)}" cy="345" rx="22" ry="10.5" fill="none" stroke="${colour}" stroke-width="1.5" opacity=".5"/>`).join("")}`;

const gem = (colour: string, dark: string) => `
  <ellipse cx="38" cy="27" rx="36" ry="17" fill="#000"/>
  <ellipse cx="38" cy="25" rx="34" ry="16" fill="${dark}"/>
  <ellipse cx="38" cy="20" rx="33" ry="15.5" fill="${colour}"/>
  <ellipse cx="38" cy="18" rx="20" ry="8.5" fill="#000" opacity=".85"/>
  <ellipse cx="38" cy="16.5" rx="17" ry="7" fill="#fff"/>`;

mkdirSync(OUT, { recursive: true });
const items: string[] = [];
const item = (id: string, file: string, packing: string) => items.push(`    <bitmap id="${id}" filename="${file}.png" ${packing}/>`);
const PHOTO = `automaticPalette="true"`, SPRITE = `automaticPalette="false"`;

for (const [id, name] of [["Title", "title"], ["PanelShop", "panel_shop"], ["PanelVan", "panel_van"], ["PanelGoodbye", "panel_goodbye"], ["PanelDawn", "panel_dawn"]] as const) {
  // A shade under the caption, so its words read whatever the picture has there.
  svg("shade", SIZE, SIZE, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset=".56" stop-color="#000" stop-opacity="0"/><stop offset=".7" stop-color="#000" stop-opacity=".88"/><stop offset="1" stop-color="#000"/></linearGradient></defs><rect width="466" height="466" fill="url(#g)"/>`);
  magick(art(name), "-resize", `${SIZE}x${SIZE}!`, ...(name === "title" ? [] : [out("shade"), "-composite"]), "-alpha", "off", out(name));
  item(id, name, PHOTO);
}
svg("road", SIZE, SIZE, road());
svg("dusk", SIZE, SIZE, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".34" stop-color="#000" stop-opacity=".45"/><stop offset=".5" stop-color="#000" stop-opacity=".85"/><stop offset=".7" stop-color="#000"/></linearGradient></defs><rect width="466" height="466" fill="url(#g)"/>`);
for (let i = 1; i <= 5; i++) {
  magick(art(`stage_${i}`), "-resize", `${SIZE}x${SIZE}!`, out("dusk"), "-composite", out("road"), "-composite", "-alpha", "off", out(`stage_${i}`));
  item(`Stage${i}`, `stage_${i}`, PHOTO);
}
for (const f of ["shade", "road", "dusk"]) rmSync(out(f));

const Cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
// Magenta is keyed by hue, so its shadowy edge pixels go too, and what is left loses its pink rim.
const KEY = ["-alpha", "set", "-channel", "A", "-fx", "1-min(1,max(0,(min(u.r,u.b)-u.g-0.18)*3.2))", "-channel", "RB", "-fx", "u-max(0,min(u.r,u.b)-u.g-0.08)", "+channel"];
// A thin pale line around the black ink keeps a small figure readable on a dark stage.
const GLOW = ["-bordercolor", "none", "-border", "2", "(", "+clone", "-channel", "A", "-morphology", "Dilate", "Disk:1.3", "+channel", "-fill", BONE, "-colorize", "100", ")", "+swap", "-background", "none", "-compose", "over", "-composite"];
for (const who of CAST) {
  const keyed = ["a", "b"].map((pose) => { const f = out(`key_${pose}`); magick(art(`${who}_${pose}`), "-resize", "700x700", ...KEY, `PNG32:${f}`); return f; });
  // Both poses are cut to one box, so the figure stays put between them.
  const box = magick(...keyed, "-background", "none", "-layers", "merge", "-format", "%@", "info:").trim();
  keyed.forEach((f, i) => {
    const pose = "ab"[i]!, name = `${who}_${pose}`;
    magick(f, "-crop", box, "+repage", "-resize", `x${HEIGHT[who]! - 4}`, ...GLOW, `PNG32:${out(name)}`);
    item(Cap(who) + pose.toUpperCase(), name, SPRITE);
    rmSync(f);
  });
  magick(art(`face_${who}`), "-resize", "600x600", ...KEY, "-trim", "+repage", "-resize", "250x232", "-background", "black", "-alpha", "remove", "-alpha", "off", out(`face_${who}`));
  item(`Face${Cap(who)}`, `face_${who}`, PHOTO);
}

for (const [id, colour, dark] of [["Teal", TEAL, "#0f6e61"], ["Bone", BONE, "#8d7f5f"], ["Coral", CORAL, "#8a1626"]] as const) {
  svg(`gem_${id.toLowerCase()}`, 76, 45, gem(colour, dark));
  item(`Gem${id}`, `gem_${id.toLowerCase()}`, SPRITE);
}
svg("gem_strum", 252, 30, `<rect x="0" y="4" width="252" height="26" rx="13" fill="#000"/><rect x="3" y="7" width="246" height="20" rx="10" fill="#8f5200"/><rect x="3" y="3" width="246" height="19" rx="9.5" fill="${AMBER}"/><rect x="16" y="7" width="220" height="5" rx="2.5" fill="#fff" opacity=".9"/>`);
item("GemStrum", "gem_strum", SPRITE);
svg("crystal", 64, 62, `<polygon points="32,1 60,22 50,58 14,58 4,22" fill="#000"/><polygon points="32,5 56,23 32,55" fill="${CORAL}"/><polygon points="32,5 8,23 32,55" fill="#ff98a3"/><polygon points="8,23 17,55 32,55" fill="#b81f33"/><polygon points="56,23 47,55 32,55" fill="#7c0f1e"/><polygon points="32,9 52,24 44,52 20,52 12,24" fill="#000"/><path d="M15 15 L49 47 M49 15 L15 47" stroke="#000" stroke-width="12"/><path d="M15 15 L49 47 M49 15 L15 47" stroke="#fff" stroke-width="7"/>`);
item("Crystal", "crystal", SPRITE);
svg("burst", 64, 64, `<defs><radialGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#fff0b8"/><stop offset=".6" stop-color="${AMBER}" stop-opacity=".85"/><stop offset="1" stop-color="${CORAL}" stop-opacity="0"/></radialGradient></defs><polygon points="${Array.from({ length: 20 }, (_, i) => { const r = i % 2 ? 14 : 32, a = (i * Math.PI) / 10; return `${32 + r * Math.sin(a)},${32 - r * Math.cos(a)}`; }).join(" ")}" fill="url(#g)"/><circle cx="32" cy="32" r="17" fill="url(#g)"/>`);
item("Burst", "burst", SPRITE);
const beam = (id: string, colour: string) => {
  svg(`beam_${id.toLowerCase()}`, 120, 178, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colour}" stop-opacity=".62"/><stop offset="1" stop-color="${colour}" stop-opacity=".16"/></linearGradient><filter id="f"><feGaussianBlur stdDeviation="5"/></filter></defs><rect width="120" height="178" fill="#000"/><polygon points="52,-12 68,-12 106,176 14,176" fill="url(#g)" filter="url(#f)"/>`);
  item(`Beam${id}`, `beam_${id.toLowerCase()}`, SPRITE);
};
beam("Teal", TEAL); beam("Coral", CORAL);
for (const [id, left, width, side, colour] of [["Left", 116, 94, -86, TEAL], ["Middle", 194, 78, 0, BONE], ["Right", 257, 94, 86, CORAL]] as const) {
  svg(`lane_${id.toLowerCase()}`, width, 170, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colour}" stop-opacity="0"/><stop offset="1" stop-color="${colour}" stop-opacity=".6"/></linearGradient></defs><rect width="${width}" height="170" fill="#000"/><polygon transform="translate(${-left} -178)" points="${x(side - 36, FAR)},178 ${x(side + 36, FAR)},178 ${x(side + 36, 1)},348 ${x(side - 36, 1)},348" fill="url(#g)"/>`);
  item(`Lane${id}`, `lane_${id.toLowerCase()}`, SPRITE);
}
magick(art("icon"), "-resize", "65x65!", "-alpha", "off", out("icon"));
items.push(`    <bitmap id="LauncherIcon" filename="icon.png"/>`);
writeFileSync(join(OUT, "drawables.xml"), `<drawables>\n${items.join("\n")}\n</drawables>\n`);
console.log(`${items.length} pictures`);
