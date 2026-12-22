"""Models the level in Blender and renders what the tile codec needs for each keyframe.

blender -b --factory-startup --python demos/tilewind/art/scene.py -- save
blender -b --factory-startup --python demos/tilewind/art/scene.py -- camera
blender -b --factory-startup --python demos/tilewind/art/scene.py -- frames SHARD SHARDS [every]
blender -b --factory-startup --python demos/tilewind/art/scene.py -- still NAME map|FRAME,FRAME [size]

`camera` pulls the camera of each keyframe in front of whatever blocks its view of Pip, and deletes the passes that went stale.
It also writes lights.json, where the lamps and crystals are.
`frames` writes material, position, normal and light passes to out/tilewind/raw/NNNN.exr.
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

OUT = Path(__file__).resolve().parents[3] / "out" / "tilewind"
ARGS = sys.argv[sys.argv.index("--") + 1:]
WORLD = np.load(OUT / "world.npz")
LEVEL = json.loads((OUT / "level.json").read_text())
GROUND, AXIS, PATH = WORLD["ground"], WORLD["axis"], WORLD["path"]
CELL = AXIS[1] - AXIS[0]
rng = random.Random(11)

# The order is the material index the renderer writes. codec.py has the same list.
MATERIALS = [
    ("sky", 0x6FB7F0), ("terrain", 0x5FB536), ("water", 0x2F8FD0), ("fall", 0xBFE8FF), ("foam", 0xF4FCFF),
    ("leaf", 0x3F9A3A), ("leaf2", 0x7CBF3A), ("pine", 0x2B7350), ("bark", 0x7A5233), ("wood", 0xA8743F),
    ("plaster", 0xF3E6C8), ("roof", 0xD8502F), ("roof2", 0x4C6FB8), ("stone", 0x9C978C), ("rock", 0x9A7F62),
    ("window", 0xFFD777), ("lamp", 0xFFE7A0), ("iron", 0x3A3F4A), ("cave", 0x6A5A78), ("crystalA", 0x54E0F0),
    ("crystalB", 0xC070FF), ("crystalC", 0xFFB347), ("cloud", 0xFFFFFF), ("pad", 0xFFF0A0), ("flowerA", 0xFF6A8A),
    ("flowerB", 0xFFE14A), ("sail", 0xFBF4E4), ("stripe", 0xE04545), ("island", 0x5FB536), ("beacon", 0xFFF3C0),
]
HOMES = [(27.8, -2.8, 80, 4.2, 5, 2.5, "roof"), (24.5, -10.6, 40, 3.8, 4.4, 2.3, "roof2"), (9.5, -5.0, -20, 4, 4.8, 2.4, "roof"),
         (13, 6.6, -160, 3.6, 4.4, 2.2, "roof2"), (21.5, 6.6, 165, 4.4, 5, 2.8, "roof"), (18.5, -14.6, 150, 3.6, 4.2, 2.2, "roof")]
INDEX = {name: i for i, (name, _) in enumerate(MATERIALS)}
lights = []


def ground_at(x, y):
    fx, fy = (x + AXIS[-1]) / CELL, (y + AXIS[-1]) / CELL
    n = len(AXIS) - 1.001
    fx, fy = min(max(fx, 0), n), min(max(fy, 0), n)
    i, j = int(fx), int(fy)
    u, v = fx - i, fy - j
    return float((GROUND[j, i] * (1 - u) + GROUND[j, i + 1] * u) * (1 - v) + (GROUND[j + 1, i] * (1 - u) + GROUND[j + 1, i + 1] * u) * v)


def path_at(x, y):
    i, j = int(round((x + AXIS[-1]) / CELL)), int(round((y + AXIS[-1]) / CELL))
    return float(PATH[min(max(j, 0), len(AXIS) - 1), min(max(i, 0), len(AXIS) - 1)])


def linear(color):
    out = []
    for shift in (16, 8, 0):
        c = ((color >> shift) & 255) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def make_materials(preview):
    for name, color in MATERIALS[1:]:
        m = bpy.data.materials.new(name)
        m.pass_index = INDEX[name]
        m.use_nodes = True
        bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        glows = name in ("window", "lamp", "crystalA", "crystalB", "crystalC", "beacon", "pad")
        bsdf.inputs["Base Color"].default_value = linear(color) if preview else (0.5, 0.5, 0.5, 1)
        bsdf.inputs["Roughness"].default_value = 1.0
        bsdf.inputs["Specular IOR Level"].default_value = 0.0
        if preview and glows:
            bsdf.inputs["Emission Color"].default_value = linear(color)
            bsdf.inputs["Emission Strength"].default_value = 2.5
        if preview and name in ("terrain", "island"):
            tree = m.node_tree
            geo = tree.nodes.new("ShaderNodeNewGeometry")
            check = tree.nodes.new("ShaderNodeTexChecker")
            check.inputs["Scale"].default_value = 0.4
            check.inputs["Color1"].default_value = linear(0x74C53C)
            check.inputs["Color2"].default_value = linear(0x4FA233)
            tree.links.new(geo.outputs["Position"], check.inputs["Vector"])
            up = tree.nodes.new("ShaderNodeSeparateXYZ")
            tree.links.new(geo.outputs["Normal"], up.inputs[0])
            steep = tree.nodes.new("ShaderNodeMath")
            steep.operation = "LESS_THAN"
            steep.inputs[1].default_value = 0.68
            tree.links.new(up.outputs[2], steep.inputs[0])
            mix = tree.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            sockets = [s for s in mix.inputs if s.enabled]
            tree.links.new(steep.outputs[0], sockets[0])
            tree.links.new(check.outputs[0], sockets[1])
            sockets[2].default_value = linear(0x9A7F62)
            tree.links.new(next(s for s in mix.outputs if s.enabled), bsdf.inputs["Base Color"])


def mesh(name, verts, faces, material, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces])
    data.materials.append(bpy.data.materials[material])
    if smooth:
        data.polygons.foreach_set("use_smooth", [True] * len(data.polygons))
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return obj


class Kit:
    """Collects simple solids per material, then makes one mesh of each."""

    def __init__(self, name):
        self.name = name
        self.parts = {}

    def add(self, material, verts, faces, at=None, smooth=False):
        vs, fs = self.parts.setdefault((material, smooth), ([], []))
        base = len(vs)
        vs.extend((at @ Vector(v)) if at else Vector(v) for v in verts)
        fs.extend(tuple(i + base for i in f) for f in faces)

    def box(self, material, size, at):
        x, y, z = (s / 2 for s in size)
        verts = [(sx * x, sy * y, sz * z) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
        self.add(material, verts, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], at)

    def lathe(self, material, profile, at, sides=12, smooth=True, caps=True):
        verts, faces = [], []
        for r, z in profile:
            verts += [(r * math.cos(2 * math.pi * k / sides), r * math.sin(2 * math.pi * k / sides), z) for k in range(sides)]
        for i in range(len(profile) - 1):
            for k in range(sides):
                a, b = i * sides + k, i * sides + (k + 1) % sides
                faces.append((a, b, b + sides, a + sides))
        if caps:
            faces.append(tuple(range(sides))[::-1])
            faces.append(tuple(range((len(profile) - 1) * sides, len(profile) * sides)))
        self.add(material, verts, faces, at, smooth)

    def ball(self, material, radius, at, squash=(1, 1, 1), lumps=0.0, seed=0, rings=9, sides=14):
        r = random.Random(seed)
        phases = [(r.uniform(0, 6.3), r.uniform(0, 6.3)) for _ in range(3)]
        verts, faces = [], []
        for i in range(rings + 1):
            th = math.pi * i / rings
            for k in range(sides):
                ph = 2 * math.pi * k / sides
                bump = 1 + lumps * sum(math.sin((n + 2) * ph + a) * math.sin((n + 2) * th + b) for n, (a, b) in enumerate(phases)) / 1.6
                q = radius * bump
                verts.append((q * squash[0] * math.sin(th) * math.cos(ph), q * squash[1] * math.sin(th) * math.sin(ph), q * squash[2] * math.cos(th)))
        for i in range(rings):
            for k in range(sides):
                a, b = i * sides + k, i * sides + (k + 1) % sides
                faces.append((a, a + sides, b + sides, b))
        self.add(material, verts, faces, at, True)

    def finish(self):
        return [mesh(f"{self.name}-{material}", v, f, material, smooth) for (material, smooth), (v, f) in self.parts.items()]


def place(x, y, z, turn=0.0, scale=1.0, tilt=(0, 0)):
    return Matrix.Translation((x, y, z)) @ Euler((tilt[0], tilt[1], math.radians(turn))).to_matrix().to_4x4() @ Matrix.Scale(scale, 4)


def terrain():
    n = len(AXIS)
    gx, gy = np.meshgrid(AXIS, AXIS)
    cut = WORLD["cut"]
    ids = np.arange(n * n).reshape(n, n)
    a, b, c, d = ids[:-1, :-1], ids[:-1, 1:], ids[1:, 1:], ids[1:, :-1]
    gone = cut[:-1, :-1] | cut[:-1, 1:] | cut[1:, 1:] | cut[1:, :-1]
    deep = (GROUND[:-1, :-1] < -2.6)
    keep = ~(gone | deep)
    faces = np.stack([a[keep], b[keep], c[keep], d[keep]], -1)
    data = bpy.data.meshes.new("terrain")
    verts = np.stack([gx, gy, GROUND], -1).reshape(-1, 3)
    data.vertices.add(len(verts))
    data.vertices.foreach_set("co", verts.astype(np.float32).ravel())
    data.loops.add(faces.size)
    data.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel())
    data.polygons.add(len(faces))
    data.polygons.foreach_set("loop_start", np.arange(0, faces.size, 4, dtype=np.int32))
    data.materials.append(bpy.data.materials["terrain"])
    data.update(calc_edges=True)
    data.validate()
    data.polygons.foreach_set("use_smooth", [True] * len(data.polygons))
    bpy.context.collection.objects.link(bpy.data.objects.new("terrain", data))


def mouth(line, start, step):
    """Rocks around a tunnel's end, each where its ray along the path first meets the hillside."""
    kit = Kit(f"mouth{start}")
    for radius, count, size in ((2.5, 21, 0.6), (3.05, 21, 0.85), (3.9, 21, 1.1), (4.9, 19, 1.2)):
        for k in range(count):
            a = math.pi * (-0.04 + 1.08 * k / (count - 1))
            for i in range(max(1, start - 45 * step), len(line) - 1) if step > 0 else range(min(len(line) - 2, start + 45), 0, -1):
                p, d = line[i], line[i + 1] - line[i - 1]
                side = np.array([d[1], -d[0]]) / np.hypot(d[0], d[1])
                x, y, z = p[0] + side[0] * math.cos(a) * radius, p[1] + side[1] * math.cos(a) * radius, p[2] + math.sin(a) * radius
                if ground_at(x, y) > z + 0.1:
                    kit.ball("rock", size * rng.uniform(0.85, 1.2), place(x, y, z, rng.uniform(0, 360)), (1, 1, 0.9), 0.16, k)
                    break
    kit.finish()


