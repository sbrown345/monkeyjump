# /// script
# dependencies = ["numpy", "scipy", "scikit-image", "openexr"]
# ///
"""Turns each keyframe's render passes into a colour layer, an ink layer and how the picture moves towards the next one.

uv run demos/tilewind/art/codec.py          every frame of out/tilewind/raw into out/tilewind/layers.npz
"""
import json
import math
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import OpenEXR
from scipy.ndimage import distance_transform_edt, map_coordinates
from scipy.spatial import cKDTree

import palette as P
import world as W

OUT = W.OUT
VIEW = W.VIEW
BLOCK = 4
REFERENCE_HOUR = 0.2
CHECK = 2.5
# Shapes whose curve the ink shades between palette entries. Everything else takes its entry's colour as it is.
ROUND = ("leaf", "leaf2", "pine", "rock", "cloud")

MATERIALS = ["sky", "terrain", "water", "fall", "foam", "leaf", "leaf2", "pine", "bark", "wood", "plaster", "roof", "roof2", "stone", "rock",
             "window", "lamp", "iron", "cave", "crystalA", "crystalB", "crystalC", "cloud", "pad", "flowerA", "flowerB", "sail", "stripe", "island", "beacon"]
M = {n: i for i, n in enumerate(MATERIALS)}
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]])

DATA = dict(np.load(OUT / "world.npz"))
LEVEL = json.loads((OUT / "level.json").read_text())
LIGHTS = json.loads((OUT / "lights.json").read_text())
SHORE = distance_transform_edt(DATA["ground"] < 0.0) * W.CELL
RIVER_S = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(W.RIVER_LINE, axis=0), axis=1))])
TABLE = P.table(REFERENCE_HOUR)
INK = P.ink_colour(REFERENCE_HOUR)


def grid(values, x, y):
    at = np.stack([(y + W.EXTENT) / W.CELL, (x + W.EXTENT) / W.CELL])
    return map_coordinates(values, at, order=1, mode="nearest")


def threshold(shape, coarse=1):
    """An ordered dither for a picture of this shape, in steps of `coarse` pixels."""
    high, wide = shape
    y, x = np.arange(high) // coarse % 4, np.arange(wide) // coarse % 4
    return (BAYER[np.ix_(y, x)] + 0.5) / 16


def noise(x, y):
    return (np.sin(x * 1.7 + 1.3 * np.sin(y * 0.9)) + np.sin(y * 2.1 + 1.7 * np.sin(x * 0.7 + 2)) + np.sin((x + y) * 1.1 + 4)) / 3


def read(path):
    with OpenEXR.File(str(path), separate_channels=True) as exr:
        ch = {k: v.pixels for part in exr.parts for k, v in part.channels.items()}
    get = lambda name: next(ch[k] for k in ch if k.endswith(name))
    pos = np.stack([get(f"Position.{a}") for a in "XYZ"], -1)
    normal = np.stack([get(f"Normal.{a}") for a in "XYZ"], -1)
    return pos, normal, np.rint(get("Material Index.X")).astype(int), get("Diffuse Direct.R"), get("Ambient Occlusion.R")


def rays(frame):
    c = (np.arange(VIEW) + 0.5 - VIEW / 2) / W.FOCAL
    u, v = np.meshgrid(c, -c)
    h, p, r = (np.radians(frame[k]) for k in ("heading", "pitch", "roll"))
    x, y = u * np.cos(r) + v * np.sin(r), -u * np.sin(r) + v * np.cos(r)
    forward, up = np.cos(p) - y * np.sin(p), np.sin(p) + y * np.cos(p)
    d = np.stack([x * np.cos(h) + forward * np.sin(h), -x * np.sin(h) + forward * np.cos(h), up], -1)
    return d / np.linalg.norm(d, axis=-1, keepdims=True)


STARS = np.random.default_rng(4).normal(size=(700, 3))
STARS = STARS / np.linalg.norm(STARS, axis=1, keepdims=True)
STARS = STARS[(P.sky_bin(np.degrees(np.arcsin(STARS[:, 2]))) == P.STAR_BIN) & (STARS[:, 2] > 0)]
SUN_AZIMUTH = np.array([0.0, -1.0])


