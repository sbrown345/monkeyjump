"""Models the monsters, the pickups, the weapons and what they fire.

blender -b --factory-startup --python demos/kitbash/art/things.py -- [thing ...]
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import parts as P
import plan as K


def ball(at, size, name):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=at, segments=32, ring_count=20)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.shade_smooth()
    return P.finish(o, name)


def cone(at, toward, r, length, name):
    bpy.ops.mesh.primitive_cone_add(radius1=r, depth=length, location=Vector(at) + Vector(toward).normalized() * length / 2, vertices=12)
    o = bpy.context.object
    o.rotation_euler = Vector(toward).to_track_quat("Z", "Y").to_euler()
    return P.finish(o, name)


def drone(angry):
    ball((0, 0, 0), (0.62, 0.62, 0.58), "rust")
    ball((0, -0.42, 0.1), (0.3, 0.25, 0.3), "steel")
    ball((0, -0.6, 0.1), (0.19, 0.14, 0.19), "amber" if angry else "green")
    ball((0, -0.73, 0.1), (0.07, 0.04, 0.11), "dark")
    for a in range(-2, 3):
        t = a * 0.55
        cone((math.sin(t) * 0.5, 0, math.cos(t) * 0.48), (math.sin(t), 0, math.cos(t)), 0.11, 0.34, "sand")
    for i in range(6):
        x = -0.3 + i * 0.12
        cone((x, -0.5 + abs(x) * 0.4, -0.2), (0, -0.25, -1), 0.05, 0.2 if angry else 0.13, "sand")
    for s in (-1, 1):
        ball((s * 0.66, 0, -0.18), (0.16, 0.22, 0.16), "steel")
        cone((s * 0.66, 0, -0.3), (0, 0, -1), 0.1, 0.24, "amber")


def warden(angry):
    ball((0, 0, 0), (0.7, 0.7, 0.66), "obsidian")
    P.box(-0.72, 0.72, -0.12, 0.06, -0.3, 0.5, "steel", 0.04)
    ball((0, -0.5, 0.18), (0.34, 0.26, 0.3), "steel")
    ball((0, -0.7, 0.18), (0.23, 0.12, 0.2), "ember" if angry else "red")
    ball((0, -0.81, 0.18), (0.05, 0.04, 0.14), "dark")
    for a in range(-3, 4):
        t = a * 0.42
        cone((math.sin(t) * 0.55, 0, math.cos(t) * 0.55), (math.sin(t), 0, math.cos(t)), 0.12, 0.42 if a % 2 else 0.6, "horn")
    for s in (-1, 1):
        P.box(s * 0.86 - 0.14, s * 0.86 + 0.14, -0.35, 0.2, -0.3, 0.2, "rust", 0.03)
        ball((s * 0.86, -0.34, -0.1), (0.1, 0.08, 0.1), "ember" if angry else "dark")
    for i in range(7):
        x = -0.36 + i * 0.12
        cone((x, -0.56 + abs(x) * 0.4, -0.22), (0, -0.2, -1), 0.06, 0.3 if angry else 0.18, "horn")


def brute(pose):
    lift = {0: 0.12, 1: -0.12, 2: 0}[pose]
    ball((0, 0, 0.12), (0.5, 0.4, 0.46), "hide")
    ball((0, -0.24, 0.0), (0.34, 0.26, 0.3), "horn")
    ball((0, -0.3, 0.52), (0.27, 0.26, 0.24), "hide")
    for s in (-1, 1):
        ball((s * 0.12, -0.52, 0.58), (0.06, 0.04, 0.05), "ember")
        cone((s * 0.2, -0.3, 0.66), (s * 1.1, -0.2, 0.8), 0.09, 0.38, "horn")
        ball((s * 0.24, -0.04, -0.42 + s * lift * 0.5), (0.17, 0.18, 0.3), "hide")
        ball((s * 0.24, -0.14, -0.72 + max(0, s * lift)), (0.17, 0.24, 0.1), "dark")
        if pose == 2:
            ball((s * 0.52, -0.3, 0.5), (0.15, 0.15, 0.28), "hide")
            fist = (s * 0.56, -0.5, 0.82)
        else:
            ball((s * 0.55, -0.06, 0.0), (0.15, 0.16, 0.3), "hide")
            fist = (s * 0.58, -0.2, -0.3 - s * lift)
        ball(fist, (0.17, 0.17, 0.16), "steel")
        for i in (-1, 0, 1):
            cone((fist[0] + i * 0.08, fist[1] - 0.12, fist[2]), (i * 0.2, -1, -0.5 if pose != 2 else 0.3), 0.04, 0.18, "horn")
    P.box(-0.18, 0.18, 0.36, 0.42, -0.55, -0.3, "dark", 0.01)
    for i in range(4):
        cone((-0.12 + i * 0.08, -0.54, 0.42), (0, -0.3, -1), 0.03, 0.1, "horn")


def health():
    P.box(-0.5, 0.5, -0.4, 0.4, -0.3, 0.3, "white", 0.08)
    P.box(-0.28, 0.28, -0.09, 0.09, -0.34, -0.2, "green", 0.01)
    P.box(-0.09, 0.09, -0.28, 0.28, -0.34, -0.2, "green", 0.01)


def ammo():
    P.box(-0.5, 0.5, -0.4, 0.15, -0.3, 0.3, "moss", 0.05)
    P.box(-0.52, 0.52, -0.2, -0.1, -0.33, 0.33, "amberpaint", 0.01)
    for i in range(4):
        P.rod(-0.33 + i * 0.22, 0.1, 0.36, 0.085, -0.1, "brass")
        ball((-0.33 + i * 0.22, -0.1, 0.36), (0.085, 0.085, 0.12), "rust")


def key():
    P.box(-0.32, 0.32, -0.5, 0.5, -0.05, 0.05, "scarlet", 0.05)
    P.box(-0.2, 0.2, 0.18, 0.36, -0.07, 0, "white", 0.01)
    P.box(-0.2, 0.2, -0.34, -0.24, -0.07, 0, "ember", 0.01)


def barrel():
    P.rod(0, -0.68, 0.62, 0.46, 0, "scarlet")
    for z in (-0.68, -0.24, 0.2, 0.58):
        P.rod(0, z, z + 0.08, 0.5, 0, "steel")
    P.rod(0, 0.64, 0.67, 0.4, 0, "froth")
    P.rod(0, -0.14, 0.18, 0.468, 0, "amberpaint")
    for i in range(3):
        a = i * 2 * math.pi / 3
        P.box(math.sin(a) * 0.1 - 0.055, math.sin(a) * 0.1 + 0.055, 0.02 + math.cos(a) * 0.09 - 0.05, 0.02 + math.cos(a) * 0.09 + 0.05, -0.5, -0.4, "dark", 0.01)


def gun():
    P.box(-0.16, 0.16, -0.7, -0.2, -0.3, 1.2, "dark", 0.03)
    for s in (-1, 1):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.1, depth=2.2, location=(s * 0.1, 1.2, -0.16), rotation=(math.pi / 2, 0, 0), vertices=24)
        P.finish(bpy.context.object, "steel")
    P.box(-0.23, 0.23, -0.32, -0.12, 0.3, 0.7, "rust", 0.03)
    P.box(-0.2, 0.2, -0.3, -0.1, 1.6, 1.8, "dark", 0.02)
    P.box(-0.03, 0.03, -0.1, 0.02, 2.05, 2.15, "green", 0)
    P.box(-0.08, 0.08, -0.13, -0.08, -0.1, 0.25, "green", 0)


def tube(y0, y1, r0, r1, name, x=0.0, z=0.0, vertices=40):
    """A round piece along the way a weapon points."""
    bpy.ops.mesh.primitive_cone_add(radius1=r0, radius2=r1, depth=y1 - y0, location=(x, (y0 + y1) / 2, z), rotation=(-math.pi / 2, 0, 0), vertices=vertices)
    bpy.ops.object.shade_smooth_by_angle()
    return P.finish(bpy.context.object, name)


def warhead(y):
    tube(y, y + 0.16, 0.10, 0.23, "moss")
    tube(y + 0.16, y + 0.24, 0.235, 0.235, "violet")
    tube(y + 0.24, y + 0.70, 0.23, 0.03, "moss")
    tube(y + 0.70, y + 0.78, 0.03, 0.03, "brass")


def launcher(loaded):
    tube(-0.9, 1.5, 0.15, 0.15, "steel")
    tube(-1.15, -0.8, 0.26, 0.15, "dark")
    tube(-1.17, -1.14, 0.24, 0.24, "umber")
    for y0, y1 in ((-0.35, 0.25), (0.6, 1.1)):
        tube(y0, y1, 0.2, 0.2, "rust", vertices=10)
    for y in (-0.5, 0.38, 1.2, 1.45):
        tube(y, y + 0.06, 0.18, 0.18, "dark")
    P.box(-0.03, 0.03, 0.14, 0.34, 0.5, 0.56, "dark", 0.01)
    P.box(-0.09, 0.09, 0.32, 0.42, 0.48, 0.58, "dark", 0.02)
    P.box(-0.05, 0.05, 0.35, 0.39, 0.46, 0.49, "violet", 0)
    P.box(-0.05, 0.05, -0.5, -0.12, 0.35, 0.5, "umber", 0.03)
    P.box(-0.05, 0.05, -0.45, -0.12, 0.95, 1.08, "umber", 0.03)
    if loaded:
        tube(1.5, 1.6, 0.09, 0.09, "brass")
        warhead(1.55)


def rocket(burning):
    tube(-0.45, 0.5, 0.11, 0.11, "steel")
    warhead(0.5)
    for i in range(4):
        fin = P.box(-0.02, 0.02, 0.09, 0.42, -0.5, -0.1, "rust", 0.005)
        fin.rotation_euler.y = math.pi / 4 + i * math.pi / 2
        fin.location = (math.sin(fin.rotation_euler.y) * 0.25, -0.3, math.cos(fin.rotation_euler.y) * 0.25)
    tube(-0.6, -0.45, 0.15, 0.10, "dark")
    long = 0.5 if burning else 0.32
    ball((0, -0.62, 0), (0.17, 0.2, 0.17), "violet")
    ball((0, -0.72, 0), (0.1, 0.18, 0.1), "whitehot")
    for i in range(7):
        a = i * 2 * math.pi / 7 + burning * 0.45
        cone((math.sin(a) * 0.1, -0.6, math.cos(a) * 0.1), (math.sin(a) * 0.5, -1, math.cos(a) * 0.5), 0.07, long * (1.0 if i % 2 else 0.7), "violet")


def rockets():
    for i, (x, y) in enumerate(((-0.3, 0.05), (0.3, 0.05), (0, -0.12))):
        P.rod(x, -0.45, 0.1, 0.09, y, "steel")
        for z0, z1, r0, r1, name in ((0.1, 0.2, 0.1, 0.21, "moss"), (0.2, 0.29, 0.215, 0.215, "violet"), (0.29, 0.72, 0.21, 0.03, "moss")):
            bpy.ops.mesh.primitive_cone_add(radius1=r0, radius2=r1, depth=z1 - z0, location=(x, y, (z0 + z1) / 2), vertices=32)
            bpy.ops.object.shade_smooth_by_angle()
            P.finish(bpy.context.object, name)
    P.box(-0.5, 0.5, -0.5, -0.12, -0.28, 0.25, "umber", 0.04)
    P.box(-0.53, 0.53, -0.36, -0.26, -0.31, 0.28, "violet", 0.01)


def brazier(n):
    """An iron basket on three legs, with a flame that `n` turns another way."""
    chance = random.Random(n + 3)
    for a in (0.5, 2.6, 4.7):
        x, y = math.cos(a) * 0.2, math.sin(a) * 0.2
        P.rod(x, -0.75, -0.05, 0.028, y, "dark")
    for r, z in ((0.2, -0.5), (0.27, -0.08), (0.33, 0.12)):
        bpy.ops.mesh.primitive_torus_add(location=(0, 0, z), major_radius=r, minor_radius=0.028)
        P.finish(bpy.context.object, "rust")
    for i in range(12):
        a = i * math.pi / 6
        P.rod(math.cos(a) * 0.29, -0.1, 0.14, 0.014, math.sin(a) * 0.29, "rust")
    for i in range(14):
        a, r = chance.uniform(0, 6.28), chance.uniform(0, 0.2)
        ball((math.cos(a) * r, math.sin(a) * r, chance.uniform(-0.05, 0.08)), (0.08, 0.08, 0.06), "lava" if i % 3 else "dark")
    for name, wide, high, many, front in (("lava", 0.2, 0.42, 7, 0), ("amber", 0.13, 0.36, 6, -0.16), ("whitehot", 0.08, 0.2, 4, -0.3)):
        for i in range(many):
            x = (i / (many - 1) - 0.5) * 2 * wide
            tall = high * (1 - 0.6 * abs(x) / wide) * chance.uniform(0.7, 1.15)
            cone((x, front, 0.08), (chance.uniform(-0.25, 0.25), 0, 1), 0.085 if name != "whitehot" else 0.05, tall, name)


def lamp():
    """An iron ring with fires in it that hangs by chains, seen from below."""
    for r, z, thick in ((0.62, 0, 0.045), (0.5, -0.14, 0.03)):
        bpy.ops.mesh.primitive_torus_add(location=(0, 0, z), major_radius=r, minor_radius=thick)
        P.finish(bpy.context.object, "rust")
    ball((0, 0, 0.95), (0.06, 0.06, 0.06), "dark")
    for i in range(6):
        a = i * math.pi / 3 + 0.2
        x, y = math.cos(a) * 0.6, math.sin(a) * 0.6
        if i % 2 == 0:
            way = Vector((-x, -y, 0.95))
            cone((x / 2, y / 2, 0.475), way, 0.022, way.length, "dark")
        P.rod(x, -0.1, 0.1, 0.07, y, "dark")
        cone((x, y, 0.22), (0, 0, 1), 0.07, 0.3, "amber")
        cone((x, y, 0.16), (0, 0, 1), 0.04, 0.16, "whitehot")


def fire(age):
    """Hot where the noise is high, and ever more of it soot."""
    m = bpy.data.materials.new("fire")
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out, glow, ramp, noise, where, face = (n.new(f"ShaderNode{t}") for t in ("OutputMaterial", "Emission", "ValToRGB", "TexNoise", "TexCoord", "LayerWeight"))
    noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = 2.6, 5
    heat = n.new("ShaderNodeMath")
    heat.operation = "SUBTRACT"
    cool = n.new("ShaderNodeMath")
    cool.operation, cool.inputs[1].default_value = "MULTIPLY_ADD", 0.45
    cool.inputs[2].default_value = age * 0.42 - 0.32
    l.new(where.outputs["Object"], noise.inputs["Vector"])
    l.new(face.outputs["Facing"], cool.inputs[0])
    l.new(noise.outputs["Fac"], heat.inputs[0])
    l.new(cool.outputs["Value"], heat.inputs[1])
    l.new(heat.outputs["Value"], ramp.inputs["Fac"])
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.06, (0.012, 0.008, 0.01, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.75, (1, 0.93, 0.62, 1)
    for at, colour in ((0.2, (0.22, 0.012, 0.004, 1)), (0.34, (0.95, 0.1, 0.01, 1)), (0.52, (1, 0.42, 0.04, 1))):
        ramp.color_ramp.elements.new(at).color = colour
    l.new(ramp.outputs["Color"], glow.inputs["Color"])
    l.new(glow.outputs["Emission"], out.inputs["Surface"])
    P.MATERIALS["fire"] = m


BOOMS = 5


def boom(n):
    age = n / (BOOMS - 1)
    chance = random.Random(6)
    fire(age)
    wide = 0.42 + 0.5 * age ** 0.6
    rough = bpy.data.textures.new("rough", "CLOUDS")
    rough.noise_scale = 0.35
    for i in range(18):
        up, a = 1 - 2 * (i + 0.5) / 18, i * math.pi * (3 - math.sqrt(5))
        way = Vector((math.cos(a) * math.sqrt(1 - up * up), math.sin(a) * math.sqrt(1 - up * up), up))
        r = (0.5 if i == 0 else chance.uniform(0.2, 0.36)) * (1 - 0.35 * age ** 2)
        o = ball(way * wide * (0 if i == 0 else chance.uniform(0.65, 1)), (r, r, r), "fire")
        lumps = o.modifiers.new("lumps", "DISPLACE")
        lumps.texture, lumps.strength, lumps.texture_coords = rough, 0.5, "GLOBAL"
    for i in range(22):
        a, far = (i + chance.uniform(-0.4, 0.4)) * 2 * math.pi / 22, wide * chance.uniform(0.9, 1.5) + 0.12
        way = Vector((math.sin(a), 0, math.cos(a)))
        cone(way * far, way, 0.035 * (1.3 - age), 0.3 * (1.2 - age), "ember" if i % 3 else "amber")


def puff():
    chance = random.Random(3)
    for i in range(9):
        way = Vector((chance.gauss(0, 1), chance.gauss(0, 1), chance.gauss(0, 1))).normalized()
        r = chance.uniform(0.25, 0.42)
        ball(way * 0.4, (r, r, r), "grey")


def shoot(name, build, eye, look, lens, size):
    scene, cam = P.stage()
    P.quick(scene)
    build()
    cam.location = eye
    cam.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    cam.data.sensor_width, cam.data.lens = 1, lens
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.filepath = str(P.RAW / f"{name}.png")
    bpy.ops.render.render(write_still=True)


FRONT, MIDDLE, ASIDE = (0, -5, 0.2), (0, 0, 0.05), (0.9, -4, 1.5)
JOBS = {
    **{f"{name}{n}": (lambda build=build, n=n: build(n), FRONT, MIDDLE, lens, (512, 512)) for build, name, many, lens in ((drone, "drone", 2, 2.6), (warden, "warden", 2, 2.0), (brute, "brute", 3, 2.2)) for n in range(many)},
    **{build.__name__: (build, ASIDE, (0, 0, 0), 3, (256, 256)) for build in (health, ammo, key, rockets)},
    "barrel": (barrel, (0, -4, 1.1), (0, 0, 0), 2.4, (512, 512)),
    "gun": (gun, (0, -1.5, 0.75), (0, 1.2, -0.25), 1.7, (640, 640)),
    **{f"launcher{n}": (lambda n=n: launcher(n), (-0.42, -2.0, 1.15), (0.0, 1.0, -0.12), 1.7, (640, 640)) for n in (0, 1)},
    **{f"rocket{n}": (lambda n=n: rocket(n), (-0.5, -5, 0.9), (0, 0, 0), 3.4, (512, 512)) for n in (0, 1)},
    **{f"turned{n}": (lambda n=n: rocket(n), (-4, -3, 0.9), (0, 0, 0), 2.6, (512, 512)) for n in (0, 1)},
    **{f"boom{n}": (lambda n=n: boom(n), FRONT, (0, 0, 0), 1.7, (512, 512)) for n in range(BOOMS)},
    **{f"brazier{n}": (lambda n=n: brazier(n), (0, -5, 1.2), (0, 0, -0.12), 3.2, (512, 512)) for n in range(3)},
    "lamp": (lamp, (0, -5, -1.6), (0, 0, 0.35), 2.9, (512, 512)),
    "puff": (puff, FRONT, (0, 0, 0), 3, (256, 256)),
}
P.RAW.mkdir(parents=True, exist_ok=True)
for name in sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else JOBS:
    shoot(name, *JOBS[name])
