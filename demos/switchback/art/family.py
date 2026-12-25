"""Photographs a flat square of texture at every pair of slants, so that the watch can lay it on any four corners with one draw."""
import math

import numpy as np
from PIL import Image

STEP = 0.2
OVER = 3
# How far the picture runs past its corners, as a part of its size, so that neighbours leave no gap.
BLEED = 0.012


def look(texture, u, v):
    """The texture at u to the right and v away from its near left corner, both 0 to 1."""
    high, wide = texture.shape[:2]
    x = np.clip(u * wide, 0, wide - 1.001)
    y = np.clip((1 - v) * high, 0, high - 1.001)
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    x1, y1 = np.minimum(x0 + 1, wide - 1), np.minimum(y0 + 1, high - 1)
    return (texture[y0, x0] * (1 - fx) + texture[y0, x1] * fx) * (1 - fy) + (texture[y1, x0] * (1 - fx) + texture[y1, x1] * fx) * fy


def shot(texture, a, b, wide, high, on=0.0, part=1.0):
    """A picture of the square with its right side farther by the share `a` and its far side by `b`. It goes `on` past its far side, by a part of its height.
    The square is the farthest `part` of the texture, which repeats away from the camera."""
    corner = np.array([(u / (1 + a * u + b * v), v / (1 + a * u + b * v)) for u, v in ((0, 0), (1, 0), (0, 1), (1, 1))])
    size = corner.max(0) * [1, 1 + on]
    ys, xs = np.mgrid[0:high * OVER, 0:wide * OVER] + 0.5
    # The near end is the picture's foot.
    x, y = xs / (wide * OVER) * size[0], (1 - ys / (high * OVER)) * size[1]
    w = 1 / (1 - a * x - b * y)
    u, v = x * w, y * w
    inside = (u > -BLEED) & (u < 1 + BLEED) & (v > -BLEED) & (v < 1 + (BLEED if on == 0 else 1))
    v = np.clip(v, 0, 1) if on == 0 else (1 - part + np.maximum(v, 0) * part) % 1
    rgba = look(texture, np.clip(u, 0, 1), v) * inside[..., None]
    small = rgba.reshape(high, OVER, wide, OVER, 4).mean((1, 3))
    solid = small[..., 3:] > 0.5
    rgb = np.where(solid, small[..., :3] / np.maximum(small[..., 3:], 1e-6), 0)
    return np.dstack([rgb, solid])


def save(a, path):
    Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(path, optimize=True)
