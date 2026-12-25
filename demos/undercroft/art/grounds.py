"""One square of each floor's paving and of its ceiling.

The game has every square alike from all four sides. So a quarter is modelled, and turned three times about the middle.
"""
import math
import random

import bpy
from mathutils import Matrix

import cellars
import chapel
from parts import ball, box, copies, finish, joined, knuckle, rod

AROUND = 8


def paved(quarter, x=0.5, y=-0.5, around=AROUND):
    """Lays what `quarter` makes over every square near by. One of them has its middle at x, y."""
    before = set(bpy.context.scene.objects)
    quarter()
    o = joined(before)
    turns = [Matrix.Rotation(q * math.pi / 2, 4, "Z") for q in range(4)]
    copies(o, [Matrix.Translation((x + i, y + k, 0)) @ t for i in range(-around, around + 1) for k in range(-around, around + 1) if math.hypot(i, k) <= around + 0.5 for t in turns])


def slab(x0, x1, y0, y1, z0, z1, name, bevel=0.012):
    return box(x0, x1, z0, z1, y0, y1, name, bevel)


def flags():
    """Worn flagstones, with the ends of thigh bones set in the middle."""
    slab(-0.5, 0.0, -0.5, 0.0, -0.09, -0.05, "mortar", 0)
    slab(-0.492, 0.185, -0.492, -0.195, -0.05, -0.002, "stone", 0.016)
    luck = random.Random(4)
    copies(knuckle("dustbone"), [Matrix.Translation((-0.032 - i * 0.062, -0.032 - k * 0.062, -0.022 + luck.uniform(-0.004, 0.004))) @ Matrix.Rotation(luck.uniform(0, 6), 4, "Z") @ Matrix.Rotation(-math.pi / 2, 4, "X") @ Matrix.Scale(0.078, 4) for i in range(3) for k in range(3)])


def rough_ceiling():
    h = 1.3
    slab(-0.5, 0.0, -0.5, 0.0, h + 0.05, h + 0.08, "mortar", 0)
    slab(-0.494, 0.184, -0.494, -0.196, h, h + 0.06, "stone", 0.02)
    slab(-0.186, 0.0, -0.186, 0.0, h + 0.012, h + 0.06, "damp", 0.0)


def wrap(d):
    return (d + 0.5) % 1 - 0.5


def cobbles():
    """Round stones, sunk in black water where four squares meet."""
    luck = random.Random(12)
    stones = []
    for tries in range(6000):
        size = 0.062 if tries < 2500 else 0.045 if tries < 4500 else 0.032
        x, y = luck.uniform(-0.5, 0.5), luck.uniform(-0.5, 0.5)
        turned = [(x, y), (-y, x), (-x, -y), (y, -x)]
        own = min(math.hypot(wrap(x - p), wrap(y - q)) for p, q in turned[1:])
        if own > 2 * size * 0.9 and all(math.hypot(wrap(x - p), wrap(y - q)) > (size + s) * 0.9 for p, q, s, _ in stones):
            stones += [(p, q, size, i == 0) for i, (p, q) in enumerate(turned)]
    for x, y, size, first in stones:
        if first:
            low = 0.5 - 0.25 * (math.cos(2 * math.pi * x) + math.cos(2 * math.pi * y))
            ball((x, y, -0.034 - 0.038 * low * low), (size * luck.uniform(1.0, 1.15), size * luck.uniform(1.0, 1.15), 0.034), luck.choice(("cobble", "cobble", "cobble2")))
    slab(-0.5, 0, -0.5, 0, -0.09, -0.036, "water", 0)
    for i in range(10):
        for k in range(10):
            x, y = -0.475 + i * 0.05, -0.475 + k * 0.05
            if math.cos(2 * math.pi * x) + math.cos(2 * math.pi * y) > -0.5:
                ball((x, y, -0.045), (0.045, 0.045, 0.027), "earth")


def shell(up, name, many=16):
    """A quarter of a vault. `up` gives its height at a distance from the nearest side of the square."""
    points, sides = [], []
    for i in range(many + 1):
        e = 0.5 * i / many
        for k in range(many + 1):
            points.append(((-1 + 2 * k / many) * (0.5 - e), -0.5 + e, up(e)))
    for i in range(many):
        for k in range(many):
            a = i * (many + 1) + k
            sides.append((a, a + many + 1, a + many + 2, a + 1))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], sides)
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    for face in mesh.polygons:
        face.use_smooth = True
    return finish(o, name)


