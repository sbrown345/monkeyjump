# /// script
# dependencies = ["numpy", "pillow", "scipy", "scikit-learn"]
# ///
"""Turns the Blender G-buffers and the generated sprite sheets into watch art.

uv run demos/flashpoint/art/bake.py [set ...]     sets: level skyline sky glow hero soldier trooper drone boss props smoke boom gibs shadow letters

Every lit pixel is stored as one palette index. The index names an entry in a
codebook of (night colour, reflected fire colour, surface normal), so the watch
relights a whole bitmap by handing setPalette a list computed for one light
direction. ../README.md has the format.
"""
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage
from sklearn.cluster import MiniBatchKMeans

DEMO = Path(__file__).resolve().parent.parent
RAW = DEMO.parent.parent / "out" / "flashpoint-raw"
PREVIEW = RAW / "preview"
DRAWABLES = DEMO / "resources" / "drawables"
BOOKS = DEMO / "resources" / "books"

FIRE = np.array([1.0, 0.60, 0.22])
MOON = np.array([-0.45, -0.62, 0.64])

# Palette entries carry their index in the bits RGB565 drops, so no two
# entries of a lit palette are ever the same colour.
CODE = np.array([((i & 0xE0) << 11) | ((i & 0x18) << 5) | (i & 7) for i in range(256)])
INDEX_COLOURS = np.array([((i >> 5) * 32, ((i >> 2) & 7) * 32, (i & 3) * 64) for i in range(256)], np.uint8)


def normal_set():
    out = [(0.0, 0.0, 1.0)]
    for count, tilt, phase in ((7, 32, 0.0), (12, 58, 0.26), (12, 84, 0.0)):
        for i in range(count):
            a = phase + i / count * math.tau
            t = math.radians(tilt)
            out.append((math.cos(a) * math.sin(t), math.sin(a) * math.sin(t), math.cos(t)))
    return np.array(out)


NORMALS = normal_set()

# Light directions the watch can pick: 0 is in front of the surface, 1 to 8 go
# clockwise from the right in steps of 45 degrees (screen y points down).
LIGHTS = [np.array([0, -0.15, 1.0])]
for step in range(8):
    angle = step * math.tau / 8
    LIGHTS.append(np.array([math.cos(angle), math.sin(angle), 0.42]))
LIGHTS = np.array([v / np.linalg.norm(v) for v in LIGHTS])


def shade_table():
    """How much of a light from each direction each normal catches, 0 to 255."""
    lit = np.clip((LIGHTS @ NORMALS.T + 0.08) / 1.08, 0, 1)
    return (255 * lit ** 1.15).round().astype(int)


def to_srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)


def fit_book(night, fire, normal, colours=255, normal_weight=0.34, fire_weight=0.5, seed=3):
    """night and fire are display colours 0..1, all (n, 3). Returns indices 1.. and the book."""
    features = np.concatenate([night, fire * fire_weight, normal * normal_weight], axis=1).astype(np.float32)
    rng = np.random.default_rng(seed)
    sample = features[rng.choice(len(features), min(len(features), 160_000), replace=False)]
    km = MiniBatchKMeans(colours, n_init=2, batch_size=8192, max_iter=60, random_state=seed).fit(sample)
    index = np.concatenate([km.predict(features[i:i + 400_000]) for i in range(0, len(features), 400_000)])
    centre = km.cluster_centers_
    book_night, book_fire = np.clip(centre[:, :3], 0, 1), np.clip(centre[:, 3:6] / fire_weight, 0, 1)
    n = centre[:, 6:9]
    n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    order = np.argsort(book_night @ [0.3, 0.59, 0.11])
    rank = np.argsort(order)
    return rank[index] + 1, pack_book(book_night[order], book_fire[order], n[order])


def pack_book(night, fire, normal):
    base = (night * 255).round().astype(int)
    # A fully lit entry is base + fire, which must fit in a byte per channel: the watch adds without clamping.
    room = np.array([248, 252, 248]) - (base & [0xF8, 0xFC, 0xF8])
    glow = np.minimum((fire * 255).round().astype(int), np.maximum(room, 0))
    which = np.argmax(normal @ NORMALS.T, axis=1)
    a = ((base[:, 0] & 0xF8) << 16) | ((base[:, 1] & 0xFC) << 8) | (base[:, 2] & 0xF8)
    r = (which << 24) | (glow[:, 0] << 16) | (glow[:, 1] << 8) | glow[:, 2]
    return {"night": [-1] + [int(v) for v in a], "fire": [0] + [int(v) for v in r]}


def light(book, direction, level):
    """The palette Light.mc computes, for the previews."""
    shade = shade_table()[direction]
    out = np.zeros((256, 4), np.uint8)
    for k, (a, r) in enumerate(zip(book["night"], book["fire"])):
        if k == 0:
            continue
        s = shade[r >> 24] * level >> 8
        c = a + (((r & 0xFF00FF) * s >> 8) & 0xFF00FF) + (((r & 0xFF00) * s >> 8) & 0xFF00)
        out[k] = ((c >> 16) & 0xF8, (c >> 8) & 0xFC, c & 0xF8, 255)
    return out


