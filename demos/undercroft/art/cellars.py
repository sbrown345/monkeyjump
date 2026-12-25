"""The Cellars: whitewash that has come off red brick, oak posts, casks and wine."""
import math
import random

from mathutils import Matrix, Vector, noise

from parts import HIGH, ball, box, finish, joined, lathe, material, pierced, ring, rod
import bpy

BRICKS = ("brick", "brick2", "burnt")


def materials():
    material("brick", (0.70, 0.27, 0.19), 0.7, noise=0.55, bump=0.7, scale=16)
    material("brick2", (0.80, 0.36, 0.24), 0.7, noise=0.5, bump=0.7, scale=16)
    material("burnt", (0.48, 0.19, 0.16), 0.6, noise=0.5, bump=0.7, scale=16)
    material("lime", (0.62, 0.55, 0.47), 0.9, noise=0.4)
    material("whitewash", (0.93, 0.92, 0.86), 0.85, noise=0.22, bump=0.35, scale=5)
    material("oak", (0.36, 0.23, 0.14), 0.55, noise=0.6, bump=0.8, scale=10)
    material("newoak", (0.66, 0.45, 0.26), 0.5, noise=0.5, bump=0.5, scale=10)
    material("stave", (0.58, 0.38, 0.21), 0.45, noise=0.5, bump=0.5, scale=9)
    material("bottle", (0.10, 0.24, 0.13), 0.12, noise=0.2, bump=0)
    material("bottle2", (0.22, 0.13, 0.07), 0.12, noise=0.2, bump=0)
    material("seal", (0.72, 0.10, 0.08), 0.4, noise=0.2, bump=0)
    material("clay", (0.72, 0.50, 0.34), 0.6, noise=0.35, bump=0.3)
    material("sack", (0.70, 0.60, 0.42), 0.95, noise=0.4, bump=0.6, scale=14)
    material("cobble", (0.52, 0.52, 0.50), 0.5, noise=0.55, bump=1.0, scale=16)
    material("cobble2", (0.37, 0.39, 0.43), 0.42, noise=0.55, bump=1.0, scale=16)
    material("earth", (0.20, 0.16, 0.12), 0.9, noise=0.4)
    material("water", (0.03, 0.045, 0.05), 0.04, noise=0.1, bump=0)


def bricks(x0, x1, z0, z1, seed, hole=None, near=0.0, high=0.0722, wide=0.166):
    luck = random.Random(seed)
    if hole:
        pierced(x0, x1, z0, z1, near + 0.03, near + 0.06, "lime", lambda x, z: not hole(x, z), 0.01)
    else:
        box(x0, x1, z0, z1, near + 0.03, near + 0.06, "lime", 0)
    for row in range(round((z1 - z0) / high)):
        z = z0 + row * high
        x = x0 - (wide / 2 if row % 2 else 0)
        while x < x1 - 0.001:
            a, b = max(x, x0), min(x + wide, x1)
            x += wide
            if b - a < 0.02 or hole and hole((a + b) / 2, z + high / 2):
                continue
            box(a + 0.005, b - 0.005, z + 0.005, z + high - 0.005, near + luck.uniform(0, 0.012), near + 0.05, luck.choice(("brick", "brick", "brick2", "burnt")), 0.007, luck.uniform(-0.012, 0.012))


def posts(beam=True):
    """Half a post at each side, which the next wall makes whole, and a beam over them."""
    for x0, x1 in ((0, 0.062), (0.938, 1)):
        box(x0, x1, 0, HIGH, -0.035, 0.06, "oak", 0.008)
    if beam:
        box(0, 1, HIGH - 0.13, HIGH, -0.028, 0.06, "oak", 0.01)
        for x in (0.031, 0.969):
            ball((x, -0.037, HIGH - 0.065), 0.013, "iron")


