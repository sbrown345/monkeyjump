"""Models the town in Blender and photographs every wall, roof and tree straight on, with each light kept apart.

blender -b --factory-startup --python demos/tilewind-3d/art/town.py -- pictures SHARD SHARDS [NAME...]
blender -b --factory-startup --python demos/tilewind-3d/art/town.py -- still X,Y,Z,HEADING,TILT NAME
blender -b --factory-startup --python demos/tilewind-3d/art/town.py -- save

`pictures` writes out/tilewind-3d/raw/NAME.exr. Each holds the colour of the paint, and the light of each of plan.LIGHTS.
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plan as T

ARGS = sys.argv[sys.argv.index("--") + 1:]
rng = random.Random(5)
Move = Matrix.Translation
PARTS = {}

# colour, how much it mottles, size of the mottling, stretch, streaks
PAINTS = dict(
    cream=(0xF6E7C4, 0.10, 1.6, 1), sand=(0xEFCB8E, 0.10, 1.6, 1), rose=(0xEDB49A, 0.10, 1.6, 1), chalk=(0xD9D3C3, 0.12, 1.6, 1),
    timber=(0x7A4A2C, 0.22, 7, 9), plank=(0xA5673A, 0.20, 6, 8), dark=(0x4B3024, 0.15, 6, 6), red=(0xD9533A, 0.13, 5, 1), blue=(0x4C74C4, 0.13, 5, 1), green=(0x3FA57A, 0.10, 4, 1),
    stone=(0xB3A996, 0.16, 5, 1), slab=(0xDCC493, 0.10, 3, 1), mortar=(0x857A69, 0.12, 6, 1), iron=(0x39404E, 0.05, 6, 1), glass=(0xBFE2EE, 0.06, 2, 1), lamp=(0xFFF3D0, 0.0, 2, 1),
    grass=(0x7DBB45, 0.22, 1.4, 1), blade=(0x69B23C, 0.10, 3, 1), leaf=(0x4FA045, 0.16, 5, 1), leaf2=(0x86BF44, 0.16, 5, 1), bark=(0x7F5B3C, 0.2, 7, 5), sail=(0xFFF6E2, 0.04, 3, 1), water=(0x4FB4E4, 0.10, 4, 1), fall=(0xD5F2FF, 0.10, 6, 6),
    pink=(0xFF7C9C, 0.05, 5, 1), yellow=(0xFFD84E, 0.05, 5, 1), violet=(0x9C78E0, 0.05, 5, 1), gold=(0xFFC94A, 0.04, 4, 1), earth=(0x7A5A3E, 0.2, 5, 1), mud=(0x5E3E26, 0.30, 2.6, 1), slop=(0x8A6138, 0.24, 6, 1), white=(0xFFFFFF, 0.0, 1, 1),
)


def linear(color):
    c = [((color >> s) & 255) / 255 for s in (16, 8, 0)]
    return (*[v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c], 1.0)


def paint(name, color, mottle, size, stretch):
    """A colour times each block's own tint, times some noise that follows the model."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.0
    tint = tree.nodes.new("ShaderNodeVertexColor")
    tint.layer_name = "tint"
    where = tree.nodes.new("ShaderNodeTexCoord")
    scale = tree.nodes.new("ShaderNodeMapping")
    scale.inputs["Scale"].default_value = (1, 1, 1 / stretch)
    noise = tree.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = size
    noise.inputs["Detail"].default_value = 5
    noise.inputs["Roughness"].default_value = 0.65
    level = tree.nodes.new("ShaderNodeMapRange")
    level.inputs["From Min"].default_value, level.inputs["From Max"].default_value = 0.3, 0.7
    level.inputs["To Min"].default_value, level.inputs["To Max"].default_value = 1 - mottle * 1.6, 1 + mottle * 0.6
    tree.links.new(where.outputs["Object"], scale.inputs["Vector"])
    tree.links.new(scale.outputs[0], noise.inputs["Vector"])
    tree.links.new(noise.outputs["Fac" if "Fac" in noise.outputs else 0], level.inputs["Value"])
    first = tree.nodes.new("ShaderNodeVectorMath")
    first.operation = "MULTIPLY"
    first.inputs[0].default_value = linear(color)[:3]
    tree.links.new(tint.outputs["Color"], first.inputs[1])
    second = tree.nodes.new("ShaderNodeVectorMath")
    second.operation = "SCALE"
    tree.links.new(first.outputs[0], second.inputs[0])
    tree.links.new(level.outputs[0], second.inputs["Scale"])
    tree.links.new(second.outputs[0], bsdf.inputs["Base Color"])
    if name in ("glass", "lamp"):
        bsdf.inputs["Emission Color"].default_value = linear(0xFFB454 if name == "glass" else 0xFFD27A)
        bsdf.inputs["Emission Strength"].default_value = 1.1 if name == "glass" else 2.2


