# /// script
# dependencies = ["numpy", "pillow", "scipy"]
# ///
"""Turns the circuit and the renders into the app's pictures, resources/track.json and source/Baked.mc.
With --render, Blender first makes every render again (about four minutes): cars from art/car/car.py, the rest from art/scenery.py.

uv run demos/switchback/art/bake.py [--render]
"""
import json
import math
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache

os.environ["OPENBLAS_NUM_THREADS"] = "2"

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, maximum_filter
from scipy.spatial import cKDTree

import family as F
import lights as L
import shots as S
import slants as Q
import textures as X
import track as T

FIRST_GATE = 5
KIT = T.APP / "resources" / "kit"
MAP_PIXELS = 0.8
RIBBON = T.HALF + X.VERGE
# Pictures for flat squares: wide, tall and how many slants.
FAMILIES = [
    ("near", 96, 72, 32),
    ("first", 96, 72, 40),
    ("far", 64, 24, 64),
    ("roof", 64, 48, 24),
]
# How far the nearest ones run on over the next piece, by parts of their height, to hide where their far corners miss.
ON = dict(first=0.06, near=0.03)
SHEET = 8
# Views of the car on a sheet, few enough that the watch has room to decode one while it loads.
CAR_SHEET = 6
# The colour of glass, rubber and trim before the paint's tint falls on them.
TRIM = np.array([0.5, 0.42, 0.32])
# How much of the light's own colour the paint keeps, how it is spread from dark to bright, and where a reflection is too bright to take the paint's colour.
LIGHT_HUE, PAINT_GAIN, PAINT_CURVE, GLINT = 0.35, 1.5, 1.5, 0.72
PLAYER_GAIN, PLAYER_CURVE, PINK_OUT = 1.12, 1.15, 0.7
TYRE_DARK = 0.9
# How much of a row lamps, tyres and metal must fill for their picture to begin there, by set.
OWN_ROW = [0.045, 0.12, 0.05, 0]
# How much of a pixel must be lamp. Far off the bars are thinner than a pixel.
LAMP_SEEN = [0.3, 0.25, 0.1, 0.3]
FAR_LAMP = np.array([1.0, 0.2, 0.17])
LAMP_RED = np.array([1.0, 0.5, 0.42])
# Metal darker than this stays with the trim, which costs nothing.
METAL_SEEN = 0.1
SHADOW_EDGE, SHADOW_DARK, SHADOW_TIGHT, SHADOW_FAINT = 0.34, 1.6, 1.2, 0.05
# Metres high, pixels high on the near and the far picture.
WALL_WIDE = [96, 48]
WALL_SLANTS = [7, 3]
# Tree tops hide how steeply their picture falls.
FIR_SLANTS = [4, 2]
WALLS = dict(cliff=(11.0, 80, 40), stones=(1.0, 16, 8), rail=(1.0, 16, 8), tunnel=(5.3, 64, 32),
             firs=(10.0, 80, 40), gantry=(7.0, 56, 28), portal=(14.0, 80, 40))
GATES = dict(gantry=(16.0, 160, 64), portal=(32.0, 192, 80))
SKY_BELOW = 14
SKY_WIDE, SKY_TALL = 848, 212
SKY_BLEND = 66


@lru_cache
def flat(name):
    if name == "roof":
        return X.ceiling()
    return X.road()


def family_slants(f):
    """The slants to photograph, and the table that finds them."""
    name, _, _, many = FAMILIES[f]
    return Q.choose(many, RIBBON, name)


def family_sheet(job):
    """Pictures side by side, and for each how far down its height goes for the length of the square's left edge, which can be seen shorter than the right one."""
    f, k, some = job
    name, wide, tall, _ = FAMILIES[f]
    a = flat(name)
    if name == "far":
        a = X.whole(a)
    out, on = f"{name}_{k}", ON.get(name, 0)
    F.save(np.concatenate([F.shot(a, *Q.stretches(p, q), wide, tall, on, 1 - behind) for p, q, behind in some], 1), KIT / f"{out}.png")
    return out, [round(max(q, 1) * (1 + on), 4) for _, q, _ in some], [p for p, _, _ in some]


def slants(name, size):
    return 1 if name in GATES else (FIR_SLANTS if name == "firs" else WALL_SLANTS)[size]


