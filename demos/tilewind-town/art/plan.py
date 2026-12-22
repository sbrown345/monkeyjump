"""The square's plan, and the numbers its scripts and the watch share. Places are metres east and north of the square's centre."""
import math
from pathlib import Path

OUT = Path(__file__).resolve().parents[3] / "out" / "tilewind-town"

CENTRE = (21.0, -3.0)
CLEARED = 20.0
EYE = 2.1
SPACING = 1.2
CLEARANCE = 1.4
POST_CLEARANCE = 0.8
SIGHT = 40.0
REACH_WAYS = 24

AROUND = 1008
FOCAL = AROUND / (2 * math.pi)
ABOVE, BELOW = 108, 156
TALL = ABOVE + BELOW

# x, y, turn, width, depth, height, roof
HOUSES = [
    (4.2, 12.9, 0, 5.4, 5.0, 2.9, "roof"), (10.9, 11.0, -45, 4.6, 5.0, 2.5, "roof2"),
    (13.4, 3.9, -90, 5.2, 5.0, 2.7, "roof"), (13.4, -8.2, -90, 5.0, 5.0, 2.5, "roof2"), (8.3, -13.6, 200, 4.6, 4.6, 2.6, "roof"),
    (-5.6, -13.4, 180, 5.0, 5.0, 2.9, "roof2"), (-12.6, -10.6, 135, 4.6, 5.0, 2.5, "roof"),
    (-11.8, 11.4, 45, 5.0, 5.2, 2.7, "roof"), (7.2, -20.8, 90, 4.2, 4.6, 2.3, "roof"), (-4.0, -20.8, -90, 4.2, 4.6, 2.3, "roof"),
]
TOWER = (-3.6, 13.2, 0)
STALLS = [(-6.4, 6.0, 30, "stripe", ("flowerA", "flowerB", "leaf2")), (-7.0, -5.6, 150, "roof2", ("flowerB", "roof", "sail")), (6.8, -7.2, 215, "stripe", ("leaf2", "roof", "flowerA"))]
ARCHES = [(1.6, -16.4, 0, 4.4, 3.3), (14.4, -2.2, 90, 4.4, 3.3)]
WALLS = [((-13.4, -7.0), (-13.4, 7.6)), ((23.4, -7.4), (23.4, 3.6))]
PLANTERS = [(0.6, 9.6, 0, 2.2), (-13.0, 0.4, 90, 3.0), (22.8, -2.2, 90, 3.0), (10.2, 7.0, 90, 2.0)]
BARRELS = [(9.9, -10.4), (10.6, -9.9, 0.85), (-8.6, 9.2), (-2.2, -10.6), (7.8, 10.2)]
CRATES = [(-8.9, -8.2, 0, 0.9, 20), (-8.0, -8.7, 0, 0.7, 50), (-8.8, -8.2, 0.9, 0.6, 5), (4.6, -10.6, 0, 0.8, 10), (10.3, 1.0, 0, 0.8, 30)]
LANTERNS = [(-3.9, 3.9), (3.9, 3.9), (3.9, -3.9), (-3.9, -3.9), (-12.6, 5.6), (-12.6, -5.2), (4.4, -9.4), (10.4, -4.9), (10.4, 0.2), (17.2, -5.6), (17.2, 1.4)]
TREES = [(6.9, 6.4, 1.15, "round"), (-11.6, 8.0, 0.9, "poplar"), (20.6, 4.4, 1.1, "round")]
BUNTING = [((-2.0, 11.2), (11.0, 3.0)), ((11.0, -7.0), (-3.6, -11.0)), ((-3.6, -11.0), (-11.0, -8.6)), ((-1.9, 11.2), (-9.6, 9.6))]
# west, south, east, north
GROUNDS = [(-13, -12, 12, 11.5), (-0.6, -25, 3.8, -10), (10, -4.4, 18, 0), (16.8, -7.5, 22.5, 3.4)]
PAVING = [(-12.6, -10.4, 10.6, 10.2), (-0.4, -26, 3.6, -10.2), (10.4, -4.2, 18.4, -0.2), (17.4, -7.0, 22.6, 3.0)]


def lattice(i, j, spacing=SPACING):
    """Rows of spots, each half a step along from the one below, so that every place is within 0.58 steps of one."""
    return (i + (j & 1) / 2) * spacing, j * spacing * math.sqrt(3) / 2


def walkable(x, y):
    return any(w <= x <= e and s <= y <= n for w, s, e, n in GROUNDS)


# The warp's mesh. A cell is WARP_WIDE pixels of a panorama wide, and these are the rows between cells, from the top.
WARP_WIDE = 36
WARP_ROWS = (0, 124, 168, TALL)
# How much neighbouring corners are held together.
STIFF = 20.0

TILE = 12
BLOCK = 4
# A tile of the font takes 128 bytes of the graphics pool, which holds 3 MB in Garmin's simulator.
TILES = 11000
STARS = [(0.0, 5.0), (4.6, 1.6), (-4.8, -1.2), (0.4, -4.6), (-9.6, 7.2), (-3.6, 9.4), (4.4, 8.8), (9.4, 4.0), (9.0, -2.2), (3.6, -10.0),
         (-3.4, -8.6), (-9.8, -4.8), (-11.0, 3.4), (1.6, -14.4), (1.6, -18.6), (1.6, -22.6), (14.2, -2.2), (20.4, 0.6), (20.2, -5.6)]
# Where the camera strolls by itself, round and round.
ROUTE = [(1.6, -9.0), (0.0, -5.2), (-5.4, -2.0), (-9.4, 0.0), (-6.4, 2.4), (-2.6, 3.0), (-1.4, 5.8), (2.2, 5.6), (2.6, 3.2), (5.6, 2.6), (6.0, -1.4), (10.4, -2.2), (17.4, -2.2), (19.6, 0.4), (17.8, -2.6), (18.8, -5.0), (17.4, -2.4), (10.4, -2.2), (6.0, -2.4), (5.6, -5.0), (2.4, -6.4), (1.6, -9.0), (1.6, -19.0)]
START = (1.6, -20.6)
POST_METRES = 2.45
POST_PIXELS = (40, 160)
