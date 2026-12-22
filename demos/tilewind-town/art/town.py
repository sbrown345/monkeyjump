"""Builds a market square in Tilewind's valley and renders a panorama from every spot the camera can stand on.

blender -b --factory-startup --python demos/tilewind-town/art/town.py -- spots
blender -b --factory-startup --python demos/tilewind-town/art/town.py -- frames SHARD SHARDS
blender -b --factory-startup --python demos/tilewind-town/art/town.py -- still map|X,Y,HEADING NAME
blender -b --factory-startup --python demos/tilewind-town/art/town.py -- save
blender -b --factory-startup --python demos/tilewind-town/art/town.py -- lantern

`spots` writes the lattice of spots to out/tilewind-town/town.json. `frames` renders them to raw/.
Needs out/tilewind/world.npz and level.json, which Tilewind's own art scripts write.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / "tilewind" / "art")]
import plan as T
import scene as S

OUT = T.OUT
RING = 72
PIP_HEIGHTS, CAMERA_HEIGHTS = (0.35, 0.9), (0.35, 0.9, 1.5, 2.1)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def level_ground():
    """Flattens the valley's village into a square, where nothing grows."""
    gx, gy = np.meshgrid(S.AXIS, S.AXIS)
    away = np.hypot(gx - T.CENTRE[0], gy - T.CENTRE[1])
    z = S.LEVEL["nodes"]["village"]["z"]
    w = 1 - smoothstep(20, 27, away)
    S.GROUND = S.GROUND * (1 - w) + z * w
    S.PATH = np.where(away < 21, 1.2, S.PATH)
    np.savez_compressed(OUT / "world.npz", ground=S.GROUND, path=S.PATH)
    return z


def spot(x, y, z=0.0, turn=0.0):
    return Matrix.Translation((T.CENTRE[0] + x, T.CENTRE[1] + y, S.LEVEL["nodes"]["village"]["z"] + z)) @ Matrix.Rotation(math.radians(turn), 4, "Z")


def shift(x, y, z):
    return Matrix.Translation((x, y, z))


def fountain(kit):
    kit.lathe("stone", [(1.75, -0.1), (1.75, 0.5), (1.9, 0.5), (1.9, 0.62), (1.55, 0.62), (1.5, 0.3)], spot(0, 0), 16, smooth=False, caps=False)
    kit.lathe("water", [(1.55, 0.44), (0.02, 0.46)], spot(0, 0), 24, caps=False)
    kit.lathe("stone", [(0.42, 0), (0.3, 0.3), (0.2, 1.3), (0.85, 1.6), (0.92, 1.74), (0.7, 1.74), (0.2, 1.66)], spot(0, 0), 12, smooth=False)
    kit.lathe("fall", [(0.93, 1.72), (1.12, 1.4), (1.22, 0.46)], spot(0, 0), 24, caps=False)
    kit.lathe("stone", [(0.16, 1.6), (0.12, 2.3), (0.42, 2.45), (0.36, 2.52)], spot(0, 0), 10, smooth=False)
    kit.lathe("fall", [(0.42, 2.5), (0.6, 2.25), (0.7, 1.74)], spot(0, 0), 16, caps=False)
    kit.ball("flowerB", 0.26, spot(0, 0, 2.75))


