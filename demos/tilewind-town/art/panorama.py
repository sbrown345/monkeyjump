# /// script
# dependencies = ["numpy", "scipy", "scikit-image", "openexr"]
# ///
"""Turns the panorama from every spot into a colour layer, an ink layer and the depths that bend it as the camera moves off the spot.

uv run demos/tilewind-town/art/panorama.py          writes out/tilewind-town/layers.npz
"""
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy.ndimage import distance_transform_edt
from scipy.sparse import csr_matrix, identity
from scipy.sparse.linalg import spsolve

import plan as T

sys.path.append(str(Path(__file__).resolve().parents[2] / "tilewind" / "art"))
import codec as C
import palette as P

SKY_FAR = 400.0
SLAB = 2.0
# Farther off than this the paving loses its joints, and then its pattern. A shared library can't hold detail that small.
JOINTS_TO, PATTERN_TO = 9.0, 17.0


def use_town():
    """Points Tilewind's codec at the valley with the square in it."""
    world = np.load(T.OUT / "world.npz")
    C.DATA["ground"], C.DATA["path"] = world["ground"], world["path"]
    C.SHORE = distance_transform_edt(world["ground"] < 0.0) * C.W.CELL
    C.LIGHTS = json.loads((T.OUT / "lights.json").read_text())


def looks():
    """Where each pixel looks. Column 0 is north, and columns run clockwise."""
    a = (np.arange(T.AROUND) + 0.5) / T.FOCAL
    up = (T.ABOVE - np.arange(T.TALL) - 0.5) / T.FOCAL
    d = np.stack([np.broadcast_to(np.sin(a), (T.TALL, T.AROUND)), np.broadcast_to(np.cos(a), (T.TALL, T.AROUND)), np.broadcast_to(up[:, None], (T.TALL, T.AROUND))], -1)
    return d / np.linalg.norm(d, axis=-1, keepdims=True)


