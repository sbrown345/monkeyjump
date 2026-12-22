"""The town's plan, and the numbers its scripts and the watch share. Places are metres east and north of the square's centre, and up from its paving."""
import math
import random
from pathlib import Path

OUT = Path(__file__).resolve().parents[3] / "out" / "tilewind-3d"

FOCAL = 320
# Farther off than this, in metres, small parts are left out and an arch is a single picture.
SIMPLE = 10
EYE = 2.1
AHEAD = 3.7
# Pixels to a metre of texture at a metre from the nearest place the camera can stand, and the most and least of them.
FINE, FINEST, COARSEST = 140, 30, 13
FLOOR = 20.0
# Pixels to a metre of the paving's two maps, and metres to a tile of the finer one.
FLOOR_FINE, FLOOR_COARSE = 48, 20
FLOOR_TILE = 2.5

# x, y, turn, width, depth, height, roof, walls
HOUSES = [
    (4.4, 13.0, 0, 5.4, 5.0, 2.9, "red", "cream"), (11.2, 11.2, -45, 4.8, 5.0, 2.6, "blue", "stone"),
    (13.9, 4.2, -90, 5.2, 5.0, 2.7, "red", "sand"), (13.9, -8.4, -90, 5.0, 5.0, 2.6, "blue", "cream"),
    (8.5, -13.9, 200, 4.8, 4.6, 2.7, "red", "rose"), (-5.6, -13.6, 180, 5.0, 5.0, 2.9, "blue", "cream"),
    (-12.8, -10.8, 135, 4.8, 5.0, 2.6, "red", "stone"), (-12.0, 11.6, 45, 5.0, 5.2, 2.7, "red", "rose"),
]
TOWER = (-4.4, 13.6)
STALLS = [(-6.6, 5.8, 30, "red"), (-7.2, -5.4, 150, "blue"), (6.8, -7.2, 215, "green")]
ARCHES = [(1.6, -17.0, 0, 4.2, 3.3), (14.6, -2.2, 90, 4.2, 3.3)]
FENCES = [((-14.2, -6.6), (-14.2, 7.6))]
PLANTERS = [(0.4, 10.0, 0, 2.4), (-13.2, 0.4, 90, 3.0), (10.5, 7.4, 90, 2.0)]
BARRELS = [(9.7, -10.6), (-8.4, 9.6), (-2.0, -10.8), (8.0, 10.6), (10.6, 0.9)]
CRATES = [(-9.0, -8.4, 15, 0.95), (4.9, -11.0, 10, 0.85), (-8.2, -9.3, 50, 0.7)]
LANTERNS = [(-4.2, 4.2), (4.2, 4.2), (4.2, -4.2), (-4.2, -4.2), (-12.4, 5.6), (-12.4, -5.2), (4.2, -10.2), (10.9, -4.9), (10.9, 0.4), (-1.0, -14.2)]
TREES = [(7.2, 6.2, "round", 1.15), (-11.6, 7.6, "tall", 0.95), (-1.8, -20.6, "round", 1.0), (6.0, -20.4, "tall", 1.0), (18.6, 1.4, "round", 1.1), (18.6, -6.2, "tall", 1.0)]
# The pigs' mud, beyond the east arch: x, y, radius. Then each pig: x, y, the way it looks (clockwise from north) and its size.
MUD = (17.4, -2.2, 1.95)
PIGS = [(18.2, -1.2, 235, 1.35), (18.4, -3.1, 295, 1.15), (16.8, -3.4, 330, 0.8)]
# A pig's picture in metres and pixels to a metre, its row of the feet, and how many poses it has.
PIG_WIDE, PIG_TALL, PIG_PIXELS, PIG_FOOT, PIG_POSES = 1.6, 1.25, 80, 88, 3
BUNTING = [((-2.3, 11.6), (11.3, 3.4)), ((11.4, -7.0), (-3.4, -11.2)), ((-3.4, -11.2), (-10.6, -8.8))]
STARS = [(-2.6, 7.6), (3.4, 8.6), (8.6, 3.0), (9.4, -2.0), (17.4, -2.2), (5.6, -5.0), (1.6, -7.8), (1.6, -13.4), (1.6, -18.4), (-4.6, -9.0), (-9.6, -2.6), (-10.6, 2.6), (-9.0, 6.6), (-5.2, 0.4), (5.2, 0.6)]
# Up among the roofs, for a flyer.
HIGH_STARS = [(0, 0, 4.6), (4.4, 13.0, 7.0), (13.9, 4.2, 6.6), (-5.6, -13.6, 7.0), (-12.0, 11.6, 6.6), (1.6, -17.0, 6.4), (14.6, -2.2, 6.4), (-9.5, 0.0, 5.5)]
START = (1.6, -12.8)
# The camera's grounds, as circles: x, y, radius.
GROUNDS = [(0, 0, 11.0), (-7.5, 0, 6.5), (5, -1, 9), (1.6, -13, 3.0), (1.6, -18.5, 3.6), (12, -2.2, 2.5), (17, -2.2, 3.2)]
ROUTE = [(1.6, -9.0), (0.4, -5.6), (-4.8, -2.4), (-8.6, -1.4), (-9.6, 2.4), (-6.0, 3.4), (-2.6, 6.6), (2.6, 7.4), (5.4, 3.2), (5.6, 0.0), (9.8, -2.2), (16.6, -2.2), (16.4, -1.0), (15.4, -2.6), (10.4, -2.4), (5.2, -3.4), (2.4, -7.0), (1.6, -12.0), (1.6, -18.4), (2.6, -18.6), (1.6, -14.0)]


