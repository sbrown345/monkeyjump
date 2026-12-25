# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scikit-image"]
# ///
"""Builds runners as smooth solids, one mesh for each colour. x is forwards, y the runner's left, z up, in metres.

uv run art/body.py <out folder> <jobs.json>    a job is {"who": 0, "pose": "run:0.25", "cell": 0.006}

Poses: run:PHASE and drive:PHASE are moments of a stride, of two steps, that starts as the left foot lands. marks, set,
cheer:PHASE and tired:PHASE are the others.
"""
import json
import math
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from people import PEOPLE

UP, LEFT = np.array([0.0, 0.0, 1.0]), np.array([0.0, 1.0, 0.0])
ANKLE = 0.085
BALL = 0.125
HIP = 0.86

# How long a foot is on the ground, in strides, and where its ball is under the hip as it lands and as it leaves.
GAITS = {
    "run": dict(contact=0.21, lands=0.40, leaves=-0.42, lean=11, arms=52, hips=(0.815, 0.775, 0.835), lift=1.0),
    "drive": dict(contact=0.29, lands=0.14, leaves=-0.44, lean=33, arms=60, hips=(0.755, 0.725, 0.765), lift=0.92),
}
# The ankle from the hip while the foot is in the air: part of the flight, forwards, height, and degrees the toes point down.
FLIGHT = [(0.12, -0.59, 0.40, 84), (0.27, -0.42, 0.57, 96), (0.43, -0.02, 0.53, 62), (0.58, 0.27, 0.49, 24), (0.74, 0.47, 0.39, 2), (0.89, 0.44, 0.19, -8)]


def travel(kind):
    """Metres of ground that go by in a step whose feet don't slide."""
    g = GAITS[kind]
    return (g["lands"] - g["leaves"]) / g["contact"] / 2


def unit(v):
    return v / np.linalg.norm(v)


def tilt(angle, v):
    """Turns a vector forwards, in degrees, about the axis through the shoulders."""
    c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    return np.array([v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s])


def bend(a, b, first, second, towards):
    way = b - a
    far = min(np.linalg.norm(way), (first + second) * 0.998)
    way = unit(way)
    along = (first**2 - second**2 + far**2) / (2 * far)
    side = unit(towards - way * np.dot(towards, way))
    return a + way * along + side * math.sqrt(max(0.0, first**2 - along**2)), a + way * far


def ankle(ball, point):
    """Where the ankle is over a ball of the foot whose toes point down by so many degrees."""
    return ball + tilt(point, np.array([-BALL, 0, ANKLE - 0.03])) + UP * 0.03


def step(kind, phase):
    """Ankle from the point under the hip, and how far the toes point down."""
    g = GAITS[kind]
    phase %= 1.0
    c = g["contact"]

    def stance(t):
        point = np.interp(t, [0, 0.15, 0.45, 1], [-6, 0, 6, 62])
        return ankle(np.array([g["lands"] + (g["leaves"] - g["lands"]) * t, 0, 0]), point), point

    if phase <= c:
        return stance(phase / c)
    (a, pa), (b, pb) = stance(1), stance(0)
    keys = [(0, a[0], a[2], pa)] + [(t, x + (0.05 if kind == "drive" else 0), z * g["lift"], p) for t, x, z, p in FLIGHT] + [(1, b[0], b[2], pb)]
    keys = np.array(keys, float)
    t = (phase - c) / (1 - c)
    i = min(int(np.searchsorted(keys[:, 0], t, side="right")) - 1, len(keys) - 2)
    slopes = np.gradient(keys[:, 1:], keys[:, 0], axis=0)
    h = keys[i + 1, 0] - keys[i, 0]
    u = (t - keys[i, 0]) / h
    v = (2 * u**3 - 3 * u**2 + 1) * keys[i, 1:] + (u**3 - 2 * u**2 + u) * h * slopes[i] + (3 * u**2 - 2 * u**3) * keys[i + 1, 1:] + (u**3 - u**2) * h * slopes[i + 1]
    return np.array([v[0], 0, v[1]]), v[2]


