# /// script
# dependencies = ["numpy", "pillow", "scipy"]
# ///
"""Turns the renders and the maps into the app's pictures, the level files and source/Baked.mc.

uv run demos/kitbash/art/bake.py [part or level number ...]
"""
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

import plan as K

APP = Path(__file__).resolve().parents[1]
PICTURES = APP / "resources" / "kit"
RAW = K.OUT / "raw"
NAMES = K.NAMES
# Which way the solid square lies from the viewer: north, south, east, west. Its left end, and the step along it.
SIDES = [((0, 1), (0, 0), (1, 0)), ((0, -1), (1, 1), (-1, 0)), ((1, 0), (0, 1), (0, -1)), ((-1, 0), (1, 0), (0, 1))]
# How much brighter a part's light pictures are than its own. Tints can only darken.
LIT_GAIN = 2.0
# How much more of one light than the other a pixel must catch to count as leaning to it. Less shows the plaster's grain as specks.
LEANS = 0.24
LEVELS = 8
FOGS = 8
BOOK_FILES = 3
# What a wall's rank has more for being below the floor that the eye is above, for being outside the rooms that the viewer is in, and for being across the line of the ramp's east side.
LOWER, OUTSIDE, ACROSS = 512, 256, 64
# The cellar's renders are this much too dark, as the lantern's tints can only darken.
STONE_GAIN = 1.38
# How many pixels a floor's picture goes on past its squares.
RIM = 12
SECTORS = 16
SOLID, FLOOR, GOO, EXIT, CRATE, RAMP, DOOR = 0, 1, 2, 3, 4, 5, 10
DOOR_KINDS = "DRLK"


def edges(farthest, nearest, step):
    """How far off each strip that the watch lays a floor or a ceiling in starts, and where the last one ends. The darker it is out there, the longer a strip may be."""
    out = [farthest]
    while out[-1] > nearest:
        out.append(out[-1] / (1 + step / min(1, max(0.24, 1.1 - 0.12 * out[-1]))))
    return out[:-1] + [nearest] if out[-2] > nearest * 1.03 else out[:-2] + [nearest]


FLOOR_EDGES, YARD_EDGES, CEILING_EDGES = edges(7.5, 0.64, 0.095), edges(11.0, 0.47, 0.1), edges(7.5, 0.86, 0.14)
# For a level under one roof, which the lantern lights only so far.
CELLAR_EDGES, ROOF_EDGES = edges(8.5, 0.47, 0.19), edges(8.5, 0.86, 0.2)
# As tall as anything that walks or flies, so that what is left out for being hidden has no head showing.
THING = 1.3
STACK = 2 * K.height("container")
# How much of the night's light falls on a wall that is north, south, east or west of the viewer.
MOONLIGHT = (0.85, 1.1, 1.3, 0.7)
LAMP = {"white": ([0.85, 0.8, 0.7], [1.0, 0.98, 0.9]), "red": ([1.0, 0.35, 0.2], [1.0, 0.45, 0.3]), "green": ([0.45, 0.95, 0.5], [0.7, 1.0, 0.7])}


def enter(level):
    """Every function below works on one level, and each level has its own process."""
    global ROWS, ZONES, HIGH, WIDE, LAMPS, FIRES, DOORS, DIM, NIGHT, PLATES, RAMP_SQUARES, ROOF, rng
    rng = np.random.default_rng(4)
    ROWS, ZONES = K.rows(level), K.zones(level)
    HIGH, WIDE = len(ROWS), len(ROWS[0])
    LAMPS = [(x + 0.5, y + 0.5, colour) for x, y, colour in level["lamps"]]
    DOORS = [(x, y) for y in range(HIGH) for x in range(WIDE) if at(x, y) in DOOR_KINDS]
    FIRES = [(x, y) for y in range(HIGH) for x in range(WIDE) if at(x, y) == "f"]
    RAMP_SQUARES = [(x, y) for y in range(HIGH) for x in range(WIDE) if ZONES[y][x] == "n"]
    ROOF = level.get("roof")
    DIM, NIGHT, PLATES = np.array(level["dim"]), np.array(level.get("night", level["dim"])), np.array(level["plates"])
    dark = [(x, y) for x, y, _ in level["lamps"] if not is_open(x, y)]
    assert not dark, f"{level['name']}: lamps inside walls at {dark}"


def at(x, y):
    return ROWS[y][x]


def is_open(x, y):
    return at(x, y) not in K.WALLS


def is_sky(x, y):
    return ZONES[y][x] in "_^n"


def is_raised(x, y):
    return ZONES[y][x] in "^U"


def is_water(x, y):
    return bool(ROOF) and at(x, y) == "~"


def is_ramp(x, y):
    return ZONES[y][x] == "n"


def height(x, y, v=0.5):
    """Of the floor of a square, `v` of the way north across it."""
    if is_ramp(x, y):
        return K.RAISED * (y + v - RAMP_SQUARES[0][1]) / (RAMP_SQUARES[-1][1] + 1 - RAMP_SQUARES[0][1])
    return K.RAISED if is_raised(x, y) else 0.0


def is_fenced(x, y, dx):
    """Whether a low wall stands between a square and the one beside it: along a ramp's sides."""
    return dx != 0 and is_ramp(x, y) != is_ramp(x + dx, y) and is_open(x, y) and is_open(x + dx, y)


def ceiling(x, y):
    if ROOF:
        return ROOF
    return None if is_sky(x, y) else height(x, y) + K.WALL


def lies_across(x, y):
    """Whether a door is walked through from south to north."""
    return not is_open(x - 1, y) and not is_open(x + 1, y)


def light_at(x, y, moon=1.0):
    """Colour of the light at a point, from the lamps it can see and the nukage."""
    if ROOF:
        return np.ones(3)
    out = NIGHT * moon if is_sky(int(x), int(y)) else DIM.copy()
    for lx, ly, colour in LAMPS:
        d2 = (x - lx) ** 2 + (y - ly) ** 2
        if d2 < 25 and clear(x, y, lx, ly):
            out = out + np.array(LAMP[colour][0]) / (1 + 0.55 * d2)
    for j, row in enumerate(ROWS):
        for i, c in enumerate(row):
            if c in "~X":
                d2 = (x - i - 0.5) ** 2 + (y - j - 0.5) ** 2
                if d2 < 12 and clear(x, y, i + 0.5, j + 0.5):
                    out = out + np.array([0.02, 0.17, 0.02] if c == "~" else [0.05, 0.22, 0.30]) / (0.6 + d2)
    return np.clip(out, 0, 1)


def clear(x0, y0, x1, y1):
    n = int(math.hypot(x1 - x0, y1 - y0) * 5) + 1
    return all(is_open(int(x0 + (x1 - x0) * k / n), int(y0 + (y1 - y0) * k / n)) for k in range(1, n))