def read(path):
    """Blender's panorama starts in the south."""
    return [np.roll(a, -T.AROUND // 2, axis=1) for a in C.read(path)]


def pave(eye, pos, mat, entries, colour, light):
    x, y = pos[..., 0] - T.CENTRE[0], pos[..., 1] - T.CENTRE[1]
    ground = mat == C.M["terrain"]
    inside = np.full(mat.shape, -np.inf)
    for w, s, e, n in T.PAVING:
        inside = np.maximum(inside, np.minimum(np.minimum(x - w, e - x), np.minimum(y - s, n - y)))
    paved = ground & (inside > 0.12 * C.noise(x * 2, y * 2))
    r = np.hypot(x, y)
    turn = np.arctan2(y, x) / (2 * np.pi) * 16
    round_ = r < 4.5
    odd = np.where(round_, np.floor(turn) + np.floor(r / SLAB), np.floor(x / SLAB) + np.floor(y / SLAB)).astype(int) % 2 == 1
    rim = lambda v, size: np.minimum(v % 1, 1 - v % 1) * size
    joint = np.where(round_, np.minimum(rim(r / SLAB, SLAB), rim(turn, 2 * np.pi * r / 16)), np.minimum(rim(x / SLAB, SLAB), rim(y / SLAB, SLAB)))
    off = np.hypot(pos[..., 0] - eye[0], pos[..., 1] - eye[1])
    odd &= off < PATTERN_TO
    for mine, name in ((paved & odd, "stone"), (paved & ~odd, "path")):
        k = P.INDEX["lit", name, 0]
        plain = mine & ~np.isin(entries, [P.INDEX["lamp", n, level] for n in P.LAMPLIT for level in range(2)])
        entries[plain] = k
        colour[mine] = P.table(C.REFERENCE_HOUR)[k]
        for level in range(2):
            lamplit = mine & np.isin(entries, [P.INDEX["lamp", n, level] for n in ("grassA", "grassB", "path", "stone")])
            entries[lamplit] = P.INDEX["lamp", name, level]
    away = np.linalg.norm(pos[..., :2] - T.CENTRE, axis=-1)
    light[paved & (joint < 0.05) & (off < JOINTS_TO)] *= 0.72
    basin = (mat == C.M["water"]) & (away < 3)
    ripple = r[basin] * 2.4
    entries[basin] = P.INDEX["water", 0, 0] + np.floor(ripple % 1 * P.WATER_PHASES).astype(int)
    colour[basin] = P.table(C.REFERENCE_HOUR)[entries[basin]]
    light[basin] = 1


def layers(path, eye):
    pos, normal, mat, direct, ao = read(path)
    frame = dict(pos=eye, group="town", player=eye)
    seen = C.classify(frame, looks(), pos, normal, mat, direct, ao)
    pave(eye, pos, mat, *seen)
    base, ink = C.encode(*seen, faintest=0.16)
    flat = np.where(mat == 0, SKY_FAR, np.linalg.norm(pos[..., :2] - np.array(eye)[:2], axis=-1))
    return base, ink, flat


def sights(flat, eye):
    """Which lanterns and stars nothing stands in front of."""
    seen = []
    for (x, y), high, limit in [(p, 1.95, 20) for p in T.LANTERNS] + [(p, 0.6, 12) for p in T.STARS]:
        dx, dy = T.CENTRE[0] + x - eye[0], T.CENTRE[1] + y - eye[1]
        far = np.hypot(dx, dy)
        column = int(np.arctan2(dx, dy) * T.FOCAL) % T.AROUND
        row = int(T.ABOVE + (T.EYE - high) / max(far, 0.5) * T.FOCAL)
        seen.append(far < 1.5 or far < limit and bool(flat[min(row, T.TALL - 1), column] > far - 0.4))
    return seen


def basis():
    """How much each corner of the mesh counts for each sampled pixel."""
    across = T.AROUND // T.WARP_WIDE
    v, u = np.arange(1, T.TALL, 3), np.arange(1, T.AROUND, 3)
    j = np.searchsorted(T.WARP_ROWS, v, "right") - 1
    t = (v - np.array(T.WARP_ROWS)[j]) / np.diff(T.WARP_ROWS)[j]
    i, s = u // T.WARP_WIDE, u % T.WARP_WIDE / T.WARP_WIDE
    n = len(v) * len(u)
    grid = lambda a, b: np.broadcast_to(a, (len(v), len(u))).ravel() * across + np.broadcast_to(b, (len(v), len(u))).ravel()
    weigh = lambda a, b: (a[:, None] * b[None, :]).ravel()
    rows = np.tile(np.arange(n), 4)
    columns = np.concatenate([grid(jj[:, None], ii[None, :] % across) for jj in (j, j + 1) for ii in (i, i + 1)])
    values = np.concatenate([weigh(a, b) for a in (1 - t, t) for b in (1 - s, s)])
    return v, u, csr_matrix((values, (rows, columns)), shape=(n, len(T.WARP_ROWS) * across))


BASIS = basis()


def smoothness():
    """Neighbours round the ring should differ little, or the parallelograms between them come apart."""
    down, across = len(T.WARP_ROWS), T.AROUND // T.WARP_WIDE
    ids = np.arange(down * across).reshape(down, across)
    a, b = ids.ravel(), np.roll(ids, -1, 1).ravel()
    n = np.arange(len(a))
    return csr_matrix((np.concatenate([np.ones(len(a)), -np.ones(len(a))]), (np.concatenate([n, n]), np.concatenate([a, b]))), shape=(len(a), len(a)))


SMOOTH = smoothness()


def nearness(flat):
    """One over the distance at each corner of the warp's mesh. The sky may go with whatever stands in front of it."""
    v, u, weights = BASIS
    seen = flat[np.ix_(v, u)].ravel()
    want = 1 / np.clip(seen, 1, SKY_FAR)
    trust = np.where(seen >= SKY_FAR, 0.05, 1.0)
    pull = SMOOTH.T @ SMOOTH * T.STIFF + identity(weights.shape[1]) * 1e-4
    robust = trust
    for _ in range(8):
        near = spsolve((weights.T @ weights.multiply(robust[:, None]) + pull).tocsc(), weights.T @ (robust * want))
        robust = trust / np.maximum(np.abs(weights @ near - want), 0.01) * 0.01
    return np.clip(near, 0, 1).reshape(len(T.WARP_ROWS), -1)


def one(job):
    path, eye = job
    base, ink, flat = layers(path, eye)
    return base, ink, nearness(flat), sights(flat, eye)


if __name__ == "__main__":
    use_town()
    town = json.loads((T.OUT / "town.json").read_text())
    jobs = [(T.OUT / "raw" / f"{k:04d}.exr", (s["x"], s["y"], town["z"] + T.EYE)) for k, s in enumerate(town["spots"])]
    with ProcessPoolExecutor(24) as pool:
        done = list(pool.map(one, jobs, chunksize=2))
    np.savez_compressed(T.OUT / "layers.npz", base=np.stack([d[0] for d in done]), ink=np.stack([d[1] for d in done]), near=np.stack([d[2] for d in done]), sights=np.stack([d[3] for d in done]))
    print(len(done), "panoramas")
