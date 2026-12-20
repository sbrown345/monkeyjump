"""Bake three scenery views and the shared live face list. Run with Python 3."""
from pathlib import Path
import json
import math
import struct
import zlib

ROOT = Path(__file__).parent
SIZE = 233
faces = []


def quad(color, *points):
    faces.append((color, points))


def wall(color, x0, x1, bottom, top, z):
    quad(color, (x0, bottom, z), (x1, bottom, z), (x1, top, z), (x0, top, z))


def floor(color, x0, x1, z0, z1):
    quad(color, (x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1))


def side_panel(color, x, bottom, top, near, far):
    quad(color, (x, bottom, far), (x, bottom, near),
         (x, top, near), (x, top, far))


quad(0x172733, (-3.95, 3.7, 2.25), (3.95, 3.7, 2.25),
     (3.95, 3.7, 14), (-3.95, 3.7, 14))
for z in (12.3, 9.9, 7.4, 5.0, 3.0):
    quad(0x343642, (-3.95, 3.43, z), (3.95, 3.43, z),
         (3.95, 3.43, z + .29), (-3.95, 3.43, z + .29))
    wall(0x66504E, -3.95, 3.95, 3.43, 3.71, z)

for row in range(7, -1, -1):
    for col in range(5):
        x = (col - 2.5) * 1.55
        z = 3 + row * 1.55
        floor([0x34434C, 0x3D4D54, 0x46555A, 0x32434A][(row + col * 3) % 4],
              x, x + 1.53, 1.35 if row == 0 else z, z + 1.53)

# The runner is scenery geometry, so its gold trim projects with the floor.
floor(0x512A39, -.99, .99, 1.35, 10.3)
for x in (-.88, .8):
    floor(0xBA8460, x, x + .08, 1.35, 10.3)
for z in (3.1, 4.65, 6.2, 7.75, 9.3):
    quad(0xB47F60, (0, 0, z - .41), (.47, 0, z), (0, 0, z + .41), (-.47, 0, z))
    quad(0x77384A, (0, 0, z - .28), (.32, 0, z), (0, 0, z + .28), (-.32, 0, z))

wall(0x233744, -4, 4, 0, 3.7, 13.8)
wall(0x3D777E, -1.05, 1.05, .12, 2.72, 13.77)
wall(0x173746, -.83, .83, .18, 2.61, 13.74)
for x in (-.45, 0, .45):
    wall(0x729C98, x - .055, x + .055, .24, 2.56, 13.71)
wall(0x9AB4A3, -.8, .8, 1.63, 1.71, 13.7)

for side in (-1, 1):
    x = side * 3.95
    side_panel(0x384653 if side < 0 else 0x465562, x, 0, 3.7, 2.25, 14)
    for bottom, top, color in ((0.0, .43, 0x1D303D), (.43, .51, 0x857266), (2.81, 2.91, 0x8C7466)):
        side_panel(color, x, bottom, top, 2.25, 14)
    for z in (11.8, 9.4, 7.1, 4.9):
        side_panel(0x637078, x, .51, 2.81, z, z + .22)
    for z in (11.7, 9.25, 6.85, 4.65):
        side_panel(0x84695D, x, 1.04, 2.37, z - 1.32, z - .27)
        side_panel(0x244652, x, 1.14, 2.27, z - 1.22, z - .37)
        quad(0x57908D, (x, 1.68, z - 1.08), (x, 1.91, z - .8),
             (x, 1.68, z - .52), (x, 1.45, z - .8))
    x0, x1 = sorted((side * 1.36, side * 1.91))
    edge = side * 1.36
    quad(0x684844, (edge, 0, 8.8), (edge, 0, 9.4),
         (edge, 2.22, 9.4), (edge, 2.22, 8.8))
    wall(0x9E6654, x0, x1, 0, 2.25, 8.8)
    wall(0xCA9270, x0 - .11, x1 + .11, 0, .24, 8.79)
    wall(0xE1A57B, x0 - .05, x1 + .05, 2.08, 2.22, 8.77)
    wall(0xB77A60, x0 + .12, x1 - .12, .34, 1.92, 8.76)

for i in range(11):
    a, b = i * math.pi / 11, (i + 1) * math.pi / 11
    inner = [(1.36 * math.cos(t), 2.17 + 1.36 * math.sin(t)) for t in (a, b)]
    (ax, ay), (bx, by) = inner
    quad(0x784B43, (ax, ay, 8.81), (bx, by, 8.81), (bx, by, 9.4), (ax, ay, 9.4))
    quad([0xDB9D74, 0xBF8061, 0xE4A17A][i % 3],
         *[(r * math.cos(t), 2.17 + r * math.sin(t), 8.8)
           for r, t in ((1.36, a + .012), (1.9, a + .012), (1.9, b - .012), (1.36, b - .012))])