def frame(p, hips, lean, twist=0.0, nod=0.0, roll=0.0):
    """The trunk and head from the hips up. twist brings the left shoulder forwards, in degrees."""
    t = p["tall"]
    up = tilt(lean, UP)
    front = tilt(lean, np.array([1.0, 0, 0]))
    chest = hips + up * 0.30 * t
    neck = hips + up * 0.405 * t
    a = math.radians(twist)
    across = LEFT * math.cos(a) + front * math.sin(a)
    wide = 0.155 * (0.6 + 0.4 * p["bulk"])
    head_up = tilt(nod, UP) + LEFT * roll
    skull = neck + unit(up * 0.5 + head_up * 0.5) * 0.065 + unit(head_up) * 0.170 * p["head"] + tilt(nod, np.array([1.0, 0, 0])) * 0.015
    j = dict(hips=hips, up=up, front=front, chest=chest, neck=neck, across=across, skull=skull, head_up=unit(head_up), face=tilt(nod, np.array([1.0, 0, 0])))
    for s, n in ((1, "l"), (-1, "r")):
        j["shoulder_" + n] = hips + up * 0.352 * t + across * s * wide
        j["hip_" + n] = hips + LEFT * s * 0.082 * (0.5 + 0.5 * p["bulk"]) - front * s * math.sin(a) * 0.04
    return j


def leg(p, j, n, foot, point, out=0.0):
    s = 1 if n == "l" else -1
    k, a = bend(j["hip_" + n], foot, 0.40 * p["tall"], 0.385 * p["tall"], np.array([1.0, s * out, 0.12]))
    j["knee_" + n], j["ankle_" + n], j["point_" + n] = k, a, point


def arm(p, j, n, upper, elbow, out=0.28, inward=0.35):
    """upper is how far the elbow is swung forwards of hanging down, elbow how far it is bent."""
    s = 1 if n == "l" else -1
    way = unit(tilt(-upper, -UP) + LEFT * s * out)
    low = unit(tilt(-upper - elbow, -UP) - LEFT * s * inward)
    j["elbow_" + n] = j["shoulder_" + n] + way * 0.235 * p["tall"]
    j["wrist_" + n] = j["elbow_" + n] + low * 0.20 * p["tall"]
    j["fist_" + n] = j["wrist_" + n] + low * 0.055


def reach(p, j, n, spot, towards):
    j["elbow_" + n], j["wrist_" + n] = bend(j["shoulder_" + n], spot, 0.235 * p["tall"], 0.20 * p["tall"], towards)
    j["fist_" + n] = j["wrist_" + n] + unit(j["wrist_" + n] - j["elbow_" + n]) * 0.05


