"""The Chapel: pale dressed stone, slender shafts, coloured glass, carving and the tombs of the great."""
import math
import random

import bpy
from mathutils import Matrix

from parts import ball, box, joined, lathe, material, pierced, ring, rod

HIGH = 1.7
GLASS = {"ruby": (0.95, 0.06, 0.08), "cobalt": (0.08, 0.20, 0.98), "gold": (1.0, 0.72, 0.12), "emerald": (0.08, 0.72, 0.30), "pearl": (0.85, 0.90, 1.0)}


def materials():
    material("ashlar", (0.83, 0.83, 0.82), 0.6, noise=0.2, bump=0.25, scale=5)
    material("ashlar2", (0.75, 0.76, 0.78), 0.6, noise=0.22, bump=0.25, scale=5)
    material("carved", (0.90, 0.88, 0.84), 0.55, noise=0.15, bump=0.15, scale=7)
    material("shade", (0.42, 0.44, 0.52), 0.8, noise=0.25, bump=0.2)
    material("marble", (0.94, 0.93, 0.92), 0.22, noise=0.14, bump=0, scale=3)
    material("slate", (0.17, 0.20, 0.27), 0.22, noise=0.3, bump=0.05, scale=5)
    material("terracotta", (0.62, 0.22, 0.17), 0.3, noise=0.3, bump=0.1, scale=6)
    material("lead", (0.05, 0.05, 0.06), 0.7, noise=0.1, bump=0)
    material("darkoak", (0.40, 0.24, 0.14), 0.4, noise=0.45, bump=0.4, scale=10)
    material("gilt", (0.95, 0.72, 0.28), 0.28, 0.7, noise=0.3, bump=0.1)
    for name, colour in GLASS.items():
        material(name, colour, glow=2.0)


def pointed(cx, half, spring, stretch=1.0):
    """What lies inside a pointed arch: each side is part of a circle about the other side's foot."""
    r = 2 * half
    return lambda x, z: abs(x - cx) < half and (z < spring or (abs(x - cx) + half) ** 2 + ((z - spring) / stretch) ** 2 < r * r)


def pointed_rim(cx, half, spring, thick, near, far, name, foot=0.0):
    """The moulding round a pointed arch."""
    out, inside = pointed(cx, half + thick, spring), pointed(cx, half, spring)
    pierced(cx - half - thick - 0.01, cx + half + thick + 0.01, foot, spring + 2 * (half + thick), near, far, name, lambda x, z: z > foot and out(x, z) and not inside(x, z), 0.005)


def shafts():
    """Half a shaft at each side, which the next wall makes whole, from the plinth to the ribs."""
    for x in (0.0, 1.0):
        lathe([(0.062, 0), (0.062, 0.10), (0.045, 0.14), (0.036, 0.17), (0.036, 1.20), (0.05, 1.215), (0.036, 1.23), (0.045, 1.27), (0.07, 1.33), (0.07, 1.37), (0.036, 1.38), (0.036, HIGH)], "carved", (x, 0.0, 0), 28)


def courses(seed, hole=None, deep=0.1):
    luck = random.Random(seed)
    if not hole:
        box(0, 1, 0, HIGH, deep - 0.01, deep, "shade", 0)
    heights = [0.14, 0.45, 0.76, 1.07, 1.38, HIGH]
    for i, (a, b) in enumerate(zip(heights, heights[1:])):
        cuts = [0.0, 0.5, 1.0] if i % 2 else [0.0, 0.25, 0.75, 1.0]
        for c, d in zip(cuts, cuts[1:]):
            if not hole:
                box(c + 0.003, d - 0.003, a + 0.003, b - 0.003, luck.uniform(0, 0.004), deep, luck.choice(("ashlar", "ashlar2")), 0.008)
    if hole:
        pierced(0, 1, 0.14, HIGH, 0.0, deep, "ashlar", lambda x, z: not hole(x, z), 0.005)
    box(0, 1, 0, 0.11, -0.025, deep, "ashlar2", 0.012)
    box(0, 1, 0.11, 0.145, -0.012, deep, "carved", 0.012)


