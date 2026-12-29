"""Paints each wall part flat, then as it looks at every slant, in the place of Kitbash's Blender renders."""
import numpy as np
from PIL import Image

import plan as K

RAW = K.OUT / "raw"
# Pixels a square, of the flat pictures.
FINE = 256
CREAM, TEAL, STEEL, RUST = (np.array(c) for c in ([0.80, 0.77, 0.66], [0.20, 0.42, 0.44], [0.46, 0.50, 0.56], [0.62, 0.34, 0.20]))


def canvas(part, squares=1):
    """Across in squares, and up from the floor."""
    tall = round(K.height(part) * FINE)
    up, across = np.mgrid[0:tall, 0:FINE * squares] / FINE
    return across, up[::-1] + 1 / FINE


def coloured(shade, colour):
    return np.clip(shade[..., None] * colour, 0, 1)


def noise(shape, seed):
    rng = np.random.default_rng(seed)
    fine = rng.normal(0, 0.025, shape)
    coarse = np.asarray(Image.fromarray(rng.normal(0, 1, (12, 12)).astype(np.float32)).resize(shape[::-1], Image.BICUBIC)) * 0.05
    return fine + coarse


def tiled(across, up, seed):
    """Glazed tiles, three to a square, laid like bricks."""
    row = np.floor(up * 6)
    u, v = (across * 3 + 0.5 * (row % 2)) % 1, up * 6 % 1
    grout = (np.minimum(u, 1 - u) < 0.035) | (np.minimum(v, 1 - v) < 0.07)
    shine = (v > 0.74) & (v < 0.86) & (u > 0.1) & (u < 0.75)
    return 0.80 + noise(across.shape, seed) + 0.12 * shine - 0.34 * grout


def tile(across, up):
    out = coloured(tiled(across, up, 1), CREAM)
    dado = up < 0.5
    out[dado] = coloured(tiled(across, up, 1), TEAL * 1.25)[dado]
    out[abs(up - 0.52) < 0.03] = STEEL * 0.55
    out[up < 0.08] = 0.10
    out[up > 1.42] = STEEL * 0.5
    return out


def upper(across, up):
    out = coloured(tiled(across, up, 2) * (0.96 - 0.12 * up), CREAM)
    out[abs(up - 1.0) < 0.07] = TEAL * 0.9
    out[up < 0.07] = STEEL * 0.6
    out[up > 1.9] = STEEL * 0.4
    return out


def pipes(across, up):
    u = across * 4 % 1
    out = coloured(0.35 + 0.65 * np.sqrt(np.clip(1 - (2 * u - 1) ** 2, 0, 1)) + noise(across.shape, 3), STEEL * 1.2)
    red = np.floor(across * 4) == 2
    out[red] = out[red] / 1.2 / STEEL * RUST * 1.3
    for band in (0.3, 1.15):
        near = abs(up - band)
        out[near < 0.07] = out[near < 0.07] * 0.5 + 0.18
        out[(near < 0.095) & (near >= 0.07)] = 0.08
    return np.clip(out, 0, 1)


def ribbed(across, up, seed):
    seam = np.minimum(across % 0.5, 0.5 - across % 0.5)
    out = coloured(0.78 + noise(across.shape, seed) - 0.4 * (seam < 0.02) + 0.14 * ((seam > 0.02) & (seam < 0.045)), RUST * 1.3)
    return out


def vat(across, up):
    out = ribbed(across, up, 5)
    hoop = abs(up % 0.7 - 0.35)
    out[hoop < 0.06] = STEEL * 0.9
    out[(hoop < 0.075) & (hoop >= 0.06)] = 0.12
    out[up < 0.1] = 0.10
    return out


def vatup(across, up):
    out = ribbed(across, up, 6)
    out[abs(up - 0.9) < 0.06] = STEEL * 0.9
    out[up > 1.86] = 0.10
    return out


def gauges(across, up):
    out = coloured(0.7 + noise(across.shape, 7), STEEL)
    for cx, cy, r, turn in ((0.28, 1.0, 0.18, 0.6), (0.72, 1.0, 0.18, -0.9), (0.5, 0.58, 0.14, 0.2)):
        d = np.hypot(across - cx, up - cy)
        out[d < r] = 0.10
        out[d < r * 0.82] = [0.86, 0.95, 0.88]
        line = abs((across - cx) * np.cos(turn) - (up - cy) * np.sin(turn))
        out[(line < 0.016) & (d < r * 0.7) & ((up - cy) * np.cos(turn) + (across - cx) * np.sin(turn) > -0.03)] = [0.75, 0.1, 0.05]
    out[np.minimum(across, 1 - across) < 0.03] = 0.12
    out[(up < 0.1) | (up > 1.4)] = TEAL * 0.6
    return out


def door(across, up):
    out = coloured(0.72 + noise(across.shape, 9), TEAL * 1.5)
    out[(np.minimum(across, 1 - across) < 0.05) | (up < 0.05)] = 0.12
    stripe = (across + up) * 5 % 1 < 0.5
    band = abs(up - 0.75) < 0.12
    out[band & stripe], out[band & ~stripe] = CREAM, 0.12
    out[(abs(up - 1.18) < 0.09) & (abs(across - 0.5) < 0.24)] = [0.30, 0.75, 0.85]
    return out


