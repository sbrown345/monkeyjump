# /// script
# dependencies = ["numpy", "torch"]
# ///
"""Finds the library of ink tiles that all the keyframes share.

uv run demos/tilewind/art/tiles.py              writes out/tilewind/tiles.npz (library, map)
uv run demos/tilewind/art/tiles.py compare      prints size and error for several tile sizes and libraries
"""
import sys
from pathlib import Path

import numpy as np
import torch

OUT = Path(__file__).resolve().parents[3] / "out" / "tilewind"
WIDE, HIGH = 12, 12
# What a font may take of the graphics pool, which holds 3 MB in Garmin's simulator.
POOL_BYTES = 1_900_000


def glyph_bytes(high):
    """What a glyph of four levels up to 32 pixels wide takes in the pool of Garmin's simulator: 8 bytes a row, rounded up to 64."""
    return -(-high * 8 // 64) * 64
SCREEN_RADIUS = 118
ROUNDS = 10


def seen(wide, high, view):
    """Which tiles of a picture reach into the round screen."""
    near = lambda size: np.maximum(np.maximum(np.arange(view // size) * size - view / 2, view / 2 - size - np.arange(view // size) * size), 0)
    return np.hypot(near(high)[:, None], near(wide)[None, :]) < SCREEN_RADIUS


def cut(ink, wide, high):
    f, v, _ = ink.shape
    return ink.reshape(f, v // high, high, v // wide, wide).swapaxes(2, 3)[:, seen(wide, high, v)].reshape(-1, high, wide)


def embed(t):
    """Pixels, and the brightness of each 2x2 and 4x4 patch, which the eye sees through the dither."""
    x = torch.nn.functional.pad(t.float()[:, None] / 3, (0, -t.shape[2] % 4, 0, -t.shape[1] % 4), mode="replicate")
    two, four = torch.nn.functional.avg_pool2d(x, 2), torch.nn.functional.avg_pool2d(x, 4)
    return torch.cat([t.float().flatten(1) / 6, two.flatten(1) * 1.6, four.flatten(1) * 4.0], 1).half()


def nearest(points, centres, step=8192):
    norm = (centres.float() ** 2).sum(1)
    best, far = [], []
    for part in points.split(step):
        d = norm[None] - 2 * (part @ centres.T).float()
        low, i = d.min(1)
        best.append(i)
        far.append(low + (part.float() ** 2).sum(1))
    return torch.cat(best), torch.cat(far).clamp(min=0)


def learn(tiles, count):
    """A library of `count` tiles, and which of them stands in for each of `tiles`."""
    torch.manual_seed(1)
    _, high, wide = tiles.shape
    tiles = torch.from_numpy(tiles).cuda()
    key = (tiles.flatten(1).double() * torch.rand(wide * high, dtype=torch.float64, device="cuda")).sum(1)
    _, back, times = torch.unique(key, return_inverse=True, return_counts=True)
    first = torch.empty(len(times), dtype=torch.long, device="cuda")
    first[back] = torch.arange(len(back), device="cuda")
    unique = tiles[first]
    if len(unique) <= count:
        return unique.cpu().numpy(), back.cpu().numpy()
    points = embed(unique)
    weight = times.float().clamp(max=64)
    centres = points[torch.multinomial(weight.sqrt(), count)].clone()
    for _ in range(ROUNDS):
        who, far = nearest(points, centres)
        total = torch.zeros(count, points.shape[1], device="cuda").index_add_(0, who, points.float() * weight[:, None])
        mass = torch.zeros(count, device="cuda").index_add_(0, who, weight)
        empty = mass == 0
        centres = (total / mass.clamp(min=1)[:, None]).half()
        if empty.any():
            centres[empty] = points[torch.multinomial(far * weight, int(empty.sum()))]
    who, far = nearest(points, centres)
    order = torch.argsort((far + 0.02) / times)
    order = order[torch.argsort(who[order], stable=True)]
    medoid = order[torch.cat([torch.ones(1, dtype=torch.bool, device="cuda"), who[order][1:] != who[order][:-1]])]
    who, _ = nearest(points, points[medoid])
    return unique[medoid].cpu().numpy(), who[back].cpu().numpy()


def rebuild(library, where, frames, view):
    high, wide = library.shape[1:]
    out = np.zeros((frames, view // high, view // wide, high, wide), np.uint8)
    out[:, seen(wide, high, view)] = library[where].reshape(frames, -1, high, wide)
    return out.swapaxes(2, 3).reshape(frames, view, view)


def blurred(x):
    f, v, _ = x.shape
    return x.reshape(f, v // 4, 4, v // 4, 4).mean((2, 4)) / 3


if __name__ == "__main__":
    ink = np.load(OUT / "layers.npz")["ink"]
    if "compare" in sys.argv:
        shown = seen(4, 4, ink.shape[1])
        for wide, high in ((12, 12), (12, 16), (16, 16), (16, 8), (20, 8), (24, 8)):
            library, where = learn(cut(ink, wide, high), POOL_BYTES // glyph_bytes(high))
            again = rebuild(library, where, len(ink), ink.shape[1])
            off = np.abs(blurred(again) - blurred(ink))[:, shown]
            print(f"tile {wide}x{high}  library {len(library):5}  glyphs {seen(wide, high, ink.shape[1]).sum():3}  rows {ink.shape[1] // high}  "
                  f"wrong pixels {(again != ink).mean():.3f}  tone error {off.mean():.4f} p99 {np.percentile(off, 99):.3f}  maps {len(where) * 3 / 1e6:.2f} MB", flush=True)
    else:
        library, where = learn(cut(ink, WIDE, HIGH), POOL_BYTES // glyph_bytes(HIGH))
        np.savez_compressed(OUT / "tiles.npz", library=library, where=where.reshape(len(ink), -1).astype(np.uint16))
        print(len(library), "tiles", where.shape)