class Kit:
    """Collects simple solids for one model, in the model's own place, then makes one mesh of each paint."""

    def __init__(self, name, at=Matrix()):
        self.name, self.at, self.meshes = name, at, {}

    def add(self, paint, verts, faces, at=None, tint=1.0, smooth=False):
        vs, fs, ts = self.meshes.setdefault((paint, smooth), ([], [], []))
        base = len(vs)
        vs.extend((at @ Vector(v)) if at else Vector(v) for v in verts)
        fs.extend(tuple(i + base for i in f) for f in faces)
        ts.extend([(tint,) * 3 if isinstance(tint, (int, float)) else tint] * len(faces))

    def box(self, paint, size, at, tint=1.0, bevel=0.0):
        x, y, z = (s / 2 for s in size)
        b = bevel
        verts = [(sx * (x - (b if ring else 0)), sy * y - (0), sz * (z - (b if ring else 0))) for ring in (0,) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
        self.add(paint, verts, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], at, tint)

    def lathe(self, paint, profile, at=Matrix(), sides=16, smooth=True, caps=True, tint=1.0):
        verts, faces = [], []
        for r, z in profile:
            verts += [(r * math.cos(2 * math.pi * k / sides), r * math.sin(2 * math.pi * k / sides), z) for k in range(sides)]
        for i in range(len(profile) - 1):
            for k in range(sides):
                a, b = i * sides + k, i * sides + (k + 1) % sides
                faces.append((a, b, b + sides, a + sides))
        if caps:
            faces += [tuple(range(sides))[::-1], tuple(range((len(profile) - 1) * sides, len(profile) * sides))]
        self.add(paint, verts, faces, at, tint, smooth)

    def ball(self, paint, radius, at, squash=(1, 1, 1), lumps=0.0, seed=0, rings=8, sides=12, tint=1.0):
        r = random.Random(seed)
        phases = [(r.uniform(0, 6.3), r.uniform(0, 6.3)) for _ in range(3)]
        verts, faces = [], []
        for i in range(rings + 1):
            th = math.pi * i / rings
            for k in range(sides):
                ph = 2 * math.pi * k / sides
                q = radius * (1 + lumps * sum(math.sin((n + 2) * ph + a) * math.sin((n + 2) * th + b) for n, (a, b) in enumerate(phases)))
                verts.append((q * squash[0] * math.sin(th) * math.cos(ph), q * squash[1] * math.sin(th) * math.sin(ph), q * squash[2] * math.cos(th)))
        for i in range(rings):
            for k in range(sides):
                a, b = i * sides + k, i * sides + (k + 1) % sides
                faces.append((a, a + sides, b + sides, b))
        self.add(paint, verts, faces, at, tint, True)

    def finish(self):
        made = PARTS.setdefault(self.name, [])
        for (name, smooth), (verts, faces, tints) in self.meshes.items():
            data = bpy.data.meshes.new(f"{self.name}-{name}")
            data.from_pydata([tuple(v) for v in verts], [], faces)
            data.materials.append(bpy.data.materials[name])
            layer = data.color_attributes.new("tint", "FLOAT_COLOR", "CORNER")
            flat = [c for f, t in zip(faces, tints) for _ in f for c in (*t, 1.0)]
            layer.data.foreach_set("color", flat)
            data.polygons.foreach_set("use_smooth", [smooth] * len(faces))
            data.update()
            obj = bpy.data.objects.new(data.name, data)
            obj.matrix_world = self.at
            bpy.context.scene.collection.objects.link(obj)
            if name in ("glass", "lamp"):
                obj.lightgroup = "lamps"
            made.append(obj)
        return made


def spin(degrees, axis="Z"):
    return Matrix.Rotation(math.radians(degrees), 4, axis)


def spot(x, y, turn=0.0):
    return Move((x, y, 0)) @ spin(turn)


def shade(low=0.82, high=1.08):
    v = rng.uniform(low, high)
    return (v * rng.uniform(0.97, 1.03), v, v * rng.uniform(0.95, 1.02))


def masonry(kit, wide, high, at, block=0.42, course=0.24, paint="stone", deep=0.1):
    """Blocks in courses on a wall that faces -y, from its lower left corner."""
    rows = max(1, round(high / course))
    step = high / rows
    kit.box("mortar", (wide, deep * 0.6, high), at @ Move((wide / 2, deep * 0.2, high / 2)))
    for j in range(rows):
        x = 0.0
        while x < wide - 0.01:
            w = min(block * rng.uniform(0.7, 1.35), wide - x)
            if wide - x - w < block * 0.4:
                w = wide - x
            out = rng.uniform(0, 0.035)
            kit.box(paint, (w - 0.035, deep, step - 0.035), at @ Move((x + w / 2, -out, (j + 0.5) * step)), shade())
            x += w


def around(kit, w, d, h, z=0.0, **more):
    for wide, deep, turn in ((w, d, 0), (d, w, 90), (w, d, 180), (d, w, 270)):
        masonry(kit, wide, h, spin(turn) @ Move((-wide / 2, -deep / 2, z)), **more)


def window(kit, at, w=0.74, h=0.92, shutters=None, flowers=False):
    """Faces -y, centred."""
    kit.box("glass", (w, 0.06, h), at @ Move((0, -0.02, 0)))
    for sx in (-1, 1):
        kit.box("timber", (0.09, 0.16, h + 0.16), at @ Move((sx * (w / 2 + 0.03), -0.03, 0)), shade(0.9, 1.1))
    for sz in (-1, 1):
        kit.box("timber", (w + 0.16, 0.16, 0.09), at @ Move((0, -0.03, sz * (h / 2 + 0.03))), shade(0.9, 1.1))
    kit.box("timber", (0.05, 0.1, h), at @ Move((0, -0.03, 0)))
    kit.box("timber", (w, 0.1, 0.05), at @ Move((0, -0.03, h * 0.12)))
    if shutters:
        for sx in (-1, 1):
            for k in range(3):
                kit.box(shutters, (0.115, 0.06, h + 0.1), at @ Move((sx * (w / 2 + 0.15 + k * 0.12), -0.07, 0)), shade(0.85, 1.05))
            for sz in (-1, 1):
                kit.box("dark", (0.36, 0.04, 0.06), at @ Move((sx * (w / 2 + 0.27), -0.11, sz * h * 0.3)))
    if flowers:
        kit.box("plank", (w + 0.3, 0.24, 0.18), at @ Move((0, -0.16, -h / 2 - 0.12)))
        blossom(kit, at @ Move((0, -0.18, -h / 2 + 0.02)), w + 0.2)


def blossom(kit, at, wide, deep=0.12, size=0.1):
    for k in range(int(wide / 0.075)):
        u = -wide / 2 + 0.05 + k * 0.075
        kit.ball("leaf", size, at @ Move((u, rng.uniform(-deep, deep), rng.uniform(-0.02, 0.06))), rings=4, sides=6, tint=shade())
        if k % 3 != 1:
            kit.ball(rng.choice(("pink", "yellow", "violet", "sail")), size * 0.72, at @ Move((u, rng.uniform(-deep, deep) - 0.03, rng.uniform(0.08, 0.17))), rings=4, sides=6)


