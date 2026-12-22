"""Models the props and renders each from every spot on its orbit, with each light in a layer of its own.

blender -b --factory-startup --python demos/vitrine2/art/props.py -- views PROP
blender -b --factory-startup --python demos/vitrine2/art/props.py -- still PROP YAW PITCH FILE
blender -b --factory-startup --python demos/vitrine2/art/props.py -- save PROP
blender -b --factory-startup --python demos/vitrine2/art/props.py -- table
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.append(str(Path(__file__).resolve().parent))
import orbit as O

ARGS = sys.argv[sys.argv.index("--") + 1:]
rand = random.Random(7)
WIDE, DEEP, TALL, WALL = 1.5, 0.96, 0.62, 0.07
FLOOR = 0.03
OPEN = math.radians(68)


def material(name, colour, metal=0.0, rough=0.4, bump=0.0, scale=20.0, mottle=0.0, glow=0.0, clear=0.0, stretch=(1, 1, 1)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, link = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = clear
    if glow:
        b.inputs["Emission Color"].default_value = (*colour, 1)
        b.inputs["Emission Strength"].default_value = glow
    if bump or mottle:
        where = n.new("ShaderNodeTexCoord")
        move = n.new("ShaderNodeMapping")
        move.inputs["Scale"].default_value = stretch
        noise = n.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = scale
        noise.inputs["Detail"].default_value = 6
        link.new(where.outputs["Object"], move.inputs["Vector"])
        link.new(move.outputs["Vector"], noise.inputs["Vector"])
        if bump:
            up = n.new("ShaderNodeBump")
            up.inputs["Strength"].default_value = bump
            up.inputs["Distance"].default_value = 0.02
            link.new(noise.outputs["Fac"], up.inputs["Height"])
            link.new(up.outputs["Normal"], b.inputs["Normal"])
        if mottle:
            ramp = n.new("ShaderNodeValToRGB")
            ramp.color_ramp.elements[0].position = 0.35
            ramp.color_ramp.elements[1].position = 0.65
            ramp.color_ramp.elements[0].color = (*[c * (1 - mottle) for c in colour], 1)
            ramp.color_ramp.elements[1].color = (*[min(c * (1 + mottle), 1) for c in colour], 1)
            link.new(noise.outputs["Fac"], ramp.inputs["Fac"])
            link.new(ramp.outputs["Color"], b.inputs["Base Color"])
    return m


def finish(obj, mat, bevel=0.0, parent=None, smooth=True):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = "ANGLE"
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if parent:
        obj.parent = parent
    return obj


def box(size, at, mat, bevel=0.012, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, mat, bevel, parent, smooth=False)


def mesh(name, verts, faces, mat, parent=None, bevel=0.0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    o = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(o)
    return finish(o, mat, bevel, parent, smooth=False)


def ball(r, at, mat, parent=None, squash=1.0):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=at, segments=24, ring_count=12)
    bpy.context.object.scale.z = squash
    return finish(bpy.context.object, mat, parent=parent)


def ring(major, minor, at, mat, turn=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, location=at, rotation=turn, major_segments=96, minor_segments=16)
    return finish(bpy.context.object, mat, parent=parent)


def cylinder(r, tall, at, mat, bevel=0.01, turn=(0, 0, 0), parent=None, sides=128):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=tall, location=at, rotation=turn, vertices=sides)
    return finish(bpy.context.object, mat, bevel, parent, smooth=False)


def arch(x0, x1, r0, r1, a0, a1, mat, parent, steps=6):
    """A slab bent round the lid's axis, between two radii and two angles."""
    verts, faces = [], []
    for x in (x0, x1):
        for r in (r0, r1):
            for k in range(steps + 1):
                a = a0 + (a1 - a0) * k / steps
                verts.append((x, -r[0] * math.cos(a), r[1] * math.sin(a)))
    n = steps + 1
    for k in range(steps):
        faces += [(k, k + 1, 2 * n + k + 1, 2 * n + k), (n + k + 1, n + k, 3 * n + k, 3 * n + k + 1), (k + 1, k, n + k, n + k + 1), (2 * n + k, 2 * n + k + 1, 3 * n + k + 1, 3 * n + k)]
    faces += [(0, 2 * n, 3 * n, n), (k + 1, n + k + 1, 3 * n + k + 1, 2 * n + k + 1)]
    return mesh("arch", verts, faces, mat, parent, bevel=0.008)


