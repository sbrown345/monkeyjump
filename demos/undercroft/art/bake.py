# /// script
# dependencies = ["numpy", "pillow", "scipy"]
# ///
"""Turns the renders and the maps into the app's pictures, the level files and source/Baked.mc.

uv run demos/undercroft/art/bake.py
"""
import json
import math
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter

import plan as K

APP = Path(__file__).resolve().parents[1]
PICTURES = APP / "resources" / "kit"
RAW = K.OUT / "raw"
# Which way the solid square lies from the viewer: north, south, east, west. Its left end, and the step along it.
SIDES = [((0, 1), (0, 0), (1, 0)), ((0, -1), (1, 1), (-1, 0)), ((1, 0), (0, 1), (0, -1)), ((-1, 0), (1, 0), (0, 1))]
SECTORS = 8
SOLID, FLOOR, STANDS, EXIT, DOOR = 0, 1, 2, 3, 10
# No wall this many squares away gets any of the lantern's light.
FARTHEST = 7
CANDLE = np.array([0.95, 0.42, 0.13])
# What a window lets in, over its whole wall: enough for its glass to shine in the dark.
GLASS = np.array([0.52, 0.50, 0.56])
LIGHTS = 12
# The lantern hangs to the right of the eye, a little ahead of it.
SIDE, AHEAD, UP = 0.35, 0.15, -0.12
SWAY = 0.14
OVER = 3
FINE = 8


def enter(n):
    """Every function below works on one floor, and each floor has its own process."""
    global ROWS, HIGH, WIDE, DOORS, CANDLES, GRATES, STAIRS, WINDOWS, DAY, GRATE
    level, floor = K.LEVELS[n], K.FLOORS[n]
    ROWS = K.rows(level)
    HIGH, WIDE = len(ROWS), len(ROWS[0])
    assert all(len(r) == WIDE for r in ROWS), level["name"]
    where = lambda kinds: [(x, y) for y in range(HIGH) for x in range(WIDE) if at(x, y) in kinds]
    DOORS, CANDLES, GRATES, STAIRS = where("DG"), where("C"), where(K.GRATES), where("X")
    WINDOWS = [slot for slot, part in enumerate(floor["parts"]) if part == "window"]
    DAY, GRATE = np.array(floor["day"]), np.array(floor["grate"]) / 255
    return level


def at(x, y):
    return ROWS[y][x]


def is_open(x, y):
    return at(x, y) not in K.WALLS


def lies_across(x, y):
    """Whether a door is walked through from south to north."""
    return not is_open(x - 1, y) and not is_open(x + 1, y)


def clear(x0, y0, x1, y1):
    n = int(math.hypot(x1 - x0, y1 - y0) * 5) + 1
    return all(is_open(int(x0 + (x1 - x0) * k / n), int(y0 + (y1 - y0) * k / n)) and at(int(x0 + (x1 - x0) * k / n), int(y0 + (y1 - y0) * k / n)) != "D" for k in range(1, n))


def light_at(x, y):
    """The light of the candles and the stairs at a point. The lantern's is added on the watch."""
    out = np.zeros(3)
    for (cx, cy), colour, power in [(c, CANDLE, 0.8) for c in CANDLES] + [(g, GRATE * 1.5, 0.6) for g in GRATES] + [(s, DAY, 0.35) for s in STAIRS]:
        d2 = (x - cx - 0.5) ** 2 + (y - cy - 0.5) ** 2
        if d2 < 16 and (cx, cy) in STAIRS and d2 < 6 or clear(x, y, cx + 0.5, cy + 0.5):
            out += colour * power / (0.7 + d2) * min(1, max(0, 4 - math.sqrt(d2)))
    return np.clip(out, 0, 1)


def faces():
    out = []
    for y in range(1, HIGH - 1):
        for x in range(1, WIDE - 1):
            if not is_open(x, y):
                continue
            for side, ((dx, dy), (ax, ay), _) in enumerate(SIDES):
                c = at(x + dx, y + dy)
                if c in K.WALLS:
                    light = light_at(x + 0.5 + dx * 0.4, y + 0.5 + dy * 0.4)
                    if K.SLOTS[c] in WINDOWS:
                        light = np.maximum(light, GLASS)
                    out.append(dict(cell=(x, y), side=side, x=x + dx + ax, y=y + dy + ay, part=K.SLOTS[c], light=light))
    return out


RAYS = 200


