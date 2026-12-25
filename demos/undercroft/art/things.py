"""Models what walks and lies in the dark, and the lantern in the player's hand. art/source/ gets the pictures.

blender -b --factory-startup --python demos/undercroft/art/things.py
"""
import json
import math
import random
import subprocess
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import parts as P
import plan as K

SOURCE = Path(__file__).resolve().parent / "source"


def limb(points, r, name):
    for a, b in zip(points, points[1:]):
        P.rod(a, b, r, name, 12)
    for p in points:
        P.ball(p, r * 1.15, name)


def oil():
    P.ball((0, 0, 0.17), 0.17, "flask")
    P.rod((0, 0, 0.3), (0, 0, 0.42), 0.055, "flask")
    P.rod((0, 0, 0.41), (0, 0, 0.47), 0.045, "oldwood")
    P.rod((0, 0, 0.29), (0, 0, 0.32), 0.068, "brass")


def key():
    bpy.ops.mesh.primitive_torus_add(location=(0, 0, 0.42), rotation=(math.pi / 2, 0, 0), major_radius=0.1, minor_radius=0.03)
    P.finish(bpy.context.object, "brass")
    P.rod((0, 0, 0.33), (0, 0, 0), 0.028, "brass")
    P.box(0, 0.13, 0.02, 0.07, -0.02, 0.02, "brass", 0.004)
    P.box(0, 0.1, 0.11, 0.15, -0.02, 0.02, "brass", 0.004)


def note():
    P.box(-0.2, 0.2, 0, 0.5, 0, 0.01, "paper", 0.002, 0.12)
    for i in range(6):
        P.box(-0.13, 0.13 - (i * 7 % 4) * 0.03, 0.08 + i * 0.06, 0.092 + i * 0.06, -0.006, 0, "black", 0, 0.12)


def candles():
    for x, y, h in ((-0.12, 0, 0.3), (0.02, -0.08, 0.2), (0.13, 0.03, 0.38), (0.0, 0.1, 0.27)):
        P.rod((x, y, 0), (x, y, h), 0.042, "wax")
        P.ball((x, y, h + 0.07), (0.022, 0.022, 0.055), "flame")
        P.ball((x, y - 0.012, h + 0.055), (0.012, 0.014, 0.03), "core")
    P.ball((0, 0, 0), (0.24, 0.2, 0.03), "wax")


def lantern(lit):
    P.rod((0, 0, 0), (0, 0, 0.05), 0.2, "iron")
    P.rod((0, 0, 0.05), (0, 0, 0.1), 0.16, "brass")
    P.rod((0, 0, 0.55), (0, 0, 0.6), 0.18, "iron")
    P.rod((0, 0, 0.6), (0, 0, 0.7), 0.1, "iron")
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        x, y = 0.165 * math.cos(a), 0.165 * math.sin(a)
        P.rod((x, y, 0.05), (x, y, 0.56), 0.014, "iron")
    if lit:
        P.ball((0, 0, 0.27), (0.062, 0.062, 0.12), "flame")
        P.ball((0, 0, 0.38), (0.034, 0.034, 0.10), "flame")
        P.ball((0, -0.05, 0.22), (0.036, 0.036, 0.07), "core")
        data = bpy.data.lights.new("wick", "POINT")
        data.energy, data.color, data.shadow_soft_size = 7, (1, 0.6, 0.25), 0.05
        o = bpy.data.objects.new("wick", data)
        o.location = (0, -0.09, 0.3)
        bpy.context.scene.collection.objects.link(o)
    else:
        P.rod((0, 0, 0.1), (0, 0, 0.55), 0.11, "coldglass")
    limb([(-0.14, 0, 0.62), (-0.1, 0, 0.82), (0, 0, 0.9), (0.1, 0, 0.82), (0.14, 0, 0.62)], 0.012, "iron")
    for i in range(4):
        P.ball((-0.05 + i * 0.038, -0.05, 0.92), (0.022, 0.05, 0.035), "skin")
    P.ball((0.03, 0.03, 0.95), (0.1, 0.08, 0.055), "skin")
    limb([(0.05, 0.05, 0.95), (0.6, 0.3, 0.7)], 0.1, "robe")


