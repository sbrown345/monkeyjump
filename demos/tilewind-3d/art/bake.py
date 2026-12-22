# /// script
# dependencies = ["numpy", "scipy", "openexr", "pillow"]
# ///
"""Turns the pictures into the watch's resources: the paint of every face, and one small sheet of light for each hour.

uv run demos/tilewind-3d/art/bake.py
"""
import base64
import json
import math
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import OpenEXR
from PIL import Image
from scipy.ndimage import gaussian_filter, maximum_filter, zoom

import plan as T

APP = Path(__file__).resolve().parents[1]
RES = APP / "resources"
LIGHTS = ("morning", "evening", "sky", "lamps")
SUPER = 3
LIGHT_STEP = 5
FLOOR_LIGHT_STEP = 7.68
SHEET = 384
# The light comes in cuts of this size, so that no frame has to decode much.
LIGHT_COLUMNS, LIGHT_ROWS, LIGHT_CUT = 2, 4, (192, 132)
FLOOR_PIECES = 8
FAR_PIECES = 8
SKY_ROWS = 48
# Metres to a cell of the height map, and to a unit of height.
STEP, UNIT = 0.25, 0.06
# Metres the camera keeps from walls.
EYE_ROOM = 0.5
# How much of the sky's light gets into the darkest corner.
SHADE = 0.12

rgb = lambda c: np.array([((c >> s) & 255) / 255 for s in (16, 8, 0)])
linear = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
gamma = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)

# How strong each light is, and the sky from its top to the horizon.
HOURS = [
    dict(name="day", hero=(255, 252, 244), morning=(1.02, 0.95, 0.80), evening=(0, 0, 0), sky=(0.36, 0.46, 0.66), lamps=0.0, air=(0x3E8FE8, 0x6CB4F5, 0xBFE4FB), haze=(0xBFE0F5, 0.30)),
    dict(name="gold", hero=(255, 214, 178), morning=(0, 0, 0), evening=(1.45, 0.86, 0.40), sky=(0.36, 0.34, 0.50), lamps=0.12, air=(0x4A6FC4, 0xE8A58C, 0xFFD38A), haze=(0xFFC890, 0.42)),
    dict(name="dusk", hero=(196, 160, 190), morning=(0, 0, 0), evening=(0.30, 0.10, 0.13), sky=(0.22, 0.19, 0.42), lamps=0.85, air=(0x232A66, 0x6B4A92, 0xE8788A), haze=(0x9A6496, 0.45)),
    dict(name="night", hero=(112, 124, 178), morning=(0.05, 0.075, 0.15), evening=(0, 0, 0), sky=(0.045, 0.065, 0.17), lamps=1.0, air=(0x080D28, 0x12204C, 0x25406E), haze=(0x1D3360, 0.45)),
    dict(name="dawn", hero=(250, 212, 200), morning=(0.80, 0.46, 0.34), evening=(0, 0, 0), sky=(0.30, 0.31, 0.50), lamps=0.3, air=(0x4C78C8, 0xE8B4C0, 0xFFE2B8), haze=(0xF5C8C0, 0.42)),
]


def read(path):
    with OpenEXR.File(str(path), separate_channels=True) as exr:
        ch = {k: v.pixels.astype(np.float32) for part in exr.parts for k, v in part.channels.items()}
    get = lambda name: np.stack([next(v for k, v in ch.items() if k.endswith(f"{name}.{c}")) for c in "RGB"], -1)
    alpha = next(v for k, v in ch.items() if k.endswith("Combined.A"))
    return get("Diffuse Color"), alpha, [get(f"Combined_{name}") for name in LIGHTS]


def blocks(a, n):
    h, w = a.shape[0] // n, a.shape[1] // n
    return a[: h * n, : w * n].reshape(h, n, w, n, *a.shape[2:]).mean((1, 3))


def shrink(a, h, w):
    return np.stack([zoom(a[..., c], (h / a.shape[0], w / a.shape[1]), order=1, grid_mode=True, mode="nearest") for c in range(a.shape[-1])], -1)


