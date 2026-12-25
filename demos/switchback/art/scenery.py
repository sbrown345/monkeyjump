"""Models the scenery at dusk and renders it: the views of each model in art/shots.py, the walls as seen square on, and the mountains all round.
+Y is away from the front of a model. Each picture's middle is the model's origin on the ground.

blender -b --factory-startup --python demos/switchback/art/scenery.py -- [name ...]
"""
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import shots as S


def colour(name, rgb, rough=0.8, metal=0.0, glow=0.0, vary=0.0, grain=6.0, bump=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, link = m.node_tree.nodes, m.node_tree.links.new
    b = n["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if glow:
        b.inputs["Emission Color"].default_value = (*rgb, 1)
        b.inputs["Emission Strength"].default_value = glow
    if vary or bump:
        where, noise = n.new("ShaderNodeNewGeometry"), n.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = grain, 8
        link(where.outputs["Position"], noise.inputs["Vector"])
        if vary:
            ramp = n.new("ShaderNodeValToRGB")
            ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.3, 0.7
            ramp.color_ramp.elements[0].color = (*[c * (1 - vary) for c in rgb], 1)
            ramp.color_ramp.elements[1].color = (*[c * (1 + vary) for c in rgb], 1)
            link(noise.outputs["Fac"], ramp.inputs["Fac"])
            link(ramp.outputs["Color"], b.inputs["Base Color"])
        if bump:
            rough_up = n.new("ShaderNodeBump")
            rough_up.inputs["Strength"].default_value, rough_up.inputs["Distance"].default_value = bump, 0.05
            link(noise.outputs["Fac"], rough_up.inputs["Height"])
            link(rough_up.outputs["Normal"], b.inputs["Normal"])
    return m


STEEL = lambda: colour("steel", (0.42, 0.44, 0.48), 0.42, 0.7, vary=0.35, grain=3)
WOOD = lambda: colour("wood", (0.085, 0.045, 0.026), 0.75, vary=0.5, grain=9)
CONCRETE = lambda: colour("concrete", (0.24, 0.235, 0.24), 0.85, vary=0.35, grain=2.2, bump=0.4)
WARM = lambda: colour("warm", (1.0, 0.52, 0.16), glow=5.0)
BLACK = lambda: colour("black", (0.012, 0.012, 0.014), 0.5)
SLATE = lambda: colour("slate", (0.07, 0.072, 0.09), 0.5, vary=0.4, grain=5)
NEEDLES = lambda: colour("needles", (0.050, 0.080, 0.062), 0.8, vary=0.6, grain=1.5)
BARK = lambda: colour("bark", (0.055, 0.035, 0.028), 0.9)


def add(verts, faces, mat, smooth=False):
    mesh = bpy.data.meshes.new("m")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mat)
    o = bpy.data.objects.new("m", mesh)
    bpy.context.scene.collection.objects.link(o)
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    return o


def box(x0, x1, y0, y1, z0, z1, mat, bevel=0.0):
    v = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    o = add(v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat)
    if bevel:
        o.modifiers.new("b", "BEVEL").width = bevel
    return o


def tube(a, b, r0, r1, mat, sides=8):
    a, b = Vector(a), Vector(b)
    turn = (b - a).to_track_quat("Z", "Y").to_matrix()
    ring = [turn @ Vector((math.cos(t), math.sin(t), 0)) for t in (2 * math.pi * k / sides for k in range(sides))]
    v = [tuple(a + r0 * p) for p in ring] + [tuple(b + r1 * p) for p in ring]
    return add(v, [(k, (k + 1) % sides, sides + (k + 1) % sides, sides + k) for k in range(sides)] + [tuple(range(sides, 2 * sides))], mat, True)


def facets(wide, high, step, blocks, depth, seed):
    """Heights of broken rock that repeats every `wide` metres: tilted blocks with cracks between them, large and small."""
    rng = np.random.default_rng(seed)
    nx, ny = round(wide / step), round(high / step) + 1
    x, y = np.meshgrid(np.arange(nx) * step, np.arange(ny) * step)
    out = np.zeros_like(x)
    for many, deep, squash in ((blocks, depth, 0.55), (blocks * 6, depth * 0.45, 0.7), (blocks * 30, depth * 0.20, 1.0)):
        p = rng.uniform((0, -0.5), (wide, high + 0.5), (many, 2))
        lift, tilt = rng.uniform(-1, 1, many), rng.normal(0, 0.75, (many, 2))
        best, second, which = np.full(x.shape, 1e9), np.full(x.shape, 1e9), np.zeros(x.shape, int)
        for k in range(many):
            dx = (x - p[k, 0] + wide / 2) % wide - wide / 2
            far = np.hypot(dx, (y - p[k, 1]) * squash)
            nearer = far < best
            second = np.where(nearer, best, np.minimum(second, far))
            which, best = np.where(nearer, k, which), np.where(nearer, far, best)
        dx = (x - p[which, 0] + wide / 2) % wide - wide / 2
        size = math.sqrt(wide * high / many)
        crack = np.clip((second - best) / (0.07 * size), 0, 1)
        out += deep * (0.6 * lift[which] + (tilt[which, 0] * dx + tilt[which, 1] * (y - p[which, 1])) / size) - deep * 0.28 * (1 - crack) ** 2
    return x, y, out


def rock_face(wide, high, mat, seed=4, blocks=9, depth=0.75, copies=(-1, 0, 1), lean=0.10, top=None, step=0.045):
    x, y, out = facets(wide, high, step, blocks, depth, seed)
    ny, nx = x.shape
    many = nx * len(copies) + 1
    shift = min(copies) * wide
    v = []
    for j in range(ny):
        for i in range(many):
            px = shift + i * step
            pz = y[j, i % nx]
            if top is not None:
                pz *= top(px) / high
            v.append((px, -out[j, i % nx] + lean * pz, pz))
    f = [(j * many + i, j * many + i + 1, (j + 1) * many + i + 1, (j + 1) * many + i) for j in range(ny - 1) for i in range(many - 1)]
    return add(v, f, mat)


ROCK = lambda: colour("rock", (0.17, 0.165, 0.175), 0.7, vary=0.65, grain=2.4, bump=0.8)
TURF = lambda: colour("turf", (0.055, 0.06, 0.028), 0.95, vary=0.6, grain=7)


def tufts(x0, x1, z, rng, many, y=0.0, tall=0.5):
    v, f = [], []
    for _ in range(many):
        x, h = rng.uniform(x0, x1), tall * rng.uniform(0.4, 1)
        base, lean, w = (z(x) if callable(z) else z) + rng.uniform(-0.25, 0.05), rng.uniform(-0.25, 0.25), rng.uniform(0.02, 0.05)
        d = y + rng.uniform(-0.4, 0.4)
        k = len(v)
        v += [(x - w, d, base), (x + w, d, base), (x + lean, d, base + h)]
        f.append((k, k + 1, k + 2))
    add(v, f, TURF())


def conifer(x, y, high, seed, spread=0.20, bare=0.10, dense=1.0, base=0.0):
    """A spruce: whorls of drooping boughs, each a spine with needled twigs on both sides."""
    rng = random.Random(seed)
    tube((x, y, base), (x, y, base + high), 0.020 * high, 0.002 * high, BARK())
    v, f = [], []
    z = bare * high
    while z < high * 0.985:
        up = z / high
        reach = high * spread * (1 - up) ** 0.85 * rng.uniform(0.72, 1.12) + 0.10
        boughs = 7 if up < 0.8 else 5
        turn = rng.uniform(0, 6.28)
        for b in range(boughs):
            if rng.random() < 0.12:
                continue
            a = turn + 6.283 * b / boughs + rng.uniform(-0.25, 0.25)
            long, droop = reach * rng.uniform(0.7, 1.1), rng.uniform(0.28, 0.55) * (1 - 0.7 * up)
            ca, sa = math.cos(a), math.sin(a)
            twigs = max(4, int(long * 7 * dense))
            for t in range(twigs):
                along = (t + 0.6) / twigs
                px, pz = long * along, z - droop * long * along ** 1.4 + 0.10 * long * along ** 3
                w = (0.42 * long * (1 - along) ** 0.8 + 0.07) * rng.uniform(0.7, 1.2)
                for side in (-1, 1):
                    k = len(v)
                    for u, s, d in ((px - 0.10 * long, 0, 0.02), (px + 0.10 * long, 0, 0), (px + 0.24 * long * (1 - along) + 0.05, side * w, -0.30 * w - 0.04)):
                        v.append((x + u * ca - s * sa, y + u * sa + s * ca, base + pz + d))
                    f.append((k, k + 1, k + 2))
        z += high * (0.020 + 0.012 * (1 - up)) / dense
    add(v, f, NEEDLES())


def pine(_):
    conifer(0, 0, 12.0, 3, dense=1.4)


def larch(_):
    conifer(0, 0, 9.5, 8, 0.27, 0.05, 1.4)
    conifer(2.0, 1.0, 5.5, 9, 0.27, 0.04, 1.3)


def chalet(_):
    box(-4.2, 4.2, 0, 7.5, 0, 2.6, colour("stonework", (0.17, 0.155, 0.15), vary=0.6, grain=3.5, bump=0.8))
    box(-4.3, 4.3, -0.1, 7.6, 2.6, 5.0, WOOD())
    add([(-4.3, -0.1, 5.0), (4.3, -0.1, 5.0), (0, -0.1, 7.6), (-4.3, 7.6, 5.0), (4.3, 7.6, 5.0), (0, 7.6, 7.6)], [(0, 1, 2), (5, 4, 3)], WOOD())
    for s in (-1, 1):
        v = [(s * 5.4, y, 4.45 + dz) for dz in (0, 0.26) for y in (-1.4, 8.4)] + [(0, y, 7.75 + dz) for dz in (0, 0.26) for y in (-1.4, 8.4)]
        add(v, [(0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5), (0, 2, 3, 1)], SLATE())
    box(-4.6, 4.6, -1.1, 0, 2.6, 2.75, WOOD())
    for k in range(24):
        box(-4.5 + k * 0.39, -4.44 + k * 0.39, -1.1, -1.04, 2.75, 3.5, WOOD())
    box(-4.6, 4.6, -1.13, -1.0, 3.48, 3.6, WOOD())
    for z in (0.8, 3.25):
        for x in (-2.8, 0, 2.8):
            if z < 1 and x == 0:
                box(-0.6, 0.6, -0.1, 0, 0, 2.1, WOOD())
                box(-0.12, 0.12, -0.5, -0.25, 2.2, 2.45, WARM())
                continue
            box(x - 0.70, x + 0.70, -0.15, 0, z - 0.08, z + 1.28, WOOD())
            lit = not (z > 1 and x < 0)
            for px in (-0.30, 0.30):
                for pz in (0.02, 0.62):
                    box(x + px - 0.26, x + px + 0.26, -0.19, 0, z + pz, z + pz + 0.54, WARM() if lit else BLACK())
    for x in (-4.24, 4.24):
        for y in (2, 5):
            box(x - 0.08, x + 0.08, y - 0.55, y + 0.55, 0.9, 2.0, WARM())
    box(1.6, 2.6, 4, 5, 6.0, 8.6, CONCRETE())


def stand(_):
    rng = random.Random(5)
    coats = [colour(f"coat{k}", c) for k, c in enumerate([(0.20, 0.03, 0.025), (0.30, 0.17, 0.04), (0.03, 0.06, 0.16), (0.28, 0.28, 0.30), (0.04, 0.09, 0.06), (0.05, 0.05, 0.06)])]
    skin = [colour("skin0", (0.42, 0.25, 0.17)), colour("skin1", (0.12, 0.06, 0.04))]
    for row in range(5):
        box(-7, 7, row * 1.0, 5, 0.9 + row * 0.55 - 0.55, 0.9 + row * 0.55, CONCRETE())
        for k in range(20):
            if rng.random() < 0.85:
                x, z = -6.6 + k * 0.69 + rng.uniform(-0.1, 0.1), 0.9 + row * 0.55 + (0.25 if rng.random() < 0.25 else 0)
                box(x - 0.23, x + 0.23, row + 0.35, row + 0.65, z, z + 0.75, rng.choice(coats), 0.06)
                bpy.ops.mesh.primitive_uv_sphere_add(radius=0.17, location=(x, row + 0.5, z + 0.95), segments=10, ring_count=8)
                bpy.context.object.data.materials.append(rng.choice(skin))
    box(-7, 7, -0.15, 0, 0, 1.0, colour("board", (0.03, 0.035, 0.05), 0.5))
    box(-7, 7, -0.17, -0.14, 0.78, 0.86, colour("copper strip", (0.75, 0.24, 0.07), glow=1.2))
    box(-7.2, 7.2, -1.2, 5.4, 6.0, 6.2, SLATE())
    for k in range(7):
        box(-6.4 + k * 2.1, -5.8 + k * 2.1, -0.6, -0.3, 5.88, 6.0, WARM())
    for x in (-6.9, 0, 6.9):
        box(x - 0.1, x + 0.1, 5.1, 5.3, 0, 6, STEEL())
        box(x - 0.1, x + 0.1, -0.1, 0.1, 0, 6, STEEL())
    for x in (-4.5, 0, 4.5):
        lamp = bpy.data.lights.new("l", "AREA")
        lamp.energy, lamp.size, lamp.color = 90, 2, (1, 0.66, 0.36)
        o = bpy.data.objects.new("l", lamp)
        o.location = (x, 0.8, 5.8)
        bpy.context.scene.collection.objects.link(o)


def sign(way):
    for x in (-0.7, 0.7):
        box(x - 0.05, x + 0.05, 0, 0.1, 0, 1.1, STEEL())
    box(-1.05, 1.05, -0.05, 0, 0.95, 2.45, BLACK(), 0.02)
    pale = colour("reflector", (0.95, 0.80, 0.55), glow=0.75)
    for k in (-0.62, 0.02, 0.66):
        v = [(k - 0.34, 1.10), (k - 0.06, 1.10), (k + 0.30, 1.70), (k - 0.06, 2.30), (k - 0.34, 2.30), (k + 0.02, 1.70)]
        v = [(way * x, -0.07, z) for x, z in v]
        f = [(0, 1, 2, 5), (5, 2, 3, 4)]
        add(v, f if way > 0 else [q[::-1] for q in f], pale)


def rocks(_):
    rng = np.random.default_rng(6)
    for x, y, r in ((-0.8, 0.1, 0.75), (0.55, 0.0, 0.95), (1.5, 0.3, 0.5), (-1.7, 0.2, 0.4), (-0.1, -0.5, 0.35)):
        bpy.ops.mesh.primitive_ico_sphere_add(radius=r, subdivisions=4, location=(x, y, r * 0.45))
        o = bpy.context.object
        cuts = rng.normal(size=(16, 3))
        cuts /= np.linalg.norm(cuts, axis=1)[:, None]
        for p in o.data.vertices:
            a = np.array(p.co)
            for c in cuts:
                over = a @ c - r * 0.74
                if over > 0:
                    a -= over * c
            p.co = a * (1, 1, 0.85)
        o.data.materials.append(ROCK())
    tufts(-2.2, 2.2, 0.1, random.Random(2), 160, -0.4, 0.4)


def lamp(_):
    tube((0, 0, 0), (0, 0, 5), 0.09, 0.06, BLACK())
    tube((0, 0, 4.95), (0, -1.2, 5.15), 0.05, 0.05, BLACK())
    box(-0.24, 0.24, -1.5, -0.9, 4.85, 5.1, colour("bulb", (1.0, 0.62, 0.26), glow=6), 0.05)


# The walls, seen square on: metres wide and high, and pixels for each metre.
def rail(_):
    # Two waves of steel on posts, open below.
    profile = [(0.00, 0.42), (0.09, 0.46), (0.09, 0.54), (0.00, 0.60), (0.00, 0.64), (0.09, 0.70), (0.09, 0.78), (0.00, 0.82)]
    v = [(x, -y - 0.1, z) for x in (-1, 9) for y, z in profile]
    n = len(profile)
    o = add(v, [(k, n + k, n + k + 1, k + 1) for k in range(n - 1)], STEEL())
    for k in range(-1, 6):
        x = 2 * k + 1
        box(x - 0.07, x + 0.07, -0.08, 0.08, 0, 0.80, STEEL())
        box(x - 0.05, x + 0.05, -0.24, -0.2, 0.585, 0.655, colour("reflector", (1.0, 0.45, 0.12), glow=1.5))
    return o


def cliff(_):
    top = lambda x: 10.2 + 0.32 * math.sin(2 * math.pi * x / 8) + 0.22 * math.sin(4 * math.pi * x / 8 + 1) + 0.12 * math.sin(10 * math.pi * x / 8)
    rock_face(8, 11, ROCK(), blocks=13, top=top)
    rng = random.Random(1)
    for shift in (-8, 0, 8):
        tufts(shift, shift + 8, top, random.Random(1), 900, 0.5, 0.75)
        tufts(shift, shift + 8, 0.05, random.Random(2), 500, -1.1, 0.45)
    return rng


def stones(_):
    rng = np.random.default_rng(3)
    for row in range(4):
        x = 0.0
        while x < 7.95:
            w = min(rng.uniform(0.35, 0.8), 8 - x)
            if 8 - x - w < 0.3:
                w = 8 - x
            out, shade = rng.uniform(0, 0.06), rng.integers(3)
            for shift in (-8, 0, 8):
                box(x + shift + 0.012, x + shift + w - 0.012, -out - 0.2, 0.2, row * 0.21 + 0.01, row * 0.21 + 0.2, colour(f"block{shade}", [(0.17, 0.155, 0.15), (0.12, 0.112, 0.115), (0.21, 0.19, 0.175)][shade], vary=0.4, grain=5, bump=0.6), 0.03)
            x += w
    box(-8, 16, -0.3, 0.3, 0.84, 0.97, colour("cap", (0.23, 0.21, 0.20), vary=0.4, grain=4, bump=0.4), 0.03)
    box(-8, 16, -0.05, 0.2, 0, 0.9, BLACK())


def tunnel(_):
    box(-8, 16, 0, 0.2, 0, 5.3, CONCRETE())
    for x in range(-8, 17, 4):
        box(x - 0.18, x + 0.18, -0.25, 0, 0, 5.3, CONCRETE(), 0.03)
    box(-8, 16, -0.35, 0, 0, 0.55, CONCRETE(), 0.04)
    box(-8, 16, -0.05, 0.02, 1.15, 1.30, colour("line", (0.75, 0.30, 0.07), glow=0.35))
    for x in (-6, -2, 2, 6, 10, 14):
        box(x - 0.5, x + 0.5, -0.16, 0, 4.55, 4.72, WARM())
        lamp = bpy.data.lights.new("l", "AREA")
        lamp.energy, lamp.size, lamp.color = 120, 0.9, (1, 0.60, 0.28)
        o = bpy.data.objects.new("l", lamp)
        o.location, o.rotation_euler = (x, -1.3, 4.9), (math.radians(35), 0, 0)
        bpy.context.scene.collection.objects.link(o)


def firs(_):
    for row in range(3):
        for k in range(4):
            x, high = 8 * (k + row / 3 + 0.1 * math.sin(k * 5 + row)) / 4, 9.4 - 1.3 * (2 - row) + 0.7 * math.sin(k * 3 + row * 2)
            for shift in (-8, 0, 8):
                if -3 < x + shift < 11:
                    conifer(x + shift, row * 1.6, high, 20 + 4 * row + k, 0.23, 0.02, 1.15)
    box(-8, 16, 4.6, 4.7, 0, 3.2, colour("deep", (0.006, 0.010, 0.011)))


def portal(_):
    top = lambda x: 13.3 - 0.022 * abs(x) ** 1.9 + 0.5 * math.sin(x * 0.9) + 0.3 * math.sin(x * 2.3)
    o = rock_face(16, 14, ROCK(), 11, 14, 1.2, (-1, 0), 0.05, top, 0.09)
    mesh = o.data
    import bmesh
    b = bmesh.new()
    b.from_mesh(mesh)
    bmesh.ops.delete(b, geom=[f for f in b.faces if abs(f.calc_center_median().x) < 7.6 and f.calc_center_median().z < 6.0], context="FACES")
    b.to_mesh(mesh)
    tufts(-16, 16, top, random.Random(1), 3000, 0.7, 0.9)
    for s in (-1, 1):
        box(s * 7.5 - 0.95, s * 7.5 + 0.95, -1.9, 0.5, 0, 5.3, CONCRETE(), 0.08)
    box(-8.6, 8.6, -1.9, 0.5, 5.25, 6.6, CONCRETE(), 0.08)
    box(-8.8, 8.8, -2.1, 0.5, 6.6, 6.85, CONCRETE(), 0.05)
    for x in (-4, 0, 4):
        box(x - 0.45, x + 0.45, -2.1, -1.8, 5.45, 5.7, WARM())


def gantry(_):
    for s in (-1, 1):
        for x in (s * 7.75 - 0.2, s * 7.75 + 0.2):
            tube((x, 0, 0), (x, 0, 6.8), 0.06, 0.06, STEEL())
        for k in range(12):
            tube((s * 7.75 - 0.2 * (-1) ** k, 0, k * 0.56), (s * 7.75 + 0.2 * (-1) ** k, 0, k * 0.56 + 0.56), 0.03, 0.03, STEEL())
    for z in (5.0, 6.75):
        tube((-8, 0, z), (8, 0, z), 0.07, 0.07, STEEL())
    for k in range(20):
        tube((-8 + k * 0.8, 0, 5.0 if k % 2 else 6.75), (-7.2 + k * 0.8, 0, 6.75 if k % 2 else 5.0), 0.035, 0.035, STEEL())
    box(-5.4, 5.4, -0.2, -0.1, 5.05, 6.7, BLACK(), 0.03)
    for row in range(2):
        for k in range(36):
            if (row + k) % 2:
                box(-5.4 + k * 0.3, -5.1 + k * 0.3, -0.23, -0.2, 5.1 + row * 0.2, 5.3 + row * 0.2, colour("check", (0.7, 0.68, 0.64)))
    for k in range(5):
        tube((-2.4 + k * 1.2, -0.2, 6.1), (-2.4 + k * 1.2, -0.34, 6.1), 0.38, 0.38, colour("start light", (0.10, 1.0, 0.35), glow=3), 24)


FACES = dict(cliff=(8, 11, 48, cliff), stones=(8, 1, 80, stones), rail=(8, 1, 80, rail), tunnel=(8, 5.3, 48, tunnel), firs=(8, 10, 48, firs), portal=(32, 14, 32, portal), gantry=(16, 7, 40, gantry))
BUILD = dict(chalet=chalet, stand=stand, arrow=lambda _: sign(1), arrow_left=lambda _: sign(-1), rocks=rocks, lamp=lamp, pine=pine, larch=larch)
GLOW, MAUVE, NIGHT = (0.30, 0.20, 0.24), (0.17, 0.15, 0.24), (0.10, 0.11, 0.20)


def stage():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    world = scene.world = bpy.data.worlds.new("w")
    world.use_nodes = True
    n, link = world.node_tree.nodes, world.node_tree.links.new
    where, split, ramp = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeSeparateXYZ"), n.new("ShaderNodeValToRGB")
    link(where.outputs["Generated"], split.inputs[0])
    link(split.outputs["Z"], ramp.inputs["Fac"])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = 0.0, (*GLOW, 1), 0.75, (*NIGHT, 1)
    e.new(0.22).color = (*MAUVE, 1)
    link(ramp.outputs["Color"], n["Background"].inputs[0])
    n["Background"].inputs[1].default_value = 1.5
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy, sun.angle, sun.color = 2.6, 0.12, (1, 0.52, 0.28)
    o = bpy.data.objects.new("sun", sun)
    scene.collection.objects.link(o)
    cam = scene.camera = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    r = scene.render
    r.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    scene.cycles.device, scene.cycles.samples, scene.cycles.use_denoising = "GPU", 32, True
    scene.cycles.max_bounces = 4
    r.use_persistent_data, r.film_transparent = True, True
    r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGBA"
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    return scene, cam, o


def shoot(name):
    scene, cam, sun = stage()
    BUILD[name](name)
    for size, yaw, down, away, pixels in S.frames(name):
        turn, dip = math.radians(yaw), math.radians(down)
        back = Vector((math.sin(turn) * math.cos(dip), -math.cos(turn) * math.cos(dip), math.sin(dip)))
        rotation = (-back).to_track_quat("-Z", "Y").to_matrix().to_4x4()
        cam.matrix_world = Matrix.Translation(back * away) @ rotation
        # The sun stays low, over the camera's right shoulder.
        sun.matrix_world = Matrix.Rotation(turn, 4, "Z") @ Vector((0.85, -0.6, 0.38)).to_track_quat("Z", "Y").to_matrix().to_4x4()
        side = S.side(name, pixels)
        lens = cam.data
        lens.sensor_fit, lens.sensor_width, lens.lens = "HORIZONTAL", 1, away * pixels * S.OVER / side
        lens.clip_start = 0.05
        r = scene.render
        r.resolution_x = r.resolution_y = side
        r.filepath = str(S.file(name, size, yaw))
        bpy.ops.render.render(write_still=True)


def face(name):
    scene, cam, sun = stage()
    wide, high, pixels, build = FACES[name]
    build(name)
    middle = 0 if name in ("portal", "gantry") else wide / 2
    cam.matrix_world = Matrix.Translation((middle, -40, high / 2)) @ Matrix.Rotation(math.radians(90), 4, "X")
    cam.data.type, cam.data.sensor_fit, cam.data.ortho_scale = "ORTHO", "HORIZONTAL", wide
    if name == "tunnel":
        sun.data.energy = 0
        scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.25
    sun.matrix_world = Vector((0.8, -0.7, 0.42)).to_track_quat("Z", "Y").to_matrix().to_4x4()
    r = scene.render
    r.resolution_x, r.resolution_y = round(wide * pixels), round(high * pixels)
    r.filepath = str(S.SOURCE / f"{name}.png")
    bpy.ops.render.render(write_still=True)


def mountains():
    """Peaks all round, rendered half a turn wide and seamless: the watch shows the same half twice."""
    scene, cam, sun = stage()
    scene.render.film_transparent = False
    rng = np.random.default_rng(12)
    around, deep = 1400, 190

    def peaks(seed, first):
        """Ridges with smaller ridges on them, repeating round the circle."""
        r, out, weight = np.random.default_rng(seed), 0, 1
        fy, fx = np.fft.fftfreq(deep)[:, None] * deep, np.fft.fftfreq(around) * around
        for k in range(7):
            f = first * 2 ** k
            band = np.exp(-(np.log2((np.hypot(fx, fy * 5.5) + 0.01) / f) / 0.75) ** 2)
            n = np.fft.ifft2(np.fft.fft2(r.standard_normal((deep, around))) * band).real
            ridge = np.clip(1 - abs(n / n.std()) * 0.9, 0, 1) ** 1.5
            out = out + ridge * weight * 0.52 ** k
            weight = np.clip(ridge * 1.6, 0.25, 1)
        return out / out.max()

    for near, far, lift, tall, snow, seed in ((3.5, 9.5, -0.6, 4.3, 1.0, 5), (2.4, 4.4, -0.45, 1.25, 9.0, 8), (1.1, 2.0, -0.20, 0.34, 9.0, 21)):
        rise = np.sin(np.linspace(0, np.pi * 0.6, deep))[:, None] ** 1.3
        big = 0.78 + 0.22 * np.interp(np.arange(around), np.linspace(0, around, 14), np.append(p := rng.uniform(-1, 1, 13), p[0]))
        z = lift + tall * rise * (0.30 + 0.70 * peaks(seed, 5 if snow < 2 else 11)) * big
        t = 2 * np.pi * np.arange(around) / around
        d = np.linspace(near, far, deep)
        v = [(d[j] * math.sin(t[i]), d[j] * math.cos(t[i]), z[j, i]) for j in range(deep) for i in range(around)]
        f = [(j * around + i, j * around + (i + 1) % around, (j + 1) * around + (i + 1) % around, (j + 1) * around + i) for j in range(deep - 1) for i in range(around)]
        m = bpy.data.materials.new("land")
        m.use_nodes = True
        n, link = m.node_tree.nodes, m.node_tree.links.new
        shade = n["Principled BSDF"]
        shade.inputs["Roughness"].default_value = 0.9
        where, split, noise = n.new("ShaderNodeNewGeometry"), n.new("ShaderNodeSeparateXYZ"), n.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = 5, 10
        link(where.outputs["Position"], split.inputs[0])
        link(where.outputs["Position"], noise.inputs["Vector"])
        slope = n.new("ShaderNodeSeparateXYZ")
        link(where.outputs["Normal"], slope.inputs[0])
        total = n.new("ShaderNodeMath")
        total.operation = "MULTIPLY_ADD"
        link(slope.outputs["Z"], total.inputs[0])
        total.inputs[1].default_value = 0.9
        height = n.new("ShaderNodeMath")
        height.operation = "MULTIPLY"
        link(split.outputs["Z"], height.inputs[0])
        height.inputs[1].default_value = 0.22
        link(height.outputs[0], total.inputs[2])
        more = n.new("ShaderNodeMath")
        more.operation = "MULTIPLY_ADD"
        link(noise.outputs["Fac"], more.inputs[0])
        more.inputs[1].default_value = 0.5
        link(total.outputs[0], more.inputs[2])
        ramp = n.new("ShaderNodeValToRGB")
        e = ramp.color_ramp.elements
        ground = (0.035, 0.04, 0.065) if snow < 2 else (0.020, 0.030, 0.036)
        e[0].position, e[0].color, e[1].position, e[1].color = 0.585 if snow < 2 else 0.99, (*ground, 1), 0.625 if snow < 2 else 1.0, (0.75, 0.75, 0.86, 1) if snow < 2 else (*ground, 1)
        half = n.new("ShaderNodeMath")
        half.operation = "DIVIDE"
        link(more.outputs[0], half.inputs[0])
        half.inputs[1].default_value = 1.7
        link(half.outputs[0], ramp.inputs["Fac"])
        link(ramp.outputs["Color"], shade.inputs["Base Color"])
        # Air between here and there.
        haze = n.new("ShaderNodeEmission")
        haze.inputs["Color"].default_value = (0.10, 0.095, 0.19, 1)
        mix = n.new("ShaderNodeMixShader")
        mix.inputs[0].default_value = 0.30 if snow < 2 else 0.25 if near > 2 else 0.06
        link(shade.outputs[0], mix.inputs[1])
        link(haze.outputs[0], mix.inputs[2])
        link(mix.outputs[0], n["Material Output"].inputs[0])
        add(v, f, m, True)
    n, link = scene.world.node_tree.nodes, scene.world.node_tree.links.new
    ramp = next(k for k in n if k.type == "VALTORGB")
    e = ramp.color_ramp.elements
    for k, (at, c) in enumerate(((0.0, (1.0, 0.40, 0.12)), (0.22, (0.50, 0.17, 0.16)), (0.62, (0.060, 0.050, 0.11)))):
        e[k].position, e[k].color = at, (*c, 1)
    # Long bars of cloud: noise stretched level, dark on top and lit from below.
    where = next(k for k in n if k.type == "TEX_COORD")
    stretch, noise, band = n.new("ShaderNodeMapping"), n.new("ShaderNodeTexNoise"), n.new("ShaderNodeValToRGB")
    stretch.inputs["Scale"].default_value = (1.6, 1.6, 11)
    noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = 2.1, 9
    link(where.outputs["Generated"], stretch.inputs[0])
    link(stretch.outputs[0], noise.inputs["Vector"])
    link(noise.outputs["Fac"], band.inputs["Fac"])
    band.color_ramp.elements[0].position, band.color_ramp.elements[1].position = 0.45, 0.75
    mix = n.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    link(band.outputs["Color"], mix.inputs[0])
    link(ramp.outputs["Color"], mix.inputs[6])
    mix.inputs[7].default_value = (0.16, 0.085, 0.13, 1)
    link(mix.outputs[2], n["Background"].inputs[0])
    n["Background"].inputs[1].default_value = 1.0
    sun.data.energy, sun.data.color = 2.6, (1, 0.45, 0.24)
    sun.matrix_world = Vector((0.9, 0.35, 0.22)).to_track_quat("Z", "Y").to_matrix().to_4x4()
    cam.location = (0, 0, 0.05)
    cam.rotation_euler = (math.radians(90), 0, 0)
    lens = cam.data
    lens.type, lens.panorama_type = "PANO", "EQUIRECTANGULAR"
    lens.latitude_min, lens.latitude_max = math.radians(-3), math.radians(42.5)
    lens.longitude_min, lens.longitude_max = -math.pi / 2 - 0.12, math.pi / 2 + 0.12
    r = scene.render
    r.resolution_x, r.resolution_y = 1828, 424
    r.filepath = str(S.SOURCE / "mountains.png")
    bpy.ops.render.render(write_still=True)


def valley():
    """What lies below the horizon, on the same half turn as the mountains: forest far down, a lake with the sky in it, mist, and the lights of villages."""
    scene, cam, sun = stage()
    scene.render.film_transparent = False
    rng = np.random.default_rng(7)
    around, deep = 900, 260
    t, d = 2 * np.pi * np.arange(around) / around, np.geomspace(0.7, 14, deep)
    x, y = d[:, None] * np.sin(t), d[:, None] * np.cos(t)
    z = 0
    for k in range(6):
        for _ in range(3):
            a, p, f = rng.uniform(0, np.pi), rng.uniform(0, 6.3), 1.1 * 2 ** k
            z = z + np.sin((x * np.cos(a) + y * np.sin(a)) * f + p) * 0.055 / 1.75 ** k
    z = np.maximum(z, -0.075)
    trees = colour("trees", (0.030, 0.042, 0.036), 0.95, vary=0.7, grain=16)
    lake = colour("lake", (0.10, 0.07, 0.10), 0.12, metal=0.9)
    v = [(x[j, i], y[j, i], z[j, i]) for j in range(deep) for i in range(around)]
    quads = [(j * around + i, j * around + (i + 1) % around, (j + 1) * around + (i + 1) % around, (j + 1) * around + i) for j in range(deep - 1) for i in range(around)]
    add(v, quads, trees, True)
    add([(-15, -15, -0.07), (15, -15, -0.07), (15, 15, -0.07), (-15, 15, -0.07)], [(0, 1, 2, 3)], lake)
    warm, white = colour("window", (1.0, 0.55, 0.20), glow=9), colour("street", (1.0, 0.80, 0.52), glow=9)
    for k in range(26):
        turn, away = rng.uniform(0, 2 * np.pi), rng.uniform(1.6, 6.5)
        for _ in range(rng.integers(8, 34)):
            a, b = turn + rng.normal() * 0.10, away + rng.normal() * 0.22 * away ** 0.5
            j, i = min(deep - 1, max(0, int(np.searchsorted(d, b)))), int(a / 2 / np.pi * around) % around
            r = 0.0019 * b * rng.uniform(0.6, 1.3)
            px, py, pz = x[j, i], y[j, i], z[j, i] + r
            box(px - r, px + r, py - r, py + r, pz - r, pz + r, warm if rng.random() < 0.7 else white)
    sun.data.energy, sun.data.color = 0.55, (1, 0.45, 0.24)
    sun.matrix_world = Vector((0.9, 0.35, 0.30)).to_track_quat("Z", "Y").to_matrix().to_4x4()
    cam.location = (0, 0, 0.62)
    cam.rotation_euler = (math.radians(90), 0, 0)
    lens = cam.data
    lens.type, lens.panorama_type = "PANO", "EQUIRECTANGULAR"
    lens.latitude_min, lens.latitude_max = math.radians(-3 - S.VALLEY_TALL * 45.5 / 212), math.radians(-3)
    lens.longitude_min, lens.longitude_max = -math.pi / 2 - 0.12, math.pi / 2 + 0.12
    r = scene.render
    r.resolution_x, r.resolution_y = 1828, 2 * S.VALLEY_TALL
    r.filepath = str(S.SOURCE / "valley.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    S.SOURCE.mkdir(parents=True, exist_ok=True)
    every = [*BUILD, *FACES, "mountains", "valley"]
    for name in sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else every:
        mountains() if name == "mountains" else valley() if name == "valley" else shoot(name) if name in BUILD else face(name)
        print("done", name, flush=True)
