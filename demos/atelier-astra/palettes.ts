import { lights, read } from "./render";
import { unit, type Vec } from "./model";

const { round } = Math;
const colors = read<Vec[]>("canonical");
const rgb = ([r, g, b]: Vec) => (r << 16) | (g << 8) | b;
export const stamp = (i: number) => ((i >> 5) << 16) | (((i >> 3) & 3) << 8) | (i & 7);
const hex = (n: number) => n.toString(16).padStart(6, "0");
export const indexXml = (n: number, includeBlack = false) =>
  '<palette disableTransparency="true">' +
  colors
    .slice(includeBlack ? 0 : 1, n + 1)
    .map((c) => "<color>" + hex(rgb(c)) + "</color>")
    .join("") +
  "</palette>";
const array = (values: number[]) => "[" + values.join(", ") + "]";

export function palettes() {
  type Swatch = [material: number, r: number, g: number, b: number, nx: number, ny: number, nz: number, ao: number];
  const sheets = read<{ colors: Swatch[]; groups: number[]; directions: Vec[] }[]>("normals");
  const mounts = read<Vec[]>("mounts");

  const code = [
    "import Toybox.Graphics;",
    "import Toybox.Lang;",
    "const CANONICAL = [Graphics.COLOR_TRANSPARENT, " +
      colors
        .slice(1)
        .map((c) => "0x" + hex(rgb(c)))
        .join(", ") +
      "] as Array<Number>;",
    "const SUN_X = " + array(lights.map((v) => round(v[0] * 1024))) + ";",
    "const SUN_Y = " + array(lights.map((v) => round(v[1] * 1024))) + ";",
    "const LAMP = " +
      array(mounts.slice(0, 32).map((v) => unit(v).reduce((n, x, i) => n + (round(x * 63 + 64) << (i * 8)), 0))) +
      ";",
    "const FLAME = " +
      array(
        mounts.map(([x, y, z], i) => {
          const a = ([9, 39, 72][i >> 5]! * Math.PI) / 180;
          return round(32 + (x * 64) / 2.1) + (round(32 - ((y * Math.sin(a) + z * Math.cos(a)) * 64) / 2.1) << 8);
        }),
      ) +
      ";",
    "function livePalette() as Array<Number> {",
    "    return [Graphics.COLOR_TRANSPARENT, " +
      colors
        .slice(1)
        .map((_, k) => {
          const i = k + 1;
          return "0x" + hex(stamp(i));
        })
        .join(", ") +
      "] as Array<Number>;",
    "}",
  ];
  const moods = [
    [256, 249, 236],
    [170, 218, 256],
    [256, 164, 183],
  ] as Vec[];
  const sheens: Vec[] = [
    [-34, 6, 30],
    [-17, 3, 15],
    [0, 0, 0],
    [17, -3, -15],
    [34, -6, -30],
  ];
  const tints = moods.flatMap((mood) =>
    sheens.map((shift) =>
      array(
        colors.map((_, v) => {
          const highlight = Math.max(0, v - 196) / 59;
          const c = mood.map((m, j) => Math.min(255, Math.max(0, ((v * m) >> 8) + round(shift[j]! * highlight))));
          return rgb(c as Vec) & 0xf8fcf8;
        }),
      ),
    ),
  );
  const sine = colors.map((_, i) => round(256 * Math.sin((i * Math.PI) / 128)));
  const crests = [76, 96].map((depth) => array(sine.map((s) => round(depth * (1 - ((s + 256) / 512) ** 1.6)))));
  code.push(
    "const SINE = " + array(sine) + ";",
    "const CRESTS = [" + crests.join(",\n") + "] as Array<Array<Number>>;",
    "const TINTS = [" + tints.join(",\n") + "] as Array<Array<Number>>;",
    "(:extendedCode)",
    "function shadeLand(p as Array<Number>, table as Array<Number>, mix as Number, tint as Array<Number>) as Void {",
    "    var q;",
  );
  for (let i = 0; i < 112; i++) {
    code.push(
      "    q = table[" + i + "];",
      "    p[" + (i + 1) + "] = tint[(q >> 9) + ((((q & 511) - 255) * mix) >> 8)] | " + stamp(i + 1) + ";",
    );
  }
  code.push(
    "}",
    "(:extendedCode)",
    "function shadeWater(p as Array<Number>, table as Array<Number>, mix as Number, tint as Array<Number>, wave as Number, crest as Array<Number>) as Void {",
    "    var q;",
  );
  for (let i = 0; i < 13; i++) code.push(`    var w${i} = crest[(wave + ${round((i * 256) / 13)}) & 255];`);
  code.push("    var sun, amplitude;");
  for (let band = 0; band < 11; band++) {
    code.push(
      `    q = table[${112 + band}];`,
      "    sun = ((q >> 9) & 255) + ((((q & 511) - 255) * mix) >> 8);",
      "    amplitude = (sun * (q >> 17)) >> 8;",
    );
    for (let i = 0; i < 13; i++) {
      const slot = 113 + band * 13 + i;
      code.push(`    p[${slot}] = tint[sun - ((amplitude * w${i}) >> 8)] | ${stamp(slot)};`);
    }
  }
  code.push("}");
  code.push("const CROP = " + array(read<number[]>("crops")) + ";");
  const params =
    "p as Array<Number>, x as Number, y as Number, z as Number, u as Number, v as Number, w as Number, exposure as Number, tint as Number";
  const args = "p, x, y, z, u, v, w, exposure, tint";
  code.push("(:extendedCode)", "function shadeCloth(page as Number, " + params + ") as Void {");
  sheets.forEach((_, page) => code.push("    if (page == " + page + ") { cloth" + page + "(" + args + "); return; }"));
  code.push("}");
  for (const [page, sheet] of sheets.entries()) {
    const rad = ([9, 39, 72][page >> 3]! * Math.PI) / 180;
    code.push(
      "(:extendedCode)",
      "function cloth" + page + "(" + params + ") as Void {",
      "    var sun, lamp, light, bounce;",
    );
    sheet.directions.forEach((dir, g) => {
      const [a, b, c] = dir.map((x) => round(x * 256));
      const dot = (u: string, v: string, w: string) =>
        "(" + a + " * " + u + " + " + b + " * " + v + " + " + c + " * " + w + ")";
      const slots = sheet.colors.map((_, i) => i).filter((i) => sheet.groups[i] === g);
      if (!slots.length) return;
      code.push(
        "    sun = " + dot("x", "y", "z") + " >> 8;",
        "    lamp = " + dot("u", "v", "w") + " >> 10;",
        "    light = exposure + (sun > 0 ? sun : 0);",
        "    bounce = tint + (lamp > 0 ? (lamp << 16) + ((lamp >> 1) << 8) : 0);",
      );
      for (const k of slots) {
        const [mat, r, g, b, , ny, nz, ao] = sheet.colors[k]!;
        const color: Vec = [r, g, b];
        const i = k + 1;
        if (mat === 6 || mat === 7) {
          const peak = rgb(color.map((x) => round(x * 255)) as Vec);
          code.push("    p[" + i + "] = 0x" + hex((peak & 0xf8fcf8) | stamp(i)) + ";");
          continue;
        }
        const rim = (1 - Math.max(0, nz * Math.sin(rad) - ny * Math.cos(rad))) ** 3;
        const gain = color.map((x) => (x > 0.35 ? 1 : 0)) as Vec;
        const base = color.map((x, j) =>
          Math.min([225, 232, 229][j]! - gain[j]! * 52, round(x * (199 + ao * 31) + rim * [4, 14, 23][j]!)),
        ) as Vec;
        const intensity = rgb(gain);
        code.push(
          "    p[" +
            i +
            "] = ((0x" +
            hex(rgb(base)) +
            " + bounce" +
            (intensity ? " + light * 0x" + hex(intensity) : "") +
            ") & 0xf8fcf8) | " +
            stamp(i) +
            ";",
        );
      }
    });
    code.push("}");
  }
  code.push("(:extendedCode)", "function dimReflection(colors as Array<Number>, dim as Array<Number>) as Void {");
  const slots = Math.max(...sheets.map((sheet) => sheet.colors.length));
  for (let i = 1; i <= slots; i++)
    code.push("    dim[" + i + "] = ((colors[" + i + "] >> 1) & 0x787c78) | " + stamp(i) + ";");
  return code.concat("}", "").join("\n");
}
