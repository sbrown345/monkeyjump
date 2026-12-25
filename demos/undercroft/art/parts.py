"""What every model is made with, and the Ossuary. art/render.py photographs it."""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plan as K

OVER = 5
# How high the walls of the Ossuary and the Cellars are.
HIGH = 1.3
MATERIALS = {}


def material(name, colour, rough=0.6, metal=0.0, glow=0.0, noise=0.45, bump=0.5, scale=9):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    colour = tuple(c ** 2.2 for c in colour) + (1,)
    b.inputs["Base Color"].default_value = colour
    if glow:
        b.inputs["Emission Color"].default_value = colour
        b.inputs["Emission Strength"].default_value = glow
    else:
        c, t = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = scale
        t.inputs["Detail"].default_value = 8
        r, mix, raised = n.new("ShaderNodeMapRange"), n.new("ShaderNodeMix"), n.new("ShaderNodeBump")
        r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = 0.32, 0.68
        r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = 1 - noise, 1 + noise * 0.4
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs["Factor"].default_value = 1
        raised.inputs["Strength"].default_value = bump
        raised.inputs["Distance"].default_value = 0.05
        l.new(c.outputs["Object"], t.inputs["Vector"])
        l.new(t.outputs["Fac"], r.inputs["Value"])
        mix.inputs["A"].default_value = colour
        l.new(r.outputs["Result"], mix.inputs["B"])
        l.new(mix.outputs["Result"], b.inputs["Base Color"])
        l.new(t.outputs["Fac"], raised.inputs["Height"])
        l.new(raised.outputs["Normal"], b.inputs["Normal"])
    MATERIALS[name] = m


def finish(obj, name, bevel=0.0):
    obj.data.materials.append(MATERIALS[name])
    if bevel:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width, mod.segments = bevel, 3
    return obj


