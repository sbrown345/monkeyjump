"""The circuit: its line, heights, banks and what stands beside it. Every other script reads it from here."""
import math
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.optimize import lsq_linear

APP = Path(__file__).resolve().parents[1]
OUT = APP.parents[1] / "out" / "switchback"
STEP = 4.0
HALF = 5.0
WORLD = (640, 512)
CORNERS = [
    (130, 66), (220, 58), (320, 60), (420, 58), (505, 72), (566, 118), (578, 186), (540, 240), (470, 246), (400, 226), (330, 208),
    (282, 206), (256, 226), (262, 254), (292, 268), (350, 290), (430, 306), (510, 310), (558, 318), (580, 340), (574, 368), (530, 392), (500, 420), (450, 432), (360, 424), (270, 440),
    (180, 444), (112, 412), (96, 350), (136, 306), (196, 288), (214, 240), (170, 206), (104, 206), (54, 172), (58, 104),
]
# Height in metres at a part of the lap.
HEIGHTS = [(0, 0), (0.13, 0), (0.16, 2), (0.24, 16), (0.32, 35), (0.40, 43), (0.42, 45), (0.49, 62), (0.55, 68), (0.60, 78), (0.63, 78), (0.695, 73), (0.80, 40), (0.88, 20), (0.95, 3), (1, 0)]
# How the mountain lies across the road: rise for each metre to the right, by section. Its top is inside the loop's far half.
LAND = [(0, -0.05), (31, -0.05), (46, -0.24), (70, -0.24), (82, 0.24), (98, 0.36), (116, 0.36), (130, -0.36), (163, -0.36), (174, 0.1), (182, 0), (204, 0), (209, -0.38), (238, -0.34), (252, 0.12), (262, 0.10), (272, -0.18), (286, -0.10), (296, -0.05)]


def line():
    p = np.array(CORNERS + CORNERS[:1], float)
    t = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T) ** 0.5)])
    fine = CubicSpline(t, p, bc_type="periodic")(np.linspace(0, t[-1], 40001))
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(fine, axis=0).T))])
    many = round(s[-1] / STEP / 2) * 2
    at = np.arange(many) * s[-1] / many
    return np.stack([np.interp(at, s, fine[:, k]) for k in (0, 1)], 1), s[-1]


P, LENGTH = line()
N = len(P)
PART = np.arange(N) / N
AHEAD = np.roll(P, -1, 0) - np.roll(P, 1, 0)
AHEAD /= np.hypot(*AHEAD.T)[:, None]
HEADING = np.unwrap(np.arctan2(AHEAD[:, 0], AHEAD[:, 1]))
TURNED = np.append(HEADING, HEADING[0] + round((HEADING[-1] - HEADING[0]) / 2 / math.pi) * 2 * math.pi)
# Radians to the right for each metre.
BEND = (np.roll(np.unwrap(np.arctan2(AHEAD[:, 0], AHEAD[:, 1])), -1) - np.roll(HEADING, 1) + math.pi) % (2 * math.pi) - math.pi
BEND = gaussian_filter1d(BEND / (2 * LENGTH / N), 1.2, mode="wrap")
RIGHT = np.stack([AHEAD[:, 1], -AHEAD[:, 0]], 1)
HEIGHT = PchipInterpolator(*np.array(HEIGHTS).T)(PART) + 0.8 * np.sin(PART * 2 * math.pi * 17) + 0.4 * np.sin(PART * 2 * math.pi * 29)
HEIGHT = gaussian_filter1d(HEIGHT, 3, mode="wrap")
# Rise to the right for each metre across, negative where the road leans into a right-hand bend.
BANK = gaussian_filter1d(-np.clip(BEND * 2.2, -0.09, 0.09), 3, mode="wrap")

