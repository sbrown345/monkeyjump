# /// script
# dependencies = ["numpy", "scipy", "numba", "pillow"]
# ///
"""Cuts the valley up for the watch: photographs, heights, and which squares of mountain can be seen from where. Run land.py first.

uv run demos/skylark/art/bake.py [pictures|lists|sprites]
"""
import io
import json
import math
import sys
from pathlib import Path

import numpy as np
from numba import njit, prange
from PIL import Image
from scipy import ndimage as nd
from scipy import sparse
from scipy.sparse.linalg import lsqr

sys.path.insert(0, str(Path(__file__).resolve().parent))
from land import BRIDGE, RUNWAY, VILLAGE

HERE = Path(__file__).resolve().parents[1]
OUT = HERE.parents[1] / "out" / "skylark"
KIT = HERE / "resources" / "kit"
WORLD = 4096
# Metres: between heights, a mountain square's side when it is far and when it is near, and a place's side in the lists of what is in sight.
GRID, FAR, NEAR, PLACE = 32, 256, 128, 128
FAR_PX = 64
STEP = 3.0
TWIST = 0.6
# Squares nearer than this aren't painted on the far picture, not even under the nearby ones.
UNDER = 330.0
SPLIT, FLAT_SPLIT, NEAR_END = 660.0, 380.0, 400.0
# Headings the lists tell apart, and the tangent of half the view.
SECTORS, SPREAD = 16, 0.73
# Radians to each side that the picture of the far land covers.
FAR_HALF = 1.26
# As in Scene.mc: from here on the floor is part of the far picture.
FARTHEST_LIVE = 640.0
BANDS = [0, 45, 110, 220, 380, 600, 1100]
# Squares that show fewer pixels than this, far and near, are left out.
FEWEST = (8.0, 500.0)
FOCAL = 330.0
# Name and how many photograph pixels to a side of its pixels.
TILES = [("fine", 1), ("middle", 2)]
# As in things.py: pixels wide and high, and decimetres wide.
KINDS = [("house", 48, 40, 180), ("barn", 48, 40, 220), ("church", 52, 74, 250), ("hangar", 64, 40, 340), ("firs", 48, 48, 160), ("oaks", 48, 44, 170), ("balloon", 56, 76, 180)]
HOUSE, BARN, CHURCH, HANGAR, FIRS, OAKS, BALLOON = range(7)
BALLOONS = [(2030, 1190, 105, "FFB46E"), (2840, 2960, 170, "9AD4FF"), (1430, 3120, 330, "FF9AA8")]
WARM, WARM_WIDE = [(1930, 1240), (760, 1640)], 170
# Metres from a place within which things are listed, and how many at most.
THINGS_REACH, MOST_THINGS = 330, 18
# As in plane.py.
BANKS, TOPS, LOOK_WIDE, LOOK_HIGH = range(-66, 67, 6), range(-5, 31, 5), 184, 120


def put(path, data):
    """Leaves a file that wouldn't change alone, as the compiler packs every newer one again."""
    if not path.exists() or path.read_bytes() != data:
        path.write_bytes(data)


def save(a, name):
    """Saves a picture whose first row is north, with noise where the watch's 16 bits would show bands."""
    noisy = a + np.random.default_rng(len(name)).uniform(-0.5, 0.5, a.shape) * np.array([6.0, 3.0, 6.0])
    KIT.mkdir(parents=True, exist_ok=True)
    data = io.BytesIO()
    Image.fromarray(np.clip(noisy, 0, 255).round().astype(np.uint8)).save(data, "png")
    put(KIT / f"{name}.png", data.getvalue())


