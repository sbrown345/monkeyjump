"""The plane, modelled in Blender 5 and photographed from behind at every bank and pitch the watch shows.

blender -b --factory-startup -P demos/skylark/art/plane.py -- [--only BANK,TOP] [--big] [--part N/M]
"""
import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

OUT = Path(__file__).resolve().parents[3] / "out" / "skylark" / "plane"
# Pixels, twice what the watch shows, and the watch's focal length and camera distance. Scene.mc and Flyer.mc use the same.
WIDE, HIGH, TWICE = 184, 120, 2
FOCAL, BACK = 330.0, 17.0
BANKS = range(-66, 67, 6)
TOPS = range(-5, 31, 5)
# How much of a bank the camera follows, and the yaw to the inside of a turn that its lag shows.
FOLLOWS, LAG = 0.6, 7.0

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def rgb(code):
    return tuple((v / 255) ** 2.2 for v in bytes.fromhex(code)) + (1,)


def mat(name, colour, metal=0.0, rough=0.35, coat=0.0, glow=0.0):
    m = bpy.data.materials.new(name)
    s = m.node_tree.nodes["Principled BSDF"].inputs
    for k, v in {"Base Color": rgb(colour), "Metallic": metal, "Roughness": rough, "Coat Weight": coat, "Coat Roughness": 0.12, "Emission Color": rgb(colour), "Emission Strength": glow}.items():
        s[k].default_value = v
    return m


RED = mat("Red", "d3271f", rough=0.32, coat=0.6)
CREAM = mat("Cream", "f3e9d2", rough=0.34, coat=0.5)
NAVY = mat("Navy", "22304f", rough=0.35, coat=0.4)
GLASS = mat("Glass", "14202c", metal=0.35, rough=0.06, coat=1.0)
METAL = mat("Metal", "b9bdc4", metal=0.9, rough=0.3)
RUBBER = mat("Rubber", "17181a", rough=0.8)
SEAM = mat("Seam", "5a1512", rough=0.7)
LAMP_RED = mat("Port lamp", "ff2a1a", glow=9)
LAMP_GREEN = mat("Starboard lamp", "2aff6a", glow=9)
LAMP_WHITE = mat("Tail lamp", "fff2d8", glow=7)

root = bpy.data.objects.new("Plane", None)
scene.collection.objects.link(root)


