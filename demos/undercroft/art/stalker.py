import bpy, sys, argparse, json, time, random
from pathlib import Path
from math import *
from mathutils import Vector as V, Matrix as M, Euler

here = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
link = S.collection.objects.link
u = 0.0035
rng = random.Random(81)
rand = rng.uniform


def material(name, c, scale=50):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = (*c, 1)
    n = m.node_tree.nodes
    join = m.node_tree.links.new
    bs = n.get("Principled BSDF")
    bs.inputs["Roughness"].default_value = 0.87

    def noise(freq):
        a = n.new("ShaderNodeTexNoise")
        a.inputs["Scale"].default_value = freq
        a.inputs["Detail"].default_value = 4
        join(n.new("ShaderNodeTexCoord").outputs["Object"], a.inputs["Vector"])
        return a.outputs[0]

    col = n.new("ShaderNodeValToRGB")
    for e, t, k in zip(col.color_ramp.elements, [0.28, 0.72], [0.36, 1.5]):
        e.position = t
        e.color = (*(x * k for x in c), 1)
    join(noise(scale), col.inputs[0])
    grain = n.new("ShaderNodeMixRGB")
    grain.blend_type = "MULTIPLY"
    grain.inputs[0].default_value = 0.76
    join(col.outputs[0], grain.inputs[1])
    fibre = n.new("ShaderNodeMath")
    fibre.operation = "MULTIPLY_ADD"
    join(noise(155), fibre.inputs[0])
    fibre.inputs[1].default_value = 3.8
    fibre.inputs[2].default_value = -0.9
    join(fibre.outputs[0], grain.inputs[2])
    join(grain.outputs[0], bs.inputs["Base Color"])
    bump = n.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.003
    bump.inputs["Strength"].default_value = 0.65
    join(noise(420), bump.inputs["Height"])
    join(bump.outputs[0], bs.inputs["Normal"])
    return m


skin = material("Ash and tallow", (0.62, 0.46, 0.37), 26)
linen = material("Bone linen", (0.95, 0.82, 0.64), 37)
brown = material("Peat", (0.055, 0.040, 0.032), 19)
dark = material("Soot", (0.026, 0.018, 0.015), 15)
bones = {"spine": (0, 0, 328), "head": (16, -32, 553)}
parts = []


def mesh(name, pts, faces, mat, bone, sub=1, thick=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata([V(p) * u for p in pts], [], faces)
    data.materials.append(mat)
    o = bpy.data.objects.new(name, data)
    link(o)
    for f in data.polygons:
        f.use_smooth = True
    if bone:
        parts.append(o)
        if isinstance(bone, str):
            o.vertex_groups.new(name=bone).add(list(range(len(pts))), 1, "REPLACE")
        else:
            groups = {}
            for i, p in enumerate(pts):
                for b, w in bone(*p).items():
                    if b not in groups:
                        groups[b] = o.vertex_groups.new(name=b)
                    groups[b].add([i], w, "REPLACE")
    if sub:
        a = o.modifiers.new("Silk", "SUBSURF")
        a.levels = a.render_levels = sub
    if thick:
        o.modifiers.new("Weft", "SOLIDIFY").thickness = u * thick
    return o


def grid(name, rows, mat, bone, sub=1, thick=0, loop=True, cap=False):
    n = len(rows[0])
    end = n * (len(rows) - 1)
    faces = []
    for i in range(0, end, n):
        for j in range(n if loop else n - 1):
            a = i + j
            b = i + (j + 1) % n
            faces.append((a, b, b + n, a + n))
    if cap:
        faces.extend([tuple(reversed(range(n))), tuple(range(end, end + n))])
    return mesh(name, sum(rows, []), faces, mat, bone, sub, thick)


def tube(name, path, mat, bone, n=12, sub=2):
    pts = [V(p[:3]) for p in path]
    rows = []
    axis = V((1, 0, 0))
    for i, (x, y, z, r, *rest) in enumerate(path):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(0, i - 1)]).normalized()
        if abs(axis.dot(d)) > 0.97:
            axis = V((0, 1, 0))
        b = d.cross(axis).normalized()
        axis = b.cross(d)
        rows.append(
            [
                pts[i]
                + axis * r * cos(t * tau / n)
                + b * (rest or [r])[0] * sin(t * tau / n)
                for t in range(n)
            ]
        )
    return grid(name, rows, mat, bone, sub, cap=True)


def mix(a, b, t):
    t = min(1, max(0, t))
    return {a: 1 - t, b: t}


def neck(x, y, z):
    return mix("spine", "head", (-y - 12) / 55)


