"""The cellar's parts: dark stone, the side of a flight of steps, and the two pictures that the steps are laid with.

blender -b --factory-startup --python demos/kitbash/art/cellar.py    # the steps' pictures, from straight before each
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
import parts as P
import plan as K

STONES = ("stone", "stone", "damp", "pale")
RUN, RISE = 2 / K.STEPS, K.RAISED / K.STEPS


def stone(name, colour, rough, noise, bump, scale):
    """Rock with grain that stands out, unlike the smooth parts of the levels above."""
    P.material(name, colour, rough, noise=noise)
    m = P.MATERIALS[name]
    n, l = m.node_tree.nodes, m.node_tree.links
    grain, raised, where = n.new("ShaderNodeTexNoise"), n.new("ShaderNodeBump"), n.new("ShaderNodeTexCoord")
    grain.inputs["Scale"].default_value, grain.inputs["Detail"].default_value = scale, 8
    raised.inputs["Strength"].default_value, raised.inputs["Distance"].default_value = bump, 0.05
    l.new(where.outputs["Object"], grain.inputs["Vector"])
    l.new(grain.outputs["Fac"], raised.inputs["Height"])
    l.new(raised.outputs["Normal"], n["Principled BSDF"].inputs["Normal"])


def materials():
    stone("stone", (0.58, 0.56, 0.53), 0.7, 0.45, 0.9, 11)
    stone("damp", (0.42, 0.44, 0.42), 0.4, 0.5, 0.9, 13)
    stone("pale", (0.72, 0.68, 0.61), 0.8, 0.4, 0.8, 10)
    stone("worn", (0.70, 0.67, 0.62), 0.6, 0.4, 0.6, 9)
    P.material("mortar", (0.13, 0.12, 0.11), 0.95)
    P.material("black", (0.03, 0.03, 0.03), 0.95, noise=0)
    P.material("wrought", (0.30, 0.29, 0.30), 0.45, 0.5)


def courses(wide, high, tall, seed, hole=None, near=0.0):
    """Rows of rough blocks from one edge to the other, `tall` high, which meet the next wall's."""
    luck = random.Random(seed)
    P.box(0, wide, 0, high, near + 0.05, near + 0.1, "mortar", 0)
    for row in range(round(high / tall)):
        x = -0.17 if row % 2 else 0
        while x < wide - 0.01:
            long = 1 / 3
            a, b = max(0, x), min(wide, x + long)
            x += long
            z0, z1 = row * tall, (row + 1) * tall
            if b - a < 0.02 or hole and hole((a + b) / 2, (z0 + z1) / 2):
                continue
            P.box(a + (0.008 if a > 0 else 0), b - (0.008 if b < wide else 0), z0 + 0.008, z1 - 0.008, near + (luck.uniform(0, 0.03) if a > 0 and b < wide else 0.012), near + 0.09, luck.choice(STONES), 0.018)


def vault():
    courses(1, 2.5, 0.25, 4)
    P.box(0, 1, 0, 0.12, -0.03, 0.08, "damp", 0.02)
    P.box(0, 1, 1.72, 1.80, -0.035, 0.08, "pale", 0.015)


def arch():
    inside = lambda x, z: abs(x - 0.5) < 0.27 and 0.1 < z < 1.05 or math.hypot(x - 0.5, z - 1.05) < 0.27
    courses(1, 2.5, 0.25, 9, inside)
    P.box(0.2, 0.8, 0.1, 1.4, 0.098, 0.11, "black", 0)
    for i in range(11):
        a = math.pi * (i + 0.5) / 11
        o = P.box(-0.044, 0.044, -0.06, 0.06, -0.035, 0.08, "pale" if i % 2 else "worn", 0.01)
        o.matrix_world = Matrix.Translation((0.5 + math.cos(a) * 0.33, 0, 1.05 + math.sin(a) * 0.33)) @ Matrix.Rotation(math.pi / 2 - a, 4, "Y") @ o.matrix_world
    for s in (-1, 1):
        for i in range(4):
            P.box(0.5 + s * 0.33 - 0.06, 0.5 + s * 0.33 + 0.06, 0.1 + i * 0.237, 0.33 + i * 0.237, -0.03, 0.08, "pale" if i % 2 else "worn", 0.012)
    for x in (0.32, 0.41, 0.5, 0.59, 0.68):
        P.rod(x, 0.1, 1.3, 0.014, 0.07, "wrought")
    P.box(0.23, 0.77, 0.6, 0.63, 0.055, 0.085, "wrought", 0)
    P.box(0, 1, 0, 0.12, -0.03, 0.08, "damp", 0.02)
    P.box(0, 1, 1.72, 1.80, -0.035, 0.08, "pale", 0.015)