def ashlar():
    courses(2)
    box(0, 1, 1.215, 1.25, -0.02, 0.05, "carved", 0.012)
    pointed_rim(0.5, 0.43, 1.25, 0.035, -0.022, 0.03, "carved", 1.25)
    shafts()


def light(x0, x1, z0, z1, inside, seed, near):
    """Coloured panes between strips of lead: a border, and medallions down the middle."""
    luck = random.Random(seed)
    cx = (x0 + x1) / 2
    size = 0.037
    for i in range(round((x1 - x0) / size)):
        for k in range(round((z1 - z0) / size)):
            x, z = x0 + (i + 0.5) * size, z0 + (k + 0.5) * size
            if not inside(x, z):
                continue
            edge = not (inside(x - size, z) and inside(x + size, z) and inside(x, z + size))
            beat = (z - z0) % 0.26 - 0.13
            far = math.hypot(x - cx, beat)
            name = ("ruby", "gold")[k % 2] if edge else "gold" if far < 0.026 else "ruby" if far < 0.062 else "pearl" if far < 0.085 else luck.choice(("cobalt", "cobalt", "cobalt", "emerald"))
            box(x - size / 2 + 0.004, x + size / 2 - 0.004, z - size / 2 + 0.004, z + size / 2 - 0.004, near, near + 0.01, name, 0)


def window():
    """Two lancets and a rose of coloured glass, with the day behind them."""
    left, right = pointed(0.315, 0.135, 0.98), pointed(0.685, 0.135, 0.98)
    rose = lambda x, z: math.hypot(x - 0.5, z - 1.37) < 0.125
    petals = lambda x, z: rose(x, z) and not (0.028 < math.hypot(x - 0.5, z - 1.37) < 0.038)
    hole = lambda x, z: (z > 0.42 and (left(x, z) or right(x, z))) or petals(x, z)
    courses(3, hole, 0.09)
    box(-0.5, 1.5, 0.4, HIGH, 0.045, 0.055, "lead", 0)
    light(0.18, 0.45, 0.42, 1.24, left, 1, 0.028)
    light(0.55, 0.82, 0.42, 1.24, right, 2, 0.028)
    for i in range(12):
        a = 2 * math.pi * i / 12
        for r, size in ((0.055, 0.021), (0.095, 0.02)):
            ball((0.5 + r * math.cos(a + r * 9), 0.03, 1.37 + r * math.sin(a + r * 9)), (size, 0.006, size), ("ruby", "cobalt", "gold")[(i + (r > 0.06)) % 3])
    ball((0.5, 0.028, 1.37), (0.026, 0.006, 0.026), "gold")
    for cx in (0.315, 0.685):
        pointed_rim(cx, 0.135, 0.98, 0.028, -0.02, 0.05, "carved", 0.42)
    ring((0.5, 0.0, 1.37), 0.137, 0.018, "carved")
    box(0.14, 0.86, 0.375, 0.42, -0.04, 0.09, "carved", 0.012)
    shafts()


