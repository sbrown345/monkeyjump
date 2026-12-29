"""Two rooms that test the engine: a hall whose low aisles open into a high middle, and a tank crossed by a walkway that lies across the squares. kit.py has what the letters mean."""
import math
import sys
from pathlib import Path

import numpy as np

from kit import *

HERE = Path(__file__).resolve().parent
APP = HERE.parent
OUT = APP.parents[1] / "out" / "sluice"
PICTURES = APP / "resources" / "kit"

ROOF_HIGH = 3.5
PARTS = {"P": "tile", "S": "pipes", "T": "vat", "M": "gauges", "B": "slab", "O": "porthole", "W": "window", "D": "door", "R": "door", "L": "slab", "G": "tile"}
WALLS = "PSTMBOW"
NAMES = ["tile", "pipes", "vat", "gauges", "door", "upper", "uppers", "halltile", "vatup", "hallvat", "slab", "slabup", "hallslab", "porthole", "window", "hallpipes", "tiles", "slabs", "slabups"]
CELLAR, HALL, DERIVED, CLIFFS, LONG, DRAWN, OPEN, PANES = [], [], {}, {}, (), (), (), ()
SLIGHT = ("upper", "uppers", "halltile", "vatup", "hallvat", "slabup", "hallslab", "porthole", "window", "hallpipes", "tiles", "slabs", "slabups")
# Far walls that a low ceiling partly hides are drawn as these and not as a stack, so each wall of the high rooms needs its own. Without them such views have half as many walls again.
PAIRS = {"tile": ("tiles", 2), "upper": ("uppers", 2), "slab": ("slabs", 2), "slabup": ("slabups", 2)}
STACKS = {"tile": ("halltile", "upper"), "vat": ("hallvat", "vatup"), "slab": ("hallslab", "slabup"), "pipes": ("hallpipes", "vatup")}
HEIGHTS.update({**{p: ROOF_HIGH - WALL for p in ("upper", "uppers", "vatup", "slabup", "slabups")}, **{p: ROOF_HIGH for p in ("halltile", "hallvat", "hallslab", "hallpipes")}})
WAGON = ("tile", "tile", "tile")
ICON = "gauges"
TELLS = PACKED = True
STRIPES, RIM_STRIPE = ([0.85, 0.80, 0.66], [0.8, 0.08, 0.06]), [0.85, 0.80, 0.66]

# The machines, pickups and guns are finished pictures from Kitbash, so nothing here renders them.
SPRITES = [(["drone0", "drone1"], 64), (["brute0", "brute1", "brute2"], 58), (["warden0", "warden1"], 88), (["health"], 36), (["ammo"], 36), (["key"], 24), (["barrel"], 48), (["gun"], 110), (["rockets"], 48), (["launcher0", "launcher1"], 128),
           (["rocket0", "rocket1"], 64), (["turned0", "turned1"], 64), ([f"boom{n}" for n in range(5)], 96), (["puff"], 32), ([f"brazier{n}" for n in range(3)], 72), (["lamp"], 64)]
# Each by itself, as only the first of a group is copied.
SPRITES = [([n], wide) for names, wide in SPRITES for n in names]
READY = {n: PICTURES / f"{n}.png" for names, _ in SPRITES for n in names}