def classify(frame, d, pos, normal, mat, direct, ao):
    """For every pixel its palette entry, its colour in reference light and how much light reaches it. `d` is where each pixel looks."""
    fine = threshold(mat.shape)
    eye = np.array(frame["pos"])
    depth = np.linalg.norm(pos - eye, axis=-1)
    depth[mat == 0] = 1e4
    entries = np.zeros(mat.shape, int)
    colour = np.zeros((*mat.shape, 3))
    light = np.clip(ao * 1.3, 0, 1) ** 0.8
    sun = np.array([0.55, -0.42, 1.0]) / np.linalg.norm([0.55, -0.42, 1.0])
    facing = normal @ sun
    reaches = np.where(facing > 0.08, np.clip(direct / np.maximum(facing, 0.08), 0, 1), 1.0)
    light = light * (0.58 + 0.42 * reaches)
    x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]

    elevation = np.degrees(np.arcsin(np.clip(d[..., 2], -1, 1)))
    k = P.sky_bin(elevation)
    lean = d[..., 0] + 0.3 * (threshold(mat.shape, BLOCK) - 0.5)
    side = (np.abs(lean) > 0.35).astype(int)
    sky = np.array([[P.INDEX["sky", a, b] for b in range(2)] for a in range(P.SKY_BINS)])[k, side]
    for s in range(P.SUN_SPOTS):
        sky = np.where(d @ P.sun_spot(s) > np.cos(np.radians(3.4)), P.INDEX["sun", s], sky)
    near_star = cKDTree(STARS).query(d)[0]
    sky = np.where((near_star < 0.010) & (k == P.STAR_BIN) & (side == 0), P.INDEX["star", 0], sky)
    miss = mat == 0
    entries[miss] = sky[miss]
    light[miss] = 1
    indoors = "cave" in frame["group"] and np.linalg.norm(DATA["tunnel"][DATA["buried"][0] - 25:DATA["buried"][1] + 25] - frame["player"], axis=1).min() < 1
    entries[miss & (elevation < 0)] = P.INDEX["sea", 2]
    below = miss & (elevation < 0) & indoors

    def lit(where, name, albedo=None):
        if not where.any():
            return
        kind = P.NORMALS[name]
        options = P.bins(kind)
        n = normal[where]
        nearest = np.argmax(n @ options.T, axis=1)
        entries[where] = P.INDEX["lit", name, 0] + nearest
        colour[where] = P.shade(P.rgb(P.ALBEDO[name]), n if name in ROUND else options[nearest], REFERENCE_HOUR)

    ground = (mat == M["terrain"]) | (mat == M["island"])
    steep = normal[..., 2] < 0.66 + 0.05 * noise(x, y)
    trail = np.where(mat == M["terrain"], grid(DATA["path"], x, y), 99)
    checks = (np.floor(x / CHECK) + np.floor(y / CHECK)).astype(int) % 2 == 0
    lit(ground & ~steep & checks, "grassA")
    lit(ground & ~steep & ~checks, "grassB")
    lit(ground & ~steep & (trail < 0.95 + 0.16 * noise(x * 2.2, y * 2.2)), "path")
    lit((mat == M["terrain"]) & (z < 0.62 + 0.12 * noise(x, y)), "sand")
    lit(ground & steep & (z > 0.5), "rock")
    for name in ("leaf", "leaf2", "pine", "bark", "wood", "plaster", "roof", "roof2", "stone", "rock", "iron", "cloud", "flowerA", "flowerB", "sail", "stripe", "foam"):
        lit(mat == M[name], name)
    strata = (mat == M["rock"]) | (ground & steep)
    light[strata] *= (1 - 0.30 * ((z * 1.15 + 0.35 * noise(x * 0.8, y * 0.8)) % 1.0 < 0.14))[strata]
    tiles = (mat == M["roof"]) | (mat == M["roof2"])
    light[tiles] *= (1 - 0.34 * ((z * 3.2) % 1.0 < 0.22))[tiles]
    white = mat == M["cloud"]
    light[white] = 0.72 + 0.28 * light[white]

    lamps = np.array([l[:4] for l in LIGHTS if l[4] == "lamp"])
    glow = np.zeros(mat.shape)
    for lx, ly, lz, reach in lamps:
        q = np.sqrt((x - lx) ** 2 + (y - ly) ** 2 + (z - lz) ** 2)
        glow = np.maximum(glow, np.clip(1.25 - q / reach, 0, 1))
    glow = glow + 0.10 * (fine - 0.5)
    for name in P.LAMPLIT:
        first = P.INDEX["lit", name, 0]
        mine = (entries >= first) & (entries < first + len(P.bins(P.NORMALS[name]))) & (mat != 0) & (glow > 0.28)
        entries[mine] = np.where(glow[mine] > 0.62, P.INDEX["lamp", name, 0], P.INDEX["lamp", name, 1])

    far = (depth > 44 + 5 * (fine - 0.5)) & ~miss
    for name, members in (("grassA", ("grassA", "grassB")), ("leaf", ("leaf", "leaf2", "pine")), ("rock", ("rock", "sand", "stone")), ("cloud", ("cloud", "foam", "sail"))):
        for member in members:
            first = P.INDEX["lit", member, 0]
            mine = far & (entries >= first) & (entries < first + len(P.bins(P.NORMALS[member])))
            if mine.any():
                pick = np.argmax(normal[mine] @ P.bins(3).T, axis=1)
                entries[mine] = P.INDEX["far", name, 0] + pick
                colour[mine] = TABLE[entries[mine]]

    wet = mat == M["water"]
    if wet.any():
        wx, wy = x[wet], y[wet]
        shore = grid(SHORE, wx, wy)
        along, i = cKDTree(W.RIVER_LINE).query(np.stack([wx, wy], -1))
        river = (along < 5.5) & (np.hypot(wx, wy) < 47)
        brook = z[wet] > 4
        wave = np.where(river, RIVER_S[i] / 2.3 + 0.25 * noise(wx * 1.5, wy * 1.5), shore / 2.6 + 0.35 * noise(wx * 0.6, wy * 0.6))
        wave = np.where(brook, -wy / 1.4 + 0.2 * noise(wx * 3, wy * 3), wave)
        shallow = river | brook | (shore < 5)
        p = np.floor((wave % 1.0) * P.WATER_PHASES).astype(int) % P.WATER_PHASES
        e = np.where(shallow, P.INDEX["water", 0, 0], P.INDEX["water", 1, 0]) + p
        q = depth[wet]
        for limit, name in ((34, 0), (70, 1), (150, 2)):
            e = np.where(q + 14 * (fine[wet] - 0.5) > limit, P.INDEX["sea", name], e)
        e = np.where((shore < 0.32 + 0.12 * noise(wx * 3, wy * 3)) & ~brook & (q < 60), P.INDEX["lit", "foam", 0], e)
        entries[wet] = e
        light[wet] = 0.62 + 0.38 * reaches[wet]
    falling = mat == M["fall"]
    if falling.any():
        wave = np.sqrt(np.clip(7.8 - z[falling], 0, 9)) * 2.2 + 0.45 * np.sin(x[falling] * 9)
        entries[falling] = P.INDEX["fall", 0] + np.floor((wave % 1.0) * P.FALL_PHASES).astype(int) % P.FALL_PHASES
        light[falling] = 1
    pads = mat == M["pad"]
    if pads.any():
        nodes = np.array([(n["x"], n["y"]) for n in LEVEL["nodes"].values()])
        q = cKDTree(nodes).query(np.stack([x[pads], y[pads]], -1))[0]
        entries[pads] = P.INDEX["pad", 0] + np.floor(((q * 1.1) % 1.0) * P.PAD_PHASES).astype(int)
        light[pads] = 1

    inside = (mat == M["cave"]) | below
    if inside.any():
        total = np.zeros((int(inside.sum()), 3))
        hues = np.zeros((int(inside.sum()), 3))
        at, n = pos[inside], normal[inside]
        for lx, ly, lz, reach, hue in LIGHTS:
            if hue == "lamp":
                continue
            v = np.array([lx, ly, lz]) - at
            q = np.linalg.norm(v, axis=1) + 1e-6
            amount = np.clip(1.15 - q / (reach * 1.5), 0, None) ** 1.7 * (0.40 + 0.60 * np.clip((v * n).sum(1) / q, 0, 1))
            hues[:, "ABC".index(hue)] += amount
        strongest = hues.argmax(1)
        amount = np.clip(hues.max(1) + 0.07, 0, 1.0)
        level = np.digitize(amount, (0.16, 0.36, 0.70))
        entries[inside] = P.INDEX["cavelight", "A", 0] + strongest * 4 + level
        base = P.linear(P.rgb(P.ALBEDO["cave"]))
        colour[inside] = P.srgb(base * np.array(list(P.CAVE_LIGHT.values()))[strongest] * amount[:, None]) * 255
        daylight = inside & (direct > 0.25)
        entries[daylight] = P.INDEX["lit", "cave", 0]
        light[inside] = np.clip(ao[inside] * 1.2, 0, 1)
        light[daylight] = 1
        light[below] = 0.2

    for name in ("window", "lamp", "beacon"):
        entries[mat == M[name]] = P.INDEX["glow", name]
        light[mat == M[name]] = 1
    for hue in "ABC":
        mine = mat == M[f"crystal{hue}"]
        entries[mine] = P.INDEX["crystal", hue, 0] + (normal[mine][:, 0] < 0.15)
        light[mine] = 1
    plain = (colour.sum(-1) == 0)
    colour[plain] = TABLE[entries[plain]]

    z_near = np.minimum(depth, 400)
    edge = np.zeros(mat.shape)
    for axis in (0, 1):
        for step in (-1, 1):
            behind = np.roll(z_near, step, axis)
            edge = np.maximum(edge, np.clip((behind - z_near * 1.07 - 0.22) / 0.4, 0, 1))
    edge[0], edge[-1], edge[:, 0], edge[:, -1] = 0, 0, 0, 0
    edge[miss | (mat == M["cloud"]) | (mat == M["water"])] = 0
    light = light * (1 - edge * np.clip(1.05 - depth / 60, 0.15, 0.72))
    return entries, colour, light


