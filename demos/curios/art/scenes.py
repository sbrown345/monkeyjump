"""Models every scene of MJ Curios and photographs it for bake.py.

blender -b --factory-startup --python-exit-code 1 --python demos/curios/art/scenes.py -- [scene ...]
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from distances import HALF, HALL_CUTS, HALL_FROM, HALL_SIDES, RINGS

RAW = Path(__file__).resolve().parents[3] / "out/curios/raw"
MATERIALS = {}


def fresh(samples=48, world=(0.0, 0.0, 0.0), strength=1.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATERIALS.clear()
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    s.cycles.device = "GPU"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 4
    s.render.film_transparent = True
    s.render.resolution_percentage = 100
    s.render.use_persistent_data = True
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Punchy"
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (*world, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = strength
    s.world = w
    s.camera = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    s.collection.objects.link(s.camera)
    random.seed(5)


def mat(name, colour, rough=0.7, metal=0.0, glow=0.0, noise=0.35, scale=6):
    if name in MATERIALS:
        return MATERIALS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    c = tuple(v ** 2.2 for v in colour) + (1,)
    b.inputs["Base Color"].default_value = c
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if glow:
        b.inputs["Emission Color"].default_value = c
        b.inputs["Emission Strength"].default_value = glow
    elif noise:
        g, t, r, mix = n.new("ShaderNodeNewGeometry"), n.new("ShaderNodeTexNoise"), n.new("ShaderNodeMapRange"), n.new("ShaderNodeMix")
        t.inputs["Scale"].default_value, t.inputs["Detail"].default_value = scale, 6
        r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = 0.35, 0.65
        r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = 1 - noise, 1 + noise * 0.4
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs["Factor"].default_value = 1
        mix.inputs["A"].default_value = c
        l.new(g.outputs["Position"], t.inputs["Vector"])
        l.new(t.outputs["Fac"], r.inputs["Value"])
        l.new(r.outputs["Result"], mix.inputs["B"])
        l.new(mix.outputs["Result"], b.inputs["Base Color"])
    MATERIALS[name] = m
    return m


def done(m, bevel=0.0, smooth=False):
    o = bpy.context.object
    o.data.materials.append(m)
    if smooth:
        bpy.ops.object.shade_smooth()
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = bevel, 2
    return o


def box(at, size, m, bevel=0.01, turn=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=(0, 0, turn))
    bpy.context.object.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return done(m, bevel)


def rod(at, r, tall, m, top=None, sides=32, smooth=True, turn=0.0):
    bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r if top is None else top, depth=tall, location=at, vertices=sides, rotation=(0, 0, turn))
    return done(m, 0 if smooth else 0.008, smooth)


def ball(at, r, m, squash=1.0):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=at, segments=32, ring_count=20)
    bpy.context.object.scale.z = squash
    return done(m, smooth=True)


def lamp(at, power, colour=(1, 1, 1), size=0.1, kind="POINT", aim=None):
    d = bpy.data.lights.new("l", kind)
    d.energy, d.color = power, colour
    if kind == "AREA":
        d.size = size
    elif kind == "SUN":
        d.angle = size
    else:
        d.shadow_soft_size = size
    o = bpy.data.objects.new("l", d)
    bpy.context.scene.collection.objects.link(o)
    o.location = at
    if aim is not None:
        o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return o


def look(at, aim, fov=None, ortho=None, clip=(0.02, 200)):
    c = bpy.context.scene.camera
    c.location = at
    c.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    c.data.clip_start, c.data.clip_end = clip
    c.data.sensor_fit = "HORIZONTAL"
    if ortho:
        c.data.type, c.data.ortho_scale = "ORTHO", ortho
    else:
        c.data.type, c.data.angle = "PERSP", math.radians(fov)


def shoot(name, wide, high=None):
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = wide, high or wide
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.render.filepath = str(RAW / f"{name}.png")
    bpy.ops.render.render(write_still=True)


def depth(name, wide, axis, low, high_, high=None):
    """A second picture whose brightness is how far each point lies along an axis, for the bands in a palette."""
    s, layer = bpy.context.scene, bpy.context.view_layer
    m = bpy.data.materials.new("depth")
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    g, dot, r, e = n.new("ShaderNodeNewGeometry"), n.new("ShaderNodeVectorMath"), n.new("ShaderNodeMapRange"), n.new("ShaderNodeEmission")
    dot.operation = "DOT_PRODUCT"
    dot.inputs[1].default_value = axis
    r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = low, high_
    l.new(g.outputs["Position"], dot.inputs[0])
    l.new(dot.outputs["Value"], r.inputs["Value"])
    l.new(r.outputs["Result"], e.inputs["Color"])
    l.new(e.outputs["Emission"], n["Material Output"].inputs["Surface"])
    keep = s.cycles.samples, s.cycles.use_denoising, s.view_settings.view_transform, s.view_settings.look
    layer.material_override = m
    s.cycles.samples, s.cycles.use_denoising = 1, False
    s.view_settings.look = "None"
    s.view_settings.view_transform = "Raw"
    shoot(name + "-depth", wide, high)
    layer.material_override = None
    s.cycles.samples, s.cycles.use_denoising, s.view_settings.view_transform, s.view_settings.look = keep


def masonry(y0, x, facing, stone, rows=6, tall=1.2):
    """One cell of wall along +y, its face at x and looking towards -facing."""
    h = tall / rows
    for r in range(rows):
        cuts = [0.0, 0.33, 0.67, 1.0] if r % 2 else [0.0, 0.17, 0.5, 0.83, 1.0]
        for a, b in zip(cuts, cuts[1:]):
            d = random.uniform(0, 0.03)
            box((x + facing * (0.1 + d), y0 + (a + b) / 2, r * h + h / 2 - 0.6), (0.2, b - a - 0.012, h - 0.012), stone[random.randrange(len(stone))], 0.014)


def tunnel():
    """A corridor cell of three kinds, seen from every distance in RINGS."""
    for kind in ("plain", "gate", "niche"):
        fresh(40, (0.5, 0.55, 0.65), 0.25)
        stone = [mat("s0", (0.50, 0.48, 0.45)), mat("s1", (0.42, 0.42, 0.42)), mat("s2", (0.56, 0.52, 0.46))]
        dark, iron, wet = mat("dark", (0.06, 0.06, 0.07)), mat("iron", (0.3, 0.27, 0.25), 0.4, 0.8), mat("wet", (0.34, 0.35, 0.36), 0.25)
        for c in (-1, 0, 1):
            random.seed(9)
            for side in (-1, 1):
                if kind == "niche" and c == 0:
                    for y in (0.12, 0.88):
                        box((side * 0.68, y, 0), (0.2, 0.24, 1.2), stone[1], 0.02)
                    box((side * 1.0, 0.5, 0), (0.1, 0.8, 1.2), stone[0], 0)
                    box((side * 0.78, 0.5, 0.45), (0.4, 0.6, 0.35), stone[2], 0.02)
                    box((side * 0.78, 0.5, -0.5), (0.38, 0.52, 0.24), stone[2], 0.02)
                    for y in (0.36, 0.5, 0.66):
                        rod((side * 0.72, y, -0.33), 0.022, 0.12, mat("wax", (0.85, 0.78, 0.6)))
                        ball((side * 0.72, y, -0.255), 0.02, mat("flame", (1, 0.72, 0.3), glow=14), 1.8)
                    lamp((side * 0.68, 0.5, -0.2), 8, (1, 0.55, 0.2), 0.04)
                else:
                    masonry(c, side * 0.6, side, stone)
                    box((side * 0.6, c + 0.04, 0), (0.12, 0.1, 1.2), stone[1], 0.02)
            for i in range(4):
                for j in range(4):
                    box((-0.45 + i * 0.3, c + 0.125 + j * 0.25, -0.65 + random.uniform(0, 0.012)), (0.288, 0.238, 0.1), wet, 0.012)
            box((0, c + 0.5, 0.68), (1.4, 1, 0.1), stone[1], 0)
            box((0, c + 0.5, -0.72), (3, 1, 0.1), dark, 0)
            for side in (-1, 1):
                box((side * 1.12, c + 0.5, 0), (0.1, 1, 1.4), dark, 0)
            for y in (0.04, 0.54):
                box((0, c + y, 0.6), (1.3, 0.1, 0.12), mat("wood", (0.3, 0.2, 0.13)), 0.012)
            lamp((0, c + 0.5, 0.3), 16, (1, 0.95, 0.9), 0.2)
        if kind == "gate":
            for side in (-1, 1):
                box((side * 0.5, 0.1, -0.05), (0.2, 0.2, 1.15), stone[2], 0.025)
                for i in range(5):
                    a = i / 5 * math.pi / 2 + 0.16
                    o = box((side * 0.56 * math.cos(a), 0.1, 0.1 + 0.5 * math.sin(a)), (0.2, 0.2, 0.18), stone[2], 0.02)
                    o.rotation_euler.y = side * (math.pi / 2 - a) - (math.pi / 2 if side > 0 else -math.pi / 2)
            rod((0, 0.1, 0.42), 0.006, 0.2, iron)
            ball((0, 0.1, 0.29), 0.05, mat("bulb", (1, 0.62, 0.25), glow=18), 1.3)
            lamp((0, 0.02, 0.24), 14, (1, 0.6, 0.25), 0.05)
        for step, near in enumerate(RINGS):
            fov = 90 if near < HALF else 2 * math.degrees(math.atan(HALF / near))
            side = 280 if near < HALF else max(24, 2 * round(HALF / near * 280 / 2))
            look((0, -near, 0), (0, 10, 0), fov, clip=(max(0.03, near), near + 1.2))
            shoot(f"tunnel-{kind}-{step:02d}", side)
            depth(f"tunnel-{kind}-{step:02d}", side, (0, 1, 0), 0, 1.2)


def crypt():
    fresh(160, (0.15, 0.22, 0.4), 0.18)
    stone = [mat("s0", (0.52, 0.5, 0.47)), mat("s1", (0.44, 0.43, 0.42)), mat("s2", (0.58, 0.53, 0.46))]
    for i in range(10):
        for j in range(12):
            box((i - 4.5, j - 1.5, -0.05 + random.uniform(0, 0.02)), (0.98, 0.98, 0.1), mat("floor", (0.38, 0.37, 0.36), 0.3), 0.02)
    for r in range(9):
        for c in range(11):
            box((c - 5 + (r % 2) * 0.5, 10.4 + random.uniform(0, 0.05), r * 0.5 + 0.25), (0.98, 0.4, 0.48), stone[random.randrange(3)], 0.02)
    for side in (-1, 1):
        for r in range(9):
            for c in range(12):
                box((side * 4.7 + side * random.uniform(0, 0.05), c - 1 + (r % 2) * 0.5, r * 0.5 + 0.25), (0.4, 0.98, 0.48), stone[random.randrange(3)], 0.02)
    for y in (1.2, 4.2, 7.2):
        for x in (-2.1, 2.1):
            box((x, y, 0.15), (1.0, 1.0, 0.3), stone[2], 0.04)
            rod((x, y, 1.9), 0.33, 3.3, stone[0])
            box((x, y, 3.6), (1.0, 1.0, 0.3), stone[2], 0.04)
            for z in (0.5, 3.2):
                rod((x, y, z), 0.4, 0.12, stone[1])
        box((0, y, 4.0), (9, 0.5, 0.5), stone[1], 0.03)
    for y in (2.7, 5.7):
        box((0, y, 0.35), (1.3, 0.75, 0.7), stone[2], 0.05)
        box((0, y, 0.77), (1.5, 0.92, 0.16), stone[0], 0.05)
    flame = mat("flame", (1, 0.6, 0.2), glow=25)
    for x, y in ((-4.2, 3), (4.2, 6), (-1.55, 9.9), (1.55, 9.9)):
        rod((x, y, 0.6), 0.05, 1.2, mat("iron", (0.2, 0.18, 0.17), 0.5, 0.7))
        rod((x, y, 1.25), 0.1, 0.18, mat("iron", (0, 0, 0)), 0.2)
        ball((x, y, 1.45), 0.11, flame, 1.7)
        lamp((x, y, 1.75), 130, (1, 0.55, 0.22), 0.12)
    lamp((-1, 4, 9), 260, (0.45, 0.6, 1), 0.4, "AREA", (0, 5, 0))
    at = (0, -3.6, 3.3)
    look(at, (0, 4.6, 0.9), 58)
    shoot("crypt", 466)
    depth("crypt", 466, (0, 1, 0), -2, 11)


def tower():
    """Four storeys that look the same after an eighth of a turn, so sixteen pictures cover every heading."""
    fresh(48, (0.45, 0.6, 1.0), 0.55)
    lamp((-6, -8, 7), 4.2, (1, 0.8, 0.55), 0.05, "SUN", (0, 0, 0))
    stone, trim = mat("s", (0.66, 0.56, 0.45)), mat("t", (0.82, 0.74, 0.62))
    roof, glass = mat("r", (0.62, 0.25, 0.18)), mat("g", (1, 0.72, 0.32), glow=2.5)
    kinds = []
    for kind in range(4):
        parts = [rod((0, 0, 0), 0.94, 0.5, stone, sides=64)]
        for i in range(8):
            a = i / 8 * math.tau
            put = lambda r, z=0.0, b=a: (r * math.sin(b), -r * math.cos(b), z)
            b = a + math.pi / 8
            if kind == 0:
                parts += [box(put(0.92), (0.24, 0.1, 0.34), trim, 0.015, a), box(put(0.955), (0.16, 0.06, 0.26), glass, 0, a)]
                parts += [box(put(0.96, 0, b), (0.09, 0.12, 0.5), trim, 0.012, b)]
            elif kind == 1:
                parts += [rod(put(0.98), 0.065, 0.5, trim), box(put(0.93, 0, b), (0.3, 0.08, 0.3), mat("d", (0.25, 0.2, 0.2)), 0.01, b)]
            elif kind == 2:
                parts += [box(put(0.97, -0.17), (0.7, 0.2, 0.07), trim, 0.012, a), box(put(1.03, 0.0), (0.05, 0.05, 0.3), trim, 0.01, a), box(put(1.03, 0.1), (0.8, 0.04, 0.04), trim, 0.01, a), box(put(0.95, 0, b), (0.2, 0.06, 0.34), glass, 0, b)]
            else:
                for k in range(3):
                    parts.append(box(put(0.93, k * 0.165 - 0.165, a + (k % 2) * math.pi / 8), (0.6, 0.1, 0.15), trim if k % 2 else stone, 0.02, a + (k % 2) * math.pi / 8))
        parts.append(rod((0, 0, 0.23), 1.0, 0.04, trim, sides=64))
        hub = bpy.data.objects.new("hub", None)
        bpy.context.scene.collection.objects.link(hub)
        for p in parts:
            p.parent = hub
        kinds.append((hub, parts))
    look((0, -20, 0), (0, 0, 0), ortho=2.2)
    for k, (hub, _) in enumerate(kinds):
        for j, (_, parts) in enumerate(kinds):
            for p in parts:
                p.hide_render = j != k
        for step in range(16):
            hub.rotation_euler.z = step / 16 * math.tau / 8
            shoot(f"tower-{k}-{step:02d}", 256, 58)
    for _, parts in kinds:
        for p in parts:
            bpy.data.objects.remove(p)
    bpy.context.scene.render.use_persistent_data = False
    slab = [box((0, -1.06, 0), (0.3, 0.26, 0.06), trim, 0.01), box((0, -1.02, -0.07), (0.1, 0.16, 0.1), stone, 0.01)]
    hub = bpy.data.objects.new("hub", None)
    bpy.context.scene.collection.objects.link(hub)
    for p in slab:
        p.parent = hub
    for step in range(13):
        a = math.radians(-90 + step * 15)
        hub.rotation_euler.z = a
        x = 1.06 * math.sin(a)
        look((x, -20, -0.03), (x, 0, -0.03), ortho=0.42)
        shoot(f"step-{step:02d}", 48, 32)


def tree(x, y, size, leaf, trunk):
    rod((x, y, size * 0.25), size * 0.09, size * 0.5, trunk)
    for i in range(3):
        rod((x, y, size * (0.55 + i * 0.3)), size * (0.42 - i * 0.1), size * 0.5, leaf, 0.02, 14)


def cottage(x, y, w, d, h, wall, roof, turn=0.0):
    box((x, y, h / 2), (w, d, h), wall, 0.02, turn)
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.80 * max(w, d), radius2=0.12, depth=h * 0.8, location=(x, y, h * 1.4), rotation=(0, 0, turn + math.pi / 4))
    done(roof, 0.02)
    glass = mat("glass", (1, 0.75, 0.35), glow=3)
    for k in (-1, 1):
        o = box((x + math.cos(turn) * k * w * 0.27 + math.sin(turn) * d / 2, y + math.sin(turn) * k * w * 0.27 - math.cos(turn) * d / 2, h * 0.55), (w * 0.2, 0.05, h * 0.36), glass, 0, turn)
    box((x, y - d / 2, h * 0.3), (w * 0.18, 0.07, h * 0.6), mat("door", (0.35, 0.2, 0.12)), 0.01, turn)


def village():
    """A strip of land that joins its own start, for the rolling log."""
    fresh(64, (0.55, 0.7, 1.0), 0.6)
    lamp((-7, -6, 10), 3.4, (1, 0.88, 0.7), 0.04, "SUN", (0, 0, 0))
    leaf, trunk = [mat("l0", (0.2, 0.45, 0.2)), mat("l1", (0.32, 0.52, 0.2)), mat("l2", (0.62, 0.42, 0.16))], mat("tr", (0.35, 0.24, 0.16))
    walls = [mat("w0", (0.9, 0.84, 0.72)), mat("w1", (0.76, 0.66, 0.56))]
    roofs = [mat("r0", (0.7, 0.26, 0.16)), mat("r1", (0.3, 0.38, 0.55)), mat("r2", (0.55, 0.36, 0.2))]
    LONG = 24.0
    things = []
    random.seed(12)
    for n in range(17):
        side = -1 if n % 2 else 1
        things.append(("house", side * random.uniform(1.7, 3.6), n * LONG / 17 + random.uniform(-0.2, 0.2), random.uniform(0.9, 1.25), n))
    for n in range(74):
        x = random.choice((-1, 1)) * random.uniform(1.45, 5.6)
        y = random.uniform(0, LONG)
        if all(t[0] == "tree" or abs(t[1] - x) > 1.1 or abs((t[2] - y + LONG / 2) % LONG - LONG / 2) > 1.2 for t in things):
            things.append(("tree", x, y, random.uniform(0.7, 1.3), n))
    river = lambda y: abs((y - 15 + LONG / 2) % LONG - LONG / 2) < 0.9
    for lap in (-1, 0, 1):
        box((0, lap * LONG + LONG / 2, -0.1), (14, LONG, 0.2), mat("grass", (0.42, 0.56, 0.24), scale=1.2), 0)
        box((0, lap * LONG + 15, 0.0), (14, 1.5, 0.02), mat("water", (0.16, 0.42, 0.6), 0.1, noise=0.15), 0)
        for k in range(48):
            y = lap * LONG + k * 0.5
            wide = 1.15
            box((0.35 * math.sin(k / 48 * math.tau * 2), y, 0.12 if river(k * 0.5) else 0.012), (wide, 0.48, 0.08 if river(k * 0.5) else 0.03), mat("plank", (0.5, 0.34, 0.2)) if river(k * 0.5) else mat("path", (0.76, 0.66, 0.48)), 0.01)
        for what, x, y, size, n in things:
            if river(y):
                continue
            if what == "house":
                cottage(x, lap * LONG + y, size * 1.2, size, size * 0.8, walls[n % 2], roofs[n % 3], (n * 7 % 5 - 2) * 0.12)
            else:
                tree(x, lap * LONG + y, size, leaf[n % 3], trunk)
    tilt = math.radians(50)
    per = LONG * math.sin(tilt)
    for part in range(4):
        y = LONG / 2 + (part - 1.5) * LONG / 4
        look((0, y - 40 * math.cos(tilt), 40 * math.sin(tilt)), (0, y, 0), ortho=per / 4 * 384 / 256)
        bpy.context.scene.camera.data.sensor_fit = "HORIZONTAL"
        shoot(f"village-{part}", 384, 256)
    for part in list(bpy.data.objects):
        if part.type == "MESH":
            bpy.data.objects.remove(part)
    fox()
    look((0, -40 * math.cos(tilt), 40 * math.sin(tilt) + 0.3), (0, 0, 0.3), ortho=1.5)
    for step in range(4):
        for o in bpy.data.objects:
            if o.name.startswith("leg"):
                o.location.y = o["y"] + 0.07 * math.sin(step / 4 * math.tau + o["p"])
        shoot(f"fox-{step}", 64)


def fox():
    fur, white, black = mat("fur", (0.85, 0.42, 0.12)), mat("white", (0.95, 0.92, 0.85)), mat("black", (0.12, 0.09, 0.08))
    o = ball((0, 0, 0.34), 0.17, fur)
    o.scale = (1, 1.7, 0.95)
    ball((0, 0.34, 0.5), 0.15, fur)
    rod((0, 0.5, 0.47), 0.04, 0.12, white)
    for s in (-1, 1):
        rod((s * 0.08, 0.33, 0.67), 0.055, 0.14, fur, 0.0, 12)
        for k, y in enumerate((-0.17, 0.17)):
            leg = rod((s * 0.09, y, 0.12), 0.035, 0.24, black)
            leg.name = "leg"
            leg["y"], leg["p"] = y, (k + (s > 0)) % 2 * math.pi
    tail = ball((0, -0.42, 0.42), 0.11, fur)
    tail.scale = (1, 2, 1)
    ball((0, -0.62, 0.45), 0.075, white)


def planet():
    fresh(96, (0.7, 0.78, 1.0), 0.8)
    lamp((0, -20, 0), 2.4, (1, 0.94, 0.85), 0.3, "SUN", (0, 0, 0))
    grass, leaf, trunk = mat("g", (0.38, 0.58, 0.26), scale=2), [mat("l0", (0.2, 0.46, 0.22)), mat("l1", (0.5, 0.58, 0.2)), mat("l2", (0.75, 0.42, 0.18))], mat("t", (0.36, 0.25, 0.16))

    def stand(make, angle, r):
        old = set(bpy.data.objects)
        make()
        turn = Matrix.Rotation(angle, 4, "Y") @ Matrix.Translation((0, 0, r))
        bpy.context.view_layer.update()
        for o in set(bpy.data.objects) - old:
            o.matrix_world = turn @ o.matrix_world

    bpy.ops.mesh.primitive_cylinder_add(radius=1.6, depth=1.0, rotation=(math.pi / 2, 0, 0), vertices=128)
    done(grass, 0.12)
    bpy.ops.mesh.primitive_cylinder_add(radius=1.42, depth=1.1, rotation=(math.pi / 2, 0, 0), vertices=128)
    done(mat("soil", (0.42, 0.3, 0.2), scale=3), 0.05)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.9, depth=1.2, rotation=(math.pi / 2, 0, 0), vertices=128)
    done(mat("rock", (0.34, 0.32, 0.34), scale=3), 0.05)
    for i in range(9):
        a, r = i * 2.4, 0.25 + 0.13 * i
        ball((r * math.cos(a), -0.56, r * math.sin(a)), 0.07 + 0.02 * (i % 3), mat("gem", (0.3, 0.8, 0.9), glow=1.2) if i % 3 == 0 else mat("rock2", (0.5, 0.46, 0.44)))
    for i in range(20):
        a = i / 20 * math.tau
        if i % 5 == 0:
            stand(lambda: cottage(0, 0, 0.36, 0.3, 0.24, mat("w", (0.92, 0.86, 0.74)), mat(f"r{i % 3}", ((0.72, 0.26, 0.16), (0.28, 0.4, 0.6), (0.6, 0.4, 0.2))[i % 3])), a, 1.59)
        elif i % 5 != 3:
            stand(lambda: tree(0, 0, 0.3 + 0.06 * (i % 3), leaf[i % 3], trunk), a, 1.59)
        else:
            stand(lambda: rod((0, 0, 0.12), 0.015, 0.24, trunk) and ball((0, 0, 0.26), 0.04, mat("lampglow", (1, 0.8, 0.4), glow=6)), a, 1.59)
    look((0, -20, 0), (0, 0, 0), ortho=4.4)
    shoot("planet", 400)
    for o in list(bpy.data.objects):
        if o.type == "MESH":
            bpy.data.objects.remove(o)
    for i in range(16):
        a = i / 16 * math.tau
        r = random.uniform(0.35, 0.6)
        hill = ball((1.55 * math.sin(a), 0, 1.55 * math.cos(a)), r, mat("far", (0.36, 0.48, 0.55), noise=0.2, scale=3))
        if i % 3 == 0:
            stand(lambda: rod((0, 0, 0.35), 0.1, 0.7, mat("keep", (0.5, 0.52, 0.6)), 0.09) and rod((0, 0, 0.8), 0.14, 0.26, mat("cap", (0.42, 0.36, 0.55)), 0.0), a + 0.2, 1.7)
    bpy.ops.mesh.primitive_cylinder_add(radius=1.6, depth=0.5, rotation=(math.pi / 2, 0, 0), vertices=96)
    done(mat("far", (0, 0, 0)))
    look((0, -20, 0), (0, 0, 0), ortho=5.6)
    shoot("planet-far", 300)
    for o in list(bpy.data.objects):
        if o.type == "MESH":
            bpy.data.objects.remove(o)
    fox()
    look((20, 0, 0.36), (0, 0, 0.36), ortho=1.6)
    for step in range(4):
        for o in bpy.data.objects:
            if o.name.startswith("leg"):
                o.location.y = o["y"] + 0.07 * math.sin(step / 4 * math.tau + o["p"])
        shoot(f"runner-{step}", 64)


def block(kind):
    """Every block looks the same after a quarter turn."""
    con, pale, brick = mat("con", (0.5, 0.52, 0.56)), mat("pale", (0.74, 0.7, 0.64)), mat("brick", (0.55, 0.3, 0.22))
    win, dark = mat("win", (1, 0.78, 0.42), glow=1.8), mat("dark", (0.1, 0.12, 0.16), 0.2)
    ground = box((0, 0, -0.04), (1, 1, 0.08), mat("walk", (0.46, 0.46, 0.48)), 0)

    def quarter(make):
        old = set(bpy.data.objects)
        make()
        bpy.context.view_layer.update()
        new = set(bpy.data.objects) - old
        for q in (1, 2, 3):
            for o in new:
                c = o.copy()
                bpy.context.scene.collection.objects.link(c)
                c.matrix_world = Matrix.Rotation(q * math.pi / 2, 4, "Z") @ o.matrix_world

    def windows(w, h, across, up, base=0.08):
        def make():
            for i in range(across):
                for j in range(up):
                    lit = random.random() < 0.5
                    box(((i + 0.5) / across * w - w / 2, -w / 2, base + (j + 0.5) / up * (h - base)), (w / across * 0.55, 0.02, (h - base) / up * 0.55), win if lit else dark, 0)
        quarter(make)

    if kind < 5:
        w, h = ((0.74, 0.7), (0.66, 1.25), (0.6, 1.7), (0.78, 0.45), (0.56, 1.0))[kind]
        box((0, 0, h / 2), (w, w, h), (brick, con, pale, pale, brick)[kind], 0.015)
        windows(w, h, (4, 4, 3, 5, 3)[kind], (4, 8, 10, 2, 6)[kind])
        if kind == 2:
            box((0, 0, h + 0.12), (0.36, 0.36, 0.24), pale, 0.02)
            rod((0, 0, h + 0.4), 0.012, 0.4, dark)
        elif kind == 4:
            bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.44, radius2=0.0, depth=0.3, location=(0, 0, h + 0.15), rotation=(0, 0, math.pi / 4))
            done(mat("slate", (0.28, 0.34, 0.45)))
        else:
            quarter(lambda: box((0.14, 0.14, h + 0.05), (0.14, 0.14, 0.1), con, 0.01))
    elif kind == 5:
        box((0, 0, 0.005), (0.98, 0.98, 0.02), mat("lawn", (0.3, 0.5, 0.2)), 0)
        quarter(lambda: tree(0.25, 0.25, 0.4, mat("leaf", (0.2, 0.44, 0.2)), mat("tr", (0.3, 0.2, 0.14))))
        rod((0, 0, 0.06), 0.14, 0.1, pale)
        rod((0, 0, 0.115), 0.11, 0.01, mat("pool", (0.3, 0.7, 0.95), glow=0.6))
    else:
        ground.data.materials[0] = mat("road", (0.17, 0.17, 0.19))
        quarter(lambda: box((0.42, 0.42, 0.01), (0.16, 0.16, 0.05), mat("walk", (0, 0, 0)), 0))
        quarter(lambda: box((0.3, 0, 0.003), (0.16, 0.02, 0.006), mat("paint", (0.85, 0.8, 0.6)), 0))


def city():
    for kind in range(7):
        fresh(40, (0.3, 0.4, 0.75), 0.6)
        lamp((-6, -8, 9), 2.0, (1, 0.7, 0.48), 0.05, "SUN", (0, 0, 0))
        block(kind)
        hub = bpy.data.objects.new("hub", None)
        bpy.context.scene.collection.objects.link(hub)
        for o in list(bpy.data.objects):
            if o.type == "MESH":
                m = o.matrix_world.copy()
                o.parent = hub
        tilt = math.radians(35)
        for step in range(16):
            hub.rotation_euler.z = step / 16 * math.pi / 2
            aim = Vector((0, 0, 0.62))
            look(aim + 20 * Vector((0, -math.cos(tilt), math.sin(tilt))), aim, ortho=1.5)
            shoot(f"block-{kind}-{step:02d}", 72, 112)
            if kind == 6:
                depth(f"block-{kind}-{step:02d}", 72, (1, 1, 0), -1, 1, 112)
        if kind < 5:
            for step in range(16):
                hub.rotation_euler.z = step / 16 * math.pi / 2
                look((0, -6.5, 0.3), (0, 0, 1.0), 20)
                shoot(f"house-{kind}-{step:02d}", 96, 128)


def vistas():
    """Three halls, each cut by depth into layers, all photographed from one spot in front of the doorway."""
    for hall in range(3):
        fresh(128, ((0.4, 0.55, 1), (1, 0.6, 0.35), (0.3, 0.8, 0.7))[hall], 0.35)
        stone, gold = mat("s", ((0.62, 0.62, 0.68), (0.72, 0.56, 0.4), (0.4, 0.5, 0.48))[hall]), mat("gold", (0.9, 0.66, 0.25), 0.3, 1)
        box((0, 14, -0.65), (30, 30, 0.1), mat("f", ((0.35, 0.36, 0.42), (0.5, 0.36, 0.25), (0.14, 0.3, 0.34))[hall], 0.12), 0)
        for y in range(1, 9):
            for s in (-1, 1):
                x = s * (2.2 + (0.5 if hall == 1 else 0) * (y % 2))
                rod((x, y * 1.7, 1.7), 0.25, 4.6, stone)
                box((x, y * 1.7, -0.45), (0.8, 0.8, 0.3), stone, 0.05)
                box((x, y * 1.7, 4.0), (0.8, 0.8, 0.3), stone, 0.05)
                if hall == 2:
                    ball((x * 0.55, y * 1.7 + 0.6, -0.45), 0.12, mat("orb", (0.3, 1, 0.8), glow=8))
            bpy.ops.mesh.primitive_torus_add(location=(0, y * 1.7, 4.0), rotation=(math.pi / 2, 0, 0), major_radius=2.2, minor_radius=0.2, major_segments=48)
            done(stone, smooth=True)
        glow = ((0.6, 0.75, 1), (1, 0.55, 0.2), (0.3, 1, 0.75))[hall]
        ball((0, 15.5, 2.3), 1.7, mat("sun", glow, glow=5))
        lamp((0, 14, 3), 1500, glow, 1.5)
        if hall == 0:
            box((0, 8, 0.2), (0.5, 0.5, 1.6), gold, 0.03)
            ball((0, 8, 1.3), 0.35, gold)
        elif hall == 1:
            for i in range(9):
                rod((0, 6 + i * 0.35, -0.55 + i * 0.13), 2.0, 0.13, stone, sides=48)
            box((0, 9.4, 1.4), (0.9, 0.5, 1.6), gold, 0.08)
        else:
            for i in range(14):
                a = i / 14 * math.tau
                box((1.1 * math.cos(a), 8 + 1.1 * math.sin(a), 0.4 + 0.35 * math.sin(a * 3)), (0.16, 0.16, 2.1), gold, 0.03, a)
        lamp((3, 2, 5), 220, (1, 0.95, 0.9), 0.5)
        for k, (near, far) in enumerate(HALL_CUTS):
            look((0, -HALL_FROM, 0), (0, 10, 0), 90, clip=(HALL_FROM + near, HALL_FROM + far))
            shoot(f"hall-{hall}-{k}", HALL_SIDES[k])


def plane():
    fresh(64, (0.7, 0.6, 0.8), 0.9)
    lamp((-5, -3, 7), 3.5, (1, 0.8, 0.6), 0.05, "SUN", (0, 0, 0))
    red, cream, dark = mat("red", (0.8, 0.16, 0.12), 0.3, noise=0), mat("cream", (0.95, 0.88, 0.72), 0.4, noise=0), mat("dark", (0.1, 0.1, 0.13), 0.2, noise=0)
    hub = bpy.data.objects.new("hub", None)
    bpy.context.scene.collection.objects.link(hub)
    body = ball((0, 0, 0), 0.22, red)
    body.scale = (1, 4.2, 1)
    wing = box((0, 0.1, 0.02), (3.0, 0.5, 0.05), cream, 0.02)
    tail = box((0, -0.78, 0.05), (1.0, 0.28, 0.04), cream, 0.015)
    fin = box((0, -0.8, 0.26), (0.05, 0.3, 0.42), red, 0.015)
    can = ball((0, 0.18, 0.18), 0.14, dark)
    can.scale.y = 1.8
    tips = [ball((s * 1.5, 0.05, 0.02), 0.05, red) for s in (-1, 1)]
    for o in (body, wing, tail, fin, can, *tips):
        o.parent = hub
    for step in range(9):
        hub.rotation_euler = (0.1, math.radians((step - 4) * 10), 0)
        look((0, -9, 2.2), (0, 0, 0), 22)
        shoot(f"plane-{step}", 128, 80)


def arena():
    """A paved floor from straight above, for marks that stay."""
    fresh(96, (0.5, 0.55, 0.7), 0.5)
    lamp((-4, 4, 5), 700, (1, 0.8, 0.6), 0.4)
    stone = [mat("s0", (0.4, 0.39, 0.38), scale=3), mat("s1", (0.34, 0.34, 0.35), scale=3), mat("s2", (0.45, 0.42, 0.38), scale=3)]
    for i in range(11):
        for j in range(11):
            box((i - 5 + (j % 2) * 0.5, j - 5, random.uniform(-0.03, 0.03)), (0.97, 0.97, 0.3), stone[random.randrange(3)], 0.04)
    for r, m in ((2.6, "brass"), (2.2, "brass"), (0.5, "brass")):
        bpy.ops.mesh.primitive_torus_add(location=(0, 0, 0.17), major_radius=r, minor_radius=0.035, major_segments=96)
        done(mat("brass", (0.75, 0.5, 0.22), 0.3, 1), smooth=True)
    for i in range(12):
        a = i / 12 * math.tau
        box((2.4 * math.cos(a), 2.4 * math.sin(a), 0.17), (0.3, 0.07, 0.05), mat("brass", (0, 0, 0)), 0.01, a)
    look((0, 0, 20), (0, 0.0001, 0), ortho=8)
    shoot("arena", 466)


def focus():
    """Three flat layers of one still life, for a lens the watch can pull."""
    fresh(128, (0.2, 0.25, 0.5), 0.5)
    glass = [mat(n, c, glow=g) for n, c, g in (("a", (1, 0.6, 0.25), 9), ("b", (1, 0.3, 0.3), 7), ("c", (0.4, 0.8, 1), 7), ("d", (1, 0.9, 0.6), 9))]
    dark = mat("dark", (0.16, 0.17, 0.26))
    for i in range(34):
        w, h = random.uniform(0.5, 1.1), random.uniform(1.2, 4.6)
        x = -8 + i * 0.5
        y = 12 + random.uniform(0, 4)
        box((x, y, h / 2 - 2), (w, w, h), dark, 0.01)
        for j in range(int(h * 4)):
            if random.random() < 0.55:
                box((x + random.uniform(-0.3, 0.3) * w, y - w / 2 - 0.02, j * 0.25 - 1.9), (0.09, 0.02, 0.1), glass[random.choice((0, 0, 3, 3, 1, 2))], 0)
    look((0, 0, 0), (0, 10, 0), 40)
    shoot("focus-far", 480)
    for o in list(bpy.data.objects):
        if o.type == "MESH":
            bpy.data.objects.remove(o)
    lamp((-2, 1, 3), 90, (1, 0.8, 0.6), 0.3)
    brass, pane = mat("brass", (0.8, 0.55, 0.25), 0.3, 1), mat("pane", (1, 0.6, 0.22), glow=6)
    rod((0, 6, -0.95), 0.62, 0.14, brass)
    rod((0, 6, -0.4), 0.4, 0.95, pane)
    for i in range(6):
        a = i / 6 * math.tau
        rod((0.45 * math.cos(a), 6 + 0.45 * math.sin(a), -0.4), 0.03, 1.0, brass)
    rod((0, 6, 0.2), 0.58, 0.28, brass, 0.2)
    bpy.ops.mesh.primitive_torus_add(location=(0, 6, 0.6), rotation=(math.pi / 2, 0, 0), major_radius=0.27, minor_radius=0.03)
    done(brass, smooth=True)
    box((0, 6.3, -1.25), (9, 1.6, 0.4), mat("wood", (0.36, 0.22, 0.14)), 0.03)
    shoot("focus-mid", 480)
    for o in list(bpy.data.objects):
        if o.type == "MESH":
            bpy.data.objects.remove(o)
    leaf, petal = mat("leaf", (0.2, 0.4, 0.2)), [mat("p0", (0.9, 0.35, 0.45)), mat("p1", (0.95, 0.8, 0.85))]
    for i in range(15):
        x = (-1 if i % 2 else 1) * random.uniform(0.35, 1.05)
        z = random.uniform(-0.85, -0.05) - (0.35 - abs(x) if abs(x) < 0.6 else 0)
        o = rod(((x * 1.0), 3, z - 0.6), 0.014, 1.2, leaf)
        for k in range(6):
            a = k / 6 * math.tau
            p = ball((x + 0.09 * math.cos(a), 2.98, z + 0.09 * math.sin(a)), 0.062, petal[i % 2])
            p.scale.y = 0.35
        ball((x, 2.95, z), 0.045, mat("mid", (1, 0.8, 0.25)))
    shoot("focus-near", 480)


SCENES = {f.__name__: f for f in (tunnel, crypt, tower, village, planet, city, vistas, plane, arena, focus)}
RAW.mkdir(parents=True, exist_ok=True)
for name in sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else SCENES:
    SCENES[name]()