LAMPS = (-1.63, 1.63)
for x in LAMPS:
    wall(0x634450, x - .05, x + .05, 1.61, 2.26, 8.58)
    wall(0x59434B, x - .24, x + .24, 1.42, 1.98, 8.56)
    wall(0xCE8243, x - .19, x + .19, 1.48, 1.91, 8.55)
    wall(0xFFE1A1, x - .11, x + .11, 1.53, 1.84, 8.53)
    wall(0x8B573F, x - .025, x + .025, 1.47, 1.92, 8.52)


def build_vault():
    quad(0x122837, (-4, 3.8, 1.35), (4, 3.8, 1.35),
         (4, 3.8, 14), (-4, 3.8, 14))
    for z in (11, 8, 5, 2):
        wall(0x386071, -4, 4, 3.55, 3.8, z)
    for row in range(5, -1, -1):
        for col in range(5):
            x, z = (col - 2.5) * 1.6, 1.35 + 2.12 * row
            floor((0x27424D, 0x34535E, 0x3D6068)[(row + col) % 3],
                  x, x + 1.57, z, z + 2.08)
    floor(0x1E3445, -1.0, 1.0, 1.35, 11)
    for z in (4.0, 5.9, 7.8, 9.7):
        quad(0x508282, (0, 0, z - .42), (.52, 0, z), (0, 0, z + .42), (-.52, 0, z))
        quad(0x345969, (0, 0, z - .29), (.36, 0, z), (0, 0, z + .29), (-.36, 0, z))
        for x in (-.73, .73):
            floor(0x709290, x - .045, x + .045, z - .20, z + .20)
    for side in (-1, 1):
        x = side * 4.0
        side_panel(0x1E394A, x, 0, 3.8, 1.35, 14)
        side_panel(0x426573, x, .35, .5, 1.35, 14)
        for z in (5, 8, 11):
            side_panel(0x315565, x, .5, 3.55, z, z + .42)
            side_panel(0x57877E, x, 1.1, 3, z + .5, z + 1.7)
            side_panel(0x254B60, x, 1.22, 2.87, z + .63, z + 1.57)
        for z in (5, 8, 11):
            for y in (1.54, 1.94, 2.34):
                quad(0x6B9A93, (x, y, z + .84), (x, y + .13, z + 1.1),
                     (x, y, z + 1.36), (x, y - .13, z + 1.1))
            side_panel(0x7B8470, x, .52, .63, z - .1, z + .54)
            side_panel(0x7B8470, x, 3.20, 3.32, z - .1, z + .54)
        floor(0x52747A, side * .94 - .04, side * .94 + .04, 1.35, 11)
    wall(0x183845, -4, 4, 0, 3.8, 13.9)
    wall(0x37616D, -1.72, 1.72, 0, 3.25, 10.85)
    wall(0x82AEA0, -1.43, 1.43, .03, 2.89, 10.83)
    wall(0x184350, -1.21, 1.21, .03, 2.68, 10.81)
    wall(0x226476, -1.16, 1.16, .1, 2.44, 10.8)
    wall(0x409690, -.85, .85, .17, 2.28, 10.79)
    quad(0xD2AD72, (-.38, 2.97, 10.81), (0, 3.23, 10.81),
         (.38, 2.97, 10.81), (0, 2.71, 10.81))
    quad(0x408C8B, (-.24, 2.97, 10.80), (0, 3.13, 10.80),
         (.24, 2.97, 10.80), (0, 2.81, 10.80))
    for x in LAMPS:
        wall(0x517E7D, x - .22, x + .22, 1.42, 2.06, 8.56)
        wall(0xADF5DC, x - .11, x + .11, 1.53, 1.84, 8.53)


def project(point, camera):
    x, y, z = point
    camera_x, camera_z, yaw = camera
    c, s = math.cos(yaw), math.sin(yaw)
    x, z = x - camera_x, z - camera_z
    depth = x * s + z * c
    return 116 + 137 * (x * c - z * s) / depth, 91 + 137 * (1.58 - y) / depth


