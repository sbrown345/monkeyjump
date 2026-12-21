"""Models Flashpoint's level and skyline and renders their G-buffers.

blender -b --factory-startup --python demos/flashpoint/art/level.py -- out/flashpoint-raw [level|skyline] [samples]

Writes <name>.npz with beauty, albedo, view-space normal, emission and alpha at
2x size. bake.py turns them into palette-lit chunks.
"""
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
import OpenImageIO as oiio
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:]
OUT = Path(ARGS[0]).resolve()
ONLY = ARGS[1] if len(ARGS) > 1 else "all"
SAMPLES = int(ARGS[2]) if len(ARGS) > 2 else 192

PX_PER_M = 48
SUPERSAMPLE = 2
PITCH = math.radians(14)
HEIGHT_PX = 466
GROUND_PX = 348
LENGTH_M = 72

rng = random.Random(7)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


MATS = {}


def srgb(hexa):
    out = []
    for shift in (16, 8, 0):
        c = ((hexa >> shift) & 255) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


class Graph:
    def __init__(self, tree):
        self.tree = tree

    def add(self, kind, **props):
        node = self.tree.nodes.new(kind)
        for key, value in props.items():
            setattr(node, key, value)
        return node

    def link(self, a, b):
        self.tree.links.new(a, b)

    def mix(self, fac, a, b, blend="MIX"):
        node = self.add("ShaderNodeMix", data_type="RGBA", blend_type=blend)
        sockets = [s for s in node.inputs if s.enabled]
        for socket, value in zip(sockets, (fac, a, b)):
            if hasattr(value, "links"):
                self.link(value, socket)
            else:
                socket.default_value = value
        return next(s for s in node.outputs if s.enabled)

    def math(self, op, a, b=0.0, clamp=False):
        node = self.add("ShaderNodeMath", operation=op, use_clamp=clamp)
        for socket, value in zip(node.inputs, (a, b)):
            if hasattr(value, "links"):
                self.link(value, socket)
            else:
                socket.default_value = value
        return node.outputs[0]