def develop(job):
    """The paint in sRGB with its alpha, and four small pictures of light."""
    name, step, by = job
    paint, alpha, lights = read(T.OUT / ("far.exr" if name == "far" else f"raw/{name}.exr"))
    if name == "far":
        half = -paint.shape[1] // 2
        paint, alpha, lights = np.roll(paint, half, 1), np.roll(alpha, half, 1), [np.roll(a, half, 1) for a in lights]
    a = blocks(alpha, by)
    p = blocks(paint, by)
    full = [blocks(l, by) for l in lights]
    colour = p / np.maximum(a, 1e-3)[..., None]
    h, w = a.shape
    lh, lw = max(round(h / step), 2), max(round(w / step), 2)
    small = []
    soft = (step * 0.45,) * 2
    weight = gaussian_filter(p.mean(-1), soft, mode="nearest") + 1e-5
    for l in full:
        near = np.stack([gaussian_filter(l[..., c], soft, mode="nearest") for c in range(3)], -1) / np.maximum(np.stack([gaussian_filter(p[..., c], soft, mode="nearest") for c in range(3)], -1), 1e-4)
        wide = np.stack([gaussian_filter(l[..., c], [s * 5 for s in soft], mode="nearest") for c in range(3)], -1) / np.maximum(np.stack([gaussian_filter(p[..., c], [s * 5 for s in soft], mode="nearest") for c in range(3)], -1), 1e-4)
        trust = np.clip(weight / 0.02, 0, 1)[..., None]
        small.append(shrink(near * trust + wide * (1 - trust), lh, lw))
    # Relief too fine for the light sheet goes into the paint, as daylight shows it.
    day = HOURS[0]
    mix = lambda ls: sum(l * np.array(day[k]) for l, k in zip(ls[:3], LIGHTS[:3])).mean(-1)
    true = mix(full) / np.maximum(p.mean(-1), 1e-3)
    seen = gaussian_filter(mix(full), soft, mode="nearest") / np.maximum(gaussian_filter(p.mean(-1), soft, mode="nearest"), 1e-3)
    relief = np.clip(gamma(np.clip(true, 0, 2)) / np.maximum(gamma(np.clip(seen, 0, 2)), 0.05), 0.62, 1.22)
    out = np.clip(gamma(np.clip(colour, 0, 1)) * np.where(a > 0.3, relief, 1)[..., None], 0, 1)
    return name, out, a, small


def save_paint(path, colour, alpha, colours=255):
    clear = alpha < 0.5
    flat = Image.fromarray((colour * 255).round().astype(np.uint8))
    sample = np.asarray(flat)[~clear] if clear.any() else np.asarray(flat).reshape(-1, 3)
    if not len(sample):
        sample = np.zeros((1, 3), np.uint8)
    few = Image.fromarray(sample[None]).quantize(colours, Image.Quantize.MEDIANCUT, kmeans=1, dither=Image.Dither.NONE)
    index = np.asarray(flat.quantize(palette=few, dither=Image.Dither.NONE)).copy()
    palette = few.getpalette()[: colours * 3]
    palette += [0] * (768 - len(palette))
    if clear.any():
        index[clear] = 255
    im = Image.fromarray(index, "P")
    im.putpalette(palette)
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, optimize=True, **(dict(transparency=255) if clear.any() else {}))


class Packer:
    """Rectangles in rows, tallest first, each with a rim that repeats its edge."""

    def __init__(self, wide):
        self.wide, self.x, self.y, self.row = wide, 0, 0, 0

    def place(self, w, h):
        w, h = w + 2, h + 2
        if self.x + w > self.wide:
            self.x, self.y, self.row = 0, self.y + self.row, 0
        at = self.x + 1, self.y + 1
        self.x += w
        self.row = max(self.row, h)
        return at


