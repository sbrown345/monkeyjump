"""The stairs of each floor: a flight that goes back two squares and up one, under a vault that climbs with it.

The wall they are in is the plane y = 0, from x = 0 to 1, and the player comes from below y = 0.
"""
import math
import random

import bpy
from mathutils import Vector

import cellars
import chapel
from parts import BONES, HIGH, ball, bone_skull, box, copies, pierced, place, rod, surround

STEPS, RUN, RISE, FIRST = 9, 0.2, 0.115, 0.10
TOP = STEPS * RISE
# The flight ends in a landing, with a way out at its back.
LANDING, BACK = FIRST + (STEPS - 1) * RUN, 2.72


def ground(y):
    """How high the stairs are at a depth."""
    return min(TOP, max(0, (math.floor((y - FIRST) / RUN) + 1) * RISE))


def treads(half, tread, riser, seed):
    luck = random.Random(seed)
    for i in range(STEPS):
        y, z = FIRST + i * RUN, i * RISE
        far = BACK if i == STEPS - 1 else y + RUN + 0.05
        box(0.5 - half, 0.5 + half, z - 0.02, z + RISE - 0.028, y + 0.018, far, riser, 0.004)
        # Two stones to a step, whose joint is never above the last one.
        cut = 0.5 + half * luck.uniform(-0.5, 0.5)
        for x0, x1 in ((0.5 - half, cut), (cut, 0.5 + half)):
            box(x0 + 0.002, x1 - 0.002, z + RISE - 0.030, z + RISE + luck.uniform(-0.003, 0.0), y, far, tread, 0.009)


def sides(half, spring, stones, seed, long, high, thick=0.1):
    """The walls beside the flight, in level courses."""
    luck = random.Random(seed)
    for s in (-1, 1):
        near = 0.5 + s * half
        for row in range(math.ceil((spring + TOP) / high)):
            y = 0.09 - (long / 2 if row % 2 else 0)
            while y < BACK:
                a, b = max(0.09, y), min(BACK, y + long)
                y += long
                if b - a < 0.02 or (row + 1) * high < ground(a) - high or row * high > spring + ground(b) + 0.12:
                    continue
                out = luck.uniform(0, thick * 0.12)
                box(min(near + s * out, near + s * thick), max(near + s * out, near + s * thick), row * high + 0.004, (row + 1) * high - 0.004, a + 0.004, b - 0.004, luck.choice(stones), 0.008)
        box(min(near + s * thick * 0.6, near + s * thick), max(near + s * thick * 0.6, near + s * thick), 0, spring + TOP + 0.1, 0.09, BACK, "mortar", 0)


def vault(half, spring, stones, stretch=None, thick=0.11, many=11, deep=0.27):
    """Arches side by side, each a little higher than the one before it. `stretch` makes them pointed."""
    j, y, rise = 0, 0.10, half * (math.sqrt(3) if stretch else 1)
    while y < BACK:
        z0 = spring + (ground(y + 0.05) if y < LANDING else TOP) * 0.98
        for i in range(many):
            if stretch:
                side = -1 if i < many / 2 else 1
                t = (i + 0.5) / many * 2
                t = t if side < 0 else 2 - t
                a = t * math.pi / 3
                r = 2 * half
                x, z = 0.5 + side * (r * math.cos(a) - half + thick / 2 * math.cos(a)), z0 + (r + thick / 2) * math.sin(a)
                turn, wide = (math.pi / 2 - a) * side, math.pi / 3 * (r + thick / 2) / many * 2 * 0.98
            else:
                a = math.pi * (i + 0.5) / many
                x, z = 0.5 + math.cos(a) * (half + thick / 2), z0 + math.sin(a) * (half + thick / 2)
                turn, wide = math.pi / 2 - a, math.pi * (half + thick / 2) / many * 0.97
            box(x - wide / 2, x + wide / 2, z - thick / 2, z + thick / 2, y + 0.003, min(BACK, y + deep) - 0.003, stones[(i + j) % len(stones)], 0.007, turn)
        j, y = j + 1, y + deep
    box(-0.2, 1.2, spring + TOP + rise + 0.2, spring + TOP + rise + 0.4, 0, BACK + 0.2, "black", 0)
    box(-0.2, 1.2, spring + rise + 0.2, 3, 0.09, 0.1, "black", 0)


def end(shape, name, half, high, wall):
    """The wall behind the landing, and the light outside it."""
    pierced(0.0, 1.0, TOP - 0.02, TOP + 1.3, BACK, BACK + 0.08, wall, lambda x, z: not shape(x, z), 0.01)
    box(-0.1, 1.1, TOP - 0.1, TOP + 1.4, BACK + 0.10, BACK + 0.11, name, 0)


def sun(at, to, size, power, colour):
    data = bpy.data.lights.new("sun", "AREA")
    data.energy, data.size, data.color = power, size, colour
    o = bpy.data.objects.new("sun", data)
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = False
    bpy.context.scene.collection.objects.link(o)


