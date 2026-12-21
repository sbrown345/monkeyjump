from math import cos, exp, pi, radians, sin

import bpy
import numpy as np
from mathutils import Vector


def finish(obj, paint):
    obj.data.materials.append(paint)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def oval(paint, p, scale):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=36, ring_count=24, location=p)
    obj = finish(bpy.context.object, paint)
    obj.scale = scale
    return obj


def tube(paint, points, radius, closed=False):
    curve = bpy.data.curves.new("Piping", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    curve.resolution_u = 4
    curve.use_fill_caps = True
    spline = curve.splines.new("NURBS")
    spline.points.add(len(points) - 1)
    for p, xyz in zip(spline.points, points):
        p.co = (*xyz, 1)
    spline.order_u = min(3, len(points))
    spline.use_cyclic_u = closed
    spline.use_endpoint_u = not closed
    obj = bpy.data.objects.new("Piping", curve)
    bpy.context.scene.collection.objects.link(obj)
    curve.materials.append(paint)
    return obj


def surface(paint, rows, closed=True, thickness=0):
    width = len(rows[0])
    faces = []
    for j in range(len(rows) - 1):
        for i in range(width if closed else width - 1):
            a, b = j * width + i, j * width + (i + 1) % width
            faces.append((a, b, b + width, a + width))
    mesh = bpy.data.meshes.new(paint.name)
    mesh.from_pydata([p for row in rows for p in row], [], faces)
    obj = bpy.data.objects.new(paint.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.modifiers.new("Tailor", "SUBSURF").levels = 2
    if thickness:
        obj.modifiers.new("Hem", "SOLIDIFY").thickness = thickness
    return finish(obj, paint)


angles = [i * pi / 24 for i in range(48)]


def turn(paint, position, profile):
    x, y, z = position
    return surface(paint, [[(x + r * sin(t), y - r * cos(t), z + h) for t in angles] for h, r in profile])


def figure(phase, paints):
    hood, cloak, brass, hide, silk, flame, eyes, velvet, leather, enamel, thread = paints
    stride = sin(phase * pi / 2)
    lift = cos(phase * pi / 2)
    bob = 0.035 * abs(lift)
    for sign in (-1, 1):
        x = sign * 0.134
        y = sign * 0.285 * stride
        h = max(0, sign * lift) * 0.114
        knee = (x, y * 0.42 - 0.053, 0.36 + bob)
        tube(velvet, [(x, 0, 0.64 + bob), knee, (x, y, h + 0.115)], 0.091)
        oval(hide, (x, y - 0.047, h + 0.06), (0.121, 0.188, 0.062))
        oval(leather, (x, y - 0.055, h + 0.109), (0.113, 0.173, 0.088))
        turn(leather, (x, y, h), [(0.08, 0.112), (0.16, 0.105), (0.245, 0.092), (0.30, 0.112)])
        turn(brass, (x, y, h), [(0.234, 0.107), (0.247, 0.119), (0.269, 0.119), (0.28, 0.108)])
        oval(hide, (x, y - 0.111, h + 0.254), (0.044, 0.021, 0.036))
        oval(brass, (x, y - 0.13, h + 0.254), (0.015, 0.009, 0.016))
    turn(velvet, (0, 0, bob), [(0.35, 0.245), (0.36, 0.27), (0.57, 0.21), (0.86, 0.236), (1.05, 0.13)])
    turn(leather, (0, 0, bob), [(0.54, 0.235), (0.56, 0.242), (0.633, 0.236), (0.65, 0.23)])
    oval(brass, (0, -0.239, 0.591 + bob), (0.064, 0.022, 0.052))
    oval(enamel, (0, -0.259, 0.591 + bob), (0.032, 0.011, 0.03))

    def drape(t, f):
        a = t * (1 - 0.17 * f)
        fold = (0.5 + 0.5 * cos(9 * a + f * 1.7)) ** 2
        r = 0.237 + 0.205 * f + 0.054 * fold * (0.25 + f)
        return (
            r * sin(a) + f * f * 0.044 * stride,
            -r * cos(a) + 0.234 * f * f,
            1.05
            + bob
            - 0.68 * f
            + 0.061 * f * cos(a)
            + f * f * (0.038 * fold + 0.045 * sin(3 * a + phase * pi / 2)),
        )

    arc = np.linspace(0.28, 2 * pi - 0.28, 80)

    def cape(t, f):
        return drape(pi + (t - pi) * (1 - 0.045 * f), f)

    surface(cloak, [[cape(t, f) for t in arc] for f in np.linspace(0, 1, 15)], False, 0.02)
    for side in (arc[0], arc[-1]):
        tube(brass, [cape(side, f) for f in np.linspace(0, 1, 22)], 0.017)
    for f, r in ((0.915, 0.008), (0.988, 0.017)):
        tube(thread if r < 0.01 else brass, [cape(t, f) for t in arc], r)
    for t in np.linspace(0.53, 5.78, 14):
        tube(brass, [cape(t - 0.055, 0.91), cape(t, 0.76), cape(t + 0.055, 0.91)], 0.009)

    for sign in (-1, 1):
        hand = (
            (-0.54, -0.355 - 0.12 * stride, 0.895 + bob)
            if sign < 0
            else (0.346, -0.208 * stride - 0.074, 0.62 + bob)
        )
        elbow = (sign * 0.365, hand[1] * 0.28, 0.73 + bob)
        sleeve = (sign * 0.176, 0, 0.979 + bob)
        tube(cloak, [sleeve, elbow, hand], 0.111)
        vec = Vector(elbow) - Vector(hand)
        wrist = Vector(hand) + vec * 0.41
        tube(leather, [wrist, hand], 0.103)
        tube(brass, [wrist, wrist - vec * 0.098], 0.114)
        oval(hide, hand, (0.087, 0.084, 0.085))
        oval(leather, (hand[0], hand[1] - 0.048, hand[2] + 0.044), (0.056, 0.066, 0.042))
        if sign < 0:
            grip = hand
    x, y, z = grip[0] - 0.055, grip[1] - stride * 0.067, grip[2] - 0.308
    for sign in (-1, 1):
        tube(brass, [(x + 0.084 * sign, y, z + 0.131), (x + 0.107 * sign, y, z + 0.28), grip], 0.016)
    turn(
        brass,
        (x, y, z),
        [
            (-0.209, 0),
            (-0.195, 0.047),
            (-0.176, 0.046),
            (-0.161, 0.134),
            (-0.141, 0.157),
            (-0.11, 0.139),
            (-0.103, 0.112),
        ],
    )
    turn(
        brass,
        (x, y, z),
        [(0.098, 0.112), (0.121, 0.16), (0.135, 0.171), (0.152, 0.161), (0.165, 0.094), (0.219, 0.05), (0.224, 0)],
    )
    oval(flame, (x, y, z), (0.131, 0.131, 0.179))
    for a in np.arange(6) * pi / 3:
        tube(
            hide,
            [(x + r * sin(a), y + r * cos(a), z + h) for r, h in ((0.127, -0.14), (0.145, 0), (0.127, 0.14))],
            0.012,
        )
    for h in (-0.099, 0.088):
        tube(brass, [(x + 0.134 * sin(a), y + 0.134 * cos(a), z + h) for a in angles], 0.009, True)

    for side in (-1, 1):

        def ribbon(t, d, side=side):
            return (
                0.13 + 0.41 * t + side * 0.079 * t,
                0.061 + 0.64 * t,
                1.02
                + bob
                + (0.115 + 0.032 * side) * sin(4.7 * t + phase * pi / 2)
                + 0.079 * side * t
                + d * (1 - 0.24 * t),
            )

        surface(silk, [[ribbon(t, d) for d in (-0.075, 0, 0.075)] for t in np.linspace(0, 1, 14)], False, 0.021)
        tube(brass, [ribbon(0.9, d) for d in (-0.063, 0, 0.063)], 0.012)
    for k in range(3):
        tube(
            silk,
            [(0.313 * sin(t), -0.3 * cos(t), 0.97 + bob + 0.042 * k + 0.056 * sin(t + k * 0.71)) for t in angles],
            0.071,
            True,
        )
    oval(brass, (0, -0.355, 0.927 + bob), (0.087, 0.038, 0.086))
    oval(enamel, (0, -0.39, 0.927 + bob), (0.052, 0.025, 0.056))

    previous = set(bpy.context.scene.objects)

    def hood_ring(y, z, w, h):
        return [
            (
                w * sin(t) * (1 - 0.155 * cos(t)),
                y + 0.024 * sin(t) ** 2,
                z + bob + h * (cos(t) + 0.14 * exp(-14 * sin(t / 2) ** 2)),
            )
            for t in angles
        ]

    rings = [
        (-0.321, 1.266, 0.285, 0.199),
        (-0.367, 1.269, 0.312, 0.234),
        (-0.365, 1.282, 0.348, 0.262),
        (-0.216, 1.302, 0.405, 0.306),
        (0.061, 1.339, 0.43, 0.329),
        (0.262, 1.382, 0.321, 0.292),
        (0.377, 1.454, 0.185, 0.194),
        (0.486, 1.47, 0.089, 0.09),
        (0.563, 1.411, 0.028, 0.029),
        (0.565, 1.389, 0, 0),
    ]
    surface(hood, [hood_ring(*r) for r in rings], True, 0.014)
    oval(velvet, (0, -0.239, 1.254 + bob), (0.327, 0.177, 0.251))
    for sign in (-1, 1):
        oval(eyes, (0.126 * sign, -0.405, 1.25 + bob), (0.034, 0.017, 0.072))
    tube(brass, hood_ring(-0.364, 1.27, 0.317, 0.244), 0.019, True)
    tube(thread, hood_ring(-0.334, 1.292, 0.365, 0.272), 0.011, True)
    for i in (0, 8, 40):
        tube(brass, [hood_ring(*r)[i] for r in rings[2:]], 0.009)
    oval(brass, (0, 0.559, 1.376 + bob), (0.056, 0.055, 0.066))
    for sign in (-1, 1):
        center = (0.403 * sign, -0.056, 1.297 + bob)
        oval(brass, center, (0.038, 0.109, 0.112))
        oval(enamel, (0.43 * sign, -0.056, 1.297 + bob), (0.026, 0.079, 0.08))
        for i in range(4):
            a = i * pi / 2
            tube(
                thread,
                [
                    (0.46 * sign, -0.056, 1.297 + bob),
                    (0.45 * sign, -0.056 + 0.067 * sin(a), 1.297 + bob + 0.067 * cos(a)),
                ],
                0.012,
            )
        tube(brass, [(0.4 * sign, -0.056, 1.22 + bob), (0.414 * sign, -0.056, 1.105 + bob)], 0.012)
        oval(enamel, (0.414 * sign, -0.056, 1.098 + bob), (0.026, 0.026, 0.052))
    head = bpy.data.objects.new("Gaze", None)
    for obj in set(bpy.context.scene.objects) - previous:
        obj.parent = head
    bpy.context.scene.collection.objects.link(head)
    return (x, y, z), head


def bake(scene, camera, layer, look, render, cache):
    from mathutils import Matrix

    scene.render.film_transparent = True
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = True
    scene.render.filter_size = 1.15
    layer.use_pass_normal = layer.use_pass_ambient_occlusion = True
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 2.1
    paints = []
    for i, (name, code, metal, rough, glow) in enumerate(
        [
            ("Vermilion", 0xC2042F, 0.03, 0.55, 0),
            ("Velour", 0x027B88, 0.09, 0.48, 0),
            ("Filigree", 0xFFBB4D, 0.79, 0.23, 0),
            ("Ink", 0x170F25, 0.11, 0.43, 0),
            ("Saffron", 0xF64215, 0.09, 0.47, 0),
            ("Lamp", 0xFFBF41, 0.1, 0.23, 5),
            ("Eyes", 0x5AFEFF, 0.06, 0.32, 4),
            ("Midnight", 0x100923, 0.03, 0.82, 0),
            ("Suede", 0x5C2930, 0.06, 0.37, 0),
            ("Turquoise", 0x19E0CB, 0.48, 0.2, 0.18),
            ("Embroidery", 0xFFD875, 0.46, 0.28, 0.16),
        ],
        1,
    ):
        mat = bpy.data.materials.new(name)
        mat.pass_index = i
        color = tuple((v / 255) ** 2.2 for v in code.to_bytes(3, "big")) + (1,)
        inputs = mat.node_tree.nodes["Principled BSDF"].inputs
        inputs["Base Color"].default_value = color
        inputs["Metallic"].default_value = metal
        inputs["Roughness"].default_value = rough
        inputs["Emission Color"].default_value = color
        inputs["Emission Strength"].default_value = glow
        if i in (1, 2, 5):
            inputs["Sheen Weight"].default_value = 0.25
            inputs["Sheen Tint"].default_value = color
        paints.append(mat)
    lamps = []
    for loc, rgb, power, size in [
        ((-2, -3, 4), (1, 0.81, 0.59), 285, 2.7),
        ((2, 1, 2), (0.21, 0.8, 1), 255, 1.5),
        ((-2, 2, 0.3), (1, 0.22, 0.04), 125, 1.5),
        ((0, -2, 0.5), (0.52, 0.64, 1), 19, 3),
    ]:
        data = bpy.data.lights.new("Softbox", "AREA")
        data.energy = power
        data.color = rgb
        data.size = size
        light = bpy.data.objects.new("Softbox", data)
        scene.collection.objects.link(light)
        lamps.append((light, Vector(loc)))
    mounts = [None] * 96
    for phase in range(4):
        lamp, head = figure(phase, paints)
        for p, pitch in enumerate((9, 39, 72)):
            for yaw in range(8):
                a, e = radians(-yaw * 45), radians(pitch)
                head.rotation_euler.z = 0.58 * sin(a)
                look((6 * sin(a) * cos(e), -6 * cos(a) * cos(e), 0.84 + 6 * sin(e)), (0, 0, 0.84))
                for light, loc in lamps:
                    offset = Matrix.Rotation(a, 3, "Z") @ loc
                    light.location = offset + Vector((0, 0, 0.84))
                    light.rotation_euler = offset.to_track_quat("Z", "Y").to_euler()
                key = p * 32 + yaw * 4 + phase
                passes = render(256, 24)
                normal = np.stack([passes["Normal." + c] for c in "XYZ"], axis=-1)
                rotate = np.array([[cos(a), -sin(a), 0], [sin(a), cos(a), 0], [0, 0, 1]])
                normal = np.einsum("ijk,kl->ijl", normal, rotate)
                mounts[key] = (np.array(lamp) - [0, 0, 0.84]) @ rotate
                np.savez(
                    cache / f"hero{key}",
                    normal=normal,
                    material=passes["Material Index.X"],
                    ao=passes["Ambient Occlusion"][:, :, 0],
                    beauty=passes["Combined"],
                )
        for obj in list(scene.objects):
            if obj.type in ("MESH", "CURVE", "EMPTY"):
                bpy.data.objects.remove(obj, do_unlink=True)
    np.save(cache / "mounts", mounts)
