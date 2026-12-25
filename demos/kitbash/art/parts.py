"""Models the kit and photographs every part at every slant.

blender -b --factory-startup --python demos/kitbash/art/parts.py -- [part ...]
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plan as K

RAW = K.OUT / "raw"
OVER = 4
MATERIALS = {}


def material(name, colour, rough=0.6, metal=0.0, glow=0.0, noise=0.25):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    colour = tuple(c ** 2.2 for c in colour) + (1,)
    b.inputs["Base Color"].default_value = colour
    if glow:
        b.inputs["Emission Color"].default_value = colour
        b.inputs["Emission Strength"].default_value = glow
    elif noise:
        t, r, mix = n.new("ShaderNodeTexNoise"), n.new("ShaderNodeMapRange"), n.new("ShaderNodeMix")
        c = n.new("ShaderNodeTexCoord")
        t.inputs["Scale"].default_value = 14
        t.inputs["Detail"].default_value = 6
        r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = 0.35, 0.7
        r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = 1 - noise, 1 + noise * 0.4
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs["Factor"].default_value = 1
        l.new(c.outputs["Object"], t.inputs["Vector"])
        l.new(t.outputs["Fac"], r.inputs["Value"])
        mix.inputs["A"].default_value = colour
        l.new(r.outputs["Result"], mix.inputs["B"])
        l.new(mix.outputs["Result"], b.inputs["Base Color"])
    MATERIALS[name] = m


def finish(obj, name, bevel=0.0):
    obj.data.materials.append(MATERIALS[name])
    if bevel:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width, mod.segments = bevel, 2
    return obj


def box(x0, x1, z0, z1, near, far, name, bevel=0.006):
    """A block between two depths behind the wall's plane."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (near + far) / 2, (z0 + z1) / 2))
    o = bpy.context.object
    o.scale = (x1 - x0, far - near, z1 - z0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, name, bevel)


def rod(x, z0, z1, radius, depth, name):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=z1 - z0, location=(x, depth, (z0 + z1) / 2), vertices=32)
    bpy.ops.object.shade_smooth()
    return finish(bpy.context.object, name)


def stud(x, z, name, r=0.014, depth=0.0):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, depth + r * 0.6, z), segments=12, ring_count=8)
    bpy.ops.object.shade_smooth()
    return finish(bpy.context.object, name)


def frame(x0, x1, z0, z1, thick, name, near=0.0, far=0.09):
    box(x0, x0 + thick, z0, z1, near, far, name)
    box(x1 - thick, x1, z0, z1, near, far, name)
    box(x0 + thick, x1 - thick, z0, z0 + thick, near, far, name)
    box(x0 + thick, x1 - thick, z1 - thick, z1, near, far, name)


def slats(x0, x1, z0, z1, many, name):
    step = (z1 - z0) / many
    for i in range(many):
        o = box(x0, x1, z0 + i * step + step * 0.2, z0 + i * step + step * 0.75, 0.035, 0.05, name, 0)
        o.rotation_euler.x = math.radians(-38)


def panel():
    box(0, 1, 0, 1.5, 0.085, 0.1, "umber", 0)
    box(0, 1, 0, 0.1, 0.0, 0.09, "rust")
    box(0, 1, 1.42, 1.5, 0.0, 0.09, "rust")
    box(0, 1, 0.7, 0.8, 0.0, 0.09, "rust")
    box(0, 1, 0.735, 0.765, -0.0, 0.01, "umber", 0)
    for x0, x1 in ((0, 0.5), (0.5, 1)):
        frame(x0, x1, 0.8, 1.42, 0.045, "orange", 0.008)
        frame(x0, x1, 0.1, 0.7, 0.045, "orange", 0.008)
        box(x0 + 0.045, x1 - 0.045, 0.845, 1.375, 0.05, 0.09, "umber", 0)
        slats(x0 + 0.06, x1 - 0.06, 0.95, 1.35, 6, "orange")
        box(x0 + 0.045, x1 - 0.045, 0.145, 0.655, 0.045, 0.09, "umber", 0)
        box(x0 + 0.1, x1 - 0.1, 0.2, 0.6, 0.012, 0.06, "orange", 0.02)
        for x in (x0 + 0.022, x1 - 0.022):
            for z in (0.13, 0.67, 0.83, 1.39):
                stud(x, z, "brass", depth=0.0)


