# /// script
# dependencies = ["numpy", "scipy", "scikit-image", "openexr", "pillow"]
# ///
"""Walks the tour the way the watch does, from the panorama of the nearest spot, and measures how far things are from their true place.

uv run demos/tilewind-town/art/rehearse.py flat|bent [VIDEO]      `flat` only zooms and slides the panorama, `bent` uses the mesh
"""
import json
import math
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

import plan as T

import panorama as N

VIEW = 240
HORIZON = 94
WIDE = VIEW + 2 * 48


def tour():
    """Places every 10 cm or so along the tour's route."""
    out = []
    for (ax, ay), (bx, by) in zip(T.ROUTE[:-1], T.ROUTE[1:]):
        n = max(round(math.hypot(bx - ax, by - ay) / 0.1), 1)
        out += [(ax + (bx - ax) * k / n, ay + (by - ay) * k / n) for k in range(n)]
    return out


def bend(near, off, heading, bent):
    """Corners of the mesh on the screen, for a camera `off` metres from the spot, and the panorama column of each."""
    first = math.floor((heading * T.FOCAL - WIDE / 2) / T.WARP_WIDE)
    columns = np.arange(first, first + WIDE // T.WARP_WIDE + 2)
    a = columns * T.WARP_WIDE / T.FOCAL
    ahead, aside = off[0] * np.sin(a) + off[1] * np.cos(a), off[0] * np.cos(a) - off[1] * np.sin(a)
    q = near[:, columns % near.shape[1]]
    if not bent:
        q = np.full_like(q, np.median(q[1:3]))
        ahead = np.full_like(ahead, off @ [math.sin(heading), math.cos(heading)])
        aside = aside * 0
    grow = 1 / np.maximum(1 - ahead * q, 0.3)
    x = VIEW / 2 + (a - heading) * T.FOCAL - T.FOCAL * aside * q * grow if bent else VIEW / 2 + (a - heading) * T.FOCAL * grow
    y = HORIZON + (np.array(T.WARP_ROWS)[:, None] - T.ABOVE) * grow
    # The first and last rows always reach the edge of the screen.
    y[0], y[-1] = np.minimum(y[0], 0), np.maximum(y[-1], VIEW)
    return columns, np.broadcast_to(x, y.shape), y


def draw(sources, columns, x, y):
    """Each cell as a parallelogram, which is all a watch can draw."""
    outs = [np.full((VIEW, VIEW, *s.shape[2:]), np.nan) for s in sources]
    for j in range(len(T.WARP_ROWS) - 1):
        tall = T.WARP_ROWS[j + 1] - T.WARP_ROWS[j]
        for i in range(len(columns) - 1):
            o = np.array([x[j, i], y[j, i]])
            u = (np.array([x[j, i + 1], y[j, i + 1]]) - o) / T.WARP_WIDE
            v = (np.array([x[j + 1, i], y[j + 1, i]]) - o) / tall
            corners = np.array([o, o + u * T.WARP_WIDE, o + v * tall, o + u * T.WARP_WIDE + v * tall])
            x0, y0 = np.maximum(np.floor(corners.min(0)), 0).astype(int)
            x1, y1 = np.minimum(np.ceil(corners.max(0)) + 1, VIEW).astype(int)
            if x0 >= x1 or y0 >= y1:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5 - o[0], np.arange(y0, y1) + 0.5 - o[1])
            det = u[0] * v[1] - u[1] * v[0]
            s, t = (gx * v[1] - gy * v[0]) / det, (gy * u[0] - gx * u[1]) / det
            slack = 0.75
            hit = (s >= -slack) & (s < T.WARP_WIDE + slack) & (t >= -slack) & (t < tall + slack)
            sx = (np.clip(s[hit], 0, T.WARP_WIDE - 1e-3) + columns[i] * T.WARP_WIDE).astype(int) % T.AROUND
            sy = (np.clip(t[hit], 0, tall - 1e-3) + T.WARP_ROWS[j]).astype(int)
            for out, source in zip(outs, sources):
                out[y0:y1, x0:x1][hit] = source[sy, sx]
    return outs


