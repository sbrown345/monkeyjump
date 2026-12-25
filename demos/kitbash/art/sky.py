"""Models the works beyond the yard's walls and photographs the whole way round them at dusk.

blender -b --factory-startup --python demos/kitbash/art/sky.py
"""
import math
import random
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import parts as P
import plan as K

rnd = random.Random(7)
# North is straight ahead of a heading of 0, and headings go clockwise.
MOON = math.radians(150)
PANES = {"window": [], "coldwindow": []}


def spot(heading, away):
    return math.sin(heading) * away, math.cos(heading) * away


def lump(heading, away, aside, wide, deep, foot, head, name):
    """A block that faces the yard, `aside` from its heading."""
    x, y = spot(heading, away)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x + math.cos(heading) * aside, y - math.sin(heading) * aside, (foot + head) / 2), rotation=(0, 0, -heading))
    o = bpy.context.object
    o.scale = (wide, deep, head - foot)
    return P.finish(o, name)


def tube(heading, away, aside, radius, foot, head, name, top=None):
    x, y = spot(heading, away)
    bpy.ops.mesh.primitive_cone_add(radius1=radius, radius2=radius if top is None else top, depth=head - foot, location=(x + math.cos(heading) * aside, y - math.sin(heading) * aside, (foot + head) / 2), vertices=24)
    return P.finish(bpy.context.object, name)


def pane(heading, away, aside, foot, name):
    x, y = spot(heading, away)
    left, right = ((x + math.cos(heading) * (aside + d), y - math.sin(heading) * (aside + d)) for d in (-0.4, 0.4))
    PANES[name].append([(*left, foot), (*right, foot), (*right, foot + 1.1), (*left, foot + 1.1)])


def glaze():
    """All the windows of one colour are one object, as Blender takes ever longer to add another."""
    for name, panes in PANES.items():
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([corner for p in panes for corner in p], [], [range(i * 4, i * 4 + 4) for i in range(len(panes))])
        o = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(o)
        P.finish(o, name)


def tower(heading, away, wide, high):
    lump(heading, away, 0, wide, wide, -5, high, "block")
    lump(heading, away, rnd.uniform(-0.2, 0.2) * wide, wide * 0.5, wide * 0.5, high, high * 1.12, "block")
    rows, columns = int(high / 2.2), int(wide / 1.6)
    for r in range(rows):
        lit = rnd.random() < 0.75
        for c in range(columns):
            if lit and rnd.random() < 0.45:
                pane(heading, away - wide / 2 - 0.05, (c + 0.5 - columns / 2) * 1.6, r * 2.2 + 0.6, rnd.choice(["window", "window", "coldwindow"]))


def chimney(heading, away, high):
    tube(heading, away, 0, 1.7, -5, high, "block", 1.1)
    for part in (0.72, 0.93):
        tube(heading, away, 0, 1.55 - 0.5 * part + 0.35, high * part, high * part + 0.8, "band")
    lump(heading, away - 2, 0, 0.8, 0.8, high + 0.1, high + 0.9, "beacon")


def crane(heading, away, high, way):
    lump(heading, away, 0, 1.1, 1.1, -5, high, "block")
    lump(heading, away, way * 6, 24, 0.8, high, high + 1.0, "block")
    lump(heading, away, -way * 5, 3, 1.4, high - 2, high, "block")
    lump(heading, away, way * 13, 0.18, 0.18, high * 0.55, high, "block")
    lump(heading, away, 0, 0.8, 0.8, high + 1, high + 4, "block")
    lump(heading, away - 1, way * 17.5, 0.7, 0.7, high + 1, high + 1.7, "beacon")


def dome(heading, away, radius):
    x, y = spot(heading, away)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=(x, y, radius * 0.2), segments=32, ring_count=20)
    bpy.ops.object.shade_smooth()
    P.finish(bpy.context.object, "block")
    tube(heading, away, 0, radius * 1.03, radius * 0.15, radius * 0.3, "band")


def moon():
    x, y = spot(MOON, 400)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=78, location=(x, y, 205), segments=64, ring_count=32)
    bpy.ops.object.shade_smooth()
    m = bpy.data.materials.new("moon")
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out, glow, spots, ramp, where = (n.new(f"ShaderNode{t}") for t in ("OutputMaterial", "Emission", "TexNoise", "ValToRGB", "TexCoord"))
    spots.inputs["Scale"].default_value, spots.inputs["Detail"].default_value = 0.022, 8
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.4, 0.6
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (0.55, 0.26, 0.24, 1), (1.0, 0.80, 0.62, 1)
    l.new(where.outputs["Object"], spots.inputs["Vector"])
    l.new(spots.outputs["Fac"], ramp.inputs["Fac"])
    l.new(ramp.outputs["Color"], glow.inputs["Color"])
    l.new(glow.outputs["Emission"], out.inputs["Surface"])
    bpy.context.object.data.materials.append(m)


