import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BODY, atlasPng, cullCond, emitQuad, fmt, grid, layoutWord, pack, type Atlas, type Cell, type EmitQuad } from "./emit.ts";
import { add, dot, len, loadObj, mul, sub, patchDensity, patchTexels, patches, type ObjModel, type Patch, type Rgba, type V3 } from "./obj.ts";
import { drawOrder, type CameraRange, type Order, type Verdict } from "./order.ts";

export interface ModelDef {
  file: string;
  name: string;
  glowFloor?: number;
  dist?: number;
}

export const MODELS: ModelDef[] = [
  { file: "crystal", name: "Crystal", glowFloor: 14 },
  { file: "barrel", name: "Barrel" },
  { file: "hammer", name: "Hammer" },
  { file: "potion", name: "Potion" },
  { file: "axe", name: "Axe" },
  { file: "well", name: "Well" },
  { file: "house", name: "House" },
];

export const CAMERA: CameraRange = { pitchMin: 0.12, pitchMax: 1.1, distNear: 1.85, distFar: 3.6 };
const DIST_DEFAULT = 3.0;
const FOOT_SHARE = 0.2;
const SHADOW_PER_FOOT = 1.1;
const SHADOW_MIN = 0.22;

export interface ModelOptions {
  maxDensity: number;
  maxCellPx: number;
  cellBytes: number;
}

interface PatchCells {
  patch: Patch;
  m: number;
  n: number;
  cw: number;
  ch: number;
  cells: Cell[];
  avg: number;
}

export interface BakedModel {
  def: ModelDef;
  className: string;
  patches: PatchCells[];
  atlases: Atlas[];
  order: Order;
  verdict: Verdict;
  density: number;
  cellBytes: number;
  floorY: number;
  pedestalR: number;
  shadowR: number;
}

const bytesOf = (cells: Cell[]) => cells.reduce((s, c) => s + c.w * c.h * (c.alpha ? 4 : 2), 0);

function bakePatch(p: Patch, model: ObjModel, density: number, maxCellPx: number, index: number): PatchCells {
  const d = Math.min(density, patchDensity(p, model.texture));
  const rawW = Math.max(1, Math.round(len(p.eu) * d)), rawH = Math.max(1, Math.round(len(p.ev) * d));
  const [m, n] = grid(rawW, rawH, maxCellPx);
  const cw = Math.ceil(rawW / m), ch = Math.ceil(rawH / n);
  const texel = patchTexels(p, model.texture, m * cw, n * ch);
  const cells: Cell[] = [];
  const sum = [0, 0, 0, 0];
  for (let cj = 0; cj < n; cj++) {
    for (let ci = 0; ci < m; ci++) {
      const w = cw + 2, h = ch + 2;
      const px = new Uint32Array(w * h);
      let alpha = false;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const c: Rgba = texel(ci * cw + x - 1, cj * ch + y - 1);
          const a = c[3];
          if (a < 0.996) alpha = true;
          const inside = x > 0 && y > 0 && x < w - 1 && y < h - 1;
          if (inside) for (let k = 0; k < 4; k++) sum[k] = sum[k]! + c[k]!;
          px[y * w + x] = a <= 0 ? 0 : straight(c);
        }
      }
      if (alpha) bleed(px, w, h);
      cells.push({ quad: index, w, h, px, alpha, atlas: -1, x: 0, y: 0 });
    }
  }
  const cov = Math.max(1e-9, sum[3]!);
  const avg = ((Math.round((sum[0]! / cov) * 255) << 16) | (Math.round((sum[1]! / cov) * 255) << 8) | Math.round((sum[2]! / cov) * 255)) >>> 0;
  return { patch: p, m, n, cw, ch, cells, avg };
}

