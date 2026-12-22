"""Renders the pigs from five sides, up to their bellies in mud and with a bell each, and the letter Pip carries.

blender -b --factory-startup --python demos/tilewind-3d/art/pigs.py          writes out/tilewind-3d/post/*.png
"""
import math
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.path += [str(HERE), str(HERE.parents[1] / "tilewind" / "art")]
import plan as T
import pip as P

P.COLORS |= dict(pig=0xF59BA6, snout=0xE9788A, mud=0x5A3A24, wet=0x7A5232, brass=0xFFC636, dark=0x3A2028, strap=0x3F74D8, paper=0xFFF7E6, flap=0xE9D9BB, seal=0xE0443A)
Move, R = P.T, P.R


def pig(nod=0.0, swing=0.0, ears=0.0):
    """Faces +Y with its middle at the origin, sunk a little. nod lifts the head, swing is the bell's, in degrees."""
    body = Move((0, -0.05, 0.36))
    P.ball("pig", 0.36, body, (0.96, 1.36, 0.94))
    P.ball("mud", 0.366, body @ Move((0, 0, -0.045)) @ R(4, "X"), (0.97, 1.36, 0.80))
    for x, y, z, r in ((0.2, 0.05, 0.64, 0.10), (-0.24, -0.2, 0.58, 0.12), (0.05, -0.34, 0.62, 0.09)):
        P.ball("wet", r, Move((x, y, z)), (1.2, 1.2, 0.5))
    for x in (-0.2, 0.2):
        for y in (-0.33, 0.28):
            P.limb("mud", (x, y, 0.22), (x * 1.1, y, 0.0), 0.10, 0.085, Move((0, 0, 0)))
    for k in range(9):
        a, b = 1.9 * math.pi * k / 9, 1.9 * math.pi * (k + 1) / 9
        at = lambda t: (0.07 * math.cos(t), -0.53 - 0.012 * t, 0.50 + 0.07 * math.sin(t))
        P.limb("snout", at(a), at(b), 0.024, 0.022, Move((0, 0, 0)))
    head = Move((0, 0.44, 0.54)) @ R(nod, "X")
    P.ball("pig", 0.27, head, (1.05, 0.95, 0.96))
    P.lathe("snout", [(0.125, 0), (0.135, 0.09), (0.118, 0.12)], head @ Move((0, 0.2, -0.04)) @ R(-90, "X") @ P.Matrix.Diagonal((1.12, 0.9, 1, 1)))
    for side in (-1, 1):
        P.ball("dark", 0.026, head @ Move((0.048 * side, 0.322, -0.035)), (0.8, 0.5, 1.3))
        P.ball("dark", 0.036, head @ Move((0.115 * side, 0.215, 0.085)), (0.8, 0.6, 1.3))
        P.ball("star", 0.011, head @ Move((0.108 * side, 0.238, 0.103)))
        P.ball("snout", 0.12, head @ Move((0.185 * side, 0.02, 0.2)) @ R(side * (38 + ears), "Y") @ R(28, "X"), (0.62, 0.32, 1.1))
    P.ball("mud", 0.07, head @ Move((0.08, 0.05, 0.235)), (1.4, 1.2, 0.5))
    collar = Move((0, 0.25, 0.45)) @ R(-62, "X")
    P.lathe("strap", [(0.268, -0.035), (0.276, 0.035)], collar)
    bell = Move((0, 0.47, 0.27)) @ R(swing, "Y")
    P.lathe("brass", [(0.03, 0), (0.065, -0.03), (0.085, -0.12), (0.125, -0.18), (0.105, -0.182)], bell)
    P.ball("dark", 0.036, bell @ Move((0, 0, -0.195)))
    P.ball("mud", 0.56, Move((0, -0.02, 0.06)), (0.95, 1.2, 0.13))
    for x, y, r in ((0.42, 0.3, 0.12), (-0.4, 0.42, 0.10), (-0.46, -0.3, 0.13), (0.3, -0.55, 0.11)):
        P.ball("wet", r, Move((x, y, 0.1)), (1.4, 1.2, 0.4))


def letter():
    flat = lambda verts, faces, material: P.solid(material, verts, faces, material, Move((0, 0, 0.3)), smooth=False)
    flat([(-0.32, 0, -0.21), (0.32, 0, -0.21), (0.32, 0, 0.21), (-0.32, 0, 0.21)], [(0, 1, 2, 3)], "paper")
    flat([(-0.32, -0.006, 0.21), (0.32, -0.006, 0.21), (0, -0.03, -0.03)], [(0, 2, 1)], "flap")
    for side in (-1, 1):
        P.limb("poncho", (0.32 * side, -0.01, 0.51), (0, -0.04, 0.265), 0.013, 0.013, Move((0, 0, 0)))
        P.limb("poncho", (0.32 * side, -0.01, 0.09), (0.32 * side, -0.01, 0.51), 0.013, 0.013, Move((0, 0, 0)))
        P.limb("poncho", (-0.32, -0.01, 0.3 + 0.21 * side), (0.32, -0.01, 0.3 + 0.21 * side), 0.013, 0.013, Move((0, 0, 0)))
    P.ball("seal", 0.066, Move((0, -0.045, 0.27)), (1, 0.4, 1))


POSES = [lambda: pig(-2, 0), lambda: pig(12, 24, -10), lambda: pig(4, -24, 12)]
P.LEVEL = dict(focal=T.FOCAL, view=466)
scene = P.setup()
camera = scene.camera
camera.data.type = "ORTHO"
scene.render.use_border = False


def shoot(name, wide, tall, foot):
    """Looks down a little, as the camera behind Pip does."""
    scene.render.resolution_x, scene.render.resolution_y = round(wide * T.PIG_PIXELS), round(tall * T.PIG_PIXELS)
    camera.data.ortho_scale = max(wide, tall)
    tilt = R(90 - 14, "X")
    camera.matrix_world = tilt @ Move((0, tall / 2 - (tall - foot / T.PIG_PIXELS), 6))
    scene.render.filepath = str(folder / f"{name}.png")
    bpy.ops.render.render(write_still=True)


def wipe():
    for obj in [o for o in scene.collection.all_objects if o.type == "MESH"]:
        bpy.data.objects.remove(obj)


folder = T.OUT / "post"
folder.mkdir(parents=True, exist_ok=True)
for n, pose in enumerate(POSES):
    wipe()
    pose()
    for view in range(5):
        for obj in [o for o in scene.collection.all_objects if o.type == "MESH"]:
            obj.matrix_world = R(-45 * view, "Z")
        shoot(f"Pig{view}x{n}", T.PIG_WIDE, T.PIG_TALL, T.PIG_FOOT)
wipe()
letter()
shoot("Letter", 0.8, 0.7, 50)