def pose(p, name):
    kind, _, value = name.partition(":")
    at = float(value) if value else 0.0
    t = p["tall"]
    if kind in GAITS:
        g = GAITS[kind]
        low, mid, high = g["hips"]
        half = at % 0.5
        c = g["contact"]
        height = np.interp(half, [0, c * 0.45, c, (c + 0.5) / 2, 0.5], [low, mid, low + 0.01, high, low])
        swing = math.cos(2 * math.pi * (at - 0.75))
        j = frame(p, UP * (height + HIP * (t - 1)), g["lean"], twist=-13 * swing, nod=4 if kind == "run" else 12)
        for n, part in (("l", at), ("r", at + 0.5)):
            foot, point = step(kind, part)
            stands = part % 1.0 <= c
            foot = foot * np.array([1, 1, 1 if stands else 1 + (t - 1) * 0.8]) + LEFT * (0.05 if n == "l" else -0.05)
            leg(p, j, n, foot, point)
        for n, sign in (("l", -1), ("r", 1)):
            w = sign * swing
            arm(p, j, n, -2 + g["arms"] * w - (6 if kind == "drive" else 0), 98 + 14 * w, out=0.42 - 0.12 * w, inward=0.05 + 0.33 * max(w, 0))
        return j
    if kind in ("marks", "set"):
        up = kind == "set"
        hips = np.array([-0.50, 0, 0.66 if up else 0.47]) * t
        j = frame(p, hips, 101 if up else 78, nod=16 if up else 24)
        for n, s in (("l", 1), ("r", -1)):
            reach(p, j, n, np.array([-0.07, s * 0.21, 0.075]), np.array([-0.4, s, 0.2]))
            j["fist_" + n] = np.array([-0.055, s * 0.21, 0.045])
        for n, x in (("l", -0.60), ("r", -0.88)):
            spot = ankle(np.array([x, 0, 0.09]), 52) + LEFT * (0.07 if n == "l" else -0.07)
            leg(p, j, n, spot, 52, out=0.1)
        return j
    if kind == "cheer":
        hop = max(0.0, math.sin(2 * math.pi * at))
        wave = math.sin(2 * math.pi * at)
        j = frame(p, UP * ((0.83 + 0.10 * hop) * t - 0.01), -4, nod=-6, roll=0.10)
        for n, s in (("l", 1), ("r", -1)):
            leg(p, j, n, np.array([0.02 - 0.12 * hop * (s > 0), s * (0.13 + 0.02 * hop), ANKLE + 0.14 * hop + 0.08 * hop * (s > 0)]), 35 * hop, out=0.35)
            way = unit(np.array([0.14, s * (0.62 + 0.10 * wave), 0.80]))
            j["elbow_" + n] = j["shoulder_" + n] + way * 0.235 * t
            j["wrist_" + n] = j["elbow_" + n] + unit(np.array([0.12, s * (0.10 - 0.10 * wave), 1.0])) * 0.20 * t
            j["fist_" + n] = j["wrist_" + n] + unit(j["wrist_" + n] - j["elbow_" + n]) * 0.055
        return j
    if kind == "tired":
        puff = math.sin(2 * math.pi * at)
        j = frame(p, np.array([-0.10, 0, 0.77 * t]), 47 + 3 * puff, nod=8 + 2 * puff)
        for n, s in (("l", 1), ("r", -1)):
            leg(p, j, n, np.array([0.03, s * 0.13, ANKLE]), 0, out=0.3)
            reach(p, j, n, j["knee_" + n] + np.array([-0.01, s * 0.03, 0.10]), np.array([-0.5, s, 0.1]))
        return j
    raise ValueError(name)


class Clay:
    """Distances to a surface over a grid. Shapes melt into it one after another."""

    def __init__(self, low, high, cell):
        self.cell = cell
        self.low = low
        self.shape = tuple(int(math.ceil(v)) + 1 for v in (high - low) / cell)
        self.field = np.full(self.shape, 0.15, np.float32)

    def cells(self, low, high, margin=0.045):
        a = np.clip(np.floor((low - margin - self.low) / self.cell).astype(int), 0, np.array(self.shape) - 1)
        b = np.clip(np.ceil((high + margin - self.low) / self.cell).astype(int) + 1, a + 1, self.shape)
        box = tuple(slice(x, y) for x, y in zip(a, b))
        axes = [self.low[i] + self.cell * np.arange(a[i], b[i], dtype=np.float32) for i in range(3)]
        return box, np.meshgrid(*axes, indexing="ij", sparse=True)

    def melt(self, box, d, k):
        was = self.field[box]
        h = np.clip(0.5 + 0.5 * (was - d) / k, 0, 1)
        self.field[box] = was + (d - was) * h - k * h * (1 - h)

    def limb(self, points, radii, k=0.02):
        for a, b, ra, rb in zip(points, points[1:], radii, radii[1:]):
            most = max(ra, rb)
            box, (x, y, z) = self.cells(np.minimum(a, b) - most, np.maximum(a, b) + most)
            way = b - a
            t = np.clip(((x - a[0]) * way[0] + (y - a[1]) * way[1] + (z - a[2]) * way[2]) / max(np.dot(way, way), 1e-9), 0, 1)
            d = np.sqrt((x - a[0] - t * way[0]) ** 2 + (y - a[1] - t * way[1]) ** 2 + (z - a[2] - t * way[2]) ** 2) - (ra + (rb - ra) * t)
            self.melt(box, d.astype(np.float32), k)

    def egg(self, centre, axes, radii, k=0.02):
        most = max(radii)
        box, (x, y, z) = self.cells(centre - most, centre + most)
        p = (x - centre[0], y - centre[1], z - centre[2])
        q = [(p[0] * a[0] + p[1] * a[1] + p[2] * a[2]) / r for a, r in zip(axes, radii)]
        near = np.sqrt(sum(v * v for v in q))
        steep = np.sqrt(sum((v / r) ** 2 for v, r in zip(q, radii)))
        d = np.where(near > 1e-4, near * (near - 1) / np.maximum(steep, 1e-6), -min(radii))
        self.melt(box, d.astype(np.float32), k)

    def like(self):
        other = Clay.__new__(Clay)
        other.cell, other.low, other.shape, other.field = self.cell, self.low, self.shape, np.full(self.shape, 0.15, np.float32)
        return other

    def points(self):
        return np.meshgrid(*[self.low[i] + self.cell * np.arange(self.shape[i], dtype=np.float32) for i in range(3)], indexing="ij", sparse=True)