def mesh(name, points, faces, materials, which=None, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    for m in materials:
        data.materials.append(m)
    for k, p in enumerate(data.polygons):
        p.use_smooth = smooth
        if which:
            p.material_index = which[k]
    o = bpy.data.objects.new(name, data)
    o.parent = root
    scene.collection.objects.link(o)
    data.validate()
    return o


def between(table, y):
    for a, b in zip(table, table[1:]):
        if a[0] >= y >= b[0]:
            t = (a[0] - y) / (a[0] - b[0])
            t = t * t * (3 - 2 * t) * 0.5 + t * 0.5
            return [p + (q - p) * t for p, q in zip(a, b)]
    return list(table[-1])


# Along the body from the nose, y forward: half width, belly, back, squareness.
BODY = [
    (2.55, 0.17, -0.20, 0.14, 2.0), (2.45, 0.36, -0.40, 0.30, 2.1), (2.1, 0.47, -0.53, 0.40, 2.3), (1.3, 0.54, -0.60, 0.47, 2.6),
    (0.4, 0.56, -0.62, 0.52, 2.7), (-0.7, 0.53, -0.58, 0.55, 2.6), (-1.7, 0.36, -0.40, 0.48, 2.4), (-2.8, 0.19, -0.16, 0.36, 2.2), (-3.75, 0.05, 0.05, 0.27, 2.0),
]


def ring(y, half, low, high, square, n):
    middle, tall = (low + high) / 2, (high - low) / 2
    out = []
    for k in range(n):
        a = 2 * math.pi * k / n
        s, c = math.sin(a), math.cos(a)
        out.append((half * math.copysign(abs(s) ** (2 / square), s), y, middle + tall * math.copysign(abs(c) ** (2 / square), c)))
    return out


def body():
    n, long = 96, 180
    points, faces, which = [], [], []
    for i in range(long + 1):
        y = BODY[0][0] + (BODY[-1][0] - BODY[0][0]) * i / long
        points += ring(*between(BODY, y), n)
    for i in range(long):
        y = BODY[0][0] + (BODY[-1][0] - BODY[0][0]) * (i + 0.5) / long
        for k in range(n):
            faces.append((i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n))
            round_ = abs(((k + 0.5) / n + 0.5) % 1 - 0.5) * 2
            sweep = 0.30 + 0.05 * max(0, -y)
            which.append(0 if y > 1.72 or round_ < sweep else 2 if round_ < sweep + 0.05 else 1)
    faces += [tuple(range(n)), tuple(reversed(range(long * n, long * n + n)))]
    which += [0, 1]
    mesh("Body", points, faces, [RED, CREAM, NAVY], which)


def foil(t, thick, camber=0.02):
    """Upper then lower height at a part of the chord."""
    y = 5 * thick * (0.2969 * math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1036 * t ** 4)
    return camber * 4 * t * (1 - t) + y, camber * 4 * t * (1 - t) - y


def wing(name, stations, materials, colour, up=False, thick=0.13, hinge=None, chords=22, spans=None):
    """Stations: (out, leading edge y, chord, height). `colour` picks a material by part of the span and chord."""
    spans = spans or 44
    where = [(1 - math.cos(math.pi * k / chords)) / 2 for k in range(chords + 1)]
    points, faces, which = [], [], []
    loop = 2 * chords
    for i in range(spans + 1):
        s = i / spans * (len(stations) - 1)
        a, b = stations[min(int(s), len(stations) - 2)], stations[min(int(s) + 1, len(stations) - 1)]
        f = s - min(int(s), len(stations) - 2)
        out, lead, chord, high = (p + (q - p) * f for p, q in zip(a, b))
        tall = thick * (1 if i < spans else 0.35)
        outline = [(t, foil(t, tall)[0]) for t in where] + [(t, foil(t, tall)[1]) for t in reversed(where[1:-1])]
        for t, z in outline:
            z *= chord
            points.append((z, lead - t * chord, high + out) if up else (out, lead - t * chord, high + z))
    for i in range(spans):
        for k in range(loop):
            faces.append((i * loop + k, i * loop + (k + 1) % loop, (i + 1) * loop + (k + 1) % loop, (i + 1) * loop + k))
            t = where[k] if k <= chords else where[loop - k]
            which.append(colour((i + 0.5) / spans, t, k < chords))
    faces += [tuple(range(loop)), tuple(range(spans * loop, spans * loop + loop))]
    which += [which[0], which[-1]]
    return mesh(name, points, faces, materials, which)


def wings():
    def paint(s, t, top):
        if top:
            if 0.70 < t < 0.78 and (0.10 < s < 0.52 or 0.56 < s < 0.95):
                return 2
            if 0.715 < s < 0.765 or 0.80 < s < 0.835:
                return 1
            return 0
        return 1 if s < 0.7 else 0

    for side in (-1, 1):
        wing("Wing", [(side * 0.30, 0.98, 1.62, -0.44), (side * 2.6, 0.80, 1.38, -0.29), (side * 3.9, 0.62, 1.14, -0.20), (side * 4.22, 0.36, 0.74, -0.17)], [RED, CREAM, SEAM], paint, spans=60)
        ball("Lamp", (side * 4.27, 0.12, -0.17), 0.07, LAMP_RED if side < 0 else LAMP_GREEN)
        wing("Tailplane", [(side * 0.04, -2.72, 1.02, 0.24), (side * 1.25, -2.92, 0.74, 0.28), (side * 1.44, -3.08, 0.42, 0.285)], [RED, CREAM, SEAM], lambda s, t, top: 2 if 0.55 < t < 0.6 and s > 0.06 else 1 if s > 0.86 else 0, thick=0.10)
        # Wing root fairing.
        wing("Fairing", [(side * 0.2, 1.06, 1.86, -0.42), (side * 0.72, 0.97, 1.62, -0.405)], [RED], lambda *_: 0, thick=0.2, spans=8)
    wing("Fin", [(0.18, -2.05, 1.75, 0.0), (0.42, -2.62, 1.18, 0.0), (1.22, -3.02, 0.80, 0.0), (1.36, -3.18, 0.52, 0.0)], [RED, CREAM, SEAM, NAVY], lambda s, t, top: 2 if 0.56 < t < 0.62 else 1 if 0.70 < s < 0.80 else 3 if 0.80 <= s < 0.85 else 0, up=True, thick=0.09)
    ball("Tail lamp", (0, -3.72, 1.27), 0.06, LAMP_WHITE)


def ball(name, at, size, material, scale=(1, 1, 1)):
    n, m = 20, 12
    points = [(at[0] + size * scale[0] * math.sin(math.pi * j / m) * math.cos(2 * math.pi * i / n), at[1] + size * scale[1] * math.sin(math.pi * j / m) * math.sin(2 * math.pi * i / n), at[2] + size * scale[2] * math.cos(math.pi * j / m)) for j in range(m + 1) for i in range(n)]
    faces = [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(m) for i in range(n)]
    return mesh(name, points, faces, [material])


def canopy():
    n, long = 32, 36
    shape = [(1.18, 0.30, 0.40, 0.46, 2.0), (0.72, 0.44, 0.36, 0.80, 2.2), (0.1, 0.48, 0.34, 1.02, 2.3), (-0.55, 0.45, 0.34, 0.98, 2.2), (-1.35, 0.28, 0.36, 0.66, 2.0), (-1.7, 0.1, 0.40, 0.50, 2.0)]
    points, faces, which = [], [], []
    for i in range(long + 1):
        y = shape[0][0] + (shape[-1][0] - shape[0][0]) * i / long
        points += ring(*between(shape, y), n)
    for i in range(long):
        y = shape[0][0] + (shape[-1][0] - shape[0][0]) * (i + 0.5) / long
        for k in range(n):
            faces.append((i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n))
            which.append(1 if abs(y - 0.55) < 0.05 or abs(y + 0.45) < 0.05 else 0)
    faces += [tuple(range(n)), tuple(range(long * n, long * n + n))]
    which += [0, 0]
    mesh("Canopy", points, faces, [GLASS, RED], which)


def rod(a, b, size, material, wide=1.0):
    a, b = Vector(a), Vector(b)
    turn = (b - a).to_track_quat("Z", "Y")
    n = 10
    points = [tuple(p + turn @ Vector((size * wide * math.cos(2 * math.pi * i / n), size * math.sin(2 * math.pi * i / n), 0))) for p in (a, b) for i in range(n)]
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n)), tuple(range(n, 2 * n))]
    mesh("Rod", points, faces, [material])