def figure(x, y, z, h, name="carved", wings=False):
    """A robed figure in stone, its hands together."""
    before = set(bpy.context.scene.objects)
    lathe([(0, 0), (0.17, 0), (0.165, 0.05), (0.135, 0.3), (0.115, 0.5), (0.125, 0.66), (0.115, 0.76), (0.05, 0.82), (0.04, 0.85)], name, steps=36)
    for i in range(12):
        a = 2 * math.pi * (i + 0.5) / 12
        rod((0.165 * math.cos(a), 0.165 * math.sin(a), 0), (0.105 * math.cos(a), 0.105 * math.sin(a), 0.52), 0.021, name, 10)
    ball((0, -0.012, 0.905), (0.052, 0.058, 0.07), name)
    lathe([(0.10, 0.76), (0.082, 0.84), (0.075, 0.92), (0.055, 0.985), (0, 1.0)], name, (0, 0.022, 0), 28)
    for s in (-1, 1):
        rod((s * 0.12, 0, 0.72), (s * 0.115, -0.07, 0.56), 0.036, name, 14)
        rod((s * 0.115, -0.07, 0.56), (s * 0.012, -0.135, 0.66), 0.028, name, 14)
        ball((s * 0.012, -0.14, 0.69), (0.014, 0.018, 0.05), name)
        if wings:
            # The bone of the wing rises from the shoulder and bends down again, and the feathers hang from it.
            bone = [(s * (0.05 + 0.27 * t), 0.10 + 0.02 * t, 0.74 + 0.16 * math.sin(math.pi * (0.08 + 0.72 * t))) for t in (i / 11 for i in range(12))]
            for a, b in zip(bone, bone[1:]):
                rod(a, b, 0.032, name, 12)
                ball(b, 0.032, name)
            for i, (bx, by, bz) in enumerate(bone):
                t = i / 11
                tip = (bx + s * 0.02 * t, by + 0.02, 0.16 + 0.42 * t * t)
                rod((bx, by, bz), tip, 0.021, name, 10)
                ball(tip, 0.021, name)
                half = (bx + s * 0.01, by - 0.012, (bz + tip[2]) / 2 + 0.05)
                rod((bx, by - 0.018, bz), half, 0.022, name, 10)
                ball(half, 0.022, name)
    o = joined(before)
    o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Scale(h, 4)
    return o


def tracery():
    """Three carved arches, the middle one with a saint in it."""
    arches = [pointed(0.21, 0.095, 0.86), pointed(0.5, 0.125, 0.92), pointed(0.79, 0.095, 0.86)]
    eyes = lambda x, z: any(math.hypot(x - cx - 0.034 * math.cos(a), z - 1.25 - 0.034 * math.sin(a)) < 0.034 for cx in (0.30, 0.70) for a in (0, math.pi / 2, math.pi, 3 * math.pi / 2))
    courses(4, lambda x, z: z > 0.30 and any(a(x, z) for a in arches) or eyes(x, z), 0.10)
    box(-1, 2, 0.2, HIGH, 0.17, 0.18, "shade", 0)
    for cx, half, spring in ((0.21, 0.095, 0.86), (0.5, 0.125, 0.92), (0.79, 0.095, 0.86)):
        pointed_rim(cx, half, spring, 0.022, -0.018, 0.04, "carved", 0.30)
    for cx in (0.21, 0.79):
        for i in range(5):
            ball((cx, 0.15, 0.40 + i * 0.12), (0.052, 0.04, 0.052), "carved")
            ring((cx, 0.12, 0.40 + i * 0.12), 0.052, 0.009, "carved")
    figure(0.5, 0.12, 0.34, 0.66)
    box(0.36, 0.64, 0.28, 0.34, -0.03, 0.17, "carved", 0.012)
    box(0.1, 0.9, 0.265, 0.30, -0.025, 0.1, "carved", 0.01)
    shafts()


def lying(x, y, z, long, name):
    """A knight or a queen at rest on a tomb, the head to the left."""
    before = set(bpy.context.scene.objects)
    box(0.0, 0.17, 0, 0.055, -0.09, 0.09, name, 0.02)
    ball((0.10, 0, 0.10), (0.062, 0.052, 0.055), name)
    ring((0.075, 0, 0.10), 0.05, 0.012, name, (0, math.pi / 2, 0))
    ball((0.30, 0, 0.07), (0.17, 0.105, 0.075), name)
    ball((0.55, 0, 0.06), (0.24, 0.095, 0.062), name)
    for i in range(5):
        rod((0.38, -0.07 + i * 0.035, 0.115), (0.90, -0.07 + i * 0.035, 0.06), 0.016, name, 10)
    for s in (-1, 1):
        rod((0.22, s * 0.10, 0.08), (0.34, s * 0.08, 0.12), 0.03, name, 12)
        rod((0.34, s * 0.08, 0.12), (0.26, s * 0.012, 0.18), 0.024, name, 12)
        ball((0.93, s * 0.035, 0.08), (0.03, 0.028, 0.06), name)
    o = joined(before)
    o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Scale(long, 4)
    return o


