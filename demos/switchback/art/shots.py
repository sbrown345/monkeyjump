"""Which views of each model the game holds. This table drives the renders (art/car/car.py for the cars, art/scenery.py for the rest) and art/bake.py, which packs them."""
import math
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[3] / "out" / "switchback" / "dusk"
OVER = 3
# Rows of the picture below the mountains.
VALLEY_TALL = 96

# Degrees the model is turned to its own right, seen from behind. The mirror image serves the other way.
# Close to the camera are the player, who mostly points within 32 degrees of it, and a rival being passed, seen at 12 to 60.
CLOSE = [1.15 * k for k in range(29)] + [34.5, 37, 39.5, 42, 44.5, 47, 50, 53, 56, 60, 66, 72, 79, 87, 96, 107, 119, 133, 149, 165, 180]
MIDDLING = [1.2 * k for k in range(21)] + [26, 28.4, 30.8, 33.2, 35.6, 38, 40.4, 43, 46, 49, 54, 62, 72, 86, 104, 126, 152, 180]
# Metres from the camera where the watch changes from the close pictures to the middling ones, and from those to the far ones.
SWAPS = [7.8, 17.4]
# How sharp the close pictures are, by turn up to: those that pass by in a moment are smaller.
SHARP = [(33, 0.93), (62, 0.76), (181, 0.56)]
FAR = [2.2 * k for k in range(28)] + [63, 68, 74, 82, 92, 104, 120, 140, 160, 180]
FACING = [0, 12, 24, 36, 48, 60, 75, 90]
SIGN = [0, 20, 40, 60]
ONE = [0]

# Each entry: (yaws, degrees the camera looks down, metres from the camera to the model, pixels for each metre).
VIEWS = {
    # Every car is this one, in grey. The watch paints it with a tint.
    "car": [(CLOSE, 25, 5.8, 46), (MIDDLING, 11, 12, 30), (FAR, 4, 30, 12)],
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
# Rendered in both: what differs is paint.
PAINTED = dict(car="c4c4c4", copper="a04a20")
# The player's car, then the rivals'.
PAINTS = [0xF0825A, 0x4A86E0, 0xE6DAD0, 0xECB83A]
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


def foot(name, down, away):
    """How far down a picture the model's origin is, from 0 to 1."""
    if name != "car":
        return 0.5
    dip = math.radians(down)
    return 0.5 * (1 + AIM * math.cos(dip) / ((away + AIM * math.sin(dip)) * REACH[name] / away))


def car_jobs():
    return [dict(yaw=-yaw, pitch=down, distance=away, fov=2 * math.degrees(math.atan(REACH["car"] / away)), size=side("car", pixels), samples=24, dusk=True, brake=True,
                 paint_color=colour, sun_dir=[3, -5, 2.2], output=str(file(name, size, yaw))) for size, yaw, down, away, pixels in frames("car") for name, colour in PAINTED.items()]
