# /// script
# dependencies = ["numpy", "scipy", "scikit-image", "openexr", "pillow", "torch"]
# ///
"""Writes the watch app's resources from the tile library, the colour layers and the sprites.

uv run demos/tilewind/art/bake.py
"""
import json
import math
import shutil
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

import codec as C
import palette as P
import tiles as T

APP = C.OUT.parents[1] / "demos" / "tilewind"
RES = APP / "resources"
PER_CHUNK = 8
SHEET_COLUMNS = 4
SIDE = C.VIEW // C.BLOCK
FONT_COLUMNS = 200
SPRITES = [f"run{k}" for k in range(8)] + ["idle0", "idle1", "jump0", "jump1", "left0", "left1", "level0", "level1", "right0", "right1"] + [f"star{k}" for k in range(6)]
SPRITE_COLUMNS = 8
# The longest run of code points that are one plain letter each.
LETTERS = range(0x4E00, 0xA000)


saver = ThreadPoolExecutor(16)


def save(image, path):
    saver.submit(image.save, path, optimize=True)


def fresh(name, res=RES):
    folder = res / name
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    return folder


def index_colour(i):
    return (i >> 5) * 32, ((i >> 2) & 7) * 32, (i & 3) * 64


def tagged(colours):
    """RGB565 drops the low bits of a colour, so they can hold the entry's number and keep every entry different."""
    k = np.arange(256)
    r, g, b = np.rint(colours).astype(int).T
    colour = (r << 16) | (g << 8) | b
    return ((colour & 0xF8FCF8) | ((k & 0xE0) << 11) | ((k & 0x18) << 5) | (k & 7)).tolist()


def packed(c):
    r, g, b = np.rint(np.clip(c, 0, 255)).astype(int)
    return int(r << 16 | g << 8 | b)


