"""Models the hills, the sea and the clouds round the town, and photographs them all the way round from its centre.

blender -b --factory-startup --python demos/tilewind-3d/art/far.py -- pictures          writes out/tilewind-3d/far.exr
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plan as T
import town as M

rng = random.Random(9)
Move = Matrix.Translation


def rise(a, r):
    """Height of the land by bearing and distance. The sea lies from north-east round to the south."""
    deg = math.degrees(a) % 360
    coast = min(abs((deg - 135 + 180) % 360 - 180) / 78, 1.6)
    inland = min(max((coast - 0.85) / 0.45, 0), 1)
    out = max(r - 26, 0)
    hills = inland * (out ** 0.8) * (0.30 + 0.13 * math.sin(3 * a + 1) + 0.09 * math.sin(7 * a + 2) + 0.05 * math.sin(r * 0.08 + 5 * a))
    fall = (1 - inland) * -min(out * 0.42, 11)
    return hills + fall - 0.05


def at(deg, r, lift=0.0):
    a = math.radians(deg)
    return Vector((math.sin(a) * r, math.cos(a) * r, rise(a, r) + lift))


def land():
    kit = M.Kit("land")
    n = 240
    rings = [22 * 1.075 ** k for k in range(44)]
    verts = [(math.sin(2 * math.pi * i / n) * r, math.cos(2 * math.pi * i / n) * r, rise(2 * math.pi * i / n, r)) for r in rings for i in range(n)]
    for j in range(len(rings) - 1):
        for i in range(n):
            q = [j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i]
            field = (int(i / 9) * 7 + int(j / 4) * 13) % 5
            tint = [(1, 1, 1), (1.12, 1.08, 0.8), (0.86, 0.94, 0.9), (1.05, 1.1, 0.9), (0.92, 1.0, 0.8)][field]
            low = min(verts[k][2] for k in q)
            kit.add("slab" if low < -9.4 else "grass", [verts[k] for k in q[::-1]], [(0, 1, 2, 3)], None, tint if low > -9.4 else 1.1)
    kit.finish()
    kit = M.Kit("sea")
    for j in range(60):
        r0, r1 = 60 * 1.09 ** j, 60 * 1.09 ** (j + 1)
        for i in range(120):
            a, b = 2 * math.pi * i / 120, 2 * math.pi * (i + 1) / 120
            v = 0.72 + 0.35 * min(j / 40, 1) + rng.uniform(-0.05, 0.05)
            kit.add("water", [(math.sin(t) * r, math.cos(t) * r, -9) for r, t in ((r0, a), (r1, a), (r1, b), (r0, b))], [(3, 2, 1, 0)], None, (v * 0.8, v * 0.95, v))
    kit.finish()


def woods():
    kit = M.Kit("woods")
    n = 0
    while n < 520:
        deg, r = rng.uniform(0, 360), 30 * 1.9 ** rng.uniform(0, 3)
        p = at(deg, r)
        if p.z < -1.5 or (r < 60 and rng.random() < 0.55):
            continue
        n += 1
        s = rng.uniform(0.8, 1.5) * (1 + r / 300)
        if rng.random() < 0.45:
            for k, (w, h) in enumerate(((1.5, 0.8), (1.2, 1.9), (0.8, 3.0), (0.45, 4.0))):
                kit.lathe("leaf", [(w * s, h * s), (0.03, (h + 1.6) * s)], Move(p), 9, False, tint=(0.5 + 0.1 * k, 0.66 + 0.1 * k, 0.62 + 0.06 * k))
        else:
            tone = rng.uniform(0.75, 1.1)
            for dx, dz, w in ((0, 2.9, 1.5), (0.95, 2.3, 1.0), (-0.95, 2.4, 1.0)):
                kit.ball("leaf2" if n % 3 == 0 else "leaf", w * s, Move(p + Vector((dx * s, dx * 0.3 * s, dz * s))), (1, 1, 0.9), 0.07, n, 7, 10, tone)
        kit.lathe("bark", [(0.22 * s, -0.5), (0.16 * s, 2 * s)], Move(p), 6)
    kit.finish()


def landmarks():
    kit = M.Kit("landmarks")
    mill = Move(at(318, 62, -0.5))
    kit.lathe("sail", [(3.6, 0), (2.5, 10)], mill, 14)
    kit.lathe("red", [(3.0, 10), (0.05, 13.5)], mill, 14, False)
    hub = mill @ M.spin(180 - 318) @ Move((0, -3.0, 10.2))
    for k in range(4):
        arm = hub @ M.spin(28 + 90 * k, "Y")
        kit.box("timber", (0.28, 0.2, 9), arm @ Move((0, 0, 4.4)))
        for n in range(7):
            kit.box("sail", (1.7, 0.1, 0.95), arm @ Move((1.0, 0, 2.2 + n * 1.08)))
    light = Move((math.sin(math.radians(118)) * 120, math.cos(math.radians(118)) * 120, -9))
    kit.ball("stone", 11, light, (1.3, 1.1, 0.5), 0.1, 3)
    for k in range(6):
        kit.lathe("red" if k % 2 else "sail", [(3.2 - k * 0.22, 4 + k * 4.2), (3.2 - (k + 1) * 0.22, 4 + (k + 1) * 4.2)], light, 16, caps=False)
    kit.lathe("iron", [(2.7, 29.2), (2.7, 30)], light, 16)
    kit.lathe("lamp", [(1.5, 30), (1.5, 33)], light, 12)
    kit.lathe("red", [(2.3, 33), (0.05, 36)], light, 14)
    for deg, r, high, wide, seed in ((84, 150, 40, 13, 1), (150, 130, 30, 10, 2), (200, 190, 52, 17, 3)):
        base = Move((math.sin(math.radians(deg)) * r, math.cos(math.radians(deg)) * r, high))
        kit.ball("stone", wide, base @ Move((0, 0, -wide * 0.35)), (1, 1, 1.05), 0.10, seed, 12, 14, (0.95, 0.85, 0.75))
        kit.ball("grass", wide * 1.02, base @ Move((0, 0, wide * 0.12)), (1, 1, 0.42), 0.05, seed + 5, 10, 16)
        for k in range(9):
            a, q = k * 2.4, wide * 0.72 * math.sqrt((k + 0.5) / 9)
            kit.ball("leaf" if k % 2 else "leaf2", wide * 0.2, base @ Move((q * math.cos(a), q * math.sin(a), wide * 0.6)), (1, 1, 1.1), 0.08, k, 6, 9, 0.95)
    for k in range(5):
        p = Move((math.sin(math.radians(120 + k * 9)) * (170 + k * 40), math.cos(math.radians(120 + k * 9)) * (170 + k * 40), -9))
        kit.add("sail", [(-3, 0, 1.5), (3.4, 0, 1.5), (0, 0, 12)], [(0, 1, 2), (2, 1, 0)], p @ M.spin(-120 - k * 9 + 25))
        kit.box("timber", (8, 2.4, 2), p @ M.spin(-120 - k * 9 + 25))
    for k in range(26):
        deg, r = 225 + k * 6.6 + rng.uniform(-2, 2), 330 + 60 * (k % 3)
        high = rng.uniform(60, 125)
        kit.lathe("chalk", [(high * 1.1, -10), (high * 0.62, high * 0.42), (high * 0.3, high * 0.72), (0.5, high)], Move((math.sin(math.radians(deg)) * r, math.cos(math.radians(deg)) * r, 0)) @ M.spin(rng.uniform(0, 90)), 7, False, tint=(0.62, 0.72, 0.95))
        kit.lathe("white", [(high * 0.31, high * 0.72), (0.5, high * 1.01)], Move((math.sin(math.radians(deg)) * r, math.cos(math.radians(deg)) * r, 0)) @ M.spin(rng.uniform(0, 90)), 7, False)
    kit.finish()
    kit = M.Kit("clouds")
    for k in range(15):
        deg, r = k * 24 + rng.uniform(-7, 7), 520
        base = Vector((math.sin(math.radians(deg)) * r, math.cos(math.radians(deg)) * r, rng.uniform(105, 250)))
        along = Vector((math.cos(math.radians(deg)), -math.sin(math.radians(deg)), 0))
        wide = rng.uniform(26, 60)
        for n in range(22):
            u = rng.uniform(-1, 1)
            size = wide * (0.16 + 0.24 * (1 - u * u) * rng.uniform(0.6, 1))
            kit.ball("white", size, Move(base + along * u * wide + Vector((0, 0, size * 0.6))), (1, 1, 0.8), 0.04, n, 9, 12)
    kit.finish()


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    for name, spec in M.PAINTS.items():
        M.paint(name, *spec)
    land()
    woods()
    landmarks()
    scene, cam = M.cycles(96)
    M.light_up(scene)
    for obj in list(bpy.data.objects):
        if obj.type == "LIGHT" and obj.name.startswith("lamp"):
            bpy.data.objects.remove(obj)
    M.lamp(scene, at(318, 40, 8), 4000, 0xFFC26B, 1)
    layer = bpy.context.view_layer
    layer.use_pass_diffuse_color = True
    layer.use_pass_z = True
    scene.render.film_transparent = True
    scene.render.image_settings.media_type = "MULTI_LAYER_IMAGE"
    scene.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"
    scene.render.image_settings.color_depth = "16"
    c = cam.data
    c.type, c.panorama_type = "PANO", "CENTRAL_CYLINDRICAL"
    c.clip_end = 5000
    c.central_cylindrical_range_u_min, c.central_cylindrical_range_u_max = -math.pi, math.pi
    c.central_cylindrical_range_v_min, c.central_cylindrical_range_v_max = -T.FAR_BELOW / T.FAR_FOCAL, T.FAR_ABOVE / T.FAR_FOCAL
    c.central_cylindrical_radius = 1.0
    cam.matrix_world = Move((0, 0, T.EYE)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    scene.render.resolution_x, scene.render.resolution_y = T.FAR_AROUND * 2, (T.FAR_ABOVE + T.FAR_BELOW) * 2
    scene.render.filepath = str(T.OUT / "far.exr")
    bpy.ops.render.render(write_still=True)