// Bilinear filtering mixes a transparent texel's colour into the edge, so a ring of transparent texels takes its opaque neighbours' colour.
// The resource compiler premultiplies colour as x * alpha >> 7, so the ring needs enough alpha to keep 5 bits of colour; at alpha 0 or 1 it decodes black.
const BLEED_ALPHA = 16;
const BLEED_RING = 2;
function bleed(px: Uint32Array, w: number, h: number) {
  let front = [...px.keys()].filter((i) => px[i]! >>> 24 !== 0);
  const done = new Uint8Array(px.length);
  for (const i of front) done[i] = 1;
  for (let ring = 0; ring < BLEED_RING && front.length; ring++) {
    const next: number[] = [];
    const sums = new Map<number, [number, number, number, number]>();
    for (const i of front) {
      const x = i % w, y = (i - x) / w;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (done[j]) continue;
          const c = px[i]!;
          const sum = sums.get(j) ?? [0, 0, 0, 0];
          sum[0] += (c >> 16) & 255;
          sum[1] += (c >> 8) & 255;
          sum[2] += c & 255;
          sum[3]++;
          sums.set(j, sum);
        }
      }
    }
    for (const [j, [r, g, b, n]] of sums) {
      px[j] = ((BLEED_ALPHA << 24) | (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n)) >>> 0;
      done[j] = 1;
      next.push(j);
    }
    front = next;
  }
}

function straight(c: Rgba): number {
  const a = Math.min(1, c[3]);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round((v / a) * 255)));
  return ((Math.round(a * 255) << 24) | (ch(c[0]) << 16) | (ch(c[1]) << 8) | ch(c[2])) >>> 0;
}

export function bakeModel(def: ModelDef, root: string, opts: ModelOptions): BakedModel {
  const model = loadObj(readFileSync(join(root, "models", `${def.file}.obj`), "utf8"), readFileSync(join(root, "models", `${def.file}.png`)));
  const ps = patches(model);
  let density = opts.maxDensity;
  let baked = ps.map((p, i) => bakePatch(p, model, density, opts.maxCellPx, i));
  for (let bytes = bytesOf(baked.flatMap((b) => b.cells)); bytes > opts.cellBytes; bytes = bytesOf(baked.flatMap((b) => b.cells))) {
    density *= Math.sqrt(opts.cellBytes / bytes) * 0.98;
    baked = ps.map((p, i) => bakePatch(p, model, density, opts.maxCellPx, i));
  }
  const { order, verdict } = drawOrder(ps, CAMERA);
  const all = baked.flatMap((b) => b.cells);
  const atlases = pack(all);
  const verts = model.tris.flatMap((t) => t.p);
  const ys = verts.map((q) => q[1]);
  const floorY = Math.min(...ys);
  const footTop = floorY + (Math.max(...ys) - floorY) * FOOT_SHARE;
  const rxz = Math.max(...verts.map((q) => Math.hypot(q[0], q[2])));
  const rFoot = Math.max(...verts.filter((q) => q[1] <= footTop).map((q) => Math.hypot(q[0], q[2])));
  return {
    def,
    className: `${def.name}Mesh`,
    patches: baked,
    atlases,
    order,
    verdict,
    density,
    cellBytes: bytesOf(all),
    floorY,
    pedestalR: Math.min(1.08, Math.max(0.45, rxz * 1.25)),
    shadowR: Math.max(SHADOW_MIN, rFoot * SHADOW_PER_FOOT),
  };
}

export function writeAtlases(b: BakedModel, drawables: string): string[] {
  return b.atlases.map((atlas, i) => {
    const file = `${b.def.file}-atlas${i}.png`;
    writeFileSync(join(drawables, file), atlasPng(atlas));
    return `    <bitmap id="${b.def.name}Atlas${i}" filename="${file}" automaticPalette="false"/>`;
  });
}

const CAM = ["ax", "ay", "az", "ad", "bx", "by", "bz", "bd", "wx", "wy", "wz", "dist"];
const CAM_ARGS = CAM.join(", ");
const CAM_PARAMS = CAM.map((c) => `${c} as Float`).join(", ");

const snap = (v: V3): V3 => {
  const big = Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2]));
  return v.map((x) => (Math.abs(x) < big * 1e-5 ? 0 : x)) as V3;
};