def door(kit, at, w=0.95, h=1.85):
    for k in range(5):
        kit.box("plank", (w / 5 - 0.02, 0.1, h), at @ Move((-w / 2 + (k + 0.5) * w / 5, -0.03, h / 2)), shade(0.8, 1.1))
    for sx in (-1, 1):
        kit.box("timber", (0.13, 0.2, h + 0.1), at @ Move((sx * (w / 2 + 0.06), -0.05, h / 2)))
    kit.box("timber", (w + 0.4, 0.24, 0.15), at @ Move((0, -0.06, h + 0.1)))
    kit.box("stone", (w + 0.4, 0.5, 0.14), at @ Move((0, -0.2, 0.07)))
    kit.ball("gold", 0.05, at @ Move((w * 0.32, -0.12, h * 0.48)))
    kit.box("iron", (0.12, 0.12, 0.05), at @ Move((w / 2 + 0.3, -0.16, h * 0.98)))
    kit.box("lamp", (0.13, 0.13, 0.2), at @ Move((w / 2 + 0.3, -0.16, h * 0.98 - 0.13)))


def tiles(kit, color, at, wide, fall, across=0.3, course=0.36):
    """Rows of roof tiles going down from the origin along -z, lying on a plane that faces -y."""
    rows, n = round(fall / course), round(wide / across)
    for j in range(rows):
        for k in range(-1 if j % 2 else 0, n):
            u = (k + (0.5 if j % 2 else 0.0)) * wide / n
            left, right = max(u, 0), min(u + wide / n, wide)
            if right - left < 0.03:
                continue
            old = shade(0.72, 1.12) if rng.random() > 0.06 else (0.62, 0.66, 0.6)
            kit.box(color, (right - left - 0.018, 0.05, fall / rows * 1.22), at @ Move(((left + right) / 2, -0.045, -(j + 0.5) * fall / rows)) @ spin(-6, "X"), old)


def house(k, x, y, turn, w, d, h, roof, wall):
    at = spot(x, y, turn)
    kit = Kit(f"house{k}-body", at)
    peak = w * 0.62
    walls = "chalk" if wall == "stone" else wall
    kit.box(walls, (w, d, h + 0.1), Move((0, 0, h / 2 + 0.05)))
    for sy in (-1, 1):
        kit.add(walls, [(-w / 2, sy * d / 2, h + 0.1), (w / 2, sy * d / 2, h + 0.1), (0, sy * d / 2, h + peak)], [(0, 1, 2) if sy < 0 else (1, 0, 2)])
    around(kit, w + 0.12, d + 0.12, h if wall == "stone" else 0.62)
    for turned, wide, deep in ((0, w, d), (180, w, d), (90, d, w), (270, d, w)):
        side = spin(turned) @ Move((0, -deep / 2, 0))
        proud = side @ Move((0, -0.09 if wall == "stone" else 0, 0))
        gable = turned in (0, 180)
        for sx in (-1, 1):
            kit.box("timber", (0.2, 0.14, h), side @ Move((sx * (wide / 2 - 0.08), -0.02, h / 2 + 0.1)), shade(0.85, 1.1))
        kit.box("timber", (wide, 0.14, 0.18), side @ Move((0, -0.02, h + 0.02)), shade(0.85, 1.1))
        if gable:
            for sx in (-1, 1):
                kit.box("timber", (0.15, 0.1, peak * 0.62), side @ Move((sx * w * 0.2, -0.02, h + peak * 0.3)) @ spin(sx * 16, "Y"), shade(0.85, 1.1))
            window(kit, side @ Move((0, -0.02, h + peak * 0.42)), 0.6, 0.66, flowers=turned == 0)
            shut = {"red": "green", "blue": "red"}[roof]
            for sx in (-1, 1):
                if turned == 0 or sx > 0:
                    window(kit, proud @ Move((sx * wide * 0.3, -0.02, h * 0.6)), 0.66, 0.86, shut, turned == 0)
            if turned == 0:
                door(kit, proud @ Move((0, -0.02, 0)))
        else:
            if wall != "stone":
                kit.box("timber", (0.16, 0.12, h - 0.6), side @ Move((0, -0.02, h / 2 + 0.3)), shade(0.85, 1.1))
                for sx in (-1, 1):
                    kit.box("timber", (0.12, 0.1, h * 0.74), side @ Move((sx * wide * 0.42, -0.02, h * 0.62)) @ spin(-sx * 24, "Y"), shade(0.85, 1.1))
            for sx in (-1, 1):
                window(kit, proud @ Move((sx * wide * 0.23, -0.02, h * 0.6)), 0.66, 0.86, {"red": "green", "blue": "red"}[roof] if wall == "stone" else None, sx > 0)
    kit.finish()

    kit = Kit(f"house{k}-roof", at)
    over, lip = 0.38, 0.35
    long = d + 2 * lip
    fall = over * peak / (w / 2)
    run = math.hypot(w / 2 + over, peak + fall)
    tilt = math.degrees(math.atan2(w / 2 + over, peak + fall))
    for sx, turned in ((1, 90), (-1, 270)):
        plane = Move((0, 0, h + peak + 0.1)) @ spin(turned) @ spin(-tilt, "X")
        kit.box("dark", (long, 0.1, run), plane @ Move((0, 0.05, -run / 2)))
        tiles(kit, roof, plane @ Move((-long / 2, 0, 0)), long, run)
        for sy in (-1, 1):
            kit.box("timber", (0.1, 0.2, run), plane @ Move((sy * long / 2, 0.02, -run / 2)), shade(0.95, 1.15))
    for k2 in range(round(long / 0.4)):
        kit.box(roof, (0.3, 0.36, 0.14), Move((0, -long / 2 + 0.2 + k2 * long / round(long / 0.4), h + peak + 0.17)), shade(0.7, 1.0))
    kit.finish()