def encode(entries, colour, light, faintest=0.1):
    """The best single material for each block, then the ink that brings every pixel nearest its colour. Leaves out ink fainter than `faintest`."""
    target = INK + (colour - INK) * light[..., None]
    high, wide = entries.shape
    down, across = high // BLOCK, wide // BLOCK
    cut = lambda a: a.reshape(down, BLOCK, across, BLOCK, -1).swapaxes(1, 2).reshape(down * across, BLOCK * BLOCK, -1)
    options, wanted = cut(entries)[..., 0], cut(target)
    span = TABLE[options] - INK
    a = 1 - np.einsum("bpc,bkc->bkp", wanted - INK, span) / np.maximum((span ** 2).sum(-1), 1)[..., None]
    a = np.clip(a, 0, 1)
    made = INK + span[:, :, None] * (1 - a[..., None])
    error = ((made - wanted[:, None]) ** 2).sum((-1, -2))
    best = error.argmin(1)
    rows = np.arange(down * across)
    base = options[rows, best].reshape(down, across).astype(np.uint8)
    ink = a[rows, best].reshape(down, across, BLOCK, BLOCK).swapaxes(1, 2).reshape(high, wide)
    ink = np.where(ink < faintest, 0, np.rint(ink * 9) / 9)
    return base, np.floor(ink * 3 + threshold(entries.shape) * 0.999).astype(np.uint8).clip(0, 3)