def box(x0, x1, z0, z1, near, far, name, bevel=0.012, turn=0.0):
    """A block between two depths behind the wall's plane."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (near + far) / 2, (z0 + z1) / 2))
    o = bpy.context.object
    o.scale = (x1 - x0, far - near, z1 - z0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler.y = turn
    return finish(o, name, bevel)


def rod(at, to, radius, name, vertices=20):
    at, to = Vector(at), Vector(to)
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=(to - at).length, location=(at + to) / 2, vertices=vertices)
    o = bpy.context.object
    o.rotation_euler = (to - at).to_track_quat("Z", "Y").to_euler()
    bpy.ops.object.shade_smooth()
    return finish(o, name)


def ball(at, size, name):
    size = (size,) * 3 if isinstance(size, (int, float)) else size
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=at, segments=32, ring_count=20)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.shade_smooth()
    return finish(o, name)


def lathe(profile, name, at=(0, 0, 0), steps=40):
    """Turns a list of radius and height round the upright."""
    points = [(r * math.cos(2 * math.pi * k / steps) + at[0], r * math.sin(2 * math.pi * k / steps) + at[1], z + at[2]) for r, z in profile for k in range(steps)]
    sides = [(i * steps + k, i * steps + (k + 1) % steps, (i + 1) * steps + (k + 1) % steps, (i + 1) * steps + k) for i in range(len(profile) - 1) for k in range(steps)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], sides)
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    for face in mesh.polygons:
        face.use_smooth = True
    return finish(o, name)


def ring(at, radius, thick, name, turn=(math.pi / 2, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(location=at, rotation=turn, major_radius=radius, minor_radius=thick)
    bpy.ops.object.shade_smooth()
    return finish(bpy.context.object, name)


def pierced(x0, x1, z0, z1, near, far, name, solid, step=0.005, rough=None):
    """A slab of stone with everything cut out that `solid` says no to."""
    wide, tall = round((x1 - x0) / step), round((z1 - z0) / step)
    points, sides, number = [], [], {}
    def corner(i, k):
        if (i, k) not in number:
            number[i, k] = len(points)
            x, z = x0 + i * step, z0 + k * step
            points.append((x, near + (rough(x, z) if rough else 0), z))
        return number[i, k]
    for i in range(wide):
        for k in range(tall):
            if solid(x0 + (i + 0.5) * step, z0 + (k + 0.5) * step):
                sides.append((corner(i, k), corner(i + 1, k), corner(i + 1, k + 1), corner(i, k + 1)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], sides)
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    smooth = o.modifiers.new("smooth", "SMOOTH")
    smooth.iterations, smooth.factor = 4, 0.5
    thick = o.modifiers.new("thick", "SOLIDIFY")
    thick.thickness, thick.offset = far - near, -1
    return finish(o, name)


def joined(before):
    """Everything made since `before` as one object."""
    new = [o for o in bpy.context.scene.objects if o not in before and o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in new:
        o.select_set(True)
    bpy.context.view_layer.objects.active = new[0]
    bpy.ops.object.convert(target="MESH")
    if len(new) > 1:
        bpy.ops.object.join()
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


def copies(o, places):
    """More of one object. The first place moves the object itself."""
    out = []
    if not places:
        bpy.data.objects.remove(o)
    for i, place in enumerate(places):
        c = o if i == 0 else o.copy()
        if i:
            bpy.context.scene.collection.objects.link(c)
        c.matrix_world = place
        out.append(c)
    return out


def courses(x0, x1, z0, z1, seed, hole=None):
    """Rows of blocks. The rows on one wall meet those on the next, as each row begins and ends in a joint."""
    luck = random.Random(seed)
    box(x0, x1, z0, z1, 0.09, 0.12, "mortar", 0)
    heights = [0.0, 0.24, 0.46, 0.72, 0.92, 1.14, 1.3]
    for i, (a, b) in enumerate(zip(heights, heights[1:])):
        cuts = [0.0] + [[0.36, 0.7], [0.52], [0.28, 0.64], [0.45, 0.8], [0.33, 0.6], [0.5]][i] + [1.0]
        for c, d in zip(cuts, cuts[1:]):
            if hole and hole((c + d) / 2, (a + b) / 2):
                continue
            deep = luck.uniform(0, 0.045)
            box(c + 0.007, d - 0.007, a + 0.007, b - 0.007, deep, 0.1, luck.choice(["stone", "stone", "pale", "damp"]), 0.02, luck.uniform(-0.012, 0.012))


def stone():
    courses(0, 1, 0, HIGH, 3)


def voussoirs(cx, spring, r, thick, name, many=9, near=-0.0):
    for i in range(many):
        a = math.pi * (i + 0.5) / many
        x, z = cx + math.cos(a) * (r + thick / 2), spring + math.sin(a) * (r + thick / 2)
        w = math.pi * (r + thick / 2) / many * 0.94
        box(x - w / 2, x + w / 2, z - thick / 2, z + thick / 2, near, 0.12, name, 0.012, math.pi / 2 - a)


def surround(half, spring, seed):
    """A wall with a round-headed hole in it, `half` to each side."""
    luck = random.Random(seed)
    for side in (0, 1):
        for i in range(5):
            a, b = spring * i / 5, spring * (i + 1) / 5
            x0, x1 = (0, 0.5 - half) if side == 0 else (0.5 + half, 1)
            box(x0 + 0.006, x1 - 0.006, a + 0.007, b - 0.007, luck.uniform(0, 0.015), 0.12, luck.choice(["stone", "pale", "damp"]), 0.018)
    for i, (x0, x1) in enumerate(((0, 0.3), (0.3, 0.7), (0.7, 1))):
        box(x0 + 0.006, x1 - 0.006, 1.12, HIGH - 0.007, 0.012, 0.12, ("stone", "damp", "stone")[i], 0.018)
    for x0, x1 in ((0, 0.16), (0.84, 1)):
        box(x0 + 0.006, x1 - 0.006, spring + 0.007, 1.113, 0.02, 0.12, "stone", 0.018)
    voussoirs(0.5, spring, half, 0.13, "pale")


def arch():
    surround(0.33, 0.68, 5)
    box(0.1, 0.9, 0, 1.15, 0.13, 0.15, "damp", 0)
    luck = random.Random(8)
    for row in range(5):
        for i in range(3):
            x0 = 0.17 + i * 0.23 + (row % 2) * 0.05
            box(x0, x0 + 0.215, row * 0.21 + 0.01, row * 0.21 + 0.2, 0.1 + luck.uniform(0, 0.02), 0.14, luck.choice(["damp", "stone"]), 0.012)
    for i in range(7):
        x = 0.2 + i * 0.09
        rod((x, 0.1, 0.62 - (i * 5 % 7) * 0.05), (x + 0.02, 0.1, 1.0), 0.008, "moss", 6)


def skull(x, z, size, deep, tilt):
    ball((x, deep, z), (size, size * 0.6, size * 0.95), "bone")
    ball((x + tilt * size, deep - 0.02, z - size * 0.75), (size * 0.62, size * 0.45, size * 0.5), "bone")
    for s in (-1, 1):
        ball((x + s * size * 0.4 + tilt * size, deep - size * 0.55, z - size * 0.12), (size * 0.27, size * 0.14, size * 0.28), "black")
    ball((x + tilt * size, deep - size * 0.55, z - size * 0.45), (size * 0.1, size * 0.08, size * 0.16), "black")


def niche():
    courses(0, 1, 0, HIGH, 12, lambda x, z: 0.05 < x < 0.95 and 0.3 < z < 1.1)
    for z0, z1 in ((0.24, 0.3), (0.66, 0.71), (1.03, 1.12)):
        box(0.1, 0.9, z0, z1, -0.012, 0.12, "pale", 0.012)
    for x0, x1 in ((0.0, 0.12), (0.88, 1.0)):
        box(x0, x1, 0.24, 1.12, 0.0, 0.12, "stone", 0.014)
    box(0.1, 0.9, 0.25, 1.1, 0.15, 0.16, "black", 0)
    for x, z, tilt in ((0.25, 0.82, 0.1), (0.5, 0.83, -0.15), (0.75, 0.81, 0.2)):
        skull(x, z, 0.1, 0.09, tilt)
    skull(0.7, 0.42, 0.1, 0.09, -0.25)
    for i in range(5):
        z = 0.33 + i * 0.045
        rod((0.17, 0.09, z), (0.54, 0.08, z + 0.02 * (-1) ** i), 0.018, "bone", 10)
        for x in (0.17, 0.54):
            ball((x, 0.085, z + (0.01 if x > 0.3 else 0)), 0.027, "bone")


def bone_skull(name="bone"):
    """A skull at the origin that looks towards the viewer, one unit from chin to crown."""
    before = set(bpy.context.scene.objects)
    ball((0, 0.08, 0.16), (0.40, 0.46, 0.38), name)
    ball((0, -0.16, -0.10), (0.30, 0.22, 0.24), name)
    for s in (-1, 1):
        ball((s * 0.27, -0.14, -0.08), (0.10, 0.16, 0.08), name)
        ball((s * 0.15, -0.33, 0.03), (0.115, 0.09, 0.11), "black")
        rod((s * 0.24, -0.30, 0.15), (s * 0.05, -0.36, 0.12), 0.04, name, 10)
    ball((0, -0.37, -0.13), (0.045, 0.05, 0.08), "black")
    box(-0.17, 0.17, -0.38, -0.22, -0.32, 0.0, name, 0.05)
    for i in range(6):
        box(-0.15 + i * 0.05, -0.108 + i * 0.05, -0.36, -0.26, -0.34, -0.3, "tooth", 0.008)
    return joined(before)


def knuckle(name="bone"):
    """The end of a thigh bone that points at the viewer, one unit wide."""
    before = set(bpy.context.scene.objects)
    for s in (-1, 1):
        ball((s * 0.22, 0, 0.04 * s), (0.30, 0.30, 0.36), name)
    ball((0, 0.3, 0), (0.33, 0.6, 0.33), name)
    return joined(before)


def place(at, size, turn=0.0, tilt=0.0, nod=0.0):
    return Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(nod, 4, "X") @ Matrix.Rotation(tilt, 4, "Y") @ Matrix.Scale(size, 4)


BONES = ("bone", "oldbone", "dustbone")


def skulls():
    """Skulls and the ends of thigh bones, stacked like the walls under Paris."""
    luck = random.Random(21)
    box(0, 1, 0, HIGH, 0.1, 0.14, "black", 0)
    heads, ends = {b: [] for b in BONES}, {b: [] for b in BONES}
    for bottom, top in ((0, 0.27), (0.47, 0.72), (0.92, 1.08)):
        rows = round((top - bottom) / 0.053)
        for row in range(rows):
            for i in range(14):
                x = (i + 0.25 + 0.5 * (row % 2)) / 14
                ends[luck.choice(BONES)].append(place((x + luck.uniform(-0.005, 0.005), luck.uniform(0.03, 0.055), bottom + (row + 0.5) * (top - bottom) / rows), 0.074, 0, luck.uniform(-1.5, 1.5)))
    for z, shift in ((0.37, 0), (0.82, 0.5), (1.18, 0)):
        for i in range(5):
            x = (i + 0.5 + shift * 0.4) / 5
            if x < 0.97:
                heads[luck.choice(BONES)].append(place((x, 0.03 + luck.uniform(0, 0.02), z), 0.212, luck.uniform(-0.3, 0.3), luck.uniform(-0.12, 0.12), luck.uniform(-0.12, 0.1)))
    for b in BONES:
        copies(bone_skull(b), heads[b])
        copies(knuckle(b), ends[b])


def shrouded(z, seed):
    """One of the dead on a shelf, wrapped, with a bare skull and a hand that has slipped out."""
    luck = random.Random(seed)
    lie = [(0.33, 0.075, 0.085), (0.42, 0.09, 0.10), (0.52, 0.085, 0.085), (0.62, 0.075, 0.075), (0.72, 0.06, 0.065), (0.80, 0.05, 0.055), (0.87, 0.045, 0.075)]
    for x, deep, up in lie:
        ball((x, 0.12, z + up * 0.8), (0.085, deep, up), "shroud")
    for i in range(7):
        x = 0.36 + i * 0.075
        ring((x, 0.12, z + 0.055), 0.082 - i * 0.006, 0.006, "rope", (luck.uniform(-0.15, 0.15), math.pi / 2, 0))
    copies(bone_skull("bone"), [place((0.19, 0.09, z + 0.075), 0.17, 0.35, -1.1)])
    rod((0.40, 0.045, z + 0.09), (0.44, 0.0, z - 0.02), 0.011, "bone", 8)
    for i in range(4):
        rod((0.43 + i * 0.012, -0.002, z - 0.02), (0.425 + i * 0.016, -0.012, z - 0.085), 0.0055, "bone", 6)


def loculus():
    """Two shelves cut in the rock, each with one of the dead."""
    courses(0, 1, 0, HIGH, 12, lambda x, z: 0.18 < z < 1.12)
    box(0, 1, 0.1, 1.2, 0.24, 0.26, "black", 0)
    for x0, x1 in ((0, 0.055), (0.945, 1)):
        box(x0, x1, 0.2, 1.16, 0.0, 0.25, "stone", 0.014)
    for z0, z1 in ((0.17, 0.25), (0.62, 0.70), (1.07, 1.17)):
        box(0.0, 1.0, z0, z1, -0.02, 0.25, "pale", 0.014)
    shrouded(0.25, 1)
    shrouded(0.70, 2)


def bonepillar():
    """A post of the Ossuary's own dead, from the floor to the ceiling, about the origin."""
    luck = random.Random(6)
    lathe([(0.0, 0), (0.30, 0), (0.30, 0.07), (0.25, 0.09), (0.19, 0.10), (0.19, 1.16), (0.26, 1.18), (0.30, 1.22), (0.30, HIGH), (0, HIGH)], "damp")
    heads, ends = {b: [] for b in BONES}, {b: [] for b in BONES}
    for z in (0.20, 0.64, 1.08):
        for i in range(8):
            a = 2 * math.pi * (i + (0.5 if z == 0.64 else 0)) / 8
            heads[luck.choice(BONES)].append(place((0.19 * math.sin(a), -0.19 * math.cos(a), z), 0.185, a, 0, luck.uniform(-0.1, 0.1)))
    for z in (0.33, 0.77):
        for row in range(4):
            for i in range(20):
                a = 2 * math.pi * (i + 0.5 * (row % 2)) / 20
                ends[luck.choice(BONES)].append(place((0.215 * math.sin(a), -0.215 * math.cos(a), z + row * 0.056), 0.074, a, luck.uniform(-1.5, 1.5)))
    for b in BONES:
        copies(bone_skull(b), heads[b])
        copies(knuckle(b), ends[b])