def tree(kit, x, y, scale, kind):
    z = ground_at(x, y) - 0.1
    at = lambda dz, dx=0, dy=0: place(x + dx * scale, y + dy * scale, z + dz * scale, rng.uniform(0, 360), scale)
    if kind == "pine":
        kit.lathe("bark", [(0.2, 0), (0.15, 1.2)], at(0), 7)
        for i, (r, h) in enumerate(((1.35, 0.9), (1.08, 1.75), (0.78, 2.6), (0.45, 3.4))):
            kit.lathe("pine", [(r, h), (r * 0.42, h + 0.95), (0.02, h + 1.25)], at(0), 9, smooth=False)
        return
    leaf = "leaf2" if rng.random() < 0.3 else "leaf"
    kit.lathe("bark", [(0.3, 0), (0.19, 0.6), (0.16, 1.7)], at(0), 8)
    if kind == "poplar":
        kit.ball(leaf, 0.95, at(3.1), (0.82, 0.82, 2.1), 0.05, rng.randint(0, 99))
    else:
        kit.ball(leaf, 1.35, at(2.75), (1, 1, 0.95), 0.07, rng.randint(0, 99))
        kit.ball(leaf, 0.82, at(2.25, 0.95, 0.3), (1, 1, 0.9), 0.07, rng.randint(0, 99))
        kit.ball(leaf, 0.75, at(2.3, -0.8, -0.5), (1, 1, 0.9), 0.07, rng.randint(0, 99))


