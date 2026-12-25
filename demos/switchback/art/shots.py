"""Which views of each model the game holds. This table drives the renders (art/car/car.py for the cars, art/scenery.py for the rest) and art/bake.py, which packs them."""
import math
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[3] / "out" / "switchback" / "dusk"
OVER = 3
# Rows of the picture below the mountains.
VALLEY_TALL = 96

# Degrees the model is turned to its own right, seen from behind. The mirror image serves the other way.
# Close to the camera are the player, who mostly points within 32 degrees of it and is always the same colour, and a rival being passed, seen at 12 to 60.
PLAYER = [1.6 * k for k in range(21)]
CLOSE = [0, 7, 12, 16, 20, 24, 28, 31.5, 34.5, 37, 39.5, 42, 44.5, 47, 50, 53, 56, 60, 66, 72, 79, 87, 96, 107, 119, 133, 149, 165, 180]
MIDDLING = [1.2 * k for k in range(21)] + [26, 28.4, 30.8, 33.2, 35.6, 38, 40.4, 43, 46, 49, 54, 62, 72, 86, 104, 126, 152, 180]
# Metres from the camera where the watch changes from the close pictures to the middling ones, and from those to the far ones.
SWAPS = [7.8, 17.4]
# How sharp the pictures of the close and the player's sets are, by turn up to: those that pass by in a moment are smaller.
SHARP = {0: [(62, 0.68), (181, 0.5)], 3: [(181, 0.85)]}
FAR = [2.2 * k for k in range(28)] + [63, 68, 74, 82, 92, 104, 120, 140, 160, 180]
FACING = [0, 12, 24, 36, 48, 60, 75, 90]
SIGN = [0, 20, 40, 60]
ONE = [0]

# Each entry: (yaws, degrees the camera looks down, metres from the camera to the model, pixels for each metre).
VIEWS = {
    # Every car is this one: in grey, which the watch paints with a tint, then in the player's own paint.
    "car": [(CLOSE, 25, 5.8, 46), (MIDDLING, 11, 12, 30), (FAR, 4, 30, 12), (PLAYER, 25, 5.8, 46)],
    # The rest are seen from the front at 0.
    "chalet": [(FACING, 4, 20, 9), (FACING, 2, 50, 4)],
    "stand": [(FACING, 4, 20, 9), (FACING, 2, 50, 4)],
    "arrow": [(SIGN, 4, 14, 20), (ONE, 2, 40, 8)],
    "arrow_left": [(SIGN, 4, 14, 20), (ONE, 2, 40, 8)],
    "rocks": [(ONE, 10, 12, 24), (ONE, 4, 30, 9)],
    "lamp": [(ONE, 0, 15, 14), (ONE, 0, 40, 6)],
    "pine": [(ONE, 0, 30, 10), (ONE, 0, 60, 4.5)],
    "larch": [(ONE, 0, 30, 10), (ONE, 0, 60, 4.5)],
}
# What Blender renders of each: the grey car, and flat colours that say what is paint, a lamp or bare metal.
LAYERS = dict(car="car", parts="mask")
# Turns at which the shadow under a car is rendered, seen from the close pictures' height.
SHADOWS = [0, 6, 12, 18, 24, 30, 37, 45, 55, 66, 78, 90, 105, 125, 150, 180]
SHADOW_PIXELS = 7
SHADOW_REACH = 4.2
PLAYER_SET = 3
PLAYER_PAINT = "f28206"
# The player's car when it is seen from the side, then the rivals'.
PAINTS = [0xFF6E28, 0x3C86FF, 0xF0EAE4, 0xFFBE28]
# These stand beside the road and face it. The rest face whoever drives up to them.
TO_ROAD = ("chalet", "stand")
# Half a picture's side, in metres.
REACH = dict(car=3.0, chalet=9.5, stand=8.5, arrow=3.2, arrow_left=3.2, rocks=2.6, lamp=6.2, pine=13.0, larch=11.0)


def frames(name):
    return [(size, yaw, *shot) for size, (yaws, *shot) in enumerate(VIEWS[name]) for yaw in yaws]


def file(name, size, yaw):
    return SOURCE / f"{name}-{size}-{round(yaw * 10)}.png"


def side(name, pixels):
    return round(2 * REACH[name] * pixels) * OVER


# Metres.
CAR_LONG, CAR_WIDE = 4.3, 1.9
# car.py aims this high over the ground, so the ground under the car is below the middle of its pictures.
AIM = 0.68


def foot(name, down, away, reach=None):
    """How far down a picture the model's origin is, from 0 to 1."""
    if name != "car":
        return 0.5
    dip = math.radians(down)
    return 0.5 * (1 + AIM * math.cos(dip) / ((away + AIM * math.sin(dip)) * (reach or REACH[name]) / away))


def car_jobs():
    view = lambda name, size, yaw, down, away, pixels: dict(yaw=-yaw, pitch=down, distance=away, fov=2 * math.degrees(math.atan(REACH["car"] / away)), size=side("car", pixels), dusk=True,
                                                            paint_color=PLAYER_PAINT if size == PLAYER_SET else "c4c4c4", output=str(file(name, size, yaw)))
    cars = [dict(view(name, *shot), layer=layer, samples=48 if name == "car" else 16) for shot in frames("car") for name, layer in LAYERS.items()]
    _, down, away, _ = VIEWS["car"][0]
    size = round(2 * SHADOW_REACH * SHADOW_PIXELS) * OVER
    return cars + [dict(view("shadow", 0, yaw, down, away, 1), size=size, fov=2 * math.degrees(math.atan(SHADOW_REACH / away)), layer="shadow", samples=64) for yaw in SHADOWS]