def slab(across, up):
    """Cast concrete between ribs, over a painted foot."""
    out = coloured(0.66 + noise(across.shape, 10), np.array([0.62, 0.72, 0.84]))
    rib = np.minimum(across, 1 - across)
    out[rib < 0.10] *= 1.35
    out[(rib >= 0.10) & (rib < 0.14)] *= 0.35
    out[(abs(up - 0.98) < 0.02) | (abs(up - 0.42) < 0.015)] *= 0.45
    for cx in (0.3, 0.7):
        out[np.hypot(across - cx, up - 0.72) < 0.035] *= 0.3
    strip = (abs(up - 1.24) < 0.055) & (rib > 0.2)
    out[strip] = [0.62, 1.0, 1.0]
    foot = up < 0.24
    out[foot] = np.where((((across + up) * 4 % 1) < 0.5)[..., None], np.array([0.92, 0.68, 0.14]), 0.13)[foot]
    return np.clip(out, 0, 1)


def slabup(across, up):
    out = coloured((0.60 + noise(across.shape, 11)) * (1.0 - 0.14 * up), np.array([0.62, 0.72, 0.84]))
    rib = np.minimum(across, 1 - across)
    louvre = (up > 0.5) & (up < 1.3) & (rib > 0.2)
    out[louvre] = (0.16 + 0.42 * (up * 8 % 1))[louvre][:, None] * np.array([0.8, 0.95, 1.0])
    out[rib < 0.10] *= 1.35
    out[(rib >= 0.10) & (rib < 0.14)] *= 0.35
    out[up > 1.88] = 0.12
    return np.clip(out, 0, 1)


def porthole(across, up):
    out = slab(across, up) * 0.42
    d = np.hypot(across - 0.5, up - 0.84)
    out[d < 0.42] = [0.34, 0.38, 0.42]
    turn = np.arctan2(up - 0.84, across - 0.5) * 8 / (2 * np.pi) % 1
    out[(d > 0.36) & (d < 0.41) & (abs(turn - 0.5) < 0.12)] = 0.08
    glow = np.stack([0.10 + 0 * up, 0.42 + 0.34 * up, 0.55 + 0.36 * up], -1)
    for cx, cy, r in ((0.40, 0.72, 0.05), (0.56, 0.92, 0.035), (0.48, 1.04, 0.05), (0.62, 0.70, 0.025)):
        glow[abs(np.hypot(across - cx, up - cy) - r) < 0.012] = [0.8, 1.0, 1.0]
    out[d < 0.33] = np.clip(glow, 0, 1)[d < 0.33]
    return out


def window(across, up):
    out = tile(across, up) * 0.42
    arch = (abs(across - 0.5) < 0.36) & (up > 0.56) & ((up < 1.02) | (np.hypot(across - 0.5, up - 1.02) < 0.36))
    pane = (abs(across - 0.5) < 0.31) & (up > 0.61) & ((up < 1.02) | (np.hypot(across - 0.5, up - 1.02) < 0.31))
    out[arch] = [0.16, 0.13, 0.10]
    glass = pane & (abs(across - 0.5) > 0.02) & (abs(up - 1.02) > 0.02) & (abs(up - 0.81) > 0.015)
    shade = np.clip(np.stack([1.0 + 0 * up, 0.42 + 0.42 * (up - 0.5), 0.10 + 0.40 * (up - 0.5)], -1) * (1 + noise(across.shape, 12) * 1.5)[..., None], 0, 1)
    out[glass] = shade[glass]
    return out


FLAT = {"tile": tile, "upper": upper, "pipes": pipes, "vat": vat, "vatup": vatup, "gauges": gauges, "door": door, "slab": slab, "slabup": slabup, "porthole": porthole, "window": window}
# Two squares of a part, by the name of what is drawn from afar, and what stands on it.
DOUBLE = {"tiles": ("tile",), "uppers": ("upper",), "slabs": ("slab",), "slabups": ("slabup",), "halltile": ("tile", "upper"), "hallvat": ("vat", "vatup"), "hallslab": ("slab", "slabup"), "hallpipes": ("pipes", "vatup")}


def flat(part):
    if part in FLAT:
        return FLAT[part](*canvas(part))
    one = np.concatenate([flat(p) for p in reversed(DOUBLE[part])])
    return np.concatenate([one, one], 1)


def slanted(picture, part, slant):
    """What the watch's own camera sees of a wall whose ends are farther and nearer by `slant`, as in `outline` of Kitbash's bake.py."""
    wide, tall, height = K.WIDE * 4, K.tall(part) * 4, K.height(part)
    s = (np.arange(wide) + 0.5) / wide
    near = min(1, slant) * (1 + (1 / slant - 1) * s)
    u = s * (min(1, slant) / slant) / near
    level = tall * (height - K.EYE) / height
    up = K.EYE + (level - np.arange(tall)[:, None] - 0.5) * height / tall / near
    rows = ((height - up) / height * picture.shape[0]).astype(int)
    columns = np.broadcast_to((u * picture.shape[1]).astype(int), rows.shape)
    solid = (rows >= 0) & (rows < picture.shape[0])
    colour = picture[rows.clip(0, picture.shape[0] - 1), columns.clip(0, picture.shape[1] - 1)]
    return np.dstack([colour, solid])


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    put = lambda a, name: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(RAW / f"{name}.png")
    for part in K.NAMES:
        picture = flat(part)
        for k, slant in enumerate(K.SLANTS):
            put(slanted(picture, part, slant), f"{part}-{k:02d}")
            if part not in K.SLIGHT:
                # Flat, so a flash tints the walls but picks out no edges on them.
                put(np.zeros((K.tall(part), K.WIDE, 3)), f"relief-{part}-{k:02d}")
    # The engine always loads the two pictures of a flight of steps, which these rooms have none of.
    for name in ("step-tread", "step-riser"):
        put(np.full((64, 192, 3), 0.4), name)