def house(kit, x, y, turn, w, d, h, roof="roof", chimney=True):
    z = ground_at(x, y) - 0.15
    base = place(x, y, z, turn)
    T = Matrix.Translation
    kit.box("stone", (w + 0.16, d + 0.16, 0.6), base @ T((0, 0, 0.2)))
    kit.box("plaster", (w, d, h), base @ T((0, 0, h / 2 + 0.1)))
    peak = w * 0.62
    kit.add("plaster", [(-w / 2, sy * d / 2, h + 0.1) for sy in (-1, 1)] + [(w / 2, sy * d / 2, h + 0.1) for sy in (-1, 1)] + [(0, sy * d / 2, h + peak) for sy in (-1, 1)],
            [(0, 2, 4), (3, 1, 5)], base)
    for sx in (-1, 1):
        o, q = 0.38, 0.17
        e = [(sx * (w / 2 + o), h + 0.1 - o * peak / (w / 2)), (0, h + peak + 0.02)]
        verts = [(px, sy * (d / 2 + 0.35), pz + dz) for sy in (-1, 1) for px, pz in e for dz in (0, q)]
        f = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (1, 3, 7, 5), (0, 4, 6, 2)]
        kit.add(roof, verts, f if sx > 0 else [g[::-1] for g in f], base)
    for sx in (-1, 1):
        for sy in (-1, 1):
            kit.box("wood", (0.16, 0.16, h), base @ T((sx * w / 2, sy * d / 2, h / 2 + 0.1)))
    for sy in (-1, 1):
        kit.box("wood", (w + 0.1, 0.14, 0.14), base @ T((0, sy * d / 2, h + 0.1)))
        kit.box("window", (0.5, 0.1, 0.5), base @ T((0, sy * (d / 2 + 0.01), h + peak * 0.42)))
        for wx in (-w * 0.29, w * 0.29):
            kit.box("wood", (0.78, 0.1, 0.92), base @ T((wx, sy * (d / 2), h * 0.58)))
            kit.box("window", (0.6, 0.16, 0.74), base @ T((wx, sy * (d / 2), h * 0.58)))
    kit.box("wood", (0.72, 0.18, 1.35), base @ T((0, -d / 2, 0.78)))
    for sx in (-1, 1):
        for wy in (-d * 0.24, d * 0.24):
            kit.box("wood", (0.1, 0.78, 0.92), base @ T((sx * w / 2, wy, h * 0.58)))
            kit.box("window", (0.16, 0.6, 0.74), base @ T((sx * w / 2, wy, h * 0.58)))
    if chimney:
        kit.box("stone", (0.5, 0.5, 1.5), base @ T((w * 0.24, d * 0.2, h + peak * 0.75)))
    lights.append((x, y, z + 1.2, 1.15 * max(w, d), "lamp"))


