"""Photographs the runners that body.py built, as the watch's camera sees them.

blender -b --factory-startup --python art/photograph.py -- <jobs.json>
A job is {mesh, out, wide, tall, camera: [x, y, z], turn, focal, shift: [x, y]}: the camera is level, turn is degrees from
the way the runner goes to the way it looks, and shift is where its axis meets the picture, in pixels from the top left.
"""
import json
import math
import sys

import bpy
import numpy as np
from mathutils import Vector

SAMPLES = 32

jobs = json.load(open(sys.argv[sys.argv.index("--") + 1]))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "OPTIX"
scene.cycles.device = "GPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.denoising_use_gpu = True
scene.cycles.max_bounces = 4
scene.render.film_transparent = True
scene.render.use_persistent_data = True
scene.view_settings.view_transform = "Standard"
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
world = scene.world = bpy.data.worlds.new("day")
world.use_nodes = True
sky = world.node_tree.nodes["Background"].inputs
sky[0].default_value, sky[1].default_value = (0.80, 0.88, 1.0, 1), 0.80


def sun(name, way, power, colour, soft):
    data = bpy.data.lights.new(name, "SUN")
    data.energy, data.color, data.angle = power, colour, math.radians(soft)
    o = bpy.data.objects.new(name, data)
    o.rotation_euler = Vector(way).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(o)


# Afternoon sun from over the camera's shoulder, warm light back from the red track, and a thin light from behind.
sun("sun", (-0.62, 0.62, -0.75), 2.55, (1.0, 0.93, 0.82), 12)
sun("track", (0.1, 0.35, 1.0), 0.35, (1.0, 0.55, 0.42), 60)
sun("rim", (0.5, -0.9, -0.35), 0.9, (0.85, 0.93, 1.0), 20)

camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.sensor_fit = "HORIZONTAL"
camera.data.sensor_width = 36
paints = {}


def paint(colour):
    key = tuple(round(float(v), 4) for v in colour)
    if key not in paints:
        m = paints[key] = bpy.data.materials.new("paint")
        m.use_nodes = True
        shader = m.node_tree.nodes["Principled BSDF"].inputs
        shader["Base Color"].default_value = (*key, 1)
        shader["Roughness"].default_value = 0.25 if max(key) < 0.02 else 0.62
        shader["Specular IOR Level"].default_value = 0.35
        shader["Sheen Weight"].default_value = 0.12
    return paints[key]


loaded, things = None, []
for job in jobs:
    if job["mesh"] != loaded:
        for o in things:
            data = o.data
            bpy.data.objects.remove(o)
            bpy.data.meshes.remove(data)
        things, loaded = [], job["mesh"]
        solids = np.load(loaded)
        for key in [k for k in solids.files if k[0] == "p"]:
            data = bpy.data.meshes.new(key)
            points, faces = solids[key], solids["f" + key[1:]]
            data.vertices.add(len(points))
            data.vertices.foreach_set("co", points.ravel())
            data.loops.add(faces.size)
            data.loops.foreach_set("vertex_index", faces.ravel())
            data.polygons.add(len(faces))
            data.polygons.foreach_set("loop_start", np.arange(0, faces.size, 3, dtype=np.int32))
            data.polygons.foreach_set("use_smooth", np.ones(len(data.polygons), bool))
            data.update(calc_edges=True)
            data.materials.append(paint(solids["c" + key[1:]]))
            o = bpy.data.objects.new(key, data)
            scene.collection.objects.link(o)
            things.append(o)
    wide, tall = job["wide"], job["tall"]
    camera.location = job["camera"]
    camera.rotation_euler = (math.pi / 2, 0, math.radians(job["turn"] - 90))
    camera.data.lens = job["focal"] * 36 / wide
    camera.data.shift_x = 0.5 - job["shift"][0] / wide
    camera.data.shift_y = (job["shift"][1] - tall / 2) / wide
    scene.render.resolution_x, scene.render.resolution_y = wide, tall
    scene.render.filepath = job["out"]
    bpy.ops.render.render(write_still=True)