def ashlar():
    """The wall over a landing: what `vault` is from its height on."""
    courses(1, 1.5, 0.25, 6)
    P.box(0, 1, 0.72, 0.80, -0.035, 0.08, "pale", 0.015)


def in_a_row(build, times=2):
    """Two squares of a wall, or more, in the width of one."""
    build()
    for o in list(bpy.data.objects):
        for i in range(1, times if o.type == "MESH" else 0):
            again = o.copy()
            again.data = o.data.copy()
            again.matrix_world = Matrix.Translation((i, 0, 0)) @ o.matrix_world
            bpy.context.collection.objects.link(again)
    P.squeezed(times)


def vaults():
    in_a_row(vault)


def ashlars():
    in_a_row(ashlar)


def footing():
    courses(1, 0.875, 0.2187, 7)
    P.box(0, 1, 0.875, 1, -0.035, 0.08, "worn", 0.018)


def flight():
    """The side of a flight that goes up to the right. It is two squares long here, and stretched to the real one's length."""
    for i in range(K.STEPS):
        x0, z = (i + 0.5) * RUN, (i + 1) * RISE
        x1 = min(2.05, x0 + RUN)
        # Thin, or its top would show behind the steps' own.
        P.box(x0, x1, z - 0.045, z, -0.02, 0.0, "worn", 0.006)
        foot = 0
        for n in range(math.ceil((z - 0.045) / 0.25 - 0.01)):
            top = min(z - 0.05, foot + 0.25)
            P.box(x0 + 0.004, x1 - 0.004, foot + 0.004, top - 0.004, -0.012 + 0.004 * ((i * 3 + n) % 3), 0.004, STONES[(i + 2 * n) % 4], 0.006)
            foot = top
    P.squeezed()


def tread():
    """Two worn slabs as seen from above, their front edge at the bottom of the picture."""
    P.box(-0.1, 1.1, -0.1, 0.4, 0.03, 0.05, "mortar", 0)
    for x0, x1, name in ((0, 0.56, "worn"), (0.565, 1, "pale")):
        P.box(x0, x1, 0.0, 0.3, 0.0, 0.05, name, 0.02)


def riser():
    P.box(-0.1, 1.1, -0.1, 0.4, 0.03, 0.05, "mortar", 0)
    for i, (x0, x1) in enumerate(((0, 0.3), (0.305, 0.72), (0.725, 1))):
        P.box(x0, x1, 0.0, RISE - 0.028, 0.006 + 0.006 * (i % 2), 0.05, STONES[i + 1], 0.012)
    P.box(0, 1, RISE - 0.03, RISE + 0.02, -0.012, 0.05, "worn", 0.01)


def flat_picture(build, size, high):
    scene, cam = P.stage()
    P.quick(scene, 96)
    materials()
    build()
    P.by_lantern(scene)
    cam.data.type, cam.data.sensor_fit, cam.data.ortho_scale = "ORTHO", "HORIZONTAL", 1
    cam.location, cam.rotation_euler = (0.5, -2, high / 2), (math.pi / 2, 0, 0)
    r = scene.render
    r.resolution_x, r.resolution_y = size[0] * 4, size[1] * 4
    r.pixel_aspect_x = 1
    r.pixel_aspect_y = high * r.resolution_x / r.resolution_y if high * r.resolution_x / r.resolution_y >= 1 else 1
    if high * r.resolution_x / r.resolution_y < 1:
        r.pixel_aspect_x, r.pixel_aspect_y = r.resolution_y / (high * r.resolution_x), 1
    r.filepath = str(P.RAW / f"step-{build.__name__}.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    P.RAW.mkdir(parents=True, exist_ok=True)
    flat_picture(tread, K.TREAD, RUN)
    flat_picture(riser, K.RISER, RISE)