def load(job):
    path, eye = job
    base, ink, flat = N.layers(path, eye)
    return N.C.show(base, ink), N.read(path)[0], flat, N.nearness(flat)


MASK = np.hypot(*(np.mgrid[0:VIEW, 0:VIEW] - VIEW / 2 + 0.5)) < 117


def step(job):
    at, heading, spot, eye, (picture, pos, flat, near), bent, stage = job
    off = at - eye[:2]
    columns, x, y = bend(near, off, heading, bent)
    out, where, far = draw([picture, pos, flat[..., None]], columns, x, y)
    holes = np.isnan(out[..., 0]) & MASK
    rel = where - [*at, eye[2]]
    way = np.arctan2(rel[..., 0], rel[..., 1]) - heading
    way = (way + math.pi) % (2 * math.pi) - math.pi
    away = np.hypot(rel[..., 0], rel[..., 1])
    ty, tx = np.mgrid[0:VIEW, 0:VIEW] + 0.5
    ex = VIEW / 2 + way * T.FOCAL - tx
    ey = HORIZON - rel[..., 2] / np.maximum(away, 0.5) * T.FOCAL - ty
    known = MASK & ~holes & (far[..., 0] < T.SIGHT)
    error = np.where(known[..., None], np.stack([ex, ey], -1), np.nan)
    return np.nan_to_num(out).astype(np.uint8), error, holes.sum() / MASK.sum()


if __name__ == "__main__":
    N.use_town()
    bent = sys.argv[1] == "bent"
    town = json.loads((T.OUT / "town.json").read_text())
    z = town["z"] + T.EYE
    spots = np.array([(s["x"], s["y"]) for s in town["spots"]])
    walk = np.array(tour()) + T.CENTRE
    way = np.unwrap(np.arctan2(np.gradient(walk[:, 0]), np.gradient(walk[:, 1])))
    way = np.convolve(np.pad(way, 6, mode="edge"), np.ones(13) / 13, "valid")
    with ProcessPoolExecutor(24) as pool:
        eyes = [(*s, z) for s in spots]
        who = [int(np.argmin(np.hypot(*(spots - at).T))) for at in walk]
        used = sorted(set(who))
        loaded = dict(zip(used, pool.map(load, [(T.OUT / "raw" / f"{k:04d}.exr", eyes[k]) for k in used])))
        done = list(pool.map(step, [(at, h, k, np.array(eyes[k]), loaded[k], bent, 0) for at, h, k in zip(walk, way, who)], chunksize=8))
    size = np.concatenate([np.linalg.norm(e, axis=-1).ravel()[~np.isnan(e[..., 0]).ravel()] for _, e, _ in done])
    jumps = [np.linalg.norm(b[1] - a[1], axis=-1) for a, b, p, q in zip(done[:-1], done[1:], who[:-1], who[1:]) if p != q]
    jump = np.concatenate([j[~np.isnan(j)] for j in jumps])
    print(f"{sys.argv[1]}: off by {size.mean():.2f} px, p95 {np.percentile(size, 95):.1f}   at {len(jumps)} switches things jump {jump.mean():.2f} px, median {np.median(jump):.2f}, p95 {np.percentile(jump, 95):.1f}   holes {np.mean([h for *_, h in done]):.4f}")
    if len(sys.argv) > 2:
        cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{VIEW}x{VIEW}", "-r", "30", "-i", "-", "-vf", "scale=480:480:flags=neighbor", "-pix_fmt", "yuv420p", "-crf", "16", sys.argv[2]]
        subprocess.run(cmd, input=np.where(MASK[..., None], np.stack([d[0] for d in done]), 0).astype(np.uint8).tobytes(), check=True)
