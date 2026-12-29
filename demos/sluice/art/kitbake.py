# /// script
# dependencies = ["numpy", "pillow", "scipy"]
# ///
"""Turns the renders and the maps into the app's pictures, the level files and source/Baked.mc.

bake.py runs it for Sluice.
"""
import functools
import contextlib
import graphlib
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

import plan as K

APP = K.APP
PICTURES = APP / "resources" / "kit"
RAW = K.OUT / "raw"
NAMES = K.NAMES
# Which way the solid square lies from the viewer: north, south, east, west. Its left end, and the step along it.
SIDES = [((0, 1), (0, 0), (1, 0)), ((0, -1), (1, 1), (-1, 0)), ((1, 0), (0, 1), (0, -1)), ((-1, 0), (1, 0), (0, 1))]
# As those, for the walls across a square, in the order of `K.SLANTED`. Their numbers go on from the sides'.
SIDES += [((1, 1), (-1, 0), (1, -1)), ((-1, -1), (2, 1), (-1, 1)), ((-1, 1), (1, -1), (1, 1)), ((1, -1), (0, 2), (-1, -1))]
# How much brighter a part's light pictures are than its own. Tints can only darken.
LIT_GAIN = 2.0
# How much more of one light than the other a pixel must catch to count as leaning to it. Less shows the plaster's grain as specks.
LEANS = 0.24
LEVELS = 8
FOGS = 8
BOOK_FILES = 3
# What a wall's rank has more for being below the floor that the eye is above, for being outside the rooms that the viewer is in, and for being across the line of the ramp's east side.
LOWER, OUTSIDE, BEYOND, ACROSS = 512, 256, 128, 64
# The cellar's renders are this much too dark, as the lantern's tints can only darken.
STONE_GAIN = 1.38
# How many pixels a floor's picture goes on past its squares.
RIM = 12
SECTORS = 16
SOLID, FLOOR, GOO, EXIT, CRATE, RAMP, AIR, PIT, DOOR = 0, 1, 2, 3, 4, 5, 7, 8, 10
DOOR_KINDS = "DRLKGH"


def edges(farthest, nearest, step, haze=0.12):
    """How far off each strip that the watch lays a floor or a ceiling in starts, and where the last one ends. The darker it is out there, the longer a strip may be."""
    out = [farthest]
    while out[-1] > nearest:
        out.append(out[-1] / (1 + step / min(1, max(0.24, 1.1 - haze * out[-1]))))
    return out[:-1] + [nearest] if out[-2] > nearest * 1.03 else out[:-2] + [nearest]


FLOOR_EDGES, YARD_EDGES, CEILING_EDGES = edges(7.5, 0.64, 0.095), edges(11.0, 0.47, 0.1), edges(7.5, 0.86, 0.14)
# For a level under one roof, which the lantern lights only so far.
CELLAR_EDGES, ROOF_EDGES = edges(8.5, 0.47, 0.19), edges(8.5, 0.86, 0.2)
# The same for one that lamps light.
HIGH_EDGES = edges(11.0, 0.86, 0.15)
# For a hall, which is longer than any room. The far strips of its gallery hide what is above it, so they go on to the farthest wall.
HALL_EDGES, GALLERY_EDGES, UNDER_EDGES = (edges(13.0, nearest, step, 0.05) for nearest, step in ((0.47, 0.3), (0.47, 0.3), (0.86, 0.22)))
# The nearer the eye is to a floor, the less a long strip bends it.
LOW_EDGES = [e for i, e in enumerate(HALL_EDGES) if e > 2.5 and (i % 2 == 0 or e < 4)]
LOW_EDGES += [LOW_EDGES[-1] / 1.36 ** i for i in range(1, 6)] + [0.47]
# For views that tip, which show more of what is near.
TIP_FLOOR_EDGES, TIP_CEILING_EDGES = edges(10.5, 0.33, 0.13), edges(7.5, 0.58, 0.15)
# As tall as anything that walks or flies, so that what is left out for being hidden has no head showing.
THING = 1.3
STACK = 2 * K.height("container")
# How much of the night's light falls on a wall that is north, south, east or west of the viewer.
MOONLIGHT = (0.85, 1.1, 1.3, 0.7, 1.1, 0.9, 0.8, 1.2)


def enter(level):
    """Every function below works on one level, and each level has its own process."""
    global ROWS, ZONES, HIGH, WIDE, LAMPS, FIRES, DOORS, DIM, NIGHT, PLATES, RAMP_SQUARES, ROOF, LANTERN, STOREY, RISE, ABOVE, LEVEL, WIRE, TIPS, LOFTS, rng
    rng = np.random.default_rng(4)
    ROWS, ZONES = K.rows(level), K.zones(level)
    HIGH, WIDE = len(ROWS), len(ROWS[0])
    LAMPS = [(x + 0.5, y + 0.5, colour) for x, y, colour in level["lamps"]]
    DOORS = [(x, y) for y in range(HIGH) for x in range(WIDE) if at(x, y) in DOOR_KINDS]
    FIRES = [(x, y) for y in range(HIGH) for x in range(WIDE) if at(x, y) == "f"]
    RAMP_SQUARES = [(x, y) for y in range(HIGH) for x in range(WIDE) if ZONES[y][x] == "n"]
    ROOF, LANTERN, STOREY, LEVEL = level.get("roof"), "lantern" in level, level.get("storey"), level
    LOFTS = sorted({*["upper"] * ("zones" in level), level["loft"], *level["lofts"].values()}) if "low" in level else []
    TIPS = "tips" in level or "wire" in level or "track" in level
    assert "track" not in level or "zones" not in level and not STOREY, f"{level['name']}: a train needs one flat floor"
    WIRE = wired(*level["wire"]) if "wire" in level else {}
    # How high a raised square is, and what is on the gallery.
    RISE = STOREY or K.RAISED
    ABOVE = level["above"].strip("\n").split("\n")[::-1] if STOREY else []
    DIM, NIGHT, PLATES = np.array(level["dim"]), np.array(level.get("night", level["dim"])), np.array(level["plates"])
    dark = [(x, y) for x, y, _ in level["lamps"] if not is_open(x, y)]
    assert not dark, f"{level['name']}: lamps inside walls at {dark}"


def wired(first, last, heights):
    """How high the rider's feet are at both sides of each square of a zip line and in its middle, the ends aside."""
    dx, dy = (np.sign(b - a) for a, b in zip(first, last))
    assert (dx == 0) != (dy == 0) and abs(last[0] - first[0] + last[1] - first[1]) == len(heights) - 1, "a wire goes straight along the squares, with a height for each"
    out = {}
    for n in range(1, len(heights) - 1):
        ends = (heights[n - 1] + heights[n]) / 2, heights[n], (heights[n] + heights[n + 1]) / 2
        assert min(ends) + K.EYE > K.RAISED - 1e-6 or max(ends) + K.EYE < K.RAISED + 1e-6, "the eye passes the raised floor's height inside a square"
        out[int(first[0] + dx * n), int(first[1] + dy * n)] = ends
    return out


def at(x, y):
    return ROWS[y][x]


def part_of(c):
    """The part that a letter puts on the sides of its square: the level's own, or as for all levels. Of one with several states, the first."""
    return LEVEL.get("props", {}).get(c, [LEVEL.get("parts", {}).get(c) or K.PARTS.get(c)])[0]


def is_open(x, y):
    return at(x, y) not in K.WALLS


def solid_corner(x, y):
    """The solid corner of a square that is cut in half, or None."""
    return K.SLANTED.get(at(x, y))


def is_covered(x, y, dx, dy):
    """Whether the solid half of a square lies along the edge that is dx, dy from its middle."""
    solid = solid_corner(x, y)
    return solid is not None and (dx == solid[0] if dx else dy == solid[1])


def is_walled(x, y, dx, dy):
    """Whether a wall stands between a square and the one beside it, on the side of the first."""
    return not is_open(x + dx, y + dy) or is_covered(x + dx, y + dy, -dx, -dy)


def is_free(x, y):
    """Whether a point is in the open, in the open half of a square that is cut."""
    solid = solid_corner(int(x), int(y))
    return is_open(int(x), int(y)) and (solid is None or (x % 1 - 0.5) * solid[0] + (y % 1 - 0.5) * solid[1] < 0)


def is_track(x, y):
    """Whether a train passes over a square."""
    row, first, last = LEVEL.get("track", (-1, 0, 0))
    return y == row and first <= x <= last


def is_shaft(x, y):
    """Whether a square is open to the dark above, in a level under one roof."""
    x0, y0, x1, y1 = LEVEL.get("shaft", (0, 0, 0, 0))
    return x0 <= x < x1 and y0 <= y < y1


def is_low(x, y):
    """Whether a square has a room's ceiling, in a level under one higher roof."""
    return any(x0 <= x < x1 and y0 <= y < y1 for x0, y0, x1, y1 in LEVEL.get("low", ()))


def is_sky(x, y):
    return ZONES[y][x] in "_^n" or is_shaft(x, y)


def is_raised(x, y):
    return ZONES[y][x] in "^U"


def is_water(x, y):
    return bool(ROOF) and at(x, y) == "~"


def is_polished(x, y):
    """Whether a floor that can be walked on shows what stands on it upside down."""
    x0, y0, x1, y1 = LEVEL.get("polished", (0, 0, 0, 0))
    return x0 <= x < x1 and y0 <= y < y1 and is_open(x, y)


def is_pit(x, y):
    return at(x, y) == "v"


def is_void(x, y):
    """Nothing at all: no floor, no ceiling and no walls round it, only what is far outside."""
    return at(x, y) == "*"


def is_ramp(x, y):
    return ZONES[y][x] == "n"


def height(x, y, v=0.5):
    """Of the floor of a square, `v` of the way north across it."""
    if is_ramp(x, y):
        return RISE * (y + v - RAMP_SQUARES[0][1]) / (RAMP_SQUARES[-1][1] + 1 - RAMP_SQUARES[0][1])
    return K.RAISED if is_raised(x, y) else 0.0


def is_fenced(x, y, dx):
    """Whether a low wall stands between a square and the one beside it: along a ramp's sides."""
    return dx != 0 and is_ramp(x, y) != is_ramp(x + dx, y) and is_open(x, y) and is_open(x + dx, y)


def ceiling(x, y):
    if is_shaft(x, y) or is_void(x, y):
        return None
    if ROOF:
        return K.WALL if is_low(x, y) else ROOF
    return None if is_sky(x, y) else height(x, y) + K.WALL


def lies_across(x, y):
    """Whether a door is walked through from south to north. Of several side by side, it's all of them."""
    return all(not is_open(i, y) or at(i, y) in DOOR_KINDS for i in (x - 1, x + 1))