def heap():
    luck = random.Random(9)
    heads = {b: [] for b in BONES}
    for row, (many, r, z) in enumerate(((13, 0.34, 0.08), (9, 0.25, 0.20), (6, 0.15, 0.31), (2, 0.05, 0.42))):
        for i in range(many):
            a = 2 * math.pi * (i + 0.5 * (row % 2)) / many
            heads[luck.choice(BONES)].append(place((r * math.sin(a), -r * math.cos(a), z + luck.uniform(-0.015, 0.015)), 0.19, a + luck.uniform(-0.6, 0.6), luck.uniform(-0.5, 0.5), luck.uniform(-0.3, 0.3)))
    for b in BONES:
        copies(bone_skull(b), heads[b])
    for i in range(9):
        a = 2 * math.pi * i / 9 + 0.2
        x, y = 0.40 * math.cos(a), 0.40 * math.sin(a)
        rod((x, y, 0.03), (x + 0.22 * math.cos(a + 1.2), y + 0.22 * math.sin(a + 1.2), 0.04), 0.017, "bone", 8)


def door():
    box(0, 1, 0, HIGH, 0.06, 0.1, "black", 0)
    luck = random.Random(4)
    for i in range(6):
        box(0.03 + i * 0.157, 0.03 + (i + 1) * 0.157 - 0.008, 0.02, HIGH - 0.02, luck.uniform(0.012, 0.03), 0.08, luck.choice(["wood", "oldwood"]), 0.01)
    for z in (0.2, 0.66, 1.08):
        box(0.0, 0.94, z, z + 0.085, 0.0, 0.05, "iron", 0.008)
        for i in range(6):
            ball((0.11 + i * 0.157, -0.002, z + 0.042), 0.018, "iron")
    box(0, 0.035, 0, HIGH, 0.0, 0.1, "iron", 0.006)
    box(0.965, 1, 0, HIGH, 0.0, 0.1, "iron", 0.006)
    bpy.ops.mesh.primitive_torus_add(location=(0.83, -0.01, 0.55), rotation=(math.pi / 2, 0, 0), major_radius=0.055, minor_radius=0.013)
    finish(bpy.context.object, "brass")
    ball((0.83, -0.01, 0.61), 0.025, "brass")