function emitFaces(b: BakedModel, methods: string[]): string[] {
  const faces: string[] = [];
  const starts: number[] = [];
  let next = 0;
  for (const pc of b.patches) {
    starts.push(next);
    next += pc.cells.length;
  }
  const quads = b.patches.map((pc, i): EmitQuad => {
    const { patch: p, m, n, cw, ch } = pc;
    const eu = mul(p.eu, 1 / (m * cw)), ev = mul(p.ev, 1 / (n * ch));
    return {
      normal: snap(p.normal),
      c00: add(p.p0, add(mul(eu, cw / 2), mul(ev, ch / 2))),
      eu: snap(eu),
      ev: snap(ev),
      m,
      n,
      cw,
      ch,
      cellStart: starts[i]!,
      tol: 4,
      layout: layoutWord(`${b.def.name} patch ${i}`, cw, ch, m, n, 1, starts[i]!),
      avg: pc.avg,
      glow: b.def.glowFloor !== undefined,
      ...(b.def.glowFloor !== undefined ? { glowFloor: b.def.glowFloor } : {}),
    };
  });
  const uses = new Map<number, number>();
  for (const o of b.order.occurrences) uses.set(o.entry, (uses.get(o.entry) ?? 0) + 1);
  const quadOf = (entry: number) => {
    const e = b.order.entries[entry]!;
    return { ...quads[e.patch]!, normal: snap(e.normal) };
  };
  for (const o of b.order.occurrences) {
    const e = b.order.entries[o.entry]!;
    const cull = cullCond(snap(e.normal), e.d, "ex", "ey", "ez");
    const guard = o.guarded ? `(bin & ${o.mask | 0}) != 0 && ` : "";
    const lines = [`        if (${guard}${cull}) {`];
    if (uses.get(o.entry)! > 1) lines.push(`            face${o.entry}(e, dc, bitmaps, xf, full, uSlice, vSlice, tints, ${CAM_ARGS}, lx, lz, mode, outlines, clipW, clipH);`);
    else lines.push(...emitQuad(quadOf(o.entry), "            ", BODY, "clipW, clipH", "e.", true));
    lines.push("        }");
    faces.push(lines.join("\n"));
  }
  methods.push(...[...uses].filter(([, n]) => n > 1).map(([entry]) => [
    `    protected function face${entry}(e as VitrineEngine, dc as Graphics.Dc, bitmaps as Array<Graphics.BufferedBitmap>, xf as Graphics.AffineTransform,`,
    `                  full as Dictionary, uSlice as Dictionary, vSlice as Dictionary, tints as Array<Number>,`,
    `                  ${CAM_PARAMS}, lx as Float, lz as Float, mode as Number, outlines as Boolean, clipW as Float, clipH as Float) as Void {`,
    "        var s;",
    "        var tint;",
    ...emitQuad(quadOf(entry), "        ", BODY, "clipW, clipH", "e.", true),
    "    }",
  ].join("\n")));
  return faces;
}

const DRAW_PARAMS = `e as VitrineEngine, dc as Graphics.Dc, ax as Float, ay as Float, az as Float, ad as Float,
                  bx as Float, by as Float, bz as Float, bd as Float, wx as Float, wy as Float, wz as Float, dist as Float,
                  ex as Float, ey as Float, ez as Float, lx as Float, lz as Float, bin as Number, mode as Number,
                  outlines as Boolean, clipW as Float, clipH as Float`;

const drawFunction = (head: string, faces: string[]) => `    ${head}(${DRAW_PARAMS}) as Void {
        var bitmaps = e.mCells;
        var xf = e.mXf;
        var full = e.mFull;
        var uSlice = e.mUSlice;
        var vSlice = e.mVSlice;
        var tints = e.mTint;
        var s;
        var tint;
${faces.join("\n")}
    }`;

// monkeyc's time grows with about the square of the branches in one function.
const MAX_FACES_PER_FUNCTION = 32;