def coin_mesh(mats):
    """One coin with a raised rim and a raised diamond, shared by every coin of a colour."""
    out = []
    for mat in mats:
        profile = [(0.0, 0.007), (0.026, 0.007), (0.036, 0.0055), (0.047, 0.0055), (0.05, 0.0095), (0.057, 0.0095), (0.06, 0.007), (0.06, -0.007), (0.057, -0.0095), (0.05, -0.0095), (0.047, -0.0055), (0.0, -0.0055)]
        n, verts, faces = 32, [], []
        for r, z in profile:
            verts += [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z) for k in range(n)]
        for j in range(len(profile) - 1):
            faces += [(j * n + k, (j + 1) * n + k, (j + 1) * n + (k + 1) % n, j * n + (k + 1) % n) for k in range(n)]
        data = bpy.data.meshes.new("coin")
        data.from_pydata(verts, [], faces)
        data.materials.append(mat)
        data.update()
        out.append(data)
    return out


def coin(data, at, turn, size=1.0):
    o = bpy.data.objects.new("coin", data)
    o.location, o.rotation_euler, o.scale = at, turn, (size, size, size)
    bpy.context.collection.objects.link(o)


def gem(r, at, mat, turn):
    """A brilliant cut: table, crown, girdle and point."""
    n = 8
    verts = [(0.55 * r * math.cos(math.tau * k / n), 0.55 * r * math.sin(math.tau * k / n), 0.38 * r) for k in range(n)]
    verts += [(r * math.cos(math.tau * (k + 0.5) / n), r * math.sin(math.tau * (k + 0.5) / n), 0) for k in range(n)]
    verts.append((0, 0, -0.8 * r))
    faces = [tuple(range(n))]
    for k in range(n):
        j = (k + 1) % n
        faces += [(k, n + k, j), (j, n + k, n + j), (n + k, 2 * n, n + j)]
    o = mesh("gem", verts, faces, mat)
    o.location, o.rotation_euler = at, turn


def heap(x, y):
    """How high the treasure stands inside the chest."""
    u, v = x / (WIDE / 2 - WALL), y / (DEEP / 2 - WALL)
    return FLOOR + TALL * 0.80 + 0.26 * max(0, 1 - u * u * 0.9) * max(0, 1 - v * v * 0.8) + 0.03 * math.sin(7 * x + 2) * math.cos(9 * y)


def materials():
    return {
        "wood": material("wood", (0.23, 0.085, 0.032), rough=0.42, bump=0.5, scale=7, mottle=0.55, clear=0.25, stretch=(1, 9, 9)),
        "ends": material("ends", (0.2, 0.075, 0.03), rough=0.45, bump=0.4, scale=7, mottle=0.5, clear=0.2, stretch=(1, 0.8, 9)),
        "dark": material("dark", (0.075, 0.03, 0.015), rough=0.6, bump=0.4, scale=8, mottle=0.4, stretch=(1, 9, 9)),
        "gold": material("gold", (1.0, 0.62, 0.17), metal=1, rough=0.2),
        "pale": material("pale", (1.0, 0.74, 0.34), metal=1, rough=0.26),
        "brass": material("brass", (0.83, 0.47, 0.15), metal=1, rough=0.3, bump=0.25, scale=30, mottle=0.2),
        "marble": material("marble", (0.05, 0.055, 0.075), rough=0.35, mottle=0.45, scale=6),
        "velvet": material("velvet", (0.16, 0.008, 0.02), rough=0.9, bump=0.2, scale=60),
        "ruby": material("ruby", (0.8, 0.01, 0.04), rough=0.06, clear=1, glow=0.35),
        "emerald": material("emerald", (0.01, 0.55, 0.16), rough=0.06, clear=1, glow=0.3),
        "sapphire": material("sapphire", (0.015, 0.12, 0.85), rough=0.06, clear=1, glow=0.4),
        "pearl": material("pearl", (0.86, 0.8, 0.74), rough=0.18, clear=1),
        "china": material("china", (0.8, 0.83, 0.86), rough=0.12, clear=1),
        "cobalt": material("cobalt", (0.012, 0.045, 0.34), rough=0.12, clear=1),
    }