def edge(x, y, side):
    """The walls between an open square and the one beside it: part, how high its foot is, and whether it can hide something on the raised floor."""
    dx, dy = SIDES[side][0]
    c, sky, up = at(x + dx, y + dy), is_sky(x, y), is_raised(x, y)
    if ROOF:
        if c in K.WALLS:
            return [("ashlar", K.RAISED, True)] if up else [(K.PARTS[c], 0.0, False)]
        if is_fenced(x, y, dx):
            assert dx == (1 if is_ramp(x, y) else -1), "a flight's open side is its east one"
            return [("flight", 0.0, False)] * (not is_ramp(x, y)) + [("rail", 0.0, False)]
        return [("footing", 0.0, False)] if not up and is_raised(x + dx, y + dy) and not is_ramp(x, y) else []
    if c in K.WALLS:
        if not sky:
            return [(K.PARTS[c], height(x, y), up)]
        if c == "F" and not up:
            return [("ledge", 0.0, False), ("bulwark", K.RAISED, True)]
        if c == "Q":
            return [("container", 0.0, False), ("container", K.RAISED, True)]
        return [("ledge", 0.0, False)] * (at(x, y) == "=") + [("bulwark", height(x, y) if up else 0.0, up)]
    out = [("ledge", 0.0, False)] if at(x, y) == "=" and c != "=" and is_raised(x + dx, y + dy) else []
    if c == "c" and at(x, y) != "c":
        out.append(("crate", height(x, y), up))
    if sky and not is_sky(x + dx, y + dy):
        out.append(("lintel", ceiling(x + dx, y + dy), is_raised(x + dx, y + dy)))
    if is_fenced(x, y, dx):
        out.append(("ledge", 0.0, False))
    elif not up and is_raised(x + dx, y + dy) and not is_ramp(x, y):
        out.append(({"=": "girder", "C": "container"}.get(c, "ledge"), 0.0, False))
    return out


def faces():
    out = []
    for y in range(1, HIGH - 1):
        for x in range(1, WIDE - 1):
            if not is_open(x, y):
                continue
            for side, ((dx, dy), (ax, ay), _) in enumerate(SIDES):
                for part, base, over in edge(x, y, side):
                    light = light_at(x + 0.5 + dx * 0.3, y + 0.5 + dy * 0.3, MOONLIGHT[side])
                    out.append(dict(cells=[(x, y)], side=side, x=x + dx + ax, y=y + dy + ay, part=NAMES.index(part), light=light, base=base, top=base + K.height(part), over=over, slope=is_ramp(x, y)))
    return joined(out)


# What a fire adds to the floor and the ceiling around it.
FIRELIGHT = np.array([1.7, 0.75, 0.1])

# How many squares of wall one picture may cover.
JOINS = {"bulwark": 2, "ledge": 2, "container": 2, "flight": 3, "rail": 3}


def joined(faces):
    """Joins squares of wall in line into one, where the part is made to be stretched, as the watch's time goes by the number of walls."""
    out, taken = [], set()
    # What lies across the line of the ramp's east side is drawn at another time.
    alike = lambda f, g: f["slope"] == g["slope"] and not (RAMP_SQUARES and (f["cells"][0][0] > RAMP_SQUARES[-1][0]) != (g["cells"][0][0] > RAMP_SQUARES[-1][0]))
    place = {(f["cells"][0], f["side"], f["part"], f["base"]): i for i, f in enumerate(faces)}
    for i, f in enumerate(faces):
        if i in taken:
            continue
        along = SIDES[f["side"]][2]
        run = [i]
        # From the left end of the run on, so that pairs start where the wall does.
        find = lambda j, way: place.get((tuple(c + way * a for c, a in zip(faces[j]["cells"][0], along)), f["side"], f["part"], f["base"]))
        most = JOINS.get(NAMES[f["part"]], 1)
        if most > 1:
            while (before := find(run[0], -1)) is not None and before not in taken and alike(faces[before], f):
                run.insert(0, before)
            while (after := find(run[-1], 1)) is not None and after not in taken and alike(faces[after], f):
                run.append(after)
        for at in range(0, len(run), most):
            some = [faces[j] for j in run[at:at + most]]
            out.append({**some[0], "cells": [c for g in some for c in g["cells"]], "light": np.mean([g["light"] for g in some], 0)})
        taken.update(run)
    return out


# How far from anywhere in the viewer's square a wall must be to be drawn two squares at a time.
PAIRS_FROM = 2.2


def paired(walls):
    """Adds, for walls beside each other, one that is both. Returns the two for each."""
    place = {(f["cells"][0], f["side"], f["part"], f["base"]): i for i, f in enumerate(walls)}
    pairs, taken = {}, set()
    for i, f in enumerate(list(walls)):
        along = SIDES[f["side"]][2]
        after = place.get((tuple(c + a for c, a in zip(f["cells"][0], along)), f["side"], f["part"], f["base"]))
        if NAMES[f["part"]] not in K.PAIRS or after is None or {i, after} & taken or f["slope"] != walls[after]["slope"]:
            continue
        taken |= {i, after}
        pairs[len(walls)] = i, after
        walls.append({**f, "part": NAMES.index(K.PAIRS[NAMES[f["part"]]]), "cells": f["cells"] + walls[after]["cells"]})
    return pairs


def away(cell, f):
    """The least from anywhere in a square to a wall."""
    (ax, ay), long = SIDES[f["side"]][2], len(f["cells"])
    xs, ys = sorted((f["x"], f["x"] + ax * long)), sorted((f["y"], f["y"] + ay * long))
    gap = lambda low, high, at: max(low - at - 1, at - high, 0)
    return math.hypot(gap(*xs, cell[0]), gap(*ys, cell[1]))


LOOKS = 420


def looks():
    """For each direction, the headings, in eighths of a turn, whose 90 degree view takes it in: one bit for each, then the least and the most of a distance that way that is depth."""
    out = []
    for k in range(LOOKS):
        a, bits, depths = 2 * math.pi * (k + 0.5) / LOOKS, 0, []
        for h in range(SECTORS):
            off = abs((a - (h + 0.5) * 2 * math.pi / SECTORS + math.pi) % (2 * math.pi) - math.pi)
            if off < math.pi / 4 + math.pi / SECTORS + 0.03:
                bits |= 1 << h
                depths.append((h, math.cos(min(math.pi / 4, off + math.pi / SECTORS)), math.cos(max(0, off - math.pi / SECTORS))))
        out.append((math.sin(a), math.cos(a), bits, depths))
    return out


LOOK = looks()
LOW, UP, SLOPE, CEILING, HIGH_CEILING, DECK = range(6)


class Seen:
    """What some place in one square can see, with the headings that show it.

    A face also has the doors that a line to it meets first: bit 0 for none, bit 1 for the first door, and so on. A floor or ceiling has the depths it is seen at, first through shut doors only and then through open ones.
    """
    def __init__(self, cell):
        self.faces, self.squares = {}, {cell}
        self.depths = {}
        self.sky = 0
        # The faces that show upside down in water, with the headings.
        self.mirrored = {}

    def show(self, face, headings, through):
        old = self.faces.get(face, (0, 0))
        self.faces[face] = old[0] | headings, old[1] | through

    def lay(self, plane, near, far, depths, through):
        for h, least, most in depths:
            for key in ((plane, h, True), (plane, h, False)) if through == 1 else ((plane, h, False),):
                old = self.depths.get(key, (99, 0))
                self.depths[key] = min(old[0], near * least), max(old[1], far * most)


def floor_of(x, y):
    return SLOPE if is_ramp(x, y) else DECK if is_deck(x, y) else UP if is_raised(x, y) else LOW


def roof_of(x, y):
    return HIGH_CEILING if is_raised(x, y) and not ROOF else CEILING