def tower(x, y):
    at = spot(x, y)
    kit = Kit("tower-body", at)
    w = 3.9
    kit.box("cream", (w, w, 8), Move((0, 0, 4)))
    around(kit, w + 0.4, w + 0.4, 1.5, block=0.6, course=0.32, deep=0.2)
    for turn in (0, 90, 180, 270):
        side = spin(turn) @ Move((0, -w / 2, 0))
        for sx in (-1, 1):
            for j in range(16):
                wide = 0.62 if j % 2 else 0.42
                kit.box("stone", (wide, 0.14, 0.37), side @ Move((sx * (w / 2 - wide / 2 + 0.05), -0.03, 1.7 + j * 0.4)), shade())
        for z in (3.9, 7.5):
            kit.box("timber", (w + 0.3, 0.3, 0.24), side @ Move((0, -0.06, z)), shade(0.9, 1.1))
        dial = side @ Move((0, -0.05, 5.75)) @ spin(90, "X")
        kit.lathe("gold", [(1.22, 0), (1.22, 0.16)], dial, 28, smooth=False)
        kit.lathe("sail", [(1.06, 0.12), (1.06, 0.18)], dial, 28, smooth=False)
        for n in range(12):
            a = math.pi * n / 6
            kit.box("dark", (0.07, 0.05, 0.2 if n % 3 == 0 else 0.11), side @ Move((math.sin(a) * 0.88, -0.25, 5.75 + math.cos(a) * 0.88)) @ spin(math.degrees(a), "Y"))
        for a, long in ((-62, 0.5), (12, 0.8)):
            kit.box("iron", (0.09, 0.05, long), side @ spin(0) @ Move((0, -0.28, 5.75)) @ spin(a, "Y") @ Move((0, 0, long / 2 - 0.06)))
        window(kit, side @ Move((0, -0.02, 2.85)), 0.66, 1.1, None, True)
        if turn == 0:
            door(kit, side @ Move((0, -0.14, 0)), 1.15, 2.0)
    kit.finish()
    kit = Kit("tower-cap", at)
    half, high = 2.33, 5.6
    run, tilt = math.hypot(half, high), math.degrees(math.atan2(half, high))
    for turn in (0, 90, 180, 270):
        plane = Move((0, 0, 13.4)) @ spin(turn) @ spin(-tilt, "X")
        rows = 18
        for j in range(rows):
            z0, z1 = run * j / rows, run * (j + 1) / rows
            wide = 2 * half * z1 / run
            n = max(1, round(wide / 0.3))
            kit.add("dark", [(-half * z0 / run, 0.03, -z0), (half * z0 / run, 0.03, -z0), (half * z1 / run, 0.03, -z1), (-half * z1 / run, 0.03, -z1)], [(3, 2, 1, 0)], plane)
            for k in range(n):
                kit.box("blue", (wide / n - 0.02, 0.05, (z1 - z0) * 1.2), plane @ Move((-wide / 2 + (k + 0.5) * wide / n, -0.03, -(z0 + z1) / 2)) @ spin(-6, "X"), shade(0.72, 1.12))
    kit.finish()


def arch(k, x, y, turn, width, height):
    kit = Kit(f"arch{k}-body", spot(x, y, turn))
    for s in (-1, 1):
        base = Move((s * (width / 2 + 0.55), 0, 0))
        for wide, deep, way in ((1.0, 1.1, 0), (1.1, 1.0, 90), (1.0, 1.1, 180), (1.1, 1.0, 270)):
            masonry(kit, wide, height + 0.8, base @ spin(way) @ Move((-wide / 2, -deep / 2, 0)), block=0.45, course=0.32)
        kit.box("stone", (1.26, 1.36, 0.2), base @ Move((0, 0, height + 0.9)), shade(0.95, 1.1))
    ring = T.arch_ring(width, height, 11)
    for (ax, az), (bx, bz) in zip(ring[:-1], ring[1:]):
        a = math.degrees(math.atan2(bz - az, bx - ax))
        kit.box("stone", (math.hypot(bx - ax, bz - az) - 0.03, 1.12, 0.36), Move(((ax + bx) / 2, 0, (az + bz) / 2)) @ spin(-a, "Y") @ Move((0, 0, 0.18)), shade(0.8, 1.12))
        x0, x1, low = min(ax, bx), max(ax, bx), min(az, bz) + 0.2
        kit.box("chalk", (x1 - x0, 0.9, height + 0.9 - low), Move(((ax + bx) / 2, 0, (height + 0.9 + low) / 2)), 0.94)
    kit.box("stone", (width + 0.05, 1.2, 0.18), Move((0, 0, height + 0.95)), shade(0.95, 1.1))
    for n in range(round(width / 0.62)):
        kit.box("stone", (0.36, 1.0, 0.42), Move((-width / 2 + 0.31 + n * width / round(width / 0.62), 0, height + 1.24)), shade())
    for sy in (-1, 1):
        kit.box("red", (0.7, 0.05, 1.2), Move((0, sy * 0.6, height + 0.42)))
        kit.lathe("gold", [(0.2, 0), (0.2, 0.03)], Move((0, sy * 0.63, height + 0.5)) @ spin(90 * sy, "X"), 20)
    kit.finish()