def ribs():
    box(0, 1, 0, 1.5, 0.12, 0.13, "steel", 0)
    for i in range(5):
        rod(0.1 + i * 0.2, 0, 1.5, 0.095, 0.1, "steel")
    for z in (0.0, 0.7, 1.4):
        box(0, 1, z, z + 0.1, 0.0, 0.1, "dark")
        for i in range(5):
            stud(0.1 + i * 0.2, z + 0.05, "steel")


def monitor():
    box(0, 1, 0, 1.5, 0.09, 0.1, "dark", 0)
    frame(0, 1, 0, 1.5, 0.05, "grey")
    box(0.05, 0.95, 0.5, 0.58, 0, 0.09, "grey")
    box(0.475, 0.525, 0.58, 1.45, 0, 0.09, "grey")
    for x0, seed in ((0.05, 0), (0.525, 3)):
        box(x0, x0 + 0.425, 0.58, 1.45, 0.05, 0.09, "screen", 0)
        for i in range(5):
            tall = (0.12, 0.2, 0.3, 0.17, 0.25, 0.1, 0.33, 0.22)[i + seed]
            box(x0 + 0.05 + i * 0.07, x0 + 0.1 + i * 0.07, 0.64, 0.64 + tall, 0.045, 0.05, "cyan", 0)
        last = None
        for i in range(8):
            z = 1.17 + 0.13 * math.sin(i * 1.1 + seed)
            box(x0 + 0.04 + i * 0.045, x0 + 0.085 + i * 0.045, z - 0.02, z + 0.02, 0.045, 0.05, "cyan", 0)
        for i in range(6):
            box(x0 + 0.04, x0 + 0.385, 0.62 + i * 0.16, 0.625 + i * 0.16, 0.047, 0.05, "line", 0)
    box(0.05, 0.95, 0.05, 0.5, 0.03, 0.09, "grey")
    for i in range(8):
        name = ("green", "red", "green", "amber", "cyan", "green", "amber", "red")[i]
        box(0.11 + i * 0.1, 0.17 + i * 0.1, 0.33, 0.43, 0.012, 0.04, name, 0.004)
        box(0.11 + i * 0.1, 0.17 + i * 0.1, 0.12, 0.26, 0.015, 0.04, "dark", 0.004)


def vent():
    box(0, 1, 0, 1.5, 0.09, 0.1, "dark", 0)
    frame(0, 1, 0, 1.5, 0.08, "moss")
    box(0.08, 0.92, 0.62, 0.74, 0, 0.09, "moss")
    slats(0.12, 0.88, 0.12, 0.6, 8, "steel")
    box(0.08, 0.92, 0.74, 1.42, 0.05, 0.09, "umber", 0)
    for x in (0.2, 0.36, 0.64, 0.8):
        rod(x, 0.74, 1.42, 0.05, 0.055, "steel")
        box(x - 0.06, x + 0.06, 1.0, 1.05, 0, 0.08, "rust")
    box(0.44, 0.56, 0.86, 1.3, 0.01, 0.07, "red", 0.02)
    for x in (0.04, 0.96):
        for z in (0.05, 0.68, 1.45):
            stud(x, z, "steel")


def door():
    box(0, 1, 0, 1.5, 0.07, 0.1, "dark", 0)
    frame(0, 1, 0, 1.5, 0.06, "steel")
    box(0.06, 0.94, 0.62, 0.92, 0.02, 0.08, "steel")
    box(0.3, 0.7, 0.73, 0.81, 0.005, 0.05, "green", 0.01)
    for z0, z1 in ((0.98, 1.4), (0.3, 0.56)):
        box(0.12, 0.88, z0, z1, 0.03, 0.08, "moss", 0.02)
        for x in (0.17, 0.83):
            stud(x, z0 + 0.05, "steel", depth=0.02)
            stud(x, z1 - 0.05, "steel", depth=0.02)
    for i in range(9):
        o = box(0.06 + i * 0.11 - 0.028, 0.06 + i * 0.11 + 0.028, 0.03, 0.28, 0.04, 0.05, "amberpaint" if i % 2 == 0 else "dark", 0)
        o.rotation_euler.y = math.radians(28)
    box(0, 1, 0, 0.06, 0.0, 0.06, "steel")
    box(0, 1, 0.24, 0.3, 0.0, 0.06, "steel")