def is_deck(x, y):
    """Whether it is part of the raised floor outside that can be walked on. It is narrow, so the watch itself finds the few strips it shows in."""
    return is_raised(x, y) and is_sky(x, y) and at(x, y) != "C"


def decks():
    """The decks as rectangles, each as long as it can be from west to east: left, foot, right and top."""
    out = []
    for y in range(HIGH):
        row = [x for x in range(WIDE) if is_open(x, y) and is_deck(x, y)]
        out += [[row[0], y, row[-1] + 1, y + 1]] if row else []
    return out


def seen_from(cell, index):
    seen = Seen(cell)
    for ox in (0.02, 0.35, 0.65, 0.98):
        for oy in (0.02, 0.35, 0.65, 0.98):
            for look in LOOK:
                follow(seen, cell, ox, oy, look, index)
    return seen


def follow(seen, cell, ox, oy, look, index):
    dx, dy, headings, depths = look
    eye = height(*cell, oy) + K.EYE
    px, py, (x, y), through, t = cell[0] + ox, cell[1] + oy, cell, 1, 0.0
    tx, ty = (((dx > 0) + x - px) / dx if dx else 9e9), (((dy > 0) + y - py) / dy if dy else 9e9)
    # The steepest line of sight that something low has already hidden, and the least steep one that something above has.
    hidden, roofed = -9e9, 9e9
    wet = []
    for _ in range(60):
        end = min(tx, ty)
        # A bridge is open underneath.
        under = at(x, y) == "=" and eye < K.RAISED
        # What is farther shows over stacked containers.
        stack = at(x, y) == "Q"
        lies = [STACK if stack else 0.0 if under else height(x, y, py + dy * s - y) for s in (t, end)]
        start, last = (lies[0] - eye) / max(t, 0.01), (lies[1] - eye) / end
        if last > hidden and not stack:
            # Rising floors are seen from where they pass the line of sight that hides their foot.
            near = t if start >= hidden else t + (end - t) * (hidden - start) / (last - start)
            seen.lay(LOW if under else floor_of(x, y), near, end, depths, through)
        hidden = max(hidden, start, last)
        over = ceiling(x, y)
        if over is None:
            seen.sky |= headings if roofed > 0 else 0
        elif over > eye:
            first, last = (over - eye) / max(t, 0.01), (over - eye) / end
            if last < roofed and first > hidden:
                seen.lay(roof_of(x, y), max(t, (over - eye) / roofed), end, depths, through)
            roofed = min(roofed, last)
        if is_water(x, y):
            wet.append((t, end))
        t = end
        if tx < ty:
            side, nx, ny, tx = (2 if dx > 0 else 3), x + (1 if dx > 0 else -1), y, tx + abs(1 / dx)
        else:
            side, nx, ny, ty = (0 if dy > 0 else 1), x, y + (1 if dy > 0 else -1), ty + abs(1 / dy)
        rises = hidden
        for f, base, top, part in index.get((x, y, side), ()):
            if (top - eye) / t > hidden and (base - eye) / t < roofed:
                seen.show(f, headings, through)
            if part not in K.OPEN and any(near < t * eye / (eye + base) and far > t * eye / (eye + top) for near, far in wet):
                seen.mirrored[f] = seen.mirrored.get(f, 0) | headings
            if part == "lintel":
                roofed = min(roofed, (base - eye) / t)
            elif part not in K.OPEN:
                rises = max(rises, (top - eye) / t)
        hidden = rises
        if not is_open(nx, ny) and at(nx, ny) != "Q":
            return
        x, y = nx, ny
        if hidden >= roofed:
            return
        if at(x, y) == "Q":
            continue
        ground = 0.0 if at(x, y) == "=" and eye < K.RAISED else height(x, y)
        if (ground + THING - eye) / t > hidden or (ground + THING - eye) / min(tx, ty) > hidden:
            seen.squares.add((x, y))
        if (x, y) in DOORS and through == 1:
            # The door hangs in the middle of its square, so the walls beside it show in front of it.
            for beside in (2, 3) if lies_across(x, y) else (0, 1):
                for f, *_ in index[x, y, beside]:
                    seen.show(f, headings, through)
            # What lies before a shut door is in sight too.
            middle = (y + 0.5 - py) / dy if lies_across(x, y) else (x + 0.5 - px) / dx
            before = min(tx, ty, middle)
            if (height(x, y) - eye) / before > hidden:
                seen.lay(floor_of(x, y), t, before, depths, through)
            if ceiling(x, y) is not None and ceiling(x, y) > eye and (ceiling(x, y) - eye) / before < roofed:
                seen.lay(roof_of(x, y), t, before, depths, through)
            through = 2 << DOORS.index((x, y))


def bands(depths, edges, drop=0):
    """Which strips show what lies between two depths, as seen from `drop` squares above: the first one's number and the last one's, plus one, times 64."""
    if depths is None:
        return 0
    near, far = depths
    first = max(0, sum(e >= far + 0.02 for e in edges) - 1)
    end = min(len(edges) - 1, sum(e > max(drop, near - 0.02) for e in edges))
    return first | end << 6 if end > first else 0


def tile_noise(n, grain, amount):
    a = gaussian_filter(rng.standard_normal((n, n)), grain, mode="wrap")
    return a / a.std() * amount


def plates_of(p, xx, yy, kind):
    """Three squares of paving, unlit."""
    edge = np.minimum.reduce([xx, yy, 1 - xx, 1 - yy])
    out = []
    for _ in range(3):
        n = tile_noise(p, 0.7, 0.05) + tile_noise(p, 5, 0.05)
        if kind == "ceiling":
            half = np.minimum.reduce([xx % 0.5, yy % 0.5, 0.5 - xx % 0.5, 0.5 - yy % 0.5])
            shade = 0.44 + n - 0.16 * (half < 0.03) + 0.04 * ((half > 0.03) & (half < 0.07))
        elif kind == "flags":
            # Four slabs of two sizes, each of its own shade.
            u, v = np.where(yy < 0.5, xx, (xx + 0.38) % 1), yy % 0.5
            left = u < 0.6
            slab = np.minimum.reduce([np.where(left, u, u - 0.6), np.where(left, 0.6 - u, 1 - u), v, 0.5 - v])
            tone = rng.uniform(-0.07, 0.07, 4)[(yy < 0.5) * 2 + left]
            shade = 0.62 + 0.8 * n + tone - 0.2 * np.exp(-(slab / 0.03) ** 2) + 0.05 * ((slab > 0.05) & (slab < 0.08))
        elif kind == "vaulting":
            slab = np.minimum.reduce([xx, 1 - xx, yy % 0.5, 0.5 - yy % 0.5])
            shade = 0.5 + 0.7 * n - 0.12 * np.exp(-(slab / 0.035) ** 2)
            beam = abs(yy - 0.5) < 0.11
            grain = gaussian_filter(rng.standard_normal((p, p)), (0.6, 6), mode="wrap")
            shade = np.where(beam, 0.42 + 0.5 * grain - 0.12 * (abs(yy - 0.5) > 0.07), shade)
        elif kind == "yard":
            joint = np.minimum(xx, 1 - xx) < 0.02
            shade = 0.50 + n - 0.14 * joint - 0.14 * (np.minimum(yy, 1 - yy) < 0.02)
        elif kind == "grating":
            u, v = (xx + yy) * 4 % 1, (xx - yy) * 4 % 1
            tread = (abs(u - 0.5) < 0.14) & (abs(v - 0.5) < 0.36)
            shade = 0.47 + 0.6 * n + 0.13 * tread - 0.2 * (edge < 0.03)
        else:
            shade = 0.56 + n - 0.15 * (edge < 0.025) + 0.05 * ((edge > 0.025) & (edge < 0.055))
            shade = shade - 0.2 * (np.hypot(np.minimum(xx, 1 - xx) - 0.12, np.minimum(yy, 1 - yy) - 0.12) < 0.035)
        out.append(shade[..., None] * PLATES)
    return out


