# /// script
# dependencies = ["numpy", "scipy", "scikit-image"]
# ///
"""The level: terrain, the network of paths, and the chase camera of every keyframe.

uv run demos/tilewind/art/world.py          writes out/tilewind/world.npz and level.json
"""
import json
import math
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

OUT = Path(__file__).resolve().parents[3] / "out" / "tilewind"

EXTENT = 60.0
CELL = 0.25
YAWS = 36
YAW_STEP = 360 / YAWS
WALK_STEP = 0.4
FLY_STEP = 1.15
VIEW = 240
FOCAL = 165.0

CAMERA_BACK = 3.6
CAMERA_UP = 1.75
CAMERA_PITCH = -9.0

RIVER = [(6, 28), (5.4, 21), (1.5, 13.8), (-6, 10.6), (-16, 9), (-28, 3), (-40, -3), (-56, -8)]
STREAM = [(12, 52), (10, 45), (7.2, 39), (6, 31)]
POOL = (6, 26.5, 4.2)
PLATEAU = 8.0
PEAK = (-20.5, 36.5)

NODES = {
    "meadow": (0, -16, None),
    "village": (21, -3, None),
    "riverside": (-6, 2.5, None),
    "northbank": (-6, 18.5, None),
    "cave": (-19.5, 32.5, 2.6),
    "plateau": (-2.5, 41, None),
    "beacon": (16, 37, None),
}
# from, to, heading on leaving, heading on arriving, kind
WALKS = [
    ("meadow", "village", 80, 30, "path"),
    ("meadow", "riverside", -30, 0, "path"),
    ("village", "riverside", -50, -100, "path"),
    ("riverside", "northbank", 0, 0, "bridge"),
    ("northbank", "cave", -30, -50, "cave"),
    ("cave", "plateau", 50, 90, "cave"),
    ("plateau", "beacon", 90, 110, "path"),
]
FLIGHTS = [
    ("beacon", "meadow", 200, -50, [(12.5, 27.5, 9.0), (5.5, 21.5, 4.6), (0.5, 14.0, 4.6), (-8, 11.0, 5.2), (-19, 8.2, 4.0),
                                     (-32, 1.5, 4.2), (-44.2, -7, 3.6), (-47.6, -14, 3.2), (-48.5, -21, 5.6), (-41, -33, 10.5), (-24, -39, 12.5),
                                     (-6, -40, 12.0), (9, -34, 8.5), (10, -25, 4.6)]),
    ("meadow", "beacon", 40, -70, [(5, -11.5, 4.6), (13, -8, 8.6), (23, -4, 11.0), (31, 6, 12.6), (32, 19, 14.6),
                                    (31.2, 29, 14.0), (28.4, 33.8, 12.0), (22.6, 35.2, 9.6)]),
    ("village", "plateau", -10, 0, [(19.6, 4, 4.4), (16, 11, 5.8), (9.5, 17, 5.6), (6.2, 23, 6.8), (4.5, 28, 11.8), (0.5, 33, 13.2),
                                     (-2.3, 37, 10.6)]),
]


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def densify(points, step=0.2):
    points = np.asarray(points, float)
    out = [points[:1]]
    for a, b in zip(points[:-1], points[1:]):
        n = max(1, int(np.linalg.norm(b - a) / step))
        out.append(a + (b - a) * (np.arange(1, n + 1) / n)[:, None])
    return np.concatenate(out)