MAP = """
PPPPPPPPPPPPPBBBOBBOBBBBBB
PPWWPPPPWWPPPB◤........◥BB
P........oPPB◤..........◥B
P..h....a.PPB.....d......B
P.........PPB............B
S...TT....GrB..........d.B
S...TT....PPB............B
P.........D..............O
S.........PPB............B
S...SS....PbL......d.....B
P...SS..b.PPB............B
P.........PPB............B
PMP.....PMPPB◣..........◢B
PPM..@..MPPPPB◣....aX..◢BB
PPPPPPPPPPPPPBBBBMBBOBBBBB
"""
# Where the walkway's middle runs, and half its width. Off it, inside the tank, is the coolant.
TANK = (13, 1, 25, 14)
WALKWAY = [((13.0, 7.5), (15.4, 7.5), 0.9), ((15.4, 7.5), (18.2, 11.4), 0.62), ((18.2, 11.4), (22.6, 9.4), 0.62), ((22.6, 9.4), (20.6, 5.0), 0.62), ((20.6, 5.0), (20.4, 1.0), 0.75), ((18.2, 11.4), (18.2, 11.4), 1.25), ((22.6, 9.4), (22.6, 9.4), 1.1), ((20.6, 5.0), (20.6, 5.0), 1.1)]
# Amber in the aisles, daylight in the hall's middle, red in the ways between, cold light over the tank and warm light at its end.
LAMPS = [(11, 9, "amber"), (5, 1, "white"), (2, 4, "amber"), (2, 9, "amber"), (2, 12, "amber"), (6, 7, "day"), (7, 10, "day"), (11, 7, "red"), (18, 11, "cold"), (22, 9, "cold"), (20, 5, "cold"), (15, 7, "cold"), (20, 2, "amber")]
# Behind the hall's wall, for whoever looks: the square that counts as found.
SECRET = (11, 9)
# The hall's vats and the ledge from west, south to east, north, the lift to that, and the press over the walkway.
VATS = [(4, 4, 6, 6), (4, 8, 6, 10)]
LIFT, LEDGE, PRESS = (4, 12), (5, 12, 7, 13), (21, 6)
LAMP = {"white": ([0.62, 0.62, 0.58], [0.95, 1.0, 1.0]), "amber": ([0.95, 0.56, 0.18], [1.0, 0.80, 0.42]), "day": ([0.72, 0.76, 0.70], [1.0, 1.0, 0.95]), "red": ([0.62, 0.22, 0.14], [1.0, 0.42, 0.30]), "cold": ([0.28, 0.52, 0.72], [0.75, 0.95, 1.0])}
# These shine by themselves.
SELF_LIT = {"window": (1.0, 0.94, 0.82), "porthole": (0.86, 0.96, 1.0)}
COMMON = dict(dim=(0.33, 0.35, 0.40), plates=(0.9, 0.95, 1.0), facing=0, slant="B", pixels=32, ceiling=20, trap=(14, 10, 20, 13), thresholds="D", coarse=("tile", "pipes", "gauges", "vat", "door", "slab"), map=MAP)
LEVELS = [
    dict(name="THE SLUICE", roof=ROOF_HIGH, low=[(1, 1, 10, 4), (1, 4, 4, 14), (10, 7, 13, 8), (10, 9, 12, 10), (11, 5, 13, 6)], loft="upper", lofts={"vat": "vatup", "pipes": "vatup", "slab": "slabup", "porthole": "slabup", "gauges": "slabup"}, lamps=LAMPS, **COMMON),
    # The same rooms under one low ceiling, to tell what the height costs.
    dict(name="LOW ROOMS", lamps=LAMPS, **COMMON),
]
COOLANT_LIGHT = np.array([0.10, 0.34, 0.42])


def off_walkway(x, y):
    """How far places in the tank are from the walkway's edge, below 0 on it."""
    out = np.full(np.broadcast(x, y).shape, 99.0)
    for (ax, ay), (bx, by), half in WALKWAY:
        long = (bx - ax) ** 2 + (by - ay) ** 2
        t = np.clip(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long, 0, 1) if long else 0.0
        out = np.minimum(out, np.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) - half)
    return out


def in_tank(x, y):
    return TANK[0] <= x < TANK[2] and TANK[1] <= y < TANK[3]


def grain(p, much, seed):
    return np.random.default_rng(seed).normal(0, much, (p, p))


def deck(p, xx, yy, seed):
    """Riveted plates, two to a square."""
    v = yy * 2 % 1
    seam = (np.minimum(xx, 1 - xx) < 0.03) | (np.minimum(v, 1 - v) < 0.06)
    rivet = np.hypot(np.minimum(xx, 1 - xx) - 0.12, (np.minimum(v, 1 - v) - 0.24) / 2) < 0.04
    shade = 0.52 + grain(p, 0.025, seed) - 0.24 * seam + 0.16 * rivet
    return shade[..., None] * np.array([0.78, 0.88, 1.0])


def stripes(u, dark=0.12):
    return np.where((u % 1 < 0.5)[..., None], np.array([0.92, 0.68, 0.14]), dark)