def rounded(a, b, k=0.012):
    """Where both solids are, with a rounded edge."""
    h = np.clip(0.5 - 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h + k * h * (1 - h)


def ball(xyz, centre, r):
    return np.sqrt(sum((v - c) ** 2 for v, c in zip(xyz, centre))) - r


def slab(xyz, centre, way):
    return sum((v - c) * w for v, c, w in zip(xyz, centre, way))


def trunk(clay, p, j, more):
    b = p["bulk"]
    t = p["tall"]
    axes = (j["up"], j["across"], np.cross(j["up"], j["across"]))
    base = (UP * 0.35 + j["up"] * 0.65, LEFT, np.array([1.0, 0, 0]))
    base = (unit(base[0]), LEFT, np.cross(unit(base[0]), LEFT))
    clay.egg(j["hips"] + j["up"] * 0.02, base, (0.125 * t + more, 0.140 * (0.5 + 0.5 * b) + more, 0.112 * b + more), k=0.05)
    clay.egg(j["hips"] + j["up"] * 0.155 * t, axes, (0.140 * t, 0.134 * b + more, 0.116 * b + more), k=0.05)
    clay.egg(j["hips"] + j["up"] * 0.275 * t + j["front"] * 0.012, axes, (0.125 * t, 0.150 * (0.4 + 0.6 * b) + more, 0.112 * b + more), k=0.05)


def flushed(colour):
    return int((colour >> 16) * 0.86) << 16 | int((colour >> 8 & 255) * 0.68) << 8 | int((colour & 255) * 0.66)


def build(p, name, cell):
    j = pose(p, name)
    b, t = p["bulk"], p["tall"]
    spots = np.array([v for k, v in j.items() if isinstance(v, np.ndarray) and k not in ("up", "front", "across", "head_up", "face")])
    low, high = spots.min(0) - 0.30, spots.max(0) + 0.32
    low[2] = -0.03
    # Finer where the kit and the face are: each has a grid of its own.
    skin = Clay(low, high, cell * 1.4)
    core = np.array([j[k] for k in ("hips", "neck", "shoulder_l", "shoulder_r")] + [j["hip_" + n] + (j["knee_" + n] - j["hip_" + n]) * 0.6 for n in "lr"])
    vest = Clay(core.min(0) - 0.19, core.max(0) + 0.19, cell)
    shorts, trim = vest.like(), vest.like()
    top = Clay(j["skull"] - np.array([0.62, 0.30, 0.42]), j["skull"] + np.array([0.30, 0.30, 0.34]), cell)
    hair, dark, white, red, band, inside = (top.like() for _ in range(6))
    xyz = vest.points()
    colours = [(skin, p["skin"]), (vest, p["kit"]), (shorts, p["kit"]), (trim, p["trim"]), (top, p["skin"]), (hair, p["hue"]), (dark, 0x1C1412), (white, 0xFFFFFF), (red, 0xB03A36), (band, p["trim"]), (inside, flushed(p["skin"]))]

    trunk(skin, p, j, 0.0)
    for clay in (skin, top):
        clay.limb([j["neck"] - j["up"] * 0.06, j["neck"] + (j["skull"] - j["neck"]) * 0.5], [0.080 * b, 0.066 * b], k=0.03)
    for n, s in (("l", 1), ("r", -1)):
        hip, knee, foot = j["hip_" + n], j["knee_" + n], j["ankle_" + n]
        skin.limb([hip, hip + (knee - hip) * 0.55, knee], [0.104 * b, 0.096 * b, 0.077 * b], k=0.03)
        calf = unit(foot - knee)
        behind = unit(np.cross(calf, LEFT))
        behind = behind if np.dot(behind, tilt(j["point_" + n], np.array([1.0, 0, 0]))) < 0 else -behind
        skin.limb([knee, knee + (foot - knee) * 0.35 + behind * 0.012, foot], [0.076 * b, 0.075 * b, 0.052 * b], k=0.02)
        a, e, w, f = (j[q + n] for q in ("shoulder_", "elbow_", "wrist_", "fist_"))
        skin.limb([a, a + (e - a) * 0.5, e, w], [0.072 * b, 0.064 * b, 0.057 * b, 0.049 * b], k=0.025)
        way = unit(w - e) if name[:3] not in ("mar", "set") else -UP
        thumb = unit(np.cross(way, LEFT * s) + LEFT * -s * 0.8)
        skin.egg(f, (way, LEFT, np.cross(way, LEFT)), (0.076, 0.066, 0.072), k=0.02)
        skin.egg(f + thumb * 0.058 - way * 0.004, (way, LEFT, np.cross(way, LEFT)), (0.036, 0.026, 0.026), k=0.008)

        toe = tilt(j["point_" + n], np.array([1.0, 0, 0]))
        lift = tilt(j["point_" + n], UP)
        if name[:3] not in ("che", "tir") and j["point_" + n] > 25:
            flat = min((j["point_" + n] - 25) / 40, 1) * 22
        else:
            flat = 0
        tip = tilt(j["point_" + n] - flat, np.array([1.0, 0, 0]))
        heel = foot - lift * 0.035 - toe * 0.030
        mid = foot - lift * 0.040 + toe * 0.075
        shoe = Clay(foot - 0.32, foot + 0.32, cell)
        shoe.limb([foot + lift * 0.012, foot - lift * 0.02 + toe * 0.02], [0.066, 0.066], k=0.03)
        shoe.limb([heel, mid, mid + tip * 0.070], [0.053, 0.060, 0.058], k=0.03)
        shoe.egg(mid + tip * 0.090 + lift * 0.008, (tip, LEFT, np.cross(tip, LEFT)), (0.082, 0.067, 0.053), k=0.03)
        shoe.egg(foot + lift * 0.055, (lift, LEFT, toe), (0.018, 0.063, 0.065), k=0.012)
        sole = shoe.like()
        sole.field = rounded(shoe.field - 0.007, slab(shoe.points(), foot - lift * 0.062, -lift), 0.006)
        colours += [(shoe, 0xF4F1EC), (sole, 0xD9D3CC)]

    cloth = vest.like()
    trunk(cloth, p, j, 0.012)
    for n, s in (("l", 1), ("r", -1)):
        cloth.limb([j["shoulder_" + n] - j["across"] * s * 0.07 + j["up"] * 0.02, j["shoulder_" + n] - j["across"] * s * 0.035 + j["up"] * 0.018], [0.058 * b, 0.056 * b], k=0.05)
    over = slab(xyz, j["hips"] + j["up"] * 0.055 * t, j["up"])
    cuts = [ball(xyz, j["neck"] + j["front"] * 0.050 + j["up"] * 0.035, 0.108 * (0.5 + 0.5 * b))]
    cuts += [ball(xyz, j["shoulder_" + n] + j["across"] * s * 0.047 + j["up"] * 0.005, 0.098 * b) for n, s in (("l", 1), ("r", -1))]
    vest.field = rounded(cloth.field, -over)
    for cut in cuts:
        vest.field = rounded(vest.field, -cut)
    rims = [rounded(rounded(cloth.field - 0.007, abs(cut + 0.004) - 0.013, 0.008), -over, 0.008) for cut in cuts]
    hem = rounded(cloth.field - 0.008, abs(over - 0.012) - 0.016, 0.010)
    vest.field = np.minimum(vest.field, hem)
    for rim, others in ((rims[0], cuts[1:]), (rims[1], cuts[:1]), (rims[2], cuts[:1])):
        for cut in others:
            rim = rounded(rim, -cut - 0.008, 0.008)
        trim.field = np.minimum(trim.field, rim)

    loose = vest.like()
    trunk(loose, p, j, 0.016)
    loose.field = rounded(loose.field, slab(xyz, j["hips"] + j["up"] * 0.075 * t, j["up"]), 0.01)
    shorts.field = loose.field
    for n, s in (("l", 1), ("r", -1)):
        hip, knee = j["hip_" + n], j["knee_" + n]
        way = unit(knee - hip)
        half = vest.like()
        half.limb([hip - way * 0.02, hip + way * 0.24 * t], [0.118 * b, 0.138 * b], k=0.001)
        end = slab(xyz, hip + way * 0.185 * t, way)
        shape = rounded(half.field, end)
        h = np.clip(0.5 + 0.5 * (shorts.field - shape) / 0.03, 0, 1)
        shorts.field = shorts.field + (shape - shorts.field) * h - 0.03 * h * (1 - h)
        edge = rounded(half.field - 0.006, abs(end + 0.010) - 0.013, 0.008)
        out = unit(LEFT * s - way * np.dot(LEFT * s, way))
        ahead = np.cross(out, way)
        stripe = rounded(rounded(rounded(half.field - 0.004, end, 0.006), abs(slab(xyz, hip, ahead)) - 0.013, 0.006), -slab(xyz, hip + way * 0.02, out) + 0.03, 0.006)
        trim.field = np.minimum(trim.field, np.minimum(edge, stripe))

    head(p, j, name, top, hair, dark, white, red, band, inside)
    return colours, j


def head(p, j, name, skin, hair, dark, white, red, trim, inside):
    s = p["head"] * 1.16
    c, up, face = j["skull"], j["head_up"], j["face"]
    side = unit(np.cross(up, face))
    face = np.cross(side, up)
    axes = (up, side, face)
    tall, wide, deep = 0.160 * s, 0.148 * s, 0.150 * s

    def on(turn, rise, out=0.0):
        """A spot on the face, so many degrees to its left and up."""
        a, e = math.radians(turn), math.radians(rise)
        v = np.array([math.sin(e), math.cos(e) * math.sin(a), math.cos(e) * math.cos(a)])
        r = 1 / math.sqrt((v[0] / tall) ** 2 + (v[1] / wide) ** 2 + (v[2] / deep) ** 2) + out
        return c + (up * v[0] + side * v[1] + face * v[2]) * r, up * v[0] + side * v[1] + face * v[2]

    skin.egg(c, axes, (tall, wide, deep), k=0.02)
    skin.egg(c - up * 0.045 * s + face * 0.012 * s, axes, (0.105 * s, 0.128 * s, 0.128 * s), k=0.05)
    nose, _ = on(0, -9, 0.010)
    skin.egg(nose, axes, (0.028 * s, 0.030 * s, 0.031 * s), k=0.010)
    kind = name[:3]
    glad = kind == "che"
    for q in (1, -1):
        ear, way = on(90 * q, -8, 0.030)
        skin.egg(ear, axes, (0.052 * s, 0.026 * s, 0.042 * s), k=0.008)
        inside.egg(ear + side * q * 0.019 * s + face * 0.004, axes, (0.030 * s, 0.009, 0.022 * s), k=0.001)
        eye, way = on(29 * q, 4, -0.002)
        flat = (unit(up - way * np.dot(up, way)), unit(np.cross(way, up)), way)
        dark.egg(eye, flat, (0.032 * s * (0.9 if glad else 1), 0.020 * s, 0.010), k=0.001)
        shine, _ = on(29 * q - 2.5, 9, 0.006)
        white.egg(shine, flat, (0.0068 * s, 0.0055 * s, 0.004), k=0.001)
        inner, outer = (31, 30) if glad else (24, 25) if kind in ("run", "dri", "set") else (22, 23)
        brow = [on(q * a, e, 0.004)[0] for a, e in ((16, inner), (28, (inner + outer) / 2 + 4), (42, outer - 1))]
        (hair if p["hair"] != "shaved" else dark).limb(brow, [0.0075 * s, 0.0095 * s, 0.0065 * s], k=0.004)
    if glad:
        mouth, way = on(0, -27, -0.004)
        flat = (unit(up - way * np.dot(up, way)), side, way)
        grin = red.like()
        grin.egg(mouth + flat[0] * 0.012 * s, flat, (0.072 * s, 0.086 * s, 0.028), k=0.001)
        xyz = red.points()
        top = slab(xyz, mouth + flat[0] * 0.020 * s, flat[0])
        grin.field = rounded(grin.field, top, 0.008)
        teeth = slab(xyz, mouth + flat[0] * 0.001 * s, flat[0])
        white.field = np.minimum(white.field, rounded(grin.field - 0.003, -teeth, 0.003))
        red.field = np.minimum(red.field, grin.field)
    elif kind in ("run", "dri", "tir"):
        mouth, way = on(0, -30, -0.004)
        flat = (unit(up - way * np.dot(up, way)), side, way)
        wide_open = 1.25 if kind == "tir" else 0.8
        dark.egg(mouth, flat, (0.027 * s * wide_open, 0.050 * s, 0.019), k=0.001)
        white.egg(mouth + flat[0] * 0.007 * s, flat, (0.010 * s, 0.041 * s, 0.0215), k=0.001)
    else:
        line = [on(a, e, 0.002)[0] for a, e in ((-19, -23), (-10, -28.5), (0, -30.5), (10, -28.5), (19, -23))]
        dark.limb(line, [0.0055 * s] * 5, k=0.003)
    if p["hair"] == "beard":
        for a in np.linspace(-88, 88, 13):
            spot, _ = on(a, -36 - 14 * math.cos(math.radians(a)) + 12 * (abs(a) > 60), 0.002)
            hair.egg(spot, axes, (0.036 * s, 0.032 * s, 0.032 * s), k=0.015)
        for a in (-24, -12, 12, 24):
            hair.egg(on(a, -19 - abs(a) * 0.12, 0.004)[0], axes, (0.012 * s, 0.018 * s, 0.013 * s), k=0.008)
    if p["hair"] == "moustache":
        for q in (1, -1):
            hair.limb([on(3 * q, -19, 0.006)[0], on(14 * q, -20, 0.006)[0], on(26 * q, -25, 0.001)[0]], [0.014 * s, 0.015 * s, 0.006 * s], k=0.008)

    # Hair grows behind a line that goes over the forehead and in front of the ears.
    blown = kind in ("run", "dri")
    style = p["hair"]
    cap = dict(curls=0.012, tail=0.017, waves=0.012, bun=0.015, beard=0.018, shaved=0.004, bob=0.022, moustache=0.012)[style]
    shell = hair.like()
    shell.egg(c + up * 0.006 - face * 0.004, axes, (tall + cap, wide + cap, deep + cap), k=0.001)
    xyz = hair.points()
    line = slab(xyz, c + up * (0.078 if style != "shaved" else 0.085) * s + face * 0.07 * s, unit(up * 0.80 - face * 0.60))
    nape = slab(xyz, c - up * 0.085 * s, up)
    hair.field = np.minimum(hair.field, rounded(rounded(shell.field, -line, 0.02), -nape, 0.02))

    def blobs(size, out, gap):
        n = int(4 * math.pi / gap**2)
        for i in range(n):
            z = 1 - 2 * (i + 0.5) / n
            a = i * math.pi * (3 - math.sqrt(5))
            v = np.array([z, math.sqrt(1 - z * z) * math.sin(a), math.sqrt(1 - z * z) * math.cos(a)])
            spot = c + up * v[0] * (tall + out) + side * v[1] * (wide + out) + face * v[2] * (deep + out)
            q = spot - c
            if np.dot(q - up * 0.078 * s - face * 0.07 * s, unit(up * 0.80 - face * 0.60)) < 0.004 or np.dot(q, up) < -0.075 * s or np.linalg.norm(q - side * np.dot(q, side) - up * -0.02 * s - face * 0.005) < 0.062 * s:
                continue
            hair.egg(spot, axes, (size, size, size), k=0.006)

    if style == "curls":
        blobs(0.044 * s, 0.018, 0.52)
    if style == "waves":
        blobs(0.034 * s, 0.012, 0.46)
        for a, r in ((-26, 44), (-4, 50), (20, 46), (40, 38)):
            hair.egg(on(a, r, 0.030)[0], axes, (0.032 * s, 0.042 * s, 0.036 * s), k=0.012)
    if style == "moustache":
        blobs(0.027 * s, 0.006, 0.42)
        trim.field = np.minimum(trim.field, rounded(shell.field - 0.004, abs(slab(xyz, c + up * 0.070 * s, unit(up - face * 0.12))) - 0.019, 0.008))
    if style == "tail":
        root = c + up * 0.095 * s - face * 0.150 * s
        trim.egg(root, (unit(up * 0.6 - face), side, unit(up + face * 0.6)), (0.020, 0.040, 0.040), k=0.001)
        flow = -face * 0.92 - UP * 0.25 if blown else -face * 0.42 - UP * 0.85
        beat = 0.05 * math.sin(4 * math.pi * float(name.partition(":")[2] or 0))
        hair.limb([root - face * 0.02, root + flow * 0.10 + UP * 0.02, root + flow * 0.22 + UP * beat, root + flow * 0.33 + UP * (0.03 + 1.6 * beat)], [0.036, 0.060, 0.052, 0.014], k=0.02)
        hair.egg(on(18, 47, 0.012)[0], axes, (0.030 * s, 0.075 * s, 0.040 * s), k=0.02)
    if style == "bun":
        hair.egg(c + up * 0.185 * s - face * 0.075 * s, axes, (0.062 * s, 0.066 * s, 0.066 * s), k=0.008)
        trim.egg(c + up * 0.142 * s - face * 0.058 * s, (unit(up - face * 0.4), side, unit(face + up * 0.4)), (0.014, 0.050, 0.050), k=0.001)
    if style == "bob":
        for a in np.linspace(75, 285, 12):
            top, _ = on(a, 5, 0.012)
            low, _ = on(a, -38, 0.020)
            sway = -face * 0.035 if blown else 0
            hair.limb([top, (top + low) / 2 + sway * 0.4, low + sway], [0.030 * s, 0.034 * s, 0.028 * s], k=0.02)
        for a in (-32, -11, 11, 32):
            hair.limb([on(a, 58, 0.010)[0], on(a * 1.05, 31, 0.008)[0]], [0.030 * s, 0.021 * s], k=0.012)
    if style == "shaved":
        trim.field = np.minimum(trim.field, rounded(shell.field - 0.006, abs(slab(xyz, c + up * 0.066 * s, unit(up - face * 0.10))) - 0.018, 0.008))
    if style == "beard":
        for a, r in ((-30, 46), (-10, 52), (12, 52), (32, 44)):
            hair.egg(on(a, r, 0.018)[0], axes, (0.030 * s, 0.040 * s, 0.040 * s), k=0.015)


def linear(colour):
    c = np.array([(colour >> s) & 255 for s in (16, 8, 0)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def write(job):
    from skimage.measure import marching_cubes

    out, n, spec = job
    path = Path(out) / f"{spec['who']}-{spec['pose'].replace(':', '-')}.npz"
    solids, j = build(PEOPLE[spec["who"]], spec["pose"], spec.get("cell", 0.006))
    parts = {}
    for i, (clay, colour) in enumerate(solids):
        if clay.field.min() >= 0:
            continue
        p, f, _, _ = marching_cubes(clay.field, 0.0, spacing=(clay.cell,) * 3)
        parts[f"p{i}"], parts[f"f{i}"], parts[f"c{i}"] = (p + clay.low).astype(np.float32), f.astype(np.int32), linear(colour)
    np.savez(path, **parts)
    return str(path)


if __name__ == "__main__":
    out, jobs = sys.argv[1], json.loads(Path(sys.argv[2]).read_text())
    Path(out).mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(max(4, os.cpu_count() // 3), initializer=os.nice, initargs=(5,)) as pool:
        for path in pool.map(write, [(out, n, job) for n, job in enumerate(jobs)]):
            print(path)