def lathe(profile, mat, sides=128):
    """Turns a profile of radii and heights about the upright axis."""
    verts = [(r * math.cos(math.tau * k / sides), r * math.sin(math.tau * k / sides), z) for r, z in profile for k in range(sides)]
    faces = [(j * sides + k, j * sides + (k + 1) % sides, (j + 1) * sides + (k + 1) % sides, (j + 1) * sides + k) for j in range(len(profile) - 1) for k in range(sides)]
    o = mesh("lathe", verts, faces, mat)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def curve(points, steps=12):
    """A smooth line through these points."""
    out = []
    for i in range(len(points) - 1):
        p = [Vector((*points[max(0, min(len(points) - 1, i + k))], 0)) for k in (-1, 0, 1, 2)]
        for s in range(steps):
            t = s / steps
            v = 0.5 * (2 * p[1] + (p[2] - p[0]) * t + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t * t + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t ** 3)
            out.append((max(v.x, 0.001), v.y))
    return out + [points[-1]]


def crown(m):
    cushion = ball(0.36, (0, 0, 0.075), m["velvet"], squash=0.24)
    cushion.scale.x = cushion.scale.y = 1.0
    ring(0.355, 0.012, (0, 0, 0.075), m["gold"])
    n = 160
    points = 8
    verts, faces = [], []
    for r in (0.262, 0.248):
        for k in range(n):
            a = math.tau * k / n
            wave = abs(((k * points / n) % 1) * 2 - 1)
            for z in (0.15, 0.27 + 0.17 * wave ** 1.6):
                flare = r * (1 + 0.22 * (z - 0.15))
                verts.append((flare * math.cos(a), flare * math.sin(a), z))
    for k in range(n):
        j = (k + 1) % n
        faces += [(2 * k, 2 * j, 2 * j + 1, 2 * k + 1), (2 * n + 2 * j, 2 * n + 2 * k, 2 * n + 2 * k + 1, 2 * n + 2 * j + 1), (2 * k + 1, 2 * j + 1, 2 * n + 2 * j + 1, 2 * n + 2 * k + 1), (2 * j, 2 * k, 2 * n + 2 * k, 2 * n + 2 * j)]
    mesh("band", verts, faces, m["gold"], bevel=0.003)
    ring(0.262, 0.014, (0, 0, 0.158), m["pale"])
    ring(0.268, 0.009, (0, 0, 0.245), m["pale"])
    for k in range(points):
        a = math.tau * k / points
        ball(0.026, (0.278 * math.cos(a), 0.278 * math.sin(a), 0.455), m["pearl"])
        ball(0.028, (0.268 * math.cos(a), 0.268 * math.sin(a), 0.202), m[("ruby", "sapphire", "emerald", "sapphire")[k % 4]])
        a += math.pi / points
        for s in (-0.09, 0, 0.09):
            ball(0.011, (0.268 * math.cos(a + s), 0.268 * math.sin(a + s), 0.202), m["pearl"])


def goblet(m):
    lathe(curve([(0.001, 0.0), (0.2, 0.0), (0.205, 0.02), (0.12, 0.05), (0.04, 0.09), (0.03, 0.17), (0.06, 0.215), (0.03, 0.26), (0.05, 0.31), (0.16, 0.38), (0.21, 0.5), (0.215, 0.62), (0.225, 0.68), (0.213, 0.68), (0.2, 0.6), (0.19, 0.5), (0.13, 0.4), (0.001, 0.36)]), m["gold"])
    lathe([(0.001, 0.6), (0.2, 0.6)], material("wine", (0.12, 0.002, 0.01), rough=0.05, clear=1))
    for z, r in ((0.645, 0.221), (0.5, 0.212), (0.03, 0.196)):
        ring(r, 0.007, (0, 0, z), m["pale"])
    for k in range(6):
        a = math.tau * k / 6
        ball(0.03, (0.212 * math.cos(a), 0.212 * math.sin(a), 0.57), m[("ruby", "emerald", "sapphire")[k % 3]])
        ball(0.014, (0.062 * math.cos(a), 0.062 * math.sin(a), 0.215), m["ruby"])
        for z in (0.41, 0.44):
            ball(0.012, (0.18 * math.cos(a + 0.5), 0.18 * math.sin(a + 0.5), z), m["pale"])