def project(frame, points):
    """Picture coordinates and distance of world points."""
    q = np.asarray(points, float) - frame["pos"]
    h, p, r = (np.radians(frame[k]) for k in ("heading", "pitch", "roll"))
    x, f = q[..., 0] * np.cos(h) - q[..., 1] * np.sin(h), q[..., 0] * np.sin(h) + q[..., 1] * np.cos(h)
    ahead, y = f * np.cos(p) + q[..., 2] * np.sin(p), -f * np.sin(p) + q[..., 2] * np.cos(p)
    u, v = x * np.cos(r) - y * np.sin(r), x * np.sin(r) + y * np.cos(r)
    safe = np.where(ahead > 0.1, ahead, np.inf)
    return np.stack([VIEW / 2 + W.FOCAL * u / safe, VIEW / 2 - W.FOCAL * v / safe], -1), ahead


def follower(i):
    """The keyframe that comes after i when walking on, or when turning right at a junction."""
    for node in LEVEL["nodes"].values():
        if node["first"] <= i < node["first"] + W.YAWS:
            return node["first"] + (i - node["first"] + 1) % W.YAWS
    edge = next(e for e in LEVEL["edges"] if e["first"] <= i < e["first"] + e["count"])
    if i + 1 < edge["first"] + edge["count"]:
        return i + 1
    return LEVEL["nodes"][edge["b"]]["first"] + round(edge["arrive"] / W.YAW_STEP) % W.YAWS