def material(name, color, pattern="plain", rough=0.7, wear=0.55, grime=0.5, scale=1.0, second=None):
    if name in MATS:
        return MATS[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    g = Graph(mat.node_tree)
    bsdf = next(n for n in g.tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = rough
    base = srgb(color)
    pos = g.add("ShaderNodeNewGeometry").outputs["Position"]

    noise = g.add("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 1.3 * scale
    noise.inputs["Detail"].default_value = 5
    g.link(pos, noise.inputs["Vector"])
    fine = g.add("ShaderNodeTexNoise")
    fine.inputs["Scale"].default_value = 9 * scale
    fine.inputs["Detail"].default_value = 3
    g.link(pos, fine.inputs["Vector"])

    height = fine.outputs[0]
    bump_strength = 0.18
    col = base
    if pattern in ("brick", "plates", "planks", "blocks"):
        # Brick textures lie in their own XY plane: walls read X and Z, planks X and Y.
        split = g.add("ShaderNodeSeparateXYZ")
        g.link(pos, split.inputs[0])
        join = g.add("ShaderNodeCombineXYZ")
        g.link(split.outputs[0], join.inputs[0])
        g.link(split.outputs[1 if pattern == "planks" else 2], join.inputs[1])
        tex = g.add("ShaderNodeTexBrick")
        g.link(join.outputs[0], tex.inputs["Vector"])
        w, h, mortar = {"brick": (0.62, 0.24, 0.022), "plates": (1.5, 1.05, 0.018),
                        "planks": (3.4, 0.34, 0.028), "blocks": (1.2, 0.6, 0.03)}[pattern]
        tex.offset = 0.0 if pattern == "plates" else 0.5
        tex.inputs["Scale"].default_value = 1.0
        tex.inputs["Brick Width"].default_value = w
        tex.inputs["Row Height"].default_value = h
        tex.inputs["Mortar Size"].default_value = mortar
        tex.inputs["Mortar Smooth"].default_value = 0.3
        tex.inputs["Color1"].default_value = base
        tex.inputs["Color2"].default_value = srgb(second) if second else tuple(c * 0.68 for c in base[:3]) + (1,)
        tex.inputs["Mortar"].default_value = tuple(c * 0.25 for c in base[:3]) + (1,)
        col = tex.outputs["Color"]
        height = g.math("SUBTRACT", g.math("MULTIPLY", fine.outputs[0], 0.3), tex.outputs[1])
        bump_strength = 0.75
    elif pattern in ("corrugated", "stripes"):
        wave = g.add("ShaderNodeTexWave")
        wave.inputs["Distortion"].default_value = 0
        g.link(pos, wave.inputs["Vector"])
        if pattern == "corrugated":
            wave.inputs["Scale"].default_value = 1.05 * scale
            height = wave.outputs[1]
            col = g.mix(g.math("MULTIPLY", wave.outputs[1], 0.35), tuple(c * 0.55 for c in base[:3]) + (1,), base)
            bump_strength = 1.0
        else:
            wave.bands_direction = "DIAGONAL"
            wave.inputs["Scale"].default_value = 0.8 * scale
            col = g.mix(g.math("GREATER_THAN", wave.outputs[1], 0.5), base, srgb(second or 0x1b1a1c))

    if grime:
        dirt = g.math("MULTIPLY", g.math("SUBTRACT", noise.outputs[0], 0.38, clamp=True), 2.6 * grime, clamp=True)
        col = g.mix(dirt, col, (0.045, 0.036, 0.03, 1))
        rust = g.math("MULTIPLY", g.math("SUBTRACT", fine.outputs[0], 0.56, clamp=True), 3.0 * grime, clamp=True)
        col = g.mix(rust, col, (0.20, 0.075, 0.03, 1))

    bump = g.add("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = 0.05
    g.link(height, bump.inputs["Height"])
    g.link(bump.outputs[0], bsdf.inputs["Normal"])

    if wear:
        bevel = g.add("ShaderNodeBevel", samples=6)
        bevel.inputs["Radius"].default_value = 0.045
        geo = g.add("ShaderNodeNewGeometry")
        dot = g.add("ShaderNodeVectorMath", operation="DOT_PRODUCT")
        g.link(bevel.outputs[0], dot.inputs[0])
        g.link(geo.outputs["True Normal"], dot.inputs[1])
        edge = g.math("MULTIPLY", g.math("SUBTRACT", 1.0, dot.outputs["Value"]), 7.0 * wear, clamp=True)
        col = g.mix(edge, col, tuple(min(1, c * 1.9 + 0.10) for c in base[:3]) + (1,))
    g.link(col, bsdf.inputs["Base Color"]) if hasattr(col, "links") else None
    if not hasattr(col, "links"):
        bsdf.inputs["Base Color"].default_value = col
    MATS[name] = mat
    return mat


def glow(name, color, strength):
    if name in MATS:
        return MATS[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0, 0, 0, 1)
    bsdf.inputs["Emission Color"].default_value = srgb(color)
    bsdf.inputs["Emission Strength"].default_value = strength
    MATS[name] = mat
    return mat


def palette():
    material("concrete", 0x8d8a86, "blocks", 0.85, 0.5, 0.45)
    material("slab", 0x9a958c, "plain", 0.8, 0.8, 0.5)
    material("brick", 0x9b5a45, "brick", 0.85, 0.35, 0.45, second=0x7a4338)
    material("wood", 0xa57a4c, "planks", 0.8, 0.5, 0.35, second=0x805a38)
    material("timber", 0x7d5a3a, "plain", 0.85, 0.6, 0.5)
    material("steel", 0x7f8a94, "plates", 0.45, 0.8, 0.45)
    material("girder", 0x5d6a74, "plain", 0.5, 0.9, 0.5)
    material("rust", 0x8c5636, "plates", 0.8, 0.5, 0.7)
    material("red", 0xb8402f, "corrugated", 0.55, 0.6, 0.45)
    material("teal", 0x2f8a86, "corrugated", 0.55, 0.6, 0.45)
    material("mustard", 0xc4912f, "corrugated", 0.55, 0.6, 0.45)
    material("cladding", 0x66757c, "corrugated", 0.6, 0.4, 0.5, scale=0.8)
    material("olive", 0x75783f, "plain", 0.7, 0.7, 0.45)
    material("sand", 0xb59a6c, "plain", 0.95, 0.5, 0.25, scale=2)
    material("copper", 0xb06a3c, "plain", 0.4, 0.7, 0.35)
    material("pipe", 0x5f8a7a, "plain", 0.4, 0.8, 0.4)
    material("dark", 0x34383e, "plain", 0.6, 0.8, 0.3)
    material("hazard", 0xd8a21e, "stripes", 0.6, 0.4, 0.3)
    material("rope", 0xa08a5c, "plain", 0.95, 0.3, 0.2, scale=4)
    glow("lamp", 0xffd08a, 9)
    glow("window", 0xffb45a, 2.2)
    glow("cyan", 0x58f0ff, 6)
    glow("alarm", 0xff3524, 7)
    glow("furnace", 0xff7a1e, 7)


def mesh(name, verts, polys, mat, bevel=0.0, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], polys)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    data.materials.append(MATS[mat])
    if smooth:
        for poly in data.polygons:
            poly.use_smooth = len(poly.vertices) == 4
    if bevel:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    return obj


def box(x0, x1, y0, y1, z0, z1, mat, bevel=0.03, turn=0.0):
    cx, cy, cz = (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2
    hx, hy, hz = (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2
    verts = [(sx * hx, sy * hy, sz * hz) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    polys = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    obj = mesh("box", verts, polys, mat, min(bevel, hx * 0.8, hy * 0.8, hz * 0.8))
    obj.location = (cx, cy, cz)
    obj.rotation_euler = (0, turn, 0)
    return obj


def tube(a, b, radius, mat, radius_b=None, sides=20, bevel=0.0):
    a, b = Vector(a), Vector(b)
    radius_b = radius if radius_b is None else radius_b
    axis = b - a
    turn = axis.to_track_quat("Z", "Y")
    verts, polys = [], []
    for ring, r in ((0.0, radius), (axis.length, radius_b)):
        for i in range(sides):
            t = i / sides * math.tau
            verts.append((r * math.cos(t), r * math.sin(t), ring))
    for i in range(sides):
        j = (i + 1) % sides
        polys.append((i, j, sides + j, sides + i))
    polys.append(tuple(reversed(range(sides))))
    polys.append(tuple(range(sides, 2 * sides)))
    obj = mesh("tube", verts, polys, mat, bevel, smooth=True)
    obj.location = a
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = turn
    return obj


def ball(center, radius, mat, squash=1.0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=radius, location=center)
    obj = bpy.context.object
    obj.scale = (1, 1, squash)
    obj.data.materials.append(MATS[mat])
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def pipe_run(points, radius, mat, flange=1.6):
    for a, b in zip(points, points[1:]):
        tube(a, b, radius, mat)
        a, b = Vector(a), Vector(b)
        step = (b - a).normalized()
        n = max(1, int((b - a).length / flange))
        for i in range(n + 1):
            c = a + (b - a) * (i / n)
            tube(c - step * 0.045, c + step * 0.045, radius * 1.32, mat)
    for p in points[1:-1]:
        ball(p, radius * 1.15, mat)


def lattice(x0, x1, y, z0, z1, mat, bays, thick=0.05):
    """A flat truss in the XZ plane: two chords and zigzag braces."""
    tall = (z1 - z0) > (x1 - x0)
    if tall:
        box(x0 - thick, x0 + thick, y - thick, y + thick, z0, z1, mat, 0.01)
        box(x1 - thick, x1 + thick, y - thick, y + thick, z0, z1, mat, 0.01)
    else:
        box(x0, x1, y - thick, y + thick, z0 - thick, z0 + thick, mat, 0.01)
        box(x0, x1, y - thick, y + thick, z1 - thick, z1 + thick, mat, 0.01)
    for i in range(bays):
        t0, t1 = i / bays, (i + 1) / bays
        if tall:
            za, zb = z0 + (z1 - z0) * t0, z0 + (z1 - z0) * t1
            ends = ((x0, y, za), (x1, y, zb)) if i % 2 else ((x1, y, za), (x0, y, zb))
            tube((x0, y, zb), (x1, y, zb), thick * 0.7, mat, sides=8)
        else:
            xa, xb = x0 + (x1 - x0) * t0, x0 + (x1 - x0) * t1
            ends = ((xa, y, z0), (xb, y, z1)) if i % 2 else ((xa, y, z1), (xb, y, z0))
        tube(*ends, thick * 0.7, mat, sides=8)


def lamp_light(loc, color, watts, radius=0.12):
    data = bpy.data.lights.new("lamp", "POINT")
    data.energy = watts
    data.color = srgb(color)[:3]
    data.shadow_soft_size = radius
    obj = bpy.data.objects.new("lamp", data)
    obj.location = loc
    bpy.context.scene.collection.objects.link(obj)


def spot(loc, target, color, watts, angle, blend=0.6):
    data = bpy.data.lights.new("spot", "SPOT")
    data.energy = watts
    data.color = srgb(color)[:3]
    data.spot_size = math.radians(angle)
    data.spot_blend = blend
    data.shadow_soft_size = 0.15
    obj = bpy.data.objects.new("spot", data)
    obj.location = loc
    obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(obj)


def container(x, y, z, length, mat):
    box(x, x + length, y, y + 2.2, z + 0.06, z + 2.35, mat, 0.04)
    for px in (x, x + length - 0.16):
        box(px, px + 0.16, y - 0.06, y + 0.12, z, z + 2.42, "girder", 0.02)
    for pz in (z, z + 2.28):
        box(x, x + length, y - 0.06, y + 0.1, pz, pz + 0.14, "girder", 0.02)
    for i in range(3):
        px = x + length * (0.3 + 0.2 * i)
        box(px - 0.05, px + 0.05, y - 0.05, y, z + 0.2, z + 2.2, "dark", 0.01)


def crate(x, y, z, s):
    box(x, x + s, y, y + s, z, z + s, "timber", 0.02)
    for a, b in ((0, 0.12), (s - 0.12, s)):
        box(x - 0.02, x + s + 0.02, y - 0.05, y + 0.02, z + a, z + b, "wood", 0.015)
        box(x + a, x + b, y - 0.05, y + 0.02, z, z + s, "wood", 0.015)
    tube((x + 0.1, y - 0.02, z + 0.1), (x + s - 0.1, y - 0.02, z + s - 0.1), 0.05, "wood", sides=6)


def sandbags(x, y, rows, across):
    for r in range(rows):
        for c in range(across - r):
            ball((x + 0.27 + c * 0.52 + r * 0.26, y + rng.uniform(-.03, .03), 0.13 + r * 0.22), 0.31, "sand", 0.5)


def lamp_post(x, y, z=0.0, height=3.6, color=0xffc070, watts=190):
    tube((x, y, z), (x, y, z + height), 0.07, "dark", 0.05)
    tube((x, y, z), (x, y, z + 0.35), 0.16, "dark", 0.09)
    tube((x, y, z + height), (x + 0.75, y - 0.25, z + height + 0.12), 0.045, "dark")
    tube((x + 0.75, y - 0.25, z + height + 0.12), (x + 0.75, y - 0.25, z + height - 0.06), 0.1, "dark", 0.3)
    ball((x + 0.75, y - 0.25, z + height - 0.1), 0.15, "lamp", 0.7)
    lamp_light((x + 0.75, y - 0.3, z + height - 0.4), color, watts)


def barrel(x, y, z, mat="olive"):
    tube((x, y, z), (x, y, z + 0.95), 0.32, mat, bevel=0.02)
    for h in (0.05, 0.34, 0.63, 0.9):
        tube((x, y, z + h - 0.025), (x, y, z + h + 0.025), 0.345, mat)


def window(x, z, w, h, y, lit=True, frame="dark"):
    box(x - 0.08, x + w + 0.08, y - 0.12, y + 0.05, z - 0.08, z + h + 0.08, frame, 0.02)
    box(x, x + w, y - 0.14, y, z, z + h, "window" if lit else "steel", 0)
    for i in range(1, 3):
        px = x + w * i / 3
        box(px - 0.025, px + 0.025, y - 0.17, y - 0.1, z, z + h, frame, 0.005)
    box(x, x + w, y - 0.17, y - 0.1, z + h / 2 - 0.025, z + h / 2 + 0.025, frame, 0.005)
    box(x - 0.16, x + w + 0.16, y - 0.24, y, z - 0.2, z - 0.08, "slab", 0.02)
    if lit:
        lamp_light((x + w / 2, y - 0.6, z + h / 2), 0xffa040, 22, 0.3)


def tank(x, y, z, radius, height, mat, bands=4):
    tube((x, y, z), (x, y, z + height), radius, mat, sides=40, bevel=0.05)
    ball((x, y, z + height), radius * 0.99, mat, 0.32)
    for i in range(bands):
        h = z + height * (i + 0.5) / bands
        tube((x, y, h - 0.06), (x, y, h + 0.06), radius * 1.04, "girder", sides=40)
    for i in range(int(height / 0.32)):
        zz = z + 0.2 + i * 0.32
        tube((x - 0.2, y - radius - 0.12, zz), (x + 0.2, y - radius - 0.12, zz), 0.025, "dark", sides=6)
    for dx in (-0.2, 0.2):
        tube((x + dx, y - radius - 0.12, z), (x + dx, y - radius - 0.12, z + height), 0.03, "dark", sides=6)


def railing(x0, x1, y, z, height=0.95):
    n = max(1, int((x1 - x0) / 1.1))
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        tube((x, y, z), (x, y, z + height), 0.03, "hazard", sides=8)
    for h in (height * 0.5, height):
        tube((x0, y, z + h), (x1, y, z + h), 0.03, "hazard", sides=8)


FLOOR_NEAR, FLOOR_FAR = -1.05, 3.4
# x in metres, floor height in metres. bake.py samples the same profile.
GROUND = [(0, 0), (17, 0), (19.5, 0.75), (29.5, 0.75), (32, 0), (72, 0)]


def ground_at(x):
    for (x0, z0), (x1, z1) in zip(GROUND, GROUND[1:]):
        if x <= x1:
            return z0 + (z1 - z0) * (x - x0) / (x1 - x0)
    return GROUND[-1][1]


def ramp(x0, x1, z0, z1, mat):
    y0, y1, deep = FLOOR_NEAR, FLOOR_FAR, -4
    verts = [(x0, y0, deep), (x1, y0, deep), (x1, y1, deep), (x0, y1, deep),
             (x0, y0, z0), (x1, y0, z1), (x1, y1, z1), (x0, y1, z0)]
    mesh("ramp", verts, [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], mat, 0.03)


def quay_face(x0, x1, top):
    """The wall under the floor's near edge, where explosions light the most relief."""
    y = FLOOR_NEAR
    box(x0, x1, y - 0.1, y + 0.3, top - 0.24, top + 0.02, "hazard", 0.03)
    x = x0 + 0.4
    while x < x1 - 0.4:
        box(x, x + 0.42, y - 0.24, y + 0.1, -4, top - 0.26, "slab", 0.05)
        x += 2.4
    pipe_run([(x0, y - 0.26, top - 0.72), (x1, y - 0.26, top - 0.72)], 0.11, "copper", 1.2)
    pipe_run([(x0, y - 0.3, top - 1.12), (x1, y - 0.3, top - 1.12)], 0.17, "pipe", 1.8)
    x = x0 + 1.4
    while x < x1 - 1:
        if rng.random() < 0.55:
            box(x, x + 0.8, y - 0.16, y + 0.1, top - 2.1, top - 1.45, "dark", 0.03)
            for i in range(5):
                box(x + 0.08 + i * 0.14, x + 0.14 + i * 0.14, y - 0.2, y, top - 2.05, top - 1.5, "steel", 0.01)
        else:
            tube((x + 0.4, y - 0.2, top - 1.75), (x + 0.4, y, top - 1.75), 0.32, "rust", sides=24, bevel=0.03)
            tube((x + 0.4, y - 0.24, top - 1.75), (x + 0.4, y, top - 1.75), 0.2, "dark", sides=24)
        x += 2.4
    x = x0 + 2.0
    while x < x1:
        ball((x, y - 0.2, top - 0.46), 0.06, "cyan")
        lamp_light((x, y - 0.55, top - 0.6), 0x40d0ff, 5, 0.05)
        x += 4.8


def pier():
    box(-1, 17, FLOOR_NEAR, FLOOR_FAR, -0.22, 0, "wood", 0.02)
    box(-1, 17, FLOOR_NEAR - 0.08, FLOOR_NEAR + 0.12, -0.42, 0.03, "timber", 0.03)
    for i in range(8):
        x = 0.6 + i * 2.3
        for y in (FLOOR_NEAR + 0.15, 2.6):
            tube((x, y, -4), (x, y, 0.0 if y > 0 else -0.2), 0.2, "timber", sides=14)
            tube((x, y, -0.95), (x, y, -0.8), 0.23, "dark", sides=14)
        tube((x, FLOOR_NEAR, -0.5), (x + 2.3, FLOOR_NEAR, -1.6), 0.07, "timber", sides=8)
        tube((x, FLOOR_NEAR, -1.6), (x + 2.3, FLOOR_NEAR, -0.5), 0.07, "timber", sides=8)
        if i % 3 == 1:
            tube((x + 1.1, FLOOR_NEAR - 0.05, -0.65), (x + 1.1, FLOOR_NEAR - 0.22, -0.65), 0.34, "dark", sides=24, bevel=0.06)
            tube((x + 1.1, FLOOR_NEAR - 0.05, -0.65), (x + 1.1, FLOOR_NEAR - 0.24, -0.65), 0.15, "rust", sides=20)

    container(2.7, 1.3, 0, 5.4, "red")
    container(3.6, 1.35, 2.42, 5.0, "teal")
    container(9.6, 1.5, 0, 5.2, "mustard")
    crate(8.35, 1.3, 0, 0.95)
    crate(8.5, 1.35, 0.95, 0.7)
    sandbags(0.5, 0.95, 3, 4)
    sandbags(10.8, 0.85, 3, 5)
    barrel(9.0, 0.75, 0)
    barrel(14.95, 0.95, 0, "rust")
    barrel(15.6, 1.1, 0)
    lamp_post(1.6, 1.4)
    lamp_post(9.35, 1.2, height=4.3)
    for x in (2.2, 7.1, 12.2, 16.2):
        tube((x, -0.72, 0), (x, -0.72, 0.42), 0.14, "dark", 0.1)
        tube((x, -0.72, 0.36), (x, -0.72, 0.46), 0.2, "dark")
        tube((x, -0.72, 0.1), (x, -0.72, 0.24), 0.18, "rope")
    # Dock crane: two lattice legs that leave the top of the picture.
    for x in (13.2, 15.6):
        lattice(x, x + 0.8, 2.6, 0, 8.5, "hazard", 9, 0.07)
    box(12.8, 16.8, 2.2, 3.0, 4.6, 5.1, "girder")
    window(14.3, 5.4, 1.4, 0.9, 2.3)
    box(14.0, 16.0, 2.3, 3.2, 5.1, 6.7, "mustard")


def loading_dock():
    ramp(17, 19.5, 0, 0.75, "slab")
    box(19.5, 29.5, FLOOR_NEAR, FLOOR_FAR, -4, 0.75, "slab", 0.03)
    ramp(29.5, 32, 0.75, 0, "slab")
    quay_face(17, 19.4, 0.05)
    quay_face(19.5, 29.5, 0.75)
    quay_face(29.6, 32, 0.05)
    # Brick warehouse behind.
    box(18.6, 30.6, 2.6, 5, 0, 5.4, "brick", 0.04)
    box(18.4, 30.8, 2.35, 5, 5.2, 5.55, "slab", 0.05)
    for x in (18.6, 22.5, 26.4, 30.1):
        box(x, x + 0.5, 2.3, 3, 0, 5.3, "concrete", 0.04)
    for x in (19.7, 23.6, 27.6):
        window(x, 3.35, 1.7, 1.1, 2.6, lit=x != 23.6)
    box(23.4, 26.0, 2.45, 2.8, 0.75, 3.0, "teal", 0.04)
    box(23.2, 26.2, 2.38, 2.7, 3.0, 3.2, "hazard", 0.03)
    box(20.0, 21.2, 2.45, 2.8, 0.75, 2.75, "rust", 0.04)
    box(19.8, 21.5, 1.6, 2.7, 2.85, 2.98, "steel", 0.02, 0)
    pipe_run([(27.2, 2.2, 0.75), (27.2, 2.2, 2.6), (29.6, 2.2, 2.6), (29.6, 2.2, 6.4)], 0.15, "copper", 1.0)
    for x in (20.6, 25.4):
        tube((x, 3.6, 5.5), (x, 3.6, 7.2), 0.36, "rust", 0.3, bevel=0.03)
        tube((x, 3.6, 7.1), (x, 3.6, 7.3), 0.42, "dark")
    box(27.4, 29.2, 3, 4.4, 5.5, 6.4, "steel")
    crate(21.6, 1.35, 0.75, 1.0)
    crate(22.4, 1.5, 0.75, 0.75)
    crate(21.75, 1.4, 1.75, 0.7)
    sandbags_at(26.5, 0.95, 0.75)
    lamp_post(22.9, 1.9, 0.75, 3.7)
    barrel(28.6, 1.4, 0.75, "rust")
    barrel(29.2, 1.25, 0.75, "olive")
    ball((24.7, 2.3, 3.45), 0.1, "alarm")
    lamp_light((24.7, 1.9, 3.4), 0xff3020, 35)


def sandbags_at(x, y, z):
    for r in range(3):
        for c in range(4 - r):
            ball((x + c * 0.52 + r * 0.26, y, z + 0.13 + r * 0.22), 0.31, "sand", 0.5)


def foundry():
    box(32, 50, FLOOR_NEAR, FLOOR_FAR, -4, 0, "steel", 0.03)
    quay_face(32, 50, 0)
    box(32, 50, 3.2, 3.6, 0, 9, "cladding", 0.0)
    box(32, 50, 3.02, 3.4, 0, 1.3, "concrete", 0.03)
    # Portals the player walks through.
    for x in (31.9, 49.4):
        box(x, x + 0.7, 2.5, 3.4, 0, 9, "concrete", 0.06)
        box(x + 0.08, x + 0.62, 2.3, 2.6, 0, 9, "girder", 0.04)
        box(x - 0.1, x + 0.8, 2.15, 2.6, 0, 0.5, "hazard", 0.04)
    for x in (36.2, 40.6, 45.0):
        box(x, x + 0.34, 2.85, 3.2, 0, 9, "girder", 0.03)
        for z in (1.6, 3.2, 4.8, 6.4):
            box(x - 0.08, x + 0.42, 2.8, 2.95, z, z + 0.28, "girder", 0.02)
    lattice(32, 50, 2.3, 5.75, 6.5, "girder", 16, 0.07)
    lattice(32, 50, 1.1, 6.6, 7.4, "girder", 16, 0.08)
    # Catwalk.
    box(33.2, 39.9, 2.2, 3.1, 3.0, 3.12, "steel", 0.02)
    railing(33.2, 39.9, 2.2, 3.1)
    box(45.8, 49.3, 2.2, 3.1, 3.4, 3.52, "steel", 0.02)
    railing(45.8, 49.3, 2.2, 3.5)
    # Furnace.
    box(41.2, 44.7, 1.9, 3.3, 0, 3.5, "brick", 0.06)
    box(41.0, 44.9, 1.75, 3.3, 3.4, 3.7, "steel", 0.04)
    tube((42.95, 2.6, 3.6), (42.95, 2.6, 9), 0.75, "rust", 0.6, bevel=0.04)
    box(42.0, 43.9, 1.72, 2.2, 0.55, 2.05, "dark", 0.05)
    box(42.2, 43.7, 1.68, 2.1, 0.72, 1.88, "furnace", 0)
    for i in range(6):
        px = 42.3 + i * 0.26
        tube((px, 1.62, 0.7), (px, 1.62, 1.9), 0.04, "dark", sides=8)
    lamp_light((42.95, 0.9, 1.3), 0xff6a18, 330, 0.5)
    # Boilers and plumbing.
    tank(34.6, 2.3, 0, 0.85, 2.3, "copper", 3)
    tank(38.5, 2.4, 0, 0.7, 2.1, "pipe", 3)
    pipe_run([(34.6, 2.2, 2.4), (34.6, 2.2, 4.6), (41.5, 2.2, 4.6), (41.5, 2.2, 3.6)], 0.16, "copper", 1.1)
    pipe_run([(38.5, 2.5, 2.2), (38.5, 2.5, 5.2), (49.4, 2.5, 5.2)], 0.13, "pipe", 1.3)
    tube((47.4, 2.95, 2.1), (47.4, 3.2, 2.1), 1.05, "dark", sides=36, bevel=0.05)
    tube((47.4, 2.85, 2.1), (47.4, 3.2, 2.1), 0.2, "steel", sides=20, bevel=0.03)
    for i in range(6):
        t = i / 6 * math.tau
        tube((47.4, 2.9, 2.1), (47.4 + 0.92 * math.cos(t), 2.92, 2.1 + 0.92 * math.sin(t)), 0.07, "steel", 0.17, sides=6)
    for x in (33.6, 37.3, 39.7, 46.3):
        tube((x, 1.2, 7.2), (x, 1.2, 5.1), 0.03, "dark", sides=6)
        tube((x, 1.2, 5.15), (x, 1.2, 4.85), 0.12, "dark", 0.42)
        ball((x, 1.2, 4.83), 0.2, "lamp", 0.5)
        spot((x, 1.1, 4.7), (x, 0.9, 0), 0xffc878, 620, 74)
        lamp_light((x, 1.0, 4.5), 0xffc070, 45)
    crate(36.6, 1.6, 0, 0.9)
    barrel(45.6, 1.4, 0, "rust")
    barrel(46.3, 1.6, 0, "olive")
    box(32.0, 50, 0.3, 1.0, 7.35, 9, "cladding", 0)


def citadel():
    box(50, 73, FLOOR_NEAR, FLOOR_FAR, -4, 0, "concrete", 0.03)
    quay_face(50, 73, 0)
    for x in (51.7, 54.9):
        tank(x, 3.4, 0, 1.45, 4.2, "olive" if x < 53 else "steel", 5)
    pipe_run([(51.7, 1.6, 0.6), (57.8, 1.6, 0.6), (57.8, 1.6, 3.0), (60, 1.6, 3.0)], 0.17, "pipe", 1.2)
    pipe_run([(50.4, 1.9, 5.2), (57, 1.9, 5.2), (57, 2.4, 0)], 0.12, "copper", 1.4)
    railing(50.3, 56.6, 1.35, 0)
    lamp_post(56.7, 1.3, height=4.4)
    # Fortress wall with buttresses, gun slits and the gate the boss walks out of.
    box(58.6, 73, 2.7, 5, 0, 5.6, "concrete", 0.04)
    for x in (58.4, 62.6, 70.6):
        ramped = [(x, 1.9, 0), (x + 0.95, 1.9, 0), (x + 0.95, 3, 0), (x, 3, 0),
                  (x, 2.45, 6.1), (x + 0.95, 2.45, 6.1), (x + 0.95, 3, 6.1), (x, 3, 6.1)]
        mesh("buttress", ramped, [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], "slab", 0.05)
        ball((x + 0.47, 2.2, 4.9), 0.13, "alarm")
        lamp_light((x + 0.47, 1.7, 4.8), 0xff3020, 60)
    for i in range(12):
        x = 58.6 + i * 1.25
        box(x, x + 0.75, 2.5, 3.6, 5.6, 6.25, "concrete", 0.04)
    for x in (60.0, 61.2):
        box(x, x + 0.75, 2.55, 2.9, 3.6, 3.95, "dark", 0.03)
        lamp_light((x + 0.37, 2.2, 3.7), 0xffa040, 10)
    box(64.1, 70.1, 2.35, 3, 0, 4.7, "girder", 0.08)
    box(64.5, 67.05, 2.2, 2.8, 0, 4.3, "rust", 0.06)
    box(67.15, 69.7, 2.2, 2.8, 0, 4.3, "rust", 0.06)
    for x0, x1 in ((64.5, 67.05), (67.15, 69.7)):
        for z in (0.5, 1.75, 3.0):
            box(x0 + 0.2, x1 - 0.2, 2.08, 2.4, z, z + 0.85, "steel", 0.05)
        for z in (0.35, 1.5, 2.75, 4.0):
            for i in range(6):
                ball((x0 + 0.2 + i * 0.43, 2.18, z), 0.06, "steel")
    box(64.0, 70.2, 2.1, 2.7, 4.35, 4.75, "hazard", 0.04)
    for x in (64.9, 69.3):
        ball((x, 2.0, 5.05), 0.16, "lamp")
        spot((x, 1.8, 5.0), (x + (1.2 if x < 67 else -1.2), 0.2, 0), 0xffe0b0, 900, 60)
    sandbags(59.4, 0.95, 3, 5)
    crate(62.0, 1.3, 0, 0.9)
    lattice(71.3, 72.1, 1.9, 0, 7.6, "girder", 9, 0.07)


def sea():
    mat = material("water", 0x16384a, "plain", 0.12, 0, 0, scale=0.8)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bump = next(n for n in mat.node_tree.nodes if n.type == "BUMP")
    bump.inputs["Strength"].default_value = 0.6
    bsdf.inputs["Roughness"].default_value = 0.18
    box(-2, 17.2, -9, 1.5, -1.95, -1.72, "water", 0)


def night(moon=2.1, ambient=0.33):
    world = bpy.data.worlds.new("night")
    world.use_nodes = True
    back = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    back.inputs[0].default_value = (0.13, 0.22, 0.42, 1)
    back.inputs[1].default_value = ambient
    bpy.context.scene.world = world
    sun = bpy.data.lights.new("moon", "SUN")
    sun.energy = moon
    sun.color = (0.55, 0.72, 1.0)
    sun.angle = 0.02
    obj = bpy.data.objects.new("moon", sun)
    obj.rotation_euler = Vector((0.55, 0.62, -0.75)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(obj)


SKYLINE_W_PX, SKYLINE_H_PX = 1600, 240


def skyline():
    material("far", 0x51637c, "plates", 0.9, 0.25, 0.2)
    material("farther", 0x43536e, "blocks", 0.9, 0.1, 0.1)
    glow("dot", 0xffbe6a, 5)
    glow("beacon", 0xff4030, 9)
    material("water", 0x203a52, "plain", 0.2, 0, 0, scale=0.5)
    width = SKYLINE_W_PX / PX_PER_M
    x = -1.0
    while x < width + 1:
        w = rng.uniform(0.8, 2.2)
        h = rng.uniform(1.2, 3.0)
        box(x, x + w, 7, 8, 0, h, "farther", 0.02)
        for _ in range(int(w * h * 1.2)):
            wx, wz = x + rng.uniform(0.1, w - 0.15), rng.uniform(0.3, h - 0.15)
            box(wx, wx + 0.05, 6.96, 7, wz, wz + 0.07, "dot", 0)
        x += w + rng.uniform(-0.1, 0.5)
    for x in (2.0, 9.5, 17.6, 26.4, 31.2):
        for k in range(3):
            sx, h = x + k * 0.62, 3.1 + 0.45 * k
            tube((sx, 5, 0), (sx, 5, h), 0.16, "far", 0.11)
            tube((sx, 5, h - 0.5), (sx, 5, h - 0.38), 0.17, "far")
            ball((sx, 4.85, h + 0.05), 0.05, "beacon")
        ball((x + 2.4, 5, 0.75), 0.75, "far")
        lattice(x - 0.8, x + 2.0, 4.8, 1.4, 1.75, "far", 8, 0.03)
    for x in (6.3, 13.8, 22.4):
        lattice(x, x + 0.4, 4, 0, 3.6, "far", 9, 0.03)
        lattice(x + 1.2, x + 1.6, 4, 0, 3.6, "far", 9, 0.03)
        lattice(x - 1.6, x + 3.4, 4, 3.6, 3.95, "far", 14, 0.03)
        tube((x + 2.8, 4, 3.6), (x + 2.8, 4, 2.1), 0.015, "far", sides=5)
        box(x + 2.5, x + 3.1, 3.8, 4.2, 1.75, 2.1, "far")
        ball((x + 3.4, 3.9, 4.05), 0.05, "beacon")
    for x in (15.6, 28.2):
        hull = [(x, 3, 0), (x + 4.4, 3, 0), (x + 4.9, 3, 0.75), (x - 0.3, 3, 0.65),
                (x, 3.6, 0), (x + 4.4, 3.6, 0), (x + 4.9, 3.6, 0.75), (x - 0.3, 3.6, 0.65)]
        mesh("hull", hull, [(0, 1, 2, 3), (7, 6, 5, 4), (3, 2, 6, 7), (0, 4, 5, 1), (1, 5, 6, 2), (0, 3, 7, 4)], "far", 0.02)
        box(x + 0.4, x + 1.3, 3.1, 3.5, 0.65, 1.5, "far")
        for i in range(4):
            box(x + 0.5 + i * 0.2, x + 0.56 + i * 0.2, 3.05, 3.1, 1.2, 1.28, "dot", 0)
        for i in range(5):
            box(x + 1.6 + i * 0.6, x + 2.12 + i * 0.6, 3.1, 3.5, 0.7, 0.7 + 0.28 * rng.randint(1, 3), "farther")
    box(-2, width + 2, -4, 9, -0.6, -0.02, "water", 0)


def render(name, width_px, height_px, ground_px, pitch):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "METAL"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        if any(d.type == kind for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            break
    scene.cycles.samples = SAMPLES
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_x = width_px * SUPERSAMPLE
    scene.render.resolution_y = height_px * SUPERSAMPLE
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Raw"

    cam = bpy.data.cameras.new("cam")
    cam.type = "ORTHO"
    cam.sensor_fit = "HORIZONTAL"
    cam.ortho_scale = width_px / PX_PER_M
    cam.clip_end = 300
    obj = bpy.data.objects.new("cam", cam)
    up = Vector((0, math.sin(pitch), math.cos(pitch)))
    forward = Vector((0, math.cos(pitch), -math.sin(pitch)))
    obj.location = Vector((width_px / PX_PER_M / 2, 0, 0)) + up * ((ground_px - height_px / 2) / PX_PER_M) - forward * 60
    obj.rotation_euler = (math.pi / 2 - pitch, 0, 0)
    scene.collection.objects.link(obj)
    scene.camera = obj

    layer = scene.view_layers[0]
    layer.use_pass_normal = True
    layer.use_pass_diffuse_color = True
    layer.use_pass_emit = True
    settings = scene.render.image_settings
    if hasattr(settings, "media_type"):
        settings.media_type = "MULTI_LAYER_IMAGE"
    settings.file_format = "OPEN_EXR_MULTILAYER"
    settings.color_depth = "16"
    path = OUT / f"{name}.exr"
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)

    source = oiio.ImageInput.open(str(path))
    planes = {}
    part = 0
    while source.seek_subimage(part, 0):
        spec = source.spec()
        pixels = source.read_image(part, 0, 0, spec.nchannels, "float")
        for i, channel in enumerate(spec.channelnames):
            planes[channel] = pixels[:, :, i]
        part += 1
    source.close()

    def grab(needle, axes):
        found = []
        for axis in axes:
            found.append(next(p for c, p in planes.items() if needle in c and c.endswith("." + axis)))
        return np.stack(found, axis=-1).astype(np.float32)

    normal = grab("Normal", "XYZ")
    right = np.array([1, 0, 0], np.float32)
    # Screen space: +x right, +y down, +z towards the viewer.
    view = np.stack([normal @ right, -(normal @ np.array(up, np.float32)), -(normal @ np.array(forward, np.float32))], axis=-1)
    np.savez_compressed(OUT / f"{name}.npz", beauty=grab("Combined", "RGB"), alpha=grab("Combined", "A")[..., 0],
                        albedo=grab("Diffuse Color", "RGB") if any("Diffuse Color" in c for c in planes) else grab("DiffCol", "RGB"),
                        emit=grab("Emi", "RGB"), normal=view)
    path.unlink()
    print("wrote", OUT / f"{name}.npz")


OUT.mkdir(parents=True, exist_ok=True)
if ONLY in ("all", "level"):
    reset()
    palette()
    pier()
    loading_dock()
    foundry()
    citadel()
    sea()
    night()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "level.blend"))
    render("level", LENGTH_M * PX_PER_M, HEIGHT_PX, GROUND_PX, PITCH)
if ONLY in ("all", "skyline"):
    reset()
    skyline()
    night(1.6, 0.5)
    render("skyline", SKYLINE_W_PX, SKYLINE_H_PX, SKYLINE_H_PX - 26, math.radians(6))
