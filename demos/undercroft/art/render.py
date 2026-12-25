"""Photographs the walls, the ground, the stairs and what stands about, into out/undercroft/raw.

blender -b --factory-startup --python demos/undercroft/art/render.py -- [name ...]

A name is a part of a wall, a thing that stands, "ground-<floor>", "stairs-<floor>" or "climb-<floor>".
Without one it does them all, a few at a time.
"""
import math
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cellars
import chapel
import flights
import grounds
import parts as P
import plan as K

RAW = K.OUT / "raw"
AT_ONCE = 3
MODELS = {"ossuary": P, "cellars": cellars, "chapel": chapel}
# The lantern hangs to the right of the eye, a little ahead of it, as art/bake.py has it.
SIDE, AHEAD, UP, SWAY = 0.35, 0.15, -0.12, 0.14


def set_up(floor, samples=64, ambient=0.035):
    scene, cam = P.stage(ambient)
    P.quick(scene, samples)
    if floor["name"] != "ossuary":
        MODELS[floor["name"]].materials()
    P.material("heaven", (0.13, 0.21, 0.50), 0.8, noise=0.3, bump=0.1, scale=4)
    P.material("carpet", (0.55, 0.07, 0.08), 0.95, noise=0.35, bump=0.4, scale=16)
    P.material("day", tuple(min(1, 0.45 + 0.6 * v) for v in floor["day"]), glow=2.2)
    return scene, cam


def write(scene, name):
    scene.render.filepath = str(RAW / f"{name}.png")
    bpy.ops.render.render(write_still=True)


def wall(floor, part):
    scene, cam = set_up(floor)
    light = P.lamp(scene, (0, 0, 0), 19)
    getattr(MODELS[floor["name"]], part)()
    for i, slant in enumerate(K.SLANTS):
        P.photograph(scene, cam, light, slant, RAW / f"{part}-{i:02d}.png", floor["wall"])


def view(scene, cam, eye, heading, wide, tall):
    """The game's own view: level, 90 degrees across."""
    ahead, right = Vector((math.sin(heading), math.cos(heading), 0)), Vector((math.cos(heading), -math.sin(heading), 0))
    cam.matrix_world = Matrix.Translation(eye) @ Matrix((right, (0, 0, 1), -ahead)).transposed().to_4x4()
    lens = cam.data
    lens.sensor_fit, lens.sensor_width, lens.lens, lens.clip_start = "HORIZONTAL", P.SENSOR, P.SENSOR / 2, 0.01
    lens.shift_x = lens.shift_y = 0
    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = wide, tall, 100
    r.pixel_aspect_x = r.pixel_aspect_y = 1
    return ahead, right


def stand(floor, name):
    how = K.STANDS[name]
    scene, cam = set_up(floor, 96, 0.05)
    light = P.lamp(scene, (0, 0, 0), 22)
    before = set(scene.objects)
    getattr(MODELS[floor["name"]], name)()
    bpy.context.view_layer.update()
    pivot = bpy.data.objects.new("pivot", None)
    scene.collection.objects.link(pivot)
    for o in set(scene.objects) - before - {pivot}:
        keep = o.matrix_world.copy()
        o.parent = pivot
        o.matrix_world = keep
    high = floor["wall"]
    for yaw in range(how["yaws"]):
        pivot.rotation_euler.z = 2 * math.pi * yaw / how["yaws"] / how.get("folds", 1)
        eye = Vector((0, -K.STAND_FROM, K.EYE))
        view(scene, cam, eye, 0, K.STAND_SIZE, K.STAND_SIZE)
        cam.data.lens = P.SENSOR * K.STAND_FROM / K.STAND_FRAME
        cam.data.shift_y = (high / 2 - K.EYE) / K.STAND_FRAME
        light.location = eye + Vector((0.9, 0.3, -0.2))
        write(scene, f"{name}-{yaw}")


def carried(scene, floor):
    """The lantern itself, with the falloff that plan.lantern has and the light's own colour."""
    most = max(floor["lantern"])
    o = P.lamp(scene, (0, 0, 0), 19 * 1.9 ** 2)
    o.data.color = tuple((v / most) ** 1.6 for v in floor["lantern"])
    nodes, links = o.data.node_tree.nodes, o.data.node_tree.links
    fall = next(n for n in nodes if n.type == "LIGHT_FALLOFF")
    fall.inputs["Smooth"].default_value = 1.9 ** 2
    links.new(fall.outputs["Quadratic"], nodes["Emission"].inputs["Strength"])
    return o


def hang(light, eye, ahead, right, sway=0.0):
    light.location = eye + right * (SIDE + sway) + ahead * AHEAD + Vector((0, 0, UP))


