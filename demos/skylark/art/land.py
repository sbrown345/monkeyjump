# /// script
# dependencies = ["numpy", "scipy", "numba", "pillow"]
# ///
"""The valley: its heights, its things, and an aerial photograph of it in evening light. Everything else is made from what this saves in out/skylark."""
import math
from pathlib import Path

import numpy as np
from numba import njit, prange
from PIL import Image
from scipy import ndimage as nd

OUT = Path(__file__).resolve().parents[3] / "out" / "skylark"
# Pixels to a side, metres a pixel. x is east, y is north, and row 0 is the south edge until the picture is saved.
N, M = 2048, 2.0
WORLD = N * M
SUN_FROM, SUN_UP = math.radians(238), math.radians(17)
SUN = np.array([math.sin(SUN_FROM) * math.cos(SUN_UP), math.cos(SUN_FROM) * math.cos(SUN_UP), math.sin(SUN_UP)])
SUNLIGHT, SKYLIGHT = np.array([1.75, 1.18, 0.66]), np.array([0.30, 0.38, 0.56])
RUNWAY = dict(x=1290.0, y=1395.0, heading=math.radians(62), long=560.0, wide=30.0)

# The middle of each valley: x, y, half its floor's width, its floor's height.
MAIN = [(-200, 860, 330, 0), (520, 1050, 360, 0), (1250, 1400, 430, 0), (1950, 1640, 330, 0), (2500, 1980, 190, 0), (2980, 2420, 420, 0), (3420, 2950, 380, 0), (3900, 3300, 170, 0), (4400, 3700, 120, 40)]
SIDE = [(1330, 1650, 210, 0), (1270, 2130, 150, 8), (1100, 2500, 95, 95), (1010, 2800, 60, 215), (1040, 3010, 70, 255), (1330, 3290, 230, 205), (1700, 3330, 210, 200), (2060, 3200, 70, 170), (2400, 2960, 110, 60), (2750, 2650, 150, 0)]
PEAKS = [(560, 2350, 640, 620), (1660, 2480, 690, 520), (560, 3300, 760, 640), (1500, 3850, 700, 560), (2400, 3650, 610, 560), (3150, 3780, 560, 480), (3560, 1980, 600, 560), (2900, 1350, 640, 620), (1950, 760, 560, 560), (850, 320, 520, 520), (3700, 900, 660, 700), (150, 1650, 480, 500)]
LAKE = [(2960, 2440, 330, 250, 0.7), (3330, 2830, 330, 250, 0.8)]


@njit(parallel=True, cache=True)
def spread(rough, cells, n):
    """Bicubic enlargement of a grid of random numbers."""
    out = np.empty((n, n), np.float32)
    for j in prange(n):
        y = 1 + j * cells / n
        b = int(y)
        v = y - b
        wy = (((-0.5 * v + 1) * v - 0.5) * v, (1.5 * v - 2.5) * v * v + 1, ((-1.5 * v + 2) * v + 0.5) * v, (0.5 * v - 0.5) * v * v)
        for i in range(n):
            x = 1 + i * cells / n
            a = int(x)
            u = x - a
            wx = (((-0.5 * u + 1) * u - 0.5) * u, (1.5 * u - 2.5) * u * u + 1, ((-1.5 * u + 2) * u + 0.5) * u, (0.5 * u - 0.5) * u * u)
            total = 0.0
            for q in range(4):
                for p in range(4):
                    total += wy[q] * wx[p] * rough[b - 1 + q, a - 1 + p]
            out[j, i] = total
    return out


def noise(seed, scale, octaves=5, keep=0.5):
    """Smooth noise from -1 to 1 whose largest bumps are `scale` metres wide."""
    rng, out, total, size = np.random.default_rng(seed), np.zeros((N, N), np.float32), 0.0, 1.0
    for o in range(octaves):
        cells = max(2, int(WORLD / scale * 2 ** o))
        if cells > N:
            break
        out += size * spread(rng.uniform(-1, 1, (cells + 4, cells + 4)), cells, N)
        total += size
        size *= keep
    return out / total * 1.7