def crate():
    h = K.EYE
    box(0, 1, 0, h, 0.06, 0.09, "sand", 0)
    frame(0, 1, 0, h, 0.08, "moss")
    o = box(-0.02, 1.02, h / 2 - 0.035, h / 2 + 0.035, 0.02, 0.06, "moss", 0.004)
    o.rotation_euler.y = math.atan2(h - 0.16, 0.84)
    for x in (0.04, 0.96):
        for z in (0.04, h - 0.04):
            stud(x, z, "brass", 0.02)
    box(0.6, 0.84, 0.36, 0.5, 0.045, 0.06, "amberpaint", 0)


def brick():
    box(0, 1, 0, 1.5, 0.05, 0.1, "dark", 0)
    for row in range(10):
        for i in range(-1, 4):
            x0, x1 = i / 3 + (row % 2) / 6, (i + 1) / 3 + (row % 2) / 6
            x0, x1 = max(0, x0), min(1, x1)
            if x1 - x0 > 0.02:
                deep = (0.0, 0.012, 0.004, 0.018)[(row * 5 + i * 3) % 4]
                box(x0 + (0.008 if x0 > 0 else 0), x1 - (0.008 if x1 < 1 else 0), row * 0.15 + 0.008, row * 0.15 + 0.142, deep, 0.08, ("slate", "slate", "mossy")[(row * 2 + i) % 3], 0.012)


def tank():
    box(0, 1, 0, 1.5, 0.14, 0.15, "dark", 0)
    frame(0, 1, 0, 1.5, 0.07, "slate", 0, 0.14)
    box(0.07, 0.93, 0.07, 0.3, 0.0, 0.14, "steel")
    box(0.07, 0.93, 1.25, 1.43, 0.0, 0.14, "steel")
    for x in (0.285, 0.715):
        rod(x, 0.3, 1.25, 0.17, 0.12, "goo")
        for i in range(6):
            stud(x - 0.09 + (i * 37 % 19) / 100, 0.38 + i * 0.13, "froth", 0.022 + (i % 3) * 0.008, -0.045)
        for z in (0.3, 0.77, 1.2):
            rod(x, z, z + 0.05, 0.185, 0.12, "steel")
    for i in range(5):
        box(0.15 + i * 0.16, 0.21 + i * 0.16, 0.15, 0.21, -0.0, 0.05, "amberpaint" if i % 2 else "dark", 0.004)


def rune():
    box(0, 1, 0, 1.5, 0.06, 0.1, "lava", 0)
    for x0, x1, z0, z1 in ((0, 0.3, 0, 0.42), (0.3, 1, 0, 0.3), (0, 0.22, 0.42, 1.1), (0.78, 1, 0.3, 1.02), (0, 0.55, 1.1, 1.5), (0.55, 1, 1.02, 1.5),
                           (0.22, 0.78, 0.42, 1.02)):
        box(x0 + (0.012 if x0 > 0 else 0), x1 - (0.012 if x1 < 1 else 0), z0 + (0.012 if z0 > 0 else 0), z1 - (0.012 if z1 < 1.5 else 0), 0.0, 0.05, "obsidian", 0.014)
    box(0.3, 0.7, 0.36, 0.42, 0.012, 0.05, "obsidian", 0.01)
    box(0.24, 0.55, 1.03, 1.09, 0.012, 0.05, "obsidian", 0.01)
    for x0, x1, z0, z1 in ((0.47, 0.53, 0.52, 0.94), (0.33, 0.67, 0.84, 0.89), (0.33, 0.38, 0.66, 0.89), (0.62, 0.67, 0.66, 0.89), (0.4, 0.6, 0.55, 0.6)):
        box(x0, x1, z0, z1, -0.004, 0.02, "ember", 0.004)


def squeezed(wide=2):
    """Fits what was modelled so many squares wide into one, for a part whose picture covers as many."""
    half = Matrix.Diagonal((1 / wide, 1, 1, 1))
    bpy.context.view_layer.update()
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        o.data.transform(half @ o.matrix_world)
        o.matrix_world = Matrix.Identity(4)


def moved(east, up):
    """Moves what was modelled so far."""
    bpy.context.view_layer.update()
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        o.matrix_world = Matrix.Translation((east, 0, up)) @ o.matrix_world