def main():
    things = json.loads((T.OUT / "things.json").read_text())
    jobs = json.loads((T.OUT / "faces.json").read_text())
    names = [(j["name"], FLOOR_LIGHT_STEP if j["name"] == "floor" else 7 if j["name"].startswith("sprite") else LIGHT_STEP, j.get("super", SUPER)) for j in jobs] + [("far", 6, 2)]
    with ProcessPoolExecutor(12) as pool:
        done = {name: rest for name, *rest in pool.map(develop, names)}
    for old in (RES / "paint").glob("*.png"):
        old.unlink()
    pack = Packer(SHEET)
    places = {}
    for name in sorted(done, key=lambda n: (-done[n][2][0].shape[0], -done[n][2][0].shape[1])):
        h, w = done[name][2][0].shape[:2]
        places[name] = (*pack.place(w, h), w, h)
    sky = pack.place(4, SKY_ROWS)
    high = pack.y + pack.row
    assert high <= LIGHT_ROWS * LIGHT_CUT[1], high
    sheets = []
    (RES / "light").mkdir(parents=True, exist_ok=True)
    for old in (RES / "light").glob("*.png"):
        old.unlink()
    for hour in HOURS:
        sheet = np.zeros((high, SHEET, 3))
        for name, (x, y, w, h) in places.items():
            lights = done[name][2]
            lit = sum(l * np.array(hour[k]) for l, k in zip(lights, LIGHTS))
            if name == "far":
                lit = lit + 0.05 * np.array(hour["sky"])
            elif name.startswith("bunting"):
                # It hangs through trees, and what is inside one is black.
                lit = np.maximum(lit, linear(np.array(hour["hero"]) / 255) * 0.7)
            else:
                lit = lit + SHADE * np.array(hour["sky"]) * np.exp(-lit.mean(-1, keepdims=True) / SHADE)
            put(sheet, x, y, gamma(np.clip(lit, 0, 1)))
        stops = [rgb(c) for c in hour["air"]]
        t = np.linspace(0, 2, SKY_ROWS)
        ramp = np.stack([np.interp(t, (0, 1.05, 2), [s[c] for s in stops]) for c in range(3)], -1)
        put(sheet, *sky, np.repeat(ramp[:, None], 4, 1))
        whole = (np.clip(sheet, 0, 1) * 255).round().astype(np.uint8)
        whole = np.pad(whole, ((0, LIGHT_ROWS * LIGHT_CUT[1] - high), (0, 0), (0, 0)))
        sheets.append(whole)
        for j in range(LIGHT_ROWS):
            for i in range(LIGHT_COLUMNS):
                w, h = LIGHT_CUT
                Image.fromarray(whole[j * h:(j + 1) * h, i * w:(i + 1) * w]).save(RES / "light" / f"{hour['name']}{j * LIGHT_COLUMNS + i}.png", optimize=True)
    paints = []
    index = {}
    def paint(name, colour, alpha):
        index[name] = len(paints)
        paints.append(name)
        save_paint(RES / "paint" / f"{name}.png", colour, alpha)
    for t in things:
        for f in t["faces"]:
            paint(f["name"], *done[f["name"]][:2])
    for s in T.sprites():
        paint(f"sprite-{s['name']}", *done[f"sprite-{s['name']}"][:2])
    floor = done["floor"][0]
    coarse = round(2 * T.FLOOR * T.FLOOR_COARSE)
    small = np.asarray(Image.fromarray((floor * 255).round().astype(np.uint8)).resize((coarse, coarse), Image.Resampling.BOX)) / 255
    side = coarse // FLOOR_PIECES
    for j in range(FLOOR_PIECES):
        for i in range(FLOOR_PIECES):
            piece(paint, f"floor{j * FLOOR_PIECES + i:02d}", small, i, j, side)
    ground, roomy = heights(True), maximum_filter(heights(False), round(2 * EYE_ROOM / STEP) + 1)
    tile = round(T.FLOOR_TILE * T.FLOOR_FINE)
    across = round(2 * T.FLOOR / T.FLOOR_TILE)
    tiles = []
    for j in range(across):
        for i in range(across):
            tiles.append(-1)
            if walked(ground, i, j):
                tiles[-1] = len(paints)
                piece(paint, f"stone{j:02d}{i:02d}", floor, i, j, tile)
    grass = floor[:200, :200].mean((0, 1))
    far, clear, _ = done["far"]
    part = far.shape[1] // FAR_PIECES
    for i in range(FAR_PIECES):
        cut = np.s_[:, i * part:(i + 1) * part]
        paint(f"far{i}", far[cut], clear[cut])
    write_resources(paints)
    print(len(T.strips(T.PLAN_NEAREST, T.PLAN_MIDDLE)) - 1, "near strips,", len(T.strips(T.PLAN_MIDDLE, T.PLAN_FARTHEST)) - 1, "far")
    write_hero()
    write_post()
    x, y, w, h = places["floor"]
    grounds = [sheet[y + 2:y + 22, x + 2:x + 22].mean((0, 1)) / 255 * grass for sheet in sheets]
    write_town(things, places, sky, index, side, high, tiles, ground, roomy, grounds)
    print(len(paints), "paints,", sum(done[n][1].size for n in done), "pixels, light sheet", SHEET, "x", high)


