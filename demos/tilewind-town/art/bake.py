# /// script
# dependencies = ["numpy", "scipy", "scikit-image", "openexr", "pillow", "torch"]
# ///
"""Finds the square's tile library and writes the watch app's resources.

uv run demos/tilewind-town/art/bake.py
"""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image

import panorama as N
import plan as T

# Both folders have a bake.py, so Tilewind's is loaded by its path.
import importlib.util

spec = importlib.util.spec_from_file_location("tilewind_bake", Path(__file__).resolve().parents[2] / "tilewind" / "art" / "bake.py")
B = importlib.util.module_from_spec(spec)
spec.loader.exec_module(B)

APP = Path(__file__).resolve().parents[1]
RES = APP / "resources"
NEAR_UNITS = 250


def cut(ink):
    """Tiles of every panorama, from left to right and down."""
    n = T.TILE
    many, tall, wide = ink.shape
    tiles = ink.reshape(many, tall // n, n, wide // n, n)
    return tiles.swapaxes(2, 3).reshape(-1, n, n)


def bake_spots(spots, base, where, near, sights):
    folder = B.fresh("spots", RES)
    colours = np.array([B.index_colour(i) for i in range(256)], np.uint8)
    drawables, books = [], []
    for k, spot in enumerate(spots):
        B.save(Image.fromarray(colours[base[k]]), folder / f"s{k:03d}.png")
        rows = ["".join(chr(B.LETTERS[n]) for n in row) for row in where[k]]
        bits = sum(1 << n for n, seen in enumerate(sights[k]) if seen)
        book = [rows, np.rint(near[k] * NEAR_UNITS).astype(int).ravel().tolist(), [round(min(r, 9.9) * 10) for r in spot["reach"]], bits]
        (folder / f"s{k:03d}.json").write_text(json.dumps(book, ensure_ascii=False, separators=(",", ":")))
        drawables.append(f'    <bitmap id="S{k:03d}" filename="s{k:03d}.png" dithering="none">{B.SWATCHES}</bitmap>')
        books.append(f'    <jsonData id="B{k:03d}" filename="s{k:03d}.json"/>')
    (folder / "spots.xml").write_text("<resources>\n<drawables>\n" + "\n".join(drawables) + "\n</drawables>\n<jsonDataResources>\n" + "\n".join(books) + "\n</jsonDataResources>\n</resources>\n")


def bake_props():
    folder = B.fresh("props", RES)
    (folder / "props.xml").write_text('<drawables>\n    <bitmap id="LanternPost" filename="post.png" dithering="none"/>\n    <bitmap id="LanternGlass" filename="glass.png" dithering="none"/>\n    <bitmap id="TownIcon" filename="icon.png"/>\n</drawables>\n')
    sizes = {}
    for name in ("post", "glass"):
        picture = np.asarray(Image.open(T.OUT / f"{name}.png")).copy()
        picture[..., 3] = np.where(picture[..., 3] > 110, 255, 0)
        picture[picture[..., 3] == 0] = 0
        Image.fromarray(picture).save(folder / f"{name}.png", optimize=True)
        sizes[name] = picture.shape
    return sizes


def bake_icon(spots, base, ink):
    k = min(range(len(spots)), key=lambda k: math.hypot(spots[k]["x"] - T.CENTRE[0] + 1.2, spots[k]["y"] - T.CENTRE[1] + 7.4))
    picture = np.roll(N.C.show(base[k], ink[k]), 120, axis=1)[4:244, 0:240]
    yy, xx = np.mgrid[0:240, 0:240]
    icon = Image.fromarray(picture).convert("RGBA")
    icon.putalpha(Image.fromarray(((np.hypot(xx - 119.5, yy - 119.5) < 118) * 255).astype(np.uint8)))
    icon.resize((60, 60), 1).save(RES / "props" / "icon.png", optimize=True)


def bake_code(spots, sizes):
    rows = sorted({s["j"] for s in spots})
    west = min(s["i"] for s in spots)
    at = {(s["i"], s["j"]): k for k, s in enumerate(spots)}
    lattice = [[at.get((i, j), -1) for i in range(west, max(s["i"] for s in spots) + 1)] for j in range(rows[0], rows[-1] + 1)]
    mc = lambda v: json.dumps(v).replace("], [", "],\n    [")
    refs = lambda kind, letter: ",\n    ".join(", ".join(f"Rez.{kind}.{letter}{k:03d}" for k in range(a, min(a + 8, len(spots)))) for a in range(0, len(spots), 8))
    points = lambda v: mc([[float(a), float(b)] for a, b in v])
    (APP / "source" / "Baked.mc").write_text(f"""// Written by art/bake.py.
import Toybox.Lang;

const AROUND = {T.AROUND};
const FOCAL = {T.FOCAL:.4f};
const ABOVE = {T.ABOVE};
const TALL = {T.TALL};
const EYE = {T.EYE};
const BLOCK = {T.BLOCK};
const TILE_SIDE = {T.TILE};
const AROUND_TILES = {T.AROUND // T.TILE};
const WARP_WIDE = {T.WARP_WIDE};
const WARP_1 = {T.WARP_ROWS[1]};
const WARP_2 = {T.WARP_ROWS[2]};
const NEAR_UNITS = {NEAR_UNITS}.0;
const REACH_WAYS = {T.REACH_WAYS};
const REACH_UNITS = 10.0;
const SPRITE_COLUMNS = {B.SPRITE_COLUMNS};
const HOURS = {B.P.HOURS};
const GLASS_ENTRY = {B.P.INDEX["glow", "lamp"]};
const POST_WIDE = {sizes["post"][1]};
const POST_TALL = {sizes["post"][0]};
const PALETTE_CYCLES = {json.dumps(B.cycles())} as Array<Array<Number>>;
const SPACING = {T.SPACING};
const WEST_COLUMN = {west};
const SOUTH_ROW = {rows[0]};
const LATTICE_WIDE = {len(lattice[0])};
const LATTICE = [
    {mc(lattice)[1:-1]}
] as Array<Array<Number>>;
const LANTERNS = {points(T.LANTERNS)} as Array<Array<Float>>;
const STARS = {points(T.STARS)} as Array<Array<Float>>;
const ROUTE = {points(T.ROUTE)} as Array<Array<Float>>;
const START_X = {T.START[0]};
const START_Y = {T.START[1]};

function spotSheets() as Array<ResourceId> {{
    return [
    {refs("Drawables", "S")}
    ] as Array<ResourceId>;
}}

function spotBooks() as Array<ResourceId> {{
    return [
    {refs("JsonData", "B")}
    ] as Array<ResourceId>;
}}
""")


if __name__ == "__main__":
    layers = np.load(T.OUT / "layers.npz")
    spots = json.loads((T.OUT / "town.json").read_text())["spots"]
    tiles = cut(layers["ink"])
    library, where = B.T.learn(tiles, T.TILES)
    off = np.abs(library[where].astype(float) - tiles).mean() / 3
    (APP / "source").mkdir(exist_ok=True)
    B.bake_font(library, RES)
    where = where.reshape(len(spots), T.TALL // T.TILE, T.AROUND // T.TILE)
    bake_spots(spots, layers["base"], where, layers["near"], layers["sights"])
    bake_code(spots, bake_props())
    bake_icon(spots, layers["base"], layers["ink"])
    B.saver.shutdown()
    print(len(spots), "spots,", len(tiles), "tiles from", len(library), f"off by {off:.3f},")