def catmull(points, per=60):
    p = np.asarray(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = np.linspace(0, 1, per, endpoint=False)[:, None]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(p[-2:-1])
    return np.concatenate(out)


RIVER_LINE = catmull(RIVER)
STREAM_LINE = catmull(STREAM)
RIVER_TREE = cKDTree(RIVER_LINE)
STREAM_TREE = cKDTree(STREAM_LINE)


def heading_vector(degrees):
    a = np.radians(degrees)
    return np.stack([np.sin(a), np.cos(a)], -1)


def resample(line, step):
    seg = np.linalg.norm(np.diff(line, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(round(s[-1] / step)))
    at = np.linspace(0, s[-1], n + 1)
    return np.stack([np.interp(at, s, line[:, k]) for k in range(line.shape[1])], -1)


def hermite(p0, p1, h0, h1):
    p0, p1 = np.array(p0, float), np.array(p1, float)
    reach = np.linalg.norm(p1 - p0) * 1.05
    t = np.linspace(0, 1, 400)[:, None]
    m0, m1 = heading_vector(h0) * reach, heading_vector(h1) * reach
    return ((2 * t ** 3 - 3 * t ** 2 + 1) * p0 + (t ** 3 - 2 * t ** 2 + t) * m0
            + (3 * t ** 2 - 2 * t ** 3) * p1 + (t ** 3 - t ** 2) * m1)


def natural_height(x, y):
    """The land before the paths are graded into it."""
    r = np.hypot(x, y * 0.96)
    angle = np.arctan2(y, x)
    coast = 47 + 2.6 * np.sin(3 * angle + 1) + 1.7 * np.sin(7 * angle) + 0.8 * np.sin(13 * angle + 2) + 6.5 * smoothstep(8, 28, y)
    h = 1.5 + 0.75 * np.sin(x * 0.23 + 1) * np.cos(y * 0.21) + 0.45 * np.sin(x * 0.41 - y * 0.27 + 2)
    for cx, cy, height, radius in ((-22, -14, 5.2, 9), (12, -27, 3.8, 8), (33, 12, 4.6, 8), (13, 7, 2.2, 5), (-24, -32, 3, 8), (36, -18, 3.6, 7)):
        h = h + height * np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (radius * radius * 0.6))
    edge = 30.5 + 1.2 * np.sin(x * 0.33 + 0.6) + 0.6 * np.sin(x * 0.9)
    cliff = smoothstep(-0.9, 0.9, y - edge)
    top = PLATEAU + 0.25 * np.sin(x * 0.4) * np.cos(y * 0.35)
    h = h * (1 - cliff) + top * cliff
    d = np.hypot(x - PEAK[0], (y - PEAK[1]) * 1.05)
    ridge = 1 + 0.10 * np.sin(5 * np.arctan2(y - PEAK[1], x - PEAK[0]) + 1) + 0.05 * np.sin(11 * np.arctan2(y - PEAK[1], x - PEAK[0]))
    h = np.maximum(h, 15.5 * (1 - smoothstep(2.5, 14.5, d * ridge)) + 0.5)
    shore = smoothstep(0, 6.5, coast - r)
    return -3.0 + (h + 3.0) * shore


def carve_water(x, y, h):
    at = np.stack([x, y], -1).reshape(-1, 2)
    d = RIVER_TREE.query(at)[0].reshape(x.shape)
    low = y < 29.8
    bed = -1.1 + 2.4 * smoothstep(1.7, 4.4, d) * 3
    h = np.where(low, np.minimum(h, np.where(d < 4.4, bed, 99)), h)
    pool = np.hypot(x - POOL[0], y - POOL[1])
    h = np.where(low, np.minimum(h, -1.4 + 9 * smoothstep(POOL[2] - 0.9, POOL[2] + 1.4, pool)), h)
    s = STREAM_TREE.query(at)[0].reshape(x.shape)
    return np.where(~low & (s < 1.7), np.minimum(h, PLATEAU - 0.75 + 1.2 * smoothstep(0.7, 1.7, s)), h)


def cave_air(line, chamber, buried, x, y, z):
    """Negative inside the cave. Its floor is the path's height."""
    at = np.stack([x, y, z], -1).reshape(-1, 3)
    t = np.linspace(0, 1, len(line))
    radius = 2.25 + 3.7 * np.exp(-((t - chamber) / 0.10) ** 2)
    centre = line + np.array([0, 0, 0.15])
    best = np.full(len(at), np.inf)
    floor = np.zeros(len(at))
    for i in range(0, len(line), 6):
        d = np.linalg.norm((at - centre[i]) * [1, 1, 1.0 + 0.25 * (radius[i] - 2.25) / 3.7], axis=1) - radius[i]
        closer = d < best
        best = np.where(closer, d, best)
        floor = np.where(closer, line[i, 2] + 0.12 - 0.5 * smoothstep(-6, 26, max(buried[0] - i, i - buried[1])), floor)
    rough = 0.16 * np.sin(at[:, 0] * 1.7 + 1) * np.sin(at[:, 1] * 1.9) + 0.12 * np.sin(at[:, 2] * 2.3 + at[:, 0] * 1.1)
    return np.maximum(best + rough, floor - 0.02 - at[:, 2]).reshape(x.shape)


def build():
    axis = np.arange(-EXTENT, EXTENT + CELL / 2, CELL)
    gx, gy = np.meshgrid(axis, axis)
    ground = carve_water(gx, gy, natural_height(gx, gy))

    def sample(grid, x, y):
        fx = np.clip((np.asarray(x) + EXTENT) / CELL, 0, len(axis) - 1.001)
        fy = np.clip((np.asarray(y) + EXTENT) / CELL, 0, len(axis) - 1.001)
        ix, iy = fx.astype(int), fy.astype(int)
        u, v = fx - ix, fy - iy
        return ((grid[iy, ix] * (1 - u) + grid[iy, ix + 1] * u) * (1 - v)
                + (grid[iy + 1, ix] * (1 - u) + grid[iy + 1, ix + 1] * u) * v)

    node_z = {n: (z if z is not None else float(sample(ground, x, y))) for n, (x, y, z) in NODES.items()}
    walks = []
    for a, b, h0, h1, kind in WALKS:
        line = resample(hermite(NODES[a][:2], NODES[b][:2], h0, h1), 0.1)
        t = np.linspace(0, 1, len(line))
        if kind == "path":
            z = gaussian_filter1d(sample(ground, line[:, 0], line[:, 1]), 25, mode="nearest")
            stream = STREAM_TREE.query(line)[0]
            z = np.where((line[:, 1] > 31) & (stream < 3), np.maximum(z, PLATEAU), z)
            z = gaussian_filter1d(z, 12, mode="nearest")
            ends = smoothstep(0, 0.16, t) * smoothstep(0, 0.16, 1 - t)
            z = z * ends + (node_z[a] * (t < 0.5) + node_z[b] * (t >= 0.5)) * (1 - ends)
        elif kind == "bridge":
            z = node_z[a] * (1 - t) + node_z[b] * t
            z = z + 1.15 * np.sin(np.pi * smoothstep(0.18, 0.86, t)) ** 1.0 * (smoothstep(0.14, 0.4, t) * smoothstep(0.12, 0.4, 1 - t))
        else:
            z = node_z[a] + (node_z[b] - node_z[a]) * smoothstep(0.05, 0.95, t)
        walks.append(dict(a=a, b=b, kind=kind, line=np.column_stack([line, z])))

    at = np.stack([gx, gy], -1).reshape(-1, 2)
    for walk in walks:
        line = walk["line"]
        if walk["kind"] == "bridge":
            keep = RIVER_TREE.query(line[:, :2])[0] > 3.6
            line = line[keep]
        elif walk["kind"] == "path":
            line = line[~((line[:, 1] > 31) & (STREAM_TREE.query(line[:, :2])[0] < 1.8))]
        else:
            buried = np.nonzero(sample(ground, line[:, 0], line[:, 1]) > line[:, 2] + 2.4)[0]
            line = line[: buried[0] + 4] if walk["a"] == "northbank" else line[buried[-1] - 4:]
        d, i = cKDTree(line[:, :2]).query(at)
        w = 1 - smoothstep(1.5, 4.2, d.reshape(gx.shape))
        ground = ground * (1 - w) + line[i, 2].reshape(gx.shape) * w
    for name, (x, y, z) in NODES.items():
        if name != "cave":
            w = 1 - smoothstep(3.2, 6.2, np.hypot(gx - x, gy - y))
            ground = ground * (1 - w) + node_z[name] * w
    path_lines = np.concatenate([w["line"][:, :2] for w in walks if w["kind"] != "cave"]
                                + [w["line"][: int(len(w["line"]) * 0.45), :2] if w["a"] == "northbank" else w["line"][int(len(w["line"]) * 0.7):, :2]
                                   for w in walks if w["kind"] == "cave"])
    path_distance = cKDTree(path_lines).query(at)[0].reshape(gx.shape)
    for name, (x, y, z) in NODES.items():
        path_distance = np.minimum(path_distance, np.maximum(0, np.hypot(gx - x, gy - y) - 1.1))

    tunnel = np.concatenate([walks[4]["line"], walks[5]["line"][1:]])
    chamber = len(walks[4]["line"]) / len(tunnel)
    buried = np.nonzero(sample(ground, tunnel[:, 0], tunnel[:, 1]) > tunnel[:, 2] + 2.4)[0]
    mouths = (int(buried[0]), int(buried[-1]))
    step = 0.3
    low, high = tunnel[buried[0]:buried[-1]].min(0) - 8, tunnel[buried[0]:buried[-1]].max(0) + 8
    grid = np.meshgrid(*[np.arange(a, b, step) for a, b in zip(low, high)], indexing="ij")
    air = cave_air(tunnel, chamber, mouths, *grid)
    cave_verts, cave_faces, _, _ = marching_cubes(air, 0.0, spacing=(step,) * 3)
    cave_verts += low
    under = cave_verts[:, 2] < sample(ground, cave_verts[:, 0], cave_verts[:, 1]) + 0.05
    cave_faces = cave_faces[under[cave_faces].all(1)]
    cut = cave_air(tunnel, chamber, mouths, gx, gy, ground) < -0.1
    ahead = cKDTree(tunnel[:, :2]).query(at)[1].reshape(gx.shape)
    cut &= (ahead > mouths[0] - 30) & (ahead < mouths[1] + 30)

    frames, edges = [], []

    def camera(p, heading, pitch=0.0, roll=0.0, back=CAMERA_BACK, up=CAMERA_UP, inside=False):
        d = heading_vector(heading)
        c = np.array([p[0] - d[0] * back, p[1] - d[1] * back, p[2] + up - math.sin(math.radians(pitch)) * back * 0.9])
        if not inside:
            c[2] = max(c[2], float(sample(ground, c[0], c[1])) + 1.0)
        return dict(pos=c.round(4).tolist(), heading=round(float(heading), 3), pitch=round(CAMERA_PITCH + pitch, 3), roll=round(roll, 3),
                    player=[round(float(v), 4) for v in p])

    node_frames = {}
    for name, (x, y, _) in NODES.items():
        node_frames[name] = len(frames)
        for k in range(YAWS):
            frames.append(camera((x, y, node_z[name]), k * YAW_STEP, inside=name == "cave") | {"group": name})

    def headings_of(points):
        return np.degrees(np.unwrap(np.arctan2(np.gradient(points[:, 0]), np.gradient(points[:, 1]))))

    for walk, (a, b, h0, h1, kind) in zip(walks, WALKS):
        line = resample(walk["line"], WALK_STEP)
        for forward in (True, False):
            points = line if forward else line[::-1]
            leave, arrive = (h0, h1) if forward else (h1 + 180, h0 + 180)
            heads = headings_of(points)
            t = np.linspace(0, 1, len(points))
            leave += 360 * round((heads[0] - leave) / 360)
            arrive += 360 * round((heads[-1] - arrive) / 360)
            heads = heads + (leave - heads[0]) * (1 - smoothstep(0, 0.2, t)) + (arrive - heads[-1]) * smoothstep(0.8, 1, t)
            start = len(frames)
            for p, h in list(zip(points, heads))[1:-1]:
                frames.append(camera(p, h, inside=kind == "cave") | {"group": f"{a}-{b}"})
            edges.append(dict(a=a if forward else b, b=b if forward else a, leave=round(leave) % 360, arrive=round(arrive) % 360,
                              first=start, count=len(points) - 2, fly=False))

    for a, b, h0, h1, via in FLIGHTS:
        p0, p1 = np.array([*NODES[a][:2], node_z[a]]), np.array([*NODES[b][:2], node_z[b]])
        d0, d1 = heading_vector(h0), heading_vector(h1)
        out0 = p0 + np.array([*(d0 * 2.2), 1.1])
        in1 = p1 - np.array([*(d1 * 3.0), -1.6])
        line = catmull([p0, out0, *via, in1, p1])
        fine = resample(line, 0.05)
        s = np.arange(len(fine)) * 0.05
        length = s[-1]
        at_s = [0.0]
        while at_s[-1] < length:
            here = at_s[-1]
            at_s.append(here + 0.32 + (FLY_STEP - 0.32) * float(smoothstep(0, 9, min(here, length - here))))
        at_s = np.array(at_s) * (length / at_s[-1])
        points = np.stack([np.interp(at_s, s, gaussian_filter1d(fine[:, k], 14, mode="nearest")) for k in range(3)], -1)
        points[0], points[-1] = p0, p1
        heads = gaussian_filter1d(headings_of(points), 1.6, mode="nearest")
        t = np.arange(len(points)) / (len(points) - 1)
        leave = h0 + 360 * round((heads[0] - h0) / 360)
        arrive = h1 + 360 * round((heads[-1] - h1) / 360)
        heads = heads + (leave - heads[0]) * (1 - smoothstep(0, 0.06, t)) + (arrive - heads[-1]) * smoothstep(0.94, 1, t)
        run = np.hypot(np.gradient(points[:, 0]), np.gradient(points[:, 1])) + 1e-6
        ends = smoothstep(0, 0.05, t) * smoothstep(0, 0.05, 1 - t)
        pitch = np.degrees(np.arctan2(gaussian_filter1d(np.gradient(points[:, 2]), 1.5), run)).clip(-32, 32) * 0.62 * ends
        spacing = np.gradient(at_s)
        roll = np.clip(gaussian_filter1d(np.gradient(heads) / spacing, 1.5) * 2.6, -26, 26) * ends
        start = len(frames)
        for p, h, q, r in list(zip(points, heads, pitch, roll))[1:-1]:
            frames.append(camera(p, h, pitch=float(q), roll=float(r)) | {"group": f"{a}>{b}"})
        edges.append(dict(a=a, b=b, leave=h0 % 360, arrive=h1 % 360, first=start, count=len(points) - 2, fly=True))

    np.savez_compressed(OUT / "world.npz", axis=axis, ground=ground, path=path_distance, cut=cut, cave_verts=cave_verts, cave_faces=cave_faces,
                        tunnel=tunnel, buried=np.array(mouths),
                        **{f"walk{i}": w["line"] for i, w in enumerate(walks)})
    level = dict(view=VIEW, focal=FOCAL, yaws=YAWS, nodes={n: dict(x=x, y=y, z=node_z[n], first=node_frames[n]) for n, (x, y, _) in NODES.items()},
                 edges=edges, frames=frames, walks=[w["kind"] for w in walks])
    (OUT / "level.json").write_text(json.dumps(level))
    return level, ground, axis


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    level, ground, axis = build()
    print(len(level["frames"]), "keyframes")
    for e in level["edges"]:
        print(f'{e["a"]:>10} -> {e["b"]:<10} leave {e["leave"]:>3} arrive {e["arrive"]:>3} {e["count"]:>4} {"fly" if e["fly"] else ""}')