def shields(x0, x1, z, near, many):
    for i in range(many):
        x = x0 + (x1 - x0) * (i + 0.5) / many
        ring((x, near, z), 0.052, 0.009, "carved")
        box(x - 0.026, x + 0.026, z - 0.005, z + 0.034, near - 0.014, near + 0.01, ("terracotta", "slate", "gilt")[i % 3], 0.006)
        ball((x, near + 0.002, z - 0.008), (0.025, 0.014, 0.03), ("terracotta", "slate", "gilt")[i % 3])


def walltomb():
    """A tomb under an arch in the wall."""
    within = pointed(0.5, 0.40, 0.72)
    courses(6, lambda x, z: within(x, z) and z > 0.02, 0.09)
    box(-1.5, 2.5, 0, HIGH, 0.34, 0.35, "shade", 0)
    pointed_rim(0.5, 0.40, 0.72, 0.045, -0.03, 0.06, "carved")
    pointed_rim(0.5, 0.33, 0.74, 0.02, 0.06, 0.09, "carved", 0.5)
    box(0.10, 0.90, 0.0, 0.40, 0.01, 0.34, "marble", 0.01)
    box(0.09, 0.91, 0.40, 0.455, -0.02, 0.34, "carved", 0.012)
    box(0.09, 0.91, 0.0, 0.07, -0.015, 0.3, "carved", 0.012)
    shields(0.12, 0.88, 0.235, 0.008, 5)
    lying(0.13, 0.13, 0.455, 0.75, "marble")
    ring((0.5, 0.30, 1.0), 0.09, 0.016, "gilt")
    box(0.485, 0.515, 0.80, 1.20, 0.29, 0.32, "gilt", 0.004)
    shafts()


def oakdoor():
    """Two leaves of dark oak with long iron hinges that end in curls."""
    box(0, 1, 0, HIGH, 0.05, 0.08, "lead", 0)
    for i in range(6):
        x0 = 0.03 + i * 0.158
        box(x0, x0 + 0.15, 0.015, HIGH - 0.015, 0.016 + 0.004 * (i % 2), 0.07, "darkoak", 0.008)
    for x0, x1 in ((0, 0.035), (0.483, 0.517), (0.965, 1)):
        box(x0, x1, 0, HIGH, -0.004, 0.08, "darkoak", 0.008)
    for z in (0.28, 0.86, 1.42):
        for s in (-1, 1):
            foot = 0.5 + s * 0.47
            box(min(foot, foot - s * 0.33), max(foot, foot - s * 0.33), z - 0.018, z + 0.018, -0.004, 0.03, "iron", 0.004)
            for turn in (-1, 1):
                for cx, r in ((foot - s * 0.33, 0.05), (foot - s * 0.17, 0.038)):
                    ring((cx, 0.006, z + turn * (r + 0.012)), r, 0.0095, "iron")
                    ball((cx + s * r * 0.5, 0.004, z + turn * (r + 0.012)), 0.014, "iron")
    for s in (-1, 1):
        ring((0.5 + s * 0.075, -0.016, 0.70), 0.036, 0.009, "gilt")
        ball((0.5 + s * 0.075, -0.014, 0.74), 0.017, "gilt")


