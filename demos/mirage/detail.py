# /// script
# dependencies = ["numpy==2.3.4", "scipy==1.16.3", "pillow==12.0.0"]
# ///
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom
from scipy.spatial import cKDTree

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "resources", "drawables")
PATCH = 5
SOFT = 0.9
WEIGHT = 1.35


def patches(img):
    r = PATCH // 2
    grey = np.pad(img @ [0.3, 0.55, 0.15], r, mode="reflect")
    view = np.lib.stride_tricks.sliding_window_view(grey, (PATCH, PATCH))
    flat = view.reshape(*img.shape[:2], -1)
    level = flat.mean(axis=2, keepdims=True)
    return np.concatenate([flat - level, level * 0.6, gaussian_filter(img, (1, 1, 0)) * 0.5], axis=2)


def double(img):
    """Twice the size: each soft patch takes the fine detail of the picture's own patch that looks most like it."""
    soft = gaussian_filter(img, (SOFT, SOFT, 0))
    fine = img - soft
    big = zoom(img, (2, 2, 1), order=3, mode="grid-mirror", grid_mode=True)
    known, wanted = patches(soft), patches(big)
    tree = cKDTree(known.reshape(-1, known.shape[2]))
    _, at = tree.query(wanted.reshape(-1, wanted.shape[2]), k=1, eps=1.0, workers=8)
    detail = fine.reshape(-1, 3)[at].reshape(big.shape)
    return np.clip(big + WEIGHT * detail, 0, 255)


def main(size):
    for name in ("cw_map", "astro_sea"):
        img = np.asarray(Image.open(os.path.join(HERE, name + ".png")).convert("RGB"), dtype=np.float64)
        big = double(double(img))
        out = Image.fromarray(big.round().astype(np.uint8)).resize((size, size), Image.LANCZOS)
        out.save(os.path.join(HERE, name + "_fine.png"), optimize=True)


main(int(sys.argv[1]) if len(sys.argv) > 1 else 672)