def shoot(name, build, frame, light, power=22, yaw=0.0, tilt=0.0):
    """Photographs what `build` makes, turned by `yaw`, in the frame that art/plan.py describes."""
    scene, cam = P.stage()
    P.quick(scene, 96)
    P.lamp(scene, light, power)
    before = set(scene.objects)
    build()
    pivot = bpy.data.objects.new("pivot", None)
    scene.collection.objects.link(pivot)
    for o in set(scene.objects) - before - {pivot}:
        o.parent = pivot
    pivot.rotation_euler.z = yaw
    middle = Vector((0, 0, frame / 2 - K.FOOT))
    cam.location = middle + Vector((0, -4 * math.cos(tilt), 4 * math.sin(tilt)))
    cam.rotation_euler = (math.pi / 2 - tilt, 0, 0)
    cam.data.type, cam.data.ortho_scale = "ORTHO", frame
    scene.render.resolution_x, scene.render.resolution_y = K.SOURCE, K.SOURCE
    scene.render.filepath = str(SOURCE / f"{name}.png")
    bpy.ops.render.render(write_still=True)


def model(creature, made, acts):
    """Has a creature's own script photograph it, from as far off as a player first makes it out."""
    metre, away = made["metre"], 6.0
    across, near, up = (v / metre for v in made["light"])
    jobs = []
    for act, phase, yaw in K.frames(creature):
        if acts and act not in acts:
            continue
        turn = -2 * math.pi * yaw / K.YAWS
        light = [across * math.cos(turn) - near * math.sin(turn), across * math.sin(turn) + near * math.cos(turn), up + 1.1]
        how = made["acts"][act]
        jobs.append(dict(pose=act, phase=phase / how["phases"] if how["cycles"] else phase, yaw=math.degrees(turn), pitch=0.0, distance=away, light=light, colour=[1, 0.95, 0.88],
                         fov=math.degrees(2 * math.atan(K.FRAME / metre / 2 / away)), aim=(K.FRAME / 2 - K.FOOT) / metre, strength=900.0, ambient=0.05,
                         size=K.CREATURE_SOURCE, samples=96, output=str(SOURCE / f"{creature}-{act}-{phase}-{yaw}.png")))
    for phase in range(K.NEARS) if not acts or "near" in acts else ():
        jobs.append(dict(pose="near", phase=phase, size=2 * K.NEAR, samples=96, output=str(SOURCE / f"{creature}-near-{phase}.png")))
    K.OUT.mkdir(parents=True, exist_ok=True)
    shine = K.OUT / f"{creature}-eyes.json"
    batch = K.OUT / f"{creature}.json"
    batch.write_text(json.dumps(jobs))
    here = Path(__file__).resolve().parent
    subprocess.run([bpy.app.binary_path, "-b", "--factory-startup", "-t", "4", "--python-exit-code", "1", "-P", str(here / made["model"]), "--", "--batch", str(batch), *(("--shine", str(shine)) if made.get("eyes") else ())], check=True)
    if made.get("eyes"):
        whole = SOURCE / "eyes.json"
        kept = json.loads(whole.read_text()) if whole.exists() else {}
        kept = {name: at for name, at in kept.items() if name not in {Path(job["output"]).stem for job in jobs}}
        whole.write_text(json.dumps(kept | json.loads(shine.read_text()), indent=0, sort_keys=True) + "\n")


SOURCE.mkdir(exist_ok=True)
only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
for creature, made in K.CREATURES.items():
    if not only or creature in only:
        model(creature, made, [o for o in only if o not in K.CREATURES and o not in K.THINGS])
for name, how in K.THINGS.items():
    if not only or name in only:
        lit = name == "lantern_lit"
        build = (lambda: lantern(lit)) if name.startswith("lantern") else globals()[name]
        shoot(name.replace("_", "-"), build, how["frame"], how["light"], 8 if lit else 22, tilt=0.25)
