import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { decode as decodeJPEG } from "jpeg-js";
import { decodePNG } from "../gfx/canvas.ts";

interface PictureRule {
  name: string;
  maxKB: number;
  limitFrom: "Garmin's form" | "developers' posts";
  most?: number;
  size?: readonly [width: number, height: number];
}

export const PICTURE_RULES: readonly PictureRule[] = [
  { name: "screenshot", maxKB: 150, limitFrom: "Garmin's form", most: 5 },
  { name: "icon", maxKB: 300, limitFrom: "developers' posts", size: [500, 500] },
  { name: "hero", maxKB: 2000, limitFrom: "developers' posts", size: [1440, 720] },
];

const PICTURE_FILE = /\.(?:png|jpe?g|gif|webp|avif|bmp|tiff?|heic|svg)$/i;

function pixelSize(file: string): readonly [number, number] {
  const bytes = readFileSync(file), ext = extname(file).toLowerCase();
  if (ext === ".gif") {
    if (!/^GIF8[79]a/.test(bytes.toString("latin1", 0, 6))) throw new Error("not a GIF");
    return [bytes.readUInt16LE(6), bytes.readUInt16LE(8)];
  }
  const { width, height } = ext === ".png" ? (({ w, h }) => ({ width: w, height: h }))(decodePNG(bytes)) : decodeJPEG(bytes, { useTArray: true });
  return [width, height];
}

export function checkPictures(dir: string): { pictures: string[]; warnings: string[] } {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(`--pictures takes a folder (${dir} isn't one)`);
  const pictures = readdirSync(dir).filter((f) => PICTURE_FILE.test(f)).sort();
  if (!pictures.length) throw new Error(`${dir} has no pictures`);
  const errors: string[] = [], warnings: string[] = [];
  for (const picture of pictures) {
    const rule = PICTURE_RULES.find((r) => picture.toLowerCase().startsWith(r.name));
    if (!rule) { errors.push(`${picture}: start its name with ${PICTURE_RULES.map((r) => r.name).join(", ")}, so mj knows which limits it has`); continue; }
    if (!/\.(?:png|jpe?g|gif)$/i.test(picture)) { errors.push(`${picture}: save it as a JPG, GIF or PNG`); continue; }
    const file = join(dir, picture), bytes = statSync(file).size;
    if (bytes >= rule.maxKB * 1000) {
      const problem = `${picture} is ${Math.ceil(bytes / 1000)} KB, and Garmin's store wants ${rule.name} pictures under ${rule.maxKB} KB`;
      if (rule.limitFrom === "Garmin's form") errors.push(`${problem}: save it as a JPG at a lower quality`);
      else warnings.push(`${problem}, developers say`);
    }
    try {
      const [w, h] = pixelSize(file);
      if (rule.size && (w !== rule.size[0] || h !== rule.size[1])) errors.push(`${picture} is ${w}x${h}, and Garmin asks for ${rule.size.join("x")}`);
    } catch (e) {
      errors.push(`${picture} can't be opened: ${e instanceof Error ? e.message : e}`);
    }
  }
  for (const { name, most } of PICTURE_RULES) {
    const count = pictures.filter((p) => p.toLowerCase().startsWith(name)).length;
    if (most && count > most) errors.push(`${count} ${name}s, and Garmin's store takes ${most}: move the others to another folder`);
  }
  if (errors.length) throw new Error(`Garmin's store won't take these pictures:\n${errors.map((e) => `  ${e}`).join("\n")}`);
  return { pictures, warnings };
}