def dungeon_prop(name, x, z, footprint, yaw=0):
    """Read the two bundled GLBs in their exported Blender axis convention."""
    data = (ROOT / "art" / f"{name}.glb").read_bytes()
    json_size, = struct.unpack_from("<I", data, 12)
    model = json.loads(data[20:20 + json_size])
    binary = 28 + json_size

    def accessor(index, layout):
        entry = model["accessors"][index]
        view = model["bufferViews"][entry["bufferView"]]
        start = binary + view.get("byteOffset", 0) + entry.get("byteOffset", 0)
        return list(struct.iter_unpack(layout, data[start:start + entry["count"] * struct.calcsize(layout)]))

    source = []
    for node in model["nodes"]:
        if "mesh" not in node:
            continue
        tx, ty, tz = node["translation"]
        for primitive in model["meshes"][node["mesh"]]["primitives"]:
            coords = accessor(primitive["attributes"]["POSITION"], "<fff")
            points = [(100 * a + tx, 100 * c + ty, -100 * b + tz) for a, b, c in coords]
            indices = [value for (value,) in accessor(primitive["indices"], "<H")]
            material = model["materials"][primitive["material"]]["name"]
            for i in range(0, len(indices), 3):
                source.append((material, tuple(points[index] for index in indices[i:i + 3])))

    c, d = math.cos(yaw), math.sin(yaw)
    rotated = [(material, tuple((a * c + b * d, y, b * c - a * d) for a, y, b in triangle))
               for material, triangle in source]
    vertices = [p for _, triangle in rotated for p in triangle]
    lo = [min(p[i] for p in vertices) for i in range(3)]
    hi = [max(p[i] for p in vertices) for i in range(3)]
    scale = footprint / max(hi[0] - lo[0], hi[2] - lo[2])
    center_x, center_z = (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2
    palette = {"Wood": (151, 88, 53), "Steel": (155, 146, 130), "DarkSteel": (86, 83, 83)}
    for material, triangle in rotated:
        a, b, f = triangle
        u = tuple(b[i] - a[i] for i in range(3))
        v = tuple(f[i] - a[i] for i in range(3))
        nx, ny, nz = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        magnitude = math.sqrt(nx * nx + ny * ny + nz * nz)
        if magnitude < 1e-9:
            continue
        light = .52 + .48 * max(0, (-.42 * nx + .8 * ny - .42 * nz) / magnitude)
        r, g, b = (int(channel * light) for channel in palette[material])
        color = r << 16 | g << 8 | b
        yield color, tuple((x + (a - center_x) * scale, (y - lo[1]) * scale,
                            z + (b - center_z) * scale) for a, y, b in triangle)


def baked_dressing(camera):
    props = [("Barrel", -3.53, 5.8, .79, 0),
             ("Barrel", -3.55, 6.65, .72, .38),
             ("Chest", 3.46, 6.35, .9, -1.15)]
    contacts = []
    meshes = []
    for name, x, z, footprint, yaw in props:
        radius = footprint * .52
        contacts.append((0x263039, tuple((x + radius * math.cos(i * math.tau / 12), .005,
                                         z + radius * math.sin(i * math.tau / 12))
                                        for i in range(12))))
        meshes.extend(dungeon_prop(name, x, z, footprint, yaw))
    c, d = math.cos(camera[2]), math.sin(camera[2])
    meshes.sort(key=lambda face: sum(p[0] * d + p[2] * c for p in face[1]), reverse=True)
    return contacts + meshes


def bake(camera, path):
    pixels = bytearray(SIZE * SIZE * 3)
    for y in range(SIZE):
        for x in range(SIZE):
            rgb = (49, 64, 73) if y >= 152 else (23, 39, 51)
            offset = (y * SIZE + x) * 3
            pixels[offset:offset + 3] = bytes(rgb)
    lamps = [project((x, 1.69, 8.55), camera) for x in LAMPS]
    window = project((0, 1.65, 13.7), camera)
    for color, points in faces + baked_dressing(camera):
        vertices = [project(p, camera) for p in points]
        rgb = ((color >> 16) & 255, (color >> 8) & 255, color & 255)
        for y in range(max(0, math.floor(min(v[1] for v in vertices))),
                       min(SIZE, math.ceil(max(v[1] for v in vertices)))):
            edges = sorted(ax + (y + .5 - ay) * (bx - ax) / (by - ay)
                           for (ax, ay), (bx, by) in zip(vertices, vertices[1:] + vertices[:1])
                           if min(ay, by) <= y + .5 < max(ay, by))
            for left, right in zip(edges[::2], edges[1::2]):
                for x in range(max(0, math.ceil(left - .5)), min(SIZE, math.ceil(right - .5))):
                    light = sum(max(0, 1 - math.hypot(x - lx, (y - ly) * .75) / 62) ** 2
                                for lx, ly in lamps)
                    floor_bounce = sum(max(0, 1 - math.hypot((x - lx) * 1.5, y - ly - 25) / 38) ** 2
                                       for lx, ly in lamps) if y > 109 else 0
                    vignette = max(.72, 1 - ((x - 116) ** 2 + (y - 114) ** 2) / 68000)
                    moonlight = max(0, 1 - math.hypot((x - window[0]) * 1.5, y - window[1] - 24) / 50) ** 2
                    noise = ((x * 53 + y * 29 + x * y * 7) % 3) - 1
                    offset = (y * SIZE + x) * 3
                    pixels[offset:offset + 3] = bytes(
                        max(0, min(255, int((c + (light + floor_bounce * .31) * warm + moonlight * cool)
                                            * vignette) + noise))
                        for c, warm, cool in zip(rgb, (112, 67, 26), (5, 22, 29)))
    stride = SIZE * 3
    raw = b"".join(b"\0" + pixels[i:i + stride] for i in range(0, len(pixels), stride))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    path.write_bytes(b"\x89PNG\r\n\x1a\n" +
                     chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 8, 2, 0, 0, 0)) +
                     chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def live_light(color, points, vault):
    x, y, z = (sum(p[i] for p in points) / len(points) for i in range(3))
    warmth = sum(max(0, 1 - math.sqrt((x - lamp)**2 + (y - 1.5)**2 + (z - 8.55)**2) / 4.2)**2
                 for lamp in LAMPS)
    cool = max(0, 1 - math.sqrt(x*x + (y - 1.05)**2 + (z - 13.7)**2) / 4.1)**2
    changes = ((18, 57, 55) if vault else (97, 62, 30))
    rgb = ((color >> 16) & 255, (color >> 8) & 255, color & 255)
    r, g, b = (min(255, c + int(warmth * warm + cool * blue))
               for c, warm, blue in zip(rgb, changes, (11, 39, 52)))
    return r << 16 | g << 8 | b