def looks():
    """Every way the camera can look into the floor: its place, its heading, and which eighth of a turn that is."""
    for y in range(HIGH):
        for x in range(WIDE):
            if not is_open(x, y):
                continue
            for way in range(4):
                for turning in (False, True):
                    for i in range(turning, K.PHASES):
                        aside, ahead, turned = pose(turning, i)
                        s, c = round(math.sin(way * math.pi / 2)), round(math.cos(way * math.pi / 2))
                        px, py = x + 0.5 + aside * c + ahead * s, y + 0.5 - aside * s + ahead * c
                        if is_open(int(px), int(py)):
                            yield px, py, way * math.pi / 2 + turned, (way * 2 + (i * 2 // K.PHASES if turning else 0)) % SECTORS


def seen(index):
    """Faces and squares in sight from each square, with the headings that show them.

    A face also has the doors that a line to it meets first: bit 0 for none, bit 1 for the first door, and so on.
    """
    faces, squares = {}, {}
    for px, py, heading, sector in looks():
        cell = int(px), int(py)
        mine, about = faces.setdefault(cell, {}), squares.setdefault(cell, {cell})
        for k in range(RAYS):
            # A little past the picture's sides, for what lies between two lines.
            a = heading + ((k + 0.5) / RAYS - 0.5) * (math.pi / 2 + 0.04)
            headings, through = 1 << sector, 1
            dx, dy = math.sin(a), math.cos(a)
            x, y = cell
            tx, ty = (((dx > 0) + x - px) / dx if dx else 9e9), (((dy > 0) + y - py) / dy if dy else 9e9)
            while min(tx, ty) < FARTHEST:
                if tx < ty:
                    side, nx, ny, tx = (2 if dx > 0 else 3), x + (1 if dx > 0 else -1), y, tx + abs(1 / dx)
                else:
                    side, nx, ny, ty = (0 if dy > 0 else 1), x, y + (1 if dy > 0 else -1), ty + abs(1 / dy)
                show(mine, index.get((x, y, side)), headings, through)
                if not is_open(nx, ny):
                    break
                x, y = nx, ny
                about.add((x, y))
                if at(x, y) == "D" and through == 1:
                    # The door hangs in the middle of its square, so the walls beside it show in front of it.
                    for beside in (2, 3) if lies_across(x, y) else (0, 1):
                        show(mine, index[x, y, beside], headings, through)
                    through = 2 << DOORS.index((x, y))
    return faces, squares


def show(faces, face, headings, through):
    if face is not None:
        old = faces.get(face, (0, 0))
        faces[face] = old[0] | headings, old[1] | through


BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16


def save(a, name, dither=False):
    """`dither` breaks up the bands that 5 bits a channel would put in a dark gradient."""
    if dither:
        h, w = a.shape[:2]
        grain = np.tile(BAYER, (h // 4 + 1, w // 4 + 1))[:h, :w, None]
        a = np.floor(np.clip(a, 0, 1) * 31 + grain * 0.999) / 31
    Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(PICTURES / name, optimize=True)


def lantern(d):
    return 1 / (1 + (d / 1.9) ** 2) * np.clip((K.REACH - d) / 2, 0, 1)


def far_edge(slant):
    first = min(3, 1 / (max(slant, 1 / slant) - 1)) if slant != 1 else 9e9
    return 1.0 if slant == 1 else K.lantern(math.hypot(first + 1, 0.5)) / K.lantern(math.hypot(first, 0.5))


def brightness(part, k):
    a = np.asarray(Image.open(RAW / f"{part}-{k:02d}.png")).astype(float) / 255
    return a[..., :3][a[..., 3] > 0.99].mean()


def lift(part, k):
    """The lantern only grazes a wall on its own side. That would leave it too dark to make out.

    So the picture is raised to this power, which leaves what stands out into the light as it is.
    """
    if k >= K.MOST:
        return 1
    now = brightness(part, k)
    return max(0.6, min(1, math.log(max(now, 0.72 * brightness(part, 2 * K.MOST - k))) / math.log(now)))


def cut(part, k, size, wall, plate=False):
    """One render, made small, with the hole outside its four corners cut exactly, and the lantern's falloff put in.

    In a passage, a wall's slant says how far along it is: its near edge is 1 / (slant - 1) squares ahead and half a
    square aside. So a slant's picture can hold the falloff between its edges, and the app's tint what the near edge gets.
    """
    a = np.asarray(Image.open(RAW / f"{part}-{k:02d}.png")).astype(float) / 255
    holes = a[..., 3] < 0.99
    barred = part in BARRED
    if barred:
        inside = Image.fromarray((a[..., 3] * 255).astype(np.uint8)).resize(size, Image.BOX)
    # Rounded edges leave gaps at the rim, which take the colour next to them.
    near = distance_transform_edt(holes, return_distances=False, return_indices=True)
    a = a[near[0], near[1]]
    w, h = size
    rgb = np.asarray(Image.fromarray((np.clip(a[..., :3], 0, 1) * 255).astype(np.uint8)).resize(size, Image.BOX)) / 255
    slant = K.SLANTS[k]
    s = (np.arange(w) + 0.5) / w
    tall = min(1, slant) * (1 + (1 / slant - 1) * s)
    top = wall - K.EYE
    level = h * top / wall
    rows = np.arange(h)[:, None] + 0.5
    solid = (rows > level - tall * level - 0.6) & (rows < level + tall * (h - level) + 0.6)
    if barred:
        solid &= np.asarray(inside) > 95
    if part.startswith("stairs-"):
        # Their light is in the picture already.
        return np.dstack([rgb * solid[..., None], solid])
    up = (level - rows) / (h / wall) / tall
    if plate:
        d0 = 0.85
        d = np.sqrt(d0 ** 2 + (s - 0.5) ** 2 + up ** 2)
    else:
        ratio = max(slant, 1 / slant)
        first = 1 / (ratio - 1) if ratio > 1.01 else 9e9
        along = s if ratio <= 1.01 else (1 / (1 - s * (1 - 1 / slant)) - 1) / (slant - 1)
        if slant < 1:
            along = 1 - along
        first = min(first, 3)
        d0 = math.hypot(first, 0.5)
        d = np.sqrt((first + along * (ratio > 1.01)) ** 2 + 0.25 + up ** 2)
    # Dark wood is lost beside stone in the same light.
    lit = rgb ** lift(part, k) * BRIGHTER.get(part, 1) * np.minimum(1, lantern(d) / lantern(d0))[..., None]
    return np.dstack([lit * solid[..., None], solid])


BARRED = ("lattice", "screen")
BRIGHTER = {"door": 1.15, "cellardoor": 1.3, "tun": 1.5, "rack": 1.6, "shelves": 1.35, "plaster": 1.15, "oakdoor": 1.5, "lattice": 1.5, "screen": 1.3, "loculus": 1.15, "ashlar": 1.35, "tracery": 1.35, "walltomb": 1.35}


def shapes(part, wall, base):
    """A wall's pictures: two sizes at every slant, and a big one from straight ahead."""
    stairs = part.startswith("stairs-")
    for size, (w, h) in enumerate(K.SIZES):
        if base and size == 0:
            w, h = K.FINE
        for sheet in range(3):
            wide = K.SLIM if stairs and size == 0 and sheet != 1 else w
            save(np.concatenate([cut(part, k, (wide, h), wall) for k in range(sheet * 7, sheet * 7 + 7)], 1), f"{part}-{size}{sheet}.png")
    if not stairs:
        save(cut(part, K.MOST, K.PLATE, wall, True), f"{part}-plate.png")


# The pictures of the stairs from each exact place are packed in three: ahead, turned right and turned left.
STAIR_SHEETS = [(0, len(K.APPROACH)), (len(K.APPROACH), len(K.APPROACH) + K.PHASES), (len(K.APPROACH) + K.PHASES, len(K.APPROACH) + 2 * K.PHASES)]
SHEET_FULL = 512


def flight(n):
    """The stairs from every exact place. Returns, for each, where its picture lies in its sheet and on the screen."""
    floor, views = K.FLOORS[n], K.stair_views()
    out = []
    for sheet, (first, last) in enumerate(STAIR_SHEETS):
        placed, x, y, tall = [], 0, 0, 0
        for i in range(first, last):
            shape, (left, top, right, foot) = K.stair_box(views[i], floor["wall"])
            grow = views[i][3]
            left, top = math.floor(left), math.floor(top)
            w, h = math.ceil((right - left) / grow), math.ceil((foot - top) / grow)
            a = Image.open(RAW / f"stairs-{floor['name']}-v{i:02d}.png").convert("RGBA")
            mask = Image.new("L", (w * 4, h * 4))
            ImageDraw.Draw(mask).polygon([((px - left) / grow * 4, (py - top) / grow * 4) for px, py in shape], fill=255)
            solid = np.asarray(mask.resize((w, h), Image.BOX)) > 80
            box = (left, top, left + w * grow, top + h * grow)
            holes = np.asarray(a)[..., 3] < 250
            near = distance_transform_edt(holes, return_distances=False, return_indices=True)
            whole = Image.fromarray(np.asarray(a)[near[0], near[1]][..., :3])
            rgb = np.asarray(whole.transform((w, h), Image.EXTENT, box, Image.BILINEAR) if grow < 1.5 else whole.transform((w * 3, h * 3), Image.EXTENT, box, Image.BILINEAR).resize((w, h), Image.BOX)) / 255
            if x + w > SHEET_FULL:
                x, y, tall = 0, y + tall + 1, 0
            placed.append((np.dstack([rgb * solid[..., None], solid]), x, y))
            out.append([x, y, w, h, left, top, round(grow, 3)])
            x, tall = x + w + 1, max(tall, h)
        wide = (max(px + a.shape[1] for a, px, _ in placed) + 31) // 32 * 32
        whole = np.zeros((y + tall, wide, 4))
        for a, px, py in placed:
            whole[py:py + a.shape[0], px:px + a.shape[1]] = a
        save(whole, f"flight-{floor['name']}-{sheet}.png")
    return out


def climb(n):
    """The pictures of the walk up the stairs. The light grows until nothing else is left."""
    floor = K.FLOORS[n]
    for i in range(K.CLIMB):
        a = np.asarray(Image.open(RAW / f"climb-{floor['name']}-{i:02d}.png").convert("RGBA"))
        # Between the wall and the passage there are gaps, which take the colour next to them.
        near = distance_transform_edt(a[..., 3] < 250, return_distances=False, return_indices=True)
        a = np.asarray(Image.fromarray(a[near[0], near[1]][..., :3]).resize((K.CLIMB_SIZE,) * 2, Image.BOX)).astype(float) / 255
        glare = max(0, i / (K.CLIMB - 1) - 0.62) / 0.38
        a = a + (np.array([0.94, 0.97, 1.0] if n < len(K.FLOORS) - 1 else [1.0, 0.98, 0.92]) - a) * glare ** 1.6 * 0.96
        save(a, f"climb-{floor['name']}-{i:02d}.png")


def pose(turning, i):
    """Where the camera is, seen from the middle of its square, and its heading, at one phase of a step north or of a turn to the right."""
    part = i / K.PHASES
    if turning:
        a = part * math.pi / 2
        return -K.BACK * math.sin(a), -K.BACK * math.cos(a), a
    return 0.0, part - K.BACK, 0.0


# How bright each floor's paving and ceiling come out.
GROUND_GAIN = {"ossuary": (2.2, 1.6), "cellars": (2.6, 1.25), "chapel": (1.45, 2.1)}


def ground(job):
    """What the camera sees of the floor or the ceiling, with the lantern's falloff."""
    n, top, turning, i = job
    floor = K.FLOORS[n]
    a = np.asarray(Image.open(RAW / f"ground-{floor['name']}-{'t' if turning else 's'}{i}.png").convert("RGB")).astype(float) / 255
    wide, tall = (K.COARSE_WIDE, K.COARSE_TALL) if top or turning else (K.GROUND_WIDE, K.GROUND_TALL)
    middle = a.shape[0] // 2
    # A pixel of the picture on the watch is `scale` of the render's.
    scale = a.shape[1] / wide
    half = a[:middle][::-1] if top else a[middle:]
    half = half[:round(tall * scale)]
    out = np.asarray(Image.fromarray((half * 255).astype(np.uint8)).resize((wide, tall), Image.BOX)).astype(float) / 255
    drop, focal = floor["wall"] - K.EYE if top else K.EYE, wide / 2
    row = (np.arange(tall) + 0.5)[:, None] * np.ones(wide)
    ahead = drop * focal / row
    aside = ((np.arange(wide) + 0.5) - focal) / focal * ahead
    sway = SWAY * math.sin(2 * math.pi * i / K.PHASES) * (0.5 if turning else 1)
    d = np.sqrt((SIDE + sway - aside) ** 2 + (drop + (-UP if top else UP)) ** 2 + (AHEAD - ahead) ** 2)
    far = np.sqrt(aside ** 2 + drop ** 2 + ahead ** 2)
    out = out * GROUND_GAIN[floor["name"]][top] * lantern(np.maximum(d, far * 0.9))[..., None]
    save(out[::-1] if top else out, f"{'c' if top else 'f'}{n}{'t' if turning else 's'}{i}.png", not top)


def standing(name):
    """The pictures of one thing that stands about. Returns each one's size and place in its square."""
    how, wall = K.STANDS[name], next(f["wall"] for f in K.FLOORS if name in f["stands"].values())
    square = K.STAND_SIZE / K.STAND_FRAME
    out = []
    for yaw in range(how["yaws"]):
        a = Image.open(RAW / f"{name}-{yaw}.png").convert("RGBA")
        y, x = np.nonzero(np.asarray(a)[..., 3] > 100)
        left, top, right, foot = x.min(), y.min(), x.max() + 1, y.max() + 1
        size = round((right - left) / square * how["pixels"]), round((foot - top) / square * how["pixels"])
        small = np.asarray(a.crop((left, top, right, foot)).convert("RGBa").resize(size, Image.BOX)).astype(float) / 255
        solid = small[..., 3] > 0.45
        save(np.dstack([small[..., :3] / np.maximum(small[..., 3:], 0.45) * solid[..., None], solid]), f"{name}_{yaw}.png")
        out.append(dict(size=size, high=round((foot - top) / square, 3), middle=round((a.width / 2 - left) / (right - left), 3), foot=round(wall / 2 + (a.height / 2 - foot) / square, 3)))
    return out


EYES = json.loads((APP / "art" / "source" / "eyes.json").read_text())


def cut_out(a, pixels, frame):
    """A source picture without its empty sides, at so many pixels a square. Returns its left end and top in the source too."""
    y, x = np.nonzero(np.asarray(a)[..., 3] > 100)
    left, top, right, foot = x.min(), y.min(), x.max() + 1, y.max() + 1
    square = a.width / frame
    size = round((right - left) / square * pixels), round((foot - top) / square * pixels)
    # The colours of clear pixels must not bleed into the edge.
    small = np.asarray(a.crop((left, top, right, foot)).convert("RGBa").resize(size, Image.BOX)).astype(float) / 255
    solid = small[..., 3] > 0.45
    return np.dstack([small[..., :3] / np.maximum(small[..., 3:], 0.45) * solid[..., None], solid]), (left, top, right, foot), square


def thing(name, how):
    """A picture of one thing, cut out and made small. Returns its size and how it stands in the crypt."""
    a = Image.open(APP / "art" / "source" / f"{name.replace('_', '-')}.png").convert("RGBA")
    small, (left, top, right, foot), square = cut_out(a, how["pixels"], how["frame"])
    save(small, f"{name}.png")
    return dict(size=small.shape[1::-1], high=round((foot - top) / square, 3), middle=round((a.width / 2 - left) / (right - left), 3), foot=round((a.height - foot) / square - K.FOOT, 3))


def creature(kind):
    """Packs a creature's pictures into strips. Returns the strips, a row of numbers for each picture, and which picture each act, phase and yaw has."""
    made, acts = K.frames(kind), K.CREATURES[kind]["acts"]
    cuts = []
    for name, phase, yaw in made:
        file = f"{kind}-{name}-{phase}-{yaw}"
        a = Image.open(APP / "art" / "source" / f"{file}.png").convert("RGBA")
        # A lit hair is a speck that would sparkle as it moves.
        r, g, b, clear = a.split()
        a = Image.merge("RGBA", [ImageChops.darker(c, c.filter(ImageFilter.MedianFilter(3)).point(lambda v: min(255, round(v * 1.5) + 6))) for c in (r, g, b)] + [clear])
        pixels = K.pixels(kind, name, yaw)
        small, (left, top, right, foot), square = cut_out(a, pixels, K.FRAME)
        assert min(left, top) > 0 and max(right, foot) < a.width, f"{file} is cut off by the edge of its picture"
        to = pixels / square
        eyes = [round(v, 1) for x, y in EYES.get(file, []) for v in ((x * a.width - left) * to, (y * a.height - top) * to)]
        cuts.append(dict(small=small, middle=round((a.width / 2 - left) * to, 1), floor=round((a.height - K.FOOT * square - top) * to, 1), pixels=pixels, eyes=eyes))
    strips, rows = [], [None] * len(cuts)
    for i in sorted(range(len(cuts)), key=lambda i: -cuts[i]["small"].shape[0]):
        high, wide = cuts[i]["small"].shape[:2]
        if not strips or strips[-1]["x"] + wide > K.STRIP:
            strips.append(dict(x=0, high=high, of=[]))
        strip = strips[-1]
        strip["of"].append((strip["x"], cuts[i]["small"]))
        rows[i] = [len(strips) - 1, strip["x"], wide, high, cuts[i]["middle"], cuts[i]["floor"], cuts[i]["pixels"]]
        # The watch blends a picture's edge with what is beside it in the strip.
        strip["x"] += wide + 1
    names = []
    for n, strip in enumerate(strips):
        out = np.zeros((strip["high"], strip["x"], 4))
        for x, small in strip["of"]:
            out[:small.shape[0], x:x + small.shape[1]] = small
        names.append(f"{kind}_{n}")
        save(out, f"{names[-1]}.png")

    def nearest(name, phase, yaw):
        shot, phases = acts[name]["shot"], acts[name]["phases"]
        if yaw not in shot:
            if name == "chase":
                return -1
            yaw = min(shot, key=lambda y: min((y - yaw) % K.YAWS, (yaw - y) % K.YAWS))
        turns = acts[name]["cycles"] > 0
        return made.index((name, min(shot[yaw], key=lambda p: min((p - phase) % phases, (phase - p) % phases) if turns else abs(p - phase)), yaw))

    looks = [[nearest(name, phase, yaw) for phase in range(how["phases"]) for yaw in range(K.YAWS)] for name, how in acts.items()]
    return dict(strips=names, rows=rows, eyes=[c["eyes"] or None for c in cuts], looks=looks, phases=[h["phases"] for h in acts.values()], cycles=[h["cycles"] for h in acts.values()])


def shadows(kind):
    """The outlines of a creature's poses, soft at the edges, to lay on the floor. The floor is at the bottom, and the middle in the middle."""
    names, highs = [], []
    for name, phase in K.SHADES:
        a = Image.open(APP / "art" / "source" / f"{kind}-{name}-{phase}-0.png").convert("RGBA").split()[3]
        square = a.width / K.FRAME
        left, top, right, _ = a.getbbox()
        floor = round(a.height - K.FOOT * square)
        half = max(a.width // 2 - left, right - a.width // 2)
        a = a.crop((a.width // 2 - half, top, a.width // 2 + half, floor))
        high = a.height / square
        to = K.SHADOW_TALL / 1.2 / square
        a = a.resize((round(a.width * to), round(a.height * to)), Image.BOX)
        soft = gaussian_filter(np.pad(np.asarray(a).astype(float) / 255, ((3, 0), (3, 3))), 0.9) * K.SHADOW
        out = np.zeros((*soft.shape, 4))
        out[..., 3] = soft
        names.append(f"shadow_{kind}_{name}_{phase}")
        highs.append(round(high * soft.shape[0] / a.height, 2))
        Image.fromarray((out * 255).round().astype(np.uint8)).save(PICTURES / f"{names[-1]}.png")
    of = []
    for name, how in K.CREATURES[kind]["acts"].items():
        mine = [(i, phase) for i, (n, phase) in enumerate(K.SHADES) if n == name] or [(0, 0)]
        of.append([min(mine, key=lambda m: abs(m[1] - p) if not how["cycles"] else min((m[1] - p) % how["phases"], (p - m[1]) % how["phases"]))[0] for p in range(how["phases"])])
    return names, highs, of


def near(kind, phase):
    """What the player sees when caught."""
    file = f"{kind}-near-{phase}"
    a = np.asarray(Image.open(APP / "art" / "source" / f"{file}.png").convert("RGB")).astype(float)
    if file in EYES:
        disc = np.zeros(a.shape[:2])
        yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
        for x, y in EYES[file]:
            disc = np.maximum(disc, np.clip(7.5 - np.hypot(xx - x * a.shape[1], yy - y * a.shape[0]), 0, 1))
        halo = gaussian_filter(disc, 9)[..., None] * 255 * 1.5
        a = np.minimum(np.maximum(a, disc[..., None] * 255 * [1, 0.86, 0.5]) + halo * [0.8, 0.35, 0.08], 255)
    a = Image.fromarray(a.astype(np.uint8)).resize((K.NEAR, K.NEAR), Image.BOX)
    save(np.asarray(a).astype(float) / 255, f"near_{kind}_{phase}.png", True)
    return f"near_{kind}_{phase}"


def reached(start, shut):
    """The squares a player can walk to."""
    seen, todo = {start}, [start]
    while todo:
        x, y = todo.pop()
        for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            q = x + dx, y + dy
            if at(*q) == "X":
                seen.add(q)
            elif q not in seen and is_open(*q) and at(*q) not in K.STANDING and not (shut and at(*q) == "G"):
                seen.add(q)
                todo.append(q)
    return seen


def check(level, spots):
    name = level["name"]
    start = next(q for c, q in spots if c == "@")
    early, late = reached(start, True), reached(start, False)
    has = {c for c, _ in spots}
    assert all(q in early for c, q in spots if c == "k"), f"{name}: the key is behind its own gate"
    assert all(q in late for c, q in spots if c not in K.STANDING), f"{name}: something can't be reached"
    assert any(q in late for q in STAIRS), f"{name}: the stairs can't be reached"
    assert "G" not in has or "k" in has and not any(q in early for q in STAIRS), f"{name}: the stairs need no key"
    for x, y in STAIRS:
        front = [(x + dx, y + dy, dx, dy) for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)) if is_open(x + dx, y + dy)]
        assert len(front) == 1, f"{name}: the stairs must open on one square"
        # The pictures of the stairs are for an eye right in front, so nobody may come close to them from the side.
        fx, fy, dx, dy = front[0]
        assert not is_open(fx + dy, fy + dx) and not is_open(fx - dy, fy - dx) and is_open(fx + dx, fy + dy), f"{name}: the stairs need a passage in front"
    assert len(level["notes"]) == sum(c == "n" for c, _ in spots), f"{name}: notes"


def bake(n):
    level, floor = enter(n), K.FLOORS[n]
    spots = [(at(x, y), (x, y)) for y in range(HIGH) for x in range(WIDE) if is_open(x, y) and at(x, y) != "."]
    check(level, spots)
    walls = faces()
    index = {(*f["cell"], f["side"]): i for i, f in enumerate(walls)}
    lights = np.array([f["light"] for f in walls])
    lit = lights[lights.sum(1) > 0.02]
    colours = np.vstack([np.zeros((1, 3)), lit[np.linspace(0, len(lit) - 1, LIGHTS - 1).astype(int)]])
    for _ in range(30):
        nearest = np.linalg.norm(lights[:, None] - colours[None], axis=2).argmin(1)
        colours = np.array([lights[nearest == k].mean(0) if k and (nearest == k).any() else colours[k] for k in range(LIGHTS)])
    in_sight, about = seen(index)
    books, sees = [], []
    for y in range(HIGH):
        for x in range(WIDE):
            if not is_open(x, y):
                books.append(None)
                sees.append(None)
                continue
            shown, squares = in_sight[x, y], about[x, y]
            away = lambda f: abs(walls[f]["cell"][0] - x) + abs(walls[f]["cell"][1] - y)
            order = sorted(shown, key=lambda f: -away(f))
            books.append([[f | away(f) << 10 | shown[f][1] << 15 for f in order if shown[f][0] >> h & 1] for h in range(SECTORS)])
            bits = [0] * math.ceil(HIGH * WIDE / 32)
            for qx, qy in squares:
                bits[(qy * WIDE + qx) // 32] |= 1 << (qy * WIDE + qx) % 32
            sees.append([b - (1 << 32) if b >> 31 else b for b in bits])
    cells = [DOOR + DOORS.index((x, y)) if (x, y) in DOORS else STANDS if at(x, y) in K.STANDING else FLOOR if is_open(x, y) else EXIT if at(x, y) == "X" else SOLID for y in range(HIGH) for x in range(WIDE)]
    of = lambda kinds: [[kinds.index(c), *q] for c, q in spots if c in kinds]
    out = [level["name"], [f["x"] for f in walls], [f["y"] for f in walls], [f["side"] for f in walls], [f["part"] for f in walls],
           [int(k) for k in nearest], [[int(v * 255) for v in c] for c in colours], books, sees, cells,
           [[x, y, int(lies_across(x, y)), int(at(x, y) == "G")] for x, y in DOORS],
           of(K.ENEMIES), of(K.ITEMS), [[0, *c] for c in CANDLES] + [[1, *g] for g in GRATES], [*next(q for c, q in spots if c == "@"), level["faces"]], level["notes"], of(K.OMENS),
           [[list(floor["stands"]).index(c), *q] for c, q in spots if c in K.STANDING]]
    (APP / "resources" / f"level{n}.json").write_text(json.dumps(out, separators=(",", ":")))
    sizes = [len(h) for b in books if b for h in b]
    return f"{level['name']}: {len(walls)} faces, longest list {max(sizes)}, mean {sum(sizes) / len(sizes):.1f}"


POSES = [f"s{i}" for i in range(K.PHASES)] + [f"t{i}" for i in range(1, K.PHASES)]


PLAIN = 'dithering="none" automaticPalette="false"'
# A fifth of the size in the PRG, but it blurs colours, which shows where two lights meet and on big pictures.
PACKED = 'packingFormat="yuv"'
# Slow to draw the first time, but a picture of the climb is on the screen by itself.
PHOTO = 'packingFormat="jpg"'


def listed(values, wide=6):
    return ",\n    ".join(", ".join(values[i:i + wide]) for i in range(0, len(values), wide))


def main():
    for old in PICTURES.glob("*.png"):
        old.unlink()
    PICTURES.mkdir(parents=True, exist_ok=True)
    made = {n: thing(n, how) for n, how in K.THINGS.items()}
    floors = range(len(K.FLOORS))
    with ProcessPoolExecutor(12) as pool:
        walls = [pool.submit(shapes, p, f["wall"], i == 0) for f in K.FLOORS for i, p in enumerate([*f["parts"], f"stairs-{f['name']}"])]
        climbs = [pool.submit(climb, n) for n in floors]
        boxes = [pool.submit(flight, n) for n in floors]
        stood = {name: pool.submit(standing, name) for f in K.FLOORS for name in f["stands"].values()}
        creatures = pool.map(creature, K.CREATURES)
        shades = [shadows(kind) for kind in K.CREATURES]
        nears = [near(kind, phase) for kind in K.CREATURES for phase in range(K.NEARS)]
        reports = pool.map(bake, floors)
        list(pool.map(ground, [(n, top, p[0] == "t", int(p[1:])) for n in floors for top in (False, True) for p in POSES]))
        for job in walls + climbs:
            job.result()
        boxes = [b.result() for b in boxes]
        stood = {name: s.result() for name, s in stood.items()}
        creatures = list(creatures)
        print(*reports, sep="\n")
    # Each floor's own pictures, in the order that source/Kit.mc loads them in.
    sheets = [[f"{p}-{size}{s}" for size in range(len(K.SIZES)) for p in f["parts"] for s in range(3)] + [f"stairs-{f['name']}-{size}{s}" for size in range(len(K.SIZES)) for s in range(3)] for f in K.FLOORS]
    plates = [[f"{p}-plate" for p in f["parts"]] for f in K.FLOORS]
    grounds = [[f"{g}{n}{p}" for g in "fc" for p in POSES] for n in floors]
    flown = [[f"flight-{f['name']}-{s}" for s in range(len(STAIR_SHEETS))] for f in K.FLOORS]
    stands = [[f"{name}_{yaw}" for name in f["stands"].values() for yaw in range(K.STANDS[name]["yaws"])] for f in K.FLOORS]
    climbs = [[f"climb-{f['name']}-{i:02d}" for i in range(K.CLIMB)] for f in K.FLOORS]
    sprites = list(made)
    lines = ["<resources>", "<drawables>"]
    entry = lambda name, how: f'    <bitmap id="{name.replace("-", "_")}" filename="kit/{name}.png" {how}/>'
    packed = {name for name in sum(sheets, []) if not name.startswith(("stairs-", "skulls-", "loculus-1"))}
    lines += [entry(name, PACKED if name in packed else PLAIN) for name in sprites + nears + sum([c["strips"] for c in creatures] + [names for names, *_ in shades] + stands + plates + flown + grounds + sheets, [])]
    lines += [entry(name, PHOTO) for name in sum(climbs, [])]
    lines += ['    <bitmap id="Icon" filename="icon.png"/>', "</drawables>"]
    lines += [f'<jsonData id="Level{n}" filename="level{n}.json"/>' for n in floors] + ["</resources>"]
    (APP / "resources" / "kit.xml").write_text("\n".join(lines) + "\n")

    refs = lambda names, kind="Drawables": listed([f"Rez.{kind}.{n.replace('-', '_')}" for n in names])
    ids = "".join(f"""
function {name}() as Array<ResourceId> {{
    return [
    {refs(of, kind)}
    ] as Array<ResourceId>;
}}
""" for name, kind, of in (("sprites", "Drawables", sprites), ("nears", "Drawables", nears), ("levels", "JsonData", [f"Level{n}" for n in floors])))
    # One floor's names at a time: all three would take the app's memory for nothing.
    ids += "".join(f"""
function {name}(floor as Number) as Array<ResourceId> {{
""" + "".join(f"""    {f"if (floor == {n}) " if n < len(of) - 1 else ""}{{ return [
    {refs(names)}
    ] as Array<ResourceId>; }}
""" if n < len(of) - 1 else f"""    return [
    {refs(names)}
    ] as Array<ResourceId>;
""" for n, names in enumerate(of)) + "}\n" for name, of in (("sheets", sheets), ("plates", plates), ("grounds", grounds), ("flights", flown), ("stands", stands), ("climbs", climbs)))
    poses = [m for f in K.FLOORS for name in f["stands"].values() for m in stood[name]]
    firsts, first = [], 0
    for f in K.FLOORS:
        firsts.append([])
        for name in f["stands"].values():
            how = K.STANDS[name]
            firsts[-1].append([first, how["yaws"], how["yaws"] * how.get("folds", 1)])
            first += how["yaws"]
    base = [0]
    for s in stands:
        base.append(base[-1] + len(s))
    # By kind of creature, so that a floor can load only its own.
    for name, of in (("strips", [c["strips"] for c in creatures]), ("shadows", [names for names, *_ in shades])):
        ids += f"\nfunction {name}() as Array<Array<ResourceId> > {{\n    return [\n" + ",\n".join(f"    [{refs(one)}]" for one in of) + "\n    ] as Array<Array<ResourceId> >;\n}\n"
    (APP / "source" / "Baked.mc").write_text(f"""// Written by art/bake.py.
import Toybox.Lang;

const EYE = {K.EYE};
const BACK = {K.BACK};
const PHASES = {K.PHASES};
// The parts of a floor's walls. The stairs come after them.
const PARTS = {len(K.FLOORS[0]["parts"])};
const DOOR_PART = {K.SLOTS["D"]};
const GATE_PART = {K.SLOTS["G"]};
const STAIRS_PART = {K.SLOTS["X"]};
const SHEET_WIDE = {json.dumps([w for w, _ in K.SIZES])} as Array<Number>;
const SHEET_TALL = {json.dumps([h for _, h in K.SIZES])} as Array<Number>;
const SLIM = {K.SLIM};
// By floor, the parts that Kit keeps halves of.
const HALVED = {json.dumps([f["halved"] for f in K.FLOORS])} as Array<Array<Number> >;
const FINE_WIDE = {K.FINE[0]};
const FINE_TALL = {K.FINE[1]};
const PLATE_WIDE = {K.PLATE[0]};
const PLATE_TALL = {K.PLATE[1]};
const GROUND_WIDE = {K.GROUND_WIDE};
const GROUND_TALL = {K.GROUND_TALL};
const COARSE_WIDE = {K.COARSE_WIDE};
const COARSE_TALL = {K.COARSE_TALL};
const GROUND_POSES = {len(POSES)};
const STEP = {K.STEP};
const MOST = {K.MOST};
const LEVELS = {len(K.LEVELS)};
const LEVEL_WIDE = {len(K.rows(K.LEVELS[0])[0])};
const LEVEL_HIGH = {len(K.rows(K.LEVELS[0]))};
const SECTORS = {SECTORS};
const REACH = {K.REACH};
// For each floor, how high its walls are, and the colours of the lantern on them and of what its grates let in.
const FLOOR_HIGH = {json.dumps([f["wall"] for f in K.FLOORS])} as Array<Float>;
const LANTERNS = {json.dumps([[float(v) for v in f["lantern"]] for f in K.FLOORS])} as Array<Array<Float> >;
const GRATE_LIGHTS = {json.dumps([list(f["grate"]) for f in K.FLOORS])} as Array<Array<Number> >;
// By floor, the kinds of creature that walk on it or stand there as a figure.
const LIVES_ON = {json.dumps([[k for k in range(len(K.CREATURES)) if K.ENEMIES[k] in l['map'] or K.OMENS[k] in l['map']] for l in K.LEVELS])} as Array<Array<Number> >;
// The lantern's light from 0 to 1, by the square of the distance, {FINE} steps to one.
const FALLOFF_FINE = {FINE};
const FALLOFF_STEPS = {int(K.REACH ** 2 * FINE) + 1};
const FALLOFF = {json.dumps([round(K.lantern(math.sqrt((i + 0.5) / FINE)), 3) for i in range(int(K.REACH ** 2 * FINE) + 1)])} as Array<Float>;
// For each slant, how much of the near edge's light its picture shows at the far edge.
const FAR_EDGE = {json.dumps([round(far_edge(s), 3) for s in K.SLANTS])} as Array<Float>;
// The stairs have a picture for each tenth of a square on the way to them, and for each pose of a turn in front of them.
const STAIR_STEPS = {len(K.APPROACH)};
const STAIR_NEAREST = {K.APPROACH[0]};
// By floor, then picture: its x, y, width and height in its sheet, its place on the screen, and how much larger it is there.
const STAIR_BOXES = [
    {(","+chr(10)+"    ").join(json.dumps(b) for b in boxes)}
] as Array<Array<Array<Numeric> > >;
// For each kind of thing that stands on a floor: its first picture among the floor's, how many it has, and how many a whole turn takes.
const STANDS = {json.dumps([[[a - base[n], b, c] for a, b, c in f] for n, f in enumerate(firsts)])} as Array<Array<Array<Number> > >;
// By floor, then picture: its height and that of its foot above the floor, in squares, and where its middle is.
const STAND_PLACES = {json.dumps([[[m["high"], m["foot"], m["middle"]] for m in poses[base[n]:base[n + 1]]] for n in floors])} as Array<Array<Array<Float> > >;
const SPRITE_WIDE = {json.dumps([m["size"][0] for m in made.values()])} as Array<Number>;
const SPRITE_TALL = {json.dumps([m["size"][1] for m in made.values()])} as Array<Number>;
// Each picture's height and that of its foot above the floor, in squares.
const SPRITE_HIGH = {json.dumps([m["high"] for m in made.values()])} as Array<Float>;
const SPRITE_FOOT = {json.dumps([m["foot"] for m in made.values()])} as Array<Float>;
// Where the thing's middle is, as a part of the picture.
const SPRITE_MIDDLE = {json.dumps([m["middle"] for m in made.values()])} as Array<Float>;

const YAWS = {K.YAWS};
enum {{ {", ".join(f"ACT_{n.upper()}" for n in K.CREATURES["listener"]["acts"])} }}
// Everything below has a row for each kind of creature. These two are by act: a cycle's phases, and its cycles in a square.
const PHASES_OF = {json.dumps([c["phases"] for c in creatures])} as Array<Array<Number> >;
const CYCLES_OF = {json.dumps([c["cycles"] for c in creatures])} as Array<Array<Number> >;
// By act, then phase and yaw in one row: the picture, or -1 where the walk's will do.
const LOOKS = {json.dumps([c["looks"] for c in creatures])} as Array<Array<Array<Number> > >;
// By picture: its strip, its left end there, its size, its middle, the floor below its top, and its pixels to a square.
const FRAMES = {json.dumps([c["rows"] for c in creatures])} as Array<Array<Array<Number or Float> > >;
const FRAME_EYES = {json.dumps([c["eyes"] for c in creatures])} as Array<Array<Array<Float>?> >;
// The outline for each act and phase, and how tall each is, in squares.
const SHADE_OF = {json.dumps([of for *_, of in shades])} as Array<Array<Array<Number> > >;
const SHADE_HIGH = {json.dumps([highs for _, highs, _ in shades])} as Array<Array<Float> >;
const NEARS = {K.NEARS};

enum {{ {", ".join(f"SPRITE_{n.upper()}" for n in sprites)} }}
{ids}""")
    icon = Image.open(PICTURES / "lantern_lit.png").convert("RGBA")
    square = Image.new("RGBA", (max(icon.size),) * 2, (10, 9, 12, 255))
    square.alpha_composite(icon, ((square.width - icon.width) // 2, (square.height - icon.height) // 2))
    square.convert("RGB").resize((60, 60), Image.LANCZOS).save(APP / "resources" / "icon.png")


if __name__ == "__main__":
    main()