def screen():
    """A gilded screen of twisted bars with spear heads and curls."""
    for i in range(8):
        x = 0.0625 + i * 0.125
        rod((x, 0.02, 0), (x, 0.02, HIGH - 0.16), 0.014, "gilt", 12)
        ball((x, 0.02, HIGH - 0.13), (0.022, 0.012, 0.06), "gilt")
        ball((x, 0.02, HIGH - 0.17), (0.02, 0.02, 0.012), "gilt")
    for z in (0.06, 0.62, 1.12, HIGH - 0.24):
        box(0, 1, z - 0.018, z + 0.018, 0.004, 0.036, "iron", 0.004)
    for i in range(4):
        cx = 0.125 + i * 0.25
        for z in (0.87,):
            ring((cx, 0.02, z), 0.085, 0.011, "gilt")
            ring((cx, 0.02, z), 0.035, 0.009, "gilt")
            for a in range(4):
                ball((cx + 0.06 * math.cos(a * math.pi / 2), 0.02, z + 0.06 * math.sin(a * math.pi / 2)), 0.016, "gilt")
    for i in range(8):
        ring((0.0625 + i * 0.125, 0.02, 0.17), 0.045, 0.009, "gilt")
    box(0.40, 0.60, 0.54, 0.74, -0.02, 0.05, "iron", 0.012)
    ball((0.5, -0.024, 0.665), (0.02, 0.008, 0.02), "black")
    box(0.491, 0.509, 0.59, 0.66, -0.026, 0, "black", 0)


def pier():
    """Four shafts round a core, with a leafy head that spreads into the ribs of the vault."""
    lathe([(0, 0), (0.30, 0), (0.30, 0.09), (0.25, 0.12), (0.25, 0.15), (0.14, 0.19), (0.13, 0.22), (0.13, 1.16), (0.15, 1.18), (0.13, 1.20), (0.14, 1.24), (0.24, 1.36), (0.26, 1.37), (0.26, 1.42), (0.17, 1.43), (0.18, 1.50), (0.215, 1.60), (0.28, HIGH), (0, HIGH)], "carved")
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        lathe([(0.075, 0.10), (0.075, 0.17), (0.052, 0.20), (0.052, 1.17), (0.065, 1.185), (0.052, 1.20), (0.055, 1.24), (0.085, 1.36)], "ashlar", (0.13 * math.cos(a), 0.13 * math.sin(a), 0), 24)
    for i in range(12):
        a = 2 * math.pi * i / 12
        ball((0.185 * math.cos(a), 0.185 * math.sin(a), 1.31), (0.032, 0.032, 0.045), "carved")
        for (r, z), (q, y) in (((0.18, 1.43), (0.19, 1.50)), ((0.19, 1.50), (0.225, 1.60)), ((0.225, 1.60), (0.285, HIGH))):
            rod((r * math.cos(a), r * math.sin(a), z), (q * math.cos(a), q * math.sin(a), y), 0.016, "ashlar", 10)


def tomb():
    """A free-standing tomb with a sleeper on it, its long side to the viewer."""
    box(-0.48, 0.48, 0, 0.06, -0.26, 0.26, "ashlar2", 0.012)
    box(-0.43, 0.43, 0.06, 0.40, -0.21, 0.21, "marble", 0.008)
    box(-0.47, 0.47, 0.40, 0.46, -0.25, 0.25, "carved", 0.012)
    for side in (0, math.pi):
        before = set(bpy.context.scene.objects)
        shields(-0.42, 0.42, 0.23, -0.215, 5)
        joined(before).matrix_world = Matrix.Rotation(side, 4, "Z")
    for side in (math.pi / 2, -math.pi / 2):
        before = set(bpy.context.scene.objects)
        shields(-0.18, 0.18, 0.23, -0.435, 2)
        joined(before).matrix_world = Matrix.Rotation(side, 4, "Z")
    lying(-0.42, 0, 0.46, 0.86, "marble")


def angel():
    box(-0.20, 0.20, 0, 0.09, -0.20, 0.20, "ashlar2", 0.012)
    box(-0.16, 0.16, 0.09, 0.30, -0.16, 0.16, "carved", 0.01)
    box(-0.19, 0.19, 0.30, 0.35, -0.19, 0.19, "ashlar2", 0.012)
    figure(0, 0, 0.35, 1.05, "marble", True)