def live_dressing():
    groups = []
    for x, z in ((-3.53, 5.8), (-3.55, 6.65)):
        shell = []
        for y, next_y, lower, upper, color in ((0, .23, .32, .39, 0x825032),
                                               (.23, .32, .39, .39, 0x5C6266),
                                               (.32, .66, .39, .39, 0x966043),
                                               (.66, .74, .39, .37, 0x717477),
                                               (.74, .89, .37, .31, 0x9B6647)):
            for facet in range(6):
                a = (facet - .5) * math.tau / 6
                b = (facet + .5) * math.tau / 6
                pts = tuple((x + radius * math.sin(t), height, z - radius * math.cos(t))
                            for radius, height, t in ((lower, y, a), (lower, y, b),
                                                        (upper, next_y, b), (upper, next_y, a)))
                shell.append((color, pts))
        shell.append((0xAF8056, tuple((x + .31 * math.sin(t), .89, z - .31 * math.cos(t))
                                     for t in ((i - .5) * math.tau / 6 for i in range(6)))))
        groups.append((x, z, shell))

    left, right, near, far = 3.12, 3.87, 6.02, 6.69
    chest = [
        (0x8C563A, ((left, 0, near), (right, 0, near), (right, .48, near), (left, .48, near))),
        (0x704027, ((left, 0, far), (left, 0, near), (left, .48, near), (left, .61, far))),
        (0x835738, ((right, 0, near), (right, 0, far), (right, .61, far), (right, .48, near))),
        (0x805034, ((right, 0, far), (left, 0, far), (left, .61, far), (right, .61, far))),
        (0xA9754D, ((left, .48, near), (right, .48, near), (right, .61, far), (left, .61, far))),
        (0xB99862, ((3.4, .24, near - .012), (3.56, .24, near - .012),
                    (3.56, .46, near - .012), (3.4, .46, near - .012))),
    ]
    groups.append(((left + right) / 2, (near + far) / 2, chest))
    return groups


