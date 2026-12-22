"""Renders Pip from five sides, as the camera behind sees them. The other three are the watch's, mirrored.

blender -b --factory-startup --python demos/tilewind-3d/art/hero.py          writes out/tilewind-3d/hero/*.png
"""
import math
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.path += [str(HERE), str(HERE.parents[1] / "tilewind" / "art")]
import plan as T
import pip as P

SIDE = T.PIP_CELL
WHOLE = 466


def flying(beat):
    tilt = P.T((0, 0, 0.62)) @ P.R(-58, "X") @ P.T((0, 0, -0.62))
    return lambda: P.pip(stride=0.18, spread=1.0, arms=beat, body=tilt, sway=-6, flutter=beat * 3, sprout=10 * beat)


POSES = [
    *[lambda s=math.sin(2 * math.pi * k / T.PIP_STEPS), c=math.cos(4 * math.pi * k / T.PIP_STEPS), f=k * 8 / T.PIP_STEPS: P.pip(stride=s * 1.05, bob=0.045 - 0.045 * c, sway=-9, flutter=f * 0.8, sprout=-7 * c) for k in range(T.PIP_STEPS)],
    lambda: P.pip(),
    lambda: P.pip(stride=0.55, lift=1, arms=0.9, spread=0.85, sway=-5, sprout=-16),
    flying(0.9),
    flying(-0.7),
]

P.LEVEL = dict(focal=T.FOCAL, view=WHOLE)
scene = P.setup()
camera = scene.camera
camera.matrix_world = P.T((0, -T.AHEAD, T.EYE)) @ P.R(90, "X")
foot = WHOLE / 2 + T.FOCAL * T.EYE / T.AHEAD
top, left = round(foot) - T.PIP_FOOT, (WHOLE - SIDE) // 2
# The picture's own middle is moved down, so the camera can look level and still see Pip's feet.
camera.data.shift_y = -(top + SIDE / 2 - WHOLE / 2) / WHOLE
scene.render.border_min_x, scene.render.border_max_x = left / WHOLE, (left + SIDE) / WHOLE
scene.render.border_min_y, scene.render.border_max_y = (WHOLE - SIDE) / 2 / WHOLE, (WHOLE + SIDE) / 2 / WHOLE
folder = T.OUT / "hero"
folder.mkdir(parents=True, exist_ok=True)
for old in folder.glob("*.png"):
    old.unlink()
for n, pose in enumerate(POSES):
    for obj in [o for o in scene.collection.all_objects if o.type == "MESH"]:
        bpy.data.objects.remove(obj)
    pose()
    meshes = [o for o in scene.collection.all_objects if o.type == "MESH"]
    for view in range(5):
        for obj in meshes:
            obj.matrix_world = P.R(-45 * view, "Z")
        scene.render.filepath = str(folder / f"{view}-{n:02d}.png")
        bpy.ops.render.render(write_still=True)
for obj in [o for o in scene.collection.all_objects if o.type == "MESH"]:
    bpy.data.objects.remove(obj)
camera.data.shift_y = 0
camera.matrix_world = P.T((0, -T.AHEAD, 0.45)) @ P.R(90, "X")
for k in range(6):
    for obj in [o for o in scene.collection.all_objects if o.type == "MESH"]:
        bpy.data.objects.remove(obj)
    P.star(180 * k / 6)
    scene.render.filepath = str(folder / f"star-{k}.png")
    bpy.ops.render.render(write_still=True)