def shows(plane, x, y):
    """Whether a square of the map belongs in a plane's picture."""
    if not is_open(x, y):
        return False
    if ROOF and plane == CEILING:
        return True
    if plane in (CEILING, HIGH_CEILING):
        return not is_sky(x, y) and is_raised(x, y) == (plane == HIGH_CEILING)
    return is_raised(x, y) if plane == UP else not is_raised(x, y) or at(x, y) == "="


def box(plane):
    """The squares a plane's picture covers: left, foot, right and top."""
    cells = [(x, y) for y in range(HIGH) for x in range(WIDE) if shows(plane, x, y)]
    xs, ys = [x for x, _ in cells], [y for _, y in cells]
    return (min(xs), min(ys), max(xs) + 1, max(ys) + 1) if cells else None


def solid_rim(p, left, foot, shape):
    """Which pixels of a plane's picture lie in walls."""
    ys, xs = (np.arange(n) - RIM for n in shape[:2])
    return np.array([[not is_open(min(max(left + x // p, 0), WIDE - 1), min(max(foot + y // p, 0), HIGH - 1)) for x in xs] for y in ys])


def water_box():
    """The box round the water."""
    wet = [(x, y) for y in range(HIGH) for x in range(WIDE) if is_water(x, y)]
    return [min(x for x, _ in wet), min(y for _, y in wet), max(x for x, _ in wet) + 1, max(y for _, y in wet) + 1] if wet else []


def banks():
    """The longer edges between water and floor: where each starts, and how far on it goes east and north. A line along each costs about 0.7 ms."""
    dry = lambda x, y: is_open(x, y) and not is_water(x, y)
    out = []
    for across in (0, 1):
        at_ = lambda line, i: (i, line) if across else (line, i)
        for line in range(1, HIGH if across else WIDE):
            run = 0
            for i in range((WIDE if across else HIGH) + 1):
                here, there = at_(line, i), at_(line - 1, i)
                if max(here[0], there[0]) < WIDE and max(here[1], there[1]) < HIGH and (is_water(*here) and dry(*there) or is_water(*there) and dry(*here)):
                    run += 1
                elif run:
                    if run > 1:
                        out.append([*at_(line, i - run), *((run, 0) if across else (0, run))])
                    run = 0
    return out


def ground(p, plane):
    """A floor or a ceiling, seen from above with north up, lit. Where another plane is, it is see-through."""
    left, foot, right, head = box(plane)
    top = plane in (CEILING, HIGH_CEILING)
    picture = np.zeros((HIGH * p, WIDE * p, 4))
    holes = np.zeros((HIGH * p, WIDE * p), bool)
    yy, xx = np.mgrid[0:p, 0:p] / p
    paving = {kind: plates_of(p, xx, yy, kind) for kind in (("vaulting" if ROOF else "ceiling",) if top else ("flags",) if ROOF else ("floor", "yard", "grating"))}
    lamps = {(int(x), int(y)): colour for x, y, colour in LAMPS}
    for y in range(foot, head):
        for x in range(left, right):
            if not shows(plane, x, y):
                continue
            c = at(x, y)
            under = c == "=" and plane == LOW
            c = "~" if under else c
            kind = "vaulting" if ROOF and top else "flags" if ROOF else "ceiling" if top else "floor" if not is_sky(x, y) else "grating" if is_raised(x, y) or is_ramp(x, y) else "yard"
            base = paving[kind][(x * 7 + y * 3) % 3].copy()
            points = np.linspace(0, 1, 5)
            corner = np.array([[light_at(min(max(x + u, x + 0.02), x + 0.98), min(max(y + v, y + 0.02), y + 0.98)) for u in points] for v in points])
            fine = np.stack([np.array(Image.fromarray(corner[..., k].astype(np.float32)).resize((p, p), Image.BILINEAR)) for k in range(3)], -1)
            if ROOF:
                for i, j in FIRES:
                    fine *= 1 + np.exp(-((x + xx - i - 0.5) ** 2 + (y + yy - j - 0.5) ** 2) / 1.6)[..., None] * FIRELIGHT
            dark = np.ones((p, p))
            rim = np.zeros((p, p), bool)
            for (dx, dy), d in (((-1, 0), xx), ((1, 0), 1 - xx), ((0, -1), yy), ((0, 1), 1 - yy)):
                beside = at(x + dx, y + dy)
                step = 0 if beside in K.WALLS or is_ramp(x, y) or is_ramp(x + dx, y + dy) else height(x + dx, y + dy) - height(x, y)
                if ROOF and top and beside not in K.WALLS:
                    continue
                if beside in K.WALLS + "c" or c == "c" or step > 0 or is_fenced(x, y, dx):
                    dark *= 1 - 0.45 * np.exp(-d * 7)
                if step < 0 and not ROOF:
                    rim |= d < 0.1
                if not top and is_water(x + dx, y + dy) and not is_water(x, y):
                    base = base * np.where(d < 0.03, 0.45, np.where(d < 0.14, 1.25, 1))[..., None]
            base *= (fine * 1.15) * dark[..., None]
            if (x, y) in lamps and (top or is_sky(x, y)):
                bright = np.array(LAMP[lamps[x, y]][1])
                size = 0.3 if top else 0.14
                inside = (abs(xx - 0.5) < size) & (abs(yy - 0.5) < size)
                base[(abs(xx - 0.5) < size + 0.06) & (abs(yy - 0.5) < size + 0.06)] = 0.16
                base[inside] = bright
            if not top and is_water(x, y):
                holes[y * p:(y + 1) * p, x * p:(x + 1) * p] = True
            elif not top and c == "~":
                n = tile_noise(p, 2.0, 1.0) + tile_noise(p, 5, 0.8)
                goo = np.stack([0.16 + 0.10 * n, 0.62 + 0.16 * n, 0.08 + 0.03 * n], -1)
                goo[n > 1.7] = [0.75, 1.0, 0.35]
                shore = np.zeros((p, p), bool)
                for (dx, dy), d in (((-1, 0), xx), ((1, 0), 1 - xx), ((0, -1), yy), ((0, 1), 1 - yy)):
                    if at(x + dx, y + dy) not in "~=":
                        shore |= d < 0.1
                goo[shore] = [0.42, 0.27, 0.13]
                base = goo * (0.45 if under else 1)
            elif rim.any():
                stripe = ((xx + yy) * 5 % 1) < 0.5
                base[rim & stripe] = np.array([0.95, 0.68, 0.12]) * fine[rim & stripe].clip(0.45, 1)
                base[rim & ~stripe] = 0.1
            if not top and c == "X" and ROOF:
                plank = np.minimum(xx % 0.2, 0.2 - xx % 0.2)
                hatch = np.maximum(abs(xx - 0.5), abs(yy - 0.5))
                wood = np.array([0.62, 0.42, 0.24]) * (0.8 + 0.8 * tile_noise(p, 1.0, 0.12) - 0.4 * (plank < 0.02))[..., None]
                base[hatch < 0.44] = [0.1, 0.09, 0.08]
                base[hatch < 0.4] = wood[hatch < 0.4]
                base[(abs(abs(yy - 0.5) - 0.24) < 0.04) & (hatch < 0.4)] = 0.3
            elif not top and c == "X":
                ring = np.maximum(abs(xx - 0.5), abs(yy - 0.5))
                base[ring < 0.44] = [0.05, 0.12, 0.17]
                base[(ring % 0.16 < 0.06) & (ring < 0.44)] = [0.35, 0.95, 1.0]
            if not top and c in "DRL":
                stripe = ((xx + yy) * 6 % 1) < 0.5
                band = abs((yy if lies_across(x, y) else xx) - 0.5) < 0.22
                base[band & stripe] = np.array([0.8, 0.08, 0.06] if c == "R" else [0.7, 0.52, 0.1]) * 0.8
                base[band & ~stripe] = 0.12
            picture[y * p:(y + 1) * p, x * p:(x + 1) * p] = np.dstack([base, np.ones((p, p))])
    crop = slice(foot * p, head * p + 2 * RIM), slice(left * p, right * p + 2 * RIM)
    picture = np.pad(picture, ((RIM, RIM), (RIM, RIM), (0, 0)))[crop]
    holes = np.pad(holes, RIM)[crop]
    # What lies past the squares shows where a wall's foot is rounded the other way, so it goes on in their colours.
    away, near = distance_transform_edt(picture[..., 3] == 0, return_indices=True)
    over = plane == UP or top and bool(RAMP_SQUARES) and not ROOF
    solid = solid_rim(p, left, foot, picture.shape)
    if ROOF:
        # The walls beside the flight are drawn before the landing, so its rim must not run into them.
        first, last = (int(RIM + (j - foot) * p) for j in (RAMP_SQUARES[0][1], RAMP_SQUARES[-1][1] + 1))
        solid[max(first, 0):last] = False
    wide = away <= (RIM if not over else np.where(solid, RIM, 1))
    picture = np.where(wide[..., None], picture[near[0], near[1]], 0)
    if holes.any():
        picture[holes[near[0], near[1]]] = 0
    elif not over:
        picture = picture[..., :3]
    return np.clip(picture[::-1], 0, 1)


def save(a, name):
    Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(PICTURES / name, optimize=True)


def raw(part, k):
    return np.asarray(Image.open(RAW / f"{part}-{k:02d}.png")).astype(float) / 255


def render(part, k):
    """One render, with no gaps at its rim."""
    a = raw(part, k)
    # Rounded edges leave gaps at the rim, which take the colour next to them.
    near = distance_transform_edt(a[..., 3] < 0.99, return_distances=False, return_indices=True)
    return a[near[0], near[1], :3]


def small(a, w, h):
    return np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((w, h), Image.BOX)) / 255


def outline(part, k, w, h):
    """Which pixels lie inside the wall's four corners."""
    top, foot = K.height(part) - K.EYE, K.EYE
    slant = K.SLANTS[k]
    near = min(1, slant)
    s = (np.arange(w) + 0.5) / w
    tall = near * (1 + (1 / slant - 1) * s)
    level = h * top / (top + foot)
    rows = np.arange(h)[:, None] + 0.5
    return (rows > level - tall * level - 0.6) & (rows < level + tall * (h - level) + 0.6)


def fades(part, k, w):
    """How much of the lantern's light each column of a cellar wall gets, against its nearer end. Where one is seen along its length the watch does half of that itself, as its tints can't pass white."""
    if part not in K.CELLAR:
        return 1
    slant = K.SLANTS[k]
    away = min(1, slant) * (1 + (1 / slant - 1) * (np.arange(w) + 0.5) / w)
    return (away ** (K.FALL / (2 if k in (0, 2 * K.MOST) else 1)))[None, :, None] * STONE_GAIN


def holes(part, k, w, h):
    return small(raw(part, k)[..., 3], w, h) > 0.4


def cut(part, k):
    """One render, made small, with the hole outside its four corners cut exactly."""
    a = render(part, k)
    out = []
    for w, h in K.SIZES:
        h = K.tall(part, h)
        solid = outline(part, k, w, h)
        if part in K.OPEN:
            solid = solid & holes(part, k, w, h)
        out.append(np.dstack([np.clip(small(a, w, h) * fades(part, k, w), 0, 1) * solid[..., None], solid]))
    return out


def shines(part, k):
    """What light from the left end of a wall catches, then from its right one. The rest is see-through.

    A pixel is either there or not, as the watch's 16-bit buffers promise only one bit of alpha.
    """
    w, h = K.LIT_SIZE[0], K.tall(part, K.LIT_SIZE[1])
    colour = small(render(part, k), w, h) * fades(part, k, w)
    if part in K.CELLAR:
        colour = colour / STONE_GAIN
    lean = small(np.asarray(Image.open(RAW / f"relief-{part}-{k:02d}.png").convert("RGB")) / 255, w, h) ** 2.2
    solid = outline(part, k, w, h)
    if part == "flight":
        solid = solid & holes(part, k, w, h)
    out = []
    for much in (lean[..., 0] - lean[..., 1], lean[..., 1] - lean[..., 0]):
        shown = solid & (much > LEANS)
        # The least of it is hardly brighter than the wall around it, so that a round pipe shades off smoothly.
        steep = np.clip((much - LEANS) / 0.5, 0, 1)[..., None]
        bright = np.clip(colour * LIT_GAIN * (0.8 + 0.4 * steep) + 0.2 * steep, 0, 1)
        out.append(np.dstack([bright * shown[..., None], shown]))
    return out


def shape(part):
    for size, many in enumerate(zip(*(cut(part, k) for k in range(len(K.SLANTS))))):
        for sheet in range(3):
            if size > 0 or part not in K.SLIGHT:
                save(np.concatenate(many[sheet * 7:sheet * 7 + 7], 1), f"{part}-{size}{sheet}.png")
    if part not in K.SLIGHT:
        left, right = zip(*(shines(part, k) for k in range(0, len(K.SLANTS), K.LIT_EVERY)))
        save(np.concatenate([np.concatenate(left, 1), np.concatenate(right, 1)]), f"{part}-lit.png")


def thing(names, wide):
    """Pictures of one thing in its poses, cut to the same box. Returns their size."""
    solid = np.max([np.asarray(Image.open(RAW / f"{n}.png"))[..., 3] > 100 for n in names], 0)
    y, x = np.nonzero(solid)
    box = x.min(), y.min(), x.max() + 1, y.max() + 1
    size = wide, round(wide * (box[3] - box[1]) / (box[2] - box[0]))
    for n in names:
        a = np.asarray(Image.open(RAW / f"{n}.png").crop(box).resize(size, Image.BOX)).astype(float) / 255
        solid = a[..., 3] > 0.5
        save(np.dstack([a[..., :3] * solid[..., None], solid]), f"{n}.png")
    return size


STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def leads(x, y, dx, dy):
    """Whether anyone can walk from a square to the one beside it, doors aside."""
    if not is_open(x + dx, y + dy) or at(x + dx, y + dy) in "cCf" or is_water(x + dx, y + dy) or is_fenced(x, y, dx):
        return False
    here, there = (height(x, y, 0.5 + dy / 2), height(x + dx, y + dy, 0.5 - dy / 2))
    return there - here < 0.1


def reached(start, shut):
    """The squares a player can walk to."""
    seen, todo = {start}, [start]
    while todo:
        x, y = todo.pop()
        for dx, dy in STEPS:
            q = x + dx, y + dy
            if q not in seen and leads(x, y, dx, dy) and not (shut and at(*q) in "RK"):
                seen.add(q)
                todo.append(q)
    return seen


def check(name, spots):
    start = next(q for c, q in spots if c == "@")
    early, late = reached(start, True), reached(start, False)
    assert all(q in early for c, q in spots if c == "k"), f"{name}: the key is behind its own door"
    assert all(q in late for c, q in spots), f"{name}: something can't be reached: {[(c, q) for c, q in spots if q not in late]}"
    assert all("X" in [at(*q) for q in reached(spot, False)] for spot in late), f"{name}: there is no way out of somewhere"
    assert not any(c == "X" and q in early for c, q in spots) or not any(c == "R" for c, _ in spots), f"{name}: the way out needs no key"


def quantised(lights, many):
    """A few colours of light, and the nearest of them for each face."""
    colours = lights[np.linspace(0, len(lights) - 1, many).astype(int)]
    for _ in range(30):
        nearest = np.linalg.norm(lights[:, None] - colours[None], axis=2).argmin(1)
        colours = np.array([lights[nearest == k].mean(0) if (nearest == k).any() else colours[k] for k in range(many)])
    return colours, nearest


def is_upper(x, y):
    """Whether the eye is above the raised floor there. The low end of a ramp isn't."""
    return is_raised(x, y) or is_ramp(x, y) and height(x, y, 0.05) + K.EYE > K.RAISED - 0.05


def book_task(task):
    """Every square is a task of its own, so that the longest level doesn't wait for one process."""
    global INDEXED
    n, cell = task
    if INDEXED[0] != n:
        enter(K.LEVELS[n])
        single = faces()
        found = indexed(single)[1]
        pairs = paired(single)
        INDEXED = n, single, found, pairs
    return books(cell, *INDEXED[1:])


INDEXED = (None,)


def indexed(walls):
    index = {}
    for i, f in enumerate(walls):
        for cell in f["cells"]:
            index.setdefault((*cell, f["side"]), []).append((i, f["base"], f["top"], NAMES[f["part"]]))
    return walls, index


def books(cell, walls, index, pairs):
    """For each heading, what the watch draws from a square: six numbers that say which strips, and how many walls come before the ramp, the raised floor and the ceiling, then the walls.

    A wall's rank is twice how many squares away it is, and one more on the raised floor, so that what stands up there comes before the ledge in front of it. Whatever lies across the line of the ramp's east side from the viewer is farther than all that doesn't, or a ramp and a ledge as long could each hide a part of the other.

    From above the raised floor, everything lower is drawn first, then that floor, then what stands on it. A sight line from above can't come back up through it, so that is right wherever they are. On the ramp itself, nothing is nearer than the ramp. From inside, a ceiling hides the top of what is outside.
    """
    x, y = cell
    seen, upper = seen_from(cell, index), is_upper(x, y)

    def rank(squares, over=False):
        across = RAMP_SQUARES and any((i > RAMP_SQUARES[-1][0]) != (x > RAMP_SQUARES[-1][0]) for i, _ in squares)
        away = max(2 * (abs(i - x) + abs(j - y)) + is_raised(i, j) for i, j in squares)
        over = over or is_ramp(x, y) and all(is_ramp(*q) for q in squares)
        return away + LOWER * (upper and not over) + OUTSIDE * (not is_sky(x, y) and (is_sky(*squares[0]) or is_raised(*squares[0]) != is_raised(x, y))) + ACROSS * bool(across and not (upper and over))

    ranks = [rank(RAMP_SQUARES if f["slope"] else f["cells"], f["over"]) for f in walls]
    laid = CELLAR_EDGES if ROOF else YARD_EDGES if RAMP_SQUARES else FLOOR_EDGES
    far = {pair: two for pair, two in pairs.items() if away(cell, walls[pair]) > PAIRS_FROM}
    stands = K.EYE + height(x, y, 0.02)
    out = []
    for h in range(SECTORS):
        shown = {f: seen.faces[f][1] for f in seen.faces if seen.faces[f][0] >> h & 1}
        for pair, (one, other) in far.items():
            if one in shown and other in shown:
                shown[pair] = shown.pop(one) | shown.pop(other)
        through = shown
        shown = sorted(shown, key=lambda f: -ranks[f])
        sloping = seen.depths.get((SLOPE, h, False))
        # The ramp lies on its own squares' walls, and on all that is beyond them.
        if sloping:
            on_ramp = rank(RAMP_SQUARES)
            shown = sorted(shown, key=lambda f: (-ranks[f], not walls[f]["slope"]))
            ramp_at = sum(ranks[f] > on_ramp or walls[f]["slope"] for f in shown)
        lower, outside = (sum(ranks[f] >= least for f in shown) for least in (LOWER, OUTSIDE))
        lay = lambda plane, shut: seen.depths.get((plane, h, shut))
        floor = lambda plane, shut, eye: bands(lay(plane, shut), laid, eye)
        if ROOF and sloping:
            # The floor goes on under the first step, and however far off a flight is, some of it shows.
            low = lay(LOW, False) or sloping
            seen.depths[LOW, h, False] = seen.depths[LOW, h, True] = min(low[0], sloping[0]), max(low[1], sloping[1])
        roofs = {plane: [bands(lay(plane, shut), ROOF_EDGES if ROOF else CEILING_EDGES, ROOF - K.EYE - height(x, y, 0.98) if ROOF else K.WALL - K.EYE) for shut in (True, False)] for plane in (HIGH_CEILING, CEILING)}
        strips = lambda plane: (roofs[plane][1] >> 6) - (roofs[plane][1] & 63)
        high = strips(HIGH_CEILING) > strips(CEILING)
        roof = roofs[HIGH_CEILING if high else CEILING]
        low_seen = lay(LOW, False)
        flags = (seen.sky >> h & 1) | bool(low_seen or sloping) << 1 | upper << 2 | bool(high) << 3 | (ramp_at if sloping else 0) << 4 | lower << 14 | (outside if roof[1] and not is_sky(x, y) else 0) << 24
        if not is_sky(x, y) and lay(DECK, False):
            wide = [d for d in (lay(UP, False), lay(DECK, False)) if d]
            seen.depths[UP, h, False] = min(d[0] for d in wide), max(d[1] for d in wide)
        raised = (floor(UP, False, stands - K.RAISED) if upper else 0) | (1 if ROOF and sloping else floor(SLOPE, False, 0)) << 12
        out.append([flags, floor(LOW, True, stands), floor(LOW, False, stands), *roof, raised]
                   + [f | ranks[f] << 10 | through[f] << 20 for f in shown])
    mirrored = []
    for h in range(SECTORS):
        shown = {f for f, headings in seen.mirrored.items() if headings >> h & 1}
        for pair, (one, other) in far.items():
            if one in shown and other in shown:
                shown = shown - {one, other} | {pair}
        mirrored.append([f | ranks[f] << 10 | 1 << 20 for f in sorted(shown, key=lambda f: -ranks[f])])
    bits = [0] * math.ceil(HIGH * WIDE / 32)
    for qx, qy in seen.squares:
        bits[(qy * WIDE + qx) // 32] |= 1 << (qy * WIDE + qx) % 32
    return out, [b - (1 << 32) if b >> 31 else b for b in bits], mirrored if any(mirrored) else None


def planes(level):
    """The pictures of floors and ceilings a level has: name, plane, and pixels for each square."""
    hilly = "zones" in level
    return [("floor", LOW, level.get("pixels", K.FLOOR_PIXELS)), ("ceiling", CEILING, K.CEILING_PIXELS)] + ([("raised", UP, K.RAISED_PIXELS), ("roof", HIGH_CEILING, K.CEILING_PIXELS)] if hilly and "roof" not in level else [("raised", UP, K.RAISED_PIXELS)] if hilly else [])


def packed(f, colour, used):
    """One number for a wall, as the watch takes longer to read a second one than to take this apart: x, y, side, squares long, part, colour of light and half squares high."""
    return f["x"] | f["y"] << 5 | f["side"] << 10 | len(f["cells"]) << 12 | used.index(f["part"]) << 14 | colour << 18 | int(f["base"] * 2) << 23


def bake(n, pool):
    level = K.LEVELS[n]
    enter(level)
    spots = [(at(x, y), (x, y)) for y in range(HIGH) for x in range(WIDE) if is_open(x, y) and at(x, y) not in ".~cC=oKf"]
    check(level["name"], spots)
    boxes = []
    for name, plane, pixels in planes(level):
        save(ground(pixels, plane), f"{name}{n}.png")
        left, _, _, head = box(plane)
        boxes.append([left * pixels - RIM, head * pixels + RIM, pixels])
    walls = faces()
    paired(walls)
    hilly = "zones" in level
    # Each colour of light has a row of ever darker steps for the distance.
    colours, nearest = quantised(np.array([f["light"] for f in walls]), 2 * LEVELS if hilly else LEVELS)
    fog = [max(0.28, 1.12 - 0.105 * b) for b in range(FOGS)]
    tints = [int("".join(f"{int(min(255, max(0, v * f * 1.05) * 255)):02x}" for v in c), 16) for c in colours for f in fog]
    places = [(x, y) for y in range(HIGH) for x in range(WIDE) if is_open(x, y) and at(x, y) not in "cCf" and not is_water(x, y)]
    found = dict(zip(places, pool.map(book_task, [(n, q) for q in places])))
    lists, sees, mirrors = zip(*(found.get((x, y), (None, None, None)) for y in range(HIGH) for x in range(WIDE)))
    kinds = {"~": CRATE if ROOF else GOO, "X": EXIT, "c": CRATE, "f": CRATE}
    squares = [(x, y) for y in range(HIGH) for x in range(WIDE)]
    kind = lambda x, y: DOOR + DOORS.index((x, y)) if (x, y) in DOORS else RAMP if is_ramp(x, y) else kinds.get(at(x, y), FLOOR) if is_open(x, y) else SOLID
    used = sorted({f["part"] for f in walls} | ({NAMES.index("door")} if DOORS else set()) | ({NAMES.index("crack")} if any("K" in row for row in ROWS) else set()))
    assert len(used) <= 16 and (not ROOF or all(NAMES[p] in K.CELLAR for p in used)), f"{level['name']}: only the cellar's parts are lit by a lantern"
    start = next(q for c, q in spots if c == "@")
    lay = lambda x, y: sum(leads(x, y, *d) << i for i, d in enumerate(STEPS)) | is_fenced(x, y, 1) << 4 | is_fenced(x, y, -1) << 5 | is_sky(x, y) << 8 | is_raised(x, y) << 9 | is_upper(x, y) << 10 if is_open(x, y) else 0
    ramp = [*RAMP_SQUARES[0], RAMP_SQUARES[-1][0] + 1, RAMP_SQUARES[-1][1] + 1] if hilly else []
    out = [level["name"], used, [packed(f, int(k), used) for f, k in zip(walls, nearest)], tints, sees, [kind(*q) for q in squares],
           [[x, y, int(lies_across(x, y)), DOOR_KINDS.index(at(x, y))] for x, y in DOORS],
           [[K.MONSTERS.index(c), *q] for c, q in spots if c in K.MONSTERS], [[K.ITEMS.index(c), *q] for c, q in spots if c in K.ITEMS], [*start, level.get("facing", 90)],
           boxes, [lay(*q) for q in squares] if hilly else [], ramp, [list(q) for q in squares if at(*q) == "o"], list(level.get("trap", [])), [p for p in used if has(NAMES[p], 0) and NAMES[p] not in level.get("coarse", ())], decks() if hilly else [],
           ROOF or 0, int("".join(f"{v:02x}" for v in level.get("lantern", (0, 0, 0))), 16), [list(q) for q in squares if at(*q) == "f"], list(mirrors) if any(mirrors) else [], water_box(), banks()]
    (APP / "resources" / f"level{n}.json").write_text(json.dumps(out, separators=(",", ":")))
    for i in range(BOOK_FILES):
        (APP / "resources" / f"books{n}{i}.json").write_text(json.dumps(lists[WIDE * (HIGH * i // BOOK_FILES):WIDE * (HIGH * (i + 1) // BOOK_FILES)], separators=(",", ":")))
    sizes = [len(h) - 6 for b in lists if b for h in b]
    return f"{level['name']}: {len(walls)} faces, {len(used)} parts, longest list {max(sizes)}, mean {sum(sizes) / len(sizes):.1f}"


def has(part, size):
    return part not in K.DRAWN and (size > 0 or part not in K.SLIGHT)


def step(name, wide, tall):
    """The top of a step, from its front edge back, or its front, from the edge down."""
    a = np.asarray(Image.open(RAW / f"step-{name}.png").convert("RGB")) / 255
    if name == "tread":
        # One slab without its joints, which would lean with whichever end the picture is held by.
        a = a[int(a.shape[0] * 0.12):, int(a.shape[1] * 0.04):int(a.shape[1] * 0.52)]
    a = small(a, wide, tall) * STONE_GAIN
    down = (np.arange(tall) + 0.5) / tall
    if name == "riser":
        a = np.concatenate([a, np.roll(a, wide // 3, 1)], 1)
        return a * (0.86 - 0.3 * down ** 2)[:, None, None]
    # The next step up keeps the light from where they meet.
    a = np.concatenate([a, a[:, ::-1]], 1)
    return a[::-1] * (0.86 + 0.3 * (down < 0.1) - 0.16 * np.exp(-(1 - down) * 3))[:, None, None]


def sky():
    """The render has north in its middle, and the watch's picture starts there."""
    a = np.asarray(Image.open(RAW / "sky.png").convert("RGB")) / 255
    return np.roll(small(a, *K.SKY), K.SKY[0] // 2, axis=1)


if __name__ == "__main__":
    PICTURES.mkdir(parents=True, exist_ok=True)
    sprites = [(["drone0", "drone1"], 64), (["brute0", "brute1", "brute2"], 58), (["warden0", "warden1"], 88), (["health"], 36), (["ammo"], 36), (["key"], 24), (["barrel"], 48), (["gun"], 110), (["rockets"], 48), (["launcher0", "launcher1"], 128),
               (["rocket0", "rocket1"], 64), (["turned0", "turned1"], 64), ([f"boom{n}" for n in range(5)], 96), (["puff"], 32), ([f"brazier{n}" for n in range(3)], 72)]
    sizes = [size for names, wide in sprites for size in [thing(names, wide)] * len(names)]
    asked = sys.argv[1:]
    with ProcessPoolExecutor(12) as pool:
        shaped = pool.map(shape, [p for p in NAMES if p not in K.DRAWN and (not asked or p in asked)])
        for n in range(len(K.LEVELS)):
            if not asked or str(n) in asked:
                print(bake(n, pool))
        list(shaped)
    pictures = [f"{p}-{n}{s}" for n in range(3) for p in NAMES for s in range(3) if has(p, n)] + [f"{p}-lit" for p in NAMES if has(p, 0)]
    sprites = [n for names, _ in sprites for n in names]
    grounds = [f"{g}{n}" for n in range(len(K.LEVELS)) for g, *_ in planes(K.LEVELS[n])]
    lines = ["<resources>", "<drawables>"]
    save(sky(), "sky.png")
    for name, (wide, tall) in (("tread", K.TREAD), ("riser", K.RISER)):
        save(step(name, wide, tall), f"{name}.png")
    # Two steps' fronts, for where the top between them is too thin to see.
    save(np.concatenate([step("riser", *K.RISER)] * 2), "risers.png")
    for n in pictures + sprites + grounds + ["sky", "tread", "riser", "risers"]:
        # The floors would be 4 of the app's 9 MB unpacked, and each is only read once a level.
        packed = ' packingFormat="png"' if n in grounds or n == "sky" else ""
        lines.append(f'    <bitmap id="{n.replace("-", "_")}" filename="kit/{n}.png" dithering="none" automaticPalette="false"{packed}/>')
    lines += ['    <bitmap id="Icon" filename="icon.png"/>', "</drawables>"]
    lines += [f'<jsonData id="Level{n}" filename="level{n}.json"/>' for n in range(len(K.LEVELS))]
    lines += [f'<jsonData id="Books{n}{i}" filename="books{n}{i}.json"/>' for n in range(len(K.LEVELS)) for i in range(BOOK_FILES)] + ["</resources>"]
    (APP / "resources" / "kit.xml").write_text("\n".join(lines) + "\n")

    def refs(kind, names):
        return ", ".join(f"Rez.{kind}.{n.replace('-', '_')}" if n else "null" for n in names)

    sheets = ",\n    ".join(refs("Drawables", [has(p, n) and f"{p}-{n}{s}" for s in range(3)]) for n in range(3) for p in NAMES)
    shone = refs("Drawables", [has(p, 0) and f"{p}-lit" for p in NAMES])
    (APP / "source" / "Baked.mc").write_text(f"""// Written by art/bake.py.
import Toybox.Lang;

const EYE = {K.EYE};
const WALL = {K.WALL};
const TALLNESS = {json.dumps([float(K.height(p)) for p in NAMES])} as Array<Float>;
const SHEET_WIDE = {json.dumps([w for w, _ in K.SIZES])} as Array<Number>;
const SHEET_TALL = {json.dumps([[K.tall(p, h) for p in NAMES] for _, h in K.SIZES])} as Array<Array<Number> >;
const LIT_WIDE = {K.LIT_SIZE[0]};
const LIT_TALL = {json.dumps([K.tall(p, K.LIT_SIZE[1]) for p in NAMES])} as Array<Number>;
const LIT_EVERY = {K.LIT_EVERY};
const LIT_GAIN = {LIT_GAIN};
const RAIL_PART = {NAMES.index("rail")};
const DOOR_PART = {NAMES.index("door")};
const CRACK_PART = {NAMES.index("crack")};
const STEP = {K.STEP};
const MOST = {K.MOST};
const LEVELS = {len(K.LEVELS)};
const LEVEL_WIDE = {len(K.rows(K.LEVELS[0])[0])};
const LEVEL_HIGH = {len(K.rows(K.LEVELS[0]))};
const RAISED = {K.RAISED};
const FLOOR_EDGES = {json.dumps([round(e, 4) for e in FLOOR_EDGES])} as Array<Float>;
const YARD_EDGES = {json.dumps([round(e, 4) for e in YARD_EDGES])} as Array<Float>;
const CEILING_EDGES = {json.dumps([round(e, 4) for e in CEILING_EDGES])} as Array<Float>;
const CELLAR_EDGES = {json.dumps([round(e, 4) for e in CELLAR_EDGES])} as Array<Float>;
const ROOF_EDGES = {json.dumps([round(e, 4) for e in ROOF_EDGES])} as Array<Float>;
const FALL = {K.FALL};
const STEPS = {K.STEPS};
const TREAD_WIDE = {2 * K.TREAD[0]};
// How bright the picture is on the whole.
const TREAD_LIGHT = {step("tread", *K.TREAD).clip(0, 1).mean():.2f};
const TREAD_TALL = {K.TREAD[1]};
const RISER_WIDE = {2 * K.RISER[0]};
const RISER_TALL = {K.RISER[1]};
const SKY_WIDE = {K.SKY[0]};
const SKY_TALL = {K.SKY[1]};
const FOGS = {FOGS};
const SECTORS = {SECTORS};
const SPRITE_WIDE = {json.dumps([w for w, _ in sizes])} as Array<Number>;
const SPRITE_TALL = {json.dumps([h for _, h in sizes])} as Array<Number>;

enum {{ {", ".join(f"SPRITE_{n.upper()}" for n in sprites)} }}

// By size, then part, then slant. A slight part has no large ones.
function sheets() as Array<ResourceId?> {{
    return [
    {sheets}
    ] as Array<ResourceId?>;
}}

// For each part, what light from the left catches at every other slant, above the same for the right.
function litSheets() as Array<ResourceId?> {{
    return [{shone}] as Array<ResourceId?>;
}}

function sprites() as Array<ResourceId> {{
    return [{refs("Drawables", sprites)}] as Array<ResourceId>;
}}

// Each level's floor and ceiling, then its raised floor and the ceiling over that.
function grounds() as Array<Array<ResourceId> > {{
    return [{", ".join("[" + refs("Drawables", [f"{g}{n}" for g, *_ in planes(K.LEVELS[n])]) + "]" for n in range(len(K.LEVELS)))}] as Array<Array<ResourceId> >;
}}

function levels() as Array<ResourceId> {{
    return [{refs("JsonData", [f"Level{n}" for n in range(len(K.LEVELS))])}] as Array<ResourceId>;
}}

// Each level's books in pieces, as loading one takes twice its size.
function shelves() as Array<Array<ResourceId> > {{
    return [{", ".join("[" + refs("JsonData", [f"Books{n}{i}" for i in range(BOOK_FILES)]) + "]" for n in range(len(K.LEVELS)))}] as Array<Array<ResourceId> >;
}}
""")
    icon = Image.open(PICTURES / "monitor-01.png").convert("RGB").crop((3 * K.WIDE, 0, 4 * K.WIDE, K.WIDE)).resize((60, 60))
    icon.save(APP / "resources" / "icon.png")