def shrink(a, k):
    return a.reshape(a.shape[0] // k, k, a.shape[1] // k, k, -1).mean((1, 3))


def fit(h, side):
    """Heights at a coarse grid's corners whose flat squares lie closest to the land."""
    n = WORLD // side + 1
    fine = nd.zoom(h, 0.25, order=1)
    at = (np.arange(fine.shape[0]) + 0.5) * WORLD / fine.shape[0] / side
    i = np.minimum(at.astype(int), n - 2)
    u = at - i
    jj, ii = np.meshgrid(i, i, indexing="ij")
    vv, uu = np.meshgrid(u, u, indexing="ij")
    row = np.arange(fine.size)
    parts = [(jj, ii, (1 - vv) * (1 - uu)), (jj, ii + 1, (1 - vv) * uu), (jj + 1, ii, vv * (1 - uu)), (jj + 1, ii + 1, vv * uu)]
    a = sparse.csr_matrix((np.concatenate([w.ravel() for *_, w in parts]), (np.tile(row, 4), np.concatenate([(j * n + i).ravel() for j, i, _ in parts]))), shape=(fine.size, n * n))
    # A twisted square can't be laid flat without gaps, so twists cost.
    j, i = (k.ravel() for k in np.mgrid[0:n - 1, 0:n - 1])
    cells = np.arange(len(i))
    twist = sparse.csr_matrix((np.repeat([1.0, 1.0, -1.0, -1.0], len(i)), (np.tile(cells, 4), np.concatenate([j * n + i, (j + 1) * n + i + 1, j * n + i + 1, (j + 1) * n + i]))), shape=(len(i), n * n))
    # Where the land comes down to the floor, squares must too, or their feet would hang in the air.
    free = (nd.minimum_filter(nd.gaussian_filter(h, 3), 25)[tuple(np.meshgrid(*[np.minimum(np.arange(n) * side // 2, 2047)] * 2, indexing="ij"))] > 4).ravel()
    system = sparse.vstack([a, 0.5 * sparse.identity(n * n), side / 8 * TWIST * twist]).tocsc()[:, np.flatnonzero(free)]
    got = np.zeros(n * n)
    got[free] = lsqr(system, np.concatenate([fine.ravel(), 0.5 * sample(h, side).ravel(), np.zeros(len(i))]))[0]
    return np.maximum(got, 0).reshape(n, n)


def sample(h, side):
    at = np.arange(WORLD // side + 1) * side / 2.0 - 0.5
    return nd.map_coordinates(h, np.meshgrid(at, at, indexing="ij"), order=1, mode="nearest")


@njit(parallel=True, cache=True)
def sight(h, eyes, flat, split, flat_split, under, near_end, far_side, near_side, focal, turns, bearings, reach):
    """For each eye, how many pixels of each square show, looking all round: far squares first, then near ones."""
    n, cell = h.shape[0], 4096 / (h.shape[0] - 1)
    f, m = 4096 // far_side, 4096 // near_side
    out = np.zeros((len(eyes), f * f + m * m), np.float32)
    for e in prange(len(eyes)):
        ex, ey, eh, px, py = eyes[e]
        for b in range(bearings):
            a = 2 * math.pi * b / bearings
            s, c = math.sin(a), math.cos(a)
            best, far = -1.2, 24.0
            while far < reach:
                x, y = ex + s * far, ey + c * far
                if x < 0 or y < 0 or x >= 4095.9 or y >= 4095.9:
                    break
                u, v = x / cell, y / cell
                i, j = int(u), int(v)
                u, v = u - i, v - j
                g = (h[j, i] * (1 - u) + h[j, i + 1] * u) * (1 - v) + (h[j + 1, i] * (1 - u) + h[j + 1, i + 1] * u) * v
                slope = (g - eh) / far
                if slope > best:
                    seen = (min(slope, 1.2) - best) * focal * focal * 2 * math.pi / bearings
                    best = slope
                    i, j = int(x) // far_side, int(y) // far_side
                    away = math.hypot((i + 0.5) * far_side - px, (j + 0.5) * far_side - py)
                    if away >= (flat_split if flat[j * f + i] else under):
                        out[e, j * f + i] += seen
                    if away < split and far > near_end:
                        out[e, f * f + int(y) // near_side * m + int(x) // near_side] += seen
                far += 6 + far * 0.004
    return out


def lists(h, hills, larger):
    """For each place and band of height, the squares in sight, far to near. In a grid, squares farther off by steps are never in front."""
    grid = nd.zoom(h, 0.25, order=1)
    n = WORLD // PLACE
    f, m = WORLD // FAR, WORLD // NEAR
    eyes, owner = [], []
    ground = lambda x, y: h[min(2047, int(y / 2)), min(2047, int(x / 2))]
    for j in range(n):
        for i in range(n):
            for b, (low, high) in enumerate(zip(BANDS, BANDS[1:])):
                for u, v in ((0.5, 0.5), (0.05, 0.05), (0.95, 0.05), (0.05, 0.95), (0.95, 0.95)):
                    x, y = (i + u) * PLACE, (j + v) * PLACE
                    for eh in (low, (low + high) / 2, high):
                        if eh >= ground(x, y) + 3 or (b == 0 and eh == high):
                            eyes.append((x, y, max(eh, ground(x, y) + 5), (i + 0.5) * PLACE, (j + 0.5) * PLACE))
                            owner.append((j * n + i) * (len(BANDS) - 1) + b)
    eyes, owner = np.array(eyes, np.float64), np.array(owner)
    print(len(eyes), "eyes")
    most = np.zeros((n * n * (len(BANDS) - 1), f * f + m * m), np.float32)
    for k in range(0, len(eyes), 8000):
        got = sight(grid, eyes[k:k + 8000], ~hills[:f * f], SPLIT, FLAT_SPLIT, UNDER, NEAR_END, FAR, NEAR, FOCAL, 0, 640, 5200.0)
        np.maximum.at(most, owner[k:k + 8000], got)
    least = np.where(np.arange(f * f + m * m) < f * f, *FEWEST)
    out, many, many_far = [], [], []
    for place in range(n * n):
        pi, pj = place % n, place // n
        bands = []
        for b in range(len(BANDS) - 1):
            seen = np.flatnonzero((most[place * (len(BANDS) - 1) + b] > least) & (hills | (np.arange(len(hills)) < f * f)))
            order, showing = ([], []), np.zeros(SECTORS, int)
            for k in seen:
                far = k < f * f
                side, across, at = (FAR, f, k) if far else (NEAR, m, k - f * f)
                i, j = at % across, at // across
                dx, dy = (i + 0.5) * side - (pi + 0.5) * PLACE, (j + 0.5) * side - (pj + 0.5) * PLACE
                away = math.hypot(dx, dy)
                wide = (FAR_HALF if far else math.atan(SPREAD)) + math.asin(min(1, (side * 0.71 + PLACE * 0.71) / away)) + math.pi / SECTORS
                off = (np.arange(SECTORS) * 2 * math.pi / SECTORS - math.atan2(dx, dy) + math.pi) % (2 * math.pi) - math.pi
                inside = np.abs(off) < wide
                showing += inside & (not far)
                mask = int((inside << np.arange(SECTORS)).sum())
                order[0 if far else 1].append((abs(i - pi * PLACE // side) + abs(j - pj * PLACE // side), int(k) | mask << 11 | int(larger[k]) << 27))
            bands.append([[k for *_, k in sorted(part, reverse=True)] for part in order])
            many_far.append(len(order[0]))
            many += showing[showing > 0].tolist()
        out.append(bands)
    print("squares in a list and heading: p50", np.percentile(many, 50), "p95", np.percentile(many, 95), "most", max(many), "and far ones all round: p50", np.percentile(many_far, 50), "p95", np.percentile(many_far, 95))
    return out


def things(land):
    """For each place, what stands around it, far to near: where, what, how high the ground is and which way it faces."""
    h, crown = land["h"], land["crown"]
    rng = np.random.default_rng(8)
    ground = lambda x, y: float(nd.map_coordinates(h, [[y / 2 - 0.5], [x / 2 - 0.5]], order=1)[0])
    all_ = []
    houses = [tuple(map(float, p)) for p in land["houses"]]
    church = min(houses[:-2], key=lambda p: math.hypot(p[0] - 1815, p[1] - 1395))
    for k, (x, y, way) in enumerate(houses):
        kind = HANGAR if k >= len(houses) - 2 else CHURCH if (x, y, way) == church else BARN if math.hypot(x - VILLAGE[0], y - VILLAGE[1]) > 260 else HOUSE
        all_.append((x, y, kind, way))
    built = np.zeros(crown.shape, bool)
    for x, y, _ in houses:
        built[int(y / 2) - 7:int(y / 2) + 8, int(x / 2) - 7:int(x / 2) + 8] = True
    woods = nd.uniform_filter((crown > 3).astype(np.float32), 45)
    cells = {}
    spots = np.argwhere((crown > 4) & ~built)
    for j, i in spots[rng.permutation(len(spots))[:200000]]:
        x, y = (i + 0.5) * 2, (j + 0.5) * 2
        apart = 58 if woods[j, i] > 0.6 else 34
        a, b = int(x // 60), int(y // 60)
        if any(math.hypot(x - u, y - v) < apart for m in (-1, 0, 1) for n in (-1, 0, 1) for u, v in cells.get((a + m, b + n), ())):
            continue
        cells.setdefault((a, b), []).append((x, y))
        all_.append((x, y, FIRS if crown[j, i] > 9.2 or h[j, i] > 40 else OAKS, 0.0))
    at = np.array([p[:2] for p in all_])
    heights = [ground(x, y) for x, y in at]
    out, n = [], WORLD // PLACE
    for place in range(n * n):
        middle = (np.array([place % n, place // n]) + 0.5) * PLACE
        away = np.hypot(*(at - middle).T)
        near = np.flatnonzero(away < THINGS_REACH)
        near = near[np.argsort(away[near])][:MOST_THINGS][::-1]
        row = []
        for k in near:
            x, y, kind, way = all_[k]
            row += [round(x) | round(y) << 12 | kind << 24, round(heights[k] * 10) | (round(way / (2 * math.pi) * 256) & 255) << 13]
        out.append(row)
    print(len(all_), "things, in a place: p50", np.median([len(r) // 2 for r in out]))
    return out


def cut(path, wide, high):
    """A render made smaller, its colours kept out of the see-through part."""
    a = np.asarray(Image.open(path).convert("RGBA"), np.float32) / 255
    k = a.shape[1] // wide
    a[..., :3] *= a[..., 3:]
    a = a.reshape(high, k, wide, k, 4).mean((1, 3))
    a[..., :3] /= np.maximum(a[..., 3:], 1e-3)
    return a


def write(a, name):
    data = io.BytesIO()
    Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(data, "png")
    put(KIT / f"{name}.png", data.getvalue())


def sprites():
    """Returns for each of the plane's looks its left and top edge in the frame."""
    for name, wide, high, _ in KINDS:
        sheet = np.concatenate([cut(OUT / "things" / f"{name}_{k}.png", wide, high) for k in range(8)], 1)
        sheet[..., 3] = sheet[..., 3] > 0.45
        write(sheet, name)
    for name, wide, high, solid in (("span_lit", 88, 70, True), ("span_dark", 88, 70, True), ("gate", 96, 96, False)):
        a = cut(OUT / "things" / f"{name}.png", wide, high)
        if solid:
            a[..., 3] = a[..., 3] > 0.45
        write(a, name)
    edges = []
    for bank in BANKS:
        for top in TOPS:
            a = cut(OUT / "plane" / f"{bank}_{top}.png", LOOK_WIDE, LOOK_HIGH)
            rows, columns = np.flatnonzero(a[..., 3].max(1) > 0.02), np.flatnonzero(a[..., 3].max(0) > 0.02)
            left, up = max(0, columns[0] - 1), max(0, rows[0] - 1)
            write(a[up:rows[-1] + 2, left:columns[-1] + 2], f"plane_{len(edges)}")
            edges.append((int(left), int(up)))
    (OUT / "edges.json").write_text(json.dumps(edges))


def signed(v):
    return np.where(v >= 2 ** 31, v - 2 ** 32, v).ravel().tolist()


def rows_of(picture, side, px):
    """Pictures of a grid of squares, a row a sheet. Each has a rim of its neighbours, so that joints don't show."""
    n, rim = WORLD // side, side / 2 / (px - 2)
    blurred = [nd.gaussian_filter(picture[..., k], rim * 0.42) for k in range(3)]
    at = (np.arange(px) + 0.5 - 1) * rim
    for j in range(n):
        x = np.concatenate([at + i * side / 2 for i in range(n)]) - 0.5
        yy, xx = np.meshgrid(at + (n - 1 - j) * side / 2 - 0.5, x, indexing="ij")
        yield np.stack([nd.map_coordinates(k, [yy, xx], order=1, mode="nearest") for k in blurred], -1)


def main():
    parts = sys.argv[1:] or ["pictures", "lists", "sprites"]
    if "sprites" in parts:
        sprites()
    edges = json.loads((OUT / "edges.json").read_text())
    land = np.load(OUT / "land.npz")
    h, picture = land["h"], np.flipud(land["picture"].astype(np.float32))
    pictures = []
    draws = "pictures" in parts
    # The land in tiles that are read while flying, by how fine they are.
    for name, k in TILES:
        cut, n = shrink(picture, k), 16 // k
        for j in range(n):
            for i in range(n):
                draws and save(cut[j * 128:j * 128 + 128, i * 128:i * 128 + 128], f"{name}_{j * n + i}")
                pictures.append((f"{name}_{j * n + i}", "palette"))

    shapes, hills, larger = [], [], []
    for side in (FAR, NEAR):
        g = fit(h, side)
        n = WORLD // side
        a, b, c, d = g[:-1, :-1], g[:-1, 1:], g[1:, :-1], g[1:, 1:]
        middle, east, north = (a + b + c + d) / 4, (b + d - a - c) / 2, (c + d - a - b) / 2
        hill = np.maximum.reduce([a, b, c, d]) > 1.5
        # A Number: height in the middle, rise to the east and rise to the north, in metres.
        packed = np.round(middle).astype(np.int64) | (np.round(east).astype(np.int64) + 1024) << 10 | (np.round(north).astype(np.int64) + 1024) << 21
        shapes += signed(packed)
        hills.append(hill.ravel())
        # A twisted square laid flat misses its neighbours' corners, so it is drawn larger: 0 to 7 steps, by how far off they are.
        miss = np.abs(a + d - b - c) / 4
        larger.append(np.clip(np.ceil(miss * 2 / (np.abs(east) + np.abs(north) + side * 0.25) / 0.05 - 0.6), 0, 5).astype(int).ravel())
        print("larger", np.bincount(larger[-1]))
        if side == FAR:
            pictures += [(f"far_{j}", None) for j in range(n)]
            if draws:
                for j, sheet in enumerate(rows_of(picture, side, FAR_PX)):
                    save(sheet, f"far_{j}")
    hills = np.concatenate(hills)

    at = sample(nd.gaussian_filter(h, 4), GRID)
    q = np.pad(np.clip(np.round(at / STEP), 0, 255).astype(np.int64), ((0, 1), (0, 1)), mode="edge")
    packed = q[:-1, :-1] | q[:-1, 1:] << 8 | q[1:, :-1] << 16 | q[1:, 1:] << 24
    n = WORLD // PLACE
    hill = np.argwhere(at > 0.3) * GRID
    open_ = []
    for place in range(n * n):
        off = hill - (np.array([place // n, place % n]) + 0.5) * PLACE
        away = np.hypot(*np.maximum(np.abs(off) - PLACE / 2, 0).T)
        way = np.arctan2(off[:, 1], off[:, 0])
        # Half the view, half an eighth of a turn, and how far to the side the camera may be within its place.
        wide = math.atan(SPREAD) + math.pi / 8 + np.arcsin(np.minimum(1, PLACE * 0.71 / np.maximum(np.hypot(*off.T), 1)))
        for four in (0, 4):
            open_.append(sum(int(min(255, away[(np.abs((way - k * math.pi / 4 + math.pi) % (2 * math.pi) - math.pi) < wide) | (away < 60)].min(initial=2040) // 8)) << 8 * (k - four) for k in range(four, four + 4)))
    open_ = signed(np.array(open_, np.int64))
    # By 16 m, 32 squares a Number: a lake, or trees over most of the square.
    crown = land["crown"].reshape(256, 8, 256, 8)
    bad = ((land["lake"].reshape(256, 8, 256, 8) < 0).mean((1, 3)) > 0.5) | ((crown > 4).mean((1, 3)) > 0.5)
    wet = signed((bad.reshape(256, 8, 32) * (1 << np.arange(32, dtype=np.int64))).sum(-1))
    (HERE / "resources" / "land.json").write_text(json.dumps(dict(heights=signed(packed), shapes=shapes, open=open_, wet=wet), separators=(",", ":")))
    if "lists" in parts:
        (HERE / "resources" / "seen").mkdir(exist_ok=True)
        for k, (bands, near) in enumerate(zip(lists(h, hills, np.concatenate(larger)), things(land))):
            put(HERE / "resources" / "seen" / f"{k}.json", json.dumps(bands + [near], separators=(",", ":")).encode())
    rows = [f'    <bitmap id="{name}" filename="kit/{name}.png" dithering="none" ' + ('automaticPalette="true"/>' if how else 'automaticPalette="false"/>') for name, how in pictures]
    solid = [name for name, *_ in KINDS] + ["span_lit", "span_dark", "sky"]
    clear = ["gate", "veil"] + [f"plane_{k}" for k in range(len(edges))]
    rows += [f'    <bitmap id="{name}" filename="kit/{name}.png" dithering="none" automaticPalette="false"/>' for name in solid + clear]
    seen_rows = [f'    <jsonData id="s{k}" filename="seen/{k}.json"/>' for k in range(n * n)]
    (HERE / "resources" / "kit.xml").write_text("<resources>\n<drawables>\n" + "\n".join(rows) + '\n    <bitmap id="Icon" filename="icon.png"/>\n</drawables>\n    <jsonData id="land" filename="land.json"/>\n' + "\n".join(seen_rows) + "\n</resources>\n")
    names = lambda kind, items: ", ".join(f"Rez.{kind}.{k}" for k in items)
    (HERE / "source" / "Baked.mc").write_text(f"""// Written by art/bake.py.
import Toybox.Lang;

const WORLD = {WORLD}.0;
const FOCAL = {FOCAL};
// How far to each side the round screen reaches, for each metre ahead.
const SPREAD = {SPREAD};
const SECTORS = {SECTORS};
const PLACES = {n};
const PLACE = {PLACE}.0;
const BANDS = {BANDS[1:-1]} as Array<Number>;
const HEIGHT_STEP = {STEP};
const FAR_SIDE = {FAR}.0;
// Far squares nearer than this lie under nearby ones.
const UNDER = {FARTHEST_LIVE - FAR * 0.71};
const NEAR_SIDE = {NEAR}.0;
const FAR_ACROSS = {WORLD // FAR};
const NEAR_ACROSS = {WORLD // NEAR};
const FAR_PX = {FAR_PX};
const RUNWAY_X = {float(RUNWAY["x"])};
const RUNWAY_Y = {float(RUNWAY["y"])};
const RUNWAY_WAY = {RUNWAY["heading"]:.5f};
const RUNWAY_HALF = {RUNWAY["long"] / 2};
const BRIDGE_X = {BRIDGE["x"]}.0;
const BRIDGE_Y = {BRIDGE["y"]}.0;
const BRIDGE_EAST = {BRIDGE["east"]};
const BRIDGE_NORTH = {BRIDGE["north"]};
const BRIDGE_SPAN = {BRIDGE["long"] / 12};
// East and north of the middles of rising warm air.
const WARM = {[v + 0.0 for p in WARM for v in p]} as Array<Float>;
const WARM_WIDE = {WARM_WIDE}.0;
const BALLOONS = {[[v + 0.0 for v in b[:3]] for b in BALLOONS]} as Array<Array<Float> >;
const BALLOON_COLOURS = [{", ".join("0x" + b[3] for b in BALLOONS)}] as Array<Number>;
// By kind of thing: pixels wide and high, and decimetres wide.
const KIND_SIZES = {[list(k[1:]) for k in KINDS]} as Array<Array<Number> >;
const KIND_BALLOON = {BALLOON};
// The plane's pictures: degrees of bank and of how much of its top shows, and the frame they are cut from.
const LOOK_BANK = {BANKS[0]};
const LOOK_BANKS = {len(BANKS)};
const LOOK_BANK_STEP = {BANKS.step};
const LOOK_TOP = {TOPS[0]};
const LOOK_TOPS = {len(TOPS)};
const LOOK_TOP_STEP = {TOPS.step};
const LOOK_WIDE = {LOOK_WIDE};
const LOOK_HIGH = {LOOK_HIGH};
const LOOK_EDGES = {[x | y << 8 for x, y in edges]} as Array<Number>;

function kindIds() as Array<ResourceId> {{
    return [{names("Drawables", [k[0] for k in KINDS])}] as Array<ResourceId>;
}}

function lookIds() as Array<ResourceId> {{
    return [{names("Drawables", [f"plane_{k}" for k in range(len(edges))])}] as Array<ResourceId>;
}}

{chr(10).join(f"""function {name}Tiles() as Array<ResourceId> {{
    return [{names("Drawables", [f"{name}_{i}" for i in range((16 // k) ** 2)])}] as Array<ResourceId>;
}}
""" for name, k in TILES)}
function sheetIds() as Array<ResourceId> {{
    return [{names("Drawables", [f"far_{k}" for k in range(WORLD // FAR)])}] as Array<ResourceId>;
}}

function seenIds() as Array<ResourceId> {{
    return [{names("JsonData", [f"s{k}" for k in range(n * n)])}] as Array<ResourceId>;
}}
""")
    print("hills:", int(hills[:256].sum()), "far,", int(hills[256:].sum()), "near")


if __name__ == "__main__":
    main()
