# /// script
# dependencies = ["numpy", "scipy", "openexr", "pillow", "scikit-learn", "numba"]
# ///
"""Turns the renders into the watch app's resources: numbered pictures, palettes for every lamp and mood, and the meshes that bend one view towards the next.

uv run demos/vitrine2/art/bake.py
"""
import json
import math
import os
import shutil
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

# One thread for each worker. Otherwise every worker starts one for every core.
os.environ.update(OMP_NUM_THREADS="1", OPENBLAS_NUM_THREADS="1", NUMBA_NUM_THREADS="1")

import numba
import numpy as np
import OpenEXR
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.sparse import coo_matrix, vstack
from scipy.sparse.linalg import lsqr
from sklearn.cluster import MiniBatchKMeans

import orbit as O

APP = Path(__file__).resolve().parents[1]
RES = APP / "resources"
STEPS = 32
ENTRIES = 255
AXES = 12
MESH_UNITS = 10
# Each mood is the colour and strength of a lamp, of a second lamp a part of a turn behind it, and of what never changes.
MOODS = {
    "Lamplight": ((1.0, 0.86, 0.66, 1.25), (0.35, 0.5, 1.0, 0.16), 0.5, (1.0, 0.9, 0.8, 0.9)),
    "Moonlight": ((0.42, 0.62, 1.0, 0.85), (0.3, 0.45, 1.0, 0.12), 0.5, (0.8, 0.95, 1.3, 1.5)),
    "Fire and ice": ((1.0, 0.36, 0.1, 1.5), (0.1, 0.62, 1.0, 1.2), 0.42, (0.8, 0.8, 1.0, 0.8)),
}


def shown(linear):
    """Filmic curve, then sRGB."""
    x = np.maximum(linear, 0) * 0.75
    x = x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14)
    x = np.clip(x, 0, 1)
    return np.where(x < 0.0031308, 12.92 * x, 1.055 * x ** (1 / 2.4) - 0.055)


def read(view):
    prop, row, k = view
    with OpenEXR.File(str(O.OUT / "raw" / f"{O.name(prop, row, k)}.exr"), separate_channels=True) as exr:
        ch = {name.split(".", 1)[1]: c.pixels for part in exr.parts for name, c in part.channels.items()}
    alpha = ch["Combined.A"].astype(np.float32)
    layers = np.stack([np.stack([ch[f"Combined_{g}.{c}"] for c in "RGB"], -1) for g in ["still"] + [f"lamp{n:02d}" for n in range(O.LIGHTS)]], 2).astype(np.float32)
    layers /= np.maximum(alpha, 0.05)[..., None, None]
    position = np.stack([ch[f"Position.{a}"] for a in "XYZ"], -1).astype(np.float32)
    return (alpha > 0.5) & (np.abs(position).sum(-1) > 0), layers, position


def under_each_lamp(layers):
    return shown(layers[..., :1, :] + layers[..., 1:, :]).reshape(*layers.shape[:-2], -1)


def sample(view):
    solid, layers, _ = read(view)
    rng = np.random.default_rng(hash(view[1:]) % 2 ** 32)
    picks = layers[solid]
    y, x = np.nonzero(solid)
    return picks[rng.choice(len(picks), min(len(picks), 700), replace=False)], (x.min(), y.min(), x.max() + 1, y.max() + 1)


@numba.njit(cache=True)
def dither(want, solid, book):
    """Error diffusion between the features of the pixels, not only their colours, so it holds under every lamp."""
    high, wide, deep = want.shape
    out = np.zeros((high, wide), np.uint8)
    want = want.copy()
    for y in range(high):
        for x in range(wide):
            if not solid[y, x]:
                continue
            best, at = 1e30, 0
            for e in range(len(book)):
                d = 0.0
                for c in range(deep):
                    v = want[y, x, c] - book[e, c]
                    d += v * v
                    if d >= best:
                        break
                if d < best:
                    best, at = d, e
            out[y, x] = at + 1
            for dy, dx, w in ((0, 1, 7 / 16), (1, -1, 3 / 16), (1, 0, 5 / 16), (1, 1, 1 / 16)):
                if 0 <= x + dx < wide and y + dy < high and solid[y + dy, x + dx]:
                    for c in range(deep):
                        want[y + dy, x + dx, c] += 0.6 * w * (want[y, x, c] - book[at, c])
    return out