tube(
    "Nape",
    [
        (0, 27, 503, 49),
        (0, 6, 541, 37),
        (9, -14, 551, 24),
        (31, -64, 557, 15),
        (57, -91, 564, 22),
    ],
    skin,
    neck,
)
tube(
    "Skull",
    [
        (42, -91, 531, 11),
        (49, -97, 538, 22, 20),
        (65, -98, 564, 30, 29),
        (75, -94, 590, 25, 24),
        (79, -91, 604, 9),
    ],
    linen,
    "head",
    28,
)
tube(
    "Mantle",
    [
        (0, 0, 399, 47, 42),
        (0, 0, 454, 45, 34),
        (0, 2, 533, 76, 43),
        (0, 9, 572, 51, 35),
        (0, 19, 585, 24, 23),
    ],
    dark,
    "spine",
)
for s in (-1, 1):
    a = "arm" + str(s)
    l = "leg" + str(s)
    bones[a] = (53 * s, -4, 535)
    bones[l] = (26 * s, 0, 317)

    def arm(x, y, z):
        if z < 300:
            return mix("wrist" + str(s), "elbow" + str(s), (z - 239) / 30)
        return mix("elbow" + str(s), a, (z - 364) / 34)

    tube(
        "Humerus",
        [
            (51 * s, 0, 553, 22),
            (53 * s, -9, 519, 25),
            (54 * s, -17, 465, 14),
            (60 * s, -21, 395, 11),
            (60 * s, -22, 381, 12),
        ],
        skin,
        arm,
    )
    tube(
        "Ulna",
        [
            (60 * s, -22, 401, 9),
            (60 * s, -24, 385, 15),
            (62 * s, -30, 363, 13),
            (66 * s, -41, 306, 9),
            (64 * s, -47, 255, 7),
            (63 * s, -47, 244, 10),
        ],
        skin,
        arm,
    )
    bones["ankle" + str(s)] = (26 * s, 0, 18)
    bones["knee" + str(s)] = (29 * s, 0, 183)
    bones["wrist" + str(s)] = (64 * s, -47, 254)
    bones["elbow" + str(s)] = (61 * s, -24, 381)

    def shin(x, y, z):
        if z < 54:
            return mix("ankle" + str(s), "knee" + str(s), (z - 15) / 39)
        return mix("knee" + str(s), l, (z - 153) / 60)

    tube(
        "Shin",
        [
            (26 * s, 0, 332, 31),
            (29 * s, 0, 243, 19),
            (31 * s, 5, 184, 22),
            (29 * s, 2, 132, 15),
            (26 * s, 0, 54, 9),
            (26 * s, 0, 17, 14),
            (26 * s, 0, 5, 11),
        ],
        skin,
        shin,
    )
    tube(
        "Instep",
        [
            (26 * s, 13, 13, 10, 10),
            (26 * s, 2, 16, 14, 18),
            (28 * s, -16, 12, 14, 12),
            (35 * s, -45, 7, 21, 8),
            (38 * s, -54, 6, 15, 6),
        ],
        skin,
        shin,
    )

    tube(
        "Metacarpals",
        [
            (64 * s, -47, 261, 7),
            (64 * s, -48, 248, 9, 8),
            (63 * s, -51, 224, 16, 9),
            (63 * s, -52, 209, 17, 10),
            (63 * s, -51, 201, 14, 7),
        ],
        skin,
        arm,
    )
    for i in range(4):
        x = 63 + (i - 1.5) * 7.7
        h = [50, 59, 54, 43][i]
        b = (i - 1.5) * 1.7

        def digit(t, r):
            return (
                s * (x + b * t - (8 + 5 * s) * t**3),
                -52 - 4 * sin(t * pi) + 13 * t**3,
                209 - h * t + abs(i - 1) * 2,
                r,
                r * 1.18,
            )

        finger = "digit%d.%d" % (s, i)
        bones[finger] = (s * x, -52, 209)
        tube(
            "Finger",
            [
                digit(t, r)
                for t, r in [
                    (-0.17, 4.2),
                    (0, 5.3),
                    (0.14, 3.4),
                    (0.43, 3.2),
                    (0.49, 4.45),
                    (0.56, 3.9),
                    (0.68, 2.7),
                    (0.76, 3.55),
                    (0.86, 2.8),
                    (0.98, 3),
                    (1.03, 1),
                ]
            ],
            skin,
            finger,
            10,
        )
        tube(
            "Extensor",
            [
                (64 * s, -55, 250, 1.4),
                ((x + 63) * s / 2, -59, 226, 2),
                (s * x, -61, 211, 2.3),
                (s * x, -56, 202, 0.8),
            ],
            skin,
            arm,
            7,
            1,
        )
        tube(
            "Toe",
            [
                ((34 + i * 2) * s, -37, 8, 6),
                ((23 + i * 8) * s, -54, 7, 5.6),
                ((23 + i * 9) * s, -68 + i * 3, 5, 5.3),
                ((23 + i * 9) * s, -73 + i * 3, 4, 3),
            ],
            skin,
            shin,
            9,
        )
    tube(
        "Fifth toe",
        [(44 * s, -41, 6, 5), (53 * s, -51, 5, 4), (56 * s, -59, 4, 3)],
        skin,
        shin,
    )
    tube(
        "Opposition",
        [
            (58 * s, -49, 246, 6),
            (51 * s, -54, 228, 8),
            (45 * s, -52, 213, 5),
            (42 * s, -46, 203, 5),
            (43 * s, -40, 191, 3),
            (46 * s, -38, 186, 2),
        ],
        skin,
        arm,
    )
    for i in (-1, 1):
        tube(
            "Wrist tendon",
            [
                ((62 + 8 * i) * s, -39, 364, 1),
                ((64 + 5 * i) * s, -49, 317, 2.2),
                ((64 + 3 * i) * s, -54, 269, 1.4),
                (64 * s, -55, 241, 0.5),
            ],
            skin,
            arm,
            6,
            1,
        )
        tube(
            "Ankle tendon",
            [
                ((29 + 6 * i) * s, -10, 109, 0.7),
                ((26 + 5 * i) * s, -11, 39, 2),
                ((32 + 7 * i) * s, -27, 19, 2),
                ((35 + 9 * i) * s, -49, 12, 0.5),
            ],
            skin,
            shin,
            6,
            1,
        )