def bake_font(library, res=RES):
    folder = fresh("fonts", res)
    count, high, wide = library.shape
    rows = -(-count // FONT_COLUMNS)
    sheet = np.zeros((rows * FONT_COLUMNS, high, wide), np.uint8)
    sheet[:count] = library * 85
    sheet = sheet.reshape(rows, FONT_COLUMNS, high, wide).swapaxes(1, 2).reshape(rows * high, FONT_COLUMNS * wide)
    save(Image.fromarray(sheet).convert("RGB"), folder / "tiles.png")
    lines = [f'info face="Tiles" size={high} bold=0 italic=0 charset="" unicode=1 stretchH=100 smooth=0 aa=1 padding=0,0,0,0 spacing=0,0 outline=0',
             f"common lineHeight={high} base={high} scaleW={FONT_COLUMNS * wide} scaleH={rows * high} pages=1 packed=0 alphaChnl=0 redChnl=4 greenChnl=4 blueChnl=4",
             'page id=0 file="tiles.png"', f"chars count={count}"]
    lines += [f"char id={LETTERS[n]} x={n % FONT_COLUMNS * wide} y={n // FONT_COLUMNS * high} width={wide} height={high} xoffset=0 yoffset=0 xadvance={wide} page=0 chnl=15"
              for n in range(count)]
    (folder / "tiles.fnt").write_text("\n".join(lines) + "\n")
    (folder / "fonts.xml").write_text('<fonts>\n    <font id="Tiles" filename="tiles.fnt" antialias="true"/>\n</fonts>\n')


def trim(row, start, blank):
    """The column where a row's first tile with any ink goes, as a letter, then its tiles up to the last with ink."""
    inked = np.flatnonzero(row != blank)
    if len(inked) == 0:
        return ""
    return chr(ord("A") + int(start + inked[0])) + "".join(chr(LETTERS[n]) for n in row[inked[0]:inked[-1] + 1])


SWATCHES = '<palette disableTransparency="true">' + "".join("<color>%02x%02x%02x</color>" % index_colour(i) for i in range(256)) + "</palette>"


def bake_pictures(base, where, motion, blank):
    folder = fresh("pictures")
    count = len(base)
    shown = T.seen(T.WIDE, T.HIGH, C.VIEW)
    widths = shown.sum(1)
    starts = (shown.shape[1] - widths) // 2
    chunks = -(-count // PER_CHUNK)
    colours = np.array([index_colour(i) for i in range(256)], np.uint8)
    drawables, books = [], []
    glyphs = 0
    for c in range(chunks):
        mine = range(c * PER_CHUNK, min(count, (c + 1) * PER_CHUNK))
        sheet = np.zeros((PER_CHUNK // SHEET_COLUMNS * SIDE, SHEET_COLUMNS * SIDE), np.uint8)
        texts, facts = [], []
        for k, i in enumerate(mine):
            y, x = k // SHEET_COLUMNS * SIDE, k % SHEET_COLUMNS * SIDE
            sheet[y:y + SIDE, x:x + SIDE] = base[i]
            texts.append([trim(where[i][e - w:e], start, blank) for w, e, start in zip(widths, np.cumsum(widths), starts)])
            glyphs += sum(max(len(r) - 1, 0) for r in texts[-1])
            m = motion[i]
            zoom, dx, dy = m["motion"]
            facts.append([round(v) for v in (zoom * 4096, dx * 16, dy * 16, m["foot"][0] * 2, m["foot"][1] * 2, m["foot"][2])] + [v for s in m["stars"] for v in s])
        save(Image.fromarray(colours[sheet]), folder / f"p{c:03d}.png")
        (folder / f"p{c:03d}.json").write_text(json.dumps([texts, facts], ensure_ascii=False, separators=(",", ":")))
        drawables.append(f'    <bitmap id="P{c:03d}" filename="p{c:03d}.png" dithering="none">{SWATCHES}</bitmap>')
        books.append(f'    <jsonData id="T{c:03d}" filename="p{c:03d}.json"/>')
    (folder / "pictures.xml").write_text("<resources>\n<drawables>\n" + "\n".join(drawables) + "\n</drawables>\n<jsonDataResources>\n" + "\n".join(books) + "\n</jsonDataResources>\n</resources>\n")
    return chunks, glyphs / count


def bake_hours():
    folder = fresh("hours")
    tables, ink, light = [], [], []
    for h in range(P.HOURS):
        t = h / P.HOURS
        tables.append(tagged(P.table(t)))
        ink.append(packed(P.ink_colour(t)))
        strength, sun, ambient, *_ = P.sky_state(t)
        lit = P.srgb(P.linear(sun) * strength * 0.62 + P.linear(ambient) * 0.75)
        light.append(packed(np.clip(lit / max(lit.max(), 0.82), 0, 1) * 255 if strength > 0.4 else (0.35 + 0.65 * lit / lit.max()) * 0.82 * 255))
    (folder / "hours.json").write_text(json.dumps(dict(tables=tables, ink=ink, light=light), separators=(",", ":")))
    (folder / "hours.xml").write_text('<jsonDataResources>\n    <jsonData id="Hours" filename="hours.json"/>\n</jsonDataResources>\n')


def bake_sprites():
    folder = fresh("sprites")
    cells = [np.asarray(Image.open(C.OUT / "sprites" / f"{n}.png")).astype(float) for n in SPRITES]
    size = cells[0].shape[0]
    rows = -(-len(cells) // SPRITE_COLUMNS)
    sheet = np.zeros((rows * size, SPRITE_COLUMNS * size, 4), np.uint8)
    for k, cell in enumerate(cells):
        solid = cell[..., 3] > 110
        around = solid.copy()
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            around |= np.roll(solid, step, axis)
        rgb = np.rint(cell[..., :3] / 255 * 9 + (C.threshold((size, size))[..., None] - 0.5) * 0.6) / 9 * 255
        out = np.zeros((size, size, 4), np.uint8)
        out[solid, :3] = np.clip(rgb[solid], 0, 255)
        out[around & ~solid, :3] = (28, 24, 44)
        out[around, 3] = 255
        y, x = k // SPRITE_COLUMNS * size, k % SPRITE_COLUMNS * size
        sheet[y:y + size, x:x + size] = out
    Image.fromarray(sheet).save(folder / "sprites.png", optimize=True)
    (folder / "sprites.xml").write_text('<drawables>\n    <bitmap id="Sprites" filename="sprites.png" dithering="none"/>\n    <bitmap id="LauncherIcon" filename="icon.png"/>\n</drawables>\n')
    return sheet


def bake_icon(sheet, base, ink, motion):
    i = next(e["first"] for e in C.LEVEL["edges"] if e["a"] == "meadow" and e["b"] == "village") + 44
    picture = Image.fromarray(C.show(base[i], ink[i])).convert("RGBA")
    x, y, _ = motion[i]["foot"]
    pip = Image.fromarray(sheet[64:128, 128:192])
    picture.alpha_composite(pip, (round(x) - 32, round(y) - 72))
    crop = picture.crop((45, 45, 195, 195)).resize((240, 240), 3)
    yy, xx = np.mgrid[0:240, 0:240]
    crop.putalpha(Image.fromarray(((np.hypot(xx - 119.5, yy - 119.5) < 118) * 255).astype(np.uint8)))
    crop.resize((60, 60), 1).save(RES / "sprites" / "icon.png", optimize=True)


def cycles():
    """Runs of palette entries that turn: where each starts and how long it is."""
    return [[P.INDEX["water", 0, 0], P.WATER_PHASES], [P.INDEX["water", 1, 0], P.WATER_PHASES], [P.INDEX["fall", 0], P.FALL_PHASES], [P.INDEX["pad", 0], P.PAD_PHASES]]


def bake_code(chunks):
    level = C.LEVEL
    names = list(level["nodes"])
    turn = lambda degrees: round(degrees / C.W.YAW_STEP) % C.W.YAWS
    stars = C.SPOTS
    edges = level["edges"]
    rows = []
    for n, e in enumerate(edges):
        back = next((k for k, o in enumerate(edges) if (o["a"], o["b"]) == (e["b"], e["a"]) and not e["fly"] and not o["fly"]), -1)
        rows.append([names.index(e["a"]), names.index(e["b"]), turn(e["leave"]), turn(e["arrive"]), e["first"], e["count"], int(e["fly"]), back])
    spots = [[s["edge"], s["at"], -1 if s["back"] is None else s["back"], int(s["high"]), round(s["side"] * 100)] for s in stars]
    fields = lambda kind, names: "\n".join(f"const {kind}_{n} = {k};" for k, n in enumerate(names))
    mc = lambda v: json.dumps(v).replace("], [", "],\n    [")
    refs = lambda kind, letter: ",\n    ".join(", ".join(f"Rez.{kind}.{letter}{c:03d}" for c in range(a, min(a + 8, chunks))) for a in range(0, chunks, 8))
    (APP / "source" / "Baked.mc").write_text(f"""// Written by art/bake.py.
import Toybox.Lang;

const VIEW_SIDE = {C.VIEW};
const COLOUR_SIDE = {SIDE};
const TILE_WIDE = {T.WIDE};
const TILE_HIGH = {T.HIGH};
const PER_CHUNK = {PER_CHUNK};
const SHEET_COLUMNS = {SHEET_COLUMNS};
const SPRITE_COLUMNS = {SPRITE_COLUMNS};
const YAWS = {C.W.YAWS};
const HOURS = {P.HOURS};
const NODE_NAMES = {json.dumps([n.upper() for n in names])};
{fields("EDGE", ("FROM", "TO", "LEAVE", "ARRIVE", "FIRST", "COUNT", "FLIES", "BACK"))}
const EDGES = [
    {mc(rows)[1:-1]}
] as Array<Array<Number>>;
{fields("STAR", ("EDGE", "AT", "BACK_EDGE", "HIGH", "LANE"))}
const LANE_UNITS = 100.0;
const STARS = [
    {mc(spots)[1:-1]}
] as Array<Array<Number>>;
const PALETTE_CYCLES = {json.dumps(cycles())} as Array<Array<Number>>;

function pictureSheets() as Array<ResourceId> {{
    return [
    {refs("Drawables", "P")}
    ] as Array<ResourceId>;
}}

function pictureBooks() as Array<ResourceId> {{
    return [
    {refs("JsonData", "T")}
    ] as Array<ResourceId>;
}}
""")


if __name__ == "__main__":
    layers = np.load(C.OUT / "layers.npz")
    tiles = np.load(C.OUT / "tiles.npz")
    motion = json.loads((C.OUT / "motion.json").read_text())
    (APP / "source").mkdir(exist_ok=True)
    library = tiles["library"]
    bake_font(library)
    chunks, glyphs = bake_pictures(layers["base"], tiles["where"], motion, int(np.flatnonzero(library.sum((1, 2)) == 0)[0]))
    bake_hours()
    bake_icon(bake_sprites(), layers["base"], layers["ink"], motion)
    bake_code(chunks)
    saver.shutdown()
    print(chunks, "chunks,", len(library), "tiles,", round(glyphs), "glyphs a picture,", len(C.SPOTS), "stars")