SECTIONS = N // 2
SLOPE = gaussian_filter1d(np.interp(np.arange(N) / 2, *np.array(LAND).T), 4, mode="wrap")
WALLS = ["cliff", "stones", "rail", "tunnel", "firs", "gantry", "portal"]
SPRITES = ["pine", "larch", "arrow", "arrow_left", "rocks", "lamp", "chalet", "stand"]
# From the car's middle to its side, and to what it leans on.
CAR = 1.0


def scenery():
    """What stands at each section: walls as (kind, metres right of the middle), sprites the same way, and the sides that fall away."""
    walls, sprites = [[] for _ in range(SECTIONS)], [[] for _ in range(SECTIONS)]
    drop, roof, shade = np.zeros((SECTIONS, 2), bool), np.zeros(SECTIONS, bool), np.ones(SECTIONS)
    rng = np.random.default_rng(3)

    def wall(first, last, kind, across, every=1):
        for i in range(first, last, every):
            walls[i].append((WALLS.index(kind), across))

    def plant(first, last, kind, low, high, chance=1.0, sides=(-1, 1)):
        for i in range(first, last):
            for side in sides:
                if rng.random() < chance:
                    sprites[i].append((SPRITES.index(kind), side * rng.uniform(low, high)))

    def signs(first, last, side, kind):
        for i in range(first, last, 2):
            sprites[i].append((SPRITES.index(kind), side * 9.6))

    # The straight: stands, then the village street.
    stand = SPRITES.index("stand")
    for i in (290, 292, 294, 0, 2, 4, 6, 8):
        sprites[i].append((stand, -12.5))
    wall(288, SECTIONS, "rail", -8)
    wall(0, 11, "rail", -8)
    wall(292, SECTIONS, "stones", 8)
    wall(0, 11, "stones", 8)
    plant(292, 296, "larch", 13, 22, 0.8, (1,))
    plant(0, 9, "larch", 13, 22, 0.8, (1,))
    walls[2].append((WALLS.index("gantry"), 0))
    wall(11, 31, "stones", -8)
    wall(11, 31, "stones", 8)
    for i in range(11, 31):
        if i % 4 == 0:
            sprites[i].append((SPRITES.index("chalet"), -10.0))
        if i % 4 == 2:
            sprites[i].append((SPRITES.index("chalet"), 10.0))
        if i % 4 == 1:
            sprites[i].append((SPRITES.index("lamp"), 7.2 if i % 2 else -7.2))
    # Meadows, and the first long left.
    plant(31, 46, "larch", 10, 24, 0.55)
    wall(40, 78, "rail", 7.9)
    wall(54, 72, "cliff", -7.7)
    signs(44, 56, 1, "arrow_left")
    plant(46, 54, "pine", 11, 22, 0.8)
    plant(54, 78, "pine", 11, 22, 0.7, (1,))
    plant(54, 78, "pine", 13, 24, 0.5, (-1,))
    # Up through the wood.
    wall(78, 96, "firs", -12)
    wall(78, 96, "firs", 12)
    shade[78:96] = 0.78
    # The first hairpin: rock inside, tyres outside.
    wall(96, 124, "cliff", 7.7)
    wall(96, 126, "rail", -8)
    signs(100, 118, -1, "arrow")
    plant(98, 114, "rocks", 8.8, 8.9, 0.5, (-1,))
    plant(118, 126, "pine", 11, 18, 0.7, (-1,))
    # The upper road, cut into the hillside.
    wall(126, 146, "cliff", -7.7)
    wall(124, 146, "stones", 8)
    drop[124:146, 1] = True
    plant(130, 146, "pine", 11, 16, 0.4, (1,))
    # The second hairpin.
    wall(146, 164, "cliff", -7.7)
    wall(146, 166, "rail", 8)
    signs(148, 160, 1, "arrow_left")
    drop[146:166, 1] = True
    wall(166, 182, "firs", -12)
    wall(166, 182, "firs", 12)
    shade[166:182] = 0.78
    # Through the mountain.
    walls[182].append((WALLS.index("portal"), 0))
    wall(182, 206, "tunnel", -6.6)
    wall(182, 206, "tunnel", 6.6)
    roof[182:206] = True
    shade[182:206] = 0.6
    # Down the far side.
    wall(206, 240, "cliff", -7.7)
    wall(206, 240, "rail", 8)
    drop[206:240, 1] = True
    signs(216, 232, 1, "arrow_left")
    plant(236, 250, "pine", 10, 20, 0.8)
    wall(242, 262, "stones", -8)
    signs(244, 258, -1, "arrow")
    plant(250, 268, "larch", 10, 22, 0.6)
    wall(266, 288, "rail", 8)
    signs(268, 284, 1, "arrow_left")
    plant(268, 288, "pine", 10, 20, 0.5)
    for i in (252, 255, 262, 265):
        sprites[i].append((SPRITES.index("chalet"), 13.0))
    for one in walls + sprites:
        one.sort(key=lambda w: -abs(w[1]))
    return walls, sprites, drop, roof, shade