def stage(ambient=0.035):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    material("stone", (0.60, 0.56, 0.50), 0.34, noise=0.65, bump=1.0, scale=7)
    material("pale", (0.74, 0.69, 0.61), 0.4, noise=0.6, bump=1.0, scale=8)
    material("damp", (0.46, 0.46, 0.42), 0.18, noise=0.7, bump=1.0, scale=7)
    material("mortar", (0.24, 0.23, 0.22), 0.8)
    material("moss", (0.30, 0.38, 0.22), 0.8)
    material("bone", (0.86, 0.80, 0.66), 0.55, noise=0.3, bump=0.2, scale=14)
    material("black", (0.03, 0.03, 0.035), 0.9, noise=0.1, bump=0)
    material("oldbone", (0.68, 0.60, 0.46), 0.6, noise=0.4, bump=0.3, scale=14)
    material("dustbone", (0.76, 0.73, 0.66), 0.75, noise=0.35, bump=0.2, scale=12)
    material("tooth", (0.80, 0.74, 0.58), 0.4, noise=0.2, bump=0)
    material("rope", (0.45, 0.37, 0.26), 0.9, noise=0.4)
    material("wood", (0.52, 0.36, 0.23), 0.6, noise=0.6, scale=12)
    material("oldwood", (0.42, 0.30, 0.20), 0.6, noise=0.6, scale=12)
    material("iron", (0.40, 0.38, 0.38), 0.35, 0.55, noise=0.5)
    material("brass", (0.85, 0.65, 0.32), 0.35, 0.5)
    material("sky", (0.75, 0.86, 1.0), glow=1.3)
    material("robe", (0.36, 0.32, 0.33), 0.9, noise=0.6, scale=5)
    material("shroud", (0.70, 0.65, 0.56), 0.9, noise=0.5, scale=6)
    material("skin", (0.74, 0.69, 0.62), 0.5, noise=0.4, scale=7)
    material("paper", (0.92, 0.86, 0.70), 0.8, noise=0.2)
    material("flask", (0.85, 0.52, 0.18), 0.2, noise=0.2)
    material("coldglass", (0.20, 0.23, 0.27), 0.15, noise=0.1, bump=0)
    material("wax", (0.93, 0.88, 0.74), 0.4, noise=0.1)
    material("flame", (1.0, 0.72, 0.28), glow=2.2)
    material("core", (1.0, 0.95, 0.75), glow=2.2)
    scene = bpy.context.scene
    world = bpy.data.worlds.new("w")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.85, 0.9, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = ambient
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    return scene, cam