def save_book(name, book):
    (BOOKS / f"{name}.json").write_text(json.dumps(book, separators=(",", ":")))


class Sheet:
    """Packs index bitmaps onto shelves in one resource, which decodes once at load."""

    def __init__(self, name, width=1024):
        self.name, self.width, self.items = name, width, []

    def add(self, pixels, ox=0, oy=0):
        self.items.append((pixels, ox, oy))
        return len(self.items) - 1

    def save(self):
        x = y = shelf = 0
        spots = [None] * len(self.items)
        for i in sorted(range(len(self.items)), key=lambda i: -self.items[i][0].shape[0]):
            h, w = self.items[i][0].shape
            if x + w > self.width:
                x, y, shelf = 0, y + shelf, 0
            spots[i] = (x, y)
            x, shelf = x + w, max(shelf, h)
        used = max(s[0] + it[0].shape[1] for s, it in zip(spots, self.items))
        sheet = np.zeros((y + shelf, used), np.uint8)
        table = []
        for (px, py), (pixels, ox, oy) in zip(spots, self.items):
            h, w = pixels.shape
            sheet[py:py + h, px:px + w] = pixels
            table.append([px, py, w, h, ox, oy])
        Image.fromarray(INDEX_COLOURS[sheet]).save(DRAWABLES / f"{self.name}.png")
        return table, sheet


def trim(pixels):
    ys, xs = np.nonzero(pixels)
    if not len(ys):
        return None
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return pixels[y0:y1, x0:x1], int(x0), int(y0)


BAYER = np.array([[0]])
for _ in range(3):
    BAYER = np.block([[4 * BAYER, 4 * BAYER + 2], [4 * BAYER + 3, 4 * BAYER + 1]])
BAYER = (BAYER + 0.5) / 64


def shrink(a):
    h, w = a.shape[0] // 2, a.shape[1] // 2
    return a[:h * 2, :w * 2].reshape(h, 2, w, 2, *a.shape[2:]).mean(axis=(1, 3))


def scenery(name, exposure, fire_gain):
    raw = np.load(RAW / f"{name}.npz")
    beauty = np.minimum(raw["beauty"] * exposure, 1.6)
    beauty = shrink(beauty)
    beauty = beauty * (1 + beauty / 2.2) / (1 + beauty)
    alpha = shrink(raw["alpha"])
    normal = shrink(raw["normal"])
    normal /= np.maximum(np.linalg.norm(normal, axis=-1, keepdims=True), 1e-6)
    night = to_srgb(beauty / np.maximum(alpha, 0.35)[..., None])
    night = np.clip(night + 0.45 * (night - ndimage.gaussian_filter(night, (1.1, 1.1, 0))), 0, 1)
    albedo = to_srgb(shrink(raw["albedo"]))
    glows = shrink(raw["emit"]).max(axis=-1) > 0.4
    fire = np.clip((albedo * 0.95 + 0.05) * FIRE * fire_gain, 0, 1)
    fire[glows] = 0
    return night, fire, normal, alpha > 0.5


CELL_W, CELL_H, ROWS = 128, 152, 3
FADE_X, FADE_Y = 32, 24
# The two codebooks meet inside the first foundry portal.
LEVEL_SPLIT = 12