def seen(points, yaw, pitch, prop):
    """Where points land in the prop's picture, in pixels."""
    height, half, side, _ = O.PROPS[prop]
    eye, right, up = (np.array(v) for v in O.basis(yaw, pitch))
    p = points - np.array([0, 0, height])
    grow = O.DISTANCE / (O.DISTANCE - p @ eye) * side / (2 * half)
    return np.stack([side / 2 + p @ right * grow, side / 2 - p @ up * grow], -1)


def corners(x, y, wide, high, cells):
    """Which mesh corners each pixel lies between, and how much of each."""
    u, v = np.clip(x / wide * cells, 0, cells - 1e-6), np.clip(y / high * cells, 0, cells - 1e-6)
    i, j = u.astype(int), v.astype(int)
    u, v, n = u - i, v - j, cells + 1
    where = np.stack([j * n + i, j * n + i + 1, (j + 1) * n + i, (j + 1) * n + i + 1], 1)
    share = np.stack([(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v], 1)
    a = coo_matrix((share.ravel(), (np.repeat(np.arange(len(x)), 4), where.ravel())), (len(x), n * n)).tocsr()
    rows = [(j * n + i, j * n + i + 1) for j in range(n) for i in range(cells)] + [(j * n + i, (j + 1) * n + i) for j in range(cells) for i in range(n)]
    stiff = coo_matrix(([1, -1] * len(rows), (np.repeat(np.arange(len(rows)), 2), np.ravel(rows))), (len(rows), n * n)).tocsr()
    return a, vstack([a, stiff * 0.03 * math.sqrt(len(x))]), np.zeros(len(rows))


def fit(view, solid, position, box):
    """What moves the picture per radian of yaw and of pitch, by least squares over its pixels, and how far off that is halfway to the next view.

    That is a pull on each corner of the mesh, or for a prop with one cell a transform about the middle of the uncropped picture."""
    prop, row, k = view
    side, cells = O.PROPS[prop][2:]
    yaw, pitch = math.tau * k / O.YAWS, math.radians(O.PITCHES[row])
    y, x = np.nonzero(solid)
    points = position[solid].astype(float)
    if cells == 1:
        a = np.stack([x + 0.5 - side / 2, y + 0.5 - side / 2, np.ones(len(x))], 1)
        solve = lambda flow: np.linalg.lstsq(a, flow, rcond=None)[0]
    else:
        a, system, rest = corners(x + 0.5 - box[0], y + 0.5 - box[1], box[2] - box[0], box[3] - box[1], cells)
        solve = lambda flow: lsqr(system, np.concatenate([flow, rest]))[0]
    half_yaw, half_pitch = math.pi / O.YAWS, math.radians(O.PITCHES[1] - O.PITCHES[0]) / 2
    here = seen(points, yaw, pitch, prop)
    out = []
    for dy, dp in ((half_yaw, 0), (0, half_pitch)):
        flow = (seen(points, yaw + dy, pitch + dp, prop) - seen(points, yaw - dy, pitch - dp, prop)) / (2 * (dy + dp))
        out += [solve(flow[:, c]) for c in (0, 1)]
    off = []
    for dy, dp, n in ((half_yaw, 0, 0), (0, half_pitch, 2)):
        true = seen(points, yaw + dy, pitch + dp, prop)
        bent = here + np.stack([a @ out[n], a @ out[n + 1]], -1) * (dy + dp)
        off += [np.linalg.norm(true - here, axis=1).mean(), np.linalg.norm(true - bent, axis=1).mean()]
    if cells == 1:
        return np.round(np.concatenate(out), 3).tolist(), off
    return np.round(np.array(out).T.ravel(), 1).tolist(), off


def index_colour(i):
    return (i >> 5) * 32, ((i >> 2) & 7) * 32, (i & 3) * 64


def tagged(colours):
    """RGB565 drops the low bits of a colour, so they can hold the entry's number and keep every entry different."""
    k = np.arange(1, 256)
    r, g, b = np.rint(colours * 255).astype(int).T
    return (((r << 16 | g << 8 | b) & 0xF8FCF8) | ((k & 0xE0) << 11) | ((k & 0x18) << 5) | (k & 7)).tolist()


SWATCHES = '<palette disableTransparency="true">' + "".join("<color>%02x%02x%02x</color>" % index_colour(i) for i in range(256)) + "</palette>"
COLOURS = np.array([index_colour(i) for i in range(256)], np.uint8)
def bake(job):
    view, box, mean, axes, book = job
    x0, y0, x1, y1 = box
    solid, layers, position = read(view)
    look = under_each_lamp(layers)
    want = (look - mean) @ axes.T
    numbers = dither(want.astype(np.float32), solid, book)
    centre = book @ axes + mean
    # The eye mixes neighbouring dots, so this compares both pictures a little blurred.
    soft = lambda picture: gaussian_filter(np.where(solid[..., None], picture, 0), (0.8, 0.8, 0))
    miss = ((soft(centre[np.maximum(numbers.astype(int), 1) - 1]) - soft(look))[solid] ** 2).mean()
    pull, off = fit(view, solid, position, box)
    name = O.name(*view).replace("-", "_")
    Image.fromarray(COLOURS[numbers[y0:y1, x0:x1]]).save(RES / "views" / f"{name}.png")
    return pull, miss, off


def lit(layers, turn, mood):
    """What a pixel shows when the lamp has gone this part of the way round."""
    key, rim, behind, still = mood
    out = layers[:, 0] * np.array(still[:3]) * still[3]
    for colour, at in ((key, turn), (rim, turn + behind)):
        at = at % 1 * O.LIGHTS
        a = int(at) % O.LIGHTS
        share = at - int(at)
        lamp = layers[:, 1 + a] * (1 - share) + layers[:, 1 + (a + 1) % O.LIGHTS] * share
        out = out + lamp * np.array(colour[:3]) * colour[3]
    return shown(out)


def palettes(prop, picks, owner):
    count = np.bincount(owner, minlength=ENTRIES)[:, None]
    for m, mood in enumerate(MOODS.values()):
        tables = []
        for s in range(STEPS):
            colour = lit(picks, s / STEPS, mood)
            tables.append([-1] + tagged(np.stack([np.bincount(owner, colour[:, c], ENTRIES) for c in range(3)], 1) / np.maximum(count, 1)))
        (RES / "views" / f"{prop}_mood{m}.json").write_text(json.dumps(tables, separators=(",", ":")))


def learn(prop, picks):
    """The prop's palette entries, as points in the space of how a pixel looks under all the lamps."""
    look = under_each_lamp(picks)
    mean = look.mean(0)
    _, _, axes = np.linalg.svd((look - mean)[::5], full_matrices=False)
    axes = axes[:AXES]
    small = (look - mean) @ axes.T
    means = MiniBatchKMeans(ENTRIES, batch_size=8192, n_init=2, random_state=0).fit(small)
    palettes(prop, picks, means.predict(small))
    return mean, axes, means.cluster_centers_.astype(np.float32)


if __name__ == "__main__":
    shutil.rmtree(RES / "views", ignore_errors=True)
    (RES / "views").mkdir(parents=True)
    views = [(prop, row, k) for prop in O.PROPS for row, k in O.VIEWS]
    with ProcessPoolExecutor(16) as pool:
        samples = list(pool.map(sample, views, chunksize=8))
        many = len(O.VIEWS)
        books = list(pool.map(learn, O.PROPS, [np.concatenate([s[0] for s in samples[p * many:(p + 1) * many]]) for p in range(len(O.PROPS))]))
        boxes = []
        for p, (_, _, side, cells) in enumerate(O.PROPS.values()):
            ends = np.array([s[1] for s in samples[p * many:(p + 1) * many]])
            low, high = np.maximum(ends[:, :2].min(0) - 1, 0), np.minimum(ends[:, 2:].max(0) + 1, side)
            size = (high - low) // cells * cells
            boxes.append((*low.tolist(), *(low + np.where(size < high - low, size + cells, size)).tolist()))
        done = list(pool.map(bake, [(v, boxes[n // many], *books[n // many]) for n, v in enumerate(views)], chunksize=4))
    drawables = "\n".join(f'    <bitmap id="{O.name(*v).replace("-", "_")}" filename="{O.name(*v).replace("-", "_")}.png" dithering="none">{SWATCHES}</bitmap>' for v in views)
    data = "\n".join(f'    <jsonData id="{prop}_pull" filename="{prop}_pull.json"/>' for prop in O.PROPS) + "\n" + "\n".join(f'    <jsonData id="{prop}_mood{m}" filename="{prop}_mood{m}.json"/>' for prop in O.PROPS for m in range(len(MOODS)))
    for p, prop in enumerate(O.PROPS):
        mine = done[p * len(O.VIEWS):(p + 1) * len(O.VIEWS)]
        (RES / "views" / f"{prop}_pull.json").write_text(json.dumps([d[0] for d in mine], separators=(",", ":")))
        yaw_flat, yaw_bent, pitch_flat, pitch_bent = np.mean([d[2] for d in mine], 0)
        print(f"{prop}: {10 * math.log10(1 / np.mean([d[1] for d in mine])):.1f} dB over {O.LIGHTS} lamps; halfway to the next view off by {yaw_flat:.2f} px, bent {yaw_bent:.2f}; tilted {pitch_flat:.2f}, bent {pitch_bent:.2f}; box {boxes[p]} of {O.PROPS[prop][2]}")
    top = Image.open(O.OUT / "table.png").convert("RGBA")
    top.save(RES / "views" / "table.png")
    yy, xx = np.mgrid[0:64, 0:64]
    r = np.hypot(xx - 31.5, yy - 31.5) / 32
    blob = np.zeros((64, 64, 4), np.uint8)
    blob[..., 3] = np.clip((1 - r) * 1.5, 0, 0.8) * 255
    Image.fromarray(blob).save(RES / "views" / "shadow.png")
    glow = np.full((64, 64, 4), 255, np.uint8)
    glow[..., 3] = np.clip(1 - r, 0, 1) ** 1.6 * 200
    Image.fromarray(glow).save(RES / "views" / "glow.png")
    (RES / "views" / "views.xml").write_text(f'<resources>\n<drawables>\n{drawables}\n    <bitmap id="Table" filename="table.png" automaticPalette="false"/>\n    <bitmap id="Shadow" filename="shadow.png" automaticPalette="false" packingFormat="png"/>\n    <bitmap id="Glow" filename="glow.png" automaticPalette="false" packingFormat="png"/>\n    <bitmap id="LauncherIcon" filename="icon.png"/>\n</drawables>\n<jsonDataResources>\n{data}\n</jsonDataResources>\n</resources>\n')
    icon = Image.open(O.OUT / "still-chest.png").convert("RGBA")
    icon.resize((60, 60), 1).save(RES / "views" / "icon.png")
    refs = lambda prop: ",\n        ".join(", ".join(f"Rez.Drawables.{O.name(prop, r, k).replace('-', '_')}" for k in range(a, a + 6)) for r in range(len(O.PITCHES)) for a in range(0, O.YAWS, 6))
    props = "\n".join(f"""const {prop.upper()} = {p};""" for p, prop in enumerate(O.PROPS))
    (APP / "source" / "Baked.mc").write_text(f"""// Written by art/bake.py.
import Toybox.Lang;

const YAWS = {O.YAWS};
const PITCHES = {json.dumps([round(math.radians(p), 4) for p in O.PITCHES])} as Array<Float>;
const TILT_STEP = {math.radians(O.PITCHES[1] - O.PITCHES[0]):.4f};
const STEPS = {STEPS};
const MOODS = {json.dumps(list(MOODS))} as Array<String>;
{props}
const HEIGHTS = {json.dumps([float(v[0]) for v in O.PROPS.values()])} as Array<Float>;
const HALVES = {json.dumps([float(v[1]) for v in O.PROPS.values()])} as Array<Float>;
const SIDES = {json.dumps([v[2] for v in O.PROPS.values()])} as Array<Number>;
// The part of each prop's square picture that was kept: left, top, width and height.
const BOXES = {json.dumps([[x0, y0, x1 - x0, y1 - y0] for x0, y0, x1, y1 in boxes])} as Array<Array<Number>>;
const CELLS = {json.dumps([v[3] for v in O.PROPS.values()])} as Array<Number>;

function moodBook(prop as Number, mood as Number) as ResourceId {{
    return ([{", ".join(f"Rez.JsonData.{p}_mood{m}" for p in O.PROPS for m in range(len(MOODS)))}] as Array<ResourceId>)[prop * {len(MOODS)} + mood];
}}

function pullBook(prop as Number) as ResourceId {{
    return ([{", ".join(f"Rez.JsonData.{p}_pull" for p in O.PROPS)}] as Array<ResourceId>)[prop];
}}

function sheets(prop as Number) as Array<ResourceId> {{
    var all = [{",".join(f'''
        [{refs(p)}]''' for p in O.PROPS)}
    ] as Array<Array<ResourceId>>;
    return all[prop];
}}
""")