def wall_sheet(job):
    name, size = job
    a = np.asarray(Image.open(S.SOURCE / f"{name}.png").convert("RGBA")).astype(float) / 255
    a = np.dstack([X.lifted(a[..., :3]), a[..., 3]])
    tall = WALLS[name][1 + size]
    wide, most = GATES[name][1 + size] if name in GATES else WALL_WIDE[size], slants(name, size)
    F.save(np.concatenate([F.shot(a, math.exp(g * F.STEP) - 1, 0, wide, tall) for g in range(-most, most + 1)], 1), KIT / f"{name}_{size}.png")


def shrunk(a, wide, tall):
    """A picture made small, with hard edges."""
    small = np.asarray(a.convert("RGBa").resize((wide, tall), Image.BOX).convert("RGBA")).astype(float) / 255
    solid = small[..., 3] > 0.45
    return np.dstack([small[..., :3] * solid[..., None], solid])


def coupe(size):
    """The views of the car from one distance, each its grey paint with near-black glass and rubber, and apart from it what keeps its own colour: lamps and bare metal, in sheets.
    Returns the sheets' names and the numbers Coupe.mc reads."""
    yaws, down, away, pixels = S.VIEWS["car"][size]
    tilt = math.tan(math.radians(down))
    views, rows = [], []
    for yaw in yaws:
        a, parts = (Image.open(S.file(name, size, yaw)).convert("RGBa") for name in S.LAYERS)
        x0, y0, x1, y1 = a.getbbox()
        finer = next((part for upto, part in S.SHARP.get(size, []) if yaw < upto), 1) / S.OVER
        w, h = round((x1 - x0) * finer), round((y1 - y0) * finer)
        small, parts = (np.asarray(p.resize((w, h), Image.BOX, (x0, y0, x1, y1)).convert("RGBA")).astype(float) / 255 for p in (a, parts))
        solid = small[..., 3] > 0.45
        rgb = small[..., :3] * solid[..., None]
        paint, lamp, metal = (parts[..., k] * solid for k in range(3))
        across, up = (x1 - x0) / S.OVER / pixels / w, (y1 - y0) / S.OVER / pixels / h
        left, top = x0 / S.OVER / pixels - S.REACH["car"], S.foot("car", down, away) * 2 * S.REACH["car"] - y0 / S.OVER / pixels
        if size == 2:
            lamp = maximum_filter(lamp, (2, 1)) * solid
        rgb = np.where((lamp > LAMP_SEEN[size])[..., None], FAR_LAMP if size == 2 else rgb * LAMP_RED, rgb)
        tyre = (metal > 0.35) & (metal < 0.65) & (paint < 0.2)
        rgb = np.where(tyre[..., None], rgb.mean(2, keepdims=True) * TYRE_DARK, rgb)
        grey = rgb.mean(2, keepdims=True)
        gloss = (grey + (rgb - grey) * LIGHT_HUE) * PAINT_GAIN * (np.minimum(grey * PAINT_GAIN, 1) + 1e-3) ** (PAINT_CURVE - 1)
        # A highlight thinner than a pixel is only bright enough here and there: what joins the bright spots belongs to it.
        glint = (paint > 0.8) & (grey[..., 0] > GLINT * 0.84) & maximum_filter(grey[..., 0] > GLINT, 5)
        own = ((lamp > LAMP_SEEN[size]) | ((metal > 0.35) & (rgb.max(2) > METAL_SEEN))) & solid
        # A few bright dots over the lamps would make the picture of the lamps as tall as the car.
        dense = np.nonzero(own.sum(1) >= OWN_ROW[size] * w)[0]
        own |= glint & solid
        own[:dense[0] if len(dense) else h] = False
        lit, spots, at = None, [], [0, 0, 0, 0]
        if own.sum() > 3 and size != S.PLAYER_SET:
            y, x = np.nonzero(own)
            at = [int(x.min()), int(y.min()), int(np.ptp(x)) + 1, int(np.ptp(y)) + 1]
            lit = (np.dstack([rgb, solid]) * own[..., None])[at[1]:at[1] + at[3], at[0]:at[0] + at[2]]
        y, x = np.nonzero(lamp > 0.5)
        if len(x):
            # The two lamps are the two sides of the widest gap.
            columns = np.unique(x)
            gap = np.diff(columns)
            split = columns[gap.argmax()] if len(gap) and gap.max() * across > 0.12 else columns[-1]
            for on in (x <= split, x > split):
                if on.sum() > 3:
                    spots += [round(float(left + (x[on].mean() + 0.5) * across), 3), round(float(top - (y[on].mean() + 0.5) * up), 3)]
        # Dark, and warm, because blue paint's tint would otherwise turn it blue.
        trim = np.clip(grey * TRIM, 0, 1)
        body = paint[..., None] * np.clip(gloss, 0, 1) + (1 - paint[..., None]) * trim
        body[own] = trim[own] * 0.5
        if size == S.PLAYER_SET:
            # Black trim and glass stay black under a red lamp and a pink sky.
            plain = (1 - paint) * ~own * 0.6
            body = rgb + (grey - rgb) * plain[..., None]
            body[..., 2] -= paint * PINK_OUT * np.maximum(body[..., 2] - 0.55 * body[..., 1], 0)
            body = np.clip(body * PLAYER_GAIN, 0, 1) ** PLAYER_CURVE
        turn = math.radians(yaw)
        long = abs(S.CAR_LONG * math.cos(turn)) + abs(S.CAR_WIDE * math.sin(turn))
        views.append((np.dstack([body, solid]), lit))
        rows.append([round(turn, 4), w, h, [left, top, left + (x1 - x0) / S.OVER / pixels, top - (y1 - y0) / S.OVER / pixels], round(long, 3), *at, spots])
    names = []
    for k in range(0, len(views), CAR_SHEET):
        some = views[k:k + CAR_SHEET]
        # A column of bodies, and one of lamps beside it.
        wide, lamps = max(v.shape[1] for v, _ in some), max([v.shape[1] for _, v in some if v is not None] + [0])
        sheet, y = np.zeros((sum(v.shape[0] for v, _ in some), wide + lamps, 4)), 0
        for body, lit in some:
            sheet[y:y + body.shape[0], :body.shape[1]] = body
            if lit is not None:
                sheet[y:y + lit.shape[0], wide:wide + lit.shape[1]] = lit
            y += body.shape[0]
        names.append(f"car_{size}_{k // CAR_SHEET}")
        F.save(sheet, KIT / f"{names[-1]}.png")
    return names, [round(tilt, 4), away, rows]