def ground(floor):
    scene, cam = set_up(floor, 48, 0.30)
    light = P.lamp(scene, (0, 0, 0), 15)
    paving, ceiling = grounds.PAVING[floor["name"]]
    grounds.paved(paving)
    grounds.paved(ceiling)
    # What wet stone mirrors: a lantern held out at arm's length.
    P.ball((0, 0, 0), 0.055, "flame")
    flame = bpy.context.object
    P.MATERIALS["flame"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 26
    flame.visible_camera = flame.visible_diffuse = flame.visible_shadow = False
    wide = K.GROUND_WIDE * 3
    for turning in (False, True):
        for i in range(turning, K.PHASES):
            a = i / K.PHASES * math.pi / 2 if turning else 0
            back = -K.BACK if turning else i / K.PHASES - K.BACK
            eye = Vector((0.5 + math.sin(a) * back, -0.5 + math.cos(a) * back, K.EYE))
            ahead, right = view(scene, cam, eye, a, wide, 2 * K.GROUND_TALL * 3)
            sway = SWAY * math.sin(2 * math.pi * i / K.PHASES) * (0.5 if turning else 1)
            hang(light, eye, ahead, right, sway)
            flame.location = eye + right * (SIDE * 0.6 + sway) + ahead * 1.75 + Vector((0, 0, UP))
            write(scene, f"ground-{floor['name']}-{'t' if turning else 's'}{i}")


def flight(floor):
    scene, cam = set_up(floor, 96)
    flights.FLIGHTS[floor["name"]](floor["day"])
    return scene, cam, carried(scene, floor)


def stairs(floor):
    scene, cam, light = flight(floor)
    name = f"stairs-{floor['name']}"
    for i, (x, y, heading, _) in enumerate(K.stair_views()):
        eye = Vector((0.5 + x, y, K.EYE))
        ahead, right = view(scene, cam, eye, heading, K.SCREEN, K.SCREEN)
        hang(light, eye, ahead, right)
        write(scene, f"{name}-v{i:02d}")
    for i, slant in enumerate(K.SLANTS):
        away = K.STAIRS_AHEAD if i == K.MOST else K.STAIRS_TURNED
        a = math.atan(2 * away * (slant - 1) / (slant + 1))
        eye = Vector((0.5, -away, K.EYE))
        ahead, right = Vector((math.sin(a), math.cos(a), 0)), Vector((math.cos(a), -math.sin(a), 0))
        hang(light, eye, ahead, right)
        P.frame(scene, cam, eye, (ahead.x, ahead.y), ((0, 0), (1, 0), floor["wall"]), K.WIDE * P.OVER, K.TALL * P.OVER)
        write(scene, f"{name}-{i:02d}")


def climb(floor):
    """The walk up the flight, with the square it is climbed from still in sight."""
    scene, cam, light = flight(floor)
    before = set(scene.objects)
    getattr(MODELS[floor["name"]], floor["parts"][0])()
    side = P.joined(before)
    left, right = Matrix.Rotation(math.pi / 2, 4, "Z"), Matrix.Rotation(-math.pi / 2, 4, "Z")
    P.copies(side, [Matrix.Translation((0, y - 1, 0)) @ left for y in (0, -1)] + [Matrix.Translation((1, y, 0)) @ right for y in (0, -1)])
    for quarter in grounds.PAVING[floor["name"]]:
        grounds.paved(quarter, 0.5, -1.5, 1)
    for i in range(K.CLIMB):
        t = i / (K.CLIMB - 1)
        y = -0.5 - K.BACK + 2.75 * t
        slope = flights.RISE / flights.RUN
        foot = min(flights.TOP, max(0, (y + 0.14 - flights.FIRST) * slope + flights.RISE * 0.5))
        eye = Vector((0.5 + 0.018 * math.sin(i * math.pi / 2), y, K.EYE + foot + 0.018 * (i % 2)))
        ahead, right = view(scene, cam, eye, 0, 2 * K.CLIMB_SIZE, 2 * K.CLIMB_SIZE)
        cam.matrix_world = cam.matrix_world @ Matrix.Rotation(0.13 * math.sin(math.pi * min(1, t * 1.25)), 4, "X")
        # Nearer than in a passage, or it would swing into the wall of the flight.
        hang(light, eye, ahead, right, 0.05 * math.sin(i * math.pi / 2) - 0.13)
        write(scene, f"climb-{floor['name']}-{i:02d}")


def main(names):
    jobs = {}
    for floor in K.FLOORS:
        jobs |= {p: (wall, floor, p) for p in floor["parts"]} | {n: (stand, floor, n) for n in floor["stands"].values()}
        jobs |= {f"{kind}-{floor['name']}": (make, floor) for kind, make in (("ground", ground), ("stairs", stairs), ("climb", climb))}
    if names:
        for name in names:
            make, *of = jobs[name]
            make(*of)
        return
    here = [bpy.app.binary_path, "-b", "--factory-startup", "-t", "6", "--python-exit-code", "1", "--python", __file__, "--"]
    with ThreadPoolExecutor(AT_ONCE) as pool:
        list(pool.map(lambda name: subprocess.run([*here, name], check=True), jobs))


if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    main(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