def piece(paint, name, picture, i, j, side):
    cut = picture[j * side:(j + 1) * side, i * side:(i + 1) * side]
    paint(name, cut, np.ones(cut.shape[:2]))


def walked(ground, i, j):
    """Whether the camera can stand near enough to a tile to see it finely."""
    x, y = -T.FLOOR + (i + 0.5) * T.FLOOR_TILE, T.FLOOR - (j + 0.5) * T.FLOOR_TILE
    cells = ground[max(int((T.FLOOR - y - 1.25) / STEP), 0):int((T.FLOOR - y + 1.25) / STEP), max(int((x + T.FLOOR - 1.25) / STEP), 0):int((x + T.FLOOR + 1.25) / STEP)]
    return cells.min() < 0.3 and any(math.dist((x, y), (gx, gy)) < r + 3.5 for gx, gy, r in T.GROUNDS)


def packed(ground):
    return base64.b64encode((ground / UNIT).round().astype(np.uint8).tobytes()).decode()


def heights(solid):
    """How high one stands at every place, by row from the north. The camera passes through posts and the town's edge."""
    n = round(2 * T.FLOOR / STEP)
    at = -T.FLOOR + (np.arange(n) + 0.5) * STEP
    x, y = np.meshgrid(at, -at)
    out = np.zeros((n, n))
    def local(px, py, turn):
        c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        return (x - px) * c + (y - py) * s, (y - py) * c - (x - px) * s
    for px, py, turn, w, d, h, *_ in T.HOUSES:
        u, v = local(px, py, turn)
        roof = (abs(u) < w / 2 + 0.3) & (abs(v) < d / 2 + 0.3)
        out = np.where(roof, np.maximum(out, h + w * 0.62 + 0.2 - abs(u) * 1.24), out)
    for px, py, turn, w, d, h in solids():
        u, v = local(px, py, turn)
        out = np.where((abs(u) < w / 2 + 0.12) & (abs(v) < d / 2 + 0.12), np.maximum(out, h), out)
    for px, py, r, h in rounds() if solid else rounds()[:1]:
        out = np.where(np.hypot(x - px, y - py) < r + 0.12, np.maximum(out, h), out)
    edge = (np.maximum(abs(x), abs(y)) > T.FLOOR - 0.8) & solid
    return np.where(edge, 15.0, np.minimum(out, 15))


def write_hero():
    folder = RES / "hero"
    folder.mkdir(parents=True, exist_ok=True)
    lines = []
    for path in sorted((T.OUT / "hero").glob("*.png")):
        im = np.asarray(Image.open(path).convert("RGBA")) / 255
        if path.stem.startswith("star"):
            im = im[T.PIP_FOOT - 84:T.PIP_FOOT + 4, 20:108]
        else:
            spare = (T.PIP_CELL - T.PIP_WIDE) // 2
            im = im[:, spare:T.PIP_CELL - spare]
        save_paint(folder / path.name, im[..., :3], im[..., 3])
        lines.append(f'    <bitmap id="Hero{path.stem.replace("-", "x")}" filename="{path.name}" automaticPalette="true" dithering="none"/>')
    (folder / "hero.xml").write_text("<drawables>\n" + "\n".join(lines) + "\n</drawables>\n")