def stall(kit, x, y, turn, cloth, goods):
    at = spot(x, y, 0, turn)
    kit.box("wood", (2.5, 0.9, 0.12), at @ shift(0, 0, 0.86))
    kit.box("wood", (2.4, 0.8, 0.8), at @ shift(0, 0, 0.4))
    for sx in (-1.3, 1.3):
        for sy, h in ((-0.75, 2.05), (0.75, 2.5)):
            kit.box("wood", (0.1, 0.1, h), at @ shift(sx, sy, h / 2))
    for k in range(6):
        a, b = -1.5 + k * 0.5, -1.0 + k * 0.5
        front, back = (-1.05, 2.0), (0.95, 2.62)
        verts = [(px, py, pz + dz) for dz in (0, 0.07) for px, (py, pz) in ((a, front), (b, front), (b, back), (a, back))]
        kit.add(cloth if k % 2 else "sail", verts, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (3, 0, 4, 7)], at)
    for k in range(9):
        kit.ball(goods[k % len(goods)], 0.15, at @ shift(-1.0 + (k % 5) * 0.5, -0.22 + 0.4 * (k // 5), 1.03), rings=5, sides=8)


def barrel(kit, x, y, size=1.0):
    kit.lathe("wood", [(0.3, 0), (0.4, 0.4), (0.3, 0.85)], spot(x, y) @ Matrix.Scale(size, 4), 10)
    kit.lathe("iron", [(0.375, 0.18), (0.385, 0.26)], spot(x, y) @ Matrix.Scale(size, 4), 10)
    kit.lathe("iron", [(0.385, 0.56), (0.375, 0.64)], spot(x, y) @ Matrix.Scale(size, 4), 10)


def crate(kit, x, y, z, size, turn):
    at = spot(x, y, z, turn)
    kit.box("wood", (size, size, size), at @ shift(0, 0, size / 2))
    for s in (-1, 1):
        kit.box("bark", (size * 1.06, size * 1.06, size * 0.14), at @ shift(0, 0, size / 2 + s * size * 0.43))


def tower(kit, x, y, turn):
    at = spot(x, y, 0, turn)
    kit.box("stone", (4.3, 4.3, 1.1), at @ shift(0, 0, 0.5))
    kit.box("plaster", (3.8, 3.8, 7.4), at @ shift(0, 0, 3.8))
    for sx in (-1, 1):
        for sy in (-1, 1):
            kit.box("stone", (0.5, 0.5, 7.6), at @ shift(sx * 1.8, sy * 1.8, 3.8))
            kit.box("wood", (0.28, 0.28, 2.0), at @ shift(sx * 1.6, sy * 1.6, 8.7))
    for z in (4.6, 7.6):
        kit.box("wood", (4.3, 4.3, 0.24), at @ shift(0, 0, z))
    for quarter in range(4):
        side = at @ Matrix.Rotation(math.pi / 2 * quarter, 4, "Z")
        kit.lathe("wood", [(0.98, 0), (0.98, 0.14)], side @ shift(0, -1.88, 6.1) @ Matrix.Rotation(math.pi / 2, 4, "X"), 16, smooth=False)
        kit.lathe("lamp", [(0.8, 0.14), (0.8, 0.18)], side @ shift(0, -1.88, 6.1) @ Matrix.Rotation(math.pi / 2, 4, "X"), 16, smooth=False)
        kit.box("iron", (0.09, 0.06, 0.62), side @ shift(0, -2.1, 6.36))
        kit.box("iron", (0.44, 0.06, 0.09), side @ shift(0.2, -2.1, 6.1))
        kit.box("window", (0.7, 0.14, 1.1), side @ shift(0, -1.9, 3.2))
    kit.box("wood", (1.2, 0.2, 2.0), at @ shift(0, -1.95, 1.4))
    kit.lathe("lamp", [(0.62, 8.05), (0.5, 8.6), (0.2, 8.95)], at, 10)
    kit.lathe("roof2", [(3.2, 9.6), (1.3, 11.4), (0.03, 14.0)], at @ Matrix.Rotation(math.pi / 4, 4, "Z"), 4, smooth=False)


def arch(kit, x, y, turn, width, height):
    """A gate to walk through, along its own y."""
    at = spot(x, y, 0, turn)
    for s in (-1, 1):
        kit.box("stone", (1.0, 1.2, height), at @ shift(s * (width / 2 + 0.5), 0, height / 2))
        kit.lathe("roof", [(0.95, height + 1.0), (0.03, height + 2.0)], at @ shift(s * (width / 2 + 0.5), 0, 0) @ Matrix.Rotation(math.pi / 4, 4, "Z"), 4, smooth=False)
        kit.box("stone", (1.15, 1.35, 1.0), at @ shift(s * (width / 2 + 0.5), 0, height + 0.5))
    n = 8
    ring = [(math.cos(math.pi * k / n) * width / 2, height - 0.9 + math.sin(math.pi * k / n) * 0.9) for k in range(n + 1)]
    for (ax, az), (bx, bz) in zip(ring[:-1], ring[1:]):
        verts = [(px, py, pz) for py in (-0.5, 0.5) for px, pz in ((ax, az), (bx, bz), (bx, height + 0.8), (ax, height + 0.8))]
        kit.add("stone", verts, [(0, 1, 2, 3), (7, 6, 5, 4), (1, 0, 4, 5), (3, 2, 6, 7)], at)
    kit.box("roof", (width + 0.4, 1.5, 0.2), at @ shift(0, 0, height + 0.9))


def balustrade(kit, a, b):
    a, b = Vector((*a, 0)), Vector((*b, 0))
    turn = math.degrees(math.atan2(b.y - a.y, b.x - a.x))
    mid, length = (a + b) / 2, (b - a).length
    kit.box("stone", (length, 0.34, 0.16), spot(mid.x, mid.y, 0.9, turn))
    kit.box("stone", (length, 0.4, 0.2), spot(mid.x, mid.y, 0.1, turn))
    for k in range(int(length / 0.45) + 1):
        p = a + (b - a) * (k * 0.45 / length)
        kit.lathe("stone", [(0.09, 0.15), (0.14, 0.4), (0.08, 0.85)], spot(p.x, p.y), 6)


def planter(kit, x, y, turn, length):
    at = spot(x, y, 0, turn)
    kit.box("stone", (length, 0.7, 0.45), at @ shift(0, 0, 0.22))
    for k in range(int(length / 0.28)):
        u = -length / 2 + 0.16 + k * 0.28
        kit.ball("leaf", 0.2, at @ shift(u, 0.08 * (-1) ** k, 0.5), rings=5, sides=8)
        kit.ball("flowerA" if k % 3 else "flowerB", 0.13, at @ shift(u, 0.12 * (-1) ** (k + 1), 0.72), rings=4, sides=6)


def dress():
    kit = S.Kit("town")
    for x, y, turn, w, d, h, roof in T.HOUSES:
        S.house(kit, T.CENTRE[0] + x, T.CENTRE[1] + y, turn, w, d, h, roof)
    fountain(kit)
    for one in T.STALLS:
        stall(kit, *one)
    tower(kit, *T.TOWER)
    for one in T.ARCHES:
        arch(kit, *one)
    for a, b in T.WALLS:
        balustrade(kit, a, b)
    for one in T.PLANTERS:
        planter(kit, *one)
    for one in T.BARRELS:
        barrel(kit, *one)
    for one in T.CRATES:
        crate(kit, *one)
    posts = S.Kit("lanterns")
    for x, y in T.LANTERNS:
        S.lantern(posts, T.CENTRE[0] + x, T.CENTRE[1] + y)
    # The watch draws the lanterns itself, so only their light and shadows are in the pictures.
    for obj in posts.finish():
        obj.visible_camera = False
    for x, y, scale, kind in T.TREES:
        S.tree(kit, T.CENTRE[0] + x, T.CENTRE[1] + y, scale, kind)
        kit.lathe("stone", [(0.95, 0), (0.95, 0.38), (0.75, 0.38), (0.75, 0.2)], spot(x, y), 10, smooth=False)
    for (ax, ay), (bx, by) in T.BUNTING:
        a, b = Vector((ax, ay, 0)), Vector((bx, by, 0))
        n = int((b - a).length / 0.55)
        for k in range(n + 1):
            u = k / n
            p = a + (b - a) * u
            z = 4.3 - 1.0 * 4 * u * (1 - u) * 0.8
            d = (b - a).normalized() * 0.17
            kit.add(("stripe", "flowerB", "roof2", "sail")[k % 4], [(p.x - d.x, p.y - d.y, z), (p.x + d.x, p.y + d.y, z), (p.x, p.y, z - 0.42)], [(0, 1, 2)], spot(0, 0))
    kit.finish()


def build(preview=False):
    level_ground()
    S.HOMES = []
    # The valley's own well and landing pad stand where the square goes.
    cam = S.build(preview)
    for obj in list(bpy.data.objects):
        if obj.type != "MESH" or not obj.name.startswith(("village", "pads", "lamps", "plants")):
            continue
        clear_square(obj)
    S.lights[:] = [l for l in S.lights if math.hypot(l[0] - T.CENTRE[0], l[1] - T.CENTRE[1]) > T.CLEARED]
    dress()
    (OUT / "lights.json").write_text(json.dumps(S.lights))
    bpy.context.view_layer.update()
    return cam


def clear_square(obj):
    import bmesh
    b = bmesh.new()
    b.from_mesh(obj.data)
    inside = [v for v in b.verts if math.hypot(v.co.x - T.CENTRE[0], v.co.y - T.CENTRE[1]) < T.CLEARED]
    bmesh.ops.delete(b, geom=inside, context="VERTS")
    b.to_mesh(obj.data)
    b.free()


def around(x, y, heights, count):
    """How far it is to the nearest thing in every direction, looking level from a few heights."""
    scene, graph = bpy.context.scene, bpy.context.evaluated_depsgraph_get()
    base = S.LEVEL["nodes"]["village"]["z"]
    out = []
    for k in range(count):
        a = 2 * math.pi * k / count
        way = Vector((math.sin(a), math.cos(a), 0))
        far = T.SIGHT
        for h in heights:
            hit, where, *_ = scene.ray_cast(graph, Vector((x, y, base + h)), way, distance=T.SIGHT)
            if hit:
                far = min(far, math.hypot(where.x - x, where.y - y))
        out.append(round(far, 3))
    return out


def find_spots(spacing):
    spots = []
    for obj in bpy.data.objects:
        if obj.name.startswith("lanterns"):
            obj.hide_viewport = True
    bpy.context.view_layer.update()
    for j in range(-60, 61):
        for i in range(-60, 61):
            x, y = T.lattice(i, j, spacing)
            if not T.walkable(x, y):
                continue
            x, y = x + T.CENTRE[0], y + T.CENTRE[1]
            room = around(x, y, CAMERA_HEIGHTS, RING)
            post = min(math.hypot(x - T.CENTRE[0] - a, y - T.CENTRE[1] - b) for a, b in T.LANTERNS)
            if min(room) >= T.CLEARANCE and post >= T.POST_CLEARANCE:
                spots.append(dict(i=i, j=j, x=round(x, 4), y=round(y, 4), reach=around(x, y, PIP_HEIGHTS, T.REACH_WAYS)))
    return joined(spots)


def joined(spots):
    """The spots one can walk to from the start."""
    at = {(s["i"], s["j"]): s for s in spots}
    edge = [min(at, key=lambda k: math.dist(T.lattice(*k), T.START))]
    reached = set(edge)
    while edge:
        i, j = edge.pop()
        slant = j & 1
        for one in ((i - 1, j), (i + 1, j), *((i + slant + side, j + up) for side in (-1, 0) for up in (-1, 1))):
            if one in at and one not in reached:
                reached.add(one)
                edge.append(one)
    return [s for s in spots if (s["i"], s["j"]) in reached]


def panorama_camera(cam, scene):
    c = cam.data
    c.type = "PANO"
    c.panorama_type = "CENTRAL_CYLINDRICAL"
    c.central_cylindrical_range_u_min, c.central_cylindrical_range_u_max = -math.pi, math.pi
    c.central_cylindrical_range_v_min, c.central_cylindrical_range_v_max = -T.BELOW / T.FOCAL, T.ABOVE / T.FOCAL
    c.central_cylindrical_radius = 1.0
    scene.render.resolution_x, scene.render.resolution_y = T.AROUND, T.TALL


def lantern_sprites():
    """The lantern's post and glass as sprites, both in the same frame, with the foot at the bottom."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    S.make_materials(preview=True)
    kit = S.Kit("lantern")
    S.lantern(kit, 0, 0, 0)
    parts = kit.finish()
    scene = S.cycles(100, 64)
    scene.render.resolution_x, scene.render.resolution_y = T.POST_PIXELS
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.world = bpy.data.worlds.new("world")
    scene.world.use_nodes = True
    next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (0.5, 0.55, 0.7, 1)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4
    sun.rotation_euler = Vector((-0.55, 0.8, -1.0)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = T.POST_METRES
    cam.matrix_world = Matrix.Translation((0, -6, T.POST_METRES / 2)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.image_settings.color_mode = "RGBA"
    for name in ("post", "glass"):
        for obj in parts:
            obj.hide_render = obj.data.materials[0].name.startswith("lamp") != (name == "glass")
        scene.render.filepath = str(OUT / f"{name}.png")
        bpy.ops.render.render(write_still=True)


def eye(x, y, z):
    return Matrix.Translation((x, y, z + T.EYE)) @ Matrix.Rotation(math.pi / 2, 4, "X")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    mode = S.ARGS[0]
    z = S.LEVEL["nodes"]["village"]["z"]
    if mode == "spots":
        build()
        spots = find_spots(T.SPACING)
        (OUT / "town.json").write_text(json.dumps(dict(z=z, spots=spots)))
        print(len(spots), "spots,", round(len(spots) * T.SPACING ** 2 * 0.866), "m2")
    elif mode == "lantern":
        lantern_sprites()
    elif mode == "save":
        build(preview=True)
        S.cycles(1000, 64)
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "town.blend"))
    elif mode == "still":
        cam = build(preview=True)
        scene = S.cycles(800, 48)
        scene.cycles.use_denoising = True
        scene.view_settings.view_transform = "Standard"
        if S.ARGS[1] == "map":
            cam.matrix_world = Matrix.Translation((T.CENTRE[0], T.CENTRE[1] - 30, 38)) @ Matrix.Rotation(math.radians(40), 4, "X")
        else:
            x, y, heading = map(float, S.ARGS[1].split(","))
            cam.matrix_world = Matrix.Translation((T.CENTRE[0] + x, T.CENTRE[1] + y, z + T.EYE)) @ Matrix.Rotation(-math.radians(heading), 4, "Z") @ Matrix.Rotation(math.radians(81), 4, "X")
        scene.render.filepath = str(OUT / f"{S.ARGS[2]}.png")
        bpy.ops.render.render(write_still=True)
    else:
        shard, shards = int(S.ARGS[1]), int(S.ARGS[2])
        cam = build()
        scene = S.cycles(T.TALL, 24)
        S.passes(scene)
        panorama_camera(cam, scene)
        folder = OUT / "raw"
        folder.mkdir(exist_ok=True)
        for k, spot in enumerate(json.loads((OUT / "town.json").read_text())["spots"]):
            path = folder / f"{k:04d}.exr"
            if k % shards != shard or path.exists():
                continue
            cam.matrix_world = eye(spot["x"], spot["y"], z)
            scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