def turned(x, y, turn):
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    return lambda p: (x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c, p[2])


class Thing:
    """Something solid that the watch sorts by distance. Its faces are rectangles, seen from in front with the first corner at the top left."""

    def __init__(self, name, x, y, turn=0):
        self.name, self.x, self.y, self.turn = name, x, y, turn
        self.faces = []

    def face(self, name, corner, right, down, parts, columns=0, reach=(0.6, 0.7), both=False):
        """`parts` are the models in the picture."""
        at = turned(0, 0, self.turn)
        o, u, v = turned(self.x, self.y, self.turn)(corner), at(right), at(down)
        self.faces.append(dict(name=f"{self.name}-{name}", o=o, u=u, v=v, parts=parts, columns=columns, reach=reach, both=both))


def house_faces(k, x, y, turn, w, d, h):
    t = Thing(f"house{k}", x, y, turn)
    body, roof = f"house{k}-body", f"house{k}-roof"
    peak = w * 0.62
    over, lip = 0.38, 0.35
    top = h + peak + 0.24
    wide = w + 2 * over + 0.1
    t.face("front", (-wide / 2, -d / 2, top), (wide, 0, 0), (0, 0, -top), [body, roof], 2)
    t.face("back", (wide / 2, d / 2, top), (-wide, 0, 0), (0, 0, -top), [body, roof], 2)
    t.face("east", (w / 2, -d / 2, h + 0.1), (0, d, 0), (0, 0, -h - 0.1), [body], 2)
    t.face("west", (-w / 2, d / 2, h + 0.1), (0, -d, 0), (0, 0, -h - 0.1), [body], 2)
    fall = over * peak / (w / 2)
    long = d + 2 * lip
    down = (w / 2 + over, 0, -(peak + fall))
    ridge = h + peak + 0.2
    t.face("slope-east", (0, -long / 2, ridge), (0, long, 0), down, [roof], 2, (0.5, 0.4))
    t.face("slope-west", (0, long / 2, ridge), (0, -long, 0), (-down[0], 0, down[2]), [roof], 2, (0.5, 0.4))
    return t


def box_faces(t, part, w, d, h, columns=1, base=0.0, reach=(0.4, 0.5), roofless=True):
    t.face("front", (-w / 2, -d / 2, base + h), (w, 0, 0), (0, 0, -h), [part], columns, reach)
    t.face("back", (w / 2, d / 2, base + h), (-w, 0, 0), (0, 0, -h), [part], columns, reach)
    t.face("east", (w / 2, -d / 2, base + h), (0, d, 0), (0, 0, -h), [part], columns, reach)
    t.face("west", (-w / 2, d / 2, base + h), (0, -d, 0), (0, 0, -h), [part], columns, reach)
    if not roofless:
        t.face("top", (-w / 2, d / 2, base + h), (w, 0, 0), (0, -d, 0), [part], columns, reach)