def beyond(x, y):
    """The bit of a wall that shows only past an open door. Doors side by side have that of the middle one."""
    run = [i for i in range(WIDE) if all(at(k, y) in DOOR_KINDS for k in range(min(i, x), max(i, x) + 1))]
    door = DOORS.index((run[len(run) // 2], y))
    assert door < 11, f"{LEVEL['name']}: a wall in a book has no bit for door {door}"
    return 2 << door


# How much of what comes from nowhere in particular is left when the lamps are out.
ALARM_DIM = 0.2


def light_at(x, y, moon=1.0):
    """Colour of the light at a point, from the lamps it can see and the nukage."""
    if LANTERN:
        return np.ones(3)
    out = NIGHT * moon if is_sky(int(x), int(y)) and not ROOF else DIM.copy()
    for lx, ly, colour in LAMPS:
        d2 = (x - lx) ** 2 + (y - ly) ** 2
        if d2 < 25 and clear(x, y, lx, ly):
            out = out + np.array(K.LAMP[colour][0]) / (1 + 0.55 * d2)
    for j, row in enumerate(ROWS):
        for i, c in enumerate(row):
            if c == "X" or c == "~" and not ROOF:
                d2 = (x - i - 0.5) ** 2 + (y - j - 0.5) ** 2
                if d2 < 12 and clear(x, y, i + 0.5, j + 0.5):
                    out = out + np.array([0.02, 0.17, 0.02] if c == "~" else [0.05, 0.22, 0.30]) / (0.6 + d2)
    return np.clip(out, 0, 1)


def clear(x0, y0, x1, y1):
    n = int(math.hypot(x1 - x0, y1 - y0) * 5) + 1
    return all(is_free(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n) for k in range(1, n))


def edge(x, y, side):
    """As `edge_over`, and the side of a pit below that."""
    (dx, dy), _, _ = SIDES[side]
    return edge_over(x, y, side) + ([("chasm", -K.height("chasm"), False)] if side < 4 and is_pit(x, y) and not (is_open(x + dx, y + dy) and is_pit(x + dx, y + dy)) else [])


def edge_over(x, y, side):
    """The walls between an open square and the one beside it: part, how high its foot is, and whether it can hide something on the raised floor."""
    dx, dy = SIDES[side][0]
    if is_void(x, y):
        # Outside, what stands beside nothing is seen from there too. The map's own edge is never there.
        if "sides" not in LEVEL or side > 3 or is_open(x + dx, y + dy) or not (0 < x + dx < WIDE - 1 and 0 < y + dy < HIGH - 1):
            return []
        part = part_of(at(x + dx, y + dy))
        return [(part, 0.0, False)] + over_low(None, part, False)
    if "glass" in LEVEL and is_void(x + dx, y + dy):
        part = LEVEL["glass"][(x + y) % 2]
        return [(part, 0.0, False)] + over_low(None, part, False)
    c, sky, up = at(x + dx, y + dy), is_sky(x, y), is_raised(x, y)
    if side > 3 or is_covered(x, y, dx, dy):
        if (dx, dy) != solid_corner(x, y):
            return []
        c = slant(x, y)
    elif is_covered(x + dx, y + dy, -dx, -dy):
        c = slant(x + dx, y + dy)
    if ROOF:
        if c in K.WALLS:
            part = LEVEL.get("ashlar", "ashlar") if up and c not in LEVEL.get("props", {}) else part_of(c)
            return [(part, height(x, y) if up else 0.0, up)] + ([] if is_low(x, y) else over_low(c, part, up))
        if is_fenced(x, y, dx):
            assert dx == (1 if is_ramp(x, y) else -1), "a flight's open side is its east one"
            return [("flight", 0.0, False)] * (not is_ramp(x, y)) + [("rail", 0.0, False)]
        beam = [(LEVEL.get("loft", "upper"), K.WALL, False)] if is_low(x + dx, y + dy) and not is_low(x, y) else []
        if c == "c" and at(x, y) != "c":
            return beam + [(part_of(c), height(x, y), up)]
        return beam + [("footing", 0.0, False)] * (not up and is_raised(x + dx, y + dy) and not is_ramp(x, y))
    if c in K.WALLS:
        if not sky:
            return [(part_of(c), height(x, y), up)]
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


def over_low(c, part, up):
    """Under a high roof, what goes on over a part that is no higher than a room."""
    head = K.height(part) + K.RAISED * up
    lofts = LEVEL.get("lofts", {})
    loft = "upper" if up else lofts.get(c) or lofts.get(part) or LEVEL.get("loft", "upper")
    assert "low" not in LEVEL or ROOF in (head, head + K.height(loft)), f"{LEVEL['name']}: {loft} over {part} doesn't reach the roof"
    return [(loft, head, up)] if ROOF > head else []


def faces():
    out = []
    for y in range(1, HIGH - 1):
        for x in range(1, WIDE - 1):
            if not is_open(x, y):
                continue
            for side, ((dx, dy), (ax, ay), _) in enumerate(SIDES):
                for part, base, over in edge(x, y, side):
                    # A wall across the square is lit in front of its middle.
                    out_ = 0.3 if side < 4 else -0.15
                    light = np.array(K.SELF_LIT[part]) if part in K.SELF_LIT else np.array(LEVEL["sides"][side]) if "sides" in LEVEL else light_at(x + 0.5 + dx * out_, y + 0.5 + dy * out_, MOONLIGHT[side])
                    out.append(dict(cells=[(x, y)], side=side, x=x + dx + ax, y=y + dy + ay, part=NAMES.index(part), light=light, base=base, top=base + K.height(part), over=over, slope=is_ramp(x, y)))
    return joined(out)


# What a fire adds to the floor and the ceiling around it.
FIRELIGHT = np.array([1.7, 0.75, 0.1])

# How many squares of wall one picture may cover.
JOINS = {"bulwark": 2, "ledge": 2, "container": 2, "flight": 3, "rail": 3, "lancet": 2, "flank": 3, "chasm": 2}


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
        most = JOINS.get(NAMES[f["part"]], 1) if f["side"] < 4 else 1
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
# In a hall, which has more of them in view, and of those on the other storey, which are farther than that and dim.
HALL_PAIRS_FROM, OTHER_PAIRS_FROM = 1.9, 1.2


def is_last(f, there):
    """Whether no such square lies beyond a wall."""
    (dx, dy), _, _ = SIDES[f["side"]]
    x, y = f["cells"][0]
    return not any(there(i, j) and (i - x) * dx + (j - y) * dy > 0 for i in range(WIDE) for j in range(HIGH))


def paired(walls):
    """Adds, for walls beside each other, one that is all of them, but not for walls across squares, as `packed` has no length for those. Returns those for each."""
    place = {(f["cells"][0], f["side"], f["part"], f["base"]): i for i, f in enumerate(walls)}
    pairs, taken = {}, set()
    single = list(enumerate(walls))

    def beside(f, i, part, base):
        """The wall `i` squares on from this one."""
        return place.get((tuple(c + i * a for c, a in zip(f["cells"][0], SIDES[f["side"]][2])), f["side"], NAMES.index(part), base))

    def add(some, part, **more):
        pairs[len(walls)] = some
        cells = [c for i in some for c in walls[i]["cells"] if walls[i]["base"] == walls[some[0]]["base"]]
        walls.append({**walls[some[0]], "part": NAMES.index(part), "cells": cells, **more})

    if STOREY:
        for i, f in single:
            part, many = K.CLIFFS.get(NAMES[f["part"]], (None, 0))
            some = tuple(beside(f, n, NAMES[f["part"]], STOREY) for n in range(many)) + tuple(beside(f, n, "rune", 0.0) for n in range(many * len(f["cells"])))
            if part and None not in some and not {*some} & taken and is_last(f, is_lofty):
                taken |= {*some}
                add(some, part, base=0.0, whole=True, light=f["light"] if part == "casement" else np.mean([walls[j]["light"] for j in some], 0))
        taken = set()
    # In a hall with a loft on its walls, two squares of both are one from afar. They come first, as what they take is no longer there for a pair of either.
    for i, f in single if "low" in LEVEL else ():
        low = NAMES[f["part"]]
        part, loft = K.STACKS.get(low, (None, None))
        some = tuple(beside(f, n, *which) for which in ((low, 0.0), (loft, K.height(low))) for n in (0, 1)) if part else (None,)
        if None in some or {*some} & taken or f["base"] or f["slope"] or f["side"] > 3:
            continue
        taken |= {*some}
        add(some, part, top=ROOF, lofts=some[2:])
    taken = set()
    for i, f in single:
        part, many = K.PAIRS.get(NAMES[f["part"]], (None, 0)) if (ROOF or STOREY) and NAMES[f["part"]] not in LEVEL.get("unpaired", ()) else (None, 0)
        some = tuple(beside(f, n, NAMES[f["part"]], f["base"]) for n in range(many))
        if part is None or f["side"] > 3 or None in some or {*some} & taken or any(walls[j]["slope"] != f["slope"] for j in some):
            continue
        taken |= {*some}
        add(some, part)
    # And from near by, a wall brings the loft over it.
    for i, f in single if "low" in LEVEL else ():
        over = next((j for loft in LOFTS for j in [beside(f, 0, loft, f["top"])] if j is not None), None)
        # One that changes is a wall of its own.
        if over is not None and not f["slope"] and not any(NAMES[walls[over]["part"]] in states for states in LEVEL.get("props", {}).values()):
            add((i, over), NAMES[f["part"]], top=ROOF, lofts=(over,), loft=LOFTS.index(NAMES[walls[over]["part"]]) + 1)
    # What is left at either end of a railing goes with those beside it, which are then there twice.
    for i, f in single:
        for others, past in (((-2, -1, 0), 1), ((0, 1, 2), -1)) if STOREY and NAMES[f["part"]] == "balusters" and i not in taken else ():
            some = tuple(beside(f, n, "balusters", STOREY) for n in others)
            if None not in some and beside(f, past, "balusters", STOREY) is None:
                add(some, "railing")
    return pairs


def away(cell, f):
    """The least from anywhere in a square to a wall."""
    (ax, ay), long = SIDES[f["side"]][2], len(f["cells"])
    xs, ys = sorted((f["x"], f["x"] + ax * long)), sorted((f["y"], f["y"] + ay * long))
    gap = lambda low, high, at: max(low - at - 1, at - high, 0)
    return math.hypot(gap(*xs, cell[0]), gap(*ys, cell[1]))


LOOKS = 420


# From this many squares off the gallery's underside is one shade, and how much of its light is left there.
PLAIN_FROM, PLAIN_LIGHT = 2.0, 0.66


# What of a hall there is over a square: the gallery, the open air, or nothing, as its ceiling is low.
def has_gallery(x, y):
    return ZONES[y][x] == "g"


def is_lofty(x, y):
    return ZONES[y][x] in "gon"


def hall_light(x, y, up):
    """Colour of the light at a point below the gallery's height or above it. The lamps that stand below light only that, and those that hang light what is open to them."""
    out = DIM * (1.25 if up else 1)
    for lx, ly, colour in LAMPS:
        d2 = (x - lx) ** 2 + (y - ly) ** 2
        if not up and d2 < 25 and clear(x, y, lx, ly):
            out = out + np.array(K.LAMP[colour][0]) * (0.75 if ZONES[int(ly)][int(lx)] == " " else 0.95) / (1 + 0.55 * d2)
    for lx, ly, lz in LEVEL["chains"]:
        if up or ZONES[int(y)][int(x)] in "on":
            d2 = (x - lx) ** 2 + (y - ly) ** 2
            out = out + np.array([1.0, 0.48, 0.2]) * (0.9 if up else 0.65) / (1 + 0.4 * d2)
    wx, wy, _, bx, by = LEVEL["beam"]
    if up:
        out = out + np.array([0.35, 0.5, 0.75]) / (1 + 0.35 * ((x - wx) ** 2 + (y - wy) ** 2))
    else:
        out = out + np.array([0.3, 0.42, 0.6]) / (1 + 0.6 * ((x - bx) ** 2 + (y - by) ** 2))
    return np.clip(out, 0, 1)


def hall_faces():
    """The walls below the gallery's height, then those from there up. The second kind stand where a square with nothing over it meets one that has a low ceiling or is solid."""
    out = []

    def add(x, y, side, part, base, up=False, light=None):
        (dx, dy), (ax, ay), _ = SIDES[side]
        light = hall_light(x + 0.5 + dx * 0.3, y + 0.5 + dy * 0.3, up) if light is None else light
        out.append(dict(cells=[(x, y)], side=side, x=x + dx + ax, y=y + dy + ay, part=NAMES.index(part), light=light, base=base, top=base + K.height(part), over=up, slope=is_ramp(x, y) and not up))

    for y in range(1, HIGH - 1):
        for x in range(1, WIDE - 1):
            if not is_open(x, y):
                continue
            for side, ((dx, dy), _, _) in enumerate(SIDES[:4]):
                beside = x + dx, y + dy
                if not is_open(*beside):
                    add(x, y, side, part_of(at(*beside)), 0.0)
                elif is_ramp(*beside) and dy < 0 and not is_ramp(x, y):
                    add(x, y, side, "rune", 0.0)
                elif is_ramp(*beside) and dx < 0 and not is_ramp(x, y):
                    add(x, y, side, "flank", 0.0)
                if not is_lofty(x, y):
                    continue
                if not is_open(*beside) or not is_lofty(*beside):
                    window = beside in LEVEL["windows"]
                    add(x, y, side, "lancet" if window else "nave", STOREY, True, np.ones(3) if window else None)
                elif has_gallery(x, y) != has_gallery(*beside) and not (is_ramp(x, y) and dy > 0 or is_ramp(*beside) and dy < 0):
                    add(x, y, side, "balusters", STOREY, True)
                elif dx and is_ramp(x, y) != is_ramp(*beside) and y == RAMP_SQUARES[-1][1]:
                    # Along the last of the steps, as their own rail would go up through the gallery's height.
                    add(x, y, side, "balusters", STOREY, True)
    assert all(is_last(f, is_lofty) for f in out if NAMES[f["part"]] in K.CLIFFS), "an upper wall that hides more of the hall"
    return joined(out)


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
LOW, UP, SLOPE, CEILING, SECOND_CEILING, DECK = range(6)


class Seen:
    """What some place in one square can see, with the headings that show it.

    A face also has the doors that a line to it meets first: bit 0 for none, bit 1 for the first door, and so on. A floor or ceiling has the depths it is seen at, first through shut doors only and then through open ones.
    """
    def __init__(self, cell):
        self.faces, self.squares = {}, {cell}
        self.depths = {}
        self.sky = 0
        # The faces above a low ceiling's height that one hides a part of, with the headings.
        self.cut = {}
        # The faces that show upside down in water, with the headings.
        self.mirrored = {}
        # For each heading, how far down the screen a pit goes, in halves of it.
        self.pits = {}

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
    return SECOND_CEILING if (is_low(x, y) if ROOF else is_raised(x, y)) else CEILING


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
    spots = (0.02, 0.35, 0.65, 0.98)
    for ox in spots:
        for oy in spots:
            # A rider keeps to the middle of the wire, one way or the other.
            for foot in WIRE.get(cell, (0.0, K.DECK) if is_track(*cell) else (height(*cell, oy),)):
                if cell in WIRE and 0.02 in (ox, oy) and 0.98 in (ox, oy):
                    continue
                for look in LOOK:
                    follow(seen, cell, ox, oy, foot + K.EYE, look, index)
    return seen


# How deep a pit is, for lines of sight. How far down the screen anything needs drawing, in halves of it, however the view is tipped.
BOTTOMLESS, DOWNMOST = 99.0, 1 + K.STEEPEST_TIP


def follow(seen, cell, ox, oy, eye, look, index):
    dx, dy, headings, depths = look
    if not is_free(cell[0] + ox, cell[1] + oy):
        return
    px, py, (x, y), through, t = cell[0] + ox, cell[1] + oy, cell, 1, 0.0
    tx, ty = (((dx > 0) + x - px) / dx if dx else 9e9), (((dy > 0) + y - py) / dy if dy else 9e9)
    # The steepest line of sight that something low has already hidden, and the least steep one that something above has.
    hidden, roofed = -9e9, 9e9
    # The least steep one that a low ceiling has.
    snug = 9e9
    wet = []
    for _ in range(60):
        end, across = min(tx, ty), None
        solid = solid_corner(x, y)
        if solid:
            # How far on the ray meets the line between the two halves, if it goes towards the solid one.
            nears = dx * solid[0] + dy * solid[1]
            meets = ((x + 0.5 - px) * solid[0] + (y + 0.5 - py) * solid[1]) / nears if nears > 1e-9 else 9e9
            if meets < end - 1e-9:
                end, across = max(meets, 1e-3), 4 + list(K.SLANTED.values()).index(solid)
        # A bridge is open underneath.
        under = at(x, y) == "=" and eye < K.RAISED
        # What is farther shows over stacked containers.
        stack = at(x, y) == "Q"
        lies = [-BOTTOMLESS] * 2 if is_pit(x, y) or is_void(x, y) else [STACK if stack else 0.0 if under else height(x, y, py + dy * s - y) for s in (t, end)]
        start, last = (lies[0] - eye) / max(t, 0.01), (lies[1] - eye) / end
        if is_void(x, y):
            seen.sky |= headings
        elif is_pit(x, y):
            for h, least, _ in depths:
                seen.pits[h] = max(seen.pits.get(h, 0), min(DOWNMOST, -hidden / least))
        elif last > hidden and not stack:
            # Rising floors are seen from where they pass the line of sight that hides their foot.
            near = t if start >= hidden else t + (end - t) * (hidden - start) / (last - start)
            seen.lay(LOW if under else floor_of(x, y), near, end, depths, through)
        hidden = max(hidden, start, last)
        over = ceiling(x, y)
        if over is None:
            seen.sky |= headings if roofed > 0 and (not ROOF or "sides" in LEVEL) else 0
        elif over > eye:
            first, last = (over - eye) / max(t, 0.01), (over - eye) / end
            if last < roofed and first > hidden:
                seen.lay(roof_of(x, y), max(t, (over - eye) / roofed), end, depths, through)
            roofed = min(roofed, last)
            if is_low(x, y):
                snug = min(snug, last)
        if is_water(x, y) or is_polished(x, y):
            wet.append((t, end))
        t = end
        if across is not None:
            for f, base, top, _ in index[x, y, across]:
                if (top - eye) / t > hidden and (base - eye) / t < roofed:
                    seen.show(f, headings, through)
            return
        if tx < ty:
            side, nx, ny, tx = (2 if dx > 0 else 3), x + (1 if dx > 0 else -1), y, tx + abs(1 / dx)
        else:
            side, nx, ny, ty = (0 if dy > 0 else 1), x, y + (1 if dy > 0 else -1), ty + abs(1 / dy)
        rises = hidden
        for f, base, top, part in index.get((x, y, side), ()):
            if (top - eye) / t > hidden and (base - eye) / t < roofed:
                seen.show(f, headings, through)
            if base >= K.WALL and (top - eye) / t > snug:
                seen.cut[f] = seen.cut.get(f, 0) | headings
            if part not in K.OPEN and any(near < t * eye / (eye + base) and far > t * eye / (eye + top) for near, far in wet):
                seen.mirrored[f] = seen.mirrored.get(f, 0) | headings
            if part == "lintel" or base >= K.WALL and is_low(nx, ny) and is_open(nx, ny):
                roofed = min(roofed, (base - eye) / t)
            elif part not in K.OPEN:
                rises = max(rises, (top - eye) / t)
        hidden = rises
        if (not is_open(nx, ny) or is_covered(nx, ny, x - nx, y - ny)) and at(nx, ny) != "Q":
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
                for f, *_ in index.get((x, y, beside), ()):
                    seen.show(f, headings, through)
            # What lies before a shut door is in sight too.
            middle = (y + 0.5 - py) / dy if lies_across(x, y) else (x + 0.5 - px) / dx
            before = min(tx, ty, middle)
            if (height(x, y) - eye) / before > hidden:
                seen.lay(floor_of(x, y), t, before, depths, through)
            if ceiling(x, y) is not None and ceiling(x, y) > eye and (ceiling(x, y) - eye) / before < roofed:
                seen.lay(roof_of(x, y), t, before, depths, through)
            through = beyond(x, y)


# The lines of sight from an eye, by how much they climb for each square, are kept as bits of one number.
RAYS, STEEPEST = 160, 1.06


def between(low, high):
    """The bits of those that climb between two amounts."""
    first = max(0, math.ceil((low / STEEPEST + 1) * RAYS / 2 - 0.5))
    last = min(RAYS - 1, math.floor((high / STEEPEST + 1) * RAYS / 2 - 0.5))
    return ((1 << last + 1) - 1) >> first << first if last >= first else 0


ALL_RAYS = (1 << RAYS) - 1


def hall_seen(cell, above, index):
    """What can be seen from a square with the eye above the gallery's height or below it, or None if it can't be there. A line of sight can go on over a gallery and under it, so all of them are followed at once, however much they climb."""
    seen = Seen((*cell, int(above)))
    any_ = False
    for oy in (0.02, 0.2, 0.35, 0.5, 0.65, 0.8, 0.98) if is_ramp(*cell) else (0.02, 0.35, 0.65, 0.98):
        eye = (height(*cell, oy) if is_ramp(*cell) else STOREY if above else 0.0) + K.EYE
        if (eye > STOREY) != above:
            continue
        any_ = True
        for ox in (0.02, 0.35, 0.65, 0.98):
            for look in LOOK:
                hall_follow(seen, cell, ox, oy, eye, look, index)
    return seen if any_ else None


def hall_follow(seen, cell, ox, oy, eye, look, index):
    dx, dy, headings, depths = look
    px, py, (x, y), t = cell[0] + ox, cell[1] + oy, cell, 0.0
    tx, ty = (((dx > 0) + x - px) / dx if dx else 9e9), (((dy > 0) + y - py) / dy if dy else 9e9)
    left = ALL_RAYS
    slab = STOREY - eye

    def lay(plane, climbs, near, far, rise):
        """Lays what of a level plane between two distances is still in sight, and takes those lines of sight away."""
        nonlocal left
        shown = left & climbs
        if shown:
            steeps = [abs((2 * (n + e) / RAYS - 1) * STEEPEST) for n, e in ((shown.bit_length() - 1, 1), ((shown & -shown).bit_length() - 1, 0))]
            far_ = abs(rise) / max(min(steeps), 1e-6)
            near_ = abs(rise) / max(max(steeps), 1e-6)
            seen.lay(plane, max(near, min(near_, far)), min(far, max(far_, near)), depths, 1)
            left &= ~climbs

    for _ in range(60):
        end = min(tx, ty)
        start = max(t, 0.01)
        if is_ramp(x, y):
            a, b = ((height(x, y, py + dy * s - y) - eye) / s for s in (start, end))
            if left & between(-9, max(a, b)):
                seen.lay(SLOPE, t, end, depths, 1)
            left &= ~between(-9, min(a, b) if a > b else b)
        else:
            lay(LOW, between(-eye / start, -eye / end), t, end, eye)
            left &= ~between(-9, -eye / end)
        if not is_lofty(x, y) or has_gallery(x, y):
            climbs = between(slab / end, slab / start) if slab > 0 else between(slab / start, slab / end)
            lay(CEILING if slab > 0 else UP, climbs, t, end, slab)
        elif left & between(slab / end, 9):
            seen.sky |= headings
        for floor, layer, high in ((height(x, y, 0.5) if is_ramp(x, y) else 0.0, 0, THING), (STOREY, 1, THING)):
            if layer and not is_lofty(x, y):
                continue
            some = [(h - eye) / s for h in (floor, floor + high) for s in (start, end)]
            if left & between(min(some), max(some)):
                seen.squares.add((x, y, layer))
        t = end
        if tx < ty:
            side, nx, ny, tx = (2 if dx > 0 else 3), x + (1 if dx > 0 else -1), y, tx + abs(1 / dx)
        else:
            side, nx, ny, ty = (0 if dy > 0 else 1), x, y + (1 if dy > 0 else -1), ty + abs(1 / dy)
        hides = 0
        for f, base, top, part in index.get((x, y, side), ()):
            over = between((base - eye) / t, (top - eye) / t)
            if left & over:
                seen.show(f, headings, 1)
            if part not in K.OPEN:
                hides |= over if top <= STOREY else between((base - eye) / t, 9)
        left &= ~hides
        if not is_open(nx, ny) or not left:
            return
        x, y = nx, ny


def bands(depths, edges, drop=0):
    """Which strips show what lies between two depths, as seen from `drop` squares above: the first one's number and the last one's, plus one, times 64."""
    if depths is None:
        return 0
    near, far = depths
    drop /= DOWNMOST if TIPS else 1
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
    if STOREY:
        return plane == LOW or has_gallery(x, y) or plane == CEILING and not is_lofty(x, y)
    if ROOF and plane in (CEILING, SECOND_CEILING):
        return not is_shaft(x, y) and not is_void(x, y) and is_low(x, y) == (plane == SECOND_CEILING)
    if plane in (CEILING, SECOND_CEILING):
        return not is_sky(x, y) and is_raised(x, y) == (plane == SECOND_CEILING)
    return is_raised(x, y) if plane == UP else not is_raised(x, y) or at(x, y) == "="


def box(plane):
    """The squares a plane's picture covers: left, foot, right and top. One square for a plane that a level hasn't."""
    cells = [(x, y) for y in range(HIGH) for x in range(WIDE) if shows(plane, x, y)]
    xs, ys = [x for x, _ in cells], [y for _, y in cells]
    return (min(xs), min(ys), max(xs) + 1, max(ys) + 1) if cells else (1, 1, 2, 2)


def solid_rim(p, left, foot, shape):
    """Which pixels of a plane's picture lie in walls."""
    ys, xs = (np.arange(n) - RIM for n in shape[:2])
    return np.array([[not is_open(min(max(left + x // p, 0), WIDE - 1), min(max(foot + y // p, 0), HIGH - 1)) for x in xs] for y in ys])


def water_box():
    """The box round the water."""
    wet = [(x, y) for y in range(HIGH) for x in range(WIDE) if is_water(x, y) or is_polished(x, y)]
    return [min(x for x, _ in wet), min(y for _, y in wet), max(x for x, _ in wet) + 1, max(y for _, y in wet) + 1] if wet else []


def banks():
    """The longer edges between water or a pit and floor, or outside all of those between floor and nothing: where each starts, and how far on it goes east and north. A line along each costs about 0.7 ms."""
    wet = lambda x, y: is_water(x, y) or is_pit(x, y) or "sides" in LEVEL and is_void(x, y)
    dry = lambda x, y: is_open(x, y) and not wet(x, y) and not (is_raised(x, y) and not ROOF)
    out = []
    for across in (0, 1):
        at_ = lambda line, i: (i, line) if across else (line, i)
        for line in range(1, HIGH if across else WIDE):
            run = 0
            for i in range((WIDE if across else HIGH) + 1):
                here, there = at_(line, i), at_(line - 1, i)
                if max(here[0], there[0]) < WIDE and max(here[1], there[1]) < HIGH and (wet(*here) and dry(*there) or wet(*there) and dry(*here)):
                    run += 1
                elif run:
                    if run > 1 or "sides" in LEVEL:
                        out.append([*at_(line, i - run), *((run, 0) if across else (0, run))])
                    run = 0
    return out


def fine_light(p, corner):
    """Light at five points each way, made smooth over a square."""
    return np.stack([np.array(Image.fromarray(corner[..., k].astype(np.float32)).resize((p, p), Image.BILINEAR)) for k in range(3)], -1)


def hall_ground(p, plane):
    """As `ground`, for a hall: its floor, the gallery's, or the underside of that, which is also the ceiling of whatever is low."""
    left, foot, right, head = box(plane)
    picture = np.zeros((HIGH * p, WIDE * p, 4))
    yy, xx = np.mgrid[0:p, 0:p] / p
    top, up = plane == CEILING, plane == UP
    paving = plates_of(p, xx, yy, "ceiling" if top else "grating" if up else "floor")
    lamps = {(int(x), int(y)): colour for x, y, colour in LAMPS}
    points = np.linspace(0.02, 0.98, 5)
    bx, by = LEVEL["beam"][3:]
    for y in range(foot, head):
        for x in range(left, right):
            if not shows(plane, x, y):
                continue
            base = paving[(x * 7 + y * 3) % 3].copy()
            light = fine_light(p, np.array([[hall_light(x + u, y + v, up) for u in points] for v in points]))
            dark = np.ones((p, p))
            for (dx, dy), d in (((-1, 0), xx), ((1, 0), 1 - xx), ((0, -1), yy), ((0, 1), 1 - yy)):
                beside = x + dx, y + dy
                if not is_open(*beside) or not up and is_ramp(*beside) != is_ramp(x, y):
                    dark *= 1 - 0.45 * np.exp(-d * 7)
                elif not is_lofty(x, y) or plane == LOW and has_gallery(x, y):
                    continue
                elif plane == LOW and has_gallery(*beside):
                    # The gallery's shadow begins softly in front of it.
                    dark *= 1 - 0.3 * np.exp(-d * 5)
            if plane == LOW and has_gallery(x, y):
                dark *= 0.72
            base *= light * 1.15 * dark[..., None]
            if plane == LOW:
                # What the window throws on the floor, with its bars.
                u, v = x + xx - bx, y + yy - by
                pane = (abs(u) < 1.0) & (abs(v) < 1.5 - 0.7 * u * u) & (abs(u % 0.5 - 0.25) < 0.21) & (abs(v % 0.6 - 0.3) < 0.26)
                base += pane[..., None] * np.array([0.13, 0.19, 0.26]) * (0.75 + 0.9 * base.mean(-1, keepdims=True))
            if top and (x, y) in lamps:
                base[(abs(xx - 0.5) < 0.26) & (abs(yy - 0.5) < 0.26)] = 0.12
                base[(abs(xx - 0.5) < 0.2) & (abs(yy - 0.5) < 0.2)] = K.LAMP[lamps[x, y]][1]
            if plane == (UP if ABOVE[y][x] == "X" else LOW if at(x, y) == "X" else None):
                ring = np.maximum(abs(xx - 0.5), abs(yy - 0.5))
                base[ring < 0.44] = [0.05, 0.12, 0.17]
                base[(ring % 0.16 < 0.06) & (ring < 0.44)] = [0.35, 0.95, 1.0]
            picture[y * p:(y + 1) * p, x * p:(x + 1) * p] = np.dstack([base, np.ones((p, p))])
    if up:
        # The top of the last step is level with the gallery, and half as deep as the others.
        (x0, _), (x1, y1) = RAMP_SQUARES[0], RAMP_SQUARES[-1]
        deep, y = p * len({y for _, y in RAMP_SQUARES}) // K.STEPS // 2, (y1 + 1) * p
        picture[y - deep:y, x0 * p:(x1 + 1) * p] = picture[y:y + deep, x0 * p:(x1 + 1) * p][::-1]
    picture = np.pad(picture, ((RIM, RIM), (RIM, RIM), (0, 0)))[foot * p:head * p + 2 * RIM, left * p:right * p + 2 * RIM]
    away, near = distance_transform_edt(picture[..., 3] == 0, return_indices=True)
    wide = away <= (RIM if plane == LOW else np.where(solid_rim(p, left, foot, picture.shape), RIM, 2))
    picture = np.where(wide[..., None], picture[near[0], near[1]], 0)
    return np.clip(picture[::-1] if plane != LOW else picture[::-1, :, :3], 0, 1)


def ground(p, plane):
    """A floor or a ceiling, seen from above with north up, lit. Where another plane is, it is see-through."""
    left, foot, right, head = box(plane)
    top = plane in (CEILING, SECOND_CEILING)
    picture = np.zeros((HIGH * p, WIDE * p, 4))
    holes = np.zeros((HIGH * p, WIDE * p), bool)
    thin = np.ones((HIGH * p, WIDE * p))
    is_hole = lambda x, y: is_water(x, y) or is_pit(x, y) or is_void(x, y)
    yy, xx = np.mgrid[0:p, 0:p] / p
    tiled = LEVEL.get("tiles", "")
    paving = {kind: K.paving(tiled + kind, p, xx, yy, tile_noise) or plates_of(p, xx, yy, kind) for kind in (("vaulting" if LANTERN else "ceiling",) if top else ("flags",) if LANTERN else ("floor", "yard", "grating"))}
    lamps = {(int(x), int(y)): colour for x, y, colour in LAMPS}
    for y in range(foot, head):
        for x in range(left, right):
            if not shows(plane, x, y):
                continue
            c = at(x, y)
            under = c == "=" and plane == LOW
            c = "~" if under else c
            kind = "vaulting" if LANTERN and top else "flags" if LANTERN else "ceiling" if ROOF and top else "grating" if ROOF and is_raised(x, y) else "floor" if ROOF else "ceiling" if top else "floor" if not is_sky(x, y) else "grating" if is_raised(x, y) or is_ramp(x, y) else "yard"
            own = K.painted(LEVEL, ("low" if plane == SECOND_CEILING else "roof") if top else "floor", x, y, p)
            base = (own[0] if own else paving[kind][(x * 7 + y * 3) % 3]).copy()
            points = np.linspace(0, 1, 5)
            corner = np.array([[light_at(min(max(x + u, x + 0.02), x + 0.98), min(max(y + v, y + 0.02), y + 0.98)) for u in points] for v in points])
            fine = np.stack([np.array(Image.fromarray(corner[..., k].astype(np.float32)).resize((p, p), Image.BILINEAR)) for k in range(3)], -1)
            if LANTERN:
                for i, j in FIRES:
                    fine *= 1 + np.exp(-((x + xx - i - 0.5) ** 2 + (y + yy - j - 0.5) ** 2) / 1.6)[..., None] * FIRELIGHT
            dark = np.ones((p, p))
            rim = np.zeros((p, p), bool)
            for (dx, dy), d in (((-1, 0), xx), ((1, 0), 1 - xx), ((0, -1), yy), ((0, 1), 1 - yy)):
                if is_covered(x, y, dx, dy):
                    continue
                beside = slant(x + dx, y + dy) if is_covered(x + dx, y + dy, -dx, -dy) else at(x + dx, y + dy)
                step = 0 if beside in K.WALLS or is_ramp(x, y) or is_ramp(x + dx, y + dy) else (-1 if is_pit(x + dx, y + dy) else height(x + dx, y + dy)) - height(x, y)
                if ROOF and top and beside not in K.WALLS:
                    continue
                if beside in K.WALLS + "c" or c == "c" or step > 0 or is_fenced(x, y, dx):
                    dark *= 1 - 0.45 * np.exp(-d * 7)
                if step < 0 and not LANTERN and not (top and is_pit(x + dx, y + dy)):
                    rim |= d < 0.1
                if not top and is_water(x + dx, y + dy) and not is_water(x, y):
                    base = base * np.where(d < 0.03, 0.45, np.where(d < 0.14, 1.25, 1))[..., None]
            if solid_corner(x, y):
                off = np.clip(-((xx - 0.5) * solid_corner(x, y)[0] + (yy - 0.5) * solid_corner(x, y)[1]) / math.sqrt(2), 0, None)
                dark *= 1 - 0.45 * np.exp(-off * 7)
            if is_track(x, y) and not top:
                sleeper = (abs((xx * 3) % 1 - 0.5) < 0.24) & (abs(yy - 0.5) < 0.42)
                base[sleeper] = base[sleeper] * 0.6
                off = abs(abs(yy - 0.5) - 0.28)
                base[off < 0.075] = [0.17, 0.16, 0.16]
                base[off < 0.04] = [0.40, 0.39, 0.42]
            base *= ((1 if own and own[1] else fine) * 1.15) * dark[..., None]
            if (x, y) in lamps and (top or is_sky(x, y) and not ROOF):
                bright = np.array(K.LAMP[lamps[x, y]][1])
                size = 0.3 if top else 0.14
                off = np.hypot(xx - 0.5, yy - 0.5) if K.ROUND_LAMPS else np.maximum(abs(xx - 0.5), abs(yy - 0.5))
                inside = off < size
                base[off < size + 0.06] = 0.16
                base[inside] = bright
            if not top and is_polished(x, y):
                thin[y * p:(y + 1) * p, x * p:(x + 1) * p] = K.veil(p, x, y, xx, yy)
            if not top and is_hole(x, y):
                holes[y * p:(y + 1) * p, x * p:(x + 1) * p] = ~((off < 0.075) | sleeper) if is_track(x, y) else True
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
                base[rim & stripe] = np.array(K.RIM_STRIPE) * fine[rim & stripe].clip(0.45, 1)
                base[rim & ~stripe] = 0.1
            if not top and c == "X" and LANTERN and K.WOODEN_HATCH:
                plank = np.minimum(xx % 0.2, 0.2 - xx % 0.2)
                hatch = np.maximum(abs(xx - 0.5), abs(yy - 0.5))
                wood = np.array([0.62, 0.42, 0.24]) * (0.8 + 0.8 * tile_noise(p, 1.0, 0.12) - 0.4 * (plank < 0.02))[..., None]
                base[hatch < 0.44] = [0.1, 0.09, 0.08]
                base[hatch < 0.4] = wood[hatch < 0.4]
                base[(abs(abs(yy - 0.5) - 0.24) < 0.04) & (hatch < 0.4)] = 0.3
            elif not top and c == "X":
                ring = np.maximum(abs(xx - 0.5), abs(yy - 0.5))
                base[ring < 0.44] = K.EXIT_RINGS[0]
                base[(ring % 0.16 < 0.06) & (ring < 0.44)] = K.EXIT_RINGS[1]
            if not top and c in LEVEL.get("thresholds", "DRLG"):
                stripe = ((xx + yy) * 6 % 1) < 0.5
                band = abs((yy if lies_across(x, y) else xx) - 0.5) < 0.22
                base[band & stripe] = np.array(K.STRIPES[c == "R"]) * 0.8
                base[band & ~stripe] = 0.12
            picture[y * p:(y + 1) * p, x * p:(x + 1) * p] = np.dstack([base, np.ones((p, p))])
    crop = slice(foot * p, head * p + 2 * RIM), slice(left * p, right * p + 2 * RIM)
    picture = np.pad(picture, ((RIM, RIM), (RIM, RIM), (0, 0)))[crop]
    holes = np.pad(holes, RIM)[crop]
    thin = np.pad(thin, RIM, constant_values=1)[crop]
    # What lies past the squares shows where a wall's foot is rounded the other way, so it goes on in their colours.
    away, near = distance_transform_edt(picture[..., 3] == 0, return_indices=True)
    over = plane == UP or top and (bool(RAMP_SQUARES) and not ROOF or "shaft" in LEVEL or plane == SECOND_CEILING or any(is_void(x, y) for y in range(HIGH) for x in range(WIDE)))
    solid = solid_rim(p, left, foot, picture.shape)
    if RAMP_SQUARES and (ROOF or TIPS):
        # The walls beside the way up are drawn before the floor at its head, so its rim must not run into them.
        first, last = (int(RIM + (j - foot) * p) for j in (RAMP_SQUARES[0][1], RAMP_SQUARES[-1][1] + 1))
        solid[max(first, 0):last] = False
    if top and "shaft" in LEVEL:
        # Nor may it be seen from below in the shaft, which its walls are drawn before.
        x0, y0, x1, y1 = LEVEL["shaft"]
        solid[max((y0 - foot) * p, 0):(y1 - foot) * p + 2 * RIM, max((x0 - left) * p, 0):(x1 - left) * p + 2 * RIM] = False
    wide = away <= (RIM if not over else np.where(solid, RIM, 1))
    picture = np.where(wide[..., None], picture[near[0], near[1]], 0)
    if holes.any():
        picture[holes[near[0], near[1]]] = 0
    elif thin.min() < 1:
        picture[..., 3] *= thin[near[0], near[1]]
    elif not over:
        picture = picture[..., :3]
    return np.clip(picture[::-1], 0, 1)


def save(a, name):
    Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(PICTURES / name, optimize=True)


def raw(part, k):
    return np.asarray(Image.open(RAW / f"{K.DERIVED.get(part, part)}-{k:02d}.png")).astype(float) / 255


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


BELOW_WINDOWS = np.array([0.72, 0.40, 0.30])


def gloom(part, k, w, h):
    """How much is left of a high wall's light, as its top is lost in the dark. A window keeps more."""
    if part not in ("nave", "naves", "lancet", "cliff", "casement", "chasm"):
        return 1
    slant = K.SLANTS[k]
    full = K.height(part)
    level = h * (full - K.EYE) / full
    tall = min(1, slant) * (1 + (1 / slant - 1) * (np.arange(w) + 0.5) / w)
    up = K.EYE + (level - np.arange(h)[:, None] - 0.5) * full / h / tall - (full - K.height("nave"))
    if part == "chasm":
        return np.clip((up - 0.04 + full - K.height("nave")) / 0.9, 0, 1)[..., None] ** 1.4
    left = np.clip(1.12 - 0.55 * np.clip((up - (1.4 if part in ("lancet", "casement") else 0.9)) / 1.1, 0, None) ** 1.3, 0.04, 1)[..., None]
    # A window is lit from behind, but not the wall below it.
    return np.where(up[..., None] < 0, left * BELOW_WINDOWS, left) if part == "casement" else left


def holes(part, k, w, h):
    return small(raw(part, k)[..., 3], w, h) > 0.4


def cut(part, k):
    """One render, made small, with the hole outside its four corners cut exactly."""
    a = render(part, k)
    out = []
    for w, h in K.SIZES:
        h = K.tall(part, h)
        solid = outline(part, k, w, h)
        if part in K.OPEN or part in K.PANES:
            solid = solid & holes(part, k, w, h)
        out.append(np.dstack([np.clip(small(a, w, h) * fades(part, k, w) * gloom(part, k, w, h), 0, 1) * solid[..., None], solid]))
    return out


def shines(part, k):
    """What light from the left end of a wall catches, then from its right one. The rest is see-through.

    A pixel is either there or not, as the watch's 16-bit buffers promise only one bit of alpha.
    """
    w, h = K.LIT_SIZE[0], K.tall(part, K.LIT_SIZE[1])
    colour = small(render(part, k), w, h) * fades(part, k, w) * gloom(part, k, w, h)
    if part in K.CELLAR:
        colour = colour / STONE_GAIN
    lean = small(np.asarray(Image.open(RAW / f"relief-{part}-{k:02d}.png").convert("RGB")) / 255, w, h) ** 2.2
    solid = outline(part, k, w, h)
    if part in ("flight", "flank"):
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
            if has(part, size):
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


def ready(name):
    a = Image.open(K.READY[name])
    a.save(PICTURES / f"{name}.png", optimize=True)
    return a.size


LENS, DISTANCE, RENDERED = 2.1, 5, 512


def photographed(name):
    """A model's pictures from render.py, which has its middle in theirs: each with where that middle is in it, and how many squares a pixel is."""
    m = K.MODELS[name]
    raw = [Image.open(RAW / f"{name}{p}-{v}.png") for p in range(m.get("poses", 1)) for v in range(m.get("first", 0), K.views(m))]
    solid = np.max([np.asarray(a)[..., 3] > 100 for a in raw], 0)
    y, x = np.nonzero(solid)
    half = max(RENDERED / 2 - x.min(), x.max() + 1 - RENDERED / 2)
    box = RENDERED / 2 - half, int(y.min()), RENDERED / 2 + half, int(y.max()) + 1
    wide, tall = m["wide"], round(m["wide"] * (box[3] - box[1]) / (2 * half))
    grain = tall / (box[3] - box[1])
    return [(np.asarray(a.crop(box).resize((wide, tall), Image.BOX)).astype(float) / 255, wide / 2, (RENDERED / 2 - box[1]) * grain) for a in raw], m["scale"] * DISTANCE / LENS / RENDERED * 2 * half / wide


def pack(pictures):
    """Fits pictures into one sheet, the tallest first, each cut to what of it is solid. Returns the sheet and for each where it is in there, its size, and where in the sheet the model's middle is. One that is listed twice is in it once, and one with nothing in it has no size."""
    cuts = {}
    for a, x, y in pictures:
        solid = a[..., 3] > 0.5
        if id(a) not in cuts and solid.any():
            rows, columns = np.nonzero(solid)
            top, left = rows.min(), columns.min()
            cuts[id(a)] = (a[..., :3] * solid[..., None], solid, left, top, columns.max() + 1 - left, rows.max() + 1 - top)
    order = sorted(cuts, key=lambda k: -cuts[k][5])
    best = None
    # The watch pads each row to 64 bytes, which is 32 pixels.
    for wide in range(int(max(c[4] for c in cuts.values())) + 31 & ~31, 513, 32):
        places, x, y, tall = {}, 0, 0, 0
        for k in order:
            w, h = cuts[k][4:]
            if x + w > wide:
                x, y, tall = 0, y + tall + 1, 0
            places[k] = int(x), int(y)
            x, tall = x + w + 1, max(tall, h)
        if best is None or wide * (y + tall) < best[0] * best[1]:
            best = wide, int(y + tall), places
    wide, tall, places = best
    sheet, cells = np.zeros((tall, wide, 4)), []
    for a, x, y in pictures:
        if id(a) not in cuts:
            cells.append([0] * 6)
            continue
        colour, solid, left, top, w, h = cuts[id(a)]
        column, row = places[id(a)]
        sheet[row:row + h, column:column + w] = np.dstack([colour, solid])[top:top + h, left:left + w]
        cells.append([column, row, int(w), int(h), round(float(column + x - left), 2), round(float(row + y - top), 2)])
    return sheet, cells


def model(name):
    """Packs all views of a thing, pose by pose, then those of its lamp. Returns what the watch needs to know of it, and its cells."""
    m = K.MODELS[name]
    pictures, unit = m["pictures"]() if "pictures" in m else photographed(name)
    sheet, cells = pack(pictures)
    save(sheet, f"model-{name}.png")
    first, views = m.get("first", 0), K.views(m)
    bodies = m.get("poses", 1) * (views - first)
    foot = max(y + h - middle for x, y, w, h, _, middle in cells[:bodies]) * unit
    up, front, size = (k * m["scale"] for k in m.get("eye", (0, 0, 0)))
    turns = m.get("round", K.VIEWS_ROUND)
    known = [unit, turns / 2 / math.pi, turns / m.get("fold", 1), views, first, bodies if len(cells) > bodies else -1, foot, up, front, size]
    return [round(k, 6) for k in known], [k for c in cells for k in c]


STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def past_train(x, y):
    """Where a train takes whoever gets to its button."""
    return [(LEVEL["track"][2], LEVEL["track"][0])] if "track" in LEVEL and (x, y) == LEVEL["button"] else []


def leads(x, y, dx, dy):
    """Whether anyone can walk from a square to the one beside it, doors aside."""
    if not is_open(x + dx, y + dy) or at(x + dx, y + dy) in "cCfv*◤◥◣◢" or is_water(x + dx, y + dy) or is_fenced(x, y, dx):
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
            if q not in seen and leads(x, y, dx, dy) and not (shut and at(*q) in "RKGH"):
                seen.add(q)
                todo.append(q)
        for q in past_train(x, y) + ([LEVEL["wire"][1]] if "wire" in LEVEL and (x, y) == LEVEL["wire"][0] else []):
            if q not in seen:
                seen.add(q)
                todo.append(q)
    return seen


def slant(x, y):
    """The letter of the part that goes across a square."""
    return LEVEL.get("slants", {}).get((x, y), LEVEL["slant"])


HALL_CLIMBS, HALL_DESCENDS = 64, 128


def hall_leads(x, y, layer, dx, dy):
    """The square of a hall that a step goes to, or None. The steps belong to the lower storey, and only their head meets the upper one."""
    nx, ny = x + dx, y + dy
    if not is_open(nx, ny):
        return None
    if layer:
        return (nx, ny, 1) if has_gallery(nx, ny) else (nx, ny, 0) if is_ramp(nx, ny) and dy < 0 else None
    if at(nx, ny) in "cCf":
        return None
    if is_ramp(x, y) == is_ramp(nx, ny):
        return nx, ny, 0
    if dy > 0:
        return (nx, ny, 1) if is_ramp(x, y) else (nx, ny, 0)
    return (nx, ny, 0) if dy < 0 and is_ramp(x, y) else None


def hall_check(name, spots):
    """Whether everything in a hall can be reached, and the way out from everywhere."""
    def reach(start):
        seen, todo = {start}, [start]
        while todo:
            q = todo.pop()
            for q in {hall_leads(*q, *d) for d in STEPS} - seen - {None}:
                seen.add(q)
                todo.append(q)
        return seen

    late = reach(next(q for c, q in spots if c == "@"))
    ends = {q for c, q in spots if c == "X"}
    assert ends <= late and all(q in late for _, q in spots), f"{name}: something can't be reached: {[(c, q) for c, q in spots if q not in late]}"
    assert all(ends & reach(q) for q in late), f"{name}: there is no way out of somewhere"


def hall_lay(x, y, layer):
    """As `lay` in `bake`, for one storey of a square."""
    if not is_open(x, y) or layer and not has_gallery(x, y):
        return 0
    ways = [hall_leads(x, y, layer, *d) for d in STEPS]
    links = sum({1: HALL_CLIMBS, -1: HALL_DESCENDS}.get(q[2] - layer, 0) for q in ways if q)
    fences = 0 if layer else is_fenced(x, y, 1) << 4 | is_fenced(x, y, -1) << 5
    return sum((q is not None) << i for i, q in enumerate(ways)) | links | fences | is_lofty(x, y) << 8 | has_gallery(x, y) << 9


def check(name, spots):
    start = next(q for c, q in spots if c == "@")
    early, late = reached(start, True), reached(start, False)
    assert all(q in early for c, q in spots if c == "k"), f"{name}: the key is behind its own door"
    assert all(q in late for c, q in spots), f"{name}: something can't be reached: {[(c, q) for c, q in spots if q not in late]}"
    assert LEVEL.get("scripted_end") or all("X" in [at(*q) for q in reached(spot, False)] for spot in late), f"{name}: there is no way out of somewhere"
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
    if (x, y) in WIRE:
        return min(WIRE[x, y]) + K.EYE > K.RAISED - 1e-6
    return is_raised(x, y) or is_ramp(x, y) and height(x, y, 0.05) + K.EYE > K.RAISED - 0.05


def book_task(task):
    """Every square is a task of its own, so that the longest level doesn't wait for one process."""
    global INDEXED
    n, cell = task
    if INDEXED[0] != n:
        enter(K.LEVELS[n])
        single = hall_faces() if STOREY else faces()
        found = indexed(single)[1]
        pairs = paired(single)
        INDEXED = n, single, found, pairs
    return hall_books(cell[:2], cell[2] == 1, *INDEXED[1:]) if STOREY else books(cell, *INDEXED[1:])


INDEXED = (None,)


def hall_books(cell, above, walls, index, pairs):
    """As `books`, for one of the two storeys that an eye in a square can be on.

    A sight line goes through the height of the gallery once at the most. So whatever is on the other side of it from the eye comes first, then the gallery's floor or its underside, then what is on the eye's side. The low half is sorted round the steps as elsewhere.
    """
    x, y = cell
    seen = hall_seen(cell, above, index)
    if seen is None:
        return None, None
    # Nothing that shows is ever behind an outer wall, so one of both storeys goes with what comes first. From above, the others cover the edge of the gallery's floor.
    is_rail = lambda f: f["over"] and NAMES[f["part"]] in ("balusters", "railing")
    last = [f["over"] and not is_rail(f) and (not above or "whole" in f) for f in walls]
    # But for a place with a low ceiling. From above it comes even before those. From below its ceiling would be drawn over them.
    beyond = lambda f: above and not any(is_lofty(*q) for q in f["cells"])

    def rank(f, last=False):
        squares = RAMP_SQUARES if f["slope"] else f["cells"]
        if last:
            return max(2 * (abs(i - x) + abs(j - y)) for i, j in squares) + LOWER + OUTSIDE
        if beyond(f):
            return max(2 * (abs(i - x) + abs(j - y)) for i, j in squares) + LOWER + OUTSIDE + BEYOND
        across = not f["over"] and any(lies_past(*q) for q in squares)
        rail = is_rail(f) and not has_gallery(*f["cells"][0])
        # From below all of the gallery is beyond its railing.
        if rail and not above:
            return LOWER + 1
        # What stands on the gallery is beyond a railing that is seen from outside it, but before one seen from there.
        most = min if rail else max
        return most(2 * (abs(i - x) + abs(j - y)) for i, j in squares) + LOWER * (f["over"] != above) + ACROSS * across

    def lies_past(i, j):
        """Whether the steps can be between a square and the viewer, by the line of their east side."""
        side, foot, head = RAMP_SQUARES[-1][0], RAMP_SQUARES[0][1], RAMP_SQUARES[-1][1]
        return (i > side) != (x > side) and not (y < foot and j < foot or y > head and j > head)

    ranks = [rank(*f) for f in zip(walls, last)]
    on_ramp = rank(dict(over=False, slope=True, cells=RAMP_SQUARES))
    far = {pair: some for pair, some in pairs.items() if away(cell, walls[pair]) > (HALL_PAIRS_FROM if walls[pair]["over"] == above else OTHER_PAIRS_FROM) and (walls[pair]["over"] or last[pair] or len({lies_past(*q) for q in walls[pair]["cells"]}) == 1) and ("whole" not in walls[pair] or above or is_last(walls[pair], is_open))}
    stands = [height(x, y, v) + K.EYE for v in (0, 1)] if is_ramp(x, y) else [(STOREY if above else 0) + K.EYE] * 2
    out = []
    for h in range(SECTORS):
        shown = {f for f, (headings, _) in seen.faces.items() if headings >> h & 1}
        for group, some in far.items():
            # What it adds that isn't in sight is hidden by what comes later.
            seen_of = shown.intersection(some)
            if len(seen_of) > 1 and ("whole" not in walls[group] or len({walls[f]["over"] for f in seen_of}) == 2):
                shown = shown - set(some) | {group}
        shown = sorted(shown, key=lambda f: (-ranks[f], not walls[f]["slope"], -away(cell, walls[f])))
        first = sum(ranks[f] >= LOWER for f in shown)
        lay = lambda plane: seen.depths.get((plane, h, False))
        sloping = lay(SLOPE)
        floor = lay(LOW)
        if sloping:
            # The floor goes on under the first step.
            floor = min(floor[0], sloping[0]) if floor else sloping[0], max(floor[1], sloping[1]) if floor else sloping[1]
        steps_at = sum(ranks[f] > on_ramp or walls[f]["slope"] for f in shown)
        roof = None if above else lay(CEILING)
        # So far off its picture would be no more than a shade.
        plain = roof and roof[0] > PLAIN_FROM
        flags = (seen.sky >> h & 1) | bool(floor) << 1 | above << 2 | bool(plain) << 3 | (steps_at if sloping else 0) << 4 | first << 14
        strips = bands(floor, HALL_EDGES, stands[0])
        coarse = bands(floor, LOW_EDGES, stands[0])
        under = 0 if plain else bands(roof, UNDER_EDGES, max(0, STOREY - stands[1]))
        landing = lay(UP)
        if landing:
            # With the top of the last step.
            landing = landing[0] - 0.25, landing[1] + 0.25
        raised = bands(landing, GALLERY_EDGES, max(0, stands[0] - STOREY)) if above else 0
        out.append([flags, strips, coarse, under, under, raised | bool(sloping) << 12] + [f | ranks[f] << 10 | 1 << 20 for f in shown])
    return out, bit_words((qy + layer * HIGH) * WIDE + qx for qx, qy, layer in seen.squares)


def undersides(picture, pixels):
    """The gallery's outline and that of each lower ceiling, each after its mean colour, for where they are drawn without a picture."""
    out, left = [], {(x, y) for y in range(HIGH) for x in range(WIDE) if is_open(x, y) and shows(CEILING, x, y)}
    x0, _, _, y1 = box(CEILING)
    while left:
        some, more = set(), [min(left)]
        while more:
            x, y = more.pop()
            if (x, y) in left and (not some or has_gallery(x, y) == has_gallery(*next(iter(some)))):
                left.remove((x, y))
                some.add((x, y))
                more += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
        # Its edges, each with the region on its left.
        after = {}
        for x, y in some:
            for (dx, dy), a, b in (((0, -1), (x, y), (x + 1, y)), ((1, 0), (x + 1, y), (x + 1, y + 1)), ((0, 1), (x + 1, y + 1), (x, y + 1)), ((-1, 0), (x, y + 1), (x, y))):
                if (x + dx, y + dy) not in some:
                    assert a not in after, "an outline that touches itself"
                    after[a] = b
        first = at = min(after)
        points, way = [], None
        while after:
            to = after.pop(at)
            if (to[0] - at[0], to[1] - at[1]) != way:
                points += at
            way, at = (to[0] - at[0], to[1] - at[1]), to
        assert at == first, "a gallery round a hole"
        shade = np.mean([picture[RIM + (y1 - y - 1) * pixels:RIM + (y1 - y) * pixels, RIM + (x - x0) * pixels:RIM + (x - x0 + 1) * pixels, :3].mean((0, 1)) for x, y in some], 0)
        out.append([int("".join(f"{int(v * 255 * PLAIN_LIGHT):02x}" for v in shade), 16), *points])
    return out


def bit_words(places):
    """A bit for each square, or for each of both storeys, in the watch's signed numbers."""
    bits = [0] * math.ceil(HIGH * WIDE * (2 if STOREY else 1) / 32)
    for i in places:
        bits[i // 32] |= 1 << i % 32
    return [b - (1 << 32) if b >> 31 else b for b in bits]


def indexed(walls):
    index = {}
    for i, f in enumerate(walls):
        for cell in f["cells"]:
            index.setdefault((*cell, f["side"]), []).append((i, f["base"], f["top"], NAMES[f["part"]]))
    return walls, index


def tinted(walls):
    """A row of tints for each of a few colours of light, ever darker for the distance, and which row each wall has."""
    colours, nearest = quantised(np.array([f["light"] for f in walls]), 2 * LEVELS if "zones" in LEVEL else LEVELS)
    fog = [max(0.28, 1.12 - (0.07 if STOREY else LEVEL.get("haze", 0.105)) * b) for b in range(FOGS)]
    return [int("".join(f"{int(min(255, max(0, v * f * 1.05) * 255)):02x}" for v in c), 16) for c in colours for f in fog], nearest


@contextlib.contextmanager
def other_time():
    """While the emergency lamps burn, or as it was at another time, whose lamps those are."""
    global LAMPS, DIM, LEVEL
    kept = LAMPS, DIM, LEVEL
    LAMPS, DIM, LEVEL = [(x, y, *(colour or ["alarm"])) for x, y, *colour in LEVEL["alarm"]], DIM * LEVEL.get("alarm_dim", ALARM_DIM), {**LEVEL, "past": True}
    try:
        yield
    finally:
        LAMPS, DIM, LEVEL = kept


def alarmed():
    """The tints and rows of the walls when only the emergency lamps burn, or nothing if the level has none. For another time, also the tints of whoever stands there."""
    if "alarm" not in LEVEL:
        return []
    with other_time():
        walls = faces()
        paired(walls)
        figures = [glows()] if LEVEL.get("then") else []
    tints, rows = tinted(walls)
    return [tints, [int(r) for r in rows], *figures]


def in_one(lists):
    """The lists for each heading in one, after where each begins and where the last ends, as every list of its own costs the watch 30 bytes."""
    starts = [len(lists) + 1]
    for l in lists:
        starts.append(starts[-1] + len(l))
    return starts + [v for l in lists for v in l]


def books(cell, walls, index, pairs):
    """For each heading, what the watch draws from a square: six numbers that say which strips, and how many walls come before the ramp, the raised floor and the ceiling, then the walls.

    A wall's rank is twice how many squares away it is, and one more on the raised floor, so that what stands up there comes before the ledge in front of it. Whatever lies across the line of the ramp's east side from the viewer is farther than all that doesn't, or a ramp and a ledge as long could each hide a part of the other.

    From above the raised floor, everything lower is drawn first, then that floor, then what stands on it. A sight line from above can't come back up through it, so that is right wherever they are. On the ramp itself, nothing is nearer than the ramp. From inside, a ceiling hides the top of what is outside.
    """
    x, y = cell
    seen, upper = seen_from(cell, index), is_upper(x, y)

    def rank(squares, over=False, beside=False):
        across = RAMP_SQUARES and any((i > RAMP_SQUARES[-1][0]) != (x > RAMP_SQUARES[-1][0]) for i, _ in squares)
        away = max(2 * (abs(i - x) + abs(j - y)) + is_raised(i, j) for i, j in squares)
        if "track" in LEVEL:
            # The train is between what is on either side of its track.
            row, j = LEVEL["track"][0], squares[0][1]
            if y == row:
                return away + ACROSS * (j != row or beside)
            return away + (ACROSS if j == row else BEYOND * ((j > row) != (y > row)))
        over = over or is_ramp(x, y) and all(is_ramp(*q) for q in squares)
        return away + LOWER * (upper and not over) + OUTSIDE * (not is_sky(x, y) and (is_sky(*squares[0]) or is_raised(*squares[0]) != is_raised(x, y))) + ACROSS * bool(across and not (upper and over))

    ranks = ranked = [rank(RAMP_SQUARES if f["slope"] else f["cells"], f["over"], f["side"] in (0, 1)) for f in walls]
    laid = CELLAR_EDGES if LANTERN else TIP_FLOOR_EDGES if TIPS else YARD_EDGES if RAMP_SQUARES or "slant" in LEVEL else FLOOR_EDGES
    far = {pair: some for pair, some in pairs.items() if "loft" in walls[pair] or away(cell, walls[pair]) > PAIRS_FROM}
    stands = K.EYE + min(WIRE.get(cell, (height(x, y, 0.02),)))
    snug = "low" in LEVEL and height(x, y, 0.02) + K.EYE < K.WALL
    out, pits = [], []
    for h in range(SECTORS):
        shown = {f: seen.faces[f][1] for f in seen.faces if seen.faces[f][0] >> h & 1}
        # The sides of pits come before the floor, whose near edge hides them, and nothing else is among them.
        deep = sorted((f for f in shown if walls[f]["base"] < 0), key=lambda f: -ranks[f])
        shown = {f: doors for f, doors in shown.items() if walls[f]["base"] >= 0}
        pits.append([math.ceil(seen.pits.get(h, 0) * 100)] + [f | 1023 << 10 | 1 << 20 for f in deep])
        # What nearer walls hide of three can be drawn all the same.
        # A line of sight from below passes a low ceiling's height only once. So what is above that and partly hidden by one comes first, and then the low ceilings.
        cut = lambda f: snug and (seen.cut.get(f, 0) >> h & 1 or is_low(x, y) and walls[f]["base"] >= K.WALL)
        first = {f for f in shown if cut(f)}
        for pair, some in far.items():
            if any(cut(f) for f in walls[pair].get("lofts", ())):
                continue
            some = [f for f in some if f in shown]
            if len({f in first for f in some}) > 1:
                continue
            if len(some) > 1:
                if some[0] in first:
                    first.add(pair)
                shown[pair] = functools.reduce(lambda a, b: a | b, [shown.pop(f) for f in some])
        through = shown
        ranks = [r + OUTSIDE * (f in first) for f, r in enumerate(ranked)]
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
        roofs = {plane: [bands(lay(plane, shut), ROOF_EDGES if LANTERN else HIGH_EDGES if ROOF else TIP_CEILING_EDGES if TIPS else CEILING_EDGES, ROOF - K.EYE - height(x, y, 0.98) - K.DECK * is_track(x, y) if ROOF else K.WALL - K.EYE - K.DECK * is_track(x, y)) for shut in (True, False)] for plane in (SECOND_CEILING, CEILING)}
        strips = lambda plane: (roofs[plane][1] >> 6) - (roofs[plane][1] & 63)
        if "low" in LEVEL:
            low = [bands(lay(SECOND_CEILING, shut), TIP_CEILING_EDGES if TIPS else CEILING_EDGES, K.WALL - K.EYE - height(x, y, 0.02) - K.DECK * is_track(x, y)) if snug else 0 for shut in (True, False)]
            roofs[CEILING] = [a | b << 12 for a, b in zip(roofs[CEILING], low)]
        high = not ROOF and strips(SECOND_CEILING) > strips(CEILING)
        roof = roofs[SECOND_CEILING if high else CEILING]
        low_seen = lay(LOW, False)
        flags = (seen.sky >> h & 1) | bool(low_seen or sloping) << 1 | upper << 2 | bool(high) << 3 | (ramp_at if sloping else 0) << 4 | lower << 14 | (sum(f in first for f in shown) if "low" in LEVEL else outside if roof[1] and not is_sky(x, y) else 0) << 24
        if not is_sky(x, y) and lay(DECK, False):
            wide = [d for d in (lay(UP, False), lay(DECK, False)) if d]
            seen.depths[UP, h, False] = min(d[0] for d in wide), max(d[1] for d in wide)
        raised = (floor(UP, False, stands - K.RAISED) if upper else 0) | (1 if ROOF and sloping else floor(SLOPE, False, 0)) << 12
        out.append([flags, floor(LOW, True, stands), floor(LOW, False, stands), *roof, raised]
                   + [f | ranks[f] << 10 | through[f] << 20 for f in shown])
    mirrored = []
    for h in range(SECTORS):
        shown = {f for f, headings in seen.mirrored.items() if headings >> h & 1}
        for pair, some in far.items():
            if len(shown & {*some}) > 1:
                shown = shown - {*some} | {pair}
        mirrored.append([f | ranks[f] << 10 | 1 << 20 for f in sorted(shown, key=lambda f: -ranks[f])])
    bits = [0] * math.ceil(HIGH * WIDE / 32)
    for qx, qy in seen.squares:
        bits[(qy * WIDE + qx) // 32] |= 1 << (qy * WIDE + qx) % 32
    return out, [b - (1 << 32) if b >> 31 else b for b in bits], in_one(mirrored) if any(mirrored) else None, in_one([p if len(p) > 1 or p[0] else [] for p in pits]) if any(len(p) > 1 or p[0] for p in pits) else None


def planes(level):
    """The pictures of floors and ceilings a level has: name, plane, and pixels for each square."""
    hilly = "zones" in level
    assert "low" not in level or "roof" in level, f"{level['name']}: low ceilings need a higher roof"
    low = [("roof", SECOND_CEILING, level.get("ceiling", K.CEILING_PIXELS))] if "low" in level else []
    return [("floor", LOW, level.get("pixels", K.FLOOR_PIXELS)), ("ceiling", CEILING, level.get("ceiling", K.CEILING_PIXELS))] + ([("raised", UP, K.RAISED_PIXELS)] + [("roof", SECOND_CEILING, K.CEILING_PIXELS)] * any("U" in row for row in level["zones"].split("\n")) if hilly and "roof" not in level and "storey" not in level else [("raised", UP, K.RAISED_PIXELS)] + low if hilly else low)


def twice(level):
    """The pictures again as they were at another time, if the level shows that."""
    return [(name, plane, pixels, False) for name, plane, pixels in planes(level)] + [(f"{name}then", plane, pixels, True) for name, plane, pixels in planes(level) if level.get("then")]


def packed(f, colour, used):
    """One number for a wall, as the watch takes longer to read a second one than to take this apart: x, y, side, squares long, or 0 for one across a square, part, colour of light, half squares high, and which of the level's lofts it has over it."""
    return f["x"] | f["y"] << 5 | (f["side"] & 3) << 10 | (len(f["cells"]) if f["side"] < 4 else 0) << 12 | used.index(f["part"]) << 14 | colour << 19 | int(f["base"] * 2) << 24 | f.get("loft", 0) << 27


def bake(n, pool):
    level = K.LEVELS[n]
    enter(level)
    if STOREY:
        spots = [(row[x], (x, y, layer)) for layer, rows in enumerate((ROWS, ABOVE)) for y, row in enumerate(rows) for x in range(WIDE) if (has_gallery(x, y) if layer else is_open(x, y)) and row[x] != "."]
        assert not any(c in DOOR_KINDS for c, _ in spots), "a door in a hall, whose walls are all drawn as if there was none"
        hall_check(level["name"], spots)
    else:
        spots = [(at(x, y), (x, y)) for y in range(HIGH) for x in range(WIDE) if is_open(x, y) and at(x, y) not in ".~cC=oKfv*◤◥◣◢"]
        # A level can name what nobody walks to, as another way leads there.
    check(level["name"], [(c, q) for c, q in spots if c not in level.get("apart", "")])
    boxes = []
    for name, plane, pixels, then in twice(level):
        with other_time() if then else contextlib.nullcontext():
            picture = (hall_ground if STOREY else ground)(pixels, plane)
        save(picture, f"{name}{K.tag(n)}.png")
        if STOREY and plane == CEILING:
            flat = undersides(picture, pixels)
        left, _, _, head = box(plane)
        if not then:
            boxes.append([left * pixels - RIM, head * pixels + RIM, pixels])
    walls = hall_faces() if STOREY else faces()
    paired(walls)
    hilly = "zones" in level
    tints, nearest = tinted(walls)
    places = [(x, y) for y in range(HIGH) for x in range(WIDE) if is_open(x, y) and at(x, y) not in "cCfv*" and not is_water(x, y) or (x, y) in WIRE or is_track(x, y) or (x, y) in LEVEL.get("flown", ())]
    squares = [(x, y) for y in range(HIGH) for x in range(WIDE)]
    if STOREY:
        storeys = [(*q, layer) for layer in (0, 1) for q in squares]
        places = [(*q, 0) for q in places] + [q for q in storeys if q[2] and (has_gallery(*q[:2]) or is_ramp(*q[:2]))]
    found = dict(zip(places, pool.map(book_task, [(n, q) for q in places], chunksize=1)))
    lists, sees, mirrors, pits = zip(*((*found.get(q, (None, None)), None, None)[:4] for q in (storeys if STOREY else squares)))
    kinds = {"~": CRATE if ROOF else GOO, "X": EXIT, "c": CRATE, "f": CRATE, "v": PIT, "*": PIT}
    kind = lambda x, y: DOOR + DOORS.index((x, y)) if (x, y) in DOORS else RAMP if is_ramp(x, y) else -1 - [*K.SLANTED].index(at(x, y)) if solid_corner(x, y) else kinds.get(at(x, y), FLOOR) if is_open(x, y) else SOLID
    leaves = {c: NAMES.index(part_of(c)) for c in DOOR_KINDS if any(c in row for row in ROWS)}
    if "mends" in level:
        leaves["mended"] = NAMES.index("mended")
    used = sorted({f["part"] for f in walls} | {*leaves.values()} | {NAMES.index(p) for p in K.WAGON if "track" in LEVEL} | {NAMES.index(p) for states in level.get("props", {}).values() for p in states})
    if level.get("then"):
        used = sorted({*used} | {NAMES.index(K.THEN[NAMES[p]]) for p in used if NAMES[p] in K.THEN})
    assert len(used) <= 32 and (not LANTERN or all(NAMES[p] in K.CELLAR for p in used)), f"{level['name']}: {len(used)} parts, or one that a lantern can't light"
    start = next(q for c, q in spots if c == "@")
    lay = lambda x, y: sum(leads(x, y, *d) << i for i, d in enumerate(STEPS)) | is_fenced(x, y, 1) << 4 | is_fenced(x, y, -1) << 5 | is_sky(x, y) << 8 | is_raised(x, y) << 9 | is_upper(x, y) << 10 if is_open(x, y) else 0
    if STOREY:
        cells = [kind(x, y) if layer == 0 else (EXIT if ABOVE[y][x] == "X" else FLOOR) if has_gallery(x, y) else AIR if is_open(x, y) and is_lofty(x, y) else SOLID for x, y, layer in storeys]
        spots = [(c, (x, y + layer * HIGH)) for c, (x, y, layer) in spots]
        lays = [hall_lay(*q) for q in storeys]
    else:
        cells, lays = [kind(*q) for q in squares], [lay(*q) for q in squares] if hilly else []
    ramp = [*RAMP_SQUARES[0], RAMP_SQUARES[-1][0] + 1, RAMP_SQUARES[-1][1] + 1] if hilly else []
    out = [level["name"], used, [packed(f, int(k), used) for f, k in zip(walls, nearest)], tints, sees, cells,
           [[x, y, int(lies_across(x, y)), DOOR_KINDS.index(at(x, y))] for x, y in DOORS],
           [[K.MONSTERS.index(c), *q] + [level.get("looks", {}).get(q, 180)] * bool(K.MODELS) for c, q in spots if c in K.MONSTERS], [[K.ITEMS.index(c), *q] for c, q in spots if c in K.ITEMS], [*start, level.get("facing", 90)],
           boxes, lays, ramp, [list(q) for q in squares if at(*q) == "o"], list(level.get("trap", [])), [p for p in used if has(NAMES[p], 0) and NAMES[p] not in level.get("coarse", ())], decks() if hilly and not STOREY else [],
           ROOF or 0, int("".join(f"{v:02x}" for v in level.get("lantern", (0, 0, 0))), 16), [list(q) for q in squares if at(*q) == "f"], list(mirrors) if any(mirrors) else [], water_box(), banks()] + ([STOREY, level["chains"], level["beam"], flat] if STOREY else []) + ([0, *extras(level, pits), *more(level, walls, used, leaves)] if TIPS or K.TELLS else [])
    (APP / "resources" / f"level{K.tag(n)}.json").write_text(json.dumps(out, separators=(",", ":")))
    sizes = [len(h) - 6 for b in lists if b for h in b]
    if K.PACKED:
        lists = [b and bound(b) for b in lists]
    for i in range(BOOK_FILES):
        (APP / "resources" / f"books{K.tag(n)}{i}.json").write_text(json.dumps(lists[WIDE * (len(lists) // WIDE * i // BOOK_FILES):WIDE * (len(lists) // WIDE * (i + 1) // BOOK_FILES)], separators=(",", ":")))
    return f"{level['name']}: {len(walls)} faces, {len(used)} parts, longest list {max(sizes)}, mean {sum(sizes) / len(sizes):.1f}"


def bound(books):
    """One square's books as one list: how many walls any of them has, those walls in an order that suits all, then for each book its six numbers and a bit for each of its walls."""
    before = {}
    for book in books:
        for i, wall in enumerate(book[6:]):
            before.setdefault(wall, set()).update(book[6:][i - 1:i])
    walls = [*graphlib.TopologicalSorter(before).static_order()]
    out = [len(walls), *walls]
    for book in books:
        shown = {*book[6:]}
        assert [w for w in walls if w in shown] == book[6:]
        words = [sum(1 << k for k, w in enumerate(walls[at:at + 32]) if w in shown) for at in range(0, len(walls), 32)]
        out += book[:6] + [w - (1 << 32) if w >> 31 else w for w in words]
    return out


def extras(level, pits):
    """What only some levels have: the pits as each square sees them, the zip line, the places where the view tips, and the track of a train with its button."""
    first, last, heights = level.get("wire", ((0, 0), (0, 0), ()))
    return [list(pits) if any(pits) else [], [*map(float, (*first, *last, *heights))] if heights else [], [[*map(float, t[:5]), t[5]] for t in level.get("tips", [])], [*level["track"], *level["button"]] if "track" in level else []]


def more(level, walls, used, leaves):
    """What only the levels of an app with a story have: which part each kind of door is of, then what `K.story` makes of the level's script."""
    if not K.TELLS:
        return []
    # For each prop, its walls and the parts of its states.
    props = {c: [[i for i, f in enumerate(walls) for (x, y) in f["cells"][:1] if NAMES[f["part"]] == states[0] and at(x + SIDES[f["side"]][0][0], y + SIDES[f["side"]][0][1]) == c[0]], [used.index(NAMES.index(p)) for p in states],
                 *next((x, y) for y in range(HIGH) for x in range(WIDE) if at(x, y) == c[0])] for c, states in level.get("props", {}).items()}
    unseen = [c for c, (own, *_) in props.items() if not own]
    assert not unseen, f"{level['name']}: no wall shows props {unseen}"
    models = {K.MODEL_OF[c] for row in ROWS for c in row if c in K.MODEL_OF} | {t["sprite"] for t in K.things(level).values() if t.get("sprite") in K.MODELS} | {*level.get("models", ())}
    models = {K.SMALLER[m] if m in level.get("small", ()) else m for m in models}
    return [[used.index(leaves[c]) if c in leaves else -1 for c in (*DOOR_KINDS, "mended")], K.story(level, props, DOORS), sorted([*K.MODELS].index(m) for m in models), list(level.get("shaft", ())), [used.index(NAMES.index(p)) for p in LOFTS], [list(b) for b in level.get("low", ())], alarmed(), float(level.get("roofhaze", 0.12)), glows(), [used.index(NAMES.index(K.THEN.get(NAMES[p], NAMES[p]))) for p in used] if level.get("then") else [], "polished" in level]


# The brightest tint, which leaves room for a flash to show on a figure.
FIGURE_MOST = 235
# How bright a figure still is where no lamp reaches, and the light that shows it in full.
FIGURE_DARK, FIGURE_FULL = 0.3, 0.75


def glows():
    """The tint of whoever stands in the middle of each square, by the colour of its lamps. A wall has what the squares beside it have, for the watch to blend towards."""
    light = {(x, y): light_at(x + 0.5, y + 0.5) for y in range(HIGH) for x in range(WIDE) if is_open(x, y)}
    out = []
    for y in range(HIGH):
        for x in range(WIDE):
            near = [light[q] for q in ([(x, y)] if (x, y) in light else [(x + i, y + j) for i in (-1, 0, 1) for j in (-1, 0, 1)]) if q in light]
            seen = np.mean(near, 0) if near else np.ones(3)
            most = max(seen.max(), 1e-6)
            tint = seen / most * (FIGURE_DARK + (1 - FIGURE_DARK) * min(1, most / FIGURE_FULL))
            out.append(int("".join(f"{int(FIGURE_MOST * v):02x}" for v in tint), 16))
    return out


def has(part, size):
    return part not in K.DRAWN and (size != 0 or part not in K.SLIGHT) and (size != 2 or part not in K.LONG)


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
    if not (RAW / "sky.png").exists():
        return np.zeros((K.SKY[1], K.SKY[0], 3))
    a = np.asarray(Image.open(RAW / "sky.png").convert("RGB")) / 255
    return np.roll(small(a, *K.SKY), K.SKY[0] // 2, axis=1)


def number(part):
    return NAMES.index(part) if part in NAMES else -1


def main(asked):
    """Makes the parts and the levels that are asked for, or all of them, and lists all there are."""
    PICTURES.mkdir(parents=True, exist_ok=True)
    sizes = [size for names, wide in K.SPRITES for size in [ready(names[0]) if names[0] in K.READY else thing(names, wide)] * len(names)]
    models = [model(name) for name in K.MODELS]
    with ProcessPoolExecutor(6) as pool:
        shaped = pool.map(shape, [p for p in NAMES if p not in K.DRAWN and (not asked or p in asked)])
        for n in range(len(K.LEVELS)):
            if not asked or str(K.tag(n)) in asked:
                print(bake(n, pool))
        list(shaped)
    pictures = [f"{p}-{n}{s}" for n in range(3) for p in NAMES for s in range(3) if has(p, n)] + [f"{p}-lit" for p in NAMES if has(p, 0)]
    sprites = [n for names, _ in K.SPRITES for n in names]
    grounds = [f"{g}{K.tag(n)}" for n in range(len(K.LEVELS)) for g, *_ in twice(K.LEVELS[n])]
    lines = ["<resources>", "<drawables>"]
    save(sky(), "sky.png")
    for name, (wide, tall) in (("tread", K.TREAD), ("riser", K.RISER)):
        save(step(name, wide, tall), f"{name}.png")
    # Two steps' fronts, for where the top between them is too thin to see.
    save(np.concatenate([step("riser", *K.RISER)] * 2), "risers.png")
    for n in pictures + sprites + [f"model-{name}" for name in K.MODELS] + grounds + ["sky", "tread", "riser", "risers"]:
        # The floors would be 4 of the app's 9 MB unpacked, and each is only read once a level. Unpacked, a picture's edges are only solid or not.
        packed = ' packingFormat="png"' if n in grounds or n == "sky" or n in K.SOFT else ""
        lines.append(f'    <bitmap id="{n.replace("-", "_")}" filename="kit/{n}.png" dithering="none" automaticPalette="false"{packed}/>')
    lines += ['    <bitmap id="Icon" filename="icon.png"/>', "</drawables>"]
    lines += [f'<jsonData id="Level{n}" filename="level{n}.json"/>' for n in map(K.tag, range(len(K.LEVELS)))]
    lines += [f'<jsonData id="Books{n}{i}" filename="books{n}{i}.json"/>' for n in map(K.tag, range(len(K.LEVELS))) for i in range(BOOK_FILES)]
    lines += [f'<jsonData id="Cells{i}" filename="cells{i}.json"/>' for i in range(len(models))] + ["</resources>"]
    for i, (_, cells) in enumerate(models):
        (APP / "resources" / f"cells{i}.json").write_text(json.dumps(cells, separators=(",", ":")))
    (APP / "resources" / "kit.xml").write_text("\n".join(lines) + "\n")

    def refs(kind, names):
        return ", ".join(f"Rez.{kind}.{n.replace('-', '_')}" if n else "null" for n in names)

    rows = [refs("Drawables", [has(p, n) and f"{p}-{n}{s}" for s in range(3)]) for n in range(3) for p in NAMES]
    # The compiler stops at an extended function whose one statement is over 4 KB.
    pieces = [",\n    ".join(rows[i:i + 60]) for i in range(0, len(rows), 60)]
    more = "".join(f"    all.addAll(sheets{i}());\n" for i in range(1, len(pieces)))
    sheets = f"function sheets() as Array<ResourceId?> {{\n    var all = sheets0();\n{more}    return all;\n}}\n" + "".join(f"\n(:extendedCode)\nfunction sheets{i}() as Array<ResourceId?> {{\n    return [\n    {piece}\n    ] as Array<ResourceId?>;\n}}\n" for i, piece in enumerate(pieces))
    shone = refs("Drawables", [has(p, 0) and f"{p}-lit" for p in NAMES])
    (APP / "source" / "Baked.mc").write_text(f"""// Written by art/bake.py.
import Toybox.Lang;

const EYE = {K.EYE};
const WALL = {K.WALL};
const TALLNESS = {json.dumps([float(K.height(p)) for p in NAMES])} as Array<Float>;
const SHEET_WIDE = {json.dumps([w for w, _ in K.SIZES])} as Array<Number>;
const MIDDLE_WIDE = {K.SIZES[1][0]};
const SMALL_WIDE = {K.SIZES[2][0]};
const SHEET_TALL = {json.dumps([[K.tall(p, h) for p in NAMES] for _, h in K.SIZES])} as Array<Array<Number> >;
const LIT_WIDE = {K.LIT_SIZE[0]};
const LIT_TALL = {json.dumps([K.tall(p, K.LIT_SIZE[1]) for p in NAMES])} as Array<Number>;
const LIT_EVERY = {K.LIT_EVERY};
const LIT_GAIN = {LIT_GAIN};
const RAIL_PART = {number("rail")};
const DOOR_PART = {number("door")};
// The side of a train's closed wagon, its end and its back.
const WAGON_PART = {number(K.WAGON[0])};
const WAGON_END_PART = {number(K.WAGON[1])};
const WAGON_BACK_PART = {number(K.WAGON[2])};
// The parts that have a straight rail along the floor and the ceiling, and its colour.
const RAILED = {json.dumps([NAMES.index(p) for p in K.RAILED])} as Array<Number>;
const RAIL_COLOUR = {K.RAIL_COLOUR};
// The parts that can be seen through, for depth.ts.
const OPEN_PARTS = {json.dumps(sorted(NAMES.index(p) for p in K.OPEN))} as Array<Number>;
const CRACK_PART = {number("crack")};
const STEP = {K.STEP};
const MOST = {K.MOST};
const LEVEL_WIDE = {len(K.rows(K.LEVELS[0])[0])};
const LEVEL_HIGH = {len(K.rows(K.LEVELS[0]))};
const RAISED = {K.RAISED};
const FLOOR_EDGES = {json.dumps([round(e, 4) for e in FLOOR_EDGES])} as Array<Float>;
const YARD_EDGES = {json.dumps([round(e, 4) for e in YARD_EDGES])} as Array<Float>;
const CEILING_EDGES = {json.dumps([round(e, 4) for e in CEILING_EDGES])} as Array<Float>;
const TIP_FLOOR_EDGES = {json.dumps([round(e, 4) for e in TIP_FLOOR_EDGES])} as Array<Float>;
const TIP_CEILING_EDGES = {json.dumps([round(e, 4) for e in TIP_CEILING_EDGES])} as Array<Float>;
const STEEPEST_TIP = {K.STEEPEST_TIP};
const CELLAR_EDGES = {json.dumps([round(e, 4) for e in CELLAR_EDGES])} as Array<Float>;
const HIGH_EDGES = {json.dumps([round(e, 4) for e in HIGH_EDGES])} as Array<Float>;
const ROOF_EDGES = {json.dumps([round(e, 4) for e in ROOF_EDGES])} as Array<Float>;
const HALL_EDGES = {json.dumps([round(e, 4) for e in HALL_EDGES])} as Array<Float>;
const LOW_EDGES = {json.dumps([round(e, 4) for e in LOW_EDGES])} as Array<Float>;
const GALLERY_EDGES = {json.dumps([round(e, 4) for e in GALLERY_EDGES])} as Array<Float>;
const UNDER_EDGES = {json.dumps([round(e, 4) for e in UNDER_EDGES])} as Array<Float>;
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
// Of its top row, for above it.
const SKY_TOP = 0x{"".join(f"{round(v * 255):02X}" for v in sky()[0].mean(0))};
const FOGS = {FOGS};
const SECTORS = {SECTORS};
const SPRITE_WIDE = {json.dumps([w for w, _ in sizes])} as Array<Number>;
const SPRITE_TALL = {json.dumps([h for _, h in sizes])} as Array<Number>;

enum {{ {", ".join(f"SPRITE_{n.upper()}" for n in sprites)} }}

// Of each thing that is seen from every side: how many squares a pixel is, its directions in a radian and in each part of a turn that looks alike, its views, its first view, where the pictures of its lamp start or -1, how far its lowest point is below its middle, and its lamp if that has none: how high, how far to the front and how wide.
const MODELS = {json.dumps([[*map(float, m)] for m, _ in models])} as Array<Array<Float> >;
// For each of MODELS, the one that a level without its own pictures draws it with, or -1.
const MODEL_SMALLER = {json.dumps([[*K.MODELS].index(K.SMALLER[m]) if m in K.SMALLER else -1 for m in K.MODELS])} as Array<Number>;
// For each of the flyer's pictures: where the hub of its blades is, then where their right and their front point, to the right and up in squares.
const BLADES = {json.dumps(K.BLADES())} as Array<Float>;
const BLADES_SPRITE = {sprites.index("blades") if "blades" in sprites else -1};
const STEAM_SPRITE = {sprites.index("steam0") if "steam0" in sprites else -1};
const SHADE_SPRITE = {sprites.index("shade") if "shade" in sprites else -1};
// How many squares the shade reaches from its middle.
const SHADE_REACH = {K.SHADE_REACH};
const SOFT_SPRITES = {json.dumps([sprites.index(n) for n in K.SOFT])} as Array<Number>;
// The models of the kinds of monster, item and barrel, or -1.
const MONSTER_MODELS = {json.dumps([[*K.MODELS].index(K.MODEL_OF[c]) if c in K.MODEL_OF else -1 for c in K.MONSTERS])} as Array<Number>;
const ITEM_MODELS = {json.dumps([[*K.MODELS].index(K.MODEL_OF[c]) if c in K.MODEL_OF else -1 for c in K.ITEMS])} as Array<Number>;
const BARREL_MODEL = {[*K.MODELS].index(K.MODEL_OF["o"]) if "o" in K.MODEL_OF else -1};
const UNLIT = 0x{K.UNLIT:06X};
const EYE_SPRITE = {sprites.index(K.EYES) if K.EYES else -1};
const EYE_PIXELS = {sizes[sprites.index(K.EYES)][0] if K.EYES else 1};

// By size, then part, then slant. A slight part has no large ones.
(:extendedCode)
{sheets}
// For each part, what light from the left catches at every other slant, above the same for the right.
(:extendedCode)
function litSheets() as Array<ResourceId?> {{
    return [{shone}] as Array<ResourceId?>;
}}

(:extendedCode)
function sprites() as Array<ResourceId> {{
    return [{refs("Drawables", sprites)}] as Array<ResourceId>;
}}

(:extendedCode)
function modelSheets() as Array<ResourceId> {{
    return [{refs("Drawables", [f"model-{name}" for name in K.MODELS])}] as Array<ResourceId>;
}}

// Each level's floor and ceiling, then its raised floor and the ceiling over that.
(:extendedCode)
function grounds() as Array<Array<ResourceId> > {{
    return [{", ".join("[" + refs("Drawables", [f"{g}{K.tag(n)}" for g, *_ in twice(K.LEVELS[n])]) + "]" for n in range(len(K.LEVELS)))}] as Array<Array<ResourceId> >;
}}

(:extendedCode)
function levelNames() as Array<String> {{
    return {json.dumps([level["name"] for level in K.LEVELS])} as Array<String>;
}}

(:extendedCode)
function levels() as Array<ResourceId> {{
    return [{refs("JsonData", [f"Level{K.tag(n)}" for n in range(len(K.LEVELS))])}] as Array<ResourceId>;
}}

// For each of MODELS its pictures, pose by pose and then its lamp's: where each is in the sheet, how wide and tall it is, and where in the sheet the thing's own middle is.
(:extendedCode)
function modelCells() as Array<ResourceId> {{
    return [{refs("JsonData", [f"Cells{i}" for i in range(len(models))])}] as Array<ResourceId>;
}}

// Each level's books in pieces, as loading one takes twice its size.
(:extendedCode)
function shelves() as Array<Array<ResourceId> > {{
    return [{", ".join("[" + refs("JsonData", [f"Books{K.tag(n)}{i}" for i in range(BOOK_FILES)]) + "]" for n in range(len(K.LEVELS)))}] as Array<Array<ResourceId> >;
}}
""")
    icon = Image.open(PICTURES / f"{K.ICON}-01.png").convert("RGB").crop((3 * K.WIDE, 0, 4 * K.WIDE, K.WIDE)).resize((60, 60))
    icon.save(APP / "resources" / "icon.png")


if __name__ == "__main__":
    main(sys.argv[1:])