def lantern(kit, x, y, z=None):
    z = ground_at(x, y) if z is None else z
    kit.lathe("iron", [(0.13, -0.2), (0.08, 0.2), (0.06, 1.75)], place(x, y, z), 6)
    kit.box("lamp", (0.3, 0.3, 0.36), place(x, y, z + 1.95))
    kit.lathe("iron", [(0.3, 2.13), (0.03, 2.42)], place(x, y, z), 6)
    lights.append((x, y, z + 1.95, 3.6, "lamp"))


def crystals(kit, x, y, z, hue, size, seed):
    r = random.Random(seed)
    for _ in range(r.randint(4, 6)):
        s = size * r.uniform(0.5, 1.0)
        at = place(x + r.uniform(-0.4, 0.4) * size, y + r.uniform(-0.4, 0.4) * size, z - 0.1, r.uniform(0, 360), 1, (r.uniform(-0.5, 0.5), r.uniform(-0.5, 0.5)))
        kit.lathe(f"crystal{hue}", [(0.16 * s, 0), (0.23 * s, 0.95 * s), (0.01, 1.4 * s)], at, 6, smooth=False)
    lights.append((x, y, z + 0.7 * size, 4.4 * size, hue))


def floating_island(kit, x, y, z, r, seed, tree_kind):
    q = random.Random(seed)
    top = [(r * (1 + 0.12 * math.sin(3 * a + seed)) * math.cos(a), r * (1 + 0.12 * math.sin(3 * a + seed)) * math.sin(a)) for a in [2 * math.pi * k / 20 for k in range(20)]]
    kit.add("island", [(px, py, 0) for px, py in top] + [(0, 0, 0.35)] + [(px * 1.02, py * 1.02, -0.45) for px, py in top],
            [(k, (k + 1) % 20, 20) for k in range(20)] + [(21 + k, 21 + (k + 1) % 20, (k + 1) % 20, k) for k in range(20)], place(x, y, z), False)
    rings = [(1.0, -0.4), (0.82, -1.1 * r * 0.35), (0.5, -2.1 * r * 0.35), (0.22, -3.2 * r * 0.35), (0.02, -4.0 * r * 0.35)]
    verts = [(px * s * q.uniform(0.92, 1.08), py * s * q.uniform(0.92, 1.08), dz) for s, dz in rings for px, py in top]
    kit.add("rock", verts, [(i * 20 + k, i * 20 + 20 + k, i * 20 + 20 + (k + 1) % 20, i * 20 + (k + 1) % 20) for i in range(4) for k in range(20)], place(x, y, z), False)
    kit.lathe("bark", [(0.2, 0), (0.13, 1.6)], place(x, y, z + 0.2), 7)
    if tree_kind == "round":
        kit.ball("leaf2", 1.1, place(x, y, z + 2.3), (1, 1, 0.9), 0.07, seed)
    else:
        for rr, hh in ((1.0, 0.9), (0.75, 1.6), (0.45, 2.3)):
            kit.lathe("pine", [(rr, hh), (0.02, hh + 1.1)], place(x, y, z + 0.2), 9, smooth=False)


def ring_of_rock(kit, x, y, z, turn, radius, thick, seed, legs=True):
    base = place(x, y, z, turn)
    count = 22
    for k in range(count):
        a = math.pi * (-0.12 + 1.24 * k / (count - 1)) if legs else 2 * math.pi * k / count
        kit.ball("rock", thick * random.Random(seed + k).uniform(0.85, 1.2), base @ Matrix.Translation((math.cos(a) * radius, 0, math.sin(a) * radius)), (1, 1, 1), 0.14, seed + k, 7, 10)