def ossuary(day):
    half, spring = 0.38, 0.74
    surround(half, spring, 9)
    treads(half, "pale", "stone", 2)
    sides(half, spring, ("stone", "damp", "stone", "pale"), 5, 0.36, 0.2)
    vault(half, spring, ("stone", "damp", "pale"))
    end(lambda x, z: abs(x - 0.5) < 0.24 and z < TOP + 0.62 + math.sqrt(max(0, 0.24 ** 2 - (x - 0.5) ** 2)) * (abs(x - 0.5) < 0.24), "day", 0.24, 0.62, "damp")
    luck = random.Random(3)
    # Skulls on ledges up both sides, and round the arch.
    heads = [place((0.5 + s * (half - 0.055), FIRST + RUN * (i + 0.55), ground(FIRST + RUN * (i + 0.5)) + 0.072), 0.15, -s * 0.9 + luck.uniform(-0.2, 0.2), 0, 0.05) for i in range(0, 8) for s in (-1, 1)]
    heads += [place((x, -0.005, z), 0.15, 0, luck.uniform(-0.1, 0.1)) for x, z in ((0.5, 1.21), (0.06, 0.93), (0.94, 0.93))]
    for i, b in enumerate(BONES):
        copies(bone_skull(b), heads[i::3])
    sun((0.5, 2.55, TOP + 0.95), (0.5, 0.6, 0.2), 0.45, 17, day)


def cellar(day):
    half, spring = 0.38, 0.72
    inside = lambda x, z: abs(x - 0.5) < half and (z < spring or math.hypot(x - 0.5, z - spring) < half)
    cellars.bricks(0, 1, 0, HIGH, 19, lambda x, z: inside(x, z) or z > spring and math.hypot(x - 0.5, z - spring) < half + 0.08)
    cellars.arch_of_brick(0.5, spring, half)
    for s in (-1, 1):
        box(0.5 + s * 0.43 - 0.045, 0.5 + s * 0.43 + 0.045, 0, 0.10, -0.03, 0.1, "cobble", 0.012)
    treads(half, "cobble", "brick", 4)
    for i in range(STEPS):
        box(0.5 - half, 0.5 + half, (i + 1) * RISE - 0.034, (i + 1) * RISE + 0.003, FIRST + i * RUN - 0.012, FIRST + i * RUN + 0.022, "newoak", 0.006)
    sides(half, spring, cellars.BRICKS, 5, 0.17, 0.0722, 0.08)
    vault(half, spring, ("brick", "brick2", "brick"), thick=0.09, many=15, deep=0.2)
    end(lambda x, z: abs(x - 0.5) < 0.26 and z < TOP + 0.80, "day", 0.26, 0.8, "whitewash")
    slope = RISE / RUN
    for a, b in ((0.18, 1.0), (1.0, 1.75)):
        rod((0.5 + half - 0.05, a, 0.42 + slope * a), (0.5 + half - 0.05, b, 0.42 + slope * b), 0.018, "newoak", 12)
    for y in (0.2, 0.7, 1.2, 1.7):
        rod((0.5 + half - 0.05, y, 0.42 + slope * y), (0.5 + half + 0.02, y, 0.38 + slope * y), 0.011, "iron", 8)
    cellars.upright(0.12, 0.30, (0.5 - half + 0.14, LANDING + 0.35, TOP))
    sun((0.5, 2.55, TOP + 0.95), (0.5, 0.6, 0.2), 0.45, 17, day)


def grand(day):
    half, spring = 0.36, 0.84
    inside = chapel.pointed(0.5, half, spring)
    chapel.courses(7, inside, 0.09)
    chapel.pointed_rim(0.5, half, spring, 0.05, -0.03, 0.05, "carved")
    chapel.shafts()
    ball((0.5, -0.02, 1.53), 0.045, "gilt")
    treads(half, "marble", "ashlar", 6)
    for i in range(STEPS):
        y, z = FIRST + i * RUN, i * RISE
        far = BACK if i == STEPS - 1 else y + RUN + 0.01
        box(0.5 - 0.20, 0.5 + 0.20, z + RISE - 0.004, z + RISE + 0.006, y - 0.007, far, "carpet", 0.004)
        box(0.5 - 0.20, 0.5 + 0.20, z, z + RISE, y - 0.007, y + 0.02, "carpet", 0.004)
        rod((0.5 - 0.21, y - 0.010, z + 0.008), (0.5 + 0.21, y - 0.010, z + 0.008), 0.007, "gilt", 8)
    sides(half, spring, ("ashlar", "ashlar2"), 5, 0.4, 0.28)
    vault(half, spring, ("ashlar", "carved"), stretch=True, many=12)
    out = chapel.pointed(0.5, 0.22, TOP + 0.62)
    end(out, "day", 0.22, 0.62, "ashlar")
    slope = RISE / RUN
    for s in (-1, 1):
        x = 0.5 + s * (half - 0.035)
        rod((x, 0.16, 0.40 + slope * 0.16), (x, 1.75, 0.40 + slope * 1.75), 0.014, "gilt", 12)
        ball((x, 0.16, 0.40 + slope * 0.16), 0.03, "gilt")
        for i in range(STEPS - 1):
            y = FIRST + (i + 0.5) * RUN
            rod((x, y, ground(y)), (x, y, 0.40 + slope * y), 0.008, "gilt", 8)
    sun((0.5, 2.55, TOP + 1.0), (0.5, 0.6, 0.2), 0.45, 6.5, day)


FLIGHTS = {"ossuary": ossuary, "cellars": cellar, "chapel": grand}