def bulwark():
    h = K.height("bulwark")
    box(0, 2, 0, h, 0.13, 0.14, "dark", 0)
    box(0, 2, 0, 0.22, 0.0, 0.13, "slate", 0.02)
    for x0 in (0, 1):
        box(x0 + 0.1, x0 + 0.9, 0.24, 1.0, 0.03, 0.13, "concrete", 0.03)
        box(x0 + 0.1, x0 + 0.9, 1.03, 1.78, 0.03, 0.13, "concrete", 0.03)
        box(x0 + 0.2, x0 + 0.8, 0.36, 0.88, 0.055, 0.12, "slate", 0.0)
        for i in range(4):
            box(x0 + 0.24 + i * 0.14, x0 + 0.32 + i * 0.14, 0.42, 0.82, 0.025, 0.1, "concrete", 0.012)
        box(x0 + 0.3, x0 + 0.7, 1.55, 1.68, 0.005, 0.06, "dark", 0.01)
        box(x0 + 0.34, x0 + 0.66, 1.585, 1.645, -0.002, 0.02, "amber", 0)
        for z in (1.12, 1.46):
            for x in (0.18, 0.82):
                stud(x0 + x, z, "steel", 0.024, 0.02)
        box(x0 + 0.16, x0 + 0.84, 1.24, 1.34, 0.012, 0.06, "slate", 0.01)
    for x0, x1 in ((0, 0.07), (0.93, 1.07), (1.93, 2)):
        box(x0, x1, 0, 1.95, 0.0, 0.13, "iron", 0.012)
        for z in (0.4, 0.9, 1.4):
            stud((x0 + x1) / 2, z, "steel", 0.02)
    box(0, 2, 1.8, 1.97, -0.0, 0.13, "iron", 0.02)
    for i in range(20):
        box(0.01 + i * 0.1, 0.09 + i * 0.1, 1.99, 2.12, 0.05, 0.12, "slate" if i % 5 else "iron", 0)
    box(0, 2, 2.12, h, 0.0, 0.13, "iron", 0.02)
    squeezed()


def ledge():
    box(0, 2, 0, 1, 0.12, 0.13, "dark", 0)
    box(0, 2, 0.84, 1, 0.0, 0.12, "iron", 0.015)
    box(0, 2, 0, 0.14, 0.0, 0.12, "iron", 0.015)
    for i in range(16):
        o = box(0.03 + i * 0.13, 0.09 + i * 0.13, 0.87, 0.97, -0.004, 0.01, "amberpaint", 0)
        o.rotation_euler.y = math.radians(30)
    for x0 in (0, 0.5, 1, 1.5):
        box(x0 + 0.05, x0 + 0.45, 0.17, 0.81, 0.035, 0.12, "concrete", 0.03)
        box(x0 + 0.13, x0 + 0.37, 0.28, 0.42, 0.06, 0.1, "dark", 0)
        for z in (0.31, 0.38):
            box(x0 + 0.13, x0 + 0.37, z - 0.015, z + 0.015, 0.025, 0.08, "steel", 0)
        box(x0 + 0.12, x0 + 0.38, 0.55, 0.7, 0.018, 0.06, "slate", 0.012)
    for x in (0.0, 0.5, 1.0, 1.5, 2.0):
        box(max(0, x - 0.04), min(2, x + 0.04), 0.14, 0.84, 0.005, 0.12, "iron", 0.01)
    squeezed()


def container():
    box(0, 2, 0, 1, 0.09, 0.1, "cargo", 0)
    for i in range(12):
        box(0.13 + i * 0.147, 0.21 + i * 0.147, 0.1, 0.9, 0.03, 0.1, "cargo", 0.018)
    for z0, z1 in ((0, 0.11), (0.89, 1)):
        box(0, 2, z0, z1, 0.0, 0.1, "cargodark", 0.015)
    for x0 in (0, 1.9):
        box(x0, x0 + 0.1, 0, 1, -0.0, 0.1, "cargodark", 0.012)
        for z0 in (0, 0.9):
            box(x0, x0 + 0.1, z0, z0 + 0.1, -0.012, 0.05, "steel", 0.012)
    box(0.62, 1.38, 0.38, 0.68, 0.022, 0.08, "sand", 0.006)
    for x0, z0, x1, z1 in ((0.68, 0.44, 0.74, 0.62), (0.8, 0.44, 0.86, 0.62), (0.8, 0.56, 0.98, 0.62), (0.92, 0.44, 0.98, 0.62), (1.04, 0.44, 1.1, 0.62), (1.1, 0.44, 1.3, 0.5)):
        box(x0, x1, z0, z1, 0.014, 0.05, "cargodark", 0)
    squeezed()


