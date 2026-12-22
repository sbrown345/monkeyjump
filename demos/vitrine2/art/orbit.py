"""What Blender and the baker share: the props, and the spots each one is seen from."""
import math
from pathlib import Path

OUT = Path(__file__).resolve().parents[3] / "out" / "vitrine2"
YAWS = 36
PITCHES = [6, 18, 30, 42, 54, 66]
LIGHTS = 16
DISTANCE = 7.0
# Height of the centre each prop turns about, half the width of its picture there, pixels a side and mesh cells a side.
# A prop with one cell is bent by a single best transform instead of a mesh.
PROPS = {
    "chest": (0.69, 1.12, 222, 3),
    "crown": (0.25, 0.42, 112, 1),
    "goblet": (0.36, 0.42, 112, 1),
    "vase": (0.42, 0.48, 112, 1),
    "coins": (0.10, 0.44, 112, 1),
}
VIEWS = [(row, k) for row in range(len(PITCHES)) for k in range(YAWS)]


def name(prop, row, k):
    return f"{prop}-{row}-{k:02d}"


def basis(yaw, pitch):
    """Eye direction from the centre, right and up. Yaw 0 looks at the front, which faces -Y."""
    cy, sy, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch)
    return (sy * cp, -cy * cp, sp), (cy, sy, 0.0), (-sy * sp, cy * sp, cp)