def lamp(scene, at, power):
    """A lamp as bright far off as near by. art/bake.py adds the falloff."""
    data = bpy.data.lights.new("lamp", "POINT")
    data.shadow_soft_size = 0.06
    data.energy = 1
    data.use_nodes = True
    n, l = data.node_tree.nodes, data.node_tree.links
    fall = n.new("ShaderNodeLightFalloff")
    fall.inputs["Strength"].default_value = power
    l.new(fall.outputs["Constant"], n["Emission"].inputs["Strength"])
    o = bpy.data.objects.new("lamp", data)
    o.location = at
    scene.collection.objects.link(o)
    return o


def quick(scene, samples=48):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    scene.cycles.device = "GPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPTIX"
    scene.render.use_persistent_data = True
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"


# Blender silently makes any lens shorter than 1 mm that long, so a sensor 1 mm wide would see less than was asked for.
SENSOR = 36


def frame(scene, cam, eye, ahead, corners, wide, tall):
    """Points the camera level, and fills the picture with the upright wall between two corners on the floor."""
    ahead = Vector((*ahead, 0)).normalized()
    right = Vector((ahead.y, -ahead.x, 0))
    cam.matrix_world = Matrix.Translation(eye) @ Matrix((right, (0, 0, 1), -ahead)).transposed().to_4x4()
    (left, near), (end, far) = (((Vector((*c, eye.z)) - eye).dot(right) / (Vector((*c, eye.z)) - eye).dot(ahead), (Vector((*c, eye.z)) - eye).dot(ahead)) for c in corners[:2])
    high = corners[2]
    across, up = end - left, high / min(near, far)
    lens = cam.data
    lens.sensor_fit, lens.sensor_width, lens.lens = "HORIZONTAL", SENSOR, SENSOR / across
    lens.clip_start = 0.01
    lens.shift_x = (left + end) / 2 / across
    lens.shift_y = (high - 2 * eye.z) / 2 / min(near, far) / across
    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = wide, tall, 100
    aspect = up * r.resolution_x / (r.resolution_y * across)
    r.pixel_aspect_x, r.pixel_aspect_y = max(1, 1 / aspect), max(1, aspect)


def photograph(scene, cam, light, slant, path, wall=HIGH):
    """Frames the wall so that its left edge is `slant` times nearer than its right one, and fills the picture with it."""
    ratio = max(slant, 1 / slant)
    depth = 2.0
    turn = 2 * depth * (ratio - 1) / (ratio + 1)
    if turn > 0.96:
        turn = 0.96
        depth = turn / 2 * (ratio + 1) / (ratio - 1)
    if slant < 1:
        turn = -turn
    across = math.sqrt(1 - turn * turn)
    ahead, right = Vector((turn, across, 0)), Vector((across, -turn, 0))
    eye = Vector((0.5, 0, K.EYE)) - ahead * depth
    # Low and to the right, where the player holds the lantern.
    light.location = eye + right * 0.62 * depth + Vector((0, 0, -0.16 * depth))
    frame(scene, cam, eye, (turn, across), ((0, 0), (1, 0), wall), K.WIDE * OVER, K.TALL * OVER)
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
