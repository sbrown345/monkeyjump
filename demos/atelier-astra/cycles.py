import json
import os
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy
import numpy as np
import OpenEXR
from mathutils import Vector
from mathutils.bvhtree import BVHTree

cache = Path("out/astra")
route = json.loads((cache / "route.json").read_text())
args = sys.argv[sys.argv.index("--") + 1 :]
if bpy.data.filepath or not bpy.app.background:
    raise RuntimeError("Start Blender with -b --factory-startup")
bpy.ops.wm.read_factory_settings(use_empty=True)
prefs = bpy.context.preferences.addons["cycles"].preferences
if "METAL" in [v[0] for v in prefs.get_device_types(bpy.context)]:
    prefs.compute_device_type = "METAL"
prefs.get_devices()
for device in prefs.devices:
    device.use = device.type == "METAL"
    print(device.name, device.use, flush=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.render.use_persistent_data = True
scene.cycles.device = "GPU" if not os.getenv("ASTRA_CPU") and any(d.use for d in prefs.devices) else "CPU"
scene.cycles.use_denoising = True
scene.cycles.denoiser = "OPENIMAGEDENOISE"
scene.cycles.max_bounces = 4
scene.cycles.sample_clamp_indirect = 5
scene.render.resolution_percentage = 100
fmt = scene.render.image_settings
fmt.media_type = "MULTI_LAYER_IMAGE"
fmt.file_format = "OPEN_EXR_MULTILAYER"
fmt.color_depth = "32"
fmt.exr_codec = "NONE"
file = cache / f"passes{args[0]}.exr"
scene.render.filepath = str(file.resolve())
layer = scene.view_layers[0]
layer.use_pass_material_index = True
scene.world = bpy.data.worlds.new("Sky")
background = scene.world.node_tree.nodes["Background"]


def link(data):
    obj = bpy.data.objects.new(data.name, data)
    scene.collection.objects.link(obj)
    return obj


camera = link(bpy.data.cameras.new("Orbit"))
scene.camera = camera


def look(eye, target):
    camera.location = eye
    camera.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()


def render(size, samples):
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.cycles.samples = samples
    bpy.ops.render.render(write_still=True)
    return {
        name.split(".", 1)[1]: c.pixels
        for part in OpenEXR.File(str(file)).parts
        for name, c in part.channels.items()
    }


def lamp(kind, position, color, power, radius):
    light = bpy.data.lights.new(kind, kind)
    light.energy = power
    light.color = color
    obj = link(light)
    obj.location = position
    if kind == "SUN":
        light.angle = radius
        obj.rotation_euler = Vector(position).to_track_quat("Z", "Y").to_euler()
    else:
        light.shadow_soft_size = radius
    return obj


def material(name, color, index, metal=0, rough=0.39, glow=0, bump=0):
    mat = bpy.data.materials.new(name)
    mat.pass_index = index
    tree = mat.node_tree
    shader = tree.nodes["Principled BSDF"]
    inputs = shader.inputs
    inputs["Base Color"].default_value = (*color, 1)
    inputs["Metallic"].default_value = metal
    inputs["Roughness"].default_value = rough
    inputs["Emission Color"].default_value = (*color, 1)
    inputs["Emission Strength"].default_value = glow
    if bump:
        noise = tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 2 if index == 1 else 7
        noise.inputs["Detail"].default_value = 4
        coord = tree.nodes.new("ShaderNodeTexCoord")
        tree.links.new(coord.outputs["Object"], noise.inputs["Vector"])
        relief = tree.nodes.new("ShaderNodeBump")
        relief.inputs["Distance"].default_value = bump
        tree.links.new(noise.outputs["Fac"], relief.inputs["Height"])
        tree.links.new(relief.outputs[0], inputs["Normal"])
    if index == 3:
        glass = tree.nodes.new("ShaderNodeBsdfTransparent")
        glass.inputs[0].default_value = (*color, 1)
        mix = tree.nodes.new("ShaderNodeMixShader")
        mix.inputs[0].default_value = 0.38
        tree.links.new(shader.outputs[0], mix.inputs[1])
        tree.links.new(glass.outputs[0], mix.inputs[2])
        tree.links.new(mix.outputs[0], tree.nodes["Material Output"].inputs[0])
    return mat


def solid(name, vertices, faces, paints, ids):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    for paint in paints:
        mesh.materials.append(paint)
    mesh.polygons.foreach_set("material_index", np.array(ids, dtype=np.int32))
    return link(mesh)


def rgb(code):
    return tuple((v / 255) ** 2.2 for v in code.to_bytes(3, "big"))


def court(world, layers=None):
    src = json.loads((cache / f"world{world}.json").read_text())
    verts, faces, ids, paints = [], [], [], {}
    metals = {0xFFB844, 0xAD5428, 0xFFC05C, 0x99502F}
    for index, (a, b, c, color, emission) in enumerate(src["faces"]):
        if layers is not None and str(index) in src["layers"]:
            group = src["layers"][str(index)]
        if not any([a[2], b[2], c[2]]) and max(map(abs, a[:2])) < 4.76:
            continue
        if world == 0 and emission == 1 and a[1] == b[1] == c[1] == 0:
            paint = ("Jewel", 3, 0.2, 0.14, 2.6)
        elif color in metals:
            paint = ("Gilt", 2, 0.84, 0.21, emission * 0.74)
        elif emission >= 0.65:
            paint = ("Light", 4, 0, 0.28, 5 if emission == 1 else emission * 1.6)
        else:
            paint = ("Glaze", 2, 0.16, 0.33, emission * 0.54)
        if emission:
            color = (color & 0xF0F0F0) | 0x070707
        key = (paint, color)
        if key not in paints:
            name, *props = paint
            paints[key] = (len(paints), material(name, rgb(color), *props))
        if layers is not None:
            layers.add(group, a, b, c, paints[key][0])
        ids.append(paints[key][0])
        i = len(verts)
        faces.append((i, i + 1, i + 2))
        verts.extend([a, b, c])
    materials = [m for _, m in paints.values()]
    if layers is None:
        solid("Sanctuary", verts, faces, materials, ids)
    else:
        layers.build(solid, materials)
    tree = BVHTree.FromPolygons(verts, faces, all_triangles=True)
    rays = []
    for x, y, z in route["path"]:
        rays.append(
            [
                sum(tree.ray_cast((x, y, h), direction, 40)[0] is None for h in (0.28, 0.68, 1.1))
                for direction in route["lights"]
            ]
        )
    (cache / f"shade{world}.json").write_text(json.dumps(rays))
    stone = rgb([0x939EC5, 0xE39965, 0x729FAE][world])
    stones = [
        material("Paving", [c * v for c in stone], 2, 0.22, 0.24, bump=0.027) for v in (0.66, 0.82, 0.94, 1.1)
    ]
    verts, faces, ids = [], [], []
    for k in range(7):
        n = 8 * (k + 1)
        for j in range(n):
            a = 2 * pi * (j + k * 0.5) / n
            b = a + 2 * pi / n - 0.003
            r, t = max(0.03, k * 0.68), k * 0.68 + 0.669
            start = len(verts)
            for h in (-0.14, 0):
                for angle, radius in ((a, r), (a, t), (b, t), (b, r)):
                    verts.append((sin(angle) * radius, -cos(angle) * radius, h))
            for face in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
                faces.append(tuple(start + i for i in face))
                ids.append((j * 13 + k * 7 + j * j // 5) % 4)
    blocks = solid("Carved blocks", verts, faces, stones, ids)
    bevel = blocks.modifiers.new("Edges", "BEVEL")
    bevel.width = 0.019
    bevel.segments = 2
    water = material("Tide", rgb([0x066073, 0x644980, 0x094675][world]), 1, 0.62, 0.115, bump=0.065)
    lake = solid(
        "Lake",
        [(-90, -90, -0.55), (90, -90, -0.55), (90, 90, -0.55), (-90, 90, -0.55)],
        [(0, 1, 2, 3)],
        [water],
        [0],
    )
    if layers is not None:
        layers.objects["ground"].append(blocks)
        layers.objects["lake"].append(lake)
    sky = [(0.19, 0.4, 0.9), (0.92, 0.52, 0.36), (0.11, 0.24, 0.58)][world]
    background.inputs[0].default_value = (*sky, 1)
    background.inputs[1].default_value = 0.54
    for xyz, color, reach in src["lights"]:
        lamp("POINT", xyz, rgb(color), 30 * reach**2, 0.38)
    lamp("SUN", (-4, -3, 6), (0.96, 0.78, 0.61) if world == 1 else (0.48, 0.69, 1), 1.3, 0.32)
    for side in (-1, 1):
        lamp("POINT", (side * 3.4, -2.6, 5.2), (1, 0.46, 0.15) if side == 1 else (0.22, 0.66, 1), 430, 1.8)


def awaken(world):
    color = [(0.025, 0.76, 1), (0.4, 0.085, 1), (1, 0.042, 0.21)][world]
    ink = material("Inlay", color, 4, glow=9)
    pearl = material("Spark", (1, 0.79, 0.38), 4, glow=15)
    petals = [8, 12, 5][world]

    def trace(radius, paint, width):
        curve = bpy.data.curves.new("Filigree", "CURVE")
        curve.dimensions = "3D"
        curve.bevel_depth = width
        curve.materials.append(paint)
        spline = curve.splines.new("POLY")
        spline.points.add(479)
        for j, p in enumerate(spline.points):
            a = j * pi / 240
            r = radius(a)
            p.co = (r * cos(a), r * sin(a), 0.04, 1)
        spline.use_cyclic_u = True
        link(curve)

    trace(lambda a: 2.88, ink, 0.023)
    trace(lambda a: 2.76, pearl, 0.009)
    trace(lambda a: 2.28 + 0.41 * cos(a * petals), ink, 0.027)
    trace(lambda a: 2.28 - 0.41 * cos(a * petals), ink, 0.018)
    for j in range(petals):
        a = (j + 0.5) * 2 * pi / petals
        lamp("POINT", (2.56 * cos(a), 2.56 * sin(a), 0.48), color, 62, 0.28)
        lamp("POINT", (1.66 * cos(a), 1.66 * sin(a), 2.1), color, 48, 0.49)


def worlds(world):
    court(world)
    layer.use_pass_z = True
    views = route["cameras"]
    count = len(views)
    keys = list(range(0, count, route["arc"]))

    lit = args[1:] == ["awaken"]
    if lit:
        awaken(world)
    else:
        keys.extend(i for i in range(count) if i not in keys)
    for i in keys:
        cam = views[i]
        look(cam["eye"], (0, 0, cam["aim"]))
        camera.data.lens = cam["f"] * 36 / 466
        stop = i % route["arc"] == 0
        data = render(466 if stop else 192, 24 if stop else 5)
        if lit:
            np.save(cache / f"lit{world * count + i}", data["Combined"][:, :, :3])
            continue
        np.savez(
            cache / f"view{world * count + i}",
            color=data["Combined"][:, :, :3],
            depth=data["Depth.Z"],
            surface=data["Material Index.X"],
        )
    if lit:
        return
    for obj in scene.objects:
        if obj.type == "LIGHT":
            obj.hide_render = True
    layer.use_pass_z = layer.use_pass_material_index = False
    layer.material_override = material("Lambert", (1, 1, 1), 0, rough=1)
    background.inputs[1].default_value = 0
    scene.cycles.max_bounces = 0
    sun = lamp("SUN", (0, 0, 1), (1, 1, 1), pi, 0.058)
    for i in keys[:4]:
        cam = views[i]
        look(cam["eye"], (0, 0, cam["aim"]))
        camera.data.lens = cam["f"] * 36 / 466
        sweep = []
        for direction in route["lights"]:
            sun.rotation_euler = Vector(direction).to_track_quat("Z", "Y").to_euler()
            sweep.append(render(466, 5)["Combined"][:, :, 0].copy())
        np.save(cache / f"sweep{world * count + i}", np.stack(sweep, axis=-1))


if args[0] == "hero":
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).parent))
    from explorer import bake

    bake(scene, camera, layer, look, render, cache)
elif args[0] == "camera":
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).parent.parent / "astra-camera"))
    from astra_layers import Layers

    layers = Layers()
    court(0, layers)
    scene.render.film_transparent = True
    layers.capture(camera, look, render, cache / "free")
else:
    worlds(int(args[0]))
file.unlink()