def planks(p, xx, yy, seed):
    """Boards that run north, three to a square."""
    u = xx * 3 % 1
    tone = np.random.default_rng(seed).uniform(-0.08, 0.08, 3)[(xx * 3).astype(int)]
    streak = np.repeat(np.random.default_rng(seed + 1).normal(0, 0.03, (1, p)), p, 0)
    end = abs(yy - (0.25 + 0.3 * (xx * 3).astype(int))) < 0.02
    return (0.72 + tone + streak + grain(p, 0.015, seed) - 0.36 * ((np.minimum(u, 1 - u) < 0.06) | end))[..., None] * np.array([0.86, 0.62, 0.40])


def grating(p, xx, yy):
    bars = (xx * 6 % 1 < 0.34) | (yy * 2 % 1 < 0.14)
    return np.where(bars, 0.72, 0.13)[..., None] * np.array([1.0, 0.92, 0.88])


def diamonds(p, xx, yy, seed):
    """Two colours of tile laid askew."""
    a, b = (xx + yy) * 2, (xx - yy) * 2
    dark = (np.floor(a) + np.floor(b)) % 2 == 0
    joint = np.minimum.reduce([a % 1, 1 - a % 1, b % 1, 1 - b % 1]) < 0.05
    base = np.where(dark[..., None], np.array([0.34, 0.40, 0.40]), np.array([0.86, 0.84, 0.74]))
    return base * (1 + grain(p, 0.03, seed) - 0.35 * joint)[..., None]


# Panes in the hall's high roof, from west, south to east, north, and where the sun through them falls.
SKYLIGHT, SUNLIT = (6.0, 6.0, 8.0, 12.0), (6.7, 5.4, 8.9, 11.4)


def inside(box, x, y):
    return (x > box[0]) & (x < box[2]) & (y > box[1]) & (y < box[3])


def panes(box, x, y, bar):
    """Glass, two panes wide, without its bars."""
    u, v = (x - box[0]) % 1, (y - box[1]) % 1.5
    return inside(box, x, y) & (np.minimum(u, 1 - u) > bar) & (np.minimum(v, 1.5 - v) > bar)


def overhead(plane, x, y, p, xx, yy, seed):
    wx, wy = x + xx, y + yy
    if x >= 13:
        # Rings and spokes over the middle of the tank.
        dx, dy = wx - 19, wy - 7.5
        out, turn = np.hypot(dx, dy), np.arctan2(dy, dx) * 12 / math.tau % 1
        rib = (out % 2 < 0.24) | (np.minimum(turn, 1 - turn) * out < 0.28)
        ring = abs(out - 3.1) < 0.22
        base = np.where(rib[..., None], np.array([0.62, 0.70, 0.78]), np.array([0.20, 0.25, 0.32])) * (1 + grain(p, 0.04, seed))[..., None]
        return np.where(ring[..., None], np.array([0.9, 2.0, 2.4]), base)
    if plane == "low":
        if x >= 10:
            return grating(p, xx, yy) * 0.8
        # Ribbed iron, with a pipe along the aisle.
        base = (0.42 + 0.12 * np.sin(yy * math.tau * 4) + grain(p, 0.02, seed))[..., None] * np.array([1.0, 0.84, 0.70])
        if x == 1 and y > 3:
            base[abs(xx - 0.5) < 0.2] = np.array([0.80, 0.36, 0.18])
            base[(abs(xx - 0.5) < 0.24) & (yy < 0.16)] = 0.5
        return base
    base = (0.40 + grain(p, 0.02, seed) - 0.2 * (np.minimum.reduce([xx, yy, 1 - xx, 1 - yy]) < 0.07))[..., None] * np.array([0.95, 0.90, 0.80])
    glass, frame = panes(SKYLIGHT, wx, wy, 0.07), inside(SKYLIGHT, wx, wy)
    base[frame] = 0.12
    base[glass] = [1.9, 2.1, 2.2]
    return base