def stall(k, x, y, turn, cloth):
    at = spot(x, y, turn)
    kit = Kit(f"stall{k}-body", at)
    for n in range(9):
        kit.box("plank", (2.4 / 9 - 0.015, 0.06, 0.86), Move((-1.2 + (n + 0.5) * 2.4 / 9, -0.4, 0.45)), shade(0.8, 1.12))
    for sx in (-1, 1):
        for n in range(3):
            kit.box("plank", (0.06, 0.8 / 3 - 0.015, 0.86), Move((sx * 1.2, -0.4 + (n + 0.5) * 0.27, 0.45)), shade(0.8, 1.1))
        kit.box("timber", (0.1, 0.1, 2.05), Move((sx * 1.38, -0.42, 1.02)))
        kit.box("timber", (0.1, 0.1, 2.5), Move((sx * 1.38, 0.72, 1.25)))
    kit.box("timber", (2.56, 0.98, 0.09), Move((0, 0, 0.9)))
    kit.box("timber", (2.9, 0.08, 0.1), Move((0, 0.72, 2.42)))
    for n in range(5):
        box = Move((-1.0 + n * 0.5, -0.05, 1.0)) @ spin(14, "X")
        kit.box("plank", (0.46, 0.6, 0.14), box, shade(0.9, 1.1))
        color = ("pink", "yellow", "red", "green", "violet")[(n + k) % 5]
        for i in range(12):
            kit.ball(color, 0.085, box @ Move((-0.15 + (i % 3) * 0.15, -0.2 + (i // 3) * 0.135, 0.1)), rings=5, sides=8, tint=shade(0.85, 1.1))
    kit.finish()
    kit = Kit(f"stall{k}-cloth", at)
    for n in range(8):
        a, b = -1.55 + n * 3.1 / 8, -1.55 + (n + 1) * 3.1 / 8
        color = cloth if n % 2 == 0 else "sail"
        kit.add(color, [(a, -1.08, 1.98), (b, -1.08, 1.98), (b, 0.95, 2.62), (a, 0.95, 2.62)], [(0, 1, 2, 3), (3, 2, 1, 0)])
        kit.add(color, [(a, -1.08, 1.98), (b, -1.08, 1.98), (b, -1.1, 1.8), ((a + b) / 2, -1.1, 1.7), (a, -1.1, 1.8)], [(0, 1, 2, 3, 4)], None, 0.95)
    kit.finish()


def planter(k, x, y, turn, long):
    kit = Kit(f"planter{k}", spot(x, y, turn))
    for wide, deep, way in ((long, 0.7, 0), (0.7, long, 90), (long, 0.7, 180), (0.7, long, 270)):
        masonry(kit, wide, 0.5, spin(way) @ Move((-wide / 2, -deep / 2, 0)), block=0.36, course=0.25)
    kit.box("earth", (long - 0.1, 0.6, 0.1), Move((0, 0, 0.42)))
    for sy in (-0.2, 0.02, 0.22):
        blossom(kit, Move((0, sy, 0.56)), long - 0.1, 0.08, 0.13)
    kit.finish()


def crate(k, x, y, turn, size):
    kit = Kit(f"crate{k}", spot(x, y, turn))
    for way in ((0, "X"), (90, "Z"), (180, "Z"), (270, "Z"), (-90, "X")):
        side = Move((0, 0, size / 2)) @ spin(*way) @ Move((0, -size / 2, 0))
        for n in range(4):
            kit.box("plank", (size - 0.03, 0.05, size / 4 - 0.015), side @ Move((0, 0.02, -size / 2 + (n + 0.5) * size / 4)), shade(0.8, 1.12))
        for s in (-1, 1):
            kit.box("timber", (0.12, 0.05, size), side @ Move((s * (size / 2 - 0.06), -0.02, 0)))
            kit.box("timber", (size, 0.05, 0.12), side @ Move((0, -0.02, s * (size / 2 - 0.06))))
        kit.box("timber", (0.11, 0.05, size * 1.25), side @ Move((0, -0.015, 0)) @ spin(45, "Y"))
    kit.finish()


def fence(k, a, b):
    (ax, ay), (bx, by) = a, b
    long = math.dist(a, b)
    kit = Kit(f"fence{k}", spot((ax + bx) / 2, (ay + by) / 2, math.degrees(math.atan2(by - ay, bx - ax))))
    for way in (0, 180):
        masonry(kit, long, 0.8, spin(way) @ Move((-long / 2, -0.22, 0)), block=0.4, course=0.22)
    kit.box("stone", (long, 0.56, 0.1), Move((0, 0, 0.84)))
    for n in range(int(long / 0.16)):
        kit.ball("leaf" if n % 3 else "leaf2", rng.uniform(0.3, 0.42), Move((-long / 2 + n * 0.16, rng.uniform(-0.1, 0.1), rng.uniform(1.05, 1.3))), lumps=0.1, seed=n, tint=shade(0.8, 1.1))
        if n % 3 == 0:
            for side in (-1, 1):
                kit.ball(rng.choice(("pink", "sail", "yellow")), 0.08, Move((-long / 2 + n * 0.16, side * rng.uniform(0.36, 0.44), rng.uniform(1.0, 1.5))), rings=4, sides=6)
    kit.finish()


def bunting(k, a, b):
    (ax, ay), (bx, by) = a, b
    long = math.dist(a, b)
    kit = Kit(f"bunting{k}", spot((ax + bx) / 2, (ay + by) / 2, math.degrees(math.atan2(by - ay, bx - ax))))
    n = int(long / 0.46)
    sag = lambda u: 4.8 - 1.1 * 4 * u * (1 - u)
    for i in range(n):
        u, v = i / n, (i + 1) / n
        x0, x1, z0, z1 = -long / 2 + u * long, -long / 2 + v * long, sag(u), sag(v)
        kit.add("dark", [(x0, 0, z0), (x1, 0, z1), (x1, 0, z1 - 0.04), (x0, 0, z0 - 0.04)], [(0, 1, 2, 3)])
        kit.add(("red", "yellow", "blue", "sail", "green")[i % 5], [(x0 + 0.04, 0, z0 - 0.02), (x1 - 0.04, 0, z1 - 0.02), ((x0 + x1) / 2, 0, (z0 + z1) / 2 - 0.5)], [(0, 1, 2)])
    kit.finish()


def crown(kit, at, r, seed, tall=1.0, color="leaf"):
    """A crown of leaf clumps over a dark core."""
    q = random.Random(seed)
    kit.ball(color, r * 0.86, at, (1, 1, tall), 0.05, seed, 10, 16, 0.55)
    for n in range(110):
        z = 1 - 2 * (n + 0.5) / 110
        a = n * 2.399963
        s = math.sqrt(1 - z * z)
        lit = 0.72 + 0.3 * (z + 1) / 2 + q.uniform(-0.1, 0.1)
        kit.ball(color, r * q.uniform(0.2, 0.29), at @ Move((s * math.cos(a) * r * 0.83, s * math.sin(a) * r * 0.83, z * r * 0.83 * tall)), (1, 1, 0.8), 0.12, n, 5, 7, lit)


def tree(name, x, y, scale):
    kit = Kit(f"tree-{name}", Move((x, y, 0)) @ Matrix.Scale(scale, 4))
    kit.lathe("bark", [(0.34, 0), (0.2, 0.5), (0.17, 2.0)], sides=10)
    if name == "tall":
        crown(kit, Move((0, 0, 3.05)), 0.98, 4, 2.15)
    else:
        crown(kit, Move((0, 0, 2.95)), 1.4, 1, 0.92)
        crown(kit, Move((1.05, 0.2, 2.35)), 0.85, 2, 0.9)
        crown(kit, Move((-1.0, -0.3, 2.45)), 0.8, 3, 0.9)
    return kit.finish()


def lantern(x, y):
    kit = Kit("lantern", Move((x, y, 0)))
    kit.lathe("iron", [(0.2, 0), (0.2, 0.1), (0.1, 0.2), (0.06, 0.4), (0.05, 1.8), (0.13, 1.86), (0.13, 1.9)], sides=10)
    kit.lathe("lamp", [(0.12, 1.9), (0.2, 2.28)], sides=6, smooth=False)
    for n in range(6):
        a = math.pi * n / 3
        kit.box("iron", (0.03, 0.03, 0.42), Move((math.cos(a) * 0.165, math.sin(a) * 0.165, 2.09)) @ spin(math.degrees(a)) @ spin(12, "Y"))
    kit.lathe("iron", [(0.3, 2.28), (0.17, 2.42), (0.05, 2.5), (0.05, 2.56), (0.01, 2.64)], sides=6, smooth=False)
    return kit.finish()


def barrel(x, y):
    kit = Kit("barrel", spot(x, y, 20))
    for n in range(14):
        a = 2 * math.pi * n / 14
        slat = [(0.31, 0.02), (0.385, 0.28), (0.4, 0.45), (0.385, 0.62), (0.31, 0.9)]
        verts = [(r * math.cos(a + s * 0.215), r * math.sin(a + s * 0.215), z) for r, z in slat for s in (-1, 1)]
        kit.add("plank", verts, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(4)], None, shade(0.78, 1.12))
    for z, r in ((0.2, 0.375), (0.7, 0.375)):
        kit.lathe("iron", [(r, z - 0.035), (r + 0.015, z + 0.035)], sides=20)
    kit.lathe("dark", [(0.3, 0.0), (0.3, 0.84)], sides=16)
    return kit.finish()


def fountain():
    kit = Kit("fountain")
    n = 20
    for ring, (r, z, h) in enumerate(((1.95, 0, 0.32), (1.95, 0.32, 0.26))):
        for k in range(n):
            a = 2 * math.pi * (k + ring / 2) / n
            kit.box("stone", (2 * math.pi * r / n - 0.03, 0.3, h - 0.02), spin(math.degrees(a)) @ Move((0, -r + 0.05, z + h / 2)), shade())
    for k in range(n):
        kit.box("stone", (2 * math.pi * 2.0 / n - 0.02, 0.44, 0.1), spin(360 * k / n) @ Move((0, -1.93, 0.63)), shade(0.95, 1.12))
    kit.lathe("water", [(1.8, 0.46), (0.02, 0.48)], sides=32, caps=False)
    kit.lathe("stone", [(0.5, 0.2), (0.34, 0.5), (0.22, 1.3), (0.95, 1.62), (1.02, 1.76), (0.8, 1.74), (0.2, 1.66)], sides=20)
    kit.lathe("stone", [(0.17, 1.6), (0.13, 2.3), (0.46, 2.48), (0.5, 2.56), (0.38, 2.56)], sides=16)
    kit.ball("gold", 0.2, Move((0, 0, 2.85)))
    kit.lathe("fall", [(1.29, 0.46), (1.22, 1.1), (0.98, 1.74)], sides=32, caps=False, tint=(0.62, 0.78, 0.92))
    kit.lathe("fall", [(0.77, 1.74), (0.7, 2.2), (0.48, 2.55)], sides=24, caps=False, tint=(0.62, 0.78, 0.92))
    for k in range(26):
        a = 2 * math.pi * k / 26
        for r0, z0, r1, z1 in ((1.0, 1.74, 1.3, 0.48), (0.5, 2.56, 0.78, 1.74)):
            arc = [(r0 + (r1 - r0) * math.sqrt(t), z0 + (z1 - z0) * t * t * 0.5 + (z1 - z0) * t * 0.5) for t in (0, 0.2, 0.45, 0.7, 1)]
            s = 0.075 / r0 if r0 > 0.9 else 0.09
            verts = [(r * math.cos(a + i * s), r * math.sin(a + i * s), z) for r, z in arc for i in (-1, 1)]
            kit.add("fall", verts, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(4)], None, shade(0.85, 1.1))
    return kit.finish()


def ground():
    """Flagstones laid by hand, on grass."""
    kit = Kit("ground")
    kit.add("grass", [(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [(0, 1, 2, 3)])
    paved = [(-13.0, -11.0, 11.2, 10.6), (-0.6, -23.0, 3.8, -10.8), (11.0, -4.4, 20.6, 0.0)]
    inside = lambda x, y: any(w <= x <= e and s <= y <= n for w, s, e, n in paved) and all(T.clear((x, y), one) > 0.05 for one in T.HOUSES)
    kit.add("mortar", [], [])
    y = -23.0
    while y < 10.6:
        deep = rng.uniform(0.7, 1.1)
        x = -13.0
        while x < 20.6:
            w = rng.uniform(0.7, 1.7)
            cx, cy = x + w / 2, y + deep / 2
            if inside(cx, cy) and math.hypot(cx, cy) > 4.7:
                edge = not (inside(cx - 1.3, cy) and inside(cx + 1.3, cy) and inside(cx, cy - 1.1) and inside(cx, cy + 1.1))
                if not edge or rng.random() < 0.72:
                    kit.box("mortar" if not edge else "blade", (w, deep, 0.012), Move((cx, cy, 0.006)), 1.0 if not edge else 0.8)
                    flag(kit, cx, cy, w - 0.07, deep - 0.07)
            x += w
        y += deep
    for r0, r1, n in ((1.9, 2.9, 14), (2.9, 3.8, 20), (3.8, 4.75, 26)):
        for k in range(n):
            a, b = 2 * math.pi * k / n + 0.013, 2 * math.pi * (k + 1) / n - 0.013
            q0, q1 = r0 + 0.035, r1 - 0.035
            verts = [(r * math.cos(t), r * math.sin(t), 0.05) for r, t in ((q0, a), (q1, a), (q1, (a + b) / 2), (q1, b), (q0, b), (q0, (a + b) / 2))]
            v = shade(0.78, 1.06)
            kit.add("slab" if r0 != 2.9 else "stone", verts, [(0, 1, 2, 3, 4, 5)], None, v if r0 != 2.9 else tuple(c * 1.05 for c in v))
    kit.lathe("mortar", [(4.8, 0.0), (4.8, 0.014)], sides=48)
    for _ in range(2600):
        x, y = rng.uniform(-20, 21), rng.uniform(-24, 20)
        if inside(x, y) or any(T.clear((x, y), one) < 0.1 for one in T.HOUSES):
            continue
        if rng.random() < 0.3:
            kit.ball(rng.choice(("sail", "yellow", "pink")), 0.055, Move((x, y, 0.06)), rings=4, sides=6)
        else:
            for _ in range(4):
                a = rng.uniform(0, 6.3)
                kit.add("blade", [(x, y, 0.0), (x + 0.05, y + 0.04, 0.0), (x + 0.2 * math.cos(a), y + 0.2 * math.sin(a), 0.16)], [(0, 1, 2)], None, shade(0.7, 1.15))
    mud(kit, *T.MUD)
    return kit.finish()


def mud(kit, x, y, r):
    """A wallow with a wavy edge, ripples, trotter prints and what is left of dinner."""
    pick = random.Random(11)
    n = 72
    wave = lambda a: 1 + 0.07 * math.sin(3 * a + 1) + 0.05 * math.sin(5 * a + 2.2) + 0.025 * math.sin(11 * a)
    ring = lambda q, z: [(x + q * r * wave(a) * math.cos(a), y + q * r * wave(a) * math.sin(a), z) for a in (2 * math.pi * k / n for k in range(n))]
    band = [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)]
    kit.add("mud", ring(1.06, 0.052) + ring(0.93, 0.1), band, None, 0.72, True)
    kit.add("mud", ring(0.93, 0.1) + ring(0.84, 0.07), band, None, 1.25, True)
    kit.add("mud", ring(0.84, 0.07), [tuple(range(n))])
    for _ in range(26):
        a, q = pick.uniform(0, 6.3), math.sqrt(pick.random()) * 1.35
        kit.ball("mud", pick.uniform(0.1, 0.34), Move((x + q * math.cos(a), y + q * math.sin(a), 0.07)), (1.5, 1, 0.12), 0.12, pick.randrange(99), tint=pick.uniform(0.75, 1.5))
    for _ in range(9):
        a, q = pick.uniform(0, 6.3), math.sqrt(pick.random()) * 1.1
        kit.ball("slop", pick.uniform(0.1, 0.22), Move((x + q * math.cos(a), y + q * math.sin(a), 0.09)), (1.3, 1, 0.14), 0.15, pick.randrange(99), tint=pick.uniform(0.9, 1.4))
    for paint, size, squash in [("leaf2", 0.15, (1.3, 1, 0.25))] * 7 + [("red", 0.085, (1, 1, 0.8))] * 6 + [("yellow", 0.07, (2.6, 0.8, 0.7))] * 5 + [("sail", 0.08, (1.2, 1, 0.7))] * 4 + [("violet", 0.1, (1, 1, 0.8))] * 3:
        a, q = pick.uniform(0, 6.3), 0.2 + math.sqrt(pick.random()) * 1.3
        kit.ball(paint, size, Move((x + q * math.cos(a), y + q * math.sin(a), 0.12)) @ spin(pick.uniform(0, 180)), squash, 0.08, pick.randrange(99), 6, 9, pick.uniform(0.85, 1.1))
    for _ in range(26):
        a, q = pick.uniform(0, 6.3), pick.uniform(2.05, 3.0)
        at = Move((x + q * math.cos(a), min(y + q * math.sin(a), -0.2), 0.053)) @ spin(pick.uniform(0, 360))
        for side in (-1, 1):
            kit.ball("mud", 0.055, at @ Move((0.045 * side, 0, 0)), (0.7, 1.5, 0.1), rings=4, sides=8)


def flag(kit, x, y, w, d):
    j = lambda: rng.uniform(-0.035, 0.035)
    c = min(w, d) * 0.12
    verts = [(x - w / 2 + c + j(), y - d / 2), (x + w / 2 - c + j(), y - d / 2), (x + w / 2, y - d / 2 + c), (x + w / 2, y + d / 2 - c), (x + w / 2 - c, y + d / 2), (x - w / 2 + c + j(), y + d / 2), (x - w / 2, y + d / 2 - c), (x - w / 2, y - d / 2 + c)]
    v = shade(0.74, 1.08)
    if rng.random() < 0.22:
        v = tuple(a * b for a, b in zip(v, (0.86, 0.92, 1.12)))
    kit.add("slab", [(a, b, 0.05) for a, b in verts] + [(a, b, 0) for a, b in verts], [tuple(range(8))] + [(k + 8, (k + 1) % 8 + 8, (k + 1) % 8, k) for k in range(8)], None, v)


LIGHTS = ("morning", "evening", "sky", "lamps")


def light_up(scene):
    layer = bpy.context.view_layer
    for name in LIGHTS:
        layer.lightgroups.add(name=name)
    scene.world = bpy.data.worlds.new("world")
    scene.world.use_nodes = True
    scene.world.lightgroup = "sky"
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (1, 1, 1, 1)
    for name, way in (("morning", (0.62, -0.68, 0.95)), ("evening", (-0.92, -0.22, 0.42))):
        sun = bpy.data.objects.new(name, bpy.data.lights.new(name, "SUN"))
        sun.data.energy = math.pi
        sun.data.angle = 0.02
        sun.rotation_mode = "QUATERNION"
        sun.rotation_quaternion = Vector(way).to_track_quat("Z", "Y")
        sun.lightgroup = name
        scene.collection.objects.link(sun)
    for x, y in T.LANTERNS:
        lamp(scene, (x, y, 2.05), 62, 0xFFC26B, 0.14)
    for k, (x, y, turn, w, d, h, *_) in enumerate(T.HOUSES):
        p = spot(x, y, turn) @ Vector((0.8, -d / 2 - 0.6, 1.9))
        lamp(scene, p, 26, 0xFFB55C, 0.1)
    lamp(scene, (0, 0, 0.8), 30, 0x7FD4FF, 0.3)
    for k in range(4):
        a = math.pi / 2 * k
        lamp(scene, (T.TOWER[0] + math.sin(a) * 3.4, T.TOWER[1] - math.cos(a) * 3.4, 4.6), 60, 0xFFC26B, 0.3)


def lamp(scene, at, watts, color, size):
    data = bpy.data.lights.new("lamp", "POINT")
    data.energy, data.color, data.shadow_soft_size = watts, linear(color)[:3], size
    obj = bpy.data.objects.new("lamp", data)
    obj.location = at
    obj.lightgroup = "lamps"
    scene.collection.objects.link(obj)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    for name, spec in PAINTS.items():
        paint(name, *spec)
    ground()
    for k, one in enumerate(T.HOUSES):
        house(k, *one)
    tower(*T.TOWER)
    for k, one in enumerate(T.ARCHES):
        arch(k, *one)
    for k, one in enumerate(T.STALLS):
        stall(k, *one)
    for k, one in enumerate(T.PLANTERS):
        planter(k, *one)
    for k, one in enumerate(T.CRATES):
        crate(k, *one)
    for k, one in enumerate(T.FENCES):
        fence(k, *one)
    for k, one in enumerate(T.BUNTING):
        bunting(k, *one)
    fountain()
    for x, y, name, scale in T.TREES:
        tree(name, x, y, scale)
    for one in T.LANTERNS:
        for obj in lantern(*one):
            obj.visible_shadow = obj.data.materials[0].name != "lamp"
    for one in T.BARRELS:
        barrel(*one)


def cycles(samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    scene.cycles.device = "GPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 3
    scene.render.use_persistent_data = True
    scene.view_settings.view_transform = "Standard"
    cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    return scene, cam


def straight_on(cam, o, u, v, reach):
    o, u, v = Vector(o), Vector(u), Vector(v)
    right, up = u.normalized(), -v.normalized()
    out = right.cross(up)
    turn = Matrix((right, up, out)).transposed().to_4x4()
    cam.matrix_world = Move(o + u / 2 + v / 2 + out * (reach[0] + 0.05)) @ turn
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = max(u.length, v.length)
    cam.data.clip_start, cam.data.clip_end = 0.05, 0.05 + reach[0] + reach[1]


def jobs():
    """Every picture to take, with its size in pixels before supersampling."""
    out = json.loads((T.OUT / "faces.json").read_text())
    return out


SUPER = 3


def pictures():
    shard, shards, only = int(ARGS[1]), int(ARGS[2]), ARGS[3:]
    build()
    scene, cam = cycles(48)
    light_up(scene)
    layer = bpy.context.view_layer
    layer.use_pass_diffuse_color = True
    scene.render.film_transparent = True
    scene.render.image_settings.media_type = "MULTI_LAYER_IMAGE"
    scene.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"
    scene.render.image_settings.color_depth = "16"
    folder = T.OUT / "raw"
    folder.mkdir(parents=True, exist_ok=True)
    solid = [(name, obj) for name, objs in PARTS.items() for obj in objs]
    for n, job in enumerate(jobs()):
        path = folder / f"{job['name']}.exr"
        if n % shards != shard or (only and job["name"] not in only) or (not only and path.exists()):
            continue
        for name, obj in solid:
            obj.visible_camera = name in job["parts"] and (not job.get("near") or math.dist(obj.matrix_world.translation[:2], job["near"]) < 0.1)
        straight_on(cam, job["o"], job["u"], job["v"], job["reach"])
        scene.render.resolution_x, scene.render.resolution_y = (n * job.get("super", SUPER) for n in job["size"])
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    mode = ARGS[0]
    if mode == "pictures":
        pictures()
    elif mode == "still":
        build()
        scene, cam = cycles(96)
        light_up(scene)
        bpy.data.objects["evening"].hide_render = True
        for obj in bpy.data.objects:
            if obj.type == "LIGHT" and obj.name.startswith("lamp"):
                obj.hide_render = True
        next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (0.42, 0.6, 1.0, 1)
        scene.cycles.use_denoising = True
        x, y, z, heading, tilt = map(float, ARGS[1].split(","))
        cam.matrix_world = Move((x, y, z)) @ spin(-heading) @ spin(90 + tilt, "X")
        cam.data.sensor_width, cam.data.lens = 36, T.FOCAL / 466 * 36
        scene.render.resolution_x = scene.render.resolution_y = 932
        T.OUT.mkdir(parents=True, exist_ok=True)
        scene.render.filepath = str(T.OUT / f"{ARGS[2]}.png")
        bpy.ops.render.render(write_still=True)
    elif mode == "save":
        build()
        scene, cam = cycles(128)
        light_up(scene)
        bpy.ops.wm.save_as_mainfile(filepath=str(T.OUT / "town.blend"))
