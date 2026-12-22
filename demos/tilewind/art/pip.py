"""Models Pip and the stars in Blender and renders their sprites at the scale of the level's pictures.

blender -b --factory-startup --python demos/tilewind/art/pip.py          writes out/tilewind/sprites/*.png
"""
import json
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

OUT = Path(__file__).resolve().parents[3] / "out" / "tilewind"
LEVEL = json.loads((OUT / "level.json").read_text()) if __name__ == "__main__" else None
CELL = 64
COLORS = dict(skin=0xF2C894, poncho=0xF05A2C, band=0xFFD25A, boots=0x5B3A2A, leaf=0x7BD640, stem=0x4B9A3A, pants=0x3C5A8C, hood=0x8A5630, star=0xFFD23C, rim=0xFFF6B8, eye=0x2A1A20)
FOOT_ROW = 58


def linear(color):
    c = [((color >> s) & 255) / 255 for s in (16, 8, 0)]
    return (*[v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c], 1.0)


def solid(name, verts, faces, material, at, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(at @ Vector(v)) for v in verts], [], faces)
    data.materials.append(bpy.data.materials[material])
    data.polygons.foreach_set("use_smooth", [smooth] * len(data.polygons))
    data.update()
    bpy.context.collection.objects.link(bpy.data.objects.new(name, data))


def lathe(material, profile, at, sides=20, wave=lambda a, i: 1.0):
    verts = [(r * wave(2 * math.pi * k / sides, i) * math.cos(2 * math.pi * k / sides), r * wave(2 * math.pi * k / sides, i) * math.sin(2 * math.pi * k / sides), z)
             for i, (r, z) in enumerate(profile) for k in range(sides)]
    faces = [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for i in range(len(profile) - 1) for k in range(sides)]
    faces += [tuple(range(sides))[::-1], tuple(range((len(profile) - 1) * sides, len(profile) * sides))]
    solid(material, verts, faces, material, at)


def ball(material, radius, at, squash=(1, 1, 1)):
    n = 12
    profile = [(max(math.sin(math.pi * i / n), 0.002) * radius, -math.cos(math.pi * i / n) * radius) for i in range(n + 1)]
    lathe(material, profile, at @ Matrix.Diagonal((*squash, 1)))


