"""What stands in the valley, modelled in Blender 5 and photographed from eight sides under the valley's sun.

blender -b --factory-startup -P demos/skylark/art/things.py [-- house church ...]
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[3] / "out" / "skylark" / "things"
TWICE, SIDES = 3, 8
SUN_FROM, SUN_UP = math.radians(238), math.radians(17)
CAMERA_UP = math.radians(11)
# Name, pixels wide and high, metres wide.
KINDS = [("house", 48, 40, 18.0), ("barn", 48, 40, 22.0), ("church", 52, 74, 25.0), ("hangar", 64, 40, 34.0), ("firs", 48, 48, 16.0), ("oaks", 48, 44, 17.0), ("balloon", 56, 76, 18.0)]
SPAN, DECK = 44.0, 33.0
WANTED = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random.seed(4)


def rgb(code):
    return tuple((v / 255) ** 2.2 for v in bytes.fromhex(code)) + (1,)


def mat(name, colour, rough=0.8, glow=0.0, metal=0.0):
    m = bpy.data.materials.new(name)
    s = m.node_tree.nodes["Principled BSDF"].inputs
    s["Base Color"].default_value, s["Roughness"].default_value, s["Metallic"].default_value = rgb(colour), rough, metal
    s["Emission Color"].default_value, s["Emission Strength"].default_value = rgb(colour), glow
    return m


PLASTER, STONE, TILES, SLATE = mat("Plaster", "efe4cf"), mat("Stone", "b8aa95"), mat("Tiles", "a5472c"), mat("Slate", "5b5a63")
WOOD, TIN, PANE, GOLD = mat("Wood", "7a4a30"), mat("Tin", "a9b4b8", 0.4, 0, 0.5), mat("Pane", "ffc870", 0.3, 2.2), mat("Gold", "ffb02a", 0.3, 0.9, 0.6)
NEEDLES = [mat("Needles", c) for c in ("2f4a24", "3a5a2a", "27401f")]
LEAVES = [mat("Leaves", c) for c in ("5d7228", "74802c", "8a7a2a")]
BARK, SILK, SILK2, BASKET = mat("Bark", "4a3626"), mat("Silk", "f6f0e4", 0.6, 0.12), mat("Silk 2", "a8a29a", 0.6, 0.05), mat("Basket", "6a4426")
group = {}


def add(kind, points, faces, material, smooth=False):
    data = bpy.data.meshes.new(kind)
    data.from_pydata(points, [], faces)
    materials = material if isinstance(material, tuple) else (material, None)
    data.materials.append(materials[0])
    if materials[1] is not None:
        data.materials.append(materials[1][0])
        for p, k in zip(data.polygons, materials[1][1]):
            p.material_index = k
    for p in data.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new(kind, data)
    scene.collection.objects.link(o)
    group.setdefault(kind, []).append(o)


def box(kind, x, y, z, wide, long, high, material):
    points = [(x + a * wide / 2, y + b * long / 2, z + c * high) for c in (0, 1) for b in (-1, 1) for a in (-1, 1)]
    add(kind, points, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], material)


def roof(kind, x, y, z, wide, long, high, material, eave=0.6):
    w, l = wide / 2 + eave, long / 2 + eave
    add(kind, [(x - w, y - l, z - 0.3), (x + w, y - l, z - 0.3), (x, y - l, z + high), (x - w, y + l, z - 0.3), (x + w, y + l, z - 0.3), (x, y + l, z + high)], [(0, 1, 2), (3, 5, 4), (0, 2, 5, 3), (1, 4, 5, 2), (0, 3, 4, 1)], material)


def turned(kind, x, y, profile, material, n=20, smooth=True, wobble=0.0):
    points = [(x + r * (1 + wobble * random.uniform(-1, 1)) * math.cos(2 * math.pi * i / n), y + r * (1 + wobble * random.uniform(-1, 1)) * math.sin(2 * math.pi * i / n), z) for r, z in profile for i in range(n)]
    faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(profile) - 1) for i in range(n)]
    add(kind, points, faces, material, smooth)
    return faces


def windows(kind, at, turn):
    for x, y, z in at:
        box(kind, x, y, z, 0.12 if turn else 1.0, 1.0 if turn else 0.12, 1.3, PANE)


# Roofs run along y, which is a house's own way.
box("house", 0, 0, 0, 8, 11, 5, PLASTER)
roof("house", 0, 0, 5, 8, 11, 4, TILES)
box("house", 2, 2.5, 6, 1, 1, 4, STONE)
windows("house", [(s * 4, y, z) for s in (-1, 1) for y in (-3.4, 0, 3.4) for z in (1, 3.1)], True)
windows("house", [(x, s * 5.5, 1.3) for s in (-1, 1) for x in (-2, 2)], False)
box("barn", 0, 0, 0, 9, 14, 4.5, WOOD)
box("barn", 0, 0, 0, 9.2, 14.2, 1.6, STONE)
roof("barn", 0, 0, 4.5, 9, 14, 4.2, SLATE)
box("barn", 0, 7.05, 0, 3.4, 0.2, 3.6, SLATE)
box("church", 0, -1, 0, 8, 15, 8, PLASTER)
roof("church", 0, -1, 8, 8, 15, 5.5, SLATE)
box("church", 0, 8, 0, 5, 5, 18, PLASTER)
box("church", 0, 8, 18, 5.6, 5.6, 0.7, STONE)
turned("church", 0, 8, [(4.0, 18.5), (2.4, 21), (0.9, 26), (0.05, 33)], TILES, 4, False)
windows("church", [(s * 4, y, 3) for s in (-1, 1) for y in (-6, -2.6, 0.8)] + [(s * 2.5, 8, 14) for s in (-1, 1)], True)
windows("church", [(0, 10.5, 14)], False)
n = 14
arch = [(-9 * math.cos(math.pi * i / n) * 1.25, 9 * math.sin(math.pi * i / n) * 0.9) for i in range(n + 1)]
points = [(x, y, z) for y in (-10, 10) for x, z in arch]
add("hangar", points, [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)], TIN, True)
add("hangar", [(x, 9.9, z) for x, z in arch], [tuple(range(n + 1))], WOOD)
add("hangar", [(x, -9.9, z) for x, z in arch], [tuple(range(n, -1, -1))], WOOD)
box("hangar", 0, 9.95, 0, 14, 0.3, 5.6, SLATE)
box("hangar", 0, -9.95, 0, 14, 0.3, 5.6, SLATE)
windows("hangar", [(x, s * 10.1, 5.9) for s in (-1, 1) for x in (-3, 0, 3)], False)
for x, y, high in ((-3.6, 1.5, 13), (2.6, -1.8, 15), (4.4, 3, 11), (-0.8, 4.4, 12), (-2, -4, 11)):
    turned("firs", x, y, [(0.35, 0), (0.3, 3)], BARK, 7)
    m = random.choice(NEEDLES)
    for k in range(5):
        t = k / 5
        r = 3.1 * (1 - t) + 0.45
        turned("firs", x, y, [(r, 1.6 + (high - 2) * t), (r * 0.55, 1.6 + (high - 2) * (t + 0.12)), (0.06, 1.6 + (high - 2) * min(1, t + 0.30))], m, 11, False, 0.16)
for x, y, r in ((-3.6, 0.8, 3.7), (3.4, -1.6, 4.1), (1.4, 4, 3.2)):
    turned("oaks", x, y, [(0.5, 0), (0.4, 4)], BARK, 7)
    for k in range(9):
        a, s = random.uniform(0, 6.3), r * random.uniform(0.45, 0.66)
        d, z = random.uniform(0, 0.55) * r, 3.4 + r * random.uniform(0.35, 1.35)
        turned("oaks", x + d * math.cos(a), y + d * math.sin(a), [(s * math.sin(math.pi * j / 6) + 0.02, z - s * math.cos(math.pi * j / 6)) for j in range(7)], random.choice(LEAVES), 9, False, 0.10)
high = [(0.9, 4.6), (2.2, 6.0), (4.6, 8.8), (6.9, 12.0), (7.9, 15.2), (7.6, 18.0), (6.0, 20.6), (3.4, 22.3), (0.05, 22.9)]
points = [(r * math.cos(2 * math.pi * i / 32), r * math.sin(2 * math.pi * i / 32), z) for r, z in high for i in range(32)]
faces = [(j * 32 + i, j * 32 + (i + 1) % 32, (j + 1) * 32 + (i + 1) % 32, (j + 1) * 32 + i) for j in range(8) for i in range(32)]
add("balloon", points, faces, (SILK, (SILK2, [1 if (i // 4) % 2 else 0 for j in range(8) for i in range(32)])), True)
box("balloon", 0, 0, 0.4, 1.7, 1.7, 1.4, BASKET)
for s in (-1, 1):
    box("balloon", s * 0.75, s * 0.75, 1.8, 0.12, 0.12, 3, BASKET)
    box("balloon", -s * 0.75, s * 0.75, 1.8, 0.12, 0.12, 3, BASKET)

# One span of the viaduct, from the middle of one arch's pier to the next, seen square on.
n = 20
half, foot = SPAN / 2 - 3.2, 9.0
top = [(-half * math.cos(math.pi * i / n), foot + half * 0.98 * math.sin(math.pi * i / n)) for i in range(n + 1)]
for y in (-3.0, 3.0):
    outline = [(-SPAN / 2, 0), (-half, 0)] + top + [(half, 0), (SPAN / 2, 0), (SPAN / 2, DECK), (-SPAN / 2, DECK)]
    add("span", [(x, y, z) for x, z in outline], [tuple(range(len(outline)))], STONE)
edge = [(-half, 0)] + top + [(half, 0)]
add("span", [(x, y, z) for y in (-3, 3) for x, z in edge], [(i, i + 1, len(edge) + i + 1, len(edge) + i) for i in range(len(edge) - 1)], STONE)
for s in (-1, 1):
    box("span", 0, s * 3.2, DECK - 1.0, SPAN, 0.5, 2.0, PLASTER)
    for k in range(6):
        box("span", (k - 2.5) * SPAN / 6, s * 3.35, DECK - 2.0, 1.2, 0.5, 1.0, STONE)
    for e in (-1, 1):
        box("span", e * (SPAN / 2 - 1.6), s * 3.3, 0, 3.4, 0.9, DECK - 1, STONE)
        box("span", e * (SPAN / 2 - 1.6), s * 3.3, foot - 0.4, 6.4, 1.1, 0.8, PLASTER)

# A gate: a gold ring with a pale rim, seen square on.
for r, thin, m in ((9.0, 0.75, GOLD), (9.75, 0.28, mat("Rim", "fff3cf", 0.4, 1.4))):
    n, k = 72, 10
    points = [((r + thin * math.cos(2 * math.pi * j / k)) * math.cos(2 * math.pi * i / n), thin * math.sin(2 * math.pi * j / k), (r + thin * math.cos(2 * math.pi * j / k)) * math.sin(2 * math.pi * i / n)) for i in range(n) for j in range(k)]
    add("gate", points, [(i * k + j, i * k + (j + 1) % k, (i + 1) % n * k + (j + 1) % k, (i + 1) % n * k + j) for i in range(n) for j in range(k)], m, True)

scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.refresh_devices()
for d in prefs.devices:
    d.use = d.type == "OPTIX"
scene.cycles.device = "GPU" if any(d.use for d in prefs.devices) else "CPU"
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 3
scene.render.film_transparent = True
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Khronos PBR Neutral"
scene.world = bpy.data.worlds.new("Evening")
back = scene.world.node_tree.nodes["Background"].inputs
back[0].default_value, back[1].default_value = rgb("a9bedc"), 0.85
sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
sun.data.energy, sun.data.angle, sun.data.color = 5.0, 0.02, rgb("ffcf92")[:3]
towards = Vector((math.sin(SUN_FROM) * math.cos(SUN_UP), math.cos(SUN_FROM) * math.cos(SUN_UP), math.sin(SUN_UP)))
sun.rotation_euler = towards.to_track_quat("Z", "Y").to_euler()
scene.collection.objects.link(sun)
camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
camera.data.type = "ORTHO"
scene.collection.objects.link(camera)
scene.camera = camera


def shoot(name, wide, high, metres, heading, up, middle):
    """`heading` is the way the camera looks, from north to the right."""
    look = Vector((math.sin(heading) * math.cos(up), math.cos(heading) * math.cos(up), -math.sin(up)))
    camera.location = Vector((0, 0, middle)) - look * 200
    camera.data.clip_end = 1000
    camera.rotation_euler = look.to_track_quat("-Z", "Y").to_euler()
    camera.data.ortho_scale = metres * max(1, high / wide)
    scene.render.resolution_x, scene.render.resolution_y = wide * TWICE, high * TWICE
    scene.render.filepath = str(OUT / f"{name}.png")
    bpy.ops.render.render(write_still=True)


def only(kind):
    for k, all_ in group.items():
        for o in all_:
            o.hide_render = k != kind


OUT.mkdir(parents=True, exist_ok=True)
for name, wide, high, metres in KINDS:
    if WANTED and name not in WANTED:
        continue
    only(name)
    # The foot of the picture is just under the ground.
    middle = metres * high / wide / 2 / math.cos(CAMERA_UP) - 0.8
    for k in range(SIDES):
        shoot(f"{name}_{k}", wide, high, metres, 2 * math.pi * k / SIDES, CAMERA_UP, middle)
only("span")
# The viaduct runs from north-west to south-east, so one side has the sun and the other is in shade.
for name, way in (("span_lit", 45), ("span_dark", 225)):
    for o in group["span"]:
        o.rotation_euler.z = math.radians(-45)
    shoot(name, 88, 70, SPAN, math.radians(way), 0, 17.5)
only("gate")
for o in group["gate"]:
    o.rotation_euler.z = math.radians(-45)
shoot("gate", 96, 96, 20.6, math.radians(45), 0, 0)