def car_shadow():
    """The soft shadow under the car by turn, side by side. Returns the turns, the size of a pixel in metres on the level road, then each one's width, height, and left and top edges."""
    _, down, away, _ = S.VIEWS["car"][0]
    across, along = 1 / S.SHADOW_PIXELS, 1 / S.SHADOW_PIXELS / math.tan(math.radians(down))
    cut, rows = [], []
    for yaw in S.SHADOWS:
        a = np.asarray(Image.open(S.file("shadow", 0, yaw)).convert("RGBA").getchannel("A").reduce(S.OVER)).astype(float) / 255
        a = np.clip((a - SHADOW_EDGE) * SHADOW_DARK, 0, 1) ** SHADOW_TIGHT
        y, x = np.nonzero(a > SHADOW_FAINT)
        side = a.shape[0]
        a = np.clip((a - SHADOW_FAINT) / (1 - SHADOW_FAINT), 0, 1)[y.min():y.max() + 1, x.min():x.max() + 1]
        # A clear edge for the watch to blend into when it enlarges this.
        a = np.pad(a, 1)
        cut.append(a)
        rows += [a.shape[1], a.shape[0], round(float(x.min() - 1 - side / 2) * across, 3), round(float(y.min() - 1 - side * S.foot("car", down, away, S.SHADOW_REACH)) * along, 3)]
    tall = max(a.shape[0] for a in cut)
    ink = np.array([5, 4, 8]) / 255
    sheet = np.concatenate([np.pad(a, ((0, tall - a.shape[0]), (0, 0))) for a in cut], 1)
    F.save(np.dstack([np.broadcast_to(ink, (*sheet.shape, 3)), sheet]), KIT / "car_shadow.png")
    return [[round(math.radians(yaw), 4) for yaw in S.SHADOWS], round(across, 4), round(along, 4), rows]