def plaster():
    bricks(0, 1, 0, HIGH, 5)

    def kept(x, z):
        ragged = 0.07 * noise.noise(Vector((x * 7, z * 7, 2))) + 0.03 * noise.noise(Vector((x * 25, z * 25, 4)))
        bald = noise.noise(Vector((x * 2.6 + 3.1, z * 2.6, 9.4))) + 0.25 * noise.noise(Vector((x * 14, z * 14, 5)))
        return z > 0.36 + 2 * ragged and bald < 0.27
    pierced(0, 1, 0.1, HIGH, -0.014, 0.012, "whitewash", kept, 0.006, rough=lambda x, z: 0.012 * noise.noise(Vector((x * 5, z * 5, 1))))
    posts()


def arch_of_brick(cx, spring, radius, squash=1.0, near=-0.015):
    many = 17
    for i in range(many):
        a = math.pi * (i + 0.5) / many
        x, z = cx + math.cos(a) * (radius + 0.045), spring + math.sin(a) * (radius + 0.045) * squash
        w = math.pi * (radius + 0.045) / many * 0.9
        box(x - w / 2, x + w / 2, z - 0.05, z + 0.05, near, 0.1, BRICKS[i % 2], 0.007, math.pi / 2 - a)


def cask_end(x, z, r, near, staves=9):
    """A cask on its side, its end to the viewer."""
    bpy.ops.mesh.primitive_cylinder_add(radius=r * 0.93, depth=0.05, location=(x, near + 0.07, z), rotation=(math.pi / 2, 0, 0), vertices=48)
    finish(bpy.context.object, "black")
    wide = 2 * r * 0.93 / staves
    for i in range(staves):
        mid = -r * 0.93 + (i + 0.5) * wide
        half = math.sqrt(max(0, (r * 0.92) ** 2 - (abs(mid) + wide * 0.1) ** 2))
        box(x + mid - wide / 2 + 0.002, x + mid + wide / 2 - 0.002, z - half, z + half, near + 0.028 + 0.004 * (i % 2), near + 0.06, ("stave", "newoak")[i % 3 == 0], 0.004)
    ring((x, near + 0.02, z), r * 0.96, r * 0.055, "stave")
    ring((x, near + 0.03, z), r * 1.02, r * 0.045, "iron")
    box(x - r * 0.9, x + r * 0.9, z - r * 0.07, z + r * 0.07, near + 0.008, near + 0.04, "oak", 0.006)
    rod((x, near + 0.03, z - r * 0.62), (x, near - 0.05, z - r * 0.62), 0.018, "brass", 12)
    rod((x, near - 0.035, z - r * 0.62), (x, near - 0.035, z - r * 0.62 + 0.05), 0.009, "brass", 8)


def tun():
    """A great cask in a brick arch."""
    inside = lambda x, z: abs(x - 0.5) < 0.42 and z < 0.62 + math.sqrt(max(0, 0.42 ** 2 - (x - 0.5) ** 2))
    bricks(0, 1, 0, HIGH, 8, lambda x, z: inside(x, z) or z > 0.62 and math.hypot(x - 0.5, z - 0.62) < 0.52)
    box(-1, 2, 0, HIGH, 0.2, 0.22, "black", 0)
    arch_of_brick(0.5, 0.62, 0.42)
    cask_end(0.5, 0.53, 0.375, 0.02)
    for x in (0.27, 0.73):
        box(x - 0.09, x + 0.09, 0.0, 0.19, 0.0, 0.15, "oak", 0.01)
    box(0.1, 0.9, 0.0, 0.07, -0.01, 0.15, "oak", 0.01)
    posts(False)