def heavens(world):
    """Violet above, fire at the horizon, and long bars of cloud lit from below."""
    n, l = world.node_tree.nodes, world.node_tree.links
    where, split, ramp, mix, flat, noise, bars = (n.new(f"ShaderNode{t}") for t in ("TexCoord", "SeparateXYZ", "ValToRGB", "Mix", "Mapping", "TexNoise", "ValToRGB"))
    l.new(where.outputs["Generated"], split.inputs["Vector"])
    l.new(split.outputs["Z"], ramp.inputs["Fac"])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.0, (1.0, 0.30, 0.06, 1)
    e[1].position, e[1].color = 0.85, (0.018, 0.018, 0.075, 1)
    for at, colour in ((0.13, (0.80, 0.13, 0.08, 1)), (0.3, (0.36, 0.06, 0.13, 1)), (0.52, (0.09, 0.03, 0.14, 1))):
        ramp.color_ramp.elements.new(at).color = colour
    flat.inputs["Scale"].default_value = (2.2, 2.2, 13)
    noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = 1.5, 5
    l.new(where.outputs["Generated"], flat.inputs["Vector"])
    l.new(flat.outputs["Vector"], noise.inputs["Vector"])
    b = bars.color_ramp.elements
    b[0].position, b[0].color, b[1].position, b[1].color = 0.5, (0, 0, 0, 1), 0.68, (0.62, 0.62, 0.62, 1)
    l.new(noise.outputs["Fac"], bars.inputs["Fac"])
    mix.data_type, mix.blend_type = "RGBA", "MIX"
    l.new(bars.outputs["Color"], mix.inputs["Factor"])
    l.new(ramp.outputs["Color"], mix.inputs["A"])
    mix.inputs["B"].default_value = (0.045, 0.02, 0.065, 1)
    l.new(mix.outputs["Result"], n["Background"].inputs["Color"])
    n["Background"].inputs["Strength"].default_value = 1.0


scene, cam = P.stage()
P.quick(scene, 64)
bpy.data.objects.remove(bpy.data.objects["sun"])
for args in (("block", (0.13, 0.10, 0.17), 0.9, 0.0, 0.0, 0.0), ("band", (0.42, 0.13, 0.12), 0.8, 0.0, 0.0, 0.0), ("window", (1.0, 0.72, 0.3), 0.6, 0.0, 1.1), ("coldwindow", (0.45, 0.85, 0.95), 0.6, 0.0, 0.9), ("beacon", (1.0, 0.12, 0.08), 0.6, 0.0, 3.0)):
    P.material(*args)
heavens(scene.world)
moon()
for degrees, away, wide, high in ((12, 60, 13, 34), (28, 75, 16, 26), (47, 62, 9, 40), (78, 70, 18, 24), (101, 58, 10, 31), (128, 80, 20, 21), (171, 66, 11, 30), (186, 74, 15, 38), (214, 64, 9, 25), (243, 72, 17, 30), (268, 60, 8, 42), (291, 78, 18, 23), (322, 63, 12, 33), (344, 74, 14, 22)):
    tower(math.radians(degrees), away, wide, high)
for degrees, away, high in ((64, 52, 36), (69, 55, 31), (118, 50, 28), (204, 52, 40), (256, 54, 27), (306, 50, 38), (311, 53, 33)):
    chimney(math.radians(degrees), away, high)
for degrees, away, high, way in ((37, 44, 27, 1), (142, 46, 24, -1), (228, 45, 30, 1), (333, 42, 26, -1)):
    crane(math.radians(degrees), away, high, way)
for degrees, away, radius in ((90, 48, 9), (160, 60, 11), (280, 47, 8)):
    dome(math.radians(degrees), away, radius)
for i in range(72):
    lump(math.radians(i * 5 + rnd.uniform(-1, 1)), 90, 0, 9, 3, -5, rnd.uniform(3, 9), "block")
glaze()

cam.data.type = "PANO"
cam.data.panorama_type = "CENTRAL_CYLINDRICAL"
cam.data.central_cylindrical_range_u_min, cam.data.central_cylindrical_range_u_max = -math.pi, math.pi
cam.data.central_cylindrical_range_v_min, cam.data.central_cylindrical_range_v_max = 0.0, 1.0
cam.data.central_cylindrical_radius = 1.0
cam.location = (0, 0, 0)
cam.rotation_euler = (math.radians(90), 0, 0)
r = scene.render
r.film_transparent = False
r.resolution_x, r.resolution_y, r.resolution_percentage = K.SKY[0] * 3, K.SKY[1] * 3, 100
r.filepath = str(P.RAW / "sky.png")
bpy.ops.render.render(write_still=True)