def motion(i, pos, mat):
    """The zoom and shift that carry picture i nearest to its follower."""
    here, there = LEVEL["frames"][i], LEVEL["frames"][follower(i)]
    at = np.stack(np.meshgrid(np.arange(4, VIEW, 8), np.arange(4, VIEW, 8)), -1).reshape(-1, 2)
    points = pos[at[:, 1], at[:, 0]]
    far = mat[at[:, 1], at[:, 0]] == 0
    points[far] = here["pos"] + rays(here)[at[far][:, 1], at[far][:, 0]] * 400
    a = at + 0.5 - VIEW / 2
    b, ahead = project(there, points)
    b = b - VIEW / 2
    keep = (ahead > 1) & (np.abs(b).max(1) < VIEW) & (np.hypot(*a.T) < 118)
    a, b = a[keep], b[keep]
    weight = np.ones(len(a))
    for _ in range(12):
        ma, mb = (np.average(q, axis=0, weights=weight) for q in (a, b))
        zoom = (weight[:, None] * (a - ma) * (b - mb)).sum() / (weight[:, None] * (a - ma) ** 2).sum()
        shift = mb - zoom * ma
        weight = 1 / np.maximum(np.linalg.norm(b - zoom * a - shift, axis=1), 0.7)
    return zoom, *shift


def place_stars():
    """Walks have a star at each third, the middle one high enough to need a jump. Flights have a trail that weaves across the lane."""
    out = []
    for n, e in enumerate(LEVEL["edges"]):
        back = next((k for k, o in enumerate(LEVEL["edges"]) if (o["a"], o["b"]) == (e["b"], e["a"]) and not e["fly"]), None)
        if back is not None and back < n:
            continue
        stops = np.arange(16, e["count"] - 6, 11) if e["fly"] else np.rint(e["count"] * np.array([0.28, 0.52, 0.76])).astype(int)
        for k, j in enumerate(stops):
            frame = LEVEL["frames"][e["first"] + int(j)]
            side = round(math.sin(k * 1.9 + n), 2) if e["fly"] else 0.0
            h = np.radians(frame["heading"])
            high = 0.35 if e["fly"] else 1.25 if k == 1 else 0.35
            spot = np.array(frame["player"]) + [side * LANE * math.cos(h), -side * LANE * math.sin(h), high]
            out.append(dict(spot=spot.tolist(), side=side, high=not e["fly"] and k == 1, edge=n, at=int(j), back=back))
    return out


LANE = 1.3
STAR_SIZE = 0.9
SPOTS = place_stars()


def stars_in(frame, depth):
    """The stars not hidden behind anything: number, centre and height in the picture."""
    spots = np.array([s["spot"] for s in SPOTS]) + [0, 0, STAR_SIZE / 2]
    at, ahead = project(frame, spots)
    out = []
    for k in np.argsort(-ahead):
        x, y = at[k]
        if not (2.4 < ahead[k] < 32 and abs(x - VIEW / 2) < 118 and abs(y - VIEW / 2) < 118):
            continue
        if depth[int(y), int(x)] > np.linalg.norm(spots[k] - frame["pos"]) - 0.4:
            out.append((int(k), round(x), round(y), round(W.FOCAL * STAR_SIZE / ahead[k])))
    return out


def layers(i):
    frame = LEVEL["frames"][i]
    pos, normal, mat, direct, ao = read(OUT / "raw" / f"{i:04d}.exr")
    base, ink = encode(*classify(frame, rays(frame), pos, normal, mat, direct, ao))
    depth = np.where(mat == 0, 1e4, np.linalg.norm(pos - frame["pos"], axis=-1))
    foot, ahead = project(frame, frame["player"])
    return base, ink, dict(motion=motion(i, pos, mat), foot=(*foot, W.FOCAL / ahead), stars=stars_in(frame, depth))


def show(base, ink, t=REFERENCE_HOUR, phase=0.0):
    colours = P.table(t, phase)[np.kron(base, np.ones((BLOCK, BLOCK), np.uint8))]
    a = ink[..., None] / 3
    return np.clip(colours * (1 - a) + P.ink_colour(t) * a, 0, 255).astype(np.uint8)


if __name__ == "__main__":
    count = len(LEVEL["frames"])
    with ProcessPoolExecutor(30) as pool:
        done = list(pool.map(layers, range(count), chunksize=8))
    np.savez_compressed(OUT / "layers.npz", base=np.stack([d[0] for d in done]), ink=np.stack([d[1] for d in done]))
    (OUT / "motion.json").write_text(json.dumps([d[2] for d in done]))
    (OUT / "stars.json").write_text(json.dumps(SPOTS))
    print(count, "frames,", len(SPOTS), "stars,", len(P.ENTRIES), "materials")