old = material("Tea stain", (0.34, 0.235, 0.153), 43)
rot = Euler((0.26, 0.7, -0.06)).to_matrix()
for k in range(12):
    slope = rand(-0.19, 0.19)
    rows = []
    for j in range(10):
        row = []
        for i in range(128):
            t = tau * i / 128
            p = (
                -1.55
                + k * 0.267
                + (j / 9 - 0.5) * 0.59
                + 0.04 * sin(3 * t + k)
                + 0.029 * sin(7 * t + k)
                + rand(-0.025, 0.025) * (j in (0, 9))
            )
            r = (
                0.83 * sin(1.7 * j + 0.6 * sin(5 * t))
                + 0.35 * sin(t * 8 + k)
                + 0.18 * sin(31 * t)
                + j * 0.42
            )
            v = V(
                (
                    (32 + r) * cos(p) * sin(t),
                    -(32 + r) * cos(p) * cos(t),
                    (41 + r) * sin(p),
                )
            )
            row.append(V((63, -97, 568)) + rot @ M.Rotation(slope, 3, "X") @ v)
        rows.append(row)
    grid("Blindfold", rows, old if k in (1, 4, 8) else linen, "head", 1, 1.2)
    for _ in range(8):
        i = rng.randrange(95)
        tube(
            "Lint",
            [
                (*(p + (p - V((63, -97, 568))).normalized() * 0.65), 0.23)
                for p in rows[-1][i : i + 12]
            ],
            linen,
            "head",
            4,
            0,
        )
hemp = material("Hemp", (0.24, 0.139, 0.068))
dust = material("Rot", (0.082, 0.059, 0.046), 32)
bones["shroud"] = (0, 0, 404)


def skirt(x, y, z):
    return mix("spine", "shroud", (405 - z) / 84)


def rag(name, fn, mat, bone, depth):
    n = 46
    phase = rand(0, 6)
    rows = []
    for j in range(25):
        row = []
        for i in range(n + 1):
            f = i / n
            t = j / 24
            cut = (
                0.45 * sin(7 * f + phase)
                + 0.24 * sin(17 * f + phase)
                + 0.18 * sin(34 * f)
                + rand(-0.23, 0.23) * (j == 24)
            )
            if j == 24 and rng.random() < 0.18:
                cut += rand(0.2, 0.65)
            v = t + t**4 * depth * cut
            p = V(fn(f, v)) + V(
                (
                    0.86 * sin(i * 1.7 + j * 0.22),
                    0.73 * cos(i * 1.5 - j * 0.31),
                    0.43 * sin(j + 2 * i),
                )
            )
            if i in (0, n) or j == 24:
                p += V([rand(-1.4, 1.4) for _ in range(3)])
            row.append(p)
        rows.append(row)
    grid(name, rows, mat, bone, 1, 1.35, False)
    for _ in range(19):
        p = rng.choice(rows[-1])
        h = rand(3, 23)
        tube(
            "Ravel",
            [
                (*p, 0.64),
                (*(p + V((rand(-2, 2), rand(-2, 2), -h * 0.45))), 0.36),
                (*(p + V((rand(-4, 4), rand(-4, 4), -h))), 0.08),
            ],
            mat,
            bone,
            4,
            0,
        )


tube(
    "Shift",
    [
        (0, 0, 222, 53, 37),
        (0, 0, 287, 51, 37),
        (0, 0, 398, 44, 33),
        (0, 0, 426, 50, 41),
    ],
    dark,
    skirt,
)
for layer, count in enumerate((10, 9)):
    for k in range(count):
        a = tau * (k + 0.42 * layer) / count
        length = rand(264, 333) if not layer else rand(94, 246)

        def panel(f, t):
            q = a + (f - 0.5) * tau / count * 1.25 + 0.065 * sin(t * 4 + a)
            r = (
                4 * sin(17 * q + 2 * t)
                + 2 * sin(37 * q + t)
                + sin(68 * q)
                + layer * 6
                + 3 * sin(f * pi)
            )
            return (
                (49 + 32 * t + r) * sin(q),
                -(40 + 15 * t + r) * cos(q),
                423 - length * t,
            )

        rag(
            "Tattered skirt",
            panel,
            (
                [brown, dark, brown, dust][k % 4]
                if not layer
                else rng.choice([brown, dust])
            ),
            skirt,
            0.148,
        )
for k in range(4):

    def cowl(f, t):
        q = (f - 0.5) * 3.7
        return (
            (68 - k * 3) * sin(q),
            -(54 - k * 2) * cos(q) - 5 * sin(t * pi) + 1.7 * sin(q * 21 + t),
            575 - k * 3 - (123 - k * 18) * cos(q + 0.055 * k) ** 8 - 23 * t,
        )

    rag("Cowl", cowl, brown if k % 2 else dark, "spine", 0.13)