def vase(m):
    shape = curve([(0.001, 0.0), (0.13, 0.0), (0.14, 0.03), (0.2, 0.15), (0.285, 0.36), (0.25, 0.54), (0.12, 0.66), (0.085, 0.73), (0.1, 0.8), (0.145, 0.84), (0.13, 0.84), (0.075, 0.74), (0.001, 0.7)])
    lathe(shape, m["china"], 192)

    def wide(z):
        return max(r for r, h in shape[:110] if abs(h - z) < 0.02)
    for z in (0.045, 0.1, 0.52, 0.6, 0.69, 0.79):
        ring(wide(z) - 0.002, 0.008, (0, 0, z), m["cobalt"])
    ring(0.139, 0.009, (0, 0, 0.84), m["gold"])
    ring(0.135, 0.01, (0, 0, 0.012), m["gold"])
    # Flowers of five petals round the belly, with a leaf between each two.
    for k in range(6):
        a = math.tau * k / 6
        for p in range(6):
            t = math.tau * p / 5
            u, v = (0, 0) if p == 5 else (0.05 * math.cos(t), 0.05 * math.sin(t))
            z = 0.33 + v
            r = wide(z)
            o = ball(0.03 if p < 5 else 0.018, (r * math.cos(a + u / r), r * math.sin(a + u / r), z), m["cobalt" if p < 5 else "gold"])
            o.scale = (0.25, 1, 1)
            o.rotation_euler.z = a + u / r
        for s, z in ((-1, 0.19), (1, 0.45)):
            b = a + math.pi / 6
            r = wide(z)
            o = ball(0.05, (r * math.cos(b), r * math.sin(b), z), m["cobalt"])
            o.scale = (0.15, 0.4, 1)
            o.rotation_euler = (0.5 * s, 0, b)


def coins(m):
    kinds = coin_mesh([m["gold"], m["gold"], m["pale"]])
    for x, y, many in ((-0.05, 0.08, 11), (0.12, 0.05, 7), (0.02, -0.09, 5), (-0.18, -0.02, 6), (0.2, -0.12, 3), (-0.1, 0.24, 4), (0.27, 0.12, 2)):
        for s in range(many):
            coin(rand.choice(kinds), (x + rand.gauss(0, 0.006), y + rand.gauss(0, 0.006), 0.011 + s * 0.0175), (rand.gauss(0, 0.03), rand.gauss(0, 0.03), rand.uniform(0, 6)), 1.2)
    for k in range(20):
        a, r = rand.uniform(0, math.tau), rand.uniform(0.24, 0.36)
        coin(rand.choice(kinds), (r * math.cos(a), r * math.sin(a), 0.011 + 0.004 * (k % 3)), (rand.gauss(0, 0.06), rand.gauss(0, 0.06), 0), 1.2)
    for x, y, r, mat in ((-0.16, -0.24, 0.075, "ruby"), (0.1, -0.28, 0.06, "sapphire"), (0.3, -0.02, 0.055, "emerald")):
        gem(r, (x, y, 0.02 + r * 0.6), m[mat], (0.75, 0.2, rand.uniform(0, 6)))


def table(m):
    cylinder(1.0, 0.05, (0, 0, -0.025), m["marble"], 0.0)
    ring(0.975, 0.012, (0, 0, 0), m["gold"])
    ring(0.86, 0.005, (0, 0, 0), m["gold"])
    for k in range(48):
        a = math.tau * k / 48
        ball(0.009, (0.917 * math.cos(a), 0.917 * math.sin(a), 0), m["gold"])