# Sections of the village street, where a lamp stands every fourth, by turns on the left and the right.
VILLAGE = (11, 31)


def shine():
    """Where lamps are mirrored in the wet road, by section, in half ribbons right of the middle."""
    walls, sprites, drop, roof, shade = scenery()
    out = [[round(across * 0.72 / 8, 3) for kind, across in some if SPRITES[kind] == "lamp"] for some in sprites]
    for i in range(SECTIONS):
        if roof[i] and i % 2 == 0:
            out[i] = [-0.5, 0.5]
    return out


GRIP = 11.8
FASTEST = 52.0


def racing_line():
    """How far right of the middle the quick way round runs at each node, and how fast it can be driven."""
    room = HALF - 1.5
    second = np.zeros((2 * N, N))
    flat = np.zeros(2 * N)
    for i in range(N):
        for j, k in ((i - 1, 1), (i, -2), ((i + 1) % N, 1)):
            for axis in (0, 1):
                second[2 * i + axis, j] += k * RIGHT[j, axis]
                flat[2 * i + axis] += k * P[j, axis]
    short = 0.02 * np.eye(N)
    across = lsq_linear(np.vstack([second, short]), np.concatenate([-flat, np.zeros(N)]), (-room, room)).x
    way = P + across[:, None] * RIGHT
    a, b = way - np.roll(way, 1, 0), np.roll(way, -1, 0) - way
    turn = np.arctan2(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0], (a * b).sum(1)) / ((np.hypot(*a.T) + np.hypot(*b.T)) / 2)
    turn = gaussian_filter1d(abs(turn), 1.5, mode="wrap")
    speed = np.minimum(FASTEST, np.sqrt(GRIP * 0.92 / np.maximum(turn, 1e-4)))
    gap = np.hypot(*b.T)
    for _ in range(2):
        for i in range(N - 1, -1, -1):
            speed[i] = min(speed[i], math.sqrt(speed[(i + 1) % N] ** 2 + 2 * 7.0 * gap[i]))
        for i in range(N):
            pull = min(8.0, 320 / max(speed[i - 1], 5)) - 0.0042 * speed[i - 1] ** 2 / 1.0
            speed[i] = min(speed[i], math.sqrt(speed[i - 1] ** 2 + 2 * max(0.2, pull) * gap[i - 1]))
    return across, speed, float((gap / speed).sum())


if __name__ == "__main__":
    print(f"{LENGTH:.0f} m, {N} nodes, tightest {1 / abs(BEND).max():.1f} m, steepest {abs(np.diff(HEIGHT)).max() / STEP:.3f}")
    across, speed, lap = racing_line()
    print(f"quick lap {lap:.1f} s, {speed.min() * 3.6:.0f} to {speed.max() * 3.6:.0f} km/h")
    for i in range(0, N, 12):
        print(i, i // 2, P[i].round(0), f"h {HEIGHT[i]:.1f} r {1 / BEND[i]:.0f} line {across[i]:.1f} at {speed[i] * 3.6:.0f}")