def things():
    out = [house_faces(k, *one[:6]) for k, one in enumerate(HOUSES)]
    t = Thing("tower", *TOWER)
    box_faces(t, "tower-body", 4.3, 4.3, 8.0, 2, reach=(0.6, 0.6))
    side = 3.3 * math.sqrt(2)
    for name, way in (("south", 0), ("east", 90), ("north", 180), ("west", 270)):
        r = turned(0, 0, way)
        half = side / 2
        t.face(f"cap-{name}", r((-half, 0, 13.4)), r((side, 0, 0)), r((0, -half, -5.6)), ["tower-cap"], 1, (0.8, 0.9))
    out.append(t)
    for k, (x, y, turn, width, height) in enumerate(ARCHES):
        for s, name in ((-1, "left"), (1, "right")):
            at = turned(x, y, turn)((s * (width / 2 + 0.55), 0, 0))
            t = Thing(f"arch{k}-{name}", at[0], at[1], turn)
            box_faces(t, f"arch{k}-body", 1.1, 1.2, height + 1.0, 1, reach=(0.3, 0.3))
            out.append(t)
        t = Thing(f"arch{k}-span", x, y, turn)
        up = height + 1.55
        low = height - 1.05
        t.face("front", (-width / 2 - 0.02, -0.55, up), (width + 0.04, 0, 0), (0, 0, low - up), [f"arch{k}-body"], 2, (0.3, 0.2))
        t.face("back", (width / 2 + 0.02, 0.55, up), (-width - 0.04, 0, 0), (0, 0, low - up), [f"arch{k}-body"], 2, (0.3, 0.2))
        ring = arch_ring(width, height, 3)
        for i, ((ax, az), (bx, bz)) in enumerate(zip(ring[:-1], ring[1:])):
            t.face(f"under{i}", (ax, -0.55, az), (bx - ax, 0, bz - az), (0, 1.1, 0), [f"arch{k}-body"], 1, (0.25, 0.4))
        # All of it at once, for when it is far away.
        half = width / 2 + 1.12
        t.face("whole", (-half, 0, up), (2 * half, 0, 0), (0, 0, -up), [f"arch{k}-body"], 1, (1.0, 0.1), True)
        out.append(t)
    for k, (x, y, turn, _) in enumerate(STALLS):
        t = Thing(f"stall{k}", x, y, turn)
        p = [f"stall{k}-body"]
        t.face("back", (1.45, 0.75, 2.5), (-2.9, 0, 0), (0, 0, -2.5), p, 2, (0.3, 0.1), True)
        t.face("counter-west", (-1.25, 0.45, 1.0), (0, -0.9, 0), (0, 0, -1.0), p, 1, (0.02, 0.3))
        t.face("counter-east", (1.25, -0.45, 1.0), (0, 0.9, 0), (0, 0, -1.0), p, 1, (0.02, 0.3))
        t.face("goods", (-1.25, 0.45, 0.93), (2.5, 0, 0), (0, -0.9, 0), p, 1, (0.6, 0.3))
        t.face("front", (-1.45, -0.46, 2.15), (2.9, 0, 0), (0, 0, -2.15), p, 2, (0.6, 0.5))
        t.face("cloth", (-1.55, 0.95, 2.66), (3.1, 0, 0), (0, -2.05, -0.68), [f"stall{k}-cloth"], 2, (0.3, 0.3), True)
        out.append(t)
    for k, (x, y, turn, long) in enumerate(PLANTERS):
        t = Thing(f"planter{k}", x, y, turn)
        p = [f"planter{k}"]
        t.face("top", (-long / 2, 0.35, 0.5), (long, 0, 0), (0, -0.7, 0), p, 1, (0.7, 0.2))
        for name, a, u in (("front", (-long / 2, -0.35, 1.0), (long, 0, 0)), ("back", (long / 2, 0.35, 1.0), (-long, 0, 0)), ("east", (long / 2, -0.35, 1.0), (0, 0.7, 0)), ("west", (-long / 2, 0.35, 1.0), (0, -0.7, 0))):
            t.face(name, a, u, (0, 0, -1.0), p, 1, (0.4, 0.35))
        out.append(t)
    for k, (x, y, turn, size) in enumerate(CRATES):
        t = Thing(f"crate{k}", x, y, turn)
        box_faces(t, f"crate{k}", size, size, size, 1, roofless=False)
        out.append(t)
    for k, ((ax, ay), (bx, by)) in enumerate(FENCES):
        long = math.dist((ax, ay), (bx, by))
        n = round(long / 3.6)
        for i in range(n):
            u = (i + 0.5) / n
            t = Thing(f"fence{k}-{i}", ax + (bx - ax) * u, ay + (by - ay) * u, math.degrees(math.atan2(by - ay, bx - ax)))
            t.face("side", (-long / n / 2, 0, 1.75), (long / n, 0, 0), (0, 0, -1.75), [f"fence{k}"], 2, (0.6, 0.6), True)
            out.append(t)
    for k, ((ax, ay), (bx, by)) in enumerate(BUNTING):
        long = math.dist((ax, ay), (bx, by))
        n = round(long / 3.7)
        for i in range(n):
            u = (i + 0.5) / n
            high, low = 5.0, 3.0
            t = Thing(f"bunting{k}-{i}", ax + (bx - ax) * u, ay + (by - ay) * u, math.degrees(math.atan2(by - ay, bx - ax)))
            t.face("side", (-long / n / 2, 0, high), (long / n, 0, 0), (0, 0, low - high), [f"bunting{k}"], 1, (0.3, 0.3), True)
            out.append(t)
    return out