def girder():
    box(0, 1, 0.8, 1, 0.0, 0.1, "iron", 0.012)
    box(0, 1, 0.87, 0.93, -0.006, 0.05, "amberpaint", 0.004)
    box(0, 1, 0.3, 0.38, 0.02, 0.09, "iron", 0.01)
    for x0, x1 in ((0, 0.06), (0.47, 0.53), (0.94, 1)):
        box(x0, x1, 0.0, 0.8, 0.01, 0.09, "steel", 0.01)
    for x, way in ((0.265, 1), (0.735, -1)):
        o = box(x - 0.03, x + 0.03, 0.3, 0.86, 0.03, 0.08, "steel", 0.008)
        o.rotation_euler.y = way * math.radians(42)
    for x in (0.03, 0.5, 0.97):
        for z in (0.34, 0.83):
            stud(x, z, "brass", 0.022, -0.004)


def lintel():
    h = K.height("lintel")
    box(0, 1, 0, h, 0.08, 0.1, "dark", 0)
    box(0, 1, 0, 0.13, 0.0, 0.09, "iron", 0.015)
    for i in range(8):
        o = box(0.03 + i * 0.13, 0.09 + i * 0.13, 0.02, 0.11, -0.004, 0.02, "amberpaint", 0)
        o.rotation_euler.y = math.radians(30)
    box(0.04, 0.96, 0.17, 0.52, 0.03, 0.09, "concrete", 0.02)
    for x in (0.2, 0.8):
        box(x - 0.09, x + 0.09, 0.25, 0.43, 0.012, 0.06, "dark", 0.012)
        box(x - 0.06, x + 0.06, 0.28, 0.4, 0.004, 0.03, "red", 0.004)
    box(0.36, 0.64, 0.24, 0.44, 0.015, 0.06, "slate", 0.01)
    box(0, 1, 0.56, h, 0.0, 0.09, "iron", 0.015)


def crack():
    box(0, 1, 0, 1.5, 0.1, 0.11, "lava", 0)
    split = [(0.52, 1.5), (0.44, 1.24), (0.58, 1.02), (0.47, 0.8), (0.60, 0.56), (0.50, 0.32), (0.56, 0.0)]
    rows = [1.5, 1.24, 1.02, 0.8, 0.56, 0.32, 0.0]
    for i in range(6):
        x = (split[i][0] + split[i + 1][0]) / 2
        gap = (0.012, 0.03, 0.05, 0.045, 0.028, 0.014)[i]
        z0, z1 = rows[i + 1], rows[i]
        for x0, x1, turn, name in ((0, x - gap, 1, "slate"), (x + gap, 1, -1, "concrete" if i % 2 else "slate")):
            cut = (x0 + x1) / 2 + (0.09 if i % 2 else -0.07)
            for a, b, deep in ((x0, cut, 0.0 + 0.01 * (i % 2)), (cut, x1, 0.02)):
                o = box(a + (0.008 if a > 0 else 0), b - (0.008 if b < 1 else 0), z0 + (0.008 if z0 > 0 else 0), z1 - (0.008 if z1 < 1.5 else 0), deep, 0.09, name, 0.014)
                if a > 0 and b < 1:
                    o.rotation_euler.y = math.radians(turn * (3 if i % 2 else -4))