def valley(points, px, py):
    """Metres outside the floor of a valley (below 0 on it), and how high its floor is there."""
    best, floor = np.full(px.shape, 1e9, np.float32), np.zeros(px.shape, np.float32)
    for (ax, ay, aw, ah), (bx, by, bw, bh) in zip(points, points[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.hypot(px - ax - t * dx, py - ay - t * dy) - (aw + (bw - aw) * t)
        nearer = d < best
        best = np.where(nearer, d, best)
        floor = np.where(nearer, ah + (bh - ah) * t, floor)
    return best, floor


@njit(cache=True)
def erode(h, cell, drops, seed):
    """Rain that cuts gullies and drops what it carries where it slows."""
    np.random.seed(seed)
    n = h.shape[0]
    for _ in range(drops):
        x, y = np.random.random() * (n - 3) + 1, np.random.random() * (n - 3) + 1
        dx = dy = 0.0
        speed, water, load = 1.0, 1.0, 0.0
        for _ in range(70):
            i, j = int(x), int(y)
            u, v = x - i, y - j
            a, b, c, d = h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]
            gx, gy = (b - a) * (1 - v) + (d - c) * v, (c - a) * (1 - u) + (d - b) * u
            dx, dy = dx * 0.25 - gx * 0.75, dy * 0.25 - gy * 0.75
            long = (dx * dx + dy * dy) ** 0.5
            if long < 1e-6:
                break
            dx, dy = dx / long, dy / long
            old = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
            x, y = x + dx, y + dy
            if x < 1 or y < 1 or x >= n - 2 or y >= n - 2:
                break
            i2, j2 = int(x), int(y)
            u2, v2 = x - i2, y - j2
            new = h[j2, i2] * (1 - u2) * (1 - v2) + h[j2, i2 + 1] * u2 * (1 - v2) + h[j2 + 1, i2] * (1 - u2) * v2 + h[j2 + 1, i2 + 1] * u2 * v2
            fall = old - new
            room = max(fall / cell, 0.02) * speed * water * 3.0
            if load > room or fall < 0:
                gives = min(-fall, load) if fall < 0 else (load - room) * 0.3
                load -= gives
            else:
                gives = -min((room - load) * 0.25, fall)
                load -= gives
            h[j, i] += gives * (1 - u) * (1 - v)
            h[j, i + 1] += gives * u * (1 - v)
            h[j + 1, i] += gives * (1 - u) * v
            h[j + 1, i + 1] += gives * u * v
            speed = max(0.2, speed * 0.9 + fall / cell)
            water *= 0.975


@njit(parallel=True, cache=True)
def shade(h, cell, sx, sy, rise, steps, grow, soft):
    """How much of the sun reaches each point: 0 in shadow, 1 in the light."""
    n = h.shape[0]
    out = np.ones(h.shape, np.float32)
    for j in prange(n):
        for i in range(n):
            far, over = 1.0, -1e9
            for _ in range(steps):
                x, y = i + sx * far, j + sy * far
                if x < 0 or y < 0 or x >= n - 1 or y >= n - 1:
                    break
                a, b = int(x), int(y)
                u, v = x - a, y - b
                there = (h[b, a] * (1 - u) + h[b, a + 1] * u) * (1 - v) + (h[b + 1, a] * (1 - u) + h[b + 1, a + 1] * u) * v
                over = max(over, (there - h[j, i] - far * cell * rise) / (soft + far * cell * 0.02))
                far *= grow
                far += 0.7
            out[j, i] = min(1.0, max(0.0, 0.5 - over))
    return out


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def heights():
    at = (np.arange(N) + 0.5) * M
    px, py = np.meshgrid(at, at)
    px, py = px.astype(np.float32), py.astype(np.float32)
    wx, wy = px + 60 * noise(1, 500, 4), py + 60 * noise(2, 500, 4)
    d1, f1 = valley(MAIN, wx, wy)
    d2, f2 = valley(SIDE, wx, wy)
    ridged = 1 - np.abs(noise(3, 760, 6))
    crag = 1 - np.abs(noise(4, 260, 5))
    mountains = np.zeros((N, N), np.float32)
    for x, y, high, wide in PEAKS:
        r = np.hypot(px - x + 90 * noise(int(x), 420, 3), py - y + 90 * noise(int(y), 420, 3)) / wide
        mountains = np.maximum(mountains, high * np.clip(1 - 0.62 * r, 0.0, 1) ** 1.15)
    mountains = 60 + mountains * (0.72 + 0.30 * ridged) + 70 * crag * ridged
    up = lambda d, f: f + (mountains - f).clip(0) * (1 - np.exp(-(np.maximum(d, 0) / 330) ** 1.35))
    h = np.minimum(up(d1, f1), up(d2, f2))
    half = h[::2, ::2].astype(np.float64)
    erode(half, 2 * M, 420000, 5)
    half = nd.gaussian_filter(half, 0.8)
    worn = nd.zoom(half, 2, order=1).astype(np.float32)
    h = h + (worn - h) * smooth(5, 40, h)
    # The floor of the main valley is flat, so that it can be drawn as one plane.
    flat = np.minimum(d1, np.where(f2 < 12, d2, 1e9))
    h *= smooth(-10, 90, flat)
    h = np.maximum(h, 0)
    # A knoll for the chapel.
    knoll = np.hypot((px - 2230) / 150, (py - 1560) / 120)
    h = np.maximum(h, 58 * np.clip(1 - knoll ** 2, 0, 1) ** 1.2)
    return h, flat, d2, f2, px, py


def patches(px, py, seed, across, along, heading):
    """A quilt of fields: a number for each field, and metres to its nearest edge."""
    s, c = math.sin(heading), math.cos(heading)
    u, v = px * s + py * c + 24 * noise(seed, 600, 2), px * c - py * s + 24 * noise(seed + 1, 600, 2)
    rng = np.random.default_rng(seed)
    row = np.floor(v / across).astype(int)
    shift = rng.uniform(0, along, 4096)[row % 4096]
    size = along * rng.uniform(0.7, 1.5, 4096)[row % 4096]
    col = np.floor((u + shift) / size)
    edge = np.minimum(np.minimum(v - row * across, (row + 1) * across - v), np.minimum((u + shift) - col * size, (col + 1) * size - (u + shift)))
    return (row * 7919 + col.astype(int) * 104729) % 65536, edge, u, v


def trees(mask, step, seed, low, high, tall):
    """Stamps round crowns where `mask` is true. Returns how high they stand and a random shade for each."""
    rng = np.random.default_rng(seed)
    g = np.arange(0, N - 1, step)
    cx, cy = np.meshgrid(g, g)
    cx = (cx + rng.uniform(0, step, cx.shape)).ravel()
    cy = (cy + rng.uniform(0, step, cy.shape)).ravel()
    i, j = np.minimum(cx.astype(int), N - 1), np.minimum(cy.astype(int), N - 1)
    on = mask[j, i]
    cx, cy = cx[on], cy[on]
    r = rng.uniform(low, high, len(cx))
    top = rng.uniform(tall * 0.75, tall * 1.2, len(cx))
    hue = rng.uniform(0, 1, len(cx))
    crown, shade_ = np.zeros((N, N), np.float32), np.zeros((N, N), np.float32)
    stamp(crown, shade_, cx, cy, r, top, hue)
    return crown, shade_


@njit(cache=True)
def stamp(crown, shades, cx, cy, r, top, hue):
    n = crown.shape[0]
    for k in range(len(cx)):
        for j in range(max(0, int(cy[k] - r[k])), min(n, int(cy[k] + r[k]) + 2)):
            for i in range(max(0, int(cx[k] - r[k])), min(n, int(cx[k] + r[k]) + 2)):
                q = ((i + 0.5 - cx[k]) ** 2 + (j + 0.5 - cy[k]) ** 2) / r[k] ** 2
                if q < 1:
                    t = top[k] * (1 - 0.75 * q)
                    if t > crown[j, i]:
                        crown[j, i] = t
                        shades[j, i] = hue[k]


@njit(parallel=True, cache=True)
def line_far(p, n, cell):
    out = np.empty((n, n), np.float32)
    for j in prange(n):
        for i in range(n):
            x, y, best = (i + 0.5) * cell, (j + 0.5) * cell, 1e18
            for k in range(len(p) - 1):
                dx, dy = p[k + 1, 0] - p[k, 0], p[k + 1, 1] - p[k, 1]
                t = min(1.0, max(0.0, ((x - p[k, 0]) * dx + (y - p[k, 1]) * dy) / (dx * dx + dy * dy)))
                best = min(best, (x - p[k, 0] - t * dx) ** 2 + (y - p[k, 1] - t * dy) ** 2)
            out[j, i] = best ** 0.5
    return out


def near_line(px, py, points, wide):
    return line_far(np.array(points, np.float64), N, M) - wide


def curve(points, many=16):
    p = np.array(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for t in np.linspace(0, 1, many, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [p[-2]]


RIVER = curve([(-60, 760), (260, 830), (520, 1180), (860, 1230), (1010, 1560), (1420, 1690), (1760, 1530), (2080, 1790), (2420, 1890), (2640, 2160), (2860, 2340)])
OUTFLOW = curve([(3500, 3010), (3700, 3110), (3900, 3310), (4160, 3500)])
BROOK = curve([(1040, 2960), (1000, 2790), (1110, 2490), (1230, 2240), (1290, 2010), (1230, 1820), (1400, 1690)])
FALLS = curve([(1900, 3290), (2060, 3190), (2240, 3080), (2420, 2940), (2640, 2700), (2850, 2590)])
ROAD = curve([(-40, 990), (420, 960), (800, 1060), (1050, 1230), (1560, 1310), (1830, 1420), (2060, 1690), (2380, 2040), (2600, 2360), (2640, 2720), (3000, 2960), (3400, 3260), (3800, 3420), (4140, 3700)])
VILLAGE = (1820, 1330)
# The viaduct: where it starts, the way it runs, its length and the height of its road.
BRIDGE = dict(x=2310, y=2180, east=0.7023, north=-0.7119, long=528, high=33)


def photograph():
    OUT.mkdir(parents=True, exist_ok=True)
    h, flat, d2, f2, px, py = heights()
    base = h.copy()
    gy, gx = np.gradient(nd.gaussian_filter(h, 1.5), M)
    slope = np.hypot(gx, gy)
    fine, mid, wide = noise(11, 30, 4, 0.7), noise(12, 140, 5), noise(13, 700, 4)

    water = np.minimum(near_line(px, py, RIVER, 13 + 3 * mid), near_line(px, py, OUTFLOW, 10 + 2 * mid))
    for x, y, a, b, turn in LAKE:
        s, c = math.sin(turn), math.cos(turn)
        u, v = ((px - x) * s + (py - y) * c) / a, ((px - x) * c - (py - y) * s) / b
        water = np.minimum(water, (np.hypot(u, v) - 1 + 0.10 * mid) * min(a, b))
    tarn = (np.hypot((px - 1480) / 130, (py - 3330) / 85) - 1 + 0.12 * mid) * 85
    streams = np.minimum(near_line(px, py, BROOK, 3.2), near_line(px, py, FALLS, 3.6 + 2 * smooth(100, 160, h)))
    level = float(np.median(h[tarn < -10]))
    h = np.where(tarn < 24, level + (h - level) * smooth(0, 24, tarn), h)
    lake = np.minimum(np.where(h < 6, water, 1e9), tarn)
    road = near_line(px, py, ROAD, 3.4)
    s, c = math.sin(RUNWAY["heading"]), math.cos(RUNWAY["heading"])
    along, across = (px - RUNWAY["x"]) * s + (py - RUNWAY["y"]) * c, (px - RUNWAY["x"]) * c - (py - RUNWAY["y"]) * s
    strip = np.maximum(np.abs(along) - RUNWAY["long"] / 2, np.abs(across) - RUNWAY["wide"] / 2)
    town = np.hypot(px - VILLAGE[0], (py - VILLAGE[1]) * 1.3)

    # Ground, before anything stands on it.
    field, edge, u, v = patches(px, py, 21, 92, 170, math.radians(58))
    rng = np.random.default_rng(3)
    crops = np.array([[0.30, 0.42, 0.13], [0.40, 0.47, 0.16], [0.62, 0.52, 0.22], [0.70, 0.60, 0.27], [0.24, 0.36, 0.12], [0.44, 0.33, 0.20], [0.50, 0.54, 0.20], [0.34, 0.46, 0.18]])
    pick = rng.integers(0, len(crops), 65536)[field]
    colour = crops[pick] * (1 + 0.10 * np.sin(v * 1.05 + 0.4 * fine) * (pick % 3 != 1))[..., None]
    meadow = np.array([0.31, 0.42, 0.15]) + 0.05 * mid[..., None] * np.array([1.2, 0.8, 0.2])
    farmed = smooth(3, 9, edge) * smooth(14, 4, h) * smooth(0.12, 0.05, slope) * smooth(-0.55, -0.35, wide + 0.4 * mid)
    colour = meadow + (colour - meadow) * farmed[..., None]
    alp = np.array([0.40, 0.42, 0.19]) + 0.06 * fine[..., None]
    colour += (alp - colour) * smooth(150, 330, h + 60 * mid)[..., None]
    grey = np.array([0.42, 0.39, 0.37]) * (1 + 0.30 * fine + 0.20 * noise(14, 60, 4, 0.6) + 0.06 * np.sin(h * 0.12 + 7 * mid + 3 * wide))[..., None]
    rock = smooth(0.62, 0.92, slope + 0.10 * fine + 0.10 * smooth(300, 520, h))
    colour += (grey - colour) * rock[..., None]
    snow = smooth(430, 520, h + 70 * mid + 18 * fine) * smooth(1.05, 0.72, slope)
    colour += (np.array([0.90, 0.92, 0.97]) - colour) * snow[..., None]

    # Woods, hedges, orchards.
    wooded = (mid + 0.8 * wide > 0.18 - 0.5 * smooth(20, 90, h)) & (h > 7) & (h < 330 + 60 * mid) & (slope < 0.85)
    wooded |= (h <= 7) & (mid + 0.5 * wide > 0.62)
    clear = (lake > 9) & (streams > 5) & (road > 9) & (strip > 45) & (town > 235) & ~((np.abs(across) < 80) & (np.abs(along) < 760))
    knoll = np.hypot(px - 2230, py - 1560) < 34
    firs, fir_hue = trees(wooded & clear & ~knoll, 3.3, 5, 1.7, 2.8, 15)
    hedge = (edge < 3.4) & (farmed.max() > 0) & (h < 8) & (slope < 0.1) & (mid > -0.35)
    lone = (noise(31, 60, 2) > 0.62) & (h < 20)
    round_, round_hue = trees(((hedge | lone) & clear & (strip > 60)) | ((lake > 5) & (lake < 14) & (h < 5) & (mid > 0.05) & (strip > 60) & (road > 8)), 4.6, 6, 1.6, 2.9, 9)
    colour[firs > 0] = np.array([0.10, 0.19, 0.09]) + fir_hue[firs > 0][:, None] * np.array([0.09, 0.10, 0.03])
    more = round_ > firs
    colour[more] = np.array([0.20, 0.29, 0.09]) + round_hue[more][:, None] * np.array([0.16, 0.08, 0.02])
    crown = np.maximum(firs, round_)

    # Roads, runway, water.
    colour += (np.array([0.55, 0.50, 0.43]) - colour) * (smooth(1.5, -1.0, road) * (crown == 0))[..., None]
    mown = np.array([0.36, 0.50, 0.17]) * (1 + 0.10 * np.sign(np.sin(along * math.pi / 22)))[..., None]
    colour += (mown - colour) * smooth(2, -1, strip)[..., None]
    crown[strip < 40] = 0
    # Painted marks: bars at both ends and a dashed middle line.
    from_end = RUNWAY["long"] / 2 - np.abs(along)
    marks = (from_end > 8) & (from_end < 32) & (np.abs(across) < 12.5) & (np.abs(across) > 2) & ((np.abs(across) - 2) % 5 < 2.8)
    marks |= (from_end > 60) & (np.abs(across) < 1.1) & (along % 40 < 22)
    colour[marks] = np.array([0.86, 0.86, 0.80])
    bx, by = px - BRIDGE["x"], py - BRIDGE["y"]
    b_along, b_across = bx * BRIDGE["east"] + by * BRIDGE["north"], bx * BRIDGE["north"] - by * BRIDGE["east"]
    crown[(np.abs(b_across) < 7) & (b_along > 0) & (b_along < BRIDGE["long"])] = 0

    solid, tops, hues, houses = village(px, py, rng, h, road, strip, lake)
    built = tops > 0
    colour[built] = hues[built]
    crown = np.maximum(crown, tops)

    full = h + crown
    ay, ax = np.gradient(full, M)
    ax, ay = nd.gaussian_filter(ax, 0.6), nd.gaussian_filter(ay, 0.6)
    long = np.sqrt(ax * ax + ay * ay + 1)
    lit = np.clip((-ax * SUN[0] - ay * SUN[1] + SUN[2]) / long, 0, 1)
    side = np.array([SUN[0], SUN[1]]) / math.hypot(SUN[0], SUN[1])
    rise = math.tan(SUN_UP)
    close = shade(full.astype(np.float32), M, side[0], side[1], rise, 60, 1.0, 1.5)
    coarse = nd.zoom(h, 0.25, order=1).astype(np.float32)
    far = nd.zoom(shade(coarse, 4 * M, side[0], side[1], rise, 420, 1.0, 5.0), 4, order=1)
    sun = lit * np.minimum(close, far)
    # The viaduct's shadow: its road, and its piers from the ground up.
    toward = side[0] * BRIDGE["north"] - side[1] * BRIDGE["east"], side[0] * BRIDGE["east"] + side[1] * BRIDGE["north"]
    away = -b_across / toward[0]
    height = h + away * rise
    lean = b_along + away * toward[1]
    span = BRIDGE["long"] / 12
    from_pier = np.abs((lean + span / 2) % span - span / 2)
    arch = 9 + 18.4 * np.sqrt(np.clip(1 - ((span / 2 - from_pier) / 18.8) ** 2, 0, 1))
    under = (away > 0) & (lean > -2) & (lean < BRIDGE["long"] + 2) & (height < BRIDGE["high"] + 1) & (height > np.where(from_pier < 3.2, -1, arch))
    sun = sun * (1 - 0.92 * nd.gaussian_filter(under.astype(np.float32), 0.7))
    open_ = np.clip(1 - 0.045 * (nd.gaussian_filter(full, 5) - full), 0.45, 1.15) * np.clip(1 - 0.0045 * (nd.gaussian_filter(h, 60) - h), 0.62, 1.12)
    light = sun[..., None] * SUNLIGHT * 1.45 + (0.62 + 0.38 / long)[..., None] * open_[..., None] * SKYLIGHT
    picture = colour * light
    # Water mirrors the evening sky, darker near the shore.
    glint = noise(41, 26, 3)
    deep = smooth(0, -26, lake)[..., None]
    sky = np.array([0.30, 0.36, 0.47]) * (1 - deep) + np.array([0.33, 0.44, 0.60]) * deep
    sky = sky * (1 + 0.07 * glint + 0.16 * smooth(-0.2, 0.7, wide))[..., None] * (0.72 + 0.28 * far)[..., None] + np.array([0.16, 0.09, 0.02]) * far[..., None]
    picture += (sky - picture) * smooth(1.2, -1.2, lake)[..., None]
    picture += (np.array([0.62, 0.68, 0.76]) - picture) * (smooth(1.5, -1, streams) * (crown < 4) * 0.8)[..., None]
    picture = picture / (1 + 0.28 * picture)
    picture = np.clip(picture * 1.12, 0, 1) ** (1 / 1.25)
    np.savez_compressed(OUT / "land.npz", h=h.astype(np.float32), picture=(picture * 255).astype(np.uint8), sun=np.minimum(close, far).astype(np.float32), lake=lake.astype(np.float32), crown=crown.astype(np.float32), houses=np.array(houses, np.float32), strip=strip.astype(np.float32))
    Image.fromarray((np.flipud(picture) * 255).astype(np.uint8)).save(OUT / "photo.png")
    shown = nd.zoom(h, 0.5, order=1)
    Image.fromarray((np.flipud(shown) / shown.max() * 255).astype(np.uint8)).save(OUT / "heights.png")
    print("highest", h.max(), "tarn", level)


def village(px, py, rng, h, road, strip, lake):
    """Roofs of the houses, as heights and colours, and each house's place and turn."""
    tops, hues, houses = np.zeros((N, N), np.float32), np.zeros((N, N, 3), np.float32), []
    path = np.array(ROAD)
    spots = []
    for a, b in zip(path, path[1:]):
        middle = (a + b) / 2
        away = np.hypot(*(middle - VILLAGE))
        way = math.atan2(b[0] - a[0], b[1] - a[1])
        for side in (-1, 1):
            for row in range(3 if away < 190 else 1):
                if away > 260 and rng.random() > 0.10 or away > 1500:
                    continue
                for part in (0.25, 0.75):
                    off = side * (20 + 30 * row + rng.uniform(-4, 6))
                    p = a + (b - a) * part + off * np.array([math.cos(way), -math.sin(way)])
                    spots.append((*p, way + rng.uniform(-0.15, 0.15) + (math.pi / 2 if rng.random() < 0.4 else 0)))
    spots += [(1210, 1475, RUNWAY["heading"]), (1245, 1500, RUNWAY["heading"])]
    for x, y, way in spots:
        i, j = int(x / M), int(y / M)
        if not (8 < i < N - 8 and 8 < j < N - 8) or h[j, i] > 9 or road[j, i] < 8 or (strip[j, i] < 24) or lake[j, i] < 14:
            continue
        if any(math.hypot(x - q[0], y - q[1]) < 17 for q in houses):
            continue
        s, c = math.sin(way), math.cos(way)
        cut = (slice(max(0, j - 14), j + 15), slice(max(0, i - 14), i + 15))
        lx, ly = px[cut] - x, py[cut] - y
        u, v = lx * s + ly * c, lx * c - ly * s
        inside = (np.abs(u) < 8.5) & (np.abs(v) < 6)
        roof = 9 - 0.8 * np.abs(v)
        tops[cut] = np.where(inside, roof, tops[cut])
        tone = np.array([[0.52, 0.25, 0.17], [0.46, 0.22, 0.16], [0.36, 0.30, 0.28], [0.55, 0.32, 0.20]])[rng.integers(4)]
        hues[cut] = np.where(inside[..., None], tone, hues[cut])
        houses.append((x, y, way))
    return None, tops, hues, houses


if __name__ == "__main__":
    photograph()