function partClasses(name: string, faces: string[], methods: string[]): { parts: string; classes: string } {
  const bodies = Array.from({ length: Math.ceil(faces.length / MAX_FACES_PER_FUNCTION) }, (_, i) =>
    faces.slice(i * MAX_FACES_PER_FUNCTION, (i + 1) * MAX_FACES_PER_FUNCTION));
  return {
    parts: bodies.map((_, i) => `new ${name}Part${i}()`).join(", "),
    classes: [
      ...bodies.map((body, i) => `class ${name}Part${i} extends ${name}Faces {\n    function initialize() { ${name}Faces.initialize(); }\n\n${drawFunction("function draw", body)}\n}\n`),
      `class ${name}Faces extends ModelPart {\n    function initialize() { ModelPart.initialize(); }\n${methods.map((m) => `\n${m}\n`).join("")}}\n`,
    ].join("\n"),
  };
}

const RECT_FILL = 0.995;

function flatTriangles(b: BakedModel): string[] {
  return b.patches.flatMap((pc) => {
    const p = pc.patch;
    const uu = dot(p.eu, p.eu), vv = dot(p.ev, p.ev);
    const rows = pc.cells.map(() => "            null,");
    if (p.area >= Math.sqrt(uu * vv) * RECT_FILL) return rows;
    const q = (f: number) => Math.max(0, Math.min(1023, Math.round(f * 1023)));
    const verts = p.tris.flatMap((t) => t.p.map((v) => {
      const d = sub(v, p.p0);
      return q(dot(d, p.eu) / uu) | (q(dot(d, p.ev) / vv) << 10);
    }));
    rows[0] = `            [${verts.join(", ")}],`;
    return rows;
  });
}

export function modelSource(models: BakedModel[]): string {
  const classes = models.map((b) => {
    const methods: string[] = [];
    const faces = emitFaces(b, methods);
    const rows = b.patches.flatMap((pc) => pc.cells).map((c) => `            ${c.atlas}, ${c.x}, ${c.y}, ${c.w}, ${c.h}, ${c.alpha ? 1 : 0},`);
    const ids = b.atlases.map((_, i) => `Rez.Drawables.${b.def.name}Atlas${i}`).join(", ");
    const split = b.order.bins.pitchSplit;
    const { parts, classes: partSource } = partClasses(b.def.name, faces, methods);
    return `class ${b.className} extends ModelMesh {
    function initialize() {
        ModelMesh.initialize("${b.def.name}", ${rows.length}, ${fmt(b.floorY)}, ${fmt(b.pedestalR)}, ${fmt(b.shadowR)}, ${fmt(b.def.dist ?? DIST_DEFAULT)}, ${b.order.bins.yaw}, ${fmt(split ?? 99)});
    }

    function cells() as Array<Number> {
        return [
${rows.join("\n")}
        ] as Array<Number>;
    }

    function atlases() as Array<ResourceId> {
        return [${ids}] as Array<ResourceId>;
    }

    function polys() as Array<Array<Number>?> {
        return [
${flatTriangles(b).join("\n")}
        ] as Array<Array<Number>?>;
    }

    function parts() as Array<ModelPart> {
        return [${parts}] as Array<ModelPart>;
    }
}

${partSource}`;
  });
  return `import Toybox.Graphics;
import Toybox.Lang;

// Generated by demos/vitrine/bake.ts from models/*.obj. Rebake rather than edit.
const MODEL_COUNT = ${models.length + 1};
const PITCH_MIN = ${fmt(CAMERA.pitchMin)};
const PITCH_MAX = ${fmt(CAMERA.pitchMax)};
const DIST_NEAR = ${fmt(CAMERA.distNear)};
const DIST_FAR = ${fmt(CAMERA.distFar)};

function modelMesh(index as Number) as ModelMesh {
${models.map((b, i) => `    ${i === 0 ? "if" : "} else if"} (index == ${i + 1}) {\n        return new ${b.className}();`).join("\n")}
    }
    return new ${models[models.length - 1]!.className}();
}

${classes.join("\n")}`;
}