def write_post():
    folder = RES / "post"
    folder.mkdir(parents=True, exist_ok=True)
    lines = []
    for path in sorted((T.OUT / "post").glob("*.png")):
        im = np.asarray(Image.open(path).convert("RGBA")) / 255
        save_paint(folder / path.name, im[..., :3], im[..., 3])
        lines.append(f'    <bitmap id="{path.stem}" filename="{path.name}" automaticPalette="true" dithering="none"/>')
    (folder / "post.xml").write_text("<drawables>\n" + "\n".join(lines) + "\n</drawables>\n")


def put(sheet, x, y, picture):
    h, w = picture.shape[:2]
    sheet[y - 1:y + h + 1, x - 1:x + w + 1] = np.pad(picture, ((1, 1), (1, 1), (0, 0)), mode="edge")


def write_resources(paints):
    lines = [f'    <bitmap id="P{k:03d}" filename="{name}.png" automaticPalette="true" dithering="none"/>' for k, name in enumerate(paints)]
    (RES / "paint" / "paint.xml").write_text("<drawables>\n" + "\n".join(lines) + "\n</drawables>\n")
    lines = [f'    <bitmap id="Light{k}x{i}" filename="{h["name"]}{i}.png" automaticPalette="false" dithering="none"/>' for k, h in enumerate(HOURS) for i in range(LIGHT_ROWS * LIGHT_COLUMNS)]
    (RES / "light" / "light.xml").write_text("<drawables>\n" + "\n".join(lines) + "\n</drawables>\n")