def chest(m):
    wood, dark, gold, pale, brass, velvet, ruby, emerald, sapphire, pearl = (m[k] for k in ("wood", "dark", "gold", "pale", "brass", "velvet", "ruby", "emerald", "sapphire", "pearl"))

    # The body: planks with gaps between them, over a dark inner box.
    planks = 4
    for k in range(planks):
        h = TALL / planks
        z = FLOOR + h * (k + 0.5)
        for side in (-1, 1):
            box((WIDE - 0.02, WALL, h - 0.008), (0, side * (DEEP - WALL) / 2, z), wood)
            o = box((DEEP - 0.02, WALL, h - 0.008), (side * (WIDE - WALL) / 2, 0, z), wood)
            o.rotation_euler.z = math.pi / 2
    box((WIDE - WALL, DEEP - WALL, 0.05), (0, 0, FLOOR + 0.03), dark)
    for x in (-1, 1):
        for y in (-1, 1):
            box((0.13, 0.13, TALL + 0.012), (x * (WIDE / 2 - 0.05), y * (DEEP / 2 - 0.05), FLOOR + TALL / 2), brass, 0.02)
            ball(0.07, (x * (WIDE / 2 - 0.05), y * (DEEP / 2 - 0.05), FLOOR + 0.02), gold, squash=0.6)
            for z in (0.12, 0.31, 0.5):
                ball(0.02, (x * (WIDE / 2 - 0.045), y * (DEEP / 2 + 0.014), FLOOR + z), gold)
                ball(0.02, (x * (WIDE / 2 + 0.014), y * (DEEP / 2 - 0.045), FLOOR + z), gold)
    for x in (-0.36, 0.36):
        for y in (-1, 1):
            box((0.1, 0.02, TALL), (x, y * (DEEP / 2 + 0.006), FLOOR + TALL / 2), brass, 0.006)
            for z in (0.08, 0.23, 0.39, 0.54):
                ball(0.018, (x, y * (DEEP / 2 + 0.018), FLOOR + z), gold)
    for y in (-1, 1):
        box((WIDE + 0.03, 0.03, 0.055), (0, y * DEEP / 2, FLOOR + TALL - 0.02), brass, 0.008)
        box((WIDE + 0.03, 0.03, 0.055), (0, y * DEEP / 2, FLOOR + 0.03), brass, 0.008)
    for x in (-1, 1):
        box((0.03, DEEP, 0.055), (x * WIDE / 2, 0, FLOOR + TALL - 0.02), brass, 0.008)
        box((0.03, DEEP, 0.055), (x * WIDE / 2, 0, FLOOR + 0.03), brass, 0.008)
        ring(0.1, 0.017, (x * (WIDE / 2 + 0.045), 0, FLOOR + 0.3), gold, (0, math.pi / 2 - x * 0.2, 0))
        cylinder(0.045, 0.05, (x * (WIDE / 2 + 0.02), 0, FLOOR + 0.4), brass, turn=(0, math.pi / 2, 0), sides=32)
    # The lock.
    box((0.24, 0.035, 0.25), (0, -DEEP / 2 - 0.02, FLOOR + 0.42), brass, 0.02)
    ring(0.062, 0.012, (0, -DEEP / 2 - 0.04, FLOOR + 0.45), gold, (math.pi / 2, 0, 0))
    cylinder(0.026, 0.02, (0, -DEEP / 2 - 0.04, FLOOR + 0.45), dark, 0, (math.pi / 2, 0, 0), sides=24)
    box((0.02, 0.02, 0.07), (0, -DEEP / 2 - 0.04, FLOOR + 0.4), dark, 0)

    # The lid turns about the back edge. Its own origin is the axis of its barrel.
    lid = bpy.data.objects.new("lid", None)
    bpy.context.collection.objects.link(lid)
    hinge = Vector((0, DEEP / 2, FLOOR + TALL + 0.01))
    lid.matrix_world = Matrix.Translation(hinge) @ Matrix.Rotation(-OPEN, 4, "X") @ Matrix.Translation((0, -DEEP / 2, 0))
    outer, inner = (DEEP / 2, 0.36), (DEEP / 2 - WALL, 0.36 - WALL)
    staves = 7
    for k in range(staves):
        a0, a1 = math.pi * k / staves + 0.008, math.pi * (k + 1) / staves - 0.008
        arch(-WIDE / 2 + 0.02, WIDE / 2 - 0.02, inner, outer, a0, a1, wood, lid)
    lining = (inner[0] - 0.006, inner[1] - 0.006)
    arch(-WIDE / 2 + 0.05, WIDE / 2 - 0.05, (lining[0] - 0.012, lining[1] - 0.012), lining, 0.02, math.pi - 0.02, velvet, lid, 32)
    for x in (-1, 1):
        n = 40
        rim = [(-(DEEP / 2 - 0.01) * math.cos(math.pi * k / n), 0.35 * math.sin(math.pi * k / n)) for k in range(n + 1)]
        verts = [(x * (WIDE / 2 - s), y, z) for s in (0.0, 0.05) for y, z in rim]
        faces = [tuple(range(n + 1)), tuple(range(2 * n + 1, n, -1))] + [(k, k + 1, n + 2 + k, n + 1 + k) for k in range(n)] + [(0, n + 1, 2 * n + 1, n)]
        mesh("cap", verts, faces, m["ends"], lid)
    band = (outer[0] + 0.014, outer[1] + 0.014)
    for x, w in ((-WIDE / 2 + 0.045, 0.1), (-0.36, 0.1), (0.36, 0.1), (WIDE / 2 - 0.045, 0.1)):
        arch(x - w / 2, x + w / 2, (outer[0] - 0.02, outer[1] - 0.02), band, 0, math.pi, brass, lid, 40)
        for k in range(1, 10):
            a = math.pi * k / 10
            ball(0.018, (x, -band[0] * math.cos(a), band[1] * math.sin(a)), gold, lid)
    for y in (-1, 1):
        box((WIDE + 0.03, 0.04, 0.05), (0, y * (DEEP / 2 - 0.004), 0.02), brass, 0.008, lid)
    box((0.16, 0.03, 0.16), (0, -DEEP / 2 - 0.02, -0.03), brass, 0.015, lid)

    # The treasure: a full bed of coins, then a loose heap.
    coins = coin_mesh([gold, gold, pale])
    bed = []
    n = 30
    for j in range(n + 1):
        for i in range(n + 1):
            x, y = (i / n - 0.5) * (WIDE - 2 * WALL), (j / n - 0.5) * (DEEP - 2 * WALL)
            bed.append((x, y, heap(x, y) - 0.04))
    mesh("bed", bed, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)], gold)
    for k in range(1500):
        x, y = rand.uniform(-1, 1) * (WIDE / 2 - WALL - 0.05), rand.uniform(-1, 1) * (DEEP / 2 - WALL - 0.05)
        slope = ((heap(x, y + 0.02) - heap(x, y - 0.02)) / 0.04, -(heap(x + 0.02, y) - heap(x - 0.02, y)) / 0.04)
        coin(rand.choice(coins), (x, y, heap(x, y) + rand.uniform(-0.035, 0.012)), (slope[0] + rand.gauss(0, 0.33), slope[1] + rand.gauss(0, 0.33), rand.uniform(0, 6)))
    for x, y, r, mat in ((-0.3, -0.18, 0.1, ruby), (0.13, -0.24, 0.085, emerald), (0.42, -0.08, 0.1, sapphire), (-0.05, 0.05, 0.08, sapphire), (-0.5, 0.05, 0.075, emerald), (0.27, 0.12, 0.08, ruby)):
        gem(r, (x, y, heap(x, y) + r * 0.55), mat, (rand.gauss(0.5, 0.3), rand.gauss(0, 0.4), rand.uniform(0, 6)))
    # Pearls hang over the front edge.
    for k in range(34):
        t = k / 33
        x = -0.62 + 0.62 * t
        if t < 0.72:
            y = -DEEP / 2 - 0.045
            z = FLOOR + TALL + 0.02 - 0.34 * math.sin(math.pi * t / 0.72)
        else:
            y = -DEEP / 2 - 0.045 + (t - 0.72) * 1.1
            z = max(FLOOR + TALL + 0.035, heap(x, y) + 0.02)
        ball(0.021, (x, y, z), pearl)