def rack():
    """Wine laid down in a rack of crossed boards."""
    luck = random.Random(14)
    box(0, 1, 0, HIGH, 0.15, 0.17, "black", 0)
    bricks(0, 1, 0, 0.15, 3, near=-0.005)
    pitch, low, top = 0.293, 0.18, 1.14
    rows = 7
    for row in range(rows):
        for i in range(4):
            cx, cz = 0.06 + (i + 0.5 * (row % 2)) * pitch, low + (row + 0.35) * pitch / 2
            for dx, dz in ((0, -0.066), (-0.046, -0.012), (0.046, -0.012), (0, 0.042)):
                x, z = cx + dx, cz + dz
                if not 0.09 < x < 0.91 or not low + 0.03 < z < top - 0.03 or luck.random() < 0.2:
                    continue
                deep = luck.uniform(0.02, 0.05)
                kind = luck.choice(("bottle", "bottle", "bottle2"))
                rod((x, deep, z), (x, 0.14, z), 0.037, kind, 24)
                if luck.random() < 0.45:
                    rod((x, deep - 0.055, z), (x, deep, z), 0.015, kind, 14)
                    ball((x, deep - 0.055, z), 0.02, luck.choice(("seal", "seal", "wax")))
                else:
                    ring((x, deep, z), 0.026, 0.008, kind)
                    ball((x, deep - 0.001, z), (0.013, 0.006, 0.013), "black")
    inside = lambda x, z: 0.075 < x < 0.925 and low < z < top
    slope = 1.0
    crossed = lambda x, z: any(abs((x - 0.06 + s * (z - low - 0.35 * pitch / 2) * slope + pitch / 2 + 8 * pitch) % pitch) < 0.016 for s in (-1, 1))
    pierced(0.06, 0.94, low - 0.01, top + 0.01, 0.0, 0.1, "newoak", lambda x, z: crossed(x, z) and inside(x, z), 0.005)
    for z0, z1 in ((low - 0.035, low + 0.015), (top - 0.01, top + 0.05)):
        box(0.05, 0.95, z0, z1, -0.02, 0.14, "oak", 0.008)
    posts()


def jar(x, z, r, h, y, name="clay"):
    lathe([(0, 0), (r * 0.7, 0), (r * 0.95, h * 0.25), (r, h * 0.55), (r * 0.8, h * 0.8), (r * 0.6, h * 0.88), (r * 0.72, h * 0.93)], name, (x, y, z), 24)
    lathe([(r * 0.8, h * 0.88), (r * 0.76, h * 0.98), (r * 0.5, h * 1.04), (0, h * 1.06)], "sack", (x, y, z), 24)
    ring((x, y, z + h * 0.9), r * 0.74, 0.005, "rope", (0, 0, 0))


def shelves():
    """Shelves of jars and sacks, and a small cask with a candle's stump on it."""
    bricks(0, 1, 0, HIGH, 11, near=0.17)
    for x0, x1 in ((0, 0.075), (0.925, 1)):
        box(x0, x1, 0, HIGH, 0.0, 0.2, "oak", 0.008)
    box(0, 1, HIGH - 0.13, HIGH, -0.028, 0.2, "oak", 0.01)
    for z in (0.50, 0.82):
        box(0.06, 0.94, z - 0.03, z, -0.015, 0.2, "newoak", 0.006)
    for x, r, h, name in ((0.17, 0.062, 0.20, "clay"), (0.32, 0.055, 0.16, "whitewash"), (0.46, 0.066, 0.23, "clay"), (0.61, 0.05, 0.15, "clay"), (0.80, 0.075, 0.21, "whitewash")):
        jar(x, 0.82, r, h, 0.085, name)
    for i, x in enumerate((0.15, 0.24, 0.33, 0.42)):
        kind = ("bottle", "bottle2", "bottle", "bottle")[i]
        lathe([(0, 0), (0.036, 0), (0.037, 0.13), (0.014, 0.18), (0.013, 0.24), (0, 0.24)], kind, (x, 0.09, 0.50), 20)
        ball((x, 0.09, 0.745), 0.016, "seal")
    for i in range(3):
        ball((0.62 + i * 0.1, 0.09, 0.55 + 0.02 * (i % 2)), (0.075, 0.07, 0.055 + 0.015 * (i % 2)), "sack")
    ball((0.70, 0.09, 0.63), (0.085, 0.07, 0.05), "sack")
    cask_end(0.30, 0.21, 0.19, 0.0, 7)
    for x, w, h in ((0.70, 0.15, 0.30),):
        ball((x, 0.08, h * 0.5), (w, 0.10, h * 0.55), "sack")
        ball((x + 0.02, 0.06, h * 1.05), (0.05, 0.05, 0.05), "sack")
        ring((x + 0.02, 0.06, h * 0.97), 0.04, 0.009, "rope", (0, 0, 0))