def limb(material, a, b, r0, r1, at):
    a, b = Vector(a), Vector(b)
    turn = (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    lathe(material, [(r0, 0), (r1, (b - a).length)], at @ Matrix.Translation(a) @ turn, 10)


T = Matrix.Translation


def R(degrees, axis):
    return Matrix.Rotation(math.radians(degrees), 4, axis)


def pip(stride=0.0, lift=0.0, bob=0.0, arms=0.0, spread=0.0, body=Matrix(), sway=0.0, flutter=0.0, sprout=0.0):
    """Faces +Y with the feet at the origin. stride and lift swing the legs, spread opens the arms."""
    at = body @ Matrix.Scale(0.84, 4) @ T((0, 0, bob))
    for side in (-1, 1):
        swing = stride * side
        hip = (0.10 * side, 0, 0.34)
        foot = (0.11 * side, 0.26 * swing, 0.09 + 0.20 * max(0, -swing) * abs(stride) + lift * (0.10 if side > 0 else 0.02))
        limb("pants", hip, foot, 0.075, 0.07, at)
        ball("boots", 0.115, at @ T(foot), (0.95, 1.35, 0.8))
        shoulder = (0.15 * side, 0, 0.62)
        down = (0.29 * side, 0.20 * -swing, 0.36 + 0.10 * abs(swing))
        out = (0.52 * side, -0.03, 0.66 + arms * 0.25)
        hand = [d * (1 - spread) + o * spread for d, o in zip(down, out)]
        limb("poncho", shoulder, hand, 0.10, 0.065, at)
        ball("skin", 0.075, at @ T(hand))
    hem = lambda a, i: 1 + (0.07 * math.sin(5 * a + flutter) if i == 0 else 0.03 * math.sin(5 * a + flutter) if i == 1 else 0)
    cloak = at @ T((0, 0, 0.3)) @ R(sway, "X")
    lathe("poncho", [(0.33, 0), (0.29, 0.10), (0.22, 0.28), (0.12, 0.44)], cloak, wave=hem)
    lathe("band", [(0.318, 0.055), (0.302, 0.105)], cloak @ Matrix.Diagonal((1.02, 1.02, 1, 1)), wave=hem)
    head = at @ T((0, 0.02, 0.91)) @ R(-sway * 0.3, "X")
    ball("skin", 0.225, head, (1.05, 1, 0.95))
    for side in (-1, 1):
        ball("eye", 0.036, head @ T((0.085 * side, 0.213, -0.01)), (0.8, 0.5, 1.5))
    ball("hood", 0.24, head @ T((0, -0.035, 0.03)), (1.05, 0.98, 0.98))
    lathe("band", [(0.255, 0), (0.255, 0.05)], head @ T((0, -0.02, -0.06)))
    limb("stem", (0, 0, 0.2), (0.0, -0.02, 0.36), 0.03, 0.022, head)
    for side in (-1, 1):
        leaf = head @ T((0, -0.02, 0.36)) @ R(side * (58 + sprout), "Y") @ T((0, 0, 0.14))
        ball("leaf", 0.15, leaf, (0.30, 0.62, 1.0))


def star(turn):
    at = T((0, 0, 0.45)) @ R(turn, "Z")
    points = [(math.sin(math.pi * k / 5) * (0.42 if k % 2 == 0 else 0.20), math.cos(math.pi * k / 5) * (0.42 if k % 2 == 0 else 0.20)) for k in range(10)]
    verts = [(x, 0.03, z) for x, z in points] + [(x, -0.03, z) for x, z in points] + [(0, 0.15, 0), (0, -0.15, 0)]
    faces = [(k, (k + 1) % 10, 20) for k in range(10)] + [((k + 1) % 10 + 10, k + 10, 21) for k in range(10)]
    faces += [(k, k + 10, (k + 1) % 10 + 10, (k + 1) % 10) for k in range(10)]
    solid("star", verts, faces, "star", at, smooth=False)


def flying(bank, beat):
    tilt = T((0, 0, 0.95)) @ R(bank, "Y") @ R(-62, "X") @ T((0, 0, -0.62))
    return lambda: pip(stride=0.18, spread=1.0, arms=beat, body=tilt, sway=-6, flutter=beat * 3, sprout=10 * beat)


POSES = {
    **{f"run{k}": (lambda s=math.sin(2 * math.pi * k / 8), c=math.cos(4 * math.pi * k / 8), f=k: pip(stride=s * 1.05, bob=0.045 - 0.045 * c, sway=-9, flutter=f * 0.8, sprout=-7 * c)) for k in range(8)},
    "idle0": lambda: pip(),
    "idle1": lambda: pip(bob=0.02, flutter=1.2, sprout=5),
    "jump0": lambda: pip(stride=0.55, lift=1, arms=0.9, spread=0.85, sway=-5, sprout=-16),
    "jump1": lambda: pip(stride=-0.35, lift=1, arms=1.3, spread=1, sway=4, flutter=2, sprout=18),
    "left0": flying(-30, 0.3), "left1": flying(-30, -0.5),
    "level0": flying(0, 0.4), "level1": flying(0, -0.4),
    "right0": flying(30, 0.3), "right1": flying(30, -0.5),
    **{f"star{k}": (lambda a=180 * k / 6: star(a)) for k in range(6)},
}


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    for name, color in COLORS.items():
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Base Color"].default_value = linear(color)
        bsdf.inputs["Roughness"].default_value = 1.0
        bsdf.inputs["Specular IOR Level"].default_value = 0.0
    scene.world = bpy.data.worlds.new("world")
    scene.world.use_nodes = True
    background = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
    background.inputs[0].default_value = linear(0xA8C0E8)
    background.inputs[1].default_value = 0.75
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.0
    sun.data.color = (1, 0.95, 0.84)
    sun.rotation_mode = "QUATERNION"
    sun.rotation_quaternion = Vector((0.55, -0.72, 1.0)).to_track_quat("Z", "Y")
    scene.collection.objects.link(sun)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.sensor_width = 36
    camera.data.lens = LEVEL["focal"] / LEVEL["view"] * 36
    camera.matrix_world = T((0, -3.6, 1.75)) @ R(90 - 9, "X")
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = LEVEL["view"]
    scene.render.use_border = scene.render.use_crop_to_border = True
    foot = LEVEL["view"] / 2 + LEVEL["focal"] * math.tan(math.atan2(1.75, 3.6) - math.radians(9))
    top = round(foot) - FOOT_ROW
    left = (LEVEL["view"] - CELL) // 2
    scene.render.border_min_x, scene.render.border_max_x = left / LEVEL["view"], (left + CELL) / LEVEL["view"]
    scene.render.border_max_y, scene.render.border_min_y = 1 - top / LEVEL["view"], 1 - (top + CELL) / LEVEL["view"]
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    return scene


if __name__ == "__main__":
    scene = setup()
    (OUT / "sprites").mkdir(exist_ok=True)
    for name, pose in POSES.items():
        for obj in [o for o in scene.collection.all_objects if o.type == "MESH"]:
            bpy.data.objects.remove(obj)
        pose()
        scene.render.filepath = str(OUT / "sprites" / f"{name}.png")
        bpy.ops.render.render(write_still=True)
