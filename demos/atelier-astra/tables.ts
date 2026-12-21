import { readFileSync, writeFileSync, readdirSync, unlinkSync } from "node:fs";
import { decodePNG, encodePNG } from "../../src/gfx/canvas";
import { sprites } from "./sprites";

import { court, cells, extent, grid, nearest, innerRadius, tapWidth, previewWidth } from "./court";
import { waterBands, arc, cameras, path, read, view, cache } from "./render";
import { indexXml, palettes, stamp } from "./palettes";

type Table = ReturnType<typeof view>;
const root = import.meta.dir;
const art = root + "/resources/drawables/";
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
function branch(key: string, from: number, to: number, leaf: (i: number) => string, indent = "    "): string {
  if (to - from === 1) return indent + "return " + leaf(from) + ";\n";
  const mid = Math.floor((from + to) / 2);
  return (
    indent +
    "if (" +
    key +
    " < " +
    mid +
    ") {\n" +
    branch(key, from, mid, leaf, indent + "    ") +
    indent +
    "}\n" +
    branch(key, mid, to, leaf, indent)
  );
}
export function emit(count: number, steps: number, strip: number, tables: Table[]) {
  const xml: string[] = [],
    code: string[] = [
      "import Toybox.Lang;",
      "const STOPS = " + count + ";",
      "const ARC = " + steps + ";",
      "const EXTENT = " + extent + ";",
      "const GRID = " + grid + ";",
      "const INNER_RADIUS = " + innerRadius.toFixed(1) + "f;",
      "const TAP_WIDTH = " + tapWidth + ";",
      "const PREVIEW_WIDTH = " + previewWidth + ";",
      "const ROWS = " + strip + ";",
    ];
  const used = new Set<string>();
  function image(name: string, kind = "preview") {
    const options =
      kind === "preview"
        ? 'automaticPalette="true" dithering="none"'
        : kind === "detail"
          ? 'automaticPalette="false"'
          : kind === "glow"
            ? 'automaticPalette="false" packingFormat="png"'
            : 'dithering="none"';
    const palette = kind === "ray" ? indexXml(127) : kind === "light" ? indexXml(255) : kind === "sprite" ? indexXml(255, true) : "";
    xml.push(
      '    <bitmap id="' +
        name +
        '" filename="' +
        name +
        '.png" ' +
        options +
        (palette ? ">" + palette + "</bitmap>" : "/>"),
    );
    used.add(name + ".png");
    return "Rez.Drawables." + name;
  }
  const assets = sprites();
  for (const [name, [w, h, px]] of assets) writeFileSync(art + name + ".png", encodePNG(w, h, px, true));
  const frame = decodePNG(readFileSync(cache + "base0.png"));
  const icon = Uint32Array.from(range(65 * 65), (i) =>
    frame.get(155 + Math.floor((i % 65) * 2.4), (99 + Math.floor(i / 65) * 2.4) | 0),
  );
  writeFileSync(art + "LauncherIcon.png", encodePNG(65, 65, icon, false));
  image("LauncherIcon");
  const cast = ["Ember", "Aurora", "Rose", "Shade"].map((name) => image(name, "glow"));
  image("Droplet", "glow");
  image("Prism", "glow");
  for (let i = 0; i < 24; i++) cast.push(image("Scout" + i, "sprite"));
  code.push("const CAST_SIZE = " + cast.length + ";");
  code.push("function costume(i as Number) as ResourceId {\n" + branch("i", 0, cast.length, (i) => cast[i]!) + "}");
  function fn(name: string, args: string, body: string, type = "Number") {
    code.push("(:extendedCode)\nfunction " + name + "(" + args + ") as Array<" + type + "> {\n" + body + "}");
  }
  fn(
    "pictures",
    "key as Number",
    branch("key", 0, tables.length, (i) => {
      const ids = [image("View" + i)];
      if (i % steps === 0) {
        for (let y = 0; y < 466; y += strip) ids.push(image("Detail" + i + "Row" + y, "detail"));
        for (let y = 0; y < 466; y += strip) ids.push(image("Light" + i + "Row" + y, "light"));
        for (const row of range(6)) ids.push(image("Ray" + i + "Row" + row, "ray"));
        for (const row of range(8)) ids.push(image("Seal" + i + "Row" + row, "preview"));
      }
      return "[" + ids.join(", ") + "]";
    }),
    "ResourceId",
  );
  const stops = tables.length / steps;
  fn("rayPalette", "stop as Number, frame as Number", branch("stop", 0, stops, (i) => "ray" + i + "(frame)"));
  for (const stop of range(stops)) {
    const frames = read<number[][]>("rays" + stop * steps);
    fn("ray" + stop, "frame as Number", branch("frame", 0, frames.length, (i) =>
      "[-1, " + frames[i]!.map((c, k) => c | stamp(k + 1)).join(", ") + "]"));
  }
  fn(
    "sparks",
    "key as Number",
    branch("key", 0, tables.length, (i) => JSON.stringify(tables[i]!.fx)),
  );
  fn(
    "reflections",
    "stop as Number",
    branch("stop", 0, tables.length / steps, (i) => JSON.stringify(waterBands(i * steps))),
  );
  function lookup(name: string, views: number[][]) {
    code.push(
      "(:extendedCode)\nfunction " +
        name +
        "(key as Number, p as Number) as Number {\n" +
        branch("key", 0, views.length, (i) => name + i + "(p / 16, p % 16)") +
        "}",
    );
    for (const [i, table] of views.entries()) {
      const lines = branch("block", 0, Math.ceil(table.length / 16), (j) => {
        const values = table.slice(j * 16, j * 16 + 16);
        while (values.length < 16) values.push(values.at(-1)!);
        if (new Set(values).size === 1) return String(values[0]);
        return "pick(index, " + values.join(", ") + ")";
      });
      code.push(
        "(:extendedCode)\nfunction " + name + i + "(block as Number, index as Number) as Number {\n" + lines + "}",
      );
    }
  }
  const params = range(16)
    .map((k) => "v" + k + " as Number")
    .join(", ");
  code.push(
    "function pick(index as Number, " + params + ") as Number {\n" + branch("index", 0, 16, (i) => "v" + i) + "}",
  );
  lookup("visibility", tables.map(({ track }) => track.map((v) => v[0]!)));
  lookup("mirror", tables.map(({ track }) => track.map((v) => v[1]!)));
  lookup("shadowClip", tables.map(({ track }) => track.map((v) => v[2]!)));
  if (court.length > 1024) throw new Error("Destination index exceeds ten bits");
  lookup("tapCells", tables.map(({ taps }) => range(taps.length / 3).map((i) =>
    taps[i * 3]! | (taps[i * 3 + 1]! << 10) | (taps[i * 3 + 2]! << 20))));
  lookup("cellAt", [cells]);
  lookup("location", [court.map(([x, y]) => (x * grid + extent) | ((y * grid + extent) << 8))]);
  lookup("sunlight", range(3).map((i) => {
    const shade = read<number[][]>("shade" + i);
    return court.map(([x, y]) => shade[nearest(path, x, y)]!.reduce((s, v, j) => s | (v << (j * 2)), 0));
  }));
  fn("camera", "angle as Number", branch("angle", 0, count, (i) => {
    const { eye, yaw, f, aim } = cameras[i]!;
    const radius = Math.hypot(eye[0], eye[1]);
    const tilt = Math.atan2(eye[2] - aim, radius);
    return "[" + [Math.sin(yaw), Math.cos(yaw), radius, eye[2], Math.sin(tilt), Math.cos(tilt), f, yaw,
      Math.min(1, (1 - Math.sin(tilt)) / 0.3)].map((v) => v.toFixed(8) + "f").join(", ") + "]";
  }), "Float");
  const pairs: number[][] = [];
  for (let i = 0; i < tables.length; i += steps) {
    const { samples, contrast } = read<{ samples: number[][]; contrast: number[] }>("light" + i);
    samples.slice(0, -1).forEach((row, j) => {
      pairs.push(row.map((v, k) => ((contrast[k - 112] ?? 0) << 17) + (v << 9) + (samples[j + 1]![k]! - v + 255)));
    });
  }
  fn(
    "curves",
    "key as Number",
    branch("key", 0, pairs.length, (i) => JSON.stringify(pairs[i])),
  );
  writeFileSync(root + "/source/Palettes.mc", palettes());
  for (const file of readdirSync(art)) {
    if (/^(View|Detail|Scout|Light|Reflection).*\.png$/.test(file) && !used.has(file)) unlinkSync(art + file);
  }
  writeFileSync(root + "/source/Views.mc", code.join("\n\n") + "\n");
  writeFileSync(art + "drawables.xml", ["<drawables>", ...xml, "</drawables>", ""].join("\n"));
}

emit(cameras.length, arc, 39, range(cameras.length * 3).map(view));
