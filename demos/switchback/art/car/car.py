"""Build and photograph the coupe in Blender 5."""

import argparse
import functools
import itertools
import json
import operator
import sys
import time
from math import cos, exp, pi, radians, sin, sqrt, tau
from pathlib import Path

import bpy
from mathutils import Euler, Vector

here = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
link = scene.collection.objects.link


def obj(name, data=None):
    o = bpy.data.objects.new(name, data)
    link(o)
    return o


def rgb(hexcode):
    return tuple((v / 255) ** 2.2 for v in bytes.fromhex(hexcode.lstrip("#"))) + (1,)


def shader(m):
    return m.node_tree.nodes["Principled BSDF"].inputs


def mat(name, color, metal=0, rough=0.32, coat=0, glow=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = rgb(color)
    for k, v in [
        ("Base Color", rgb(color)),
        ("Metallic", metal),
        ("Roughness", rough),
        ("Coat Weight", coat),
        ("Coat Roughness", 0.16),
        ("Emission Color", rgb(color)),
        ("Emission Strength", glow),
    ]:
        shader(m)[k].default_value = v
    return m


paint = mat("Paint", "c4c4c4", 0.8, 0.3, 1)
shader(paint)["Coat Roughness"].default_value = 0.04
shader(paint)["Coat IOR"].default_value = 1.9
glass = mat("Smoke", "0c0d12", 0, 0.05)
shader(glass)["Specular IOR Level"].default_value = 0.8


def node(m, kind, x, y, **values):
    tree = m.node_tree
    n = tree.nodes.new("ShaderNode" + kind)
    n.location = (x, y)
    for k, v in values.items():
        if isinstance(v, bpy.types.NodeSocket):
            tree.links.new(v, n.inputs[k])
        else:
            n.inputs[k].default_value = v
    return n


def connect(m, key, out):
    m.node_tree.links.new(out, shader(m)[key])


flake = node(paint, "TexNoise", -950, 0, Vector=node(paint, "TexCoord", -1200, 0).outputs["Object"], Scale=710, Detail=2)
connect(paint, "Normal", node(paint, "Bump", -420, -100, Height=flake.outputs["Fac"], Strength=0.05, Distance=0.00012).outputs[0])
rubber = mat("Tyres", "4c4b50", 0, 0.62)
carbon = mat("Satin carbon", "15141a", 0.055, 0.46)
shader(carbon)["Specular IOR Level"].default_value = 0.11
black = mat("Graphite", "121215", 0.1, 0.42)
void = mat("Recess", "08080a", 0, 0.74)
silver = mat("Forged alloy", "b9b7b8", 0.9, 0.3)
tail = mat("Brake", "ff0c06", 0, 0.35, 0, 2)
steel = mat("Rotor", "57565a", 0.59, 0.39)
bronze = mat("Titanium", "dfbc94", 0.86, 0.23)
white = mat("Ice", "dcf0ff", 0.3, 0.19, 0, 2.4)
body = obj("Sprung mass")
steering = []


def mesh(name, m, pts, faces, sub=0, bevel=0, parent=body):
    data = bpy.data.meshes.new(name)
    data.from_pydata(pts, [], faces)
    data.materials.append(m)
    o = obj(name, data)
    o.parent = parent
    for f in data.polygons:
        f.use_smooth = not bevel
    if sub:
        mod = o.modifiers.new("Fairing", "SUBSURF")
        mod.levels = mod.render_levels = sub
    if bevel:
        mod = o.modifiers.new("Roundover", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.harden_normals = True
        o.modifiers.new("Flats", "WEIGHTED_NORMAL")
    return o


def loft(name, m, rows, sub=2, closed=False, cap=False, **kw):
    n = len(rows[0])
    pts = functools.reduce(operator.iadd, rows, [])
    faces = []
    for i in range(0, len(pts) - n, n):
        for j in range(n if closed else n - 1):
            k = (j + 1) % n
            faces.append((i + j, i + k, i + k + n, i + j + n))
    if cap:
        faces.extend([tuple(reversed(range(n))), tuple(range(len(pts) - n, len(pts)))])
    return mesh(name, m, pts, faces, sub, **kw)


def orbit(yaw, pitch):
    return Euler((radians(90 - pitch), 0, radians(90 - yaw)))


def guides():
    c = bpy.data.collections.new("Blueprints • enable to trace")
    scene.collection.children.link(c)
    for name, w, y, p in [
        ("side", 4.76, 90, 0),
        ("rear", 2.5, 0, 0),
        ("front", 2.55, 180, 0),
        ("top", 4.76, 90, 90),
        ("quarter", 4, 25, 4),
    ]:
        o = bpy.data.objects.new(name, None)
        c.objects.link(o)
        o.empty_display_type = "IMAGE"
        o.data = bpy.data.images.load(str(here / "guides" / f"{name}.png"))
        o.data.pack()
        o.empty_display_size = w
        o.rotation_euler = orbit(y, p)
        o.location = Vector((0, 0, 0.71)) + o.rotation_euler.to_matrix() @ Vector((0, 0, -2.8))
        o.empty_image_depth = "BACK"
        o.color[3] = 0.5
        o.use_empty_image_alpha = True
    c.hide_viewport = True


guides()
axles = (-1.30, 1.49)
# Of a tyre, and how far out the middle of its tread is, front and rear.
WHEELS = ((0.435, 0.9), (0.465, 0.985))
# Station, half beam, deck, fender crown, sweep at the corners, sill.
stations = [
    (-2.236, 0.85, 0.434, 0.438, 0.174, 0.147),
    (-2.225, 0.937, 0.483, 0.503, 0.155, 0.14),
    (-2.17, 0.99, 0.535, 0.615, 0.102, 0.14),
    (-2.05, 1.025, 0.606, 0.749, 0.069, 0.14),
    (-1.86, 1.042, 0.691, 0.852, 0.025, 0.14),
    (-1.7, 1.054, 0.766, 0.905, 0, 0.14),
    (-1.49, 1.061, 0.816, 0.94, 0, 0.14),
    (-1.30, 1.061, 0.851, 0.95, 0, 0.14),
    (-1.08, 1.049, 0.893, 0.945, 0, 0.14),
    (-0.87, 1.027, 0.918, 0.935, 0, 0.14),
    (-0.68, 1.004, 0.909, 0.896, 0, 0.14),
    (-0.36, 0.992, 0.897, 0.873, 0, 0.14),
    (0.09, 0.985, 0.893, 0.88, 0, 0.14),
    (0.39, 0.994, 0.899, 0.903, 0, 0.14),
    (0.66, 1.025, 0.905, 0.954, 0, 0.14),
    (0.91, 1.075, 0.914, 1.018, 0, 0.14),
    (1.18, 1.117, 0.922, 1.058, 0, 0.14),
    (1.43, 1.132, 0.924, 1.07, 0, 0.14),
    (1.68, 1.126, 0.913, 1.055, 0, 0.156),
    (1.88, 1.112, 0.892, 1.015, -0.01, 0.44),
    (2.035, 1.1, 0.876, 0.967, -0.045, 0.52),
    (2.157, 1.075, 0.86, 0.92, -0.09, 0.56),
    (2.219, 1.02, 0.85, 0.878, -0.13, 0.575),
    (2.236, 0.95, 0.838, 0.839, -0.174, 0.585),
]


def bumper(end, z):
    if end == 1:
        return 0.015 * exp(-(((z - 0.47) / 0.092) ** 2)) - 0.031 * max(0, (0.367 - z) / 0.19) ** 2
    return -0.018 * exp(-(((z - 0.16) / 0.058) ** 2))


rows = []
for x, w, h, c, s, b in stations:
    nose = max(0, min(1, (-x - 0.79) / 0.45))
    rear = max(0, min(1, (x - 0.12) / 1.05))
    edge = max(0, (abs(x) - 1.91) / 0.326)
    scoop = exp(-(((x - 0.45) / 0.46) ** 4))

    def point(u, z):
        curl = 0.03 * rear * max(0, (x - 1.69) / 0.55) ** 0.55 * max(0, (0.47 - z) / 0.25) ** 2
        return x + s * u**4 - curl * u**4 + edge * bumper(1 if x > 0 else -1, z), w * u - curl, z

    def side(u, f):
        return point(u, b + (c - b) * f)

    half = [
        point(0.36, h - 0.004),
        point(0.492, h - 0.014 - 0.025 * nose),
        point(0.527, h - 0.015 - 0.026 * nose),
        point(0.575, h - 0.012 + 0.006 * nose),
        point(0.723 + 0.048 * rear, c - 0.017),
        point(0.834, c + 0.015),
        point(0.922, c - 0.012),
        side(0.977, 0.905),
        side(0.999, 0.806),
        side(1, 0.674),
        side(0.994, 0.572),
        side(0.991 - 0.006 * edge, 0.544 - 0.027 * edge),
        side(0.978 - 0.095 * scoop, 0.51 - 0.076 * edge),
        side(0.965 - 0.126 * scoop - 0.021 * edge, 0.245 + 0.046 * edge),
        side(0.963 - 0.065 * scoop - 0.053 * edge, 0.112 + 0.04 * edge),
        side(0.963 - 0.115 * edge, 0.036 + 0.017 * edge),
        side(0.921 - 0.125 * edge, 0),
    ]
    rows.append([(u, -y, z) for u, y, z in reversed(half)] + [point(0, h)] + half)
n = len(rows[0])
pts = functools.reduce(operator.iadd, rows, [])
faces = [(i, i + n, i + n + 1, i + 1) for i in range(len(pts) - n) if i % n != n - 1]
for end, base in [(-1, 0), (1, len(pts) - n)]:
    prev = list(range(base + 11, base + 24))
    for j in range(7, 18):
        x, w, z = pts[base + 17 + j]
        curr = [base + 17 - j]
        for k in range(-5, 6):
            u = [0, 0.21, 0.44, 0.65, 0.82, 0.94][abs(k)] * (-1 if k < 0 else 1)
            y = w * u
            depth = 2.236 - 0.174 * abs(y / (0.95 if end == 1 else 0.85)) ** 4
            curr.append(len(pts))
            pts.append((end * depth + bumper(end, z), y, z))
        curr.append(base + 17 + j)
        for a, b, c, d in zip(prev, prev[1:], curr[1:], curr):
            faces.append((a, b, c, d) if end < 0 else (d, c, b, a))
        prev = curr
shell = mesh("Coachwork", paint, pts, faces, 3)
# Cut the arches after fairing to keep the belt line independent of wheel travel.
for a, s in itertools.product(axles, [-1, 1]):
    tall = WHEELS[a > 0][0]
    lip = tall + 0.022
    arch = [(lip * cos(pi * i / 64), tall + lip * sin(pi * i / 64)) for i in range(65)] + [(-lip, -0.2), (lip, -0.2)]
    cutter = loft(
        "Wheel clearance",
        void,
        [[(a + x, s * 1.065 + y, z) for x, z in arch] for y in [0.365, -0.365]],
        0,
        True,
        True,
    )
    cutter.hide_render = True
    cutter.hide_set(True)
    cut = shell.modifiers.new("Arch", "BOOLEAN")
    cut.operation = "DIFFERENCE"
    cut.solver = "FLOAT"
    cut.object = cutter
shell.modifiers.new("Return lip", "SOLIDIFY").thickness = 0.02
bpy.context.view_layer.objects.active = shell
shell.select_set(True)
bpy.ops.object.convert(target="MESH")
for cutter in [o for o in scene.objects if o.name.startswith("Wheel clearance")]:
    bpy.data.objects.remove(cutter, do_unlink=True)
bpy.context.view_layer.update()
# x, roof height, width at roof corner, belt width, belt height
cabin = [
    (-1.13, 0.79, 0.42, 0.57, 0.898),
    (-0.96, 0.977, 0.55, 0.745, 0.895),
    (-0.78, 1.07, 0.596, 0.82, 0.9),
    (-0.42, 1.254, 0.576, 0.833, 0.91),
    (-0.19, 1.375, 0.56, 0.83, 0.924),
    (0.05, 1.418, 0.55, 0.823, 0.93),
    (0.36, 1.43, 0.552, 0.818, 0.944),
    (0.68, 1.405, 0.56, 0.81, 0.956),
    (0.88, 1.36, 0.57, 0.794, 0.965),
    (1.23, 1.23, 0.574, 0.746, 0.97),
    (1.62, 1.086, 0.55, 0.682, 0.965),
    (1.86, 0.99, 0.51, 0.63, 0.932),
    (1.97, 0.908, 0.48, 0.55, 0.9),
]
canopy = []
for x, h, r, w, b in cabin:
    h = 0.87 + (h - 0.9) * 0.948
    b -= 0.05
    r *= 1.046
    half = [
        (x, r * 0.68, h - 0.008),
        (x, r * 0.95, h - 0.033),
        (x, r, h - 0.063),
        (x, r + 0.045, h - 0.097),
        (x, w - 0.04, b + 0.055),
        (x, w, b + 0.008),
        (x, w + 0.028, b - 0.05),
    ]
    canopy.append([(a, -y, z) for a, y, z in reversed(half)] + [(x, 0, h)] + half)
loft("Greenhouse", paint, canopy)
for a in axles:
    for s in [-1, 1]:
        hub = obj("Upright")
        tall, out = WHEELS[a > 0]
        hub.location = (a, s * out, tall)
        big, wide = tall / 0.421, 1 if a < 0 else 1.12
        hub.scale = (big, wide, big)
        if a < 0:
            steering.append(hub)

        def lathe(name, m, profile, s=s, hub=hub):
            loft(
                name,
                m,
                [
                    [(r * cos(i * tau / 64), s * y, r * sin(i * tau / 64)) for i in range(64)]
                    for r, y in profile
                ],
                1,
                True,
                parent=hub,
            )

        lathe(
            "Tyre",
            rubber,
            [
                (0.31, -0.15),
                (0.406, -0.15),
                (0.421, -0.115),
                (0.421, 0.114),
                (0.408, 0.15),
                (0.368, 0.16),
                (0.31, 0.145),
            ],
        )
        lathe(
            "Barrel",
            black,
            [(0, -0.15), (0.33, -0.15), (0.33, 0.135), (0.314, 0.14), (0.31, -0.1), (0, -0.1)],
        )
        lathe(
            "Polished rim",
            silver,
            [(0.302, 0.11), (0.305, 0.14), (0.313, 0.156), (0.329, 0.155), (0.335, 0.148), (0.34, 0.128)],
        )
        lathe("Brake rotor", steel, [(0, 0.072), (0.258, 0.072), (0.26, 0.052), (0, 0.052)])
        lathe("Hub", silver, [(0, 0.14), (0.086, 0.14), (0.092, 0.108), (0.08, 0.07)])
        lathe("Centre", black, [(0, 0.142), (0.047, 0.142), (0.047, 0.138)])
        for i in range(5):
            angle = tau * i / 5

            def spoke(r, u, d, angle=angle, s=s):
                return (r * sin(angle) + u * cos(angle), s * d, r * cos(angle) - u * sin(angle))

            loft(
                "Spoke",
                silver,
                [
                    [
                        spoke(r, u, d)
                        for u, d in [
                            (-w, y - 0.043),
                            (-w, y),
                            (-w * 0.76, y + 0.006),
                            (w * 0.76, y + 0.006),
                            (w, y),
                            (w, y - 0.043),
                        ]
                    ]
                    for r, w, y in [
                        (0.048, 0.058, 0.134),
                        (0.084, 0.055, 0.13),
                        (0.135, 0.034, 0.135),
                        (0.25, 0.029, 0.15),
                        (0.293, 0.033, 0.15),
                        (0.32, 0.047, 0.144),
                        (0.329, 0.05, 0.14),
                    ]
                ],
                2,
                True,
                True,
                parent=hub,
            )
            lathe_pts = [
                [spoke(0.065 + 0.011 * cos(t * tau / 12), 0.011 * sin(t * tau / 12), d) for t in range(12)]
                for d in (0.136, 0.145)
            ]
            loft("Lug", black, lathe_pts, 0, True, True, parent=hub)


def spline(rows, t):
    i = int(t)
    f = t - i
    weights = ((1 - f) ** 3, 4 - 6 * f * f + 3 * f**3, 1 + 3 * f + 3 * f * f - 3 * f**3, f**3)
    return tuple(
        sum(w * rows[max(0, min(i + j - 1, len(rows) - 1))][k] / 6 for j, w in enumerate(weights))
        for k in range(len(rows[0]))
    )


def tube(name, m, pts, r, loop=False, parent=body):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = r
    curve.bevel_resolution = 3
    path = curve.splines.new("POLY")
    path.points.add(len(pts) - 1)
    for p, v in zip(path.points, pts):
        p.co = (*v, 1)
    path.use_cyclic_u = loop
    curve.materials.append(m)
    o = obj(name, curve)
    o.parent = parent
    return o


def patch(name, m, grid, seal=0.009):
    surface = loft(name, m, grid, 0)
    if seal:
        tube(
            name + " • gasket",
            black,
            grid[0] + [r[-1] for r in grid[1:-1]] + grid[-1][::-1] + [r[0] for r in grid[-2:0:-1]],
            seal,
            True,
        )
    return surface


def steps(n):
    return [i / n for i in range(n + 1)]


def pane(t, u):
    r = [spline(row, 7 + u) for row in canopy]
    x, y, z = spline(r, t)
    return (x, y * 1.009, z + 0.006)


for rear in (False, True):
    grid = []
    for v in steps(32):
        row = []
        for f in steps(44):
            q = 2 * f - 1
            u = q * ((2.08 + 0.98 * v if rear else 3.62 - 1.47 * v) - 0.23 * abs(2 * v - 1) ** 8)
            a, b = (
                (7.06 + 0.27 * q**4, 10.98 - 0.26 * q**6)
                if rear
                else (0.72 + 0.92 * q * q, 3.97 - 0.26 * q**4)
            )
            row.append(pane(a + (b - a) * v, u))
        grid.append(row)
    patch("Backlight" if rear else "Windshield", glass, grid)
for s in [-1, 1]:
    grid = []
    for f in steps(60):
        t = 2.34 + 6.83 * f
        ease = (1 - (1 - f) ** 3.3) * (1 - f**5)
        lo = 5.32 - 2.42 * ease**0.67
        hi = 5.32 + 0.36 * ease
        grid.append([pane(t, s * (lo + (hi - lo) * v)) for v in steps(16)])
    patch("Side glass", glass, grid, 0.012)
    tube("Division", black, grid[41], 0.014)


def fascia(end, y, z):
    w = 0.95 if end == 1 else 0.85
    bow = 0.174
    return end * (2.236 - bow * (abs(y) / w) ** 4)


def face_panel(name, m, end, profile, depth):
    grid = []
    for i in steps(40):
        y, b, t = spline(profile, 1 + i * (len(profile) - 3))
        grid.append([(fascia(end, y, b + (t - b) * v) + end * depth, y, b + (t - b) * v) for v in steps(10)])
    backing = patch(name, m, grid, 0.005 if end == 1 else 0.009)
    if end == 1:
        backing.modifiers.new("Depth", "SOLIDIFY").thickness = 0.008 if name == "Smoked tail panel" else 0.055
        backing.modifiers[-1].offset = 1
    else:
        backing.modifiers.new("Depth", "SOLIDIFY").thickness = 0.034
        backing.modifiers[-1].offset = -1 if grid[-1][0][1] > 0 else 1


def mirror(profile):
    return [(-y, b, t) for y, b, t in profile[:0:-1]] + profile


face_panel(
    "Smoked tail panel",
    black,
    1,
    mirror(
        [
            (0, 0.553, 0.782),
            (0.58, 0.553, 0.782),
            (0.796, 0.55, 0.776),
            (0.891, 0.548, 0.76),
            (0.944, 0.554, 0.68),
            (0.95, 0.572, 0.6),
            (0.954, 0.58, 0.58),
        ]
    ),
    0.017,
)
for s in [-1, 1]:
    for z in [0.62, 0.706]:
        tube(
            "LED",
            tail,
            [(fascia(1, y, z) + 0.031, y, z) for y in [s * (0.438 + 0.382 * f) for f in steps(24)]],
            0.014,
        )
    face_panel(
        "Lower duct",
        void,
        -1,
        [
            (s * y, b, t)
            for y, b, t in [
                (0.012, 0.26, 0.26),
                (0.042, 0.222, 0.357),
                (0.12, 0.2, 0.39),
                (0.57, 0.205, 0.397),
                (0.687, 0.214, 0.425),
                (0.753, 0.24, 0.37),
                (0.78, 0.29, 0.29),
            ]
        ],
        0.018,
    )


def wing_section(y):
    return [
        (x - 0.15 * y * y, y, 1.118 + (z - 1.17) * 0.63 + 0.006 * y * y)
        for x, z in [
            (2.03, 1.175),
            (2.03, 1.2),
            (2.11, 1.213),
            (2.24, 1.238),
            (2.25, 1.222),
            (2.16, 1.185),
            (2.08, 1.172),
        ]
    ]


loft(
    "Aerofoil",
    carbon,
    [wing_section(y) for y in [-0.968, -0.96, -0.93, -0.6, 0, 0.6, 0.93, 0.96, 0.968]],
    2,
    True,
    True,
)
for s in [-1, 1]:
    loft(
        "Wing pedestal",
        black,
        [
            [(x, s * 0.457 + y, z - 0.07) for x, y in [(a, -w), (b, -w), (b, w), (a, w)]]
            for z, a, b, w in [
                (0.86, 1.82, 2.09, 0.054),
                (0.95, 1.85, 2.1, 0.05),
                (1.12, 1.986, 2.11, 0.028),
                (1.2, 1.98, 2.15, 0.038),
                (1.21, 1.98, 2.15, 0.04),
            ]
        ],
        2,
        True,
        True,
    )


def prism(name, m, pts, delta, r=0.006):
    return loft(name, m, [pts, [tuple(Vector(p) + Vector(delta)) for p in pts]], 0, True, True, bevel=r)


face_panel(
    "Diffuser",
    void,
    1,
    mirror(
        [
            (0, 0.27, 0.56),
            (0.5, 0.255, 0.56),
            (0.6, 0.26, 0.555),
            (0.65, 0.29, 0.54),
            (0.68, 0.34, 0.5),
            (0.7, 0.4, 0.45),
        ]
    ),
    0.019,
)
prism(
    "Floor",
    void,
    [(-2, -0.76, 0.145), (1.75, -0.76, 0.145), (1.75, 0.76, 0.145), (-2, 0.76, 0.145)],
    (0, 0, 0.11),
)
prism(
    "Diffuser bridge",
    black,
    [(2.269, -0.303, 0.375), (2.269, 0.303, 0.375), (2.269, 0.303, 0.4), (2.269, -0.303, 0.4)],
    (0.029, 0, 0),
)
for y in [-0.6, -0.298, 0.263, 0.565]:
    tip = 2.278 - 0.174 * abs(y / 0.95) ** 4
    prism(
        "Diffuser vane",
        black,
        [(1.83, y, 0.19), (tip - 0.02, y, 0.235), (tip, y, 0.243), (tip, y, 0.53), (2.02, y, 0.48)],
        (0, 0.035, 0),
    )
for s in [-1, 1]:

    def pipe(name, m, rings, s=s):
        loft(
            name,
            m,
            [
                [(x, s * 0.492 + r * cos(t * tau / 48), 0.385 + r * sin(t * tau / 48)) for t in range(48)]
                for x, r in rings
            ],
            1,
            True,
        )

    pipe(
        "Burnt titanium",
        bronze,
        [(2.21, 0.092), (2.289, 0.092), (2.295, 0.087), (2.296, 0.074), (2.29, 0.07), (2.22, 0.07)],
    )
    pipe("Bore", void, [(2.29, 0.072), (2.273, 0.071), (2.268, 0.001)])
    for j in range(4):
        lathe_y = (j - 1.5) * 0.054
        for hub_obj in [o for o in bpy.data.objects if o.name.startswith("Upright") and o.location.y * s > 0]:
            tube(
                "Rain groove",
                void,
                [(0.4215 * cos(t * tau / 96), lathe_y, 0.4215 * sin(t * tau / 96)) for t in range(96)],
                0.007,
                True,
                hub_obj,
            )
    prism(
        "Wing tip",
        black,
        [
            (x, s * 0.95, 1.118 + (z - 1.17) * 0.69)
            for x, z in [(1.9, 1.21), (2.12, 1.25), (2.12, 1.17), (2.06, 1.13), (1.95, 1.13)]
        ],
        (0, s * 0.021, 0),
    )
    prism(
        "Mirror arm",
        black,
        [
            (-0.61, s * 0.779, 0.91),
            (-0.5, s * 0.779, 0.926),
            (-0.5, s * 0.97, 1.064),
            (-0.57, s * 0.97, 1.065),
        ],
        (0.01, 0, 0.027),
    )
    loft(
        "Mirror",
        paint,
        [
            [(-0.54 + r * cos(t * tau / 16), s * y, z + 0.76 * r * sin(t * tau / 16)) for t in range(16)]
            for y, r, z in [
                (0.868, 0.01, 1.052),
                (0.91, 0.098, 1.057),
                (1.047, 0.102, 1.075),
                (1.118, 0.073, 1.085),
                (1.131, 0.002, 1.096),
            ]
        ],
        2,
        True,
        True,
    )
    loft(
        "Mirror glass",
        glass,
        [
            [
                (-0.458 + r * 0.26 * cos(t * tau / 16), s * y, z + 0.6 * r * sin(t * tau / 16))
                for t in range(16)
            ]
            for y, r, z in [
                (0.914, 0.001, 1.055),
                (0.95, 0.084, 1.058),
                (1.042, 0.087, 1.076),
                (1.102, 0.001, 1.092),
            ]
        ],
        2,
        True,
        True,
    )
    grid = []
    for f in steps(32):
        row = []
        for v in steps(14):
            p = spline(
                [
                    spline(row, 17 + s * (4.41 + 2.22 * f + (v - 0.5) * 1.74 * (sin(pi * f) ** 0.55)))
                    for row in rows[:7]
                ],
                1.77 + 3.22 * f - 0.34 * v,
            )
            row.append((p[0] - 0.009, p[1] + s * 0.005, p[2] + 0.009))
        grid.append(row)
    patch("Blade headlight", glass, grid, 0.008)
    for j in [4, 10]:
        tube(
            "Running light",
            white,
            [(x - 0.007, y, z + 0.006) for x, y, z in [r[j] for r in grid[4:-4]]],
            0.012,
        )
    shut = []
    for i in steps(52):
        x = -2.18 + 1.23 * i
        y = s * (0.532 - 0.084 * (1 - i) ** 6)
        hit, pt, _, _ = shell.ray_cast((x, y, 1.5), (0, 0, -1))
        if hit:
            shut.append(pt)
    tube("Bonnet shut line", void, shut, 0.0032)

    def skin(x, z):
        hit, pt, _, _ = shell.ray_cast((x, s * 1.4, z), (0, -s, 0))
        return abs(pt.y) if hit else 0.94

    inlet = []
    surround = []
    for v in steps(32):
        z = 0.253 + 0.294 * v
        x = 0.455 + 0.169 * v - 0.125 * (1 - v) ** 4
        end = 0.803 + 0.074 * v - 0.155 * (1 - v) ** 6 - 0.05 * v**8
        inset = skin(x, z)
        rim = skin(end, z) + 0.062 * sin(pi * v)
        inlet.append(
            [
                (
                    x + (end - x) * f,
                    s * (max(skin(x + (end - x) * f, z), inset + (rim - inset) * f**2) + 0.004),
                    z,
                )
                for f in steps(16)
            ]
        )
        surround.append(
            [
                (end + f * 0.135, s * (skin(end + f * 0.135, z) + 0.065 * sin(pi * v) * (1 - f) ** 2), z)
                for f in steps(12)
            ]
        )
    patch("Air scoop", void, inlet, 0.006)
    loft("Intake return", paint, surround)
    loft(
        "Sill",
        black,
        [
            [
                (x, s * y, z)
                for y, z in [(0.84, 0.123), (0.998, 0.112), (1.007, 0.136), (0.951, 0.165), (0.84, 0.16)]
            ]
            for x in [-0.85, -0.84, -0.78, 0.87, 0.95, 0.967]
        ],
        2,
        True,
        True,
    )
    outline = [
        (-0.722, s * 0.832, 0.93),
        (-0.733, s * 0.937, 0.892),
        (-0.739, s * 0.975, 0.817),
        (-0.74, s * 0.987, 0.708),
        (-0.725, s * 0.98, 0.557),
        (-0.703, s * 0.953, 0.49),
        (-0.686, s * 0.945, 0.291),
        (-0.654, s * 0.943, 0.256),
        (-0.54, s * 0.939, 0.253),
        (0.215, s * 0.934, 0.255),
        (0.31, s * 0.925, 0.275),
        (0.388, s * 0.906, 0.321),
        (0.493, s * 0.91, 0.493),
        (0.56, s * 0.977, 0.566),
        (0.612, s * 0.98, 0.766),
        (0.606, s * 0.957, 0.87),
        (0.56, s * 0.826, 0.949),
    ]
    seam = []
    for i in range(len(outline) - 1):
        for f in steps(8)[:-1]:
            x, _, z = spline(outline, i + f)
            hit, pt, normal, _ = shell.ray_cast((x, s * 1.35, z), (0, -s, 0))
            if hit:
                seam.append(pt)
    tube("Door shut line", void, seam, 0.004)
    for i in range(5):
        t = 9.67 + 0.253 * i
        loft(
            "Deck louver",
            black,
            [
                [
                    (x, y, z + 0.012 + 0.021 * f)
                    for f in steps(4)
                    for x, y, z in [pane(t + 0.19 * f, s * (0.075 + 2.05 * v))]
                ]
                for v in steps(20)
            ],
            1,
        ).modifiers.new("Blade", "SOLIDIFY").thickness = 0.012

for s in [-1, 1]:
    for j in range(3):
        z = 0.24 + 0.046 * j
        tube(
            "Duct vane",
            black,
            [(fascia(-1, y, z) - 0.028, y, z) for y in [s * (0.083 + 0.621 * v) for v in steps(25)]],
            0.009,
        )
loft(
    "Splitter",
    black,
    [
        [
            (x, y, z)
            for x, z in [
                (fascia(-1, y, 0) - 0.084, 0.099),
                (fascia(-1, y, 0) - 0.084, 0.141),
                (-1.88, 0.162),
                (-1.88, 0.091),
            ]
        ]
        for y in [-0.96, -0.95, -0.91, -0.8, -0.7, -0.57, 0, 0.57, 0.7, 0.8, 0.91, 0.95, 0.96]
    ],
    2,
    True,
    True,
)
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.refresh_devices()
for d in prefs.devices:
    d.use = d.type == "OPTIX"
if any(d.use for d in prefs.devices):
    scene.cycles.device = "GPU"
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = True
scene.cycles.denoiser = "OPTIX" if scene.cycles.device == "GPU" else "OPENIMAGEDENOISE"
scene.render.film_transparent = True
scene.render.use_persistent_data = True
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Khronos PBR Neutral"
scene.world = bpy.data.worlds.new("Dusk")
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.104, 0.112, 0.13, 1)


strips = []


def light(pos, w, h, power, color, night):
    l = bpy.data.lights.new("Strip", "AREA")
    l.shape = "RECTANGLE"
    l.size = w
    l.size_y = h
    l.energy = power
    l.color = rgb(color)[:3]
    o = obj("Strip", l)
    o.location = pos
    o.rotation_euler = (Vector((0, 0, 0.62)) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()

    strips.append((o, power, night))


for s in [-1, 1]:
    light((0, s * 4.8, 3.1), 9, 0.29, 226, "ffe0c7", 53)
    light((0, s * 3.7, 5.6), 8, 1.78, 119, "c9d4ec", 97)
    light((-3, s * 4, 1.6), 6, 0.22, 86, "ff8b50", 168 if s < 0 else 85)
light((-5, -1, 3), 6, 1.3, 315, "ffeee2", 45)
light((5, 0, 3.8), 6, 1.28, 140, "f0edff", 62)
light((6, 0, 0.9), 5, 1.8, 68, "fff2e9", 28)
light((4, 0, 1.75), 5, 0.106, 29, "ffceb0", 25)
light((-1, 0, 5.5), 0.4, 7, 36, "fff1dc", 29)
light((-4, -4, 1.95), 4, 0.36, 0, "ff7740", 278)
light((0, 0, 6), 7, 3, 112, "adbdec", 117)
sun = obj("Sun", bpy.data.lights.new("Sun", "SUN"))
sun.data.energy = 2
sun.data.angle = 0.18
sun.data.color = rgb("ffdcc0")[:3]
cam = scene.camera = obj("Orbit", bpy.data.cameras.new("Orbit"))
cam.data.sensor_fit = "HORIZONTAL"


asphalt = mat("Wet tarmac", "24202a", 0.085, 0.435)
grit = node(
    asphalt,
    "TexNoise",
    -720,
    0,
    Vector=node(asphalt, "TexCoord", -1010, 0).outputs["Object"],
    Scale=104,
    Detail=4,
)
connect(
    asphalt,
    "Normal",
    node(asphalt, "Bump", -370, 0, Height=grit.outputs["Fac"], Strength=0.88, Distance=0.007).outputs[0],
)
stage_floor = mesh(
    "Road", asphalt, [(-42, -42, 0), (42, -42, 0), (42, 42, 0), (-42, 42, 0)], [(0, 1, 2, 3)], parent=None
)
stage_floor.hide_render = True
stage_floor.hide_set(True)
stage_set = [stage_floor]
for i, col in enumerate(["3f3541", "26212f", "14131c"]):
    ridge = mat("Twilight ridge", col, glow=0.72)

    def skyline(t):
        return (
            2.86
            - i * 0.84
            + (0.64 - 0.16 * i) * sin(6 * t + i * 1.7)
            + sum(0.53**k * sin(t * 13 * 2.26**k + i * 9 + k * 7.4) for k in range(8)) * 0.59
        )

    distance = 36 - i * 6
    ridge_obj = loft(
        "Ridgeline",
        ridge,
        [
            [(-distance * cos(t), distance * sin(t), z) for z in [-2, skyline(t)]]
            for t in [-1.5 + 3 * f for f in steps(2048)]
        ],
        0,
        parent=None,
    )
    ridge_obj.hide_render = True
    ridge_obj.hide_set(True)
    stage_set.append(ridge_obj)


sky = mat("Afterglow", "000000", glow=1)
altitude = node(
    sky, "SeparateXYZ", -940, 0, Vector=node(sky, "NewGeometry", -1150, 0).outputs["Position"]
).outputs["Z"]
sky_map = node(sky, "MapRange", -745, 0, **{"Value": altitude, "From Min": 2, "From Max": 7.6})
sunset = node(sky, "ValToRGB", -490, 0, Fac=sky_map.outputs[0])
sunset.color_ramp.elements[0].color = rgb("ff9c69")
sunset.color_ramp.elements.new(0.53).color = rgb("a66d73")
sunset.color_ramp.elements[2].color = rgb("4c465f")
connect(sky, "Emission Color", sunset.outputs[0])
horizon = mesh(
    "Sky", sky, [(-39, -50, -1), (-39, 50, -1), (-39, 50, 30), (-39, -50, 30)], [(0, 1, 2, 3)], parent=None
)
horizon.hide_set(True)
horizon.hide_render = True
horizon.visible_diffuse = False
stage_set.append(horizon)


def evening():
    """The sky all round, dimmer behind: a bright band over the mountains ahead, pink above it and violet overhead. The two sides match, because mirrored pictures serve turns to the left."""
    import numpy as np

    high, wide = 256, 512
    up = (np.arange(high) + 0.5) / high * 180 - 90
    off = abs((np.arange(wide) + 0.5) / wide * 360 - 180)
    up, off = up[:, None, None], off[None, :, None]
    stops = [0, 9, 15, 19, 22, 27, 30, 45, 65, 90]
    ahead = [(3.6, 1.6, 0.7), (3.4, 1.5, 0.75), (1.5, 0.7, 0.55), (1.3, 0.65, 0.6), (3.4, 2.1, 1.7), (3.4, 2.1, 1.7), (0.95, 0.52, 0.6), (0.42, 0.28, 0.46), (0.36, 0.26, 0.44), (0.16, 0.13, 0.26)]
    behind = [(0.34, 0.24, 0.36), (0.34, 0.24, 0.36), (0.3, 0.22, 0.34), (0.28, 0.2, 0.33), (0.26, 0.19, 0.32), (0.24, 0.18, 0.31), (0.23, 0.17, 0.3), (0.12, 0.11, 0.2), (0.06, 0.06, 0.13), (0.16, 0.13, 0.26)]
    a, b = (np.stack([np.interp(up[:, 0, 0], stops, c) for c in zip(*rows)], -1)[:, None] for rows in (ahead, behind))
    near = 1 / (1 + np.exp((off - 85) / 16))
    sky = a * near + b * (1 - near)
    turn = np.radians(off)
    ridge = 6.5 + 1.8 * np.sin(5 * turn + 1) + 1.2 * np.sin(13 * turn) + 0.7 * np.sin(29 * turn + 2)
    over = np.clip((up - ridge) / 0.8, 0, 1)
    hills = np.array([0.028, 0.022, 0.055])
    ground = np.array([0.030, 0.027, 0.034]) * (1 + 0.5 * near)
    rgb = np.where(up < 0, ground, hills * (1 - over) + sky * over)
    image = bpy.data.images.new("Evening", wide, high, float_buffer=True)
    image.pixels.foreach_set(np.dstack([rgb, np.ones((high, wide))]).astype(np.float32).ravel())
    return image


def world_node(kind, **inputs):
    n = scene.world.node_tree.nodes.new("ShaderNode" + kind)
    for k, v in inputs.items():
        if isinstance(v, bpy.types.NodeSocket):
            scene.world.node_tree.links.new(v, n.inputs[k])
        else:
            n.inputs[k].default_value = v
    return n


facing = world_node("Mapping", Vector=world_node("TexCoord").outputs["Generated"])
evening_sky = world_node("TexEnvironment", Vector=facing.outputs[0])
evening_sky.image = evening()
MASKS = {"Tyres": (0, 0, 0.5), "Paint": (1, 0, 0), "Brake": (0, 1, 0), "Forged alloy": (0, 0, 1), "Titanium": (0, 0, 1), "Rotor": (0, 0, 1), "Ice": (1, 0, 0)}


def parts():
    return [o for o in scene.objects if o.type in ("MESH", "CURVE") and o not in stage_set and not o.hide_render]


def masked():
    """Swaps every material for a flat colour that says which layer of the picture it belongs to."""
    kept = []
    for o in parts():
        for k, m in enumerate(o.data.materials):
            flat = bpy.data.materials.get("Mask " + m.name)
            if flat is None:
                flat = bpy.data.materials.new("Mask " + m.name)
                nodes = flat.node_tree.nodes
                nodes.clear()
                light, out = nodes.new("ShaderNodeEmission"), nodes.new("ShaderNodeOutputMaterial")
                light.inputs[0].default_value = (*MASKS.get(m.name, (0, 0, 0)), 1)
                flat.node_tree.links.new(light.outputs[0], out.inputs[0])
            kept.append((o, k, m))
            o.data.materials[k] = flat
    return kept


def contact(path, size):
    from math import tan

    import numpy as np

    q = ((np.arange(size, dtype=np.float32) + 0.5) / size * 2 - 1) * tan(cam.data.angle / 2)
    rot = cam.rotation_euler.to_matrix()
    dx, dy, dz = [a * q[None, :] + b * q[:, None] - c for a, b, c in rot]
    t = -cam.location.z / np.minimum(dz, -1e-5)
    x, y = cam.location.x + dx * t, cam.location.y + dy * t
    falloff = np.hypot(np.maximum(abs(x) - 1.69, 0), np.maximum(abs(y) - 0.63, 0))
    alpha = 0.78 * np.exp(-((falloff / 0.52) ** 2))
    for a in axles:
        alpha = np.maximum(
            alpha,
            0.98 * np.exp(-(((x - a) / 0.24) ** 2) - ((abs(y) - WHEELS[a > 0][1]) / 0.23) ** 4),
        )
    rgba = np.zeros((size, size, 4), dtype=np.float32)
    rgba[:, :, 3] = alpha
    image = bpy.data.images.new("Contact shadow", size, size, alpha=True)
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = str(Path(path).resolve())
    image.file_format = "PNG"
    image.save()
    bpy.data.images.remove(image)


def render(
    output="car.png",
    yaw=0,
    pitch=13,
    distance=9,
    fov=32,
    size=512,
    steer=0,
    roll=0,
    brake=False,
    paint_color="8c432b",
    sun_dir=(-3, -4, 5),
    samples=24,
    shadow=None,
    dusk=False,
    stage=False,
    layer="car",
):
    start = time.perf_counter()
    for item in stage_set:
        item.hide_render = not stage
    scene.render.film_transparent = not stage
    cam.rotation_euler = orbit(yaw, pitch)
    cam.location = Vector((0, 0, 0.68)) + cam.rotation_euler.to_matrix() @ Vector((0, 0, distance))
    cam.data.angle = radians(fov)
    body.rotation_euler.x = radians(roll)
    for o in steering:
        o.rotation_euler.z = radians(steer)
    shader(tail)["Emission Strength"].default_value = 3.25 if brake else 0.87
    shader(paint)["Base Color"].default_value = paint.diffuse_color = rgb(paint_color)
    for strip, watts, night in strips:
        strip.data.energy = night if dusk else watts
    sun.data.energy = 0.32 if dusk else 0.75
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (
        (0.062, 0.058, 0.085, 1) if dusk else (0.169, 0.184, 0.21, 1)
    )
    if stage:
        scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.106, 0.09, 0.132, 1)
    sun.rotation_euler = Vector(sun_dir).to_track_quat("Z", "Y").to_euler()
    links, world = scene.world.node_tree.links, scene.world.node_tree.nodes["Background"].inputs[0]
    for link_ in list(world.links):
        links.remove(link_)
    if dusk:
        for strip, _, _ in strips:
            strip.data.energy = 0
        sun.data.energy = 0
        if layer == "shadow":
            world.default_value = (0.5, 0.5, 0.5, 1)
        else:
            links.new(evening_sky.outputs[0], world)
        scene.world.node_tree.nodes["Background"].inputs[1].default_value = 1 if layer == "shadow" else 2.2
        facing.inputs["Rotation"].default_value = (0, 0, radians(yaw))
        shader(tail)["Emission Strength"].default_value = 1.1
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.cycles.samples = samples
    scene.render.filepath = str(Path(output).resolve())
    shown = parts()
    kept = masked() if layer == "mask" else []
    if layer == "mask":
        scene.view_settings.view_transform = "Raw"
        scene.cycles.use_denoising = False
    for o in shown:
        o.visible_camera = layer != "shadow"
    stage_floor.is_shadow_catcher = layer == "shadow"
    stage_floor.hide_render = not (stage or layer == "shadow")
    bpy.ops.render.render(write_still=True)
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.cycles.use_denoising = True
    for o, k, m in kept:
        o.data.materials[k] = m
    if shadow:
        contact(shadow, size)
    print(output, round(time.perf_counter() - start, 3), "seconds", flush=True)


parser = argparse.ArgumentParser()
for key in ["yaw", "pitch", "distance", "fov", "roll", "steer"]:
    parser.add_argument("--" + key, type=float)
for key in ["size", "samples"]:
    parser.add_argument("--" + key, type=int)
for key in ["paint-color", "output", "shadow", "batch", "save"]:
    parser.add_argument("--" + key)
parser.add_argument("--sun-dir", nargs=3, type=float)
parser.add_argument("--stage", action="store_true")
parser.add_argument("--dusk", action="store_true")
parser.add_argument("--brake", action="store_true")
options = vars(parser.parse_args(sys.argv[sys.argv.index("--") + 1 :]))
batch = options.pop("batch")
save = options.pop("save")
for job in json.loads(Path(batch).read_text()) if batch else [{}]:
    render(**({k: v for k, v in options.items() if v is not None} | job))
if save:
    scene.render.filepath = "//car.png"
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.color_type = "MATERIAL"
            space.region_3d.view_perspective = "CAMERA"
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(save).resolve()), compress=True)