def cellardoor():
    """Broad pale boards with a brace across them and a barred hole."""
    box(0, 1, 0, HIGH, 0.05, 0.08, "black", 0)
    hole = lambda x, z: 0.36 < x < 0.64 and 0.84 < z < 1.06
    for i in range(5):
        x0, x1 = 0.04 + i * 0.184, 0.04 + (i + 1) * 0.184 - 0.008
        for z0, z1 in ((0.02, 0.84), (0.84, 1.06), (1.06, HIGH - 0.02)):
            if hole((x0 + x1) / 2, (z0 + z1) / 2):
                continue
            box(x0, x1, z0, z1, 0.012 + 0.006 * (i % 2), 0.06, "newoak", 0.006)
    for z in (0.14, 0.70, 1.12):
        box(0.03, 0.97, z, z + 0.1, -0.02, 0.03, "oak", 0.01)
    box(0.06, 0.94, 0.42, 0.51, -0.014, 0.03, "oak", 0.01, -0.55)
    for i in range(4):
        rod((0.40 + i * 0.066, 0.02, 0.83), (0.40 + i * 0.066, 0.02, 1.07), 0.011, "iron", 10)
    for x0, x1 in ((0, 0.04), (0.96, 1)):
        box(x0, x1, 0, HIGH, 0.0, 0.08, "oak", 0.006)
    ring((0.87, -0.035, 0.60), 0.05, 0.012, "iron")
    ball((0.87, -0.035, 0.655), 0.022, "iron")


def lattice():
    """Flat bars riveted across each other, a chain and a padlock."""
    for i in range(6):
        x = 0.05 + i * 0.18
        box(x - 0.022, x + 0.022, 0, HIGH, 0.014, 0.03, "iron", 0.003)
    for i in range(7):
        z = 0.09 + i * 0.187
        box(0, 1, z - 0.022, z + 0.022, 0.0, 0.016, "iron", 0.003)
        for k in range(6):
            ball((0.05 + k * 0.18, -0.003, z), 0.012, "iron")
    for i in range(9):
        a = math.pi * i / 8
        ring((0.5 - 0.17 * math.cos(a), -0.02, 0.72 - 0.13 * math.sin(a)), 0.024, 0.008, "brass", (math.pi / 2, 0.8 * (i % 2), a))
    box(0.44, 0.56, 0.42, 0.55, -0.045, 0.0, "brass", 0.012)
    ring((0.5, -0.022, 0.56), 0.038, 0.01, "iron")
    ball((0.5, -0.047, 0.50), (0.014, 0.006, 0.014), "black")


def upright(r, h, at=(0, 0, 0)):
    """A cask on its end."""
    before = set(bpy.context.scene.objects)
    for i in range(18):
        a = 2 * math.pi * i / 18
        w = 0.98 * math.pi * r / 18
        lean = [(0.86, 0), (0.95, 0.2), (1.0, 0.5), (0.95, 0.8), (0.86, 1)]
        for (p, s), (q, t) in zip(lean, lean[1:]):
            points = [(c * w * m, -r * m + d, h * u) for d in (0, 0.03) for m, u in ((p, s), (q, t)) for c in (-1, 1)]
            mesh = bpy.data.meshes.new("stave")
            mesh.from_pydata(points, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 2, 6, 4), (1, 5, 7, 3), (0, 4, 5, 1), (2, 3, 7, 6)])
            o = bpy.data.objects.new("stave", mesh)
            bpy.context.scene.collection.objects.link(o)
            finish(o, ("stave", "stave", "newoak")[i % 3])
            o.rotation_euler.z = a
    for end in (0.05, 0.95):
        lathe([(0, h * end), (r * 0.88, h * end)], "newoak")
    for z, s in ((0.06, 0.90), (0.24, 0.975), (0.76, 0.975), (0.94, 0.90)):
        lathe([(r * s, h * (z - 0.035)), (r * s + 0.008, h * (z - 0.035)), (r * s + 0.008, h * (z + 0.035)), (r * s, h * (z + 0.035))], "iron")
    o = joined(before)
    o.matrix_world = Matrix.Translation(at)
    return o