def bake_level():
    night, fire, normal, solid = scenery("level", 1.45, 1.15)
    height, width = solid.shape
    columns = width // CELL_W
    index = np.zeros((height, width), np.uint8)
    books = []
    for part, (x0, x1) in enumerate(((0, LEVEL_SPLIT * CELL_W), (LEVEL_SPLIT * CELL_W, width))):
        area = np.zeros_like(solid)
        area[:, x0:x1] = solid[:, x0:x1]
        ids, book = fit_book(night[area], fire[area], normal[area], seed=3 + part)
        index[area] = ids
        books.append((x0, x1, area, book))

    sheets, cells, tables = [], [-1] * (columns * ROWS), []
    chunks = []
    for part in range(2):
        x0, x1, area, book = books[part]
        save_book(f"level{part}", book)
        sheet = Sheet(f"Level{part}")
        for row in range(ROWS):
            for col in range(x0 // CELL_W, x1 // CELL_W):
                left, top = max(col * CELL_W - FADE_X // 2, 0), max(row * CELL_H - FADE_Y // 2, 0)
                right = min((col + 1) * CELL_W + FADE_X // 2, width)
                bottom = height if row == ROWS - 1 else (row + 1) * CELL_H + FADE_Y // 2
                # Each half of the level holds indices into its own book, so the seam between them is a hard edge.
                left, right = max(left, x0), min(right, x1)
                pixels = index[top:bottom, left:right].copy()
                yy, xx = np.mgrid[top:bottom, left:right]
                threshold = BAYER[yy % 8, xx % 8]
                if left > x0:
                    pixels[(xx - left + 0.5) / FADE_X < threshold] = 0
                if top:
                    pixels[(yy - top + 0.5) / FADE_Y < threshold] = 0
                cut = trim(pixels)
                if cut is None:
                    continue
                pixels, dx, dy = cut
                sheet.add(pixels, left + dx, top + dy)
                cells[row * columns + col] = len(chunks)
                chunks.append((part, len(sheet.items) - 1))
        table, _ = sheet.save()
        tables.append(table)
    covered = [bool(solid[:300, max(0, c * CELL_W):(c + 1) * CELL_W].all()) for c in range(columns)]

    ground = [(0, 0), (17, 0), (19.5, 0.75), (29.5, 0.75), (32, 0), (72, 0)]
    xs, zs = zip(*ground)
    heights = np.interp((np.arange(width // 16 + 1) * 16) / 48, xs, zs) * 48 * math.cos(math.radians(14))

    preview = Image.new("RGB", (width // 2, height * 2))
    for y, (direction, level) in enumerate(((0, 0), (5, 256), (2, 256), (0, 256))):
        rgb = np.zeros((height, width, 3), np.uint8)
        for x0, x1, area, book in books:
            rgb[:, x0:x1] = light(book, direction, level)[index[:, x0:x1]][..., :3]
        preview.paste(Image.fromarray(rgb).resize((width // 2, height // 2), Image.LANCZOS), (0, y * height // 2))
    save_preview("level", preview)
    # Level0's chunks come first in the list, so one number names a chunk.
    return {"chunks": tables[0] + tables[1], "firstOfSecond": len(tables[0]), "cells": cells, "columns": columns,
            "covered": covered, "ground": [round(v) for v in heights], "width": width}


SKYLINE_ROWS = 205


def bake_skyline():
    night, fire, normal, solid = scenery("skyline", 2.0, 0.55)
    # Everything under the horizon is behind the quay.
    night, fire, normal, solid = (a[:SKYLINE_ROWS] for a in (night, fire, normal, solid))
    haze = np.linspace(0, 1, night.shape[0])[:, None, None] ** 2 * 0.55
    night = night * (1 - haze) + np.array([0.13, 0.16, 0.30]) * haze
    ids, book = fit_book(night[solid], fire[solid], normal[solid], seed=9)
    index = np.zeros(solid.shape, np.uint8)
    index[solid] = ids
    save_book("skyline", book)
    sheet = Sheet("Skyline")
    for x in range(0, index.shape[1], 200):
        pixels, dx, dy = trim(index[:, x:x + 200])
        sheet.add(pixels, x + dx, dy)
    table, _ = sheet.save()
    out = Image.new("RGB", (index.shape[1], index.shape[0] * 2))
    for y, level in enumerate((0, 256)):
        out.paste(Image.fromarray(light(book, 0, level)[index][..., :3]), (0, y * index.shape[0]))
    save_preview("skyline", out)
    return {"chunks": table, "height": index.shape[0]}


def noise(shape, scale, seed, octaves=5):
    rng = np.random.default_rng(seed)
    out = np.zeros(shape)
    for o in range(octaves):
        cells = (max(2, int(shape[0] / scale[0] * 2 ** o)) + 3, max(2, int(shape[1] / scale[1] * 2 ** o)) + 3)
        grid = rng.random(cells)
        big = ndimage.zoom(grid, ((shape[0] + 8) / (cells[0] - 2), (shape[1] + 8) / (cells[1] - 2)), order=3)
        out += big[:shape[0], :shape[1]] * 0.55 ** o
    return (out - out.min()) / (out.max() - out.min())


def bake_sky():
    w, h = 560, 312
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    t = (yy / h)[..., None]
    stops = np.array([[5, 8, 24], [13, 20, 52], [38, 42, 88], [92, 62, 96], [150, 84, 78]]) / 255
    pos = t[..., 0] * (len(stops) - 1)
    lo = np.clip(pos.astype(int), 0, len(stops) - 2)
    f = (pos - lo)[..., None]
    sky = stops[lo] * (1 - f) + stops[lo + 1] * f
    rng = np.random.default_rng(5)
    for _ in range(170):
        x, y, b = rng.integers(w), int(rng.random() ** 1.6 * 230), rng.random()
        sky[y, x] = np.maximum(sky[y, x], np.array([0.8, 0.88, 1.0]) * (0.25 + 0.7 * b ** 3))
    mx, my, mr = 352, 92, 34
    d = np.hypot(xx - mx, yy - my)
    craters = noise((h, w), (22, 22), 21, 4)
    disc = np.clip(mr - d + 0.5, 0, 1)[..., None]
    halo = np.exp(-np.maximum(d - mr, 0) / 38)[..., None]
    sky += halo * np.array([0.20, 0.24, 0.36])
    sky = sky * (1 - disc) + disc * (np.array([0.96, 0.95, 0.86]) * (0.74 + 0.3 * craters[..., None]))
    cloud = noise((h, w), (52, 210), 12)
    density = np.clip((cloud - 0.52) * 4.2, 0, 1) * np.clip((yy - 30) / 90, 0, 1)
    edge = np.clip(density - np.roll(density, (3, -3), (0, 1)), 0, 1)
    body = np.array([0.10, 0.12, 0.25]) * (1 - t) + np.array([0.42, 0.25, 0.32]) * t
    sky = sky * (1 - 0.82 * density[..., None]) + body * 0.82 * density[..., None]
    sky += edge[..., None] * np.array([0.34, 0.36, 0.42]) * (0.35 + halo)
    sky += (BAYER[(yy % 8).astype(int), (xx % 8).astype(int)] - 0.5)[..., None] * 0.030
    Image.fromarray((np.clip(sky, 0, 1) * 255).astype(np.uint8)).save(DRAWABLES / "Sky.png")
    return {"width": w, "height": h}


def key(name):
    """Loads a sheet and returns colour and coverage with the magenta removed."""
    rgb = np.asarray(Image.open(RAW / f"{name}.png").convert("RGB")).astype(float) / 255
    magenta = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
    solid = magenta < 0.30
    solid = ndimage.binary_opening(solid, iterations=1) | (magenta < 0.05)
    spill = np.clip(magenta - 0.04, 0, 1)
    rgb[..., 0] -= spill
    rgb[..., 2] -= spill
    return np.clip(rgb, 0, 1), solid


def poses(name, rows, columns):
    """Splits a sheet into poses. Each is (rgb, solid, cell centre x, baseline y), in sheet pixels."""
    rgb, solid = key(name)
    h, w = solid.shape
    out = []
    for r in range(rows):
        band = slice(h * r // rows, h * (r + 1) // rows)
        blobs, count = ndimage.label(ndimage.binary_dilation(solid[band], iterations=5))
        cell = w / columns
        boxes = ndimage.find_objects(blobs)
        owner = {i + 1: int(min(columns - 1, (b[1].start + b[1].stop) / 2 // cell)) for i, b in enumerate(boxes)}
        for c in range(columns):
            mine = np.isin(blobs, [i for i, o in owner.items() if o == c]) & solid[band]
            ys, xs = np.nonzero(mine)
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            out.append(dict(rgb=rgb[band][y0:y1, x0:x1], solid=mine[y0:y1, x0:x1], x0=x0 - c * cell, y0=y0,
                            cell=cell, band=h // rows))
    return out


def inflate(mask, radius):
    d = np.minimum(ndimage.distance_transform_edt(np.pad(mask, 1))[1:-1, 1:-1] / radius, 1)
    return np.sqrt(np.clip(1 - (1 - d) ** 2, 0, 1)) * radius


def scaled(rgb, solid, scale, flip=False, puff=False):
    """Area-averages a pose to its size on the watch and works out its normals on the way.

    puff rounds the outline into soft lobes, for smoke that is drawn flat.
    """
    if flip:
        rgb, solid = rgb[:, ::-1], solid[:, ::-1]
    h, w = solid.shape
    W, H = max(2, round(w * scale)), max(2, round(h * scale))
    k = 3
    size = (W * k, H * k)

    def fit(plane, to):
        return np.asarray(Image.fromarray(plane.astype(np.float32)).resize(to, Image.BOX if scale * k < 1 else Image.BILINEAR))

    cover = fit(solid, size)
    colour = np.stack([fit(rgb[..., c] * solid, size) for c in range(3)], -1) / np.maximum(cover, 1e-3)[..., None]
    mask = cover > 0.5
    luma = colour @ [0.3, 0.59, 0.11]
    ink = luma < 0.16
    if puff:
        relief = sum(s * k * 1.5 * ndimage.gaussian_filter((mask & ~ink).astype(float), s * k) for s in (1.5, 3.5, 8))
    else:
        relief = 0.75 * inflate(mask, 11 * k) + 0.9 * inflate(mask & ~ink, 3.2 * k)
        relief += 2.2 * k * (ndimage.gaussian_filter(luma, 0.8 * k) - ndimage.gaussian_filter(luma, 3 * k))
        relief = ndimage.gaussian_filter(relief, 0.45 * k)
    gy, gx = np.gradient(relief)
    normal = np.stack([-gx, -gy, np.full_like(gx, 0.75)], -1)

    def down(a):
        return a.reshape(H, k, W, k, -1).mean(axis=(1, 3))

    weight = down(mask.astype(float))[..., 0]
    small = down(colour * mask[..., None]) / np.maximum(weight, 1e-3)[..., None]
    small = np.clip(small + 0.5 * (small - ndimage.gaussian_filter(small, (0.9, 0.9, 0))), 0, 1)
    n = down(normal * mask[..., None])
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
    return small, n, weight > 0.42


def body_x(solid):
    """The middle of the columns that hold the body, which leaves out a gun or a trailing leg."""
    tall = solid.sum(axis=0)
    xs = np.nonzero(tall > 0.45 * tall.max())[0]
    return float(np.average(xs, weights=tall[xs]))


def night_colours(colour, normal, ambient=(0.60, 0.63, 0.74), moon=(0.30, 0.36, 0.48)):
    lit = np.clip(normal @ (MOON / np.linalg.norm(MOON)), 0, 1)[..., None]
    return np.clip(colour * (np.array(ambient) + lit * np.array(moon)), 0, 1)


def fire_colours(colour, gain=1.15):
    return np.clip((colour * 0.9 + 0.10) * FIRE * gain, 0, 1)


def bake_figures(name, frames, colours=255, night=night_colours, fire=fire_colours):
    """frames: (colour, normal, solid, ox, oy) at watch size, ox and oy from the anchor to the top left."""
    nights = [night(c, n) for c, n, *_ in frames]
    fires = [fire(c) for c, *_ in frames]
    solids = [f[2] for f in frames]
    ids, book = fit_book(np.concatenate([a[s] for a, s in zip(nights, solids)]),
                         np.concatenate([a[s] for a, s in zip(fires, solids)]),
                         np.concatenate([f[1][s] for f, s in zip(frames, solids)]), colours, normal_weight=0.26)
    save_book(name, book)
    sheet = Sheet(name.capitalize())
    at = 0
    for (_, _, solid, ox, oy) in frames:
        pixels = np.zeros(solid.shape, np.uint8)
        count = int(solid.sum())
        pixels[solid] = ids[at:at + count]
        at += count
        cut, dx, dy = trim(pixels)
        sheet.add(cut, round(ox) + dx, round(oy) + dy)
    table, packed = sheet.save()
    rows = [light(book, d, l)[packed] for d, l in ((0, 0), (5, 256), (1, 256), (3, 256))]
    out = Image.new("RGB", (packed.shape[1], packed.shape[0] * 4), (40, 44, 60))
    for i, rgba in enumerate(rows):
        im = Image.fromarray(rgba)
        out.paste(im, (0, i * packed.shape[0]), im)
    save_preview(name, out)
    return {"frames": table}


def figure_frames(name, columns, standing, flip=False, ground=True):
    """standing is the height on the watch of the sheet's first pose."""
    out = []
    band = poses(name, 1, columns)
    scale = standing / band[0]["solid"].shape[0]
    floor = np.median([p["y0"] + p["solid"].shape[0] for p in band])
    for p in band:
        colour, normal, solid = scaled(p["rgb"], p["solid"], scale, flip)
        middle = body_x(p["solid"])
        if flip:
            middle = p["solid"].shape[1] - middle
        bottom = p["y0"] + p["solid"].shape[0]
        lift = (floor - bottom) * scale if ground else 0
        # Poses drawn within a few pixels of the baseline stand on it.
        lift = lift if lift > 6 else 0
        out.append((colour, normal, solid, -middle * scale, -solid.shape[0] - lift if ground else -solid.shape[0] / 2))
    return out


def bake_hero():
    frames = []
    for flip in (False, True):
        frames += figure_frames("hero_run", 6, 82, flip) + figure_frames("hero_act", 6, 84, flip)
    return bake_figures("hero", frames)


def bake_soldier():
    return bake_figures("soldier", figure_frames("soldier_run", 6, 80) + figure_frames("soldier_act", 6, 81))


def bake_trooper():
    return bake_figures("trooper", figure_frames("trooper", 5, 92))


def bake_drone():
    return bake_figures("drone", figure_frames("drone", 3, 62, ground=False))


def bake_props():
    parts = poses("props", 1, 6)
    frames = []
    for p, height in zip(parts, (50, 50, 46, 32, 15, 14)):
        colour, normal, solid = scaled(p["rgb"], p["solid"], height / p["solid"].shape[0])
        small = height < 20
        frames.append((colour, normal, solid, -solid.shape[1] / 2, -solid.shape[0] / (2 if small else 1)))
    return bake_figures("props", frames)


def bake_boss():
    body = poses("boss", 1, 1)[0]
    guns = poses("boss_gun", 1, 2)
    scale = 252 / body["solid"].shape[1]
    colour, normal, solid = scaled(body["rgb"], body["solid"], scale)
    h, w = solid.shape
    # The hull's lower edge, then each leg's hip joint, left edge and right edge, as fractions of the drawing.
    hull = round(h * 0.78)
    top = solid.copy()
    top[hull:, round(w * 0.25):] = False
    frames = []
    for x0, x1 in ((0, 126), (126, w)):
        frames.append((colour[:, x0:x1], normal[:, x0:x1], top[:, x0:x1], x0 - w / 2, -h))
    yy, xx = np.mgrid[0:h, 0:w]
    for hip, a, b in ((0.359, 0.25, 0.405), (0.524, 0.425, 0.575), (0.703, 0.60, 0.75), (0.887, 0.79, 0.945)):
        leg = solid & (yy >= hull) & (xx >= w * a) & (xx < w * b)
        leg |= solid & (np.hypot(xx - w * hip, yy - h * 0.725) < w * 0.032)
        x0, x1, y0 = round(w * a), round(w * b), round(h * 0.64)
        frames.append((colour[y0:, x0:x1], normal[y0:, x0:x1], leg[y0:, x0:x1], x0 - w / 2, y0 - h))
    for g in guns:
        c, n, s = scaled(g["rgb"], g["solid"], 128 / g["solid"].shape[1])
        frames.append((c, n, s, -s.shape[1] * 0.72, -s.shape[0]))
    return bake_figures("boss", frames)


def bake_smoke():
    frames = []
    for p in poses("smoke", 1, 6):
        colour, normal, solid = scaled(p["rgb"], p["solid"], 0.33, puff=True)
        luma = colour.mean(axis=-1, keepdims=True)
        colour = np.clip(0.34 + 0.30 * luma, 0, 1) * np.array([1.0, 0.97, 0.98])
        frames.append((colour, normal, solid, -solid.shape[1] / 2, -solid.shape[0] / 2))
    return bake_figures("smoke", frames, 255, lambda c, n: night_colours(c, n, (0.34, 0.36, 0.46), (0.42, 0.48, 0.62)),
                        lambda c: np.clip(c * FIRE * 2.0, 0, 1))


def bake_boom():
    frames = []
    for scale in (0.66, 0.36):
        for p in poses("boom", 2, 5):
            colour, normal, solid = scaled(p["rgb"], p["solid"], scale)
            ox = (p["x0"] - p["cell"] / 2) * scale
            frames.append((colour, normal * 0 + [0, 0, 1], solid, ox, (p["y0"] - p["band"] / 2) * scale))
    return bake_figures("boom", frames, 255, lambda c, n: np.clip(c * 1.04, 0, 1), lambda c: c * 0)


def bake_gibs():
    """Scrap spins, and drawBitmap2 refuses palettes, so these stay full colour."""
    table = []
    strip = np.zeros((26, 26 * 8, 4), np.uint8)
    for i, p in enumerate(poses("gibs", 1, 8)):
        colour, normal, solid = scaled(p["rgb"], p["solid"], 24 / max(p["solid"].shape))
        h, w = solid.shape
        y, x = (26 - h) // 2, i * 26 + (26 - w) // 2
        strip[y:y + h, x:x + w, :3] = night_colours(colour, normal, (0.8, 0.72, 0.66)) * 255
        strip[y:y + h, x:x + w, 3] = solid * 255
        strip[y:y + h, x:x + w][~solid] = 0
        table.append(i)
    Image.fromarray(strip).save(DRAWABLES / "Gibs.png")
    save_preview("gibs", Image.fromarray(strip).convert("RGB"))
    return {"size": 26, "count": 8}


def bake_glow():
    """Additive light: opaque RGB on black, dithered because RGB565 bands badly at the dim edge."""
    def store(name, field):
        h, w = field.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        step = np.array([8, 4, 8]) / 255
        dither = (BAYER[yy % 8, xx % 8] - 0.5)[..., None] * step
        out = np.where(field > 0.004, np.clip(field + dither, 0, 1), 0)
        Image.fromarray((out * 255).astype(np.uint8)).save(DRAWABLES / f"{name}.png")

    sizes = []
    for i, (size, power, core) in enumerate(((240, 0.70, 1.7), (200, 0.56, 1.7), (160, 0.42, 1.7), (112, 0.34, 1.6), (72, 0.55, 1.5))):
        yy, xx = np.mgrid[0:size, 0:size]
        r = np.hypot(xx - size / 2 + 0.5, yy - size / 2 + 0.5) / (size / 2)
        fall = np.clip(1 - r, 0, 1) ** core
        store(f"Glow{i}", fall[..., None] * np.array([1.0, 0.56 + 0.2 * (i == 4), 0.20 + 0.15 * (i == 4)]) * power)
        sizes.append(size)

    def streak(name, w, h, colour, head):
        yy, xx = np.mgrid[0:h, 0:w].astype(float)
        across = np.exp(-((yy - h / 2 + 0.5) / (h * 0.17)) ** 2)
        along = np.clip(xx / (w * head), 0, 1) * np.clip((w - xx) / (w * (1 - head)), 0, 1)
        core = across ** 4 * along
        store(name, (across * along)[..., None] * np.array(colour) + core[..., None] * 0.9)

    streak("Tracer", 46, 13, (1.0, 0.62, 0.16), 0.86)
    streak("TracerUp", 13, 13, (1.0, 0.62, 0.16), 0.5)
    size = 22
    yy, xx = np.mgrid[0:size, 0:size]
    r = np.hypot(xx - 10.5, yy - 10.5) / 11
    orb = np.clip(1 - r, 0, 1)[..., None] ** 1.3 * np.array([1.0, 0.22, 0.30]) * 1.3 + (np.clip(1 - r * 2.1, 0, 1) ** 0.6)[..., None]
    store("Orb", np.clip(orb, 0, 1))
    size = 60
    yy, xx = np.mgrid[0:size, 0:size]
    dx, dy = xx - 29.5, yy - 29.5
    r, a = np.hypot(dx, dy) / 30, np.arctan2(dy, dx)
    spikes = np.abs(np.cos(a * 2.5)) ** 5 * 0.62 + 0.30
    star = np.clip(1 - r / spikes, 0, 1) ** 0.7
    store("Muzzle", np.clip(star[..., None] * np.array([1.4, 1.05, 0.55]), 0, 1))
    return {"sizes": sizes}


def bake_shadow():
    """Soft black shapes with 4-bit alpha: under a figure, cast right, cast left, under a jump, under the boss."""
    def pool(w, h, power):
        yy, xx = np.mgrid[0:h, 0:w]
        r = np.hypot((xx - w / 2 + 0.5) / (w / 2), (yy - h / 2 + 0.5) / (h / 2))
        return np.clip((1 - r) * 2.2, 0, 1) * power

    def cast(w, h, foot):
        yy, xx = np.mgrid[0:h, 0:w].astype(float)
        along = (xx - foot) / (w - foot)
        half = np.where(along < 0, np.sqrt(np.clip(1 - (along * (w - foot) / foot) ** 2, 0, 1)), 1 - 0.35 * along) * h / 2
        across = np.clip((half - np.abs(yy - h / 2 + 0.5)) / 2.5, 0, 1)
        return across * np.clip(np.where(along < 0, 1, 1 - np.abs(along) ** 1.5), 0, 1) * 0.78

    right = cast(112, 13, 22)
    shapes = [(pool(56, 13, 0.62), -28), (right, -22), (right[:, ::-1], -90), (pool(36, 9, 0.45), -18), (pool(280, 26, 0.75), -132)]
    strip = np.zeros((sum(s.shape[0] for s, _ in shapes), 280, 4), np.uint8)
    table, y = [], 0
    for alpha, ox in shapes:
        h, w = alpha.shape
        yy, xx = np.mgrid[0:h, 0:w]
        strip[y:y + h, :w, 3] = np.floor(alpha * 15 + BAYER[yy % 8, xx % 8]).clip(0, 15) * 17
        table.append([0, y, w, h, ox, -h // 2 + 1])
        y += h
    Image.fromarray(strip).save(DRAWABLES / "Shadow.png")
    return {"rows": table}


def glyphs():
    """The hand-drawn capitals and digits in lettering.txt: a name line, then rows of # and dots."""
    out = {}
    for block in (Path(__file__).parent / "lettering.txt").read_text().strip().split("\n\n"):
        name, *lines = block.split("\n")
        out[name] = np.array([[c == "#" for c in line] for line in lines])
    return out


def scale2x(mask):
    p = np.pad(mask, 1)
    up, down, left, right, mid = p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:], p[1:-1, 1:-1]
    out = np.zeros((mask.shape[0] * 2, mask.shape[1] * 2), bool)
    out[0::2, 0::2] = np.where((left == up) & (left != down) & (up != right), up, mid)
    out[0::2, 1::2] = np.where((up == right) & (up != left) & (right != down), right, mid)
    out[1::2, 0::2] = np.where((down == left) & (down != right) & (left != up), left, mid)
    out[1::2, 1::2] = np.where((right == down) & (right != up) & (down != left), down, mid)
    return out


def cast_metal(mask, rim, drop, stops):
    """Gold bands, a lit upper-left edge, a dark lower-right edge, a rim and a drop shadow."""
    h, w = mask.shape
    solid = np.zeros((h + 2 * rim + drop, w + 2 * rim + drop), bool)
    solid[rim:rim + h, rim:rim + w] = mask
    outline = ndimage.binary_dilation(solid, np.ones((3, 3)), iterations=rim)
    shadow = np.roll(outline, (drop, drop), (0, 1))
    rows = np.linspace(0, len(stops) - 1e-6, h).astype(int)
    colour = np.zeros(solid.shape + (3,))
    colour[rim:rim + h] = np.array(stops, float)[rows][:, None]
    edge = max(1, h // 20)
    lit = solid & ~np.roll(solid, (edge, edge), (0, 1))
    dark = solid & ~np.roll(solid, (-edge, -edge), (0, 1))
    colour[dark] *= 0.62
    colour[lit] = (255, 255, 238)
    out = np.zeros(solid.shape + (4,), np.uint8)
    out[shadow] = (0, 0, 0, 150)
    out[outline] = (52, 14, 20, 255)
    out[solid, :3] = colour[solid]
    return out


GOLD = [(255, 246, 170), (255, 228, 96), (255, 200, 48), (255, 160, 24), (238, 104, 16), (200, 56, 16)]
SPENT = [(92, 72, 84), (80, 62, 76), (70, 54, 68), (60, 46, 60)]
TITLES = {"titleGame": ["FLASHPOINT"], "titleStart": ["MISSION 1", "START!"], "titleComplete": ["MISSION", "COMPLETE!"]}
TITLE_LINE, TITLE_GAP = 50, 16


def bake_letters():
    art = glyphs()
    used = sorted({c for lines in TITLES.values() for c in "".join(lines) if c != " "})
    images = [cast_metal(scale2x(scale2x(art[c])), 2, 3, GOLD) for c in used]
    small = [cast_metal(scale2x(art[str(d)]), 1, 1, GOLD) for d in range(10)]
    small += [cast_metal(scale2x(art["round"]), 1, 1, stops) for stops in (SPENT, GOLD)]
    table, x = [], 0
    strip = np.zeros((52, sum(i.shape[1] for i in images + small), 4), np.uint8)
    for image in images + small:
        h, w = image.shape[:2]
        strip[:h, x:x + w] = image
        table.append([x, 0, w, h, 0, 0])
        x += w
    Image.fromarray(strip).save(DRAWABLES / "Letters.png")
    save_preview("letters", Image.fromarray(strip).convert("RGB"))
    placed = {}
    for title, lines in TITLES.items():
        spots = []
        for row, line in enumerate(lines):
            widths = [TITLE_GAP if c == " " else images[used.index(c)].shape[1] - 3 for c in line]
            at = 233 - sum(widths) // 2
            for c, w in zip(line, widths):
                if c != " ":
                    spots.append([used.index(c), at, row * TITLE_LINE])
                at += w
        placed[title] = spots
    return {"rows": table, "letters": len(images), "titles": placed}


def save_preview(name, image):
    image.save(PREVIEW / f"{name}.png")


SETS = {"level": bake_level, "skyline": bake_skyline, "sky": bake_sky, "glow": bake_glow, "hero": bake_hero,
        "soldier": bake_soldier, "trooper": bake_trooper, "drone": bake_drone, "boss": bake_boss, "props": bake_props,
        "smoke": bake_smoke, "boom": bake_boom, "gibs": bake_gibs, "shadow": bake_shadow,
        "letters": bake_letters}
INDEXED = ["Level0", "Level1", "Skyline", "Hero", "Soldier", "Trooper", "Drone", "Boss", "Props", "Smoke", "Boom"]
TRUE_COLOUR = ["Glow0", "Glow1", "Glow2", "Glow3", "Glow4", "Tracer", "TracerUp", "Orb", "Muzzle"]


def write_resources():
    colours = "".join(f"<color>{r:02x}{g:02x}{b:02x}</color>" for r, g, b in INDEX_COLOURS)
    lines = ["<resources>", "    <drawables>"]
    lines += [f'        <bitmap id="{n}" filename="{n}.png" dithering="none"><palette disableTransparency="true">{colours}</palette></bitmap>' for n in INDEXED]
    lines += [f'        <bitmap id="{n}" filename="{n}.png" automaticPalette="false" dithering="none"/>' for n in TRUE_COLOUR]
    lines += ['        <bitmap id="Sky" filename="Sky.png" automaticPalette="true" dithering="none"/>',
              '        <bitmap id="Gibs" filename="Gibs.png" automaticPalette="false" packingFormat="png"/>',
              '        <bitmap id="Shadow" filename="Shadow.png" automaticPalette="false" packingFormat="png"/>',
              '        <bitmap id="Letters" filename="Letters.png" automaticPalette="false" packingFormat="png"/>',
              '        <bitmap id="LauncherIcon" filename="LauncherIcon.png" automaticPalette="false"/>',
              "    </drawables>", "</resources>", ""]
    (DRAWABLES / "drawables.xml").write_text("\n".join(lines))
    books = sorted(p.stem for p in BOOKS.glob("*.json"))
    body = "\n".join(f'    <jsonData id="{b.capitalize()}Book" filename="{b}.json"/>' for b in books)
    (BOOKS / "books.xml").write_text(f"<resources>\n{body}\n</resources>\n")


def write_source(facts):
    def rows(table):
        return "[" + ",\n        ".join("[" + ", ".join(map(str, r)) + "]" for r in table) + "]"

    level = facts["level"]
    out = ["// Generated by art/bake.py. Sprite rows are [sheet x, sheet y, width, height, x from the anchor, y from the anchor].",
           "import Toybox.Lang;", "",
           f"const LEVEL_W = {level['width']};", f"const CELL_W = {CELL_W};", f"const CELL_H = {CELL_H};",
           f"const COLUMNS = {level['columns']};", f"const ROWS = {ROWS};", f"const BOOK_SPLIT = {level['firstOfSecond']};",
           f"const SKYLINE_H = {facts['skyline']['height']};", f"const SKY_W = {facts['sky']['width']};",
           f"const GIB_SIZE = {facts['gibs']['size']};", f"const LIGHT_DIRS = {len(LIGHTS)};", f"const NORMALS = {len(NORMALS)};",
           f"const FIRST_DIGIT = {facts['letters']['letters']};", "",
           "module Baked {"]

    def func(name, body, kind="Array<Array<Number>>"):
        out.append(f"    function {name}() as {kind} {{\n        return {body} as {kind};\n    }}\n")

    func("levelChunks", rows(level["chunks"]))
    func("levelCells", str(level["cells"]), "Array<Number>")
    func("coveredColumns", str([int(c) for c in level["covered"]]), "Array<Number>")
    func("ground", str(level["ground"]), "Array<Number>")
    func("skyline", rows(facts["skyline"]["chunks"]))
    for name in ("hero", "soldier", "trooper", "drone", "boss", "props", "smoke", "boom"):
        func(name, rows(facts[name]["frames"]))
    func("shadow", rows(facts["shadow"]["rows"]))
    func("letters", rows(facts["letters"]["rows"]))
    for title, spots in facts["letters"]["titles"].items():
        func(title, rows(spots))
    func("shade", rows(shade_table().tolist()))
    out.append("}\n")
    (DEMO / "source").mkdir(exist_ok=True)
    (DEMO / "source" / "Baked.mc").write_text("\n".join(out))


def run(name):
    return name, SETS[name]()


if __name__ == "__main__":
    wanted = sys.argv[1:] or list(SETS)
    for folder in (PREVIEW, DRAWABLES, BOOKS):
        folder.mkdir(parents=True, exist_ok=True)
    cache = RAW / "facts.json"
    facts = json.loads(cache.read_text()) if cache.exists() else {}
    with ProcessPoolExecutor(6) as pool:
        for name, result in pool.map(run, wanted):
            facts[name] = result
            print(name, "done")
    cache.write_text(json.dumps(facts))
    if set(facts) >= set(SETS):
        write_resources()
        write_source(facts)