def write_town(things, places, sky, index, side, high, tiles, ground, roomy, grounds):
    r = lambda v, n=3: [round(float(c), n) for c in v]
    town = []
    for t in things:
        far = max(math.dist((t["x"], t["y"]), [f["o"][k] + f["u"][k] * a + f["v"][k] * b for k in (0, 1)]) for f in t["faces"] for a in (0, 1) for b in (0, 1))
        faces = []
        for f in t["faces"]:
            faces.append([index[f["name"]], f["columns"], f["cell"], f["high"], int(f["both"]), *places[f["name"]], *r(f["o"]), *r(f["u"]), *r(f["v"]), farthest(f)])
        arch = t["faces"][0]["name"].split("-")[0]
        head = next((k for k, other in enumerate(things) if other["faces"][0]["name"].startswith(f"{arch}-span")), -1)
        town.append([round(t["x"], 3), round(t["y"], 3), round(far, 3), faces, head])
    round_ = []
    for s in T.sprites():
        name = f"sprite-{s['name']}"
        round_.append([index[name], round(s["wide"] * s["px"]), round(s["tall"] * s["px"]), s["wide"], s["tall"], *places[name], s.get("foot", 0), s.get("until", 99)])
    standing = [[k, round(x, 3), round(y, 3), scale] for k, s in enumerate(T.sprites()) for x, y, scale in s["at"]]
    (RES / "town").mkdir(parents=True, exist_ok=True)
    (RES / "town" / "town.json").write_text(json.dumps(dict(things=town, sprites=round_, standing=standing, tiles=tiles, ground=packed(ground), roomy=packed(roomy)), separators=(",", ":")))
    (RES / "town" / "town.xml").write_text('<resources>\n    <jsonData id="Town" filename="town.json"/>\n</resources>\n')
    f = lambda v: json.dumps(v).replace("], [", "],\n    [")
    (APP / "source" / "Baked.mc").write_text(f"""// Written by art/bake.py.
import Toybox.Lang;

const FOCAL = {T.FOCAL}.0;
const LIGHT_WIDE = {SHEET};
const LIGHT_HIGH = {LIGHT_ROWS * LIGHT_CUT[1]};
const LIGHT_CUTS = {LIGHT_ROWS * LIGHT_COLUMNS};
const LIGHT_COLUMNS = {LIGHT_COLUMNS};
const LIGHT_CUT_WIDE = {LIGHT_CUT[0]};
const LIGHT_CUT_HIGH = {LIGHT_CUT[1]};
const LIGHT_HOURS = {len(HOURS)};
const SKY_X = {sky[0]};
const SKY_Y = {sky[1]};
const SKY_ROWS = {SKY_ROWS};
const FLOOR_FIRST = {index["floor00"]};
const FLOOR_PIECES = {FLOOR_PIECES};
const FLOOR_SIDE = {side};
const FLOOR_HALF = {T.FLOOR};
const FLOOR_COARSE = {T.FLOOR_COARSE}.0;
const FLOOR_FINE = {T.FLOOR_FINE}.0;
const TILE_METRES = {T.FLOOR_TILE};
const TILE_PIXELS = {round(T.FLOOR_TILE * T.FLOOR_FINE)};
const TILES_ACROSS = {round(2 * T.FLOOR / T.FLOOR_TILE)};
const PLAN_WIDE = {T.PLAN_WIDE};
const NEAR_ROWS = {T.NEAR_ROWS};
const FAR_ROWS = {T.FAR_ROWS};
// The edges of the floor's strips, in camera heights from the camera.
const NEAR_STRIPS = {json.dumps([round(n, 4) for n in T.strips(T.PLAN_NEAREST, T.PLAN_MIDDLE)])} as Array<Float>;
const FAR_STRIPS = {json.dumps([round(n, 4) for n in T.strips(T.PLAN_MIDDLE, T.PLAN_FARTHEST)])} as Array<Float>;
const PLAN_MIDDLE = {T.PLAN_MIDDLE};
const PLAN_FARTHEST = {T.PLAN_FARTHEST};
const HORIZON = {T.HORIZON}.0;
// Pixels of the floor's buffer to a camera height, across and along.
const NEAR_SCALE = {json.dumps([round(c, 4) for c in T.plan_scales()[0]])} as Array<Float>;
const FAR_SCALE = {json.dumps([round(c, 4) for c in T.plan_scales()[1]])} as Array<Float>;
const GRASS = [{", ".join("0x%02X%02X%02X" % tuple(int(round(float(c) * 255)) for c in g) for g in grounds)}] as Array<Number>;
// What the light of each hour does to something out in the open.
const HERO_TINT = [{", ".join("0x%02X%02X%02X" % tuple(h["hero"]) for h in HOURS)}] as Array<Number>;
const GROUND_STEP = {STEP};
const GROUND_UNIT = {UNIT};
const GROUND_ACROSS = {ground.shape[0]};
const PIP_CELL = {T.PIP_CELL};
const PIP_WIDE = {T.PIP_WIDE};
const PIP_FOOT = {T.PIP_FOOT};
const PIP_STEPS = {T.PIP_STEPS};
const HERO_POSES = {T.PIP_STEPS + 4};
const FLOOR_LIGHT = {json.dumps(places["floor"])};
const FAR_FIRST = {index["far0"]};
const FAR_PIECES = {FAR_PIECES};
const FAR_FOCAL = {T.FAR_FOCAL:.3f};
const FAR_WIDE = {T.FAR_AROUND};
const FAR_HIGH = {T.FAR_ABOVE + T.FAR_BELOW};
const FAR_ABOVE = {T.FAR_ABOVE};
const FAR_AWAY = {T.FAR_AWAY};
const FAR_LIGHT = {json.dumps(places["far"])};
const STARS = [
    {f([[float(x), float(y), 0.75] for x, y in T.STARS] + [[float(c) for c in p] for p in T.HIGH_STARS])[1:-1]}
] as Array<Array<Float>>;
const ROUTE = {json.dumps([[float(x), float(y)] for x, y in T.ROUTE])} as Array<Array<Float>>;
const MUD = {json.dumps([float(c) for c in T.MUD])} as Array<Float>;
// Each pig's place, the way it looks and its size.
const PIGS = {json.dumps([[float(x), float(y), round(math.radians(turn), 4), float(size)] for x, y, turn, size in T.PIGS])} as Array<Array<Float>>;
const PIG_PIXELS = {T.PIG_PIXELS}.0;
const PIG_FOOT = {T.PIG_FOOT};
const PIG_POSES = {T.PIG_POSES};
const START_X = {T.START[0]};
const START_Y = {T.START[1]};

function paints() as Array<ResourceId> {{
    return [
    {",".join((chr(10) + "    " if k and k % 8 == 0 else " " if k else "") + f"Rez.Drawables.P{k:03d}" for k in range(len(index)))}
    ] as Array<ResourceId>;
}}

function lights() as Array<ResourceId> {{
    return [
    {", ".join(f"Rez.Drawables.Light{k}x{i}" for k in range(len(HOURS)) for i in range(LIGHT_ROWS * LIGHT_COLUMNS))}
    ] as Array<ResourceId>;
}}

function heroes() as Array<ResourceId> {{
    return [
    {", ".join(f"Rez.Drawables.Hero{v}x{n:02d}" for v in range(5) for n in range(T.PIP_STEPS + 4))}
    ] as Array<ResourceId>;
}}

function pigPictures() as Array<ResourceId> {{
    return [{", ".join(f"Rez.Drawables.Pig{v}x{n}" for v in range(5) for n in range(T.PIG_POSES))}] as Array<ResourceId>;
}}

function starPictures() as Array<ResourceId> {{
    return [{", ".join(f"Rez.Drawables.Herostarx{k}" for k in range(6))}] as Array<ResourceId>;
}}
""")