def emit_live_props():
    lines = []
    for x, z, group in live_dressing():
        parts = []
        for color, points in group:
            a, b, c = points[:3]
            ux, uy, uz = (b[i] - a[i] for i in range(3))
            vx, vy, vz = (c[i] - a[i] for i in range(3))
            normal = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
            center = tuple(sum(p[i] for p in points) / len(points) for i in range(3))
            outward = (center[0] - x, center[1] - .42, center[2] - z)
            length = math.sqrt(sum(v*v for v in normal))
            sign = -1 if sum(n*d for n, d in zip(normal, outward)) < 0 else 1
            nx, ny, nz = (sign * n / length for n in normal)
            lamp_x = -1.63 if x < 0 else 1.63
            direction = (lamp_x - center[0], 1.69 - center[1], 8.5 - center[2])
            distance = math.sqrt(sum(v*v for v in direction))
            brightness = .59 + .37 * max(0, (nx * direction[0] + ny * direction[1] + nz * direction[2]) / distance)
            rgb = ((color >> 16) & 255, (color >> 8) & 255, color & 255)
            lit = tuple(min(255, int(value * brightness + warm * max(0, 1 - distance / 5.5)))
                        for value, warm in zip(rgb, (35, 21, 11)))
            rgb24 = lit[0] << 16 | lit[1] << 8 | lit[2]
            coords = ", ".join(str(round(value, 5)) for point in points for value in point)
            parts.append(f"        [{[round(n, 5) for n in (nx, ny, nz)]}, [0x{rgb24:06x}, {coords}]]")
        lines.append(f"    [{x}, {z}, [\n" + ",\n".join(parts) + "\n    ]]")
    return "const LANTERN_PROPS = [\n" + ",\n".join(lines) + "\n];\n"


def write_rgba(path, width, height, raw):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    path.write_bytes(b"\x89PNG\r\n\x1a\n" +
                     chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)) +
                     chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def bake_keeper(path):
    width, height = 32, 44
    layers = [
        (0x213041, ((11, 34), (15, 34), (15, 43), (6, 43), (7, 39))),
        (0x213041, ((18, 34), (23, 34), (25, 39), (26, 43), (17, 43))),
        (0x294B58, ((8, 19), (23, 19), (28, 38), (4, 38))),
        (0x426F75, ((8, 22), (16, 26), (13, 36), (6, 36))),
        (0x678B83, ((22, 21), (27, 26), (24, 31), (19, 26))),
        (0xB18A58, ((7, 30), (25, 30), (25, 32), (7, 32))),
        (0xD4B477, ((14, 29), (18, 29), (18, 33), (14, 33))),
        (0x678A91, ((3, 17), (7, 8), (14, 1), (21, 3), (28, 14), (25, 23), (8, 23))),
        (0x3D616F, ((4, 17), (10, 11), (22, 11), (26, 18), (24, 24), (8, 24))),
        (0x223441, ((8, 18), (12, 13), (22, 13), (25, 18), (20, 22), (11, 22))),
        (0xFFF0AC, ((12, 16), (15, 16), (15, 18), (12, 18))),
        (0xFFF0AC, ((19, 16), (22, 16), (22, 18), (19, 18))),
    ]
    pixels = bytearray(width * height * 4)
    for color, points in layers:
        rgba = bytes((color >> 16, color >> 8 & 255, color & 255, 255))
        for y in range(height):
            crossings = sorted(ax + (y + .5 - ay) * (bx - ax) / (by - ay)
                               for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1])
                               if min(ay, by) <= y + .5 < max(ay, by))
            for a, b in zip(crossings[::2], crossings[1::2]):
                for x in range(max(0, math.ceil(a - .5)), min(width, math.ceil(b - .5))):
                    offset = (y * width + x) * 4
                    pixels[offset:offset + 4] = rgba
    stride = width * 4
    raw = b"".join(b"\0" + pixels[i:i+stride] for i in range(0, len(pixels), stride))
    write_rgba(path, width, height, raw)


def bake_glow(path):
    size = 48
    raw = b"".join(b"\0" + bytes(
        channel for x in range(size)
        for channel in (255, 151, 58, int(214 * max(0, 1 - math.hypot(x - 23.5, y - 23.5) / 23.5)**1.6))
    ) for y in range(size))

    write_rgba(path, size, size, raw)


if __name__ == "__main__":
    for index, camera in enumerate(((.75, 0, -.22), (0, 0, 0), (-.75, 0, .22))):
        bake(camera, ROOT / "resources" / "drawables" / f"view{index}.png")
    bake_glow(ROOT / "resources" / "drawables" / "lantern-glow.png")
    bake_keeper(ROOT / "resources" / "drawables" / "keeper.png")

    def emit(name, vault=False):
        lines = []
        for color, points in faces:
            coords = ", ".join(str(float(value)) for point in points for value in point)
            lit = live_light(color, points, vault)
            lines.append(f"    [0x{lit:06x}, {coords}]")
        return f"const {name} = [\n" + ",\n".join(lines) + "\n];\n"

    hall = emit("LANTERN_FACES")
    faces.clear()
    build_vault()
    (ROOT / "source" / "LanternFaces.mc").write_text(
        hall + "\n" + emit("LANTERN_VAULT_FACES", vault=True) + "\n" + emit_live_props())
