"""Photographs which way each part's surfaces lean, for the light of shots: red where light along the wall from its left end falls, green for its right one.

blender -b --factory-startup --python demos/kitbash/art/relief.py -- [part ...]
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import parts as P
import plan as K

# How far the light comes out from the wall and down it, against 1 along it.
OUT_FROM_WALL = 0.45
DOWN = 0.25
# Edges this many times rounder than in the part itself, or a brick's would be under a pixel of the watch's picture.
ROUNDER = 3.5
# How fine the plaster's grain is, and how deep. Runes are cut in flat dark blocks, which need broad chips to catch any light.
GRAIN = {"rune": (4.5, 0.12)}
PLAIN_GRAIN = (11, 0.03)


def plaster(m, fine, deep):
    """A white, slightly rough surface in place of a part's own."""
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out, white, bump, noise, where = (n.new(f"ShaderNode{t}") for t in ("OutputMaterial", "BsdfDiffuse", "Bump", "TexNoise", "TexCoord"))
    white.inputs["Color"].default_value = (1, 1, 1, 1)
    noise.inputs["Scale"].default_value = fine
    bump.inputs["Strength"].default_value = 0.6
    bump.inputs["Distance"].default_value = deep
    l.new(where.outputs["Object"], noise.inputs["Vector"])
    l.new(noise.outputs["Fac"], bump.inputs["Height"])
    l.new(bump.outputs["Normal"], white.inputs["Normal"])
    l.new(white.outputs["BSDF"], out.inputs["Surface"])


def light(scene, name, colour, along):
    sun = bpy.data.lights.new(name, "SUN")
    sun.energy, sun.angle, sun.color = math.pi, 0.1, colour
    o = bpy.data.objects.new(name, sun)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((along, OUT_FROM_WALL, -DOWN)).to_track_quat("-Z", "Y")
    scene.collection.objects.link(o)


for part in (sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []) or K.NAMES:
    scene, cam = P.stage()
    P.quick(scene, 12)
    scene.cycles.max_bounces = 0
    bpy.data.objects.remove(bpy.data.objects["sun"])
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0
    getattr(P, part)()
    for m in P.MATERIALS.values():
        plaster(m, *GRAIN.get(part, PLAIN_GRAIN))
    for bevel in (m for o in scene.objects for m in o.modifiers if m.type == "BEVEL"):
        bevel.width *= ROUNDER
        bevel.segments = 3
    light(scene, "from left", (1, 0, 0), 1)
    light(scene, "from right", (0, 1, 0), -1)
    for i in range(0, len(K.SLANTS), K.LIT_EVERY):
        P.photograph(scene, cam, K.SLANTS[i], part, P.RAW / f"relief-{part}-{i:02d}.png")