def casks():
    upright(0.23, 0.62, (-0.15, 0.10, 0))
    upright(0.17, 0.44, (0.22, -0.16, 0))
    lying = upright(0.16, 0.44)
    lying.matrix_world = Matrix.Translation((-0.38, 0.07, 0.785)) @ Matrix.Rotation(math.pi / 2, 4, "Y")


def well():
    """A brick well with a windlass over it."""
    luck = random.Random(2)
    lathe([(0.0, 0.12), (0.26, 0.12)], "water")
    lathe([(0.27, 0), (0.37, 0), (0.37, 0.42), (0.27, 0.42), (0.27, 0)], "lime")
    for row in range(6):
        for i in range(16):
            a = 2 * math.pi * (i + 0.5 * (row % 2)) / 16
            box(-0.066, 0.066, row * 0.07 + 0.004, row * 0.07 + 0.066, -0.40 - luck.uniform(0, 0.01), -0.35, luck.choice(BRICKS), 0.008)
            o = bpy.context.object
            o.matrix_world = Matrix.Rotation(a, 4, "Z") @ Matrix.Translation(o.location)
    for i in range(12):
        box(-0.105, 0.105, 0.42, 0.475, -0.42, -0.25, "cobble", 0.012)
        o = bpy.context.object
        o.matrix_world = Matrix.Rotation(2 * math.pi * (i + 0.3) / 12, 4, "Z") @ Matrix.Translation(o.location)
    for s in (-1, 1):
        box(s * 0.37 - 0.03, s * 0.37 + 0.03, 0.44, 1.12, -0.035, 0.035, "oak", 0.008)
    rod((-0.42, 0, 0.95), (0.44, 0, 0.95), 0.045, "newoak")
    for i in range(7):
        ring((-0.08 + i * 0.026, 0, 0.95), 0.052, 0.012, "rope", (0, math.pi / 2, 0))
    rod((0.44, 0, 0.95), (0.44, -0.12, 0.88), 0.013, "iron", 10)
    rod((0.44, -0.12, 0.88), (0.52, -0.12, 0.88), 0.016, "newoak", 10)
    box(-0.45, 0.45, 1.10, 1.17, -0.05, 0.05, "oak", 0.01)
    rod((0.0, -0.055, 0.93), (0.0, -0.055, 0.70), 0.009, "rope", 8)
    lathe([(0, 0), (0.06, 0), (0.078, 0.13), (0.07, 0.13), (0.055, 0.02)], "stave", (0, -0.055, 0.53), 24)
    for z in (0.56, 0.63):
        ring((0, -0.055, z), 0.071, 0.006, "iron", (0, 0, 0))
    ring((0, -0.055, 0.66), 0.07, 0.005, "iron")


def chain(x, y, top, foot):
    many = round((top - foot) / 0.05)
    for i in range(many):
        ring((x, y, top - (i + 0.5) * (top - foot) / many), 0.026, 0.0075, "iron", (math.pi / 2, 0, (i % 2) * math.pi / 2))


def hoist():
    """Chains and hooks from the beams over a crate."""
    box(-0.42, 0.42, HIGH - 0.10, HIGH, -0.05, 0.05, "oak", 0.01)
    for x, foot in ((-0.27, 0.72), (0.02, 0.86), (0.30, 0.60)):
        chain(x, 0, HIGH - 0.1, foot)
        for i in range(9):
            a = math.pi * 1.35 * i / 8
            b = math.pi * 1.35 * (i + 1) / 8
            rod((x + 0.045 - 0.045 * math.cos(a), 0, foot - 0.03 - 0.05 * math.sin(a)), (x + 0.045 - 0.045 * math.cos(b), 0, foot - 0.03 - 0.05 * math.sin(b)), 0.011, "iron", 8)
    for i in range(4):
        z = i * 0.095
        box(-0.24, 0.24, z + 0.004, z + 0.088, -0.24, 0.24, ("newoak", "stave")[i % 2], 0.006)
    for x in (-0.22, 0.22):
        box(x - 0.035, x + 0.035, 0, 0.385, -0.258, 0.258, "oak", 0.006)
    box(-0.26, 0.26, 0.38, 0.40, -0.26, 0.26, "newoak", 0.006)
    ball((0.05, 0.0, 0.46), (0.15, 0.13, 0.08), "sack")
