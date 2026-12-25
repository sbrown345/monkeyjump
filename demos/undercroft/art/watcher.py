import bpy, sys, argparse, json, time, random
from pathlib import Path
from math import *
from mathutils import Vector as V, Matrix as M, Euler
from bpy_extras.object_utils import world_to_camera_view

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


def mesh(name, pts, faces, mat, bone=None, sub=1, thick=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata([V(p) * u for p in pts], [], faces)
    data.materials.append(mat)
    o = bpy.data.objects.new(name, data)
    link(o)
    data.polygons.foreach_set("use_smooth", [True] * len(faces))
    if sub:
        a = o.modifiers.new("Silk", "SUBSURF")
        a.levels = a.render_levels = sub
    if thick:
        o.modifiers.new("Weft", "SOLIDIFY").thickness = u * thick
    return o


def grid(name, rows, mat, bone=None, sub=1, thick=0, loop=True, cap=False):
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


def tube(name, path, mat, bone=None, n=12, sub=2):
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


skin = material("Waxen", (0.80, 0.60, 0.46), 30)
sleeve = [material(f"Waxen {i}", tuple(c * k for c in (0.80, 0.60, 0.46)), 30) for i, k in enumerate((0.8, 0.4, 0.16, 0.05, 0.01, 0))]
for m in sleeve:
    m.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0
cloth = material("Funeral crepe", (0.030, 0.026, 0.026), 40)
hair = material("Black mane", (0.030, 0.021, 0.015), 45)
wire = material("Burnished brass", (0.79, 0.45, 0.15), 18)
void = material("Under the veil", (0, 0, 0))
for mat, metal, rough, spec in [
    (wire, 0.72, 0.31, 0.5),
    (hair, 0.08, 0.46, 0.42),
    (cloth, 0, 0.82, 0.24),
    (void, 0, 1, 0),
]:
    bs = mat.node_tree.nodes["Principled BSDF"]
    for key, val in [
        ("Metallic", metal),
        ("Roughness", rough),
        ("Specular IOR Level", spec),
    ]:
        bs.inputs[key].default_value = val

def hands(s, p):
    lean, spread = p["lean"], p["hands"]
    sway, lift = p["sway"](0.45) * 8, p["lift"]

    def limb(name, path, stuff=skin):
        tube(
            name,
            [(s * x + sway, y - lean - (0 if spread else 13), z - lean * 0.43 + lift, *r) for x, y, z, *r in path],
            stuff,
        )

    if spread:
        x, depth, z = spread["x"], spread["ahead"], spread["up"] + 6 * s
        curl = spread["curl"]
        y = -depth
        # The arms fade into the dark under the veil.
        wrist, elbow = V((x, y + 5, z)), V((26, -18, min(430, z - 20)))
        for i, shade in enumerate(sleeve):
            a, b = wrist.lerp(elbow, i / 6), wrist.lerp(elbow, (i + 1.25) / 6)
            limb("Forearm", [(*a, 8 + i * 0.6), (*a.lerp(b, 0.5), 8.4 + i * 0.6), (*b, 8.6 + i * 0.6)], shade)
        limb(
            "Palm",
            [
                (x, y + 23, z - 13, 7, 6),
                (x, y + 9, z - 5, 9, 7),
                (x, y, z, 15, 8),
                (x, y - 3, z + 13, 17, 7),
                (x, y - 6, z + 17, 14, 5),
            ],
        )
        for i in range(4):
            a = (i - 1.5) * 7
            h = [30, 34, 29, 24][i]

            def finger(t, r):
                bend = curl + p["twitch"] * sin(i * 2.1 + s + p["beat"] * tau)
                return (
                    x + a + (i - 1.2) * 9 * t + t * t,
                    y - 4 - 17 * t - (9 + 13 * bend) * t**3,
                    z + 11 + h * t * (1 - 0.2 * bend) - (6 + i + 18 * bend) * t**3 - 2 * i * i * t,
                    r,
                )

            limb(
                "Grasp",
                [
                    finger(t, r)
                    for t, r in [
                        (0, 4.4),
                        (0.19, 3.1),
                        (0.43, 2.6),
                        (0.48, 3.5),
                        (0.54, 3),
                        (0.7, 2.2),
                        (0.76, 2.9),
                        (0.9, 2.1),
                        (1, 2.3),
                        (1.03, 0.6),
                    ]
                ],
            )
        limb(
            "Thumb",
            [
                (x - 4, y + 2, z - 4, 7),
                (x - 14, y - 4, z, 6),
                (x - 21, y - 13, z + 1, 4),
                (x - 27, y - 19, z + 5, 4),
                (x - 30, y - 29, z + 6, 3),
                (x - 29, y - 31, z + 5, 1),
            ],
        )
    else:
        limb(
            "Prayer",
            [
                (42, -13, 393, 12),
                (32, -47, 406, 9),
                (22, -65, 427, 7),
                (12, -70, 438, 5),
                (9, -71, 446, 6),
                (9, -72, 463, 7, 11),
                (9, -72, 471, 5, 10),
            ],
        )
        for i in range(4):
            z = 473 - i * 5.4 + 1.35 * s
            y = -72 - 2 * i - 5 * p["twitch"] * max(0, sin(p["beat"] * tau + i * 1.3 + s))
            limb(
                "Interlocked",
                [
                    (10, y + 5, z - 5, 3),
                    (12, y, z - 2, 3.2),
                    (9, y - 5, z + 1, 2.4),
                    (2, y - 9, z + 6, 3.1),
                    (-2, y - 10, z + 6, 2.7),
                    (-9, y - 11, z + 1, 2.25),
                    (-12, y - 10, z - 2, 1),
                ],
            )
        limb(
            "Thumb",
            [(11, -67, 451, 4), (7, -64, 462, 4), (3, -66, 473, 3), (0, -71, 477, 2)],
        )
        for i in (-1, 1):
            limb(
                "Sinew",
                [
                    (32 + i * 3, -54, 408, 1),
                    (17 + i * 2, -73, 433, 1.3),
                    (10 + i * 3, -77, 442, 0.7),
                    (9 + i * 3, -80, 458, 0.4),
                ],
            )


def glide(t):
    """Nothing steps. It leans from side to side, the hem and the hair follow late, and the train drags."""
    return dict(beat=t, sway=lambda late: 3.2 * sin(tau * (t - 0.24 * late)), trail=22, lift=3.5 * cos(2 * tau * t), twitch=0.8)


def rush(t):
    return dict(beat=t, sway=lambda late: 2.4 * sin(tau * (t - 0.3 * late)), trail=92, lift=5 * cos(2 * tau * t), lean=58 + 7 * sin(tau * t), part=0.42 + 0.06 * sin(tau * t),
                hands=dict(x=62 + 8 * sin(tau * t), ahead=148 + 16 * cos(tau * t), up=482 + 12 * sin(tau * t + 1), curl=0.5), twitch=0.5, stream=0.8)


REST = dict(beat=0.0, sway=lambda late: 0, trail=0, lift=0, lean=0, part=0, turn=0, hands=None, twitch=0, stream=0, flare=0)
SEARCH = [
    dict(turn=-0.62, part=0.30, lean=10, lift=4, hands=dict(x=37, ahead=66, up=508, curl=0.6), sway=lambda late: -1.4 * (1 - late), beat=0.1, twitch=0.4),
    dict(turn=0, part=0.20, lean=16, lift=1, hands=dict(x=30, ahead=68, up=500, curl=0.9), beat=0.4, twitch=0.4),
    dict(turn=0.62, part=0.30, lean=10, lift=4, hands=dict(x=37, ahead=66, up=508, curl=0.6), sway=lambda late: 1.4 * (1 - late), beat=0.7, twitch=0.4),
]
STARE = [
    dict(part=0.30, lean=-6, lift=10, twitch=0.6, beat=0.2),
    dict(part=0.40, lean=16, lift=16, hands=dict(x=46, ahead=96, up=476, curl=0.4), twitch=0.5, beat=0.6),
]
LUNGE = [
    dict(part=0.34, lean=30, lift=-34, hands=dict(x=50, ahead=106, up=440, curl=1.0), flare=0.5),
    dict(part=0.44, lean=-4, lift=26, hands=dict(x=88, ahead=74, up=536, curl=0.7), flare=0.8),
    dict(part=0.56, lean=-20, lift=62, hands=dict(x=112, ahead=62, up=604, curl=0.2), flare=1.0),
    dict(part=0.58, lean=48, lift=34, hands=dict(x=108, ahead=122, up=566, curl=0.1), flare=1.1),
    dict(part=0.60, lean=99, lift=0, hands=dict(x=90, ahead=167, up=478, curl=0.0), flare=1.0),
]
# The view of the player it has caught, whose hands close in while its hair opens.
NEAR = [
    dict(part=0.30, lean=80, hands=dict(x=74, ahead=122, up=470, curl=0.0), flare=1.0),
    dict(part=0.46, lean=90, hands=dict(x=62, ahead=134, up=482, curl=0.0), flare=1.0),
    dict(part=0.58, lean=99, hands=dict(x=57, ahead=147, up=488, curl=0.1), flare=1.0),
    dict(part=0.70, lean=108, hands=dict(x=51, ahead=160, up=490, curl=0.45), flare=1.0),
]
POSES = {
    "stand": lambda phase, yaw: {},
    "walk": lambda phase, yaw: glide(phase),
    "chase": lambda phase, yaw: rush(phase),
    "search": lambda phase, yaw: SEARCH[phase],
    # Only the hair comes round and opens, on whichever side the one who looks is.
    "glare": lambda phase, yaw: dict(turn=radians((yaw + 180) % 360 - 180), part=0.30, lift=9),
    "stare": lambda phase, yaw: STARE[phase],
    "lunge": lambda phase, yaw: LUNGE[phase],
    "near": lambda phase, yaw: NEAR[phase],
}
GAITS = ("walk", "chase")


def build(p):
    """Models it in a pose. Returns where its eyes are, in metres."""
    rng.seed(81)
    lean, sway, turn, lift = p["lean"], p["sway"], p["turn"], p["lift"]
    beat = p["beat"] * tau
    rows = []
    for j in range(55):
        t = j / 54
        row = []
        for i in range(360):
            q = tau * i / 360
            a = q + 0.025 * sin(8 * q + 4 * t) + 0.035 * sin(3 * t + q) + sway(1 + t) * 0.14 * t
            folds = (
                6 * sin(24 * a)
                + 3 * sin(51 * a + 3 * t)
                + 1.5 * sin(82 * a)
                + 2 * sin(9 * q)
            )
            r = 54 + 35 * t + 57 * t**12 + (1 + t) * folds + rand(-0.85, 0.85)
            row.append(
                (
                    r * sin(q) + sway(1 + 2 * t) * (8 - 17 * t),
                    -r * 0.79 * cos(q) + t**9 * 34 + p["trail"] * t**3 * (0.55 - 0.45 * cos(q)) - lean * (1 - t) * 0.55,
                    (425 + lift) * (1 - t) ** 1.48 + (2 + 2 * sin(q * 17)) * t**6,
                )
            )
        rows.append(row)
    grid("Train", rows, cloth, sub=1, cap=False)

    def point(q, t, out=0):
        fall = t * t * (2 - t)
        drift = sway(1.6 * t) * (6 - 20 * t * t)
        angle = q + 0.026 * sin(7 * t + 6 * q) + 0.013 * sin(21 * q + 14 * t)
        angle += copysign(p["part"] * min(1, 3 * t * t) * (1 - abs(q) / pi) ** 2, q)
        crimp = (
            2.6 * sin(26 * q + 4 * t)
            + 1.5 * sin(59 * q - 6 * t)
            + 2 * sin(q * 13 + 7 * t)
        )
        r = (
            30 * sin(min(1, t * 4.1) * pi / 2)
            + 86 * fall**0.73
            + min(1, t * 6) * (crimp + out)
            + p["flare"] * 43 * fall
        )
        z = (
            608
            - 328 * fall
            + (13 * cos(2 * q) + 8 * sin(9 * q) + 7 * sin(21 * q)) * t**3
            - lean * 0.43
            + lift
            + p["stream"] * 46 * t**3
        )
        return V(
            (
                drift + r * sin(angle + turn),
                -r * (0.79 + 0.21 * (1 - t)) * cos(angle + turn) - lean * (1 - 0.76 * t * t) + (0.7 * p["trail"] + 60 * p["stream"]) * t**3,
                z,
            )
        )

    aside, ahead = sin(turn), -cos(turn)
    tube(
        "Absence",
        [
            (sway(0.5) * 5, -lean * 0.42, 329, 53),
            (sway(0.3) * 5, -lean * 0.79, 429 + lift - lean * 0.43, 60),
            (sway(0.1) * 5, -lean, 532 + lift - lean * 0.43, 38),
            (sway(0) * 5, -lean, 599 + lift - lean * 0.43, 21),
        ],
        void,
    )
    for s in [-1, 1]:
        grid(
            "Felt",
            [
                [
                    point(s * pi * (i + 0.001) / 180, j / 50 * 0.94, -4)
                    for i in range(181)
                ]
                for j in range(51)
            ],
            hair,
            loop=False,
        )
        hands(s, p)
    for layer, count in enumerate([800, 1850]):
        for i in range(count):
            if i % 80 == 0:
                data = bpy.data.curves.new("Horsehair", "CURVE")
                data.dimensions = "3D"
                data.bevel_depth = u * [1.17, 0.35][layer]
                data.bevel_resolution = 0
                data.materials.append(hair)
                link(bpy.data.objects.new(["Locks", "Flyaways"][layer], data))
            q = (i + 0.5) * tau / count - pi
            length = rand(0.92, 1.02 + layer * 0.06)
            phase = rand(0, tau)
            out = rand(-3, 3) + layer * rand(1, 5)
            spline = data.splines.new("POLY")
            spline.points.add(47)
            coords = []
            radii = []
            for j in range(48):
                t = length * j / 47
                fray = layer * (0.55 + 4 * t**5)
                v = point(q, t, out + sin(phase + 18 * t) * 2)
                v += V((sin(phase + 22 * t) * fray, cos(phase + 25 * t) * fray, 0)) + V(
                    [rand(-1, 1) * fray for _ in range(3)]
                )
                coords.extend((*(v * u), 1))
                radii.append(
                    min(1, (48 - j) * 0.14) * (0.68 + 0.32 * sin(phase + 7 * t) ** 2)
                )
            spline.points.foreach_set("co", coords)
            spline.points.foreach_set("radius", radii)
    for i, q in enumerate(
        [
            -0.72,
            0.68,
            1.06,
            -1.19,
            -0.55,
            0.35,
            1.28,
            -0.1,
            1.82,
            -1.95,
            2.42,
            -2.52,
            2.94,
            -2.86,
            2.07,
            -2.17,
        ]
    ):
        t = [0.41, 0.34, 0.52, 0.62, 0.87, 0.82, 0.75, 0.72][i % 8]
        c = point(q, t, 10)
        if p["sway"](0):
            c += V((7 * sin(beat - 2.2 + i * 0.35), 2 * sin(2 * beat + i), 3 * cos(2 * beat + i * 0.35)))
        axis = V((cos(q), sin(q), rand(-0.28, 0.28)))
        tube(
            "Votive",
            [
                (
                    *(
                        c
                        + axis * 5.2 * sin(j * pi / 16)
                        + V((0, 1.3, 6)) * cos(j * pi / 16)
                    ),
                    0.83,
                )
                for j in range(34)
            ],
            wire,
            n=7,
            sub=1,
        )
        tube(
            "Tie",
            [(*point(q, t - 0.06, 4), 1), (*(c + V((0, 0, 5))), 0.9)],
            hair,
            sub=0,
        )
    eyes = []
    for s in [-1, 1]:
        x = sway(0) * 5 + 44 * aside - s * 13 * ahead
        y = -lean + 44 * ahead + s * 13 * aside
        z = 527 + lift - lean * 0.43
        eyes.append(V((x, y, z)) * u)
    return eyes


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
        output="watcher.png",
    ).items():
        p.add_argument("--" + name, type=type(value), default=value)
    p.add_argument("--pose", choices=list(POSES), default="stand")
    p.add_argument("--phase", type=float, default=0.0)
    p.add_argument("--light", type=float, nargs=3, default=[-1.3, -2, 3.4])
    p.add_argument("--colour", type=float, nargs=3, default=[1, 0.92, 0.83])
    p.add_argument("--shine")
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
    rim = bpy.data.objects.new(
        "Lantern return", bpy.data.lights.new("Reflection", "POINT")
    )
    link(rim)
    rim.data.color = (1, 0.5, 0.21)
    rim.data.shadow_soft_size = 0.38
    fibres = bpy.data.collections.new("Rim receivers")
    rim.light_linking.receiver_collection = fibres
    bounce = rim.copy()
    bounce.data = rim.data.copy()
    bounce.name = "Stone return"
    link(bounce)
    bounce.location = (0.91, 0.21, 0.99)
    made, model, eyes, shine = None, set(), [], {}
    for job in sorted(jobs, key=lambda j: (j.get("pose", ""), j.get("phase", 0))):
        if job.keys() - opts.keys():
            raise ValueError(job.keys() - opts.keys())
        a = opts | job
        phase = a["phase"] if a["pose"] in GAITS else int(a["phase"])
        # The hair follows whoever looks, so that pose is another one from each side.
        want = (a["pose"], phase, a["yaw"] if a["pose"] == "glare" else 0)
        if want != made:
            for ob in model:
                data = ob.data
                bpy.data.objects.remove(ob)
                (bpy.data.curves if isinstance(data, bpy.types.Curve) else bpy.data.meshes).remove(data)
            before = set(S.objects)
            pose = REST | POSES[a["pose"]](phase, a["yaw"])
            eyes = build(pose)
            model, made = set(S.objects) - before, want
            for ob in model:
                if ob.data.materials[0] in (hair, cloth, wire):
                    fibres.objects.link(ob)
        view(a["yaw"], a["pitch"], a["distance"], a["fov"], a["aim"])
        light.location = a["light"]
        light.data.color = a["colour"]
        light.data.energy = a["strength"]
        bg.inputs[1].default_value = a["ambient"]
        S.cycles.samples = a["samples"]
        light.data.shadow_soft_size = 0.12 if a["corridor"] else 0.65
        if crypt:
            crypt.hide_viewport = crypt.hide_render = not a["corridor"]
        near = a["pose"] == "near"
        bounce.data.energy = a["strength"] * 1.15 if a["corridor"] and not near else 0
        if near and crypt:
            crypt.hide_viewport = crypt.hide_render = True
        angle = radians(a["yaw"])
        rim.location = (
            -0.82 * cos(angle) - 0.38 * sin(angle),
            0.38 * cos(angle) - 0.82 * sin(angle),
            1.94,
        )
        rim.data.energy = a["strength"] * (2.25 if a["corridor"] else 3.4)
        S.render.film_transparent = not near
        if near:
            cam.location = (0, -1.245, 1.588)
            cam.rotation_euler = (pi / 2, 0, 0)
            cam.data.angle = radians(64)
            light.location = (-0.43, -1.15, 1.17)
            light.data.color = (1, 0.48, 0.19)
            light.data.energy = 17
            light.data.shadow_soft_size = 0.08
            rim.location = (0.61, -0.12, 2.1)
            rim.data.energy = 190
            bg.inputs[1].default_value = 0
        render(a["output"], a["size"])
        bpy.context.view_layer.update()
        if cos(angle - pose["turn"]) > 0.23:
            seen = [world_to_camera_view(S, cam, v) for v in eyes]
            shine[Path(a["output"]).stem] = sorted([round(v.x, 4), round(1 - v.y, 4)] for v in seen)
        if a["normal"]:
            layer = bpy.context.view_layer
            layer.material_override = normal
            S.view_settings.view_transform = "Raw"
            S.cycles.samples = 4
            render(a["normal"], a["size"])
            S.view_settings.view_transform = "AgX"
            layer.material_override = None
    if opts["shine"]:
        Path(opts["shine"]).write_text(json.dumps(shine))


main()