def build(prop):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    globals()[prop](materials())


def light_up(height):
    """One soft lamp in each of 16 directions, and one layer for everything that never changes."""
    scene, layer = bpy.context.scene, bpy.context.view_layer
    world = scene.world or bpy.data.worlds.new("world")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.35, 0.5, 1.0, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.10
    layer.lightgroups.add(name="still")
    world.cycles_visibility.camera = False
    world.lightgroup = "still"
    for o in scene.objects:
        if o.type == "MESH":
            o.lightgroup = "still"
    for k in range(O.LIGHTS):
        a = math.tau * k / O.LIGHTS
        e = math.radians(48)
        d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        data = bpy.data.lights.new(f"lamp{k}", "AREA")
        data.shape, data.size, data.energy = "DISK", 1.3, 420
        o = bpy.data.objects.new(f"lamp{k}", data)
        o.location = Vector((0, 0, height)) + d * 4.2
        o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
        o.visible_camera = False
        bpy.context.collection.objects.link(o)
        layer.lightgroups.add(name=f"lamp{k:02d}")
        o.lightgroup = f"lamp{k:02d}"


def camera(size, samples, half):
    scene = bpy.context.scene
    data = bpy.data.cameras.new("camera")
    data.sensor_width = 36
    data.lens = 36 * O.DISTANCE / (2 * half)
    cam = bpy.data.objects.new("camera", data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    bpy.ops.preferences.addon_enable(module="cycles")
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for device in prefs.devices:
        device.use = device.type == "OPTIX"
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 6
    scene.cycles.sample_clamp_indirect = 4
    scene.render.use_persistent_data = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    return cam


def aim(cam, yaw, pitch, height):
    eye, right, up = (Vector(v) for v in O.basis(yaw, pitch))
    m = Matrix((right, up, eye)).transposed().to_4x4()
    m.translation = Vector((0, 0, height)) + eye * O.DISTANCE
    cam.matrix_world = m


task, prop = ARGS[0], "table" if ARGS[0] == "table" else ARGS[1]
height, half, side, _ = O.PROPS.get(prop, (0.0, 1.0, 256, 0))
build(prop)
light_up(height)
scene = bpy.context.scene
scene.render.film_transparent = True
(O.OUT / "raw").mkdir(parents=True, exist_ok=True)
if task == "save":
    bpy.ops.wm.save_as_mainfile(filepath=str(O.OUT / f"{prop}.blend"))
elif task == "table":
    cam = camera(side, 256, half)
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 2 * half
    for k in range(O.LIGHTS):
        bpy.data.objects[f"lamp{k}"].data.energy /= 6
    aim(cam, 0, math.pi / 2, 0)
    scene.render.filepath = str(O.OUT / "table.png")
    bpy.ops.render.render(write_still=True)
elif task == "still":
    cam = camera(400, 128, half)
    scene.cycles.use_denoising = True
    for k in range(O.LIGHTS):
        bpy.data.objects[f"lamp{k}"].hide_render = k != 14
    aim(cam, math.radians(float(ARGS[2])), math.radians(float(ARGS[3])), height)
    scene.render.filepath = ARGS[4]
    bpy.ops.render.render(write_still=True)
else:
    cam = camera(side, 768, half)
    bpy.context.view_layer.use_pass_position = True
    s = scene.render.image_settings
    s.media_type = "MULTI_LAYER_IMAGE"
    s.file_format = "OPEN_EXR_MULTILAYER"
    s.color_depth = "16"
    s.exr_codec = "ZIP"
    for row, k in O.VIEWS:
        path = O.OUT / "raw" / f"{O.name(prop, row, k)}.exr"
        if path.exists():
            continue
        aim(cam, math.tau * k / O.YAWS, math.radians(O.PITCHES[row]), height)
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)