for s in (-1, 1):
    for k in range(3):

        def sleeve(f, t):
            q = (f - 0.5) * 5.5 + 0.73
            w = sin(min(1, t * 2.7) * pi / 2)
            r = 5 * sin(q * 6 + t) + 1.6 * sin(q * 13 - t) + k * 3
            return (
                s * (19 + 36 * w + (23 + r) * w * cos(q) + 8 * t),
                5 - (48 + r) * w * sin(q) + t * 17,
                555
                + 10 * k
                + 18 * sin(t * pi * 2)
                - 21 * w * cos(q)
                - 12 * w * w
                - (192 - 54 * k) * t
                + 37 * t * sin(q)
                + 12 * sin(4 * q) * t,
            )

        rag("Sleeve", sleeve, [brown, dust, brown][k], "spine", 0.28)
    for k in range(3):

        def cape(f, t):
            q = (f - 0.5) * 2 + 0.67 * k - 0.25
            w = sin(min(1, t * 2.7) * pi / 2)
            r = 4 * sin(q * 11 + t) + 2 * sin(q * 21) + k * 3
            return (
                s * (71 + r) * w * sin(q),
                (49 + r) * w * cos(q) + 9,
                565
                + 7 * k
                - 35 * w**2
                - (230 - 59 * k - 117 * cos(q) ** 6) * t
                + 21 * sin(3 * q) * t,
            )

        rag("Scapular", cape, [dark, brown, dust][k], "spine", 0.23)
    for i in range(5):

        def stole(f, t):
            q = -0.85 + i * 0.56 + f * 0.72
            w = sin(min(1, t * 1.61) * pi / 2)
            r = 3 * sin(q * 17 + t * 3) + 2 * sin(q * 32 + t) + 1.5 * sin(53 * q)
            return (
                s * (11 + 47 * w + (31 + r) * w * cos(q)),
                7 - (61 + r) * w * sin(q),
                577
                + 7 * sin(t * 5)
                - 21 * w * w
                - t * (81 + 12 * i)
                - 21 * w * cos(q)
                - 12 * w * w,
            )

        rag("Yoke", stole, rng.choice([brown, dust, dark]), "spine", 0.31)
    for i in range(3):
        tube(
            "Sinew",
            [
                (s * 12, -9, 535 + i * 9, 1),
                (s * 17 + 10, -37, 541 + i * 8, 2.7),
                (36 + s * 13, -66, 548 + i * 6, 2),
                (56, -91, 555 + i * 6, 1),
            ],
            skin,
            neck,
            7,
            1,
        )
for i in range(3):
    tube(
        "Knot bight",
        [
            (4 + i * 3, -51, 423, 3),
            (8 + i * 3, -60, 416, 5),
            (21 + i * 3, -57, 415, 4),
            (17 + i * 3, -52, 404, 3),
        ],
        hemp,
        "spine",
        8,
        1,
    )
for j in range(2):
    for k in range(3):
        path = []
        for i in range(421):
            t = tau * i / 420
            q = 33 * t + k * tau / 3
            path.append(
                (
                    (58 + 2 * cos(q)) * sin(t),
                    -(53 + 2 * cos(q)) * cos(t),
                    408 + j * 8 + 2 * sin(q) + 4 * sin(2 * t + j),
                    2.5,
                )
            )
        tube("Hawser", path, hemp, "spine", 7, 1)
for j in range(3):
    for k in range(3):
        path = []
        for i in range(111):
            t = i / 110
            q = t * (36 + j * 21) + k * tau / 3
            path.append(
                (
                    10 + 12 * j * t + 2 * cos(q) + 4 * sin(t * 6 + j),
                    -56 - 8 * t + 2 * sin(q),
                    415 - (82 + 47 * j) * t,
                    2.1,
                )
            )
        tube("Knot", path, hemp, "spine", 6, 1)
S.render.engine = "CYCLES"
pref = bpy.context.preferences.addons["cycles"].preferences
pref.compute_device_type = "OPTIX"
pref.refresh_devices()
for d in pref.devices:
    d.use = d.type == "OPTIX"
if any(d.use for d in pref.devices):
    S.cycles.device = "GPU"
S.cycles.max_bounces = 2
S.cycles.use_denoising = False
S.render.use_persistent_data = True
S.render.film_transparent = True
S.world = bpy.data.worlds.new("Dusk")
S.world.use_nodes = True
bg = S.world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (1, 1, 1, 1)
bg.inputs[1].default_value = 0.18
cam = bpy.data.objects.new("Orbit", bpy.data.cameras.new("Lens"))
link(cam)
S.camera = cam
light = bpy.data.objects.new("Lantern", bpy.data.lights.new("Flame", "POINT"))
link(light)
light.location = (-1.3, -2, 3.4)
light.data.energy = 650
rim = bpy.data.objects.new("Bounce", bpy.data.lights.new("Bounce", "POINT"))
link(rim)
rim.data.color = (1, 0.53, 0.24)
rim.data.energy = 3
rim.data.shadow_soft_size = 0.17
light.data.shadow_soft_size = 0.65


def view(yaw, pitch=0, distance=6, fov=22, aim=1.057):
    a = radians(yaw)
    p = radians(pitch)
    delta = V((sin(a) * cos(p), -cos(a) * cos(p), sin(p)))
    cam.location = V((0, 0, aim)) + distance * delta
    cam.rotation_euler = (-delta).to_track_quat("-Z", "Y").to_euler()
    cam.data.angle = radians(fov)


def render(output, size):
    S.render.resolution_x = S.render.resolution_y = size
    S.render.filepath = str(Path(output).resolve())
    t = time.perf_counter()
    bpy.ops.render.render(write_still=True)
    print("BAKE", output, round(time.perf_counter() - t, 3), flush=True)


rig = bpy.data.objects.new("The Penitent", bpy.data.armatures.new("Stalker"))
link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for name, p in bones.items():
    b = rig.data.edit_bones.new(name)
    b.head = V(p) * u
    b.tail = b.head + V((0, 0, 0.14))
bpy.ops.object.mode_set(mode="OBJECT")
for o in parts:
    mod = o.modifiers.new("Puppet", "ARMATURE")
    mod.object = rig
    o.modifiers.move(len(o.modifiers) - 1, 0)