def farthest(face):
    """Metres beyond which a face is left out, or if negative within which."""
    thing, part = face["name"].split("-", 1)
    if thing.startswith("arch"):
        return -T.SIMPLE if part.endswith("whole") else T.SIMPLE
    if thing.startswith("bunting"):
        return 16
    if part in ("goods", "counter-east", "counter-west", "top") or (thing.startswith("planter") and part in ("east", "west")) or (part == "back" and thing.startswith("stall")):
        return T.SIMPLE
    size = math.sqrt(math.dist(face["u"], (0, 0, 0)) * math.dist(face["v"], (0, 0, 0)))
    return round(min(T.FOCAL * size / 22, 99))


def solids():
    """Boxes to bump into: x, y, turn, width, depth, height."""
    out = [(x, y, turn, w, d, h + w * 0.4) for x, y, turn, w, d, h, *_ in T.HOUSES]
    out.append((*T.TOWER, 0, 4.3, 4.3, 12.5))
    for x, y, turn, width, height in T.ARCHES:
        for s in (-1, 1):
            at = T.turned(x, y, turn)((s * (width / 2 + 0.55), 0, 0))
            out.append((at[0], at[1], turn, 1.1, 1.2, height + 1.4))
    out += [(x, y, turn, 2.7, 1.2, 1.9) for x, y, turn, _ in T.STALLS]
    out += [(x, y, turn, long, 0.7, 0.7) for x, y, turn, long in T.PLANTERS]
    out += [(x, y, turn, size, size, size) for x, y, turn, size in T.CRATES]
    for (ax, ay), (bx, by) in T.FENCES:
        out.append(((ax + bx) / 2, (ay + by) / 2, math.degrees(math.atan2(by - ay, bx - ax)), math.dist((ax, ay), (bx, by)), 0.6, 1.5))
    return out


def rounds():
    out = [(0, 0, 2.15, 1.2)]
    out += [(x, y, 0.4 * s, 4.0 * s) for x, y, _, s in T.TREES]
    out += [(x, y, 0.4, 0.9) for x, y in T.BARRELS]
    out += [(x, y, 0.2, 2.6) for x, y in T.LANTERNS]
    out += [(x, y, 0.45 * size, max(0.78 * size, 0.6)) for x, y, _, size in T.PIGS]
    return out


if __name__ == "__main__":
    main()