def stage():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    for args in (
        ("orange", (0.80, 0.45, 0.17), 0.55, 0.2), ("rust", (0.52, 0.25, 0.12), 0.6, 0.2), ("umber", (0.30, 0.17, 0.10), 0.8),
        ("brass", (0.95, 0.72, 0.35), 0.35, 0.6), ("steel", (0.72, 0.74, 0.78), 0.4, 0.35), ("dark", (0.20, 0.21, 0.24), 0.7),
        ("grey", (0.50, 0.51, 0.54), 0.6), ("moss", (0.36, 0.43, 0.30), 0.6), ("sand", (0.60, 0.50, 0.33), 0.8),
        ("amberpaint", (0.92, 0.70, 0.12), 0.6), ("slate", (0.40, 0.45, 0.47), 0.8), ("mossy", (0.33, 0.44, 0.33), 0.85), ("obsidian", (0.30, 0.22, 0.25), 0.45, 0.2),
        ("concrete", (0.56, 0.55, 0.50), 0.9, 0.0, 0.0, 0.35), ("iron", (0.27, 0.29, 0.34), 0.5, 0.3), ("cargo", (0.70, 0.25, 0.15), 0.6, 0.1, 0.0, 0.4), ("cargodark", (0.40, 0.14, 0.10), 0.6, 0.1),
        ("hide", (0.62, 0.30, 0.34), 0.6), ("horn", (0.88, 0.80, 0.62), 0.5), ("white", (0.92, 0.92, 0.90), 0.6), ("scarlet", (0.85, 0.10, 0.10), 0.4),
    ):
        material(*args)
    for name, colour, glow in (("screen", (0.06, 0.13, 0.55), 1.0), ("line", (0.12, 0.25, 0.75), 1.0), ("cyan", (0.35, 0.9, 1.0), 1.0),
                               ("green", (0.3, 1.0, 0.35), 1.2), ("red", (1.0, 0.18, 0.12), 1.2), ("amber", (1.0, 0.68, 0.15), 1.2),
                               ("goo", (0.20, 0.72, 0.16), 0.75), ("froth", (0.62, 1.0, 0.40), 1.0), ("lava", (1.0, 0.30, 0.05), 1.1), ("ember", (1.0, 0.45, 0.12), 1.3),
                               ("violet", (0.95, 0.30, 1.0), 1.3), ("whitehot", (1.0, 0.92, 1.0), 2.0)):
        material(name, colour, glow=glow)
    scene = bpy.context.scene
    world = bpy.data.worlds.new("w")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.8, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.55
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy, sun.angle, sun.color = 3.2, 0.25, (1, 0.94, 0.85)
    o = bpy.data.objects.new("sun", sun)
    o.rotation_euler = (math.radians(48), math.radians(12), 0)
    scene.collection.objects.link(o)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    return scene, cam


def by_lantern(scene):
    """Light from low on the right, where the player holds the lantern, so that the stone's relief shows."""
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.22
    sun = bpy.data.objects["sun"]
    sun.data.color, sun.data.energy = (1, 1, 1), 3.6
    sun.rotation_euler = Vector((-0.75, 1, 0.28)).to_track_quat("-Z", "Y").to_euler()


def quick(scene, samples=48):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    scene.cycles.device = "GPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.use_persistent_data = True
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"


def photograph(scene, cam, slant, part, path):
    """Frames the wall so that its left edge is `slant` times nearer than its right one, and fills the picture with it."""
    ratio = max(slant, 1 / slant)
    depth = 2.0
    turn = 2 * depth * (ratio - 1) / (ratio + 1)
    if turn > 0.96:
        turn = 0.96
        depth = turn / 2 * (ratio + 1) / (ratio - 1)
    if slant < 1:
        turn = -turn
    across = math.sqrt(1 - turn * turn)
    ahead, right = Vector((turn, across, 0)), Vector((across, -turn, 0))
    cam.matrix_world = Matrix.Translation(Vector((0.5, 0, K.EYE)) - ahead * depth) @ Matrix((right, (0, 0, 1), -ahead)).transposed().to_4x4()
    near, far = depth - turn / 2, depth + turn / 2
    left, end = -across / 2 / near, across / 2 / far
    top, foot = (K.height(part) - K.EYE), K.EYE
    wide, high = end - left, (top + foot) / min(near, far)
    lens = cam.data
    lens.sensor_fit, lens.sensor_width, lens.lens = "HORIZONTAL", 1, 1 / wide
    lens.clip_start = 0.01
    lens.shift_x = (left + end) / 2 / wide
    lens.shift_y = (top - foot) / 2 / min(near, far) / wide
    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = K.WIDE * OVER, K.tall(part) * OVER, 100
    aspect = high * r.resolution_x / (r.resolution_y * wide)
    r.pixel_aspect_x, r.pixel_aspect_y = max(1, 1 / aspect), max(1, aspect)
    r.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def model(part):
    if part in K.CELLAR:
        import cellar
        cellar.materials()
        getattr(cellar, part)()
    elif part in K.HALL:
        import hall
        # Run by itself, this file isn't the module that the hall's parts get theirs from.
        hall.P.MATERIALS.update(MATERIALS)
        hall.materials()
        getattr(hall, part)()
    else:
        globals()[part]()


if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    names = sys.argv[sys.argv.index("--") + 1:] or K.NAMES
    for part in names:
        scene, cam = stage()
        quick(scene)
        if part in K.CELLAR:
            by_lantern(scene)
        model(part)
        for i, slant in enumerate(K.SLANTS):
            photograph(scene, cam, slant, part, RAW / f"{part}-{i:02d}.png")