def turn(name, angles=(0, 0, 0), offset=(0, 0, 0)):
    p = V(bones[name]) * u
    return (
        M.Translation(p + V(offset) * u)
        @ Euler(tuple(map(radians, angles))).to_matrix().to_4x4()
        @ M.Translation(-p)
    )


def blend(a, b, t):
    return a + (b - a) * t


def ease(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


# How far the body goes in one cycle of each gait, which is how far a planted foot must go back under it.
METRE_IN_SQUARES = 0.55
STRIDE = {"walk": 1 / 2 / METRE_IN_SQUARES / u, "chase": 1 / METRE_IN_SQUARES / u}


def foot(y=0, lift=0, pitch=0, out=0, x=0):
    return dict(y=y, lift=lift, pitch=pitch, out=out, x=x)


def limp(t):
    """One leg steps. The other is hauled after it on the side of its foot."""
    go = STRIDE["walk"]
    if t < 0.6:
        good = foot(-72 + go * t, 0, 28 * ease((t - 0.4) / 0.2))
    else:
        k = (t - 0.6) / 0.4
        good = foot(blend(-72 + go * 0.6, -72, ease(k)), 34 * sin(pi * k), blend(28, -14, ease(k)) * (1 - ease((k - 0.8) / 0.2)))
    if t < 0.55:
        k = t / 0.55
        bad = foot(blend(-16 + go * 0.45, -16, ease(k)), 3, 34 * sin(pi * min(1, k * 1.15 + 0.12)) + 4, 38)
    else:
        bad = foot(-16 + go * (t - 0.55), 0, 4, 38 - 8 * sin(pi * (t - 0.55) / 0.45))
    fall = sin(pi * (t - 0.5) / 0.5) if t > 0.5 else 0
    haul = sin(tau * (t - 0.05))
    return dict(
        spine=(7 + 5 * cos(tau * t), 6 * haul, -7 * sin(tau * t + 0.6)), drop=9 + 17 * fall, shift=(9 * haul, 0),
        head=(4 * cos(tau * t - 0.7), -10 - 11 * haul, 9 * sin(tau * t - 0.5)),
        feet={1: good, -1: bad},
        arms={1: (-15 * sin(tau * t + 1.3), 3, 0), -1: (13 * sin(tau * t + 0.5), -4, 0)},
        elbows={1: -12 - 9 * sin(tau * t + 0.5), -1: -5 + 5 * sin(tau * t - 0.4)},
        wrists={1: (9 * sin(tau * t + 0.1), 5, 12), -1: (12 * sin(tau * t - 0.6), -5, -14)},
        shroud=(5 * cos(tau * t - 0.8), 5 * sin(tau * t - 0.7), 0),
    )


def run(t):
    """Bent low, with long uneven bounds, clawing the air ahead of it."""
    go = STRIDE["chase"]

    def leg(t, limps):
        t %= 1
        if t < 0.5:
            return foot(-118 + go * t * 0.86, 0, 42 * ease((t - 0.25) / 0.25), 24 * limps)
        k = (t - 0.5) * 2
        return foot(blend(-118 + go * 0.43, -118, ease(k)), (72 - 34 * limps) * sin(pi * k), blend(42, -10, ease(k)) * (1 - ease((k - 0.85) / 0.15)), 24 * limps)

    beat = sin(tau * t)
    return dict(
        spine=(33 + 5 * cos(2 * tau * t), 7 * beat, -11 * beat), drop=42 + 13 * cos(2 * tau * t + 0.5), shift=(7 * beat, 0),
        head=(-31 - 5 * cos(2 * tau * t - 0.6), -14 + 7 * beat, 8 * beat),
        feet={1: leg(t, 0), -1: leg(t + 0.5, 1)},
        arms={1: (-82 - 27 * beat, 4, 0), -1: (-82 + 27 * beat, -4, 0)},
        elbows={1: -24 + 18 * beat, -1: -24 - 18 * beat},
        wrists={1: (30, 0, 10), -1: (30, 0, -10)}, claw={1: 1, -1: 1},
        shroud=(-13 + 5 * cos(2 * tau * t - 0.9), 5 * sin(tau * t - 0.8), 0),
    )


REST = dict(spine=(0, 0, 0), drop=2, shift=(0, 0), head=(0, 0, 0), feet={1: foot(), -1: foot()}, arms={1: (0, 0, 0), -1: (0, 0, 0)}, elbows={1: 0, -1: 0}, wrists={1: (0, 5, 14), -1: (0, -5, -14)}, claw={1: 0, -1: 0}, shroud=(0, 0, 0))
SPLIT = {1: foot(-62, 0, 0, 14, 10), -1: foot(58, 0, 16, 24, -8)}
WIDE = {1: foot(-88, 0, 0, 16, 22), -1: foot(92, 0, 34, 28, -18)}
SEARCH = [
    dict(spine=(13, 0, 13), drop=14, head=(-16, -26, 48), feet={1: foot(-26), -1: foot(24, 0, 6, 30)}, arms={1: (-62, 10, 6), -1: (-34, -10, 0)}, elbows={1: -14, -1: -44}, wrists={1: (34, 0, 8), -1: (22, 0, -10)}, claw={1: 0.8, -1: 0.5}),
    dict(spine=(10, 0, 0), drop=10, head=(-24, 4, 2), feet={1: foot(-26), -1: foot(24, 0, 6, 30)}, arms={1: (-48, 10, 3), -1: (-52, -11, -3)}, elbows={1: -34, -1: -30}, wrists={1: (28, 0, 9), -1: (28, 0, -9)}, claw={1: 0.7, -1: 0.7}),
    dict(spine=(13, 0, -13), drop=14, head=(-10, 24, -44), feet={1: foot(-26), -1: foot(24, 0, 6, 30)}, arms={1: (-30, 10, 0), -1: (-66, -12, -6)}, elbows={1: -46, -1: -12}, wrists={1: (22, 0, 10), -1: (34, 0, -8)}, claw={1: 0.5, -1: 0.8}),
]
STARE = [
    dict(spine=(9, -4, 0), drop=8, head=(-20, 26, -16), feet=SPLIT, arms={1: (-12, 12, 0), -1: (-10, -10, 0)}, elbows={1: -20, -1: -14}, wrists={1: (14, 0, 8), -1: (14, 0, -8)}, claw={1: 0.7, -1: 0.7}),
    dict(spine=(19, 2, 0), drop=22, head=(-34, -22, 6), feet=SPLIT, arms={1: (-44, 16, 0), -1: (-40, -14, 0)}, elbows={1: -42, -1: -36}, wrists={1: (34, 0, 8), -1: (34, 0, -8)}, claw={1: 1, -1: 1}),
]
LUNGE = [
    dict(spine=(37, 5, 4), drop=66, head=(-40, -14, -8), feet=SPLIT, arms={1: (-14, 26, 0), -1: (-6, -26, 0)}, elbows={1: -58, -1: -54}, wrists={1: (24, 0, 8), -1: (24, 0, -8)}, claw={1: 1, -1: 1}, shroud=(10, 0, 0)),
    dict(spine=(8, 2, 0), drop=26, head=(-30, -10, -8), feet=SPLIT, arms={1: (-82, 30, 0), -1: (-74, -32, 0)}, elbows={1: -58, -1: -60}, wrists={1: (20, 0, 8), -1: (20, 0, -8)}, claw={1: 1, -1: 1}, shroud=(4, 0, 0)),
    dict(spine=(-11, -3, 0), drop=3, head=(-22, -20, -14), feet=SPLIT, arms={1: (-104, 40, 0), -1: (-98, -42, 0)}, elbows={1: -66, -1: -70}, wrists={1: (38, 0, 8), -1: (38, 0, -8)}, claw={1: 1, -1: 1}, shroud=(-5, 0, 0)),
    dict(spine=(20, 3, 0), drop=30, head=(-36, -18, -16), feet=WIDE, arms={1: (-112, 24, 0), -1: (-106, -26, 0)}, elbows={1: -26, -1: -30}, wrists={1: (18, 0, 8), -1: (18, 0, -8)}, claw={1: 1, -1: 1}, shroud=(7, 0, 0)),
    dict(spine=(39, 5, 0), drop=62, head=(-48, -20, -20), feet=WIDE, arms={1: (-118, 20, 0), -1: (-112, -22, 0)}, elbows={1: -10, -1: -14}, wrists={1: (4, 0, 8), -1: (4, 0, -8)}, claw={1: 1, -1: 1}, shroud=(14, 0, 0)),
]
# The view of the player it has caught. `open` is how far its mouth gapes under the cloth.
# `hands` has each wrist, in metres from the head, and which way its fingers point, for the right hand in the picture.
CLUTCH = dict(spine=(27, 0, 0), drop=39, claw={1: 1.3, -1: 1.3})
NEAR = [
    CLUTCH | dict(head=(-28, -14, -33), hands=((0.40, 0.02, -0.26), (0.1, -0.8, 0.6)), open=0.0),
    CLUTCH | dict(head=(-38, -23, -33), hands=((0.34, 0.03, -0.20), (-0.35, -0.45, 0.7)), open=0.4),
    CLUTCH | dict(head=(-43, -12, -33), hands=((0.29, 0.0, -0.17), (-0.45, -0.5, 0.7)), open=0.8),
    CLUTCH | dict(head=(-48, -20, -33), hands=((0.235, -0.03, -0.14), (-0.55, -0.55, 0.6)), open=1.0),
]
POSES = {
    "stand": lambda phase, yaw: {},
    "walk": lambda phase, yaw: limp(phase),
    "chase": lambda phase, yaw: run(phase),
    "search": lambda phase, yaw: SEARCH[phase],
    # The body stays as it was. Only the head comes round, to whoever is looking.
    "glare": lambda phase, yaw: dict(head=(-24, 8, max(-138, min(138, (yaw + 180) % 360 - 180))), spine=(-3, 0, 0)),
    "stare": lambda phase, yaw: STARE[phase],
    "lunge": lambda phase, yaw: LUNGE[phase],
    "near": lambda phase, yaw: NEAR[phase],
}


def leg(s, want, drop, shift, transforms):
    """Bends a hip and a knee so that the ankle comes where `want` has it."""
    hip, knee, ankle = (V(bones[j + str(s)]) for j in ("leg", "knee", "ankle"))
    thigh, shin = (hip - knee).length, (knee - ankle).length
    height = ankle.z + want["lift"] + 52 * sin(radians(max(0, want["pitch"])))
    ahead, down = shift[1] - want["y"], hip.z - drop - height
    far = min(hypot(ahead, down), thigh + shin - 0.5)
    lean = atan2(ahead, down)
    first = lean + acos((thigh**2 + far**2 - shin**2) / (2 * thigh * far))
    second = lean - acos((shin**2 + far**2 - thigh**2) / (2 * shin * far))
    aside = degrees(atan2(want["x"] - shift[0], down))
    l, k, a = "leg" + str(s), "knee" + str(s), "ankle" + str(s)
    transforms[l] = turn(l, (0, -aside, 0), (*shift, -drop)) @ turn(l, (-degrees(first), 0, 0))
    transforms[k] = transforms[l] @ turn(k, (degrees(first - second), 0, 0))
    end = transforms[k] @ (ankle * u)
    transforms[a] = M.Translation(end - ankle * u) @ turn(a, (want["pitch"], 0, s * want["out"]))


def reach(s, hands, head, transforms):
    """Bends an arm, with its elbow out to the side, so that the hand comes in front of the head."""
    n = str(s)
    (x, y, z), (fx, fy, fz) = hands
    shoulder, elbow, wrist = (V(bones[j + n]) * u for j in ("arm", "elbow", "wrist"))
    start = transforms["arm" + n] @ shoulder
    want = head + V((s * x, y, z))
    upper, lower = (elbow - shoulder).length, (wrist - elbow).length
    line = want - start
    far = min(line.length, upper + lower - 0.002)
    along = line.normalized()
    out = V((s, 0, -0.5))
    out = (out - along * out.dot(along)).normalized()
    a = (upper**2 + far**2 - lower**2) / (2 * far)
    joint = start + along * a + out * sqrt(max(0, upper**2 - a**2))
    end = start + along * far

    def aim(at, was, to, rest):
        return M.Translation(at) @ was.rotation_difference(to).to_matrix().to_4x4() @ M.Translation(-rest)

    transforms["arm" + n] = aim(start, elbow - shoulder, joint - start, shoulder)
    transforms["elbow" + n] = aim(joint, wrist - elbow, end - joint, elbow)
    transforms["wrist" + n] = aim(end, V((0, 0, -1)), V((s * fx, fy, fz)), wrist)


def take(act, phase, yaw):
    """Puts the skeleton in a pose. Returns how far its mouth is open."""
    p = REST | POSES[act](phase, yaw)
    body = turn("spine", p["spine"], (*p["shift"], -p["drop"]))
    transforms = {"spine": body, "head": body @ turn("head", p["head"])}
    transforms["shroud"] = turn("shroud", p["shroud"], (*(0.7 * v for v in p["shift"]), -p["drop"]))
    if p["spine"][0] > 25:
        transforms["shroud"] = turn("shroud", p["shroud"], (0, -p["spine"][0] * 0.9, -p["drop"]))
    for s in (-1, 1):
        n = str(s)
        claw = p["claw"][s]
        transforms["arm" + n] = body @ turn("arm" + n, p["arms"][s])
        transforms["elbow" + n] = transforms["arm" + n] @ turn("elbow" + n, (p["elbows"][s], 0, 0))
        transforms["wrist" + n] = transforms["elbow" + n] @ turn("wrist" + n, p["wrists"][s])
        if "hands" in p:
            reach(s, p["hands"], transforms["head"] @ HEAD, transforms)
        for i in range(4):
            finger = "digit%d.%d" % (s, i)
            transforms[finger] = transforms["wrist" + n] @ turn(finger, (claw * (5 * i - 14), claw * (i - 1.5) * 13 * -s, 0))
        leg(s, p["feet"][s], p["drop"], p["shift"], transforms)
    for name, m in transforms.items():
        b = rig.pose.bones[name]
        rest = b.bone.matrix_local
        b.matrix_basis = rest.inverted() @ m @ rest
    return p.get("open", 0)


HEAD = V((63, -97, 568)) * u
cloths = [(o, [v.co.copy() for v in o.data.vertices]) for o in parts if o.name.startswith(("Blindfold", "Lint", "Skull", "Nape"))]
for o, _ in cloths:
    o.data.attributes.new("maw", "FLOAT", "POINT")
for m in (linen, old, skin):
    n, join = m.node_tree.nodes, m.node_tree.links.new
    bs = n["Principled BSDF"]
    dark = n.new("ShaderNodeMixRGB")
    join(bs.inputs["Base Color"].links[0].from_socket, dark.inputs[1])
    dark.inputs[2].default_value = (0.004, 0.002, 0.002, 1)
    maw = n.new("ShaderNodeAttribute")
    maw.attribute_name = "maw"
    join(maw.outputs["Fac"], dark.inputs[0])
    join(dark.outputs[0], bs.inputs["Base Color"])


def gape(much, towards, up):
    """Sucks the cloth into an open mouth, on the side of the head that `towards` points to."""
    towards = towards.normalized()
    across = up.cross(towards).normalized()
    above = towards.cross(across)
    for o, rest in cloths:
        for v, was in zip(o.data.vertices, rest):
            out = (was - HEAD) / u
            v.co = was
            o.data.attributes["maw"].data[v.index].value = 0
            if much and (o.name.startswith(("Skull", "Nape")) and out.length < 45):
                o.data.attributes["maw"].data[v.index].value = 1
                v.co = was - towards * 30 * u
            elif much:
                x, y = out.dot(across), out.dot(above) + 9
                d = hypot(x / (9 + 5 * much), y / (5 + 14 * much))
                hole = 1 - ease((d - 0.7) / 0.5)
                o.data.attributes["maw"].data[v.index].value = min(1, much * 2.5) * ease(hole * 2.6 - 0.2)
                jaw = ease((-y + 4) / 14)
                if out.dot(towards) < 0:
                    continue
                v.co = was - (towards * 27 * hole + above * 9 * jaw * (1 - hole)) * much * u
        o.data.update()


def normals():
    mat = bpy.data.materials.new("Camera XYZ")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    join = mat.node_tree.links.new
    geom = nodes.new("ShaderNodeNewGeometry")
    local = nodes.new("ShaderNodeVectorTransform")
    local.vector_type = "VECTOR"
    local.convert_from = "WORLD"
    local.convert_to = "CAMERA"
    join(geom.outputs["Normal"], local.inputs["Vector"])
    encode = nodes.new("ShaderNodeVectorMath")
    encode.operation = "MULTIPLY_ADD"
    join(local.outputs[0], encode.inputs[0])
    encode.inputs[1].default_value = (0.5, 0.5, -0.5)
    encode.inputs[2].default_value = (0.5, 0.5, 0.5)
    emit = nodes.new("ShaderNodeEmission")
    join(encode.outputs[0], emit.inputs[0])
    join(emit.outputs[0], nodes.get("Material Output").inputs[0])
    return mat


def hall():
    blocks = []
    stone = material("Basalt", (0.11, 0.098, 0.086), 6)

    def block(x, y, z, w, d, h):
        pts = [
            ((x + i * w / 2) / u, (y + j * d / 2) / u, (z + k * h / 2) / u)
            for k in (-1, 1)
            for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        ]
        blocks.append(pts)

    for j in range(-19, 10):
        for i in range(-2, 3):
            block(i * 0.55, j * 0.66, -0.09, 0.546, 0.656, 0.18)
        for i in range(10):
            for side in (-1, 1):
                block(
                    side * (1.38 + rand(-0.02, 0.02)),
                    j * 0.66 + (i % 2) * 0.33,
                    0.15 + i * 0.3,
                    0.36,
                    0.654,
                    0.294,
                )
        block(0, j * 0.66, 3.04, 2.7, 0.66, 0.12)
    faces = [
        (0, 3, 2, 1),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (1, 2, 6, 5),
        (2, 3, 7, 6),
        (3, 0, 4, 7),
    ]
    o = mesh(
        "Crypt",
        sum(blocks, []),
        [tuple(i * 8 + a for a in f) for i in range(len(blocks)) for f in faces],
        stone,
        None,
        0,
    )
    for p in o.data.polygons:
        p.use_smooth = False
    bevel = o.modifiers.new("Worn arrises", "BEVEL")
    bevel.width = 0.011
    bevel.segments = 2
    return o


def main():
    p = argparse.ArgumentParser()
    for name, value in dict(
        yaw=0.0,
        pitch=2.0,
        distance=6.0,
        fov=22.0,
        aim=1.057,
        ambient=0.18,
        strength=650.0,
        size=512,
        samples=20,
        output="stalker.png",
    ).items():
        p.add_argument("--" + name, type=type(value), default=value)
    p.add_argument("--pose", choices=list(POSES), default="stand")
    p.add_argument("--phase", type=float, default=0.0)
    p.add_argument("--light", type=float, nargs=3, default=[-1.3, -2, 3.4])
    p.add_argument("--colour", type=float, nargs=3, default=[1, 0.92, 0.83])
    p.add_argument("--normal")
    p.add_argument("--batch")
    p.add_argument("--corridor", action="store_true")
    opts = vars(
        p.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    )
    batch = opts.pop("batch")
    jobs = json.loads(Path(batch).read_text()) if batch else [{}]
    normal = normals()
    crypt = hall() if any(j.get("corridor", opts["corridor"]) for j in jobs) else None
    for job in jobs:
        if job.keys() - opts.keys():
            raise ValueError(job.keys() - opts.keys())
        a = opts | job
        near = a["pose"] == "near"
        mouth = take(a["pose"], a["phase"] if a["pose"] in STRIDE else int(a["phase"]), a["yaw"])
        view(a["yaw"], a["pitch"], a["distance"], a["fov"], a["aim"])
        light.location = a["light"]
        light.data.color = a["colour"]
        light.data.energy = a["strength"]
        bg.inputs[1].default_value = a["ambient"]
        S.cycles.samples = a["samples"]
        light.data.shadow_soft_size = 0.65
        S.render.film_transparent = not near
        rim.hide_render = not near
        bpy.context.view_layer.update()
        head = rig.pose.bones["head"]
        moved = head.matrix @ head.bone.matrix_local.inverted()
        if near or mouth:
            back = moved.inverted().to_3x3()
            gape(mouth, back @ V((0, -1, 0)), back @ V((0, 0, 1)))
        if near:
            centre = moved @ HEAD
            rim.location = centre + V((0.25, 0.14, 0.22))
            cam.location = centre + V((-0.008, -0.405, -0.029))
            cam.rotation_euler = (pi / 2, 0, 0)
            cam.data.angle = radians(61)
            light.location = centre + V((-0.245, -0.41, -0.31))
            light.data.color = (1, 0.48, 0.19)
            light.data.energy = 18
            light.data.shadow_soft_size = 0.085
            bg.inputs[1].default_value = 0
        if crypt and near:
            crypt.hide_viewport = crypt.hide_render = True
        if crypt and not near:
            crypt.hide_viewport = crypt.hide_render = not a["corridor"]
            light.data.shadow_soft_size = 0.12 if a["corridor"] else 0.65
        render(a["output"], a["size"])
        if a["normal"]:
            layer = bpy.context.view_layer
            layer.material_override = normal
            S.view_settings.view_transform = "Raw"
            S.cycles.samples = 4
            render(a["normal"], a["size"])
            S.view_settings.view_transform = "AgX"
            layer.material_override = None


main()