def brick_domes():
    """A low dome of brick over each square, between oak beams."""
    h = 1.3
    slab(-0.5, 0.5, -0.5, -0.45, h, h + 0.12, "oak", 0.01)
    luck = random.Random(7)
    rows = 9
    for row in range(rows):
        a = (row + 0.5) / rows * math.pi / 2 * 0.97
        y, z = -0.45 * math.cos(a), h + 0.05 + 0.27 * math.sin(a)
        half = 0.45 * math.cos(a)
        many = max(1, round(2 * half / 0.14))
        for i in range(many):
            x = -half + (i + 0.5) * 2 * half / many
            o = box(-half / many + 0.004, half / many - 0.004, 0, 0.03, -0.034, 0.034, luck.choice(cellars.BRICKS[:2]), 0.006)
            o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.atan2(0.27 * math.cos(a), 0.45 * math.sin(a)), 4, "X")
    shell(lambda e: h + 0.045 + 0.27 * math.sin(math.acos(min(1, max(0, 0.5 - e) / 0.45))), "lime")


def tiles():
    """Pale polished squares with dark ones set in them, in borders of slate."""
    gap = 0.002
    slab(-0.5, 0.0, -0.5, 0.0, -0.03, -0.006, "lead", 0)
    slab(-0.455 + gap, 0.455 - gap, -0.5, -0.455 - gap, -0.02, 0, "slate", 0.002)
    slab(-0.5, -0.455 - gap, -0.5, -0.455 - gap, -0.02, 0, "terracotta", 0.002)
    mid, dark = -0.2275, 0.095
    for s, t in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        reach = 0.2275 - gap
        inner = dark + gap
        shape = [(s * reach + t * reach, t * reach + s * reach), (s * reach - t * reach, t * reach - s * reach), (s * inner, t * inner)]
        shape = [(mid + x, mid + y) for x, y in shape]
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(shape, shape[1:] + shape[:1]))
        plate(shape if area > 0 else shape[::-1], "marble")
    plate([(mid + dark, mid), (mid, mid + dark), (mid - dark, mid), (mid, mid - dark)], "slate")
    plate([(0.0, 0.0), (-0.07, 0.0), (0.0, -0.07)], "terracotta", 0.002)


def plate(shape, name, up=0.0):
    mesh = bpy.data.meshes.new(name)
    many = len(shape)
    mesh.from_pydata([(x, y, z) for z in (up, up - 0.02) for x, y in shape], [], [tuple(range(many))] + [(i, i + many, (i + 1) % many + many, (i + 1) % many) for i in range(many)])
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    return finish(o, name)


def starry_vault():
    """Pale ribs that cross at a boss, and between them a blue sky with gilded stars."""
    h, rise = chapel.HIGH, 0.52

    def up(e):
        t = 1 - e / 0.5
        return h + 0.03 + rise * math.sqrt(max(0, 1 - t * t)) ** 1.15
    slab(-0.5, 0.5, -0.5, -0.462, h, h + 0.10, "carved", 0.012)
    shell(up, "heaven")
    before = (-0.5, -0.5, h)
    for i in range(1, 15):
        e = 0.5 * i / 14
        now = (-0.5 + e, -0.5 + e, up(e) - 0.012)
        rod(before, now, 0.026, "carved", 12)
        ball(now, 0.026, "carved")
        before = now
    ball((-0.035, -0.02, up(0.5) - 0.03), (0.04, 0.04, 0.03), "gilt")
    for e, across in ((0.10, -0.55), (0.10, 0.0), (0.10, 0.55), (0.19, -0.3), (0.19, 0.3), (0.29, 0.0), (0.38, -0.35), (0.38, 0.35)):
        ball((across * (0.5 - e), -0.5 + e, up(e) - 0.004), (0.013, 0.013, 0.006), "gilt")


PAVING = {"ossuary": (flags, rough_ceiling), "cellars": (cobbles, brick_domes), "chapel": (tiles, starry_vault)}