def gear():
    for x, y in ((-1.12, 0.15), (1.12, 0.15), (0, 1.75)):
        rod((x * 0.9, y, -0.42), (x, y - 0.03, -0.98), 0.045, CREAM, 1.7)
        ball("Spat", (x, y - 0.12, -1.02), 0.2, RED, (0.62, 2.1, 0.8))
        ball("Wheel", (x, y, -1.12), 0.16, RUBBER, (0.45, 1, 1))
    ball("Spinner", (0, 2.62, -0.03), 0.2, METAL, (1, 1.7, 1))
    for side in (-1, 1):
        rod((side * 0.27, 1.9, -0.5), (side * 0.3, 1.55, -0.68), 0.045, METAL)


body()
wings()
canopy()
gear()

scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.refresh_devices()
for d in prefs.devices:
    d.use = d.type == "OPTIX"
scene.cycles.device = "GPU" if any(d.use for d in prefs.devices) else "CPU"
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 4
scene.render.film_transparent = True
scene.render.use_persistent_data = True
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Khronos PBR Neutral"
scene.world = bpy.data.worlds.new("Evening")
tree = scene.world.node_tree
back = tree.nodes["Background"]
back.inputs[1].default_value = 0.9
# Sky above, warm haze round the horizon, dark green ground.
where = tree.nodes.new("ShaderNodeTexCoord")
split = tree.nodes.new("ShaderNodeSeparateXYZ")
ramp = tree.nodes.new("ShaderNodeValToRGB")
tree.links.new(where.outputs["Generated"], split.inputs[0])
half = tree.nodes.new("ShaderNodeMapRange")
half.inputs[1].default_value, half.inputs[2].default_value = -1, 1
tree.links.new(split.outputs[2], half.inputs[0])
tree.links.new(half.outputs[0], ramp.inputs[0])
tree.links.new(ramp.outputs[0], back.inputs[0])
stops = ramp.color_ramp.elements
stops[0].position, stops[0].color = 0.0, rgb("2f3a20")
stops[1].position, stops[1].color = 1.0, rgb("5f8fc4")
for at, code in ((0.47, "56603a"), (0.51, "ffd9a8"), (0.62, "b9cbe0")):
    stops.new(at).color = rgb(code)
sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
sun.data.energy, sun.data.angle, sun.data.color = 3.6, 0.03, rgb("ffd29a")[:3]
sun.rotation_euler = Vector((-0.75, -0.55, 0.62)).to_track_quat("Z", "Y").to_euler()
scene.collection.objects.link(sun)
camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
scene.collection.objects.link(camera)
scene.camera = camera
camera.location = (0, -BACK, 0)


def shoot(path, bank, top, big=1, yaw=None):
    yaw = LAG * math.sin(math.radians(bank)) / math.sin(math.radians(58)) if yaw is None else yaw
    # Heading to the right is a turn the other way round in Blender.
    turn = Matrix.Rotation(math.radians(-yaw), 4, "Z") @ Matrix.Rotation(math.radians(top), 4, "X") @ Matrix.Rotation(math.radians(bank), 4, "Y")
    root.matrix_world = turn
    camera.rotation_euler = (Matrix.Rotation(math.radians(FOLLOWS * bank), 4, "Y") @ Matrix.Rotation(math.pi / 2, 4, "X")).to_euler()
    scene.render.resolution_x, scene.render.resolution_y = WIDE * TWICE * big, HIGH * TWICE * big
    camera.data.angle = 2 * math.atan(WIDE / 2 / FOCAL)
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


args = argparse.ArgumentParser()
args.add_argument("--only")
args.add_argument("--big", action="store_true")
args.add_argument("--part", default="0/1")
args = args.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
OUT.mkdir(parents=True, exist_ok=True)
if args.only:
    for pair in args.only.split(";"):
        bank, top = (int(v) for v in pair.split(","))
        shoot(OUT / f"look_{bank}_{top}.png", bank, top, 2 if args.big else 1)
else:
    part, parts = (int(v) for v in args.part.split("/"))
    for k, (bank, top) in enumerate((b, t) for b in BANKS for t in TOPS):
        if k % parts == part:
            shoot(OUT / f"{bank}_{top}.png", bank, top)