def thing(name):
    """Packs every view of a model, trimmed. Returns for each size its pixels a metre and for each view its turn, its size and where the ground under its origin is."""
    sizes = []
    for size, (yaws, down, away, pixels) in enumerate(S.VIEWS[name]):
        views = []
        for yaw in yaws:
            a = Image.open(S.file(name, size, yaw))
            side = a.width // S.OVER
            small = shrunk(a, side, side)
            small[..., :3] = X.lifted(small[..., :3])
            y, x = np.nonzero(small[..., 3])
            views.append((yaw, small[y.min():y.max() + 1, x.min():x.max() + 1], side / 2 - x.min(), side * S.foot(name, down, away) - y.min()))
        sizes.append((pixels, views))
    out = []
    for size, (pixels, views) in enumerate(sizes):
        wide, tall = max(v[1].shape[1] for v in views), max(v[1].shape[0] for v in views)
        across = max(1, 1024 // wide)
        sheet = np.zeros((math.ceil(len(views) / across) * tall, min(across, len(views)) * wide, 4))
        rows = []
        for k, (yaw, a, ox, oy) in enumerate(views):
            y, x = k // across * tall, k % across * wide
            sheet[y:y + a.shape[0], x:x + a.shape[1]] = a
            rows += [round(math.radians(yaw), 4), a.shape[1], a.shape[0], round(ox, 2), round(oy, 2), x, y]
        F.save(sheet, KIT / f"{name}_{size}.png")
        out.append([pixels, rows])
    return out


def looks_tall(long, tilt):
    """As in Coupe.mc."""
    return (1.25 + long * tilt) * (1 - 0.45 * tilt * tilt)


def agree(cars):
    """Photographs from two distances differ in outline. Gives each view, beside its own, the outline halfway to its neighbour's at the distance where the watch changes from one set to the other."""
    def shown(k, tilt):
        own, _, rows = cars[k]
        return np.array([np.array(r[3]) * np.array([1, 0, 1, 0]) + np.array(r[3]) * np.array([0, 1, 0, 1]) * looks_tall(r[4], tilt) / looks_tall(r[4], own) for r in rows])

    met = {}
    for near, away in enumerate(S.SWAPS):
        tilt = L.HIGH / away
        for k, other in ((near, near + 1), (near + 1, near)):
            mine, theirs = shown(k, tilt), shown(other, tilt)
            turns, their_turns = ([r[0] for r in cars[i][2]] for i in (k, other))
            half = (mine + np.stack([np.interp(turns, their_turns, theirs[:, e]) for e in range(4)], 1)) / 2
            for r, edges in zip(cars[k][2], half):
                back = looks_tall(r[4], cars[k][0]) / looks_tall(r[4], tilt)
                met[k, r[0], near] = edges * np.array([1, back, 1, back])
    for k, (_, _, rows) in enumerate(cars):
        for r in rows:
            some = [met.get((k, r[0], near), r[3]) for near in (k - 1, None, k)]
            r[3] = [round(float(v), 6) for x0, y0, x1, y1 in some for v in (x0, y0, (x1 - x0) / r[1], (y0 - y1) / r[2])]


def ground(walls, sprites, drop, roof, shade):
    p = MAP_PIXELS
    wide, high = int(T.WORLD[0] * p), int(T.WORLD[1] * p)
    ys, xs = np.mgrid[0:high, 0:wide] + 0.5
    x, y = xs / p, T.WORLD[1] - ys / p
    fine = 8
    at = np.arange(T.N * fine) / fine
    line = np.stack([np.interp(at, np.arange(T.N + 1), np.append(T.P[:, k], T.P[0, k])) for k in (0, 1)], 1)
    off, near = cKDTree(line).query(np.stack([x.ravel(), y.ravel()], 1))
    off, node = off.reshape(high, wide), (near.reshape(high, wide) // fine) % T.N
    right = (x - T.P[node, 0]) * T.RIGHT[node, 0] + (y - T.P[node, 1]) * T.RIGHT[node, 1] > 0
    section = node // 2
    grain = X.noise((high, wide), 0.9, 1) * 0.07 + X.noise((high, wide), 5, 2) * 0.10 + X.noise((high, wide), 26, 3) * 0.12
    a = X.GRASS * (1 + grain)[..., None] + np.clip(X.noise((high, wide), 18, 4) - 0.6, 0, 1)[..., None] * np.array([0.035, 0.022, 0.0])
    # The wood's floor, and the sides that fall away into the valley.
    dark = gaussian_filter((shade[section] < 1).astype(float), 5)[..., None] * 0.35
    a = a * (1 - dark)
    fall = np.clip((off - T.HALF - 3.5) / 5, 0, 1) * drop[section, right.astype(int)]
    fall = gaussian_filter(fall, 2.5)[..., None]
    trees = X.VALLEY * (1 + 0.16 * X.noise((high, wide), 1.6, 5) + 0.08 * X.noise((high, wide), 6, 6))[..., None]
    a = a * (1 - fall) + trees * fall
    # Woods on the mountain, thinner in the valley.
    wild = np.interp(section, [28, 40, 244, 262], [0.0, 1.0, 1.0, 0.0])
    wood = np.clip((off - 12 + 3 * X.noise((high, wide), 7, 8)) / 5, 0, 1) * wild * np.clip(0.8 + 0.5 * X.noise((high, wide), 20, 9), 0.25, 1)
    crowns = np.array([0.062, 0.078, 0.076]) * (1 + 0.42 * X.noise((high, wide), 1.1, 10) + 0.12 * X.noise((high, wide), 9, 11))[..., None]
    a = a * (1 - wood[..., None]) + crowns * wood[..., None]
    for low, colour in ((T.HALF + 1.6, X.GRAVEL), (T.HALF - 0.3, X.TARMAC)):
        side = np.clip((off - low) / 0.8, 0, 1)[..., None]
        a = colour * (1 - side) + a * side
    shadow = np.zeros((high, wide))
    for i, some in enumerate(sprites):
        for kind, across in some:
            if T.SPRITES[kind] in ("pine", "larch"):
                q = T.P[2 * i] + across * T.RIGHT[2 * i] + np.array([1.5, 1.0])
                px, py, r = q[0] * p, (T.WORLD[1] - q[1]) * p, 3.4 * p
                y0, y1, x0, x1 = int(py - r), int(py + r) + 1, int(px - r), int(px + r) + 1
                yy, xx = np.mgrid[max(0, y0):y1, max(0, x0):x1]
                part = shadow[max(0, y0):y1, max(0, x0):x1]
                part[:] = np.maximum(part, np.clip(1.4 - np.hypot(xx - px, yy - py)[:part.shape[0], :part.shape[1]] / r * 1.4, 0, 0.55))
    return np.clip(a * (1 - shadow)[..., None], 0, 1)


SUN = np.array([-0.8, -0.6])


def lit(node, side, shade):
    """The light on a wall that stands on this side of the road and looks across it: warm where it faces the last of the sun, blue where it doesn't."""
    warm = max(0.0, float(-side * T.RIGHT[node] @ SUN))
    return tint((1 - warm) * np.array([0.66, 0.72, 0.92]) + warm * np.array([1.0, 0.94, 0.86]), shade)


def tint(colour, shade=1.0):
    r, g, b = (min(255, round(255 * c * shade)) for c in colour)
    return r << 16 | g << 8 | b


def sky():
    """The mountains, with the two ends blended so that they meet, and grain so that the watch's 16-bit colours don't show bands."""
    a = np.asarray(Image.open(S.SOURCE / "mountains.png").convert("RGB").resize((SKY_WIDE + SKY_BLEND, SKY_TALL), Image.LANCZOS)).astype(float) / 255
    part = np.linspace(0, 1, SKY_BLEND)[None, :, None]
    a[:, :SKY_BLEND] = a[:, :SKY_BLEND] * part + a[:, SKY_WIDE:] * (1 - part)
    a = X.lifted(a[:, :SKY_WIDE])
    a += np.random.default_rng(1).triangular(-1, 0, 1, a.shape[:2])[..., None] / 40
    F.save(np.dstack([np.clip(a, 0, 1), np.ones(a.shape[:2])]), KIT / "mountains.png")
    b = np.asarray(Image.open(S.SOURCE / "valley.png").convert("RGB").resize((SKY_WIDE + SKY_BLEND, S.VALLEY_TALL), Image.LANCZOS)).astype(float) / 255
    b[:, :SKY_BLEND] = b[:, :SKY_BLEND] * part + b[:, SKY_WIDE:] * (1 - part)
    b = X.lifted(b[:, :SKY_WIDE])
    # Air, thicker the farther away, from the colour at the mountains' feet.
    air = np.linspace(1, 0.12, S.VALLEY_TALL)[:, None, None] ** 1.6 * 0.8
    air = air * (1 - 0.7 * np.clip(b.max(2, keepdims=True) - 0.45, 0, 0.5) / 0.5)
    b = b * (1 - air) + (a[-3:].mean((0, 1)) * 0.6 + np.array([0.10, 0.085, 0.15]) * 0.4) * 1.15 * air
    b += np.random.default_rng(2).triangular(-1, 0, 1, b.shape[:2])[..., None] / 50
    F.save(np.dstack([np.clip(b, 0, 1), np.ones(b.shape[:2])]), KIT / "valley.png")
    return a


def risen(i, across):
    """How far the land beside the road is above the road's own slope. The mountain meets the road at its upper edge."""
    return round(float((T.SLOPE[2 * i] - T.BANK[2 * i]) * across - abs(T.SLOPE[2 * i]) * RIBBON), 2) if abs(across) > RIBBON else 0


def spot(q, over):
    """Half ribbons right of the middle and metres over the road's slope, in one number."""
    return round(q * 1000) << 16 | round(over * 100) + 32768


def pieces(walls, sprites, shines, colours, roof, shade):
    """What each section of the road looks like, packed because the watch takes as long to read a number from an array as to do 12 sums with it.
    Its tint, then how many walls, things and mirrored lamps it has and whether it has a roof (4 bits each) and its gate (8 bits), then those.
    A wall is its tint << 8 | edge << 4 | kind, and its spot unless it stands on an edge of the road's ribbon (1 left, 2 right). A thing is its spot, and its kind | 16 if it faces the road."""
    out = []
    for i, some in enumerate(walls):
        row, gate = [], 0
        for kind, q in some:
            if kind >= FIRST_GATE:
                gate = kind
                continue
            over = risen(i, q)
            edge = 0 if abs(q) != RIBBON or over else 1 if q < 0 else 2
            colour = tint([1, 1, 1]) if roof[i] else lit(2 * i, 1 if q > 0 else -1, shade[i])
            row.append((colour << 8 | edge << 4 | kind) - (1 << 32) * (colour >> 23))
            if not edge:
                row.append(spot(q / RIBBON, over))
        for kind, q in sprites[i]:
            row += [spot(q / RIBBON, risen(i, q)), kind | 16 * (T.SPRITES[kind] in S.TO_ROAD)]
        many = len(some) - (gate > 0)
        out.append([tint(colours[i]), many | len(sprites[i]) << 4 | len(shines[i]) << 8 | int(roof[i]) << 12 | gate << 16, *row, *(spot(q, 0) for q in shines[i])])
    return out


def road_light(shade, roof):
    """The colour of the light on each section: warm under the roof, fading outside its mouths."""
    warm = np.convolve(roof.astype(float), np.ones(5) / 5, "same")[:, None]
    warm = np.where(roof[:, None], 0.55 + 0.45 * warm, warm)
    return shade[:, None] * np.where(roof, 1 / 0.6, 1)[:, None] * (1 - warm) + np.array([1.0, 0.86, 0.66]) * warm


def rounded(a, places=3):
    return [round(float(v), places) for v in a]


def main():
    KIT.mkdir(parents=True, exist_ok=True)
    scenery = T.scenery()
    walls, sprites, drop, roof, shade = scenery
    things = T.SPRITES + [n for n in S.VIEWS if n not in T.SPRITES and n != "car"]
    with ProcessPoolExecutor(6) as pool:
        land = pool.submit(ground, *scenery)
        line = pool.submit(T.racing_line)
        tables = list(pool.map(family_slants, range(len(FAMILIES))))
        jobs = [(f, k // SHEET, pairs[k:k + SHEET]) for f, (pairs, _) in enumerate(tables) for k in range(0, len(pairs), SHEET)]
        flats = list(pool.map(family_sheet, jobs, chunksize=4))
        list(pool.map(wall_sheet, [(n, size) for n in WALLS for size in (0, 1)]))
        views = list(pool.map(thing, things))
        cars = list(pool.map(coupe, range(len(S.VIEWS["car"]))))
        agree([numbers for _, numbers in cars])
        shade_numbers = car_shadow()
        for old in KIT.glob("car_*.png"):
            if old.stem not in ["car_shadow"] + [n for names, _ in cars for n in names]:
                old.unlink()
        F.save(land.result(), KIT / "ground.png")
        lights = L.every()
        for n, a in lights.items():
            F.save(a, KIT / f"{n}.png")
        across, speed, lap = line.result()
    a = sky()
    top, foot = a[:4].mean((0, 1)), a[-3:].mean((0, 1))
    matrices = [[m for (f, *_), (_, some, _) in zip(jobs, flats) if f == k for m in some] for k in range(len(FAMILIES))]
    # Of the road that begins behind the camera, each picture's p.
    matrices.append([p for (f, *_), (*_, some) in zip(jobs, flats) if FAMILIES[f][0] == "first" for p in some])
    # Where a car's middle must stop, to the left and to the right.
    room = [[min([abs(w[1]) for w in some if w[1] * side > 0] + [15.0]) - T.CAR for some in walls] for side in (-1, 1)]
    out = [rounded(T.P[:, 0]), rounded(T.P[:, 1]), rounded(T.HEIGHT), rounded(T.HEADING, 4), rounded(T.BEND, 5), rounded(T.BANK, 4), matrices,
           rounded(across), rounded(speed, 2), rounded(room[0]), rounded(room[1]), pieces(walls, sprites, T.shine(), road_light(shade, roof), roof, shade), [int(r) | 2 * (T.VILLAGE[0] <= i < T.VILLAGE[1]) for i, r in enumerate(roof)],
           [tint(c) for c in road_light(shade, roof)], views, rounded(T.SLOPE, 4), [numbers for _, numbers in cars], [table for _, table in tables], shade_numbers]
    (T.APP / "resources" / "track.json").write_text(json.dumps(out, separators=(",", ":")))
    sheets = [n for n, *_ in flats]
    wall_names = [f"{n}_{size}" for size in (0, 1) for n in WALLS]
    sprite_names = [f"{n}_{size}" for n, sizes in zip(things, views) for size in range(len(sizes))]
    lines = ["<resources>", "<drawables>"]
    car_names = [n for names, _ in cars for n in names] + ["car_shadow"]
    for n in sheets + car_names + wall_names + sprite_names + ["ground", "mountains", "valley", *lights]:
        packed = ' packingFormat="png"' if n in ("ground", "mountains", "valley", "car_shadow", *lights) else ""
        lines.append(f'    <bitmap id="{n}" filename="kit/{n}.png" dithering="none" automaticPalette="false"{packed}/>')
    lines += ['    <bitmap id="Icon" filename="icon.png"/>', "</drawables>", '<jsonData id="Track" filename="track.json"/>', "</resources>"]
    (T.APP / "resources" / "kit.xml").write_text("\n".join(lines) + "\n")

    def numbers(a):
        return f"{json.dumps(a)} as Array<{'Float' if isinstance(a[0], float) else 'Number'}>"

    def refs(names):
        return ", ".join("Rez.Drawables." + n for n in names)

    (T.APP / "source" / "Baked.mc").write_text(f"""// Written by art/bake.py.
import Toybox.Lang;

const NODES = {T.N};
const NODE_STEP = {T.LENGTH / T.N:.4f};
const ROAD_HALF = {T.HALF};
const RIBBON_HALF = {RIBBON};
const WORLD_WIDE = {float(T.WORLD[0])};
const WORLD_HIGH = {float(T.WORLD[1])};
const MAP_PIXELS = {MAP_PIXELS};
const PAR_MS = {round(lap * 1000)};
const SKY_WIDE = {SKY_WIDE};
const SKY_TALL = {SKY_TALL};
const SKY = {tint(top)};
const FAR_LAND = {tint(foot)};
const VALLEY_TALL = {S.VALLEY_TALL};
const SKY_BELOW = {SKY_BELOW};
const BEAM_HALF = {L.BEAM_HALF};
const BEAM_TOP = {L.BEAM_TOP};
const SLANT_STEP = {F.STEP};
const FAMILY_WIDE = {numbers([f[1] for f in FAMILIES])};
const FAMILY_TALL = {numbers([f[2] for f in FAMILIES])};
// The table of slants, as art/slants.py says.
const FINE_P = {float(Q.TABLE_P[0])};
const FROM_P = {Q.TABLE_P[1]};
const MANY_P = {Q.TABLE_P[2]};
const FIRST_FINE_P = {float(Q.FIRST_TABLE_P[0])};
const FIRST_FROM_P = {Q.FIRST_TABLE_P[1]};
const FIRST_MANY_P = {Q.FIRST_TABLE_P[2]};
const FIRST_CUT = {Q.FIRST_CUT};
const SIDE_CUT = {Q.SIDE_CUT};
const LEAST_CUT = {Q.LEAST_CUT};
const GAP_CUT = {Q.GAP_CUT};
const FINE_Q = {float(Q.FINE_Q)};
const FROM_Q = {Q.FROM_Q};
const MANY_Q = {Q.MANY_Q};
const WALL_KINDS = {len(WALLS)};
const RAIL_WALL = {T.WALLS.index("rail")};
const STONES_WALL = {T.WALLS.index("stones")};
const FIRST_GATE = {FIRST_GATE};
const GATE_HALF = {numbers([GATES[n][0] / 2 for n in GATES])};
// Metres.
const WALL_HIGH = {numbers([w[0] for w in WALLS.values()])};
// By size, then kind.
const WALL_WIDE = {numbers([GATES[n][1 + s] if n in GATES else WALL_WIDE[s] for s in (0, 1) for n in WALLS])};
const WALL_TALL = {numbers([WALLS[n][1 + s] for s in (0, 1) for n in WALLS])};
const WALL_SLANTS = {numbers([slants(n, s) for s in (0, 1) for n in WALLS])};
const CAR_SHEET = {CAR_SHEET};
// Metres from the camera where the cars' pictures change from close to middling, and from those to far.
const CAR_SWAP_NEAR = {S.SWAPS[0]};
const CAR_SWAP_FAR = {S.SWAPS[1]};
const PLAYER_VIEWS_COVER_RADIANS = {math.radians(S.PLAYER[-1] + 0.6):.3f};
// The tints that paint the grey car: the player's, then the rivals'.
const PAINTS = {numbers(S.PAINTS)};
const ARROW_VIEWS = {things.index("arrow")};
const ARROW_LEFT_VIEWS = {things.index("arrow_left")};

function lightSheets() as Array<ResourceId> {{
    return [{refs(lights)}] as Array<ResourceId>;
}}

function carSheets() as Array<ResourceId> {{
    return [{refs(car_names)}] as Array<ResourceId>;
}}

function sheets() as Array<ResourceId> {{
    return [{refs(sheets)}] as Array<ResourceId>;
}}

function wallSheets() as Array<ResourceId> {{
    return [{refs(wall_names)}] as Array<ResourceId>;
}}

function spriteSheets() as Array<ResourceId> {{
    return [{refs(sprite_names)}] as Array<ResourceId>;
}}
""")
    icon = Image.open(S.file("car", S.PLAYER_SET, min(S.PLAYER, key=lambda yaw: abs(yaw - 21)))).convert("RGBA")
    icon = icon.crop(icon.getbbox())
    icon.thumbnail((58, 58), Image.LANCZOS)
    back = Image.open(KIT / "mountains.png").convert("RGBA").crop((520, 90, 640, 210)).resize((60, 60), Image.LANCZOS)
    back.paste(tuple(round(255 * c) for c in X.TARMAC) + (255,), (0, 40, 60, 60))
    back.alpha_composite(icon, (1, 36 - icon.height // 2))
    back.convert("RGB").save(T.APP / "resources" / "icon.png")
    print(f"quick lap {lap:.1f} s")


def render():
    S.SOURCE.mkdir(parents=True, exist_ok=True)
    jobs = S.SOURCE / "cars.json"
    jobs.write_text(json.dumps(S.car_jobs()))
    blender = ["blender", "-b", "-t", "4", "--factory-startup", "--python-exit-code", "1", "--python"]
    subprocess.run([*blender, T.APP / "art" / "car" / "car.py", "--", "--batch", jobs], check=True, stdout=subprocess.DEVNULL)
    subprocess.run([*blender, T.APP / "art" / "scenery.py"], check=True, stdout=subprocess.DEVNULL)


if __name__ == "__main__":
    if "--render" in sys.argv:
        render()
    main()
