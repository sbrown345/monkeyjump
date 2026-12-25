"""Models a stretch of the stand, the boards beside the track, the starting blocks and the clouds, and photographs them.

blender -b --factory-startup --python art/stadium.py -- <out folder> [crowd] [pieces]
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

OUT = Path(sys.argv[sys.argv.index("--") + 1])
SCALE = json.loads((OUT / "plan.json").read_text())
FINER = 2
LONG = round(SCALE["tiles"] * SCALE["tileM"])
CHEERS = SCALE["cheers"]
SHIRTS = [0xF4660F, 0x0F9A8C, 0x7434B8, 0x2E68E0, 0xD8303A, 0xF8C414, 0xEE5F9B, 0xF1F1EC, 0x4DB6E8, 0x7CC244, 0xF39A4A]
SKINS = [0xB56A38, 0xF2B98C, 0xF6C49C, 0x6B3B22, 0xD99A62, 0x54301F, 0xEDB48E]
HAIRS = [0x3A2018, 0x1C1210, 0xE8AE30, 0xB4481A, 0xA9A6A2, 0x5A3420]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "OPTIX"
scene.cycles.device = "GPU"
scene.cycles.samples = 64
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.view_settings.view_transform = "Standard"
scene.render.image_settings.color_mode = "RGBA"
world = scene.world = bpy.data.worlds.new("day")
world.use_nodes = True
sky = world.node_tree.nodes["Background"].inputs
sky[0].default_value, sky[1].default_value = (0.80, 0.88, 1.0, 1), 0.85


def sun(way, power, colour, soft):
    data = bpy.data.lights.new("sun", "SUN")
    data.energy, data.color, data.angle = power, colour, math.radians(soft)
    o = bpy.data.objects.new("sun", data)
    o.rotation_euler = Vector(way).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(o)


sun((-0.45, 0.75, -0.55), 2.7, (1.0, 0.94, 0.84), 10)
paints, shapes = {}, {}


def paint(colour):
    if colour not in paints:
        m = paints[colour] = bpy.data.materials.new("paint")
        m.use_nodes = True
        c = [((colour >> s) & 255) / 255 for s in (16, 8, 0)]
        shader = m.node_tree.nodes["Principled BSDF"].inputs
        shader["Base Color"].default_value = (*[v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c], 1)
        shader["Roughness"].default_value = 0.7
    return paints[colour]


def put(kind, colour, at, size, turn=(0, 0, 0), room=None):
    """A ball, a rounded box or a post, of this size across each way."""
    if (kind, colour) not in shapes:
        if kind == "ball":
            bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.5)
        elif kind == "post":
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.5, depth=1)
        else:
            bpy.ops.mesh.primitive_cube_add(size=1)
        o = bpy.context.object
        if kind != "box":
            bpy.ops.object.shade_smooth()
        o.data.materials.append(paint(colour))
        shapes[kind, colour] = o.data
        bpy.data.objects.remove(o)
    o = bpy.data.objects.new(kind, shapes[kind, colour])
    o.location, o.scale, o.rotation_euler = at, size, turn
    (room or scene.collection).objects.link(o)
    return o


def room(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c


def stand():
    fixed, moving = room("stand"), [room(f"cheer{i}") for i in range(CHEERS)]
    rng = random.Random(4)
    # Each thing is there again a whole length on either side, so that the pictures join.
    around = (-LONG, 0, LONG)
    deep, rise, rows = 0.80, 0.52, 7
    front = 1.15
    for k in around:
        mid = LONG / 2 + k
        put("box", 0xF6E7CF, (mid, 0, front / 2), (LONG, 0.3, front), room=fixed)
        put("box", 0xD9543F, (mid, -0.04, front - 0.10), (LONG, 0.36, 0.20), room=fixed)
        for r in range(rows):
            put("box", 0xC98D5B, (mid, 0.6 + r * deep, front + r * rise - 0.9), (LONG, deep, 1.0), room=fixed)
        put("box", 0x8A5E42, (mid, 0.5 + rows * deep, 3.6), (LONG, 0.2, 7.2), room=fixed)
        for i in range(int(LONG / 4)):
            x = i * 4 + k
            put("post", 0xE2A868, (x, 0.05, 3.4), (0.20, 0.20, 5.0), room=fixed)
        # A scalloped awning in stripes, each with its own rounded end.
        n = int(LONG / 0.8)
        for i in range(n):
            x, colour = (i + 0.5) * 0.8 + k, (0xE4574A, 0xFFF0D8)[i % 2]
            put("box", colour, (x, 2.6, 6.95), (0.8, 6.0, 0.12), (math.radians(8), 0, 0), room=fixed)
            put("box", colour, (x, -0.42, 6.35), (0.8, 0.10, 0.50), room=fixed)
            put("ball", colour, (x, -0.42, 6.10), (0.8, 0.10, 0.62), room=fixed)
        for i in range(int(LONG / 8)):
            x = i * 8 + 2 + k
            put("post", 0xE2A868, (x, 0.2, 7.5), (0.09, 0.09, 1.7), room=fixed)
            put("ball", 0xF8C414, (x, 0.2, 8.36), (0.18, 0.18, 0.18), room=fixed)
            put("box", SHIRTS[(i * 3 + 1) % len(SHIRTS)], (x + 0.48, 0.2, 7.98), (0.90, 0.04, 0.52), (0, 0.10, 0.2), room=fixed)
    for i in range(int(LONG / 1.1)):
        x = i * 1.1 + rng.uniform(-0.2, 0.2)
        size = rng.uniform(0.55, 0.95)
        for b in range(4):
            spot = (x + rng.uniform(-0.4, 0.4), -0.8 + rng.uniform(-0.2, 0.2), size * rng.uniform(0.25, 0.6))
            across = size * rng.uniform(0.7, 1.0)
            green = rng.choice([0x58A83A, 0x6CBE42, 0x4B9A34])
            for k in around:
                put("ball", green, (spot[0] + k, spot[1], spot[2]), (across,) * 3, room=fixed)
    for i in range(int(LONG / 5)):
        x = i * 5 + rng.uniform(0, 3)
        for b in range(9):
            spot = (x + rng.uniform(-1.5, 1.5), 13 + rng.uniform(-0.8, 0.8), 6.6 + rng.uniform(-0.9, 1.0))
            across = rng.uniform(1.2, 2.0)
            green = rng.choice([0x5FB03C, 0x78C848, 0x4F9F38])
            for k in around:
                put("ball", green, (spot[0] + k, spot[1], spot[2]), (across,) * 3, room=fixed)
    for r in range(rows):
        n = int(LONG / 0.58)
        for i in range(n):
            x = (i + 0.5 * (r % 2) + rng.uniform(-0.12, 0.12)) * LONG / n
            if x % 16 > 14.9:
                continue
            shirt, skin, hair = rng.choice(SHIRTS), rng.choice(SKINS), rng.choice(HAIRS)
            floor = front + r * rise - 0.4
            y = 0.55 + r * deep
            waves, late, big = rng.random() < 0.45, rng.randrange(CHEERS), rng.uniform(0.92, 1.08)
            for c in range(CHEERS):
                up = (c + late) % CHEERS == 0
                z = floor + (0.13 if up else 0.0)
                for k in around:
                    at = x + k
                    if not -1 < at < LONG + 1:
                        continue
                    put("ball", shirt, (at, y, z + 0.42), (0.46 * big, 0.36, 0.72), room=moving[c])
                    put("ball", skin, (at, y - 0.02, z + 0.92), (0.36 * big,) * 3, room=moving[c])
                    put("ball", hair, (at, y + 0.05, z + 0.98), (0.39 * big, 0.36, 0.36), room=moving[c])
                    if waves and up:
                        for s in (-1, 1):
                            put("ball", skin, (at + s * 0.25, y - 0.05, z + 0.98), (0.11, 0.11, 0.50), (0, s * 0.35, 0), room=moving[c])
    return fixed, moving


def words(text, at, tall, colour, home):
    data = bpy.data.curves.new("words", "FONT")
    data.body, data.size, data.align_x, data.align_y, data.extrude, data.offset = text, tall, "CENTER", "CENTER", 0.02, 0.014
    data.materials.append(paint(colour))
    o = bpy.data.objects.new("words", data)
    o.location, o.rotation_euler = at, (math.pi / 2, 0, 0)
    home.objects.link(o)


def board(text, wide, tall, colour, ink):
    home = room(text)
    for s in (-1, 1):
        put("post", 0xE2A868, (s * wide * 0.36, 0.06, 0.55), (0.09, 0.09, 1.1), room=home)
    put("box", ink, (0, 0.02, 0.62 + tall / 2), (wide + 0.12, 0.10, tall + 0.12), room=home)
    put("box", colour, (0, -0.03, 0.62 + tall / 2), (wide, 0.10, tall), room=home)
    words(text, (0, -0.10, 0.62 + tall / 2), tall * 0.95, ink, home)
    return home


def blocks():
    home = room("blocks")
    put("box", 0x6A7480, (-0.62, 0, 0.03), (1.0, 0.09, 0.05), room=home)
    for x, s, colour in ((-0.67, 1, 0x3E78C8), (-0.95, -1, 0x3E78C8)):
        put("box", colour, (x, s * 0.075, 0.12), (0.07, 0.13, 0.25), (0, math.radians(-32), 0), room=home)
    return home


def cloud(n):
    home = room(f"cloud{n}")
    rng = random.Random(20 + n)
    for i in range(9):
        t = i / 8 * 2 - 1
        across = (1.0 - 0.6 * abs(t)) * rng.uniform(1.0, 1.35)
        put("ball", 0xFFFFFF, (t * 1.9, rng.uniform(-0.2, 0.2), across * 0.32), (across * 1.15, across, across), room=home)
    return home


camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.sensor_fit = "HORIZONTAL"


def photograph(name, shown, wide, tall):
    for c in scene.collection.children:
        c.hide_render = c.name not in shown
    scene.render.resolution_x, scene.render.resolution_y = wide * FINER, tall * FINER
    scene.render.filepath = str(OUT / f"{name}.png")
    bpy.ops.render.render(write_still=True)


def straight(name, shown, centre, scale, wide, tall):
    camera.data.type, camera.data.ortho_scale = "ORTHO", wide / scale
    camera.location, camera.rotation_euler = (centre[0], -40, centre[1]), (math.pi / 2, 0, 0)
    photograph(name, shown, wide, tall)


def crowd():
    fixed, moving = stand()
    wide, tall = SCALE["tiles"] * SCALE["tilePx"][0], SCALE["tilePx"][1]
    across = SCALE["tilePx"][0] / SCALE["tileM"]
    for i, c in enumerate(moving):
        straight(f"stand{i}", (fixed.name, c.name), (LONG / 2, tall / across / 2), across, wide, tall)


def pieces():
    for text, name in SCALE["boards"]:
        big = text == "FINISH"
        home = board(text, 3.1 if big else 0.95, 0.85 if big else 0.62, 0xF8C414 if big else 0xFFF8EC, 0xB5352B if big else 0x2C3E63)
        w, h = (156, 78) if big else (52, 64)
        straight(name, (home.name,), (0, h / 2 / SCALE["boardScale"]), SCALE["boardScale"], w, h)
    for n in range(2):
        straight(f"cloud{n}", (cloud(n).name,), (0, 0.35), 26, 128, 48)
    b = SCALE["blocks"]
    camera.data.type = "PERSP"
    camera.data.lens_unit = "MILLIMETERS"
    camera.location, camera.rotation_euler = b["camera"], (math.pi / 2, 0, math.radians(b["turn"] - 90))
    camera.data.lens = b["focal"] * 36 / b["wide"]
    camera.data.shift_x, camera.data.shift_y = 0.5 - b["shift"][0] / b["wide"], (b["shift"][1] - b["tall"] / 2) / b["wide"]
    photograph("blocks", (blocks().name,), b["wide"], b["tall"])


for part in sys.argv[sys.argv.index("--") + 2:]:
    dict(crowd=crowd, pieces=pieces)[part]()