def hall_floor(x, y, p, xx, yy, seed):
    wx, wy = x + xx, y + yy
    if x >= 10:
        return grating(p, xx, yy)
    if x < 4 and y > 3:
        return planks(p, xx, yy, seed)
    if y <= 3:
        base = np.repeat((0.60 + grain(p, 0.03, seed))[..., None], 3, 2) * np.array([0.80, 0.74, 0.68])
        base[(abs(wy - 3.88) < 0.12)] = stripes((wx + wy) * 3)[abs(wy - 3.88) < 0.12]
        # The way in, painted on the floor.
        chevron = (abs(wx - 5.5) < 0.75) & ((wy + abs(wx - 5.5)) % 0.8 < 0.26) & (wy > 1.3) & (wy < 3.5)
        base[chevron] = [0.92, 0.88, 0.76]
        return base
    base = diamonds(p, xx, yy, seed)
    around = (np.maximum(abs(wx - 5), abs(wy - 9)) < 1.24)
    base[around] = stripes((wx + wy) * 3)[around]
    drain = (abs(wy - 7.5) < 0.17) & (wx > 4.2)
    base[drain] = np.where((wx * 7 % 1 < 0.45)[..., None], 0.1, 0.5)[drain]
    oil = np.hypot((wx - 6.6) / 1.1, wy - 4.7) + 0.12 * np.sin(5 * wx + 3 * wy) < 0.6
    base[oil] *= 0.35
    if (x, y) == LIFT:
        ring = np.maximum(abs(xx - 0.5), abs(yy - 0.5))
        base[ring > 0.34] = stripes((xx + yy) * 4)[ring > 0.34]
    # Scraped by the door of the secret place, whose light gets out under it.
    if (x, y) == (9, 9):
        base[(abs(np.hypot(xx - 1, yy - 0.05) - 0.8) < 0.05)] = [0.95, 0.92, 0.84]
        base[(xx > 0.72) & (abs(yy - 0.5) < 0.42 * xx)] = [1.6, 0.95, 0.35]
    base[panes(SUNLIT, wx, wy, 0.09)] *= np.array([1.38, 1.28, 1.02])
    return base


def tank_floor(x, y, p, xx, yy, seed):
    wx, wy = x + xx, y + yy
    off = off_walkway(wx, wy)
    light = sys.modules["kitbake"].light_at(x + 0.5, y + 0.5)
    wave = np.sin(wx * 3.1 + 1.7 * np.sin(wy * 2.3)) + np.sin(wy * 4.3 + 1.3 * np.sin(wx * 1.9))
    coolant = np.array([0.03, 0.42, 0.55]) + 0.09 * wave[..., None] * np.array([0.3, 1.0, 1.0]) + 0.3 * np.exp(-((wave - 1.3) / 0.12) ** 2)[..., None]
    # The side of the walkway, then its shadow, make it seem to stand over what is as high as it.
    coolant *= (0.45 + 0.55 * np.clip((off - 0.16) / 0.35, 0, 1))[..., None]
    coolant[off < 0.16] = [0.07, 0.08, 0.10]
    plates = deck(p, xx, yy, seed)
    # Each landing has its own floor: a grating with a ring, a painted target and hazard stripes before the way out.
    first, second = np.hypot(wx - 18.2, wy - 11.4), np.hypot(wx - 22.6, wy - 9.4)
    plates = np.where((first < 0.95)[..., None], grating(p, xx, yy), plates)
    plates[abs(first - 0.95) < 0.07] = [0.9, 0.45, 0.2]
    for ring in (0.25, 0.7):
        plates[abs(second - ring) < 0.09] = [0.88, 0.86, 0.80]
    last = (wy > 2.1) & (wy < 2.6)
    plates[last] = stripes((wx + wy) * 3)[last]
    if (x, y) == PRESS:
        plates = stripes((xx + yy) * 3) * 0.9
    plates[off > -0.12] = np.array([0.95, 0.88, 0.70])
    return np.where((off < 0)[..., None], plates * light.clip(0.35, 1) * 1.1, coolant)


def painted(level, plane, x, y, p):
    yy, xx = np.mgrid[0:p, 0:p] / p
    seed = x * 97 + y
    if plane != "floor":
        return overhead(plane, x, y, p, xx, yy, seed), False
    return (tank_floor(x, y, p, xx, yy, seed), True) if in_tank(x, y) else (hall_floor(x, y, p, xx, yy, seed), False)


def things(level):
    return {}


def story(level, props, doors):
    return []
