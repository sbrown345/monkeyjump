import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "resources", "drawables")
OVERSAMPLE = 4
random.seed(7)


def material(name, color, metallic=0.0, rough=0.5, glow=None, strength=0.0, bump=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    shader = tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = rough
    if glow:
        shader.inputs["Emission Color"].default_value = (*glow, 1)
        shader.inputs["Emission Strength"].default_value = strength
    if bump:
        noise = tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 0.28
        noise.inputs["Detail"].default_value = 6
        coords = tree.nodes.new("ShaderNodeTexCoord")
        tree.links.new(coords.outputs["Object"], noise.inputs["Vector"])
        node = tree.nodes.new("ShaderNodeBump")
        node.inputs["Strength"].default_value = bump
        node.inputs["Distance"].default_value = 1.5
        tree.links.new(noise.outputs["Fac"], node.inputs["Height"])
        tree.links.new(node.outputs["Normal"], shader.inputs["Normal"])
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs["Fac"].default_value = 0.75
        mix.inputs["Color1"].default_value = (*color, 1)
        tree.links.new(noise.outputs["Fac"], mix.inputs["Color2"])
        gain = tree.nodes.new("ShaderNodeBrightContrast")
        gain.inputs["Bright"].default_value = 0.12
        gain.inputs["Contrast"].default_value = 0.5
        tree.links.new(mix.outputs["Color"], gain.inputs["Color"])
        tree.links.new(gain.outputs["Color"], shader.inputs["Base Color"])
    return m


def start(width, height):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 96
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_x = width * OVERSAMPLE
    scene.render.resolution_y = height * OVERSAMPLE
    scene.view_settings.view_transform = "Standard"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "METAL"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            for d in prefs.devices:
                d.use = True
            scene.cycles.device = "GPU"
            break
        except TypeError:
            continue
    world = bpy.data.worlds.new("w")
    scene.world = world
    world.use_nodes = True
    tree = world.node_tree
    coords = tree.nodes.new("ShaderNodeTexCoord")
    split = tree.nodes.new("ShaderNodeSeparateXYZ")
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.30, 0.13, 0.04, 1)
    ramp.color_ramp.elements[1].position = 0.8
    ramp.color_ramp.elements[1].color = (0.10, 0.15, 0.28, 1)
    shift = tree.nodes.new("ShaderNodeMapRange")
    shift.inputs["From Min"].default_value = -1
    tree.links.new(coords.outputs["Generated"], split.inputs["Vector"])
    tree.links.new(split.outputs["Z"], shift.inputs["Value"])
    tree.links.new(shift.outputs["Result"], ramp.inputs["Fac"])
    tree.links.new(ramp.outputs["Color"], tree.nodes["Background"].inputs["Color"])

    def area(at, size, color, power):
        light = bpy.data.lights.new("l", "AREA")
        light.size = size
        light.color = color
        light.energy = power
        o = bpy.data.objects.new("l", light)
        o.location = at
        o.rotation_euler = (-Vector(at)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(o)

    area((-45, -70, 80), 30, (0.75, 0.85, 1.0), 190000)
    area((10, -60, -80), 40, (1.0, 0.55, 0.2), 90000)

    cam = bpy.data.cameras.new("c")
    cam.type = "ORTHO"
    cam.ortho_scale = max(width, height)
    o = bpy.data.objects.new("c", cam)
    o.location = (0, -200, 0)
    o.rotation_euler = (math.pi / 2, 0, 0)
    scene.collection.objects.link(o)
    scene.camera = o
    return {
        "brass": material("brass", (0.60, 0.40, 0.19), 1.0, 0.34, bump=0.35),
        "dull": material("dull", (0.42, 0.27, 0.14), 1.0, 0.5, bump=0.5),
        "obsidian": material("obsidian", (0.150, 0.142, 0.168), 0.45, 0.33, bump=0.6),
        "skin": material("skin", (0.21, 0.022, 0.025), 0.0, 0.55, bump=0.7),
        "bone": material("bone", (0.52, 0.45, 0.32), 0.0, 0.45),
        "fire": material("fire", (1, 0.3, 0.03), 0.0, 0.5, (1.0, 0.30, 0.035), 2.2),
        "eye": material("eye", (1, 0.6, 0.1), 0.0, 0.5, (1.0, 0.42, 0.03), 1.3),
        "dark": material("dark", (0.01, 0.008, 0.01), 0.0, 0.9),
    }


def finish(o, mat, smooth=True):
    o.data.materials.append(mat)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def ball(at, size, mat, turn=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, location=at, rotation=turn)
    o = bpy.context.object
    o.scale = size if isinstance(size, tuple) else (size,) * 3
    return finish(o, mat)


def hoop(at, radius, thick, mat, turn=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=thick, major_segments=64, location=at, rotation=turn)
    o = bpy.context.object
    o.scale = scale
    return finish(o, mat)


def limb(points, mat, flat=1.0):
    """A tube through (x, y, z, radius) points."""
    curve = bpy.data.curves.new("limb", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 1
    curve.bevel_resolution = 6
    curve.use_fill_caps = True
    line = curve.splines.new("NURBS" if len(points) > 2 else "POLY")
    line.points.add(len(points) - 1)
    for p, (x, y, z, r) in zip(line.points, points):
        p.co = (x, y, z, 1)
        p.radius = r
    line.use_endpoint_u = True
    line.order_u = min(4, len(points))
    o = bpy.data.objects.new("limb", curve)
    o.scale = (1, flat, 1)
    bpy.context.scene.collection.objects.link(o)
    curve.materials.append(mat)
    return o


def plate(points, y, thick, mat, bevel=0.5):
    """A flat piece cut to an outline of (x, z) points."""
    mesh = bpy.data.meshes.new("plate")
    mesh.from_pydata([(x, 0, z) for x, z in points], [], [range(len(points))])
    o = bpy.data.objects.new("plate", mesh)
    o.location = (0, y, 0)
    bpy.context.scene.collection.objects.link(o)
    solid = o.modifiers.new("s", "SOLIDIFY")
    solid.thickness = thick
    edge = o.modifiers.new("b", "BEVEL")
    edge.width = bevel
    edge.segments = 2
    mesh.materials.append(mat)
    return o


def gear(at, radius, teeth, mat, thick=2.0, hole=0.0):
    outline = []
    for i in range(teeth):
        for part, r in ((0.0, 0.84), (0.22, 0.84), (0.3, 1.0), (0.68, 1.0), (0.76, 0.84)):
            a = (i + part) / teeth * math.tau
            outline.append((at[0] + math.cos(a) * radius * r, at[2] + math.sin(a) * radius * r))
    plate(outline, at[1], thick, mat, 0.25)
    if hole:
        hoop((at[0], at[1] - 0.8, at[2]), hole, 0.7, mat, (math.pi / 2, 0, 0))


def save(name, width, height):
    scene = bpy.context.scene
    path = os.path.join(bpy.app.tempdir, name)
    scene.render.filepath = path
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    bpy.ops.render.render(write_still=True)
    big = bpy.data.images.load(path)
    n = OVERSAMPLE
    px = np.array(big.pixels[:], dtype=np.float32).reshape(height * n, width * n, 4)
    px[..., :3] *= px[..., 3:]
    px = px.reshape(height, n, width, n, 4).mean(axis=(1, 3))
    solid = px[..., 3:] > 1 / 255
    px[..., :3] = np.where(solid, px[..., :3] / np.maximum(px[..., 3:], 1 / 255), 0)
    for _ in range(2):
        seen = px[..., 3] > 0
        known = seen | (px[..., :3].sum(axis=2) > 0)
        total = np.zeros_like(px[..., :3])
        count = np.zeros(px.shape[:2])
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                k = np.roll(known, (dy, dx), (0, 1))
                total += np.roll(px[..., :3], (dy, dx), (0, 1)) * k[..., None]
                count += k
        fill = ~known & (count > 0)
        px[fill, :3] = total[fill] / count[fill][:, None]
    small = bpy.data.images.new(name, width, height, alpha=True)
    small.alpha_mode = "CHANNEL_PACKED"
    small.pixels = np.clip(px, 0, 1).ravel().tolist()
    small.filepath_raw = os.path.join(OUT, name)
    small.file_format = "PNG"
    small.save()


def torso():
    m = start(64, 64)
    ball((0, 4, 2), (20, 13, 24), m["obsidian"])
    ball((0, 5, -17), (12, 10, 14), m["obsidian"])
    for z, r in ((17, 15.5), (11, 19.2), (-12, 17.5), (-18, 14.0), (-24, 9.5)):
        hoop((0, 4, z), r, 1.25, m["brass"], (0.18, 0, 0), (1, 0.72, 1))
    for side in (-1, 1):
        ball((side * 19, -1, 14), (8, 8, 7), m["dull"], (0, side * 0.5, 0))
        hoop((side * 19, -5, 13), 6.5, 1.0, m["brass"], (1.2, 0, side * 0.4))
        limb([(side * 21, -4, 10, 1.4), (side * 26, -6, 17, 0.9), (side * 30, -6, 24, 0.1)], m["brass"])
        limb([(side * 14, -7, -10, 5.0), (side * 24, -10, -14, 4.6), (side * 24, -12, -20, 3.0), (side * 20, -14, -24, 2.2)], m["obsidian"])
        hoop((side * 22.5, -11, -19), 3.4, 0.9, m["brass"], (0.3, side * -0.2, 0))
        for k in (-1, 0, 1):
            limb([(side * 20 + k * 2.6, -15, -23, 1.3), (side * 20 + k * 3.6, -17, -27, 1.0), (side * 20 + k * 3.4, -16, -31, 0.1)], m["bone"])
    ball((0, -7, 0), (10, 4, 10), m["fire"])
    gear((0, -9, 0), 13.5, 12, m["dull"], 2.0)
    ball((0, -10.3, 0), (8.6, 1.6, 8.6), m["fire"])
    hoop((0, -11, 0), 9.3, 1.3, m["brass"], (math.pi / 2, 0, 0))
    for a in range(3):
        t = a * math.pi / 3 + 0.3
        limb([(math.cos(t) * 9, -12.4, math.sin(t) * 9, 0.75), (-math.cos(t) * 9, -12.4, -math.sin(t) * 9, 0.75)], m["dull"])
    ball((0, -13, 0), 2.4, m["brass"])
    save("drg_torso.png", 64, 64)


def wing():
    m = start(64, 64)
    root, elbow, wrist = (-32, 0), (-17, 9), (-6, 22)
    tips = [(31, 15), (27, -8), (12, -22), (-7, -27)]
    base = (-27, -14)
    border = [wrist]
    ends = tips + [base]
    for i, tip in enumerate(ends):
        border.append(tip)
        if i < len(ends) - 1:
            nx, nz = ends[i + 1]
            for t in (0.25, 0.5, 0.75):
                x, z = tip[0] + (nx - tip[0]) * t, tip[1] + (nz - tip[1]) * t
                pull = 0.24 * math.sin(t * math.pi)
                border.append((x + (wrist[0] - x) * pull, z + (wrist[1] - z) * pull))
    border += [root, elbow]
    verts, faces = [], []
    rings = 12
    hub = (-8, 6)
    for k in range(rings + 1):
        for i, (x, z) in enumerate(border):
            s = k / rings
            along = i % 4 / 4 if 1 <= i <= 17 else 0
            verts.append((hub[0] + (x - hub[0]) * s, -4.5 * math.sin((i - 1) / 4 * math.pi) ** 2 * s if 1 <= i <= 17 else 0, hub[1] + (z - hub[1]) * s))
    n = len(border)
    for k in range(rings):
        for i in range(n):
            j = (i + 1) % n
            faces.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    mesh = bpy.data.meshes.new("skin")
    mesh.from_pydata(verts, [], faces)
    o = bpy.data.objects.new("skin", mesh)
    bpy.context.scene.collection.objects.link(o)
    finish(o, m["skin"])
    limb([(root[0], -3, root[1], 3.4), (elbow[0], -4, elbow[1], 2.6), (wrist[0], -4, wrist[1], 2.0)], m["obsidian"])
    limb([(root[0], -6, root[1] + 1, 1.0), (elbow[0], -7, elbow[1] + 1, 0.9), (wrist[0], -6, wrist[1] + 1, 0.8)], m["brass"])
    for x, z in tips:
        mx, mz = (wrist[0] + x) / 2, (wrist[1] + z) / 2 + 2.5
        limb([(wrist[0], -4, wrist[1], 1.5), (mx, -5, mz, 1.15), (x, -3, z, 0.35)], m["brass"])
        ball((mx, -5.2, mz - 0.6), 1.7, m["dull"])
    limb([(elbow[0], -4, elbow[1], 1.3), (-20, -5, -4, 0.9), (base[0], -3, base[1], 0.3)], m["brass"])
    limb([(wrist[0], -5, wrist[1], 1.8), (wrist[0] - 2, -7, wrist[1] + 6, 1.0), (wrist[0] + 3, -7, wrist[1] + 9.5, 0.1)], m["bone"])
    gear((wrist[0], -7, wrist[1]), 4.6, 9, m["brass"], 1.4)
    gear((elbow[0], -7, elbow[1]), 4.0, 8, m["dull"], 1.4)
    save("drg_wing.png", 64, 64)


def head():
    m = start(64, 48)
    ball((0, 6, 3), (14, 14, 11), m["obsidian"])
    ball((0, -8, -4), (9.5, 14, 7.5), m["obsidian"], (0.25, 0, 0))
    ball((0, -20, -7), (7.5, 6, 5.5), m["obsidian"])
    plate([(-3.5, 14), (3.5, 14), (4.6, 3), (2.6, -6), (0, -8), (-2.6, -6), (-4.6, 3)], -24, 3, m["brass"], 0.8)
    for side in (-1, 1):
        limb([(side * 8, 6, 9, 3.6), (side * 17, 8, 13, 2.9), (side * 25, 6, 16, 2.0), (side * 28, 2, 22.5, 0.15)], m["dull"])
        for t in range(4):
            hoop((side * (12 + t * 3.6), 7 - t * 0.3, 10.9 + t * 1.25), 3.35 - t * 0.33, 0.55, m["brass"], (0, side * 1.25, 0))
        limb([(side * 11, 2, 1, 2.2), (side * 19, 3, 1, 1.4), (side * 26, 2, 4, 0.1)], m["brass"])
        limb([(side * 11, 0, -5, 2.0), (side * 17, 1, -7, 1.2), (side * 22, 0, -6, 0.1)], m["brass"])
        limb([(side * 3.5, -23, 3.2, 1.5), (side * 9, -17, 6.2, 2.1), (side * 14.5, -8, 9.5, 0.8)], m["brass"])
        ball((side * 8.3, -15.5, 2.3), (3.7, 2.4, 1.9), m["eye"], (0, side * -0.45, 0))
        ball((side * 7.9, -18, 2.2), (0.75, 0.8, 1.9), m["dark"])
        ball((side * 3.4, -25.2, -6.6), (1.7, 1.2, 1.1), m["dark"], (0, side * 0.5, 0))
        limb([(side * 12, -12, -11, 1.5), (side * 8, -22, -8.5, 1.7), (0, -26, -9.5, 1.4)], m["brass"])
        for k, (x, y, long) in enumerate(((2.0, -26, 2.2), (4.8, -24, 7.5), (7.4, -20, 2.8), (9.2, -15, 2.2))):
            limb([(side * x, y, -9.6 - k * 0.5, 1.25), (side * x, y - 0.5, -9.6 - k * 0.5 - long, 0.08)], m["bone"])
    save("drg_head.png", 64, 48)


def jaw():
    m = start(48, 28)
    plate([(-11, 7), (11, 7), (7, -6), (0, -9), (-7, -6)], 0, 3, m["dark"])
    ball((0, -3, 3), (6, 2, 4), m["fire"])
    limb([(-13, 0, 7, 1.6), (-10.5, -8, -2, 3.0), (0, -14, -9.5, 3.6), (10.5, -8, -2, 3.0), (13, 0, 7, 1.6)], m["obsidian"])
    limb([(-13, -3, 7, 0.7), (-11, -11, -3, 1.1), (0, -18, -10.5, 1.5), (11, -11, -3, 1.1), (13, -3, 7, 0.7)], m["brass"])
    for side in (-1, 1):
        for x, z, long in ((2.6, -5.5, 3.0), (5.8, -4.0, 6.5), (8.8, -1.2, 3.0)):
            limb([(side * x, -12, z, 1.2), (side * x * 0.98, -12.5, z + long, 0.08)], m["bone"])
        limb([(side * 4, -14, -10, 1.5), (side * 5, -13, -13.8, 0.1)], m["brass"])
    save("drg_jaw.png", 48, 28)


def segment():
    m = start(36, 36)
    ball((0, 2, 1), (10, 7, 13), m["obsidian"])
    for top, half, y in ((-1, 8.0, -5), (6, 10.5, -7), (13, 12.0, -9)):
        plate([(-half, top), (half, top), (half * 0.86, top - 8), (0, top - 15), (-half * 0.86, top - 8)], y, 2, m["brass"], 0.9)
        plate([(-half + 2, top - 1), (half - 2, top - 1), (half * 0.86 - 2, top - 7.3), (0, top - 12.6), (-half * 0.86 + 2, top - 7.3)], y - 1.6, 2, m["obsidian"], 0.8)
    for side in (-1, 1):
        limb([(side * 9, 0, 7, 2.2), (side * 14, -1, 7, 1.4), (side * 17.5, -2, 12, 0.1)], m["brass"])
    ball((0, -12, 6), (2.2, 1.4, 2.2), m["fire"])
    hoop((0, -12, 6), 2.7, 0.8, m["brass"], (math.pi / 2, 0, 0))
    save("drg_seg.png", 36, 36)


for build in (torso, wing, head, jaw, segment):
    build()