def build(preview=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    make_materials(preview)
    line, over = WORLD["tunnel"], WORLD["buried"]
    terrain()
    mesh("cave", WORLD["cave_verts"], WORLD["cave_faces"], "cave", True)

    water = Kit("water")
    size = 420
    water.add("water", [(-size, -size, 0), (size, -size, 0), (size, size, 0), (-size, size, 0)], [(0, 1, 2, 3)])
    stream = [(12, 52), (10, 45), (7.2, 39), (6, 31), (6, 30.2)]
    verts = [v for x, y in stream for v in ((x - 1.7, y, 7.72), (x + 1.7, y, 7.72))]
    water.add("water", verts, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(stream) - 1)])
    verts = []
    for i in range(13):
        t = i / 12
        for k in range(9):
            u = k / 8 * 2 - 1
            verts.append((6 + u * (1.45 + 0.5 * t), 30.2 - 1.1 * math.sqrt(t) - 0.25 * (1 - u * u), 7.72 - 7.8 * t * t))
    water.add("fall", verts, [(i * 9 + k, i * 9 + 9 + k, i * 9 + 10 + k, i * 9 + 1 + k) for i in range(12) for k in range(8)], smooth=True)
    for k in range(11):
        water.ball("foam", rng.uniform(0.35, 0.7), place(6 + rng.uniform(-2.2, 2.2), 28.6 + rng.uniform(-0.5, 0.4), 0.05), (1, 1, 0.6), 0.1, k, 6, 9)
    water.finish()

    mouth(line, over[0], 1)
    mouth(line, over[1], -1)

    kit = Kit("cave-dressing")
    r = random.Random(5)
    for n, i in enumerate(range(over[0] + 14, over[1] - 8, 15)):
        d = line[i + 1] - line[i - 1]
        side = np.array([d[1], -d[0]]) / np.hypot(d[0], d[1]) * (1 if n % 2 else -1)
        if math.hypot(line[i][0] - LEVEL["nodes"]["cave"]["x"], line[i][1] - LEVEL["nodes"]["cave"]["y"]) < 4.6:
            continue
        out = 1.75
        x, y = line[i][0] + side[0] * out, line[i][1] + side[1] * out
        crystals(kit, x, y, line[i][2] + 0.15, "ABC"[(n // 2) % 3], r.uniform(0.75, 1.2), i)
    cx, cy = LEVEL["nodes"]["cave"]["x"], LEVEL["nodes"]["cave"]["y"]
    cz = LEVEL["nodes"]["cave"]["z"]
    for k, (a, hue) in enumerate(((10, "A"), (95, "B"), (170, "A"), (205, "C"), (285, "B"), (335, "A"))):
        crystals(kit, cx + math.sin(math.radians(a)) * 4.7, cy + math.cos(math.radians(a)) * 4.7, cz, hue, 1.7, 100 + k)
    for k in range(26):
        a, q = r.uniform(0, 6.28), r.uniform(1.5, 4.6)
        kit.lathe("cave", [(r.uniform(0.16, 0.34), 0), (0.02, -r.uniform(0.7, 1.9))], place(cx + q * math.cos(a), cy + q * math.sin(a), cz + 4.5 - q * 0.28), 6, smooth=False)
    kit.finish()

    kit = Kit("village")
    for home in HOMES:
        assert path_at(*home[:2]) > 4.4, f"the house at {home[:2]} is {path_at(*home[:2]):.1f} from a path"
    for x, y, turn, w, d, h, roof in HOMES:
        house(kit, x, y, turn, w, d, h, roof)
    wx, wy = 26.4, -5.6
    wz = ground_at(wx, wy)
    kit.lathe("stone", [(0.95, -0.2), (0.95, 0.65), (0.75, 0.65), (0.75, 0.4)], place(wx, wy, wz), 12, smooth=False)
    for s in (-1, 1):
        kit.box("wood", (0.13, 0.13, 1.7), place(wx + s * 0.85, wy, wz + 1.0))
    kit.lathe("roof", [(1.25, 1.8), (0.02, 2.55)], place(wx, wy, wz), 8, smooth=False)
    kit.finish()

    kit = Kit("mill")
    mx, my = -8.5, -15.5
    mz = ground_at(mx, my) - 0.2
    kit.lathe("plaster", [(2.0, 0), (1.35, 5.2)], place(mx, my, mz), 14)
    kit.lathe("stone", [(2.15, 0), (2.02, 0.9)], place(mx, my, mz), 14)
    kit.lathe("roof", [(1.75, 5.1), (1.1, 6.2), (0.03, 7.0)], place(mx, my, mz), 14)
    hub = place(mx, my, mz + 5.0, 65) @ Matrix.Translation((0, -1.75, 0))
    kit.box("wood", (0.36, 1.0, 0.36), hub)
    for k in range(4):
        arm = hub @ Matrix.Rotation(math.radians(90 * k + 22), 4, "Y") @ Matrix.Translation((0, -0.45, 0))
        kit.box("wood", (0.13, 0.1, 3.6), arm @ Matrix.Translation((0, 0, 1.8)))
        kit.box("sail", (0.85, 0.05, 2.7), arm @ Matrix.Translation((0.5, 0, 2.2)))
    for a in (20, 140, 250):
        at = place(mx, my, mz, a) @ Matrix.Translation((0, -1.72, 2.6))
        kit.box("wood", (0.7, 0.3, 0.95), at)
        kit.box("window", (0.52, 0.4, 0.76), at)
    lights.append((mx, my, mz + 1.5, 4.4, "lamp"))
    kit.finish()

    kit = Kit("lighthouse")
    lx, ly = 20.5, 41.5
    lz = ground_at(lx, ly) - 0.3
    for i in range(6):
        r0, r1 = 1.75 - 0.11 * i, 1.75 - 0.11 * (i + 1)
        kit.lathe("stripe" if i % 2 else "sail", [(r0, i * 1.5), (r1, i * 1.5 + 1.5)], place(lx, ly, lz), 16)
    kit.lathe("stone", [(2.1, 0), (1.9, 0.8)], place(lx, ly, lz), 16)
    kit.lathe("iron", [(1.55, 9.0), (1.55, 9.25)], place(lx, ly, lz), 16)
    kit.lathe("beacon", [(0.75, 9.25), (0.75, 10.4)], place(lx, ly, lz), 10)
    kit.lathe("roof", [(1.15, 10.4), (0.03, 11.4)], place(lx, ly, lz), 12)
    lights.append((lx, ly, lz + 9.8, 6, "lamp"))
    for a, h in ((0, 2.9), (62, 1.5), (118, 3.0), (180, 2.4), (215, 0.9), (300, 2.9)):
        x, y = -3.0 + 5.4 * math.sin(math.radians(a)), 42.0 + 5.4 * math.cos(math.radians(a))
        kit.lathe("stone", [(0.5, -0.3), (0.5, 0.25), (0.34, 0.35), (0.3, h), (0.45, h + 0.1), (0.45, h + 0.4)], place(x, y, ground_at(x, y)), 9)
    kit.finish()

    kit = Kit("bridge")
    deck = [p for p in WORLD["walk3"] if p[2] > ground_at(p[0], p[1]) + 0.12]
    first, last = deck[0], deck[-1]
    for k, p in enumerate(deck[::3]):
        kit.box("wood", (2.7, 0.27, 0.12), place(p[0], p[1], p[2] - 0.07))
    for s in (-1, 1):
        rail = deck[::6]
        for a, b in zip(rail[:-1], rail[1:]):
            m = (np.array(a) + np.array(b)) / 2
            slope = math.atan2(b[2] - a[2], b[1] - a[1])
            kit.box("wood", (0.1, math.hypot(b[1] - a[1], b[2] - a[2]) + 0.05, 0.12), place(m[0] + s * 1.3, m[1], m[2] + 0.82, 0, 1, (slope, 0)))
            kit.box("stone", (0.3, 0.7, 0.3), place(m[0] + s * 1.2, m[1], m[2] - 0.28))
        for p in deck[::12]:
            kit.box("wood", (0.16, 0.16, 1.0), place(p[0] + s * 1.3, p[1], p[2] + 0.42))
        for p in (first, last):
            lantern(kit, p[0] + s * 1.75, p[1], p[2])
    small = [p for p in WORLD["walk6"] if p[2] > ground_at(p[0], p[1]) + 0.08]
    for p in small[::3]:
        kit.box("wood", (0.27, 2.6, 0.12), place(p[0], p[1], p[2] - 0.07, 0))
    kit.finish()

    kit = Kit("pads")
    for n, dist, heading in (("meadow", 0, 0), ("village", 0, 0), ("beacon", 0, 0)):
        x, y, z = (LEVEL["nodes"][n][k] for k in "xyz")
        kit.lathe("stone", [(1.75, -0.2), (1.7, 0.05)], place(x, y, z), 20, smooth=False)
        kit.lathe("pad", [(1.42, 0.051), (1.42, 0.07)], place(x, y, z), 20, smooth=False)
        kit.lathe("stone", [(1.1, 0.071), (1.1, 0.085)], place(x, y, z), 20, smooth=False)
        kit.lathe("pad", [(0.62, 0.086), (0.62, 0.1)], place(x, y, z), 20, smooth=False)
    kit.finish()

    kit = Kit("lamps")
    for i, walk in enumerate(("walk0", "walk1", "walk2", "walk6")):
        pts = WORLD[walk]
        for k in range(45, len(pts) - 30, 68):
            d = pts[k + 1] - pts[k - 1]
            s = 1 if (k // 68) % 2 else -1
            lantern(kit, pts[k][0] + d[1] / np.hypot(d[0], d[1]) * 1.95 * s, pts[k][1] - d[0] / np.hypot(d[0], d[1]) * 1.95 * s)
    for x, y in ((-10.6, 20.4), (-4.4, 23.6)):
        lantern(kit, x, y)
    kit.finish()

    kit = Kit("sky")
    for x, y, z, rad, seed, kind in ((-26, -31, 5.6, 3.0, 1, "round"), (-10, -45.5, 9.5, 3.6, 2, "pine"), (3.5, -44, 13.6, 2.2, 3, "round"), (-40, -26, 13.2, 2.4, 4, "pine"),
                                     (17, -36, 6.5, 2.6, 5, "round"), (37, 12, 12.2, 2.6, 6, "pine"), (26, 24, 11.2, 2.4, 7, "round"), (38, 32, 16.6, 3.0, 8, "round"),
                                     (36, 48, 9.8, 2.5, 9, "pine"), (18, -1, 15.5, 1.9, 10, "round")):
        floating_island(kit, x, y, z, rad, seed, kind)
    ring_of_rock(kit, -47.5, -14.0, 2.2, 20, 5.6, 1.25, 50)
    ring_of_rock(kit, 31.2, 25, 14.6, 0, 4.6, 0.6, 90, legs=False)
    for x, y, s in ((-51, -8, 2.2), (-54, -18, 3.0), (-37, -36, 1.7), (50, -20, 2.6), (47, 26, 2.2), (4, -50, 1.8), (55, 6, 1.8)):
        for j in range(4):
            kit.ball("rock", s * (1 - j * 0.2), place(x + j * 0.2, y, j * s * 0.8), (1, 1, 1.1), 0.15, int(x) + j, 7, 10)
    for k in range(24):
        a, dist = k * 2.4, rng.uniform(50, 125)
        x, y, z, s = dist * math.cos(a), dist * math.sin(a), rng.uniform(15, 30), rng.uniform(2.6, 5.2)
        for j in range(5):
            kit.ball("cloud", s * (0.62 + 0.4 * math.sin(j * 1.3 + k) ** 2), place(x + (j - 2) * s * 0.95 * math.sin(a), y - (j - 2) * s * 0.95 * math.cos(a), z), (1, 1, 0.62), 0.05, k * 5 + j)
    kit.finish()

    kit = Kit("plants")
    placed = []
    nodes = [(n["x"], n["y"]) for n in LEVEL["nodes"].values()]
    solid = [home[:2] for home in HOMES] + [(mx, my), (lx, ly), (wx, wy), (-3, 42)]
    flights = np.array([f["player"] for f in LEVEL["frames"] if ">" in f["group"]])
    tunnel = WORLD["tunnel"]
    tries = 0
    while len(placed) < 125 and tries < 9000:
        tries += 1
        x, y = rng.uniform(-46, 46), rng.uniform(-46, 51)
        z = ground_at(x, y)
        slope = abs(ground_at(x + 0.7, y) - z) + abs(ground_at(x, y + 0.7) - z)
        if z < 0.5 or slope > 0.75 or path_at(x, y) < 3.3 or any(math.hypot(x - a, y - b) < 6.8 for a, b in nodes):
            continue
        if any(math.hypot(x - a, y - b) < 4.6 for a, b in solid) or any(math.hypot(x - a, y - b) < 2.9 for a, b in placed):
            continue
        near = np.hypot(flights[:, 0] - x, flights[:, 1] - y) < 3.0
        if near.any() and flights[near, 2].min() < z + 6.0:
            continue
        if math.hypot(x + 20.5, y - 36.5) < 9 or np.hypot(tunnel[:, 0] - x, tunnel[:, 1] - y).min() < 4.6:
            continue
        placed.append((x, y))
        kind = "pine" if y > 30 or rng.random() < 0.16 else "poplar" if rng.random() < 0.25 else "round"
        tree(kit, x, y, rng.uniform(0.85, 1.35), kind)
    for _ in range(420):
        x, y = rng.uniform(-40, 42), rng.uniform(-40, 48)
        z, q = ground_at(x, y), path_at(x, y)
        if z < 0.5 or q < 1.5 or q > 7 or np.hypot(tunnel[:, 0] - x, tunnel[:, 1] - y).min() < 3.4 or any(math.hypot(x - a, y - b) < 2.6 for a, b in nodes):
            continue
        roll = rng.random()
        if roll < 0.62:
            for _ in range(4):
                fx, fy = x + rng.uniform(-0.7, 0.7), y + rng.uniform(-0.7, 0.7)
                if path_at(fx, fy) > 1.35:
                    kit.ball("flowerA" if roll < 0.31 else "flowerB", 0.13, place(fx, fy, ground_at(fx, fy) + 0.2), (1, 1, 0.8), 0, 0, 4, 6)
        elif roll < 0.84:
            kit.ball("leaf2" if roll < 0.7 else "leaf", rng.uniform(0.35, 0.6), place(x, y, z + 0.2), (1, 1, 0.8), 0.1, int(x * 9), 7, 10)
        else:
            kit.ball("rock", rng.uniform(0.25, 0.55), place(x, y, z + 0.08, rng.uniform(0, 360)), (1, 1.2, 0.75), 0.18, int(y * 9), 6, 8)
    pts = WORLD["walk0"]
    for s in (-1, 1):
        run = []
        for k in range(50, 170, 13):
            d = pts[k + 1] - pts[k - 1]
            x, y = pts[k][0] + d[1] / np.hypot(d[0], d[1]) * 2.5 * s, pts[k][1] - d[0] / np.hypot(d[0], d[1]) * 2.5 * s
            run.append((x, y, ground_at(x, y)))
        for x, y, z in run:
            kit.box("wood", (0.15, 0.15, 1.0), place(x, y, z + 0.4))
        for a, b in zip(run[:-1], run[1:]):
            m = [(p + q) / 2 for p, q in zip(a, b)]
            flat = math.hypot(b[0] - a[0], b[1] - a[1])
            at = Matrix.Translation(m[:2] + [m[2] + 0.62]) @ Euler((0, -math.atan2(b[2] - a[2], flat), math.atan2(b[1] - a[1], b[0] - a[0]))).to_matrix().to_4x4()
            kit.box("wood", (flat, 0.07, 0.12), at)
    kit.finish()

    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = math.pi if not preview else 4.2
    sun.data.angle = math.radians(2.5)
    sun.rotation_euler = Vector((-0.55, 0.42, -1.0)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(sun)
    world = bpy.data.worlds.new("world")
    bpy.context.scene.world = world
    world.use_nodes = True
    background = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    background.inputs[0].default_value = linear(0x8CC8F5) if preview else (0, 0, 0, 1)
    background.inputs[1].default_value = 0.75 if preview else 0.0
    world.light_settings.distance = 2.6

    cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    cam.data.sensor_width = 36
    cam.data.lens = LEVEL["focal"] / LEVEL["view"] * 36
    cam.data.clip_start = 0.15
    cam.data.clip_end = 700
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    return cam


def aim(cam, frame):
    h, p, r = (math.radians(frame[k]) for k in ("heading", "pitch", "roll"))
    cam.matrix_world = Matrix.Translation(frame["pos"]) @ Matrix.Rotation(-h, 4, "Z") @ Matrix.Rotation(math.pi / 2 + p, 4, "X") @ Matrix.Rotation(-r, 4, "Z")


def clear_view():
    """Shortens the camera's arm where something stands between it and Pip, smoothly along each path."""
    scene, graph = bpy.context.scene, bpy.context.evaluated_depsgraph_get()
    frames = LEVEL["frames"]
    for f in frames:
        f.setdefault("wanted", f["pos"])

    def room(f):
        head, eye = Vector(f["player"]) + Vector((0, 0, 1.0)), Vector(f["wanted"])
        arm = eye - head
        side = arm.cross((0, 0, 1)).normalized()
        best = 1.0
        for dx, dz in ((0, 0), (0.35, 0), (-0.35, 0), (0, 0.3), (0, -0.3)):
            to = eye + side * dx + Vector((0, 0, dz)) - head
            hit, where, *_ = scene.ray_cast(graph, head, to.normalized(), distance=to.length + 0.3)
            if hit:
                best = min(best, ((where - head).length - 0.3) / to.length)
        return max(best, 0.3)

    runs = [(n["first"], LEVEL["yaws"], True) for n in LEVEL["nodes"].values()] + [(e["first"], e["count"], False) for e in LEVEL["edges"]]
    kernel = np.array([1, 2, 3, 2, 1]) / 9
    stale, tight = 0, []
    for first, count, loops in runs:
        reach = np.array([room(f) for f in frames[first:first + count]])
        tight += [first + k for k in np.flatnonzero(reach <= 0.3)]
        around = np.pad(reach, 4, mode="wrap" if loops else "edge")
        low = np.array([around[k:k + 5].min() for k in range(count + 4)])
        smooth = np.convolve(low, kernel, "valid")
        for f, k, i in zip(frames[first:first + count], smooth, range(first, first + count)):
            head = np.array(f["player"]) + (0, 0, 1.0)
            pos = [round(float(v), 4) for v in head + (np.array(f["wanted"]) - head) * k]
            if np.linalg.norm(np.subtract(pos, f["pos"])) > 0.02:
                f["pos"] = pos
                stale += 1
                (OUT / "raw" / f"{i:04d}.exr").unlink(missing_ok=True)
    (OUT / "level.json").write_text(json.dumps(LEVEL))
    print("moved", stale, "of", len(frames), "no room at", tight)


def cycles(size, samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for device in prefs.devices:
        device.use = device.type == "OPTIX"
    scene.cycles.device = "GPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False
    scene.render.use_persistent_data = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    return scene


def passes(scene):
    """Writes what the codec reads: one sample point a pixel for the shapes, and light without bounces."""
    scene.cycles.pixel_filter_type = "BOX"
    scene.cycles.filter_width = 0.01
    scene.cycles.max_bounces = 0
    layer = bpy.context.view_layer
    for name in ("position", "normal", "material_index", "ambient_occlusion", "diffuse_direct"):
        setattr(layer, f"use_pass_{name}", True)
    layer.use_pass_combined = False
    scene.render.image_settings.media_type = "MULTI_LAYER_IMAGE"
    scene.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"
    scene.render.image_settings.color_depth = "32"
    scene.render.image_settings.exr_codec = "ZIP"


if __name__ == "__main__":
    mode = ARGS[0]
    if mode == "save":
        build(preview=True)
        cycles(1000, 64)
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "tilewind.blend"))
    elif mode == "camera":
        build()
        clear_view()
        (OUT / "lights.json").write_text(json.dumps(lights))
    elif mode == "still":
        cam = build(preview=True)
        scene = cycles(int(ARGS[3]) if len(ARGS) > 3 else 480, 48)
        scene.cycles.use_denoising = True
        scene.view_settings.view_transform = "Standard"
        if ARGS[2] == "map":
            cam.matrix_world = Matrix.Translation((8, -92, 78)) @ Matrix.Rotation(math.radians(5), 4, "Z") @ Matrix.Rotation(math.radians(50), 4, "X")
            cam.data.lens = 42
        else:
            for i in map(int, ARGS[2].split(",")):
                aim(cam, LEVEL["frames"][i])
                scene.render.filepath = str(OUT / f"{ARGS[1]}-{i:04d}.png")
                bpy.ops.render.render(write_still=True)
            sys.exit()
        scene.render.filepath = str(OUT / f"{ARGS[1]}.png")
        bpy.ops.render.render(write_still=True)
    else:
        shard, shards = int(ARGS[1]), int(ARGS[2])
        every = int(ARGS[3]) if len(ARGS) > 3 else 1
        cam = build()
        scene = cycles(LEVEL["view"], 24)
        passes(scene)
        (OUT / "raw").mkdir(exist_ok=True)
        for i in range(0, len(LEVEL["frames"]), every):
            path = OUT / "raw" / f"{i:04d}.exr"
            if (i // every) % shards != shard or path.exists():
                continue
            aim(cam, LEVEL["frames"][i])
            scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