def arch_ring(width, height, n):
    return [(-math.cos(math.pi * k / n) * width / 2, height - 1.05 + math.sin(math.pi * k / n) * 1.05) for k in range(n + 1)]


def sprites():
    """Things as round as a tree look the same from everywhere. Name, width and height in metres, parts, and where each one stands."""
    fine = lambda kind: [(x, y, s) for x, y, k, s in TREES if k == kind]
    return [
        dict(name="round", wide=4.4, tall=4.6, parts=["tree-round"], at=fine("round"), px=30),
        dict(name="tall", wide=2.4, tall=5.4, parts=["tree-tall"], at=fine("tall"), px=30),
        dict(name="barrel", wide=1.0, tall=1.0, parts=["barrel"], at=[(x, y, 1) for x, y in BARRELS], px=48, foot=0.35, until=16),
        dict(name="lantern", wide=0.9, tall=2.7, parts=["lantern"], at=[(x, y, 1) for x, y in LANTERNS], px=48),
        dict(name="fountain", wide=4.2, tall=3.3, parts=["fountain"], at=[(0, 0, 1)], px=44, foot=1.8),
    ]


def standing():
    """Places the camera can be, low and high."""
    rng = random.Random(3)
    out = []
    for x, y, r in GROUNDS:
        for _ in range(60):
            a, q = rng.uniform(0, 2 * math.pi), r * math.sqrt(rng.random())
            p = (x + q * math.cos(a), y + q * math.sin(a))
            if all(clear(p, one) > 0.7 for one in HOUSES):
                out += [(*p, EYE), (*p, 6.5)]
    return out


def clear(p, house):
    x, y, turn, w, d = house[:5]
    a = math.radians(turn)
    dx, dy = p[0] - x, p[1] - y
    u, v = abs(dx * math.cos(a) + dy * math.sin(a)) - w / 2, abs(-dx * math.sin(a) + dy * math.cos(a)) - d / 2
    return math.hypot(max(u, 0), max(v, 0)) if max(u, v) > 0 else max(u, v)


# The panorama of what is too far off to be a model. Column 0 is north and columns run clockwise.
FAR_AROUND = 1344
FAR_FOCAL = FAR_AROUND / (2 * math.pi)
FAR_ABOVE, FAR_BELOW = 144, 16
FAR_AWAY = 70.0

# The floor is first drawn into a buffer as if seen from above, turned with the camera, then stretched on to the
# screen in strips. Distances along it are in camera heights, so they hold at any height.
SCREEN = 466
PLAN_WIDE, NEAR_ROWS, FAR_ROWS = 448, 240, 208
PLAN_NEAREST, PLAN_MIDDLE, PLAN_FARTHEST = 0.9, 3.0, 17.0


def strips(near, far):
    """The strips' edges between two distances. One scale serves a whole strip, so at its ends what lies at the side of
    the round screen is out of place by some pixels: 5 near the camera, and up to 19 where the paving is small."""
    out = [near]
    while out[-1] < far:
        down = FOCAL / out[-1]
        y = min(HORIZON + down, SCREEN - 24)
        half = math.sqrt(max((SCREEN / 2) ** 2 - (y - SCREEN / 2) ** 2, 1))
        off = 5 if down > 120 else 5 + (120 - down) / 100 * 14
        out.append(out[-1] * (1 + min(2 * off / half, 0.2)))
    fit = math.log(far / near) / math.log(out[-1] / near)
    return [near * (n / near) ** fit for n in out]


HORIZON = 190


def plan_scales():
    """Pixels to a camera height, across and along, in the near and the far half of the buffer."""
    across = lambda far: (PLAN_WIDE - 8) / (SCREEN / FOCAL * far)
    return [(across(PLAN_MIDDLE), NEAR_ROWS / (PLAN_MIDDLE - PLAN_NEAREST)), (across(PLAN_FARTHEST), FAR_ROWS / (PLAN_FARTHEST - PLAN_MIDDLE))]


# Pip's pictures are this many pixels square, with the feet on this row.
PIP_CELL, PIP_FOOT = 128, 116
# The watch keeps this much of their width, and this many steps of a run.
PIP_WIDE, PIP_STEPS = 104, 6
