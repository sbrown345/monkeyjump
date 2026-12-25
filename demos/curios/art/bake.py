# /// script
# dependencies = ["numpy", "scipy", "pillow", "scikit-learn", "numba"]
# ///
"""Turns the Blender pictures into the watch app's resources: numbered pictures with their palettes, plain pictures, and tables.

uv run demos/curios/art/bake.py
"""
import json
import math
import shutil
from pathlib import Path

import numba
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
from sklearn.cluster import MiniBatchKMeans

from distances import HALF, HALL_FROM, HALL_MIDDLES, HALL_SIDES, RINGS, STRIDES_PER_CELL, THIN, ring_side

ART = Path(__file__).resolve().parent
APP = ART.parent
RAW = APP.parents[1] / "out/curios/raw"
RES = APP / "resources/art"
CLEAR = -1
BANDS, SHADES = 8, 31
LIGHT_NEAR, LIGHT_NEAR_STEPS, LIGHT_FAR_STEPS = 2.5, 24, 12
FAR_END = 5.5
rng = np.random.default_rng(3)

NUMBERS = np.array([((i >> 5) * 32, ((i >> 2) & 7) * 32, (i & 3) * 64) for i in range(256)], np.uint8)
SWATCHES = '<palette disableTransparency="true">' + "".join("<color>%02x%02x%02x</color>" % tuple(c) for c in NUMBERS) + "</palette>"
drawables, books = [], {}


def load(name, size=None):
    im = Image.open(RAW / f"{name}.png").convert("RGBA")
    if size:
        im = im.resize(size, Image.Resampling.BOX if im.width >= size[0] else Image.Resampling.BICUBIC)
    a = np.asarray(im, np.float32) / 255
    return a[..., :3], a[..., 3] > 0.5


def empty_top(masks):
    return min(np.nonzero(m.any(1))[0][0] for m in masks)


def linear(c):
    return np.power(np.clip(c, 0, 1), 2.2)


def packed(c):
    c = np.rint(np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(int)
    return (c[..., 0] << 16 | c[..., 1] << 8 | c[..., 2]).tolist()


def shades(samples, many):
    pixels = np.concatenate(samples)
    pixels = pixels[rng.permutation(len(pixels))[:60000]]
    return MiniBatchKMeans(many, random_state=1, n_init=3).fit(pixels).cluster_centers_.astype(np.float32)


def still_grain(side):
    """Even noise with no clumps, the same in every picture. Dithering with it holds still where pictures follow one another."""
    noise = np.random.default_rng(1).random((side, side))
    for _ in range(12):
        noise = noise - gaussian_filter(noise, 1.5, mode="wrap")
        noise = noise.ravel().argsort().argsort().reshape(side, side) / side ** 2
    return noise


GRAIN = still_grain(64)


def grained(want, solid, book, amount):
    high, wide, _ = want.shape
    y, x = np.mgrid[0:high, 0:wide]
    middle = 32 - wide // 2
    noise = (GRAIN[(y + middle) % 64, (x + middle) % 64] - 0.5) * amount
    return dither((want + noise[..., None]).astype(np.float32), solid, book, 0.0)


@numba.njit(cache=True)
def dither(want, solid, book, share):
    high, wide, _ = want.shape
    out, want = np.zeros((high, wide), np.int32), want.copy()
    for y in range(high):
        for x in range(wide):
            if not solid[y, x]:
                continue
            best, at = 1e30, 0
            for e in range(len(book)):
                d = 0.0
                for c in range(3):
                    v = want[y, x, c] - book[e, c]
                    d += v * v
                if d < best:
                    best, at = d, e
            out[y, x] = at
            for dy, dx, w in ((0, 1, 7 / 16), (1, -1, 3 / 16), (1, 0, 5 / 16), (1, 1, 1 / 16)):
                if 0 <= x + dx < wide and y + dy < high and solid[y + dy, x + dx]:
                    for c in range(3):
                        want[y + dy, x + dx, c] += share * w * (want[y, x, c] - book[at, c])
    return out


def numbered(name, numbers):
    Image.fromarray(NUMBERS[numbers]).save(RES / f"{name}.png")
    drawables.append(f'<bitmap id="{name}" filename="{name}.png" dithering="none">{SWATCHES}</bitmap>')


def plain(name, colour, solid=None, packing='automaticPalette="true"'):
    rgb = np.rint(np.clip(colour, 0, 1) * 255).astype(np.uint8)
    a = np.full(rgb.shape[:2], 255, np.uint8) if solid is None else np.where(solid, 255, 0).astype(np.uint8) if solid.dtype == bool else np.rint(np.clip(solid, 0, 1) * 255).astype(np.uint8)
    rgb = np.where(a[..., None] > 0, rgb, 0).astype(np.uint8)
    Image.fromarray(np.dstack([rgb, a])).save(RES / f"{name}.png")
    drawables.append(f'<bitmap id="{name}" filename="{name}.png" {packing}/>')


def lift(c, gain):
    """Brighter, but bright parts bend towards white instead of clipping."""
    c = linear(c) * gain
    return np.clip(c / (1 + c * 0.35), 0, 1) ** (1 / 2.2)


def seal(c, d, solid, near):
    """The camera sees only 1.2 cells deep, so cracks in the walls came out as holes. Fill all but the far opening from the wall beside them."""
    side = len(solid)
    y, x = np.abs(np.mgrid[0:side, 0:side] * 2 - (side - 1)) / side
    wide = 1 if near < HALF else HALF / near
    y_by, x_by = distance_transform_edt(~solid, return_distances=False, return_indices=True)
    return c[y_by, x_by], d[y_by, x_by], solid | (np.maximum(x, y) * wide > HALF / (near + 1.2))


def tunnel():
    shots = {}
    for kind, distances in RINGS.items():
        for s, z in enumerate(distances):
            side = ring_side(z)
            c, solid = load(f"tunnel-{kind}-{s:02d}", (side, side))
            d, _ = load(f"tunnel-{kind}-{s:02d}-depth", (side, side))
            c = lift(c, 2.2)
            if kind == "plain":
                c, d, solid = seal(c, d, solid, z)
            shots[kind, s] = c, solid, np.clip((d[..., 0] * 1.2 * BANDS).astype(int), 0, BANDS - 1)
    book = shades([c[solid] for c, solid, _ in shots.values()], SHADES)
    for (kind, s), (c, solid, band) in shots.items():
        numbers = np.where(solid, band * SHADES + 1 + grained(c, solid, book, 0.03), 0)
        if kind == "candle":
            spare = len(numbers) // 4
            numbers = numbers[spare:len(numbers) - spare]
        numbered(f"Tunnel_{kind}_{s:02d}", numbers)
    base = linear(book)
    glow = np.clip((book[:, 0] - 0.86) * 9, 0, 1)[:, None] * (book[:, :1] > book[:, 2:] + 0.12)

    def table(light):
        out = [CLEAR]
        for b in range(BANDS):
            gain, tint = light(b)
            out += packed(base * np.maximum(gain * np.array(tint), glow * 0.85))
        return out + [0] * (256 - len(out))

    near_steps = round(LIGHT_NEAR * LIGHT_NEAR_STEPS)
    LIGHTS = [i / LIGHT_NEAR_STEPS for i in range(near_steps)] + [LIGHT_NEAR + i / LIGHT_FAR_STEPS for i in range(round((FAR_END - LIGHT_NEAR) * LIGHT_FAR_STEPS))]

    def warm(z):
        """The furthest ring comes in unlit, so nobody sees it arrive."""
        fade = min(1, max(0, (FAR_END - z) / 2.5)) ** 1.5
        return min(1.9, 1.5 / (0.35 + 0.42 * max(z, 0.1) ** 2)) * fade, (1.0, 0.8, 0.58)

    lantern = [table(lambda b: warm(z + b / BANDS)) for z in LIGHTS]
    cyan, night = (0.35, 0.95, 1.0), (0.3, 0.5, 1.0)
    dim = np.zeros_like(glow)

    def ping(front):
        def light(b):
            behind = front - b
            return (0.012, night) if behind < 0 else ((2.6, 1.2, 0.6, 0.32, 0.18, 0.1)[behind] if behind < 6 else 0.06, cyan)
        return light

    glow = dim
    books["Tunnel"] = lantern + [table(ping(f)) for f in range(-1, 24)]


def stalker():
    im = Image.open(ART / "stalker.png").convert("RGBA")
    a = np.asarray(im, np.float32) / 255
    c, solid = lift(a[..., :3], 1.7), a[..., 3] > 0.5
    noise = gaussian_filter(rng.random(solid.shape), 3.2)
    order = np.argsort(np.argsort(noise[solid])) * BANDS // solid.sum()
    band = np.zeros(solid.shape, int)
    band[solid] = order
    book = shades([c[solid]], SHADES)
    numbered("Stalker", np.where(solid, band * SHADES + 1 + dither(c, solid, book, 0.7), 0))
    base = linear(book)

    def table(light):
        out = [CLEAR]
        for b in range(BANDS):
            got = light(b)
            out += [CLEAR] * SHADES if got is None else packed(base * np.array(got[0]) + np.array(got[1]))
        return out + [0] * (256 - len(out))

    lit = [table(lambda b: (np.array((1.0, 0.8, 0.58)) * min(1.6, 1.5 / (0.35 + 0.42 * (s / 2) ** 2)), (0, 0, 0))) for s in range(12)]

    def burn(t):
        def light(b):
            left = b - t
            return None if left < 0 else ((0.5, 0.3, 0.2), (1.0, 0.5, 0.1)) if left == 0 else ((0.4, 0.15, 0.05), (0.35, 0.05, 0.0)) if left == 1 else ((0.8, 0.55, 0.4), (0.03, 0.01, 0))
        return light

    books["Stalker"] = lit + [table(burn(t)) for t in range(BANDS + 1)] + [table(lambda b: ((0.01, 0.02, 0.03), (0, 0, 0))), table(lambda b: ((0.9, 2.2, 2.4), (0.0, 0.02, 0.03)))]
    small = Image.fromarray(np.where(solid, 150, 0).astype(np.uint8)).resize((64, 128))
    plain("Shade", np.zeros((128, 64, 3)), np.asarray(gaussian_filter(np.asarray(small, np.float32), 1.2)) / 255, 'automaticPalette="false" packingFormat="png"')
    tiny = im.resize((round(im.width * 0.62), round(im.height * 0.62)), Image.Resampling.LANCZOS)
    t = np.asarray(tiny, np.float32) / 255
    plain("Walker", lift(t[..., :3], 2.0), t[..., 3] > 0.5)


CRYPT_EDGES = (0.65, 1.95, 3.45, 4.95, 6.45, 7.95, 9.5)


def crypt_floor(y):
    """Which pixels are floor, from how far in each one is and where scenes.py put the camera."""
    side = len(y)
    down = (np.arange(side)[:, None] * 2 - (side - 1)) / side * math.tan(math.radians(29))
    tilt = math.atan2(3.3 - 0.9, 4.6 + 3.6)
    ahead, drop = math.cos(tilt) - down * math.sin(tilt), math.sin(tilt) + down * math.cos(tilt)
    return 3.3 - (y + 3.6) / ahead * drop < 0.1


def crypt():
    c, solid = load("crypt")
    d, _ = load("crypt-depth")
    c = lift(c, 3.4)
    c[:24] = 0
    solid = np.ones_like(solid)
    y = d[..., 0] * 13 - 2
    band = np.where(crypt_floor(y), BANDS - 1, np.digitize(y, CRYPT_EDGES))
    book = shades([c.reshape(-1, 3)], SHADES)
    numbered("Crypt", band * SHADES + 1 + dither(c, solid, book, 0.85))
    base = linear(book)
    warm = np.clip((book[:, :1] - book[:, 2:]) * 3, 0, 1)
    tables = []
    for flicker in (0.8, 1.0, 1.18):
        for near in range(BANDS):
            out = [CLEAR]
            for b in range(BANDS):
                out += packed(base * (1 + (flicker - 1) * warm)) if near == 0 or b < near else [CLEAR] * SHADES
            tables.append(out + [0] * (256 - len(out)))
    hues = [np.array(h) for h in ((1, 0.2, 0.2), (1, 0.6, 0.1), (0.9, 0.9, 0.1), (0.2, 0.9, 0.2), (0.1, 0.8, 0.8), (0.2, 0.4, 1), (0.6, 0.2, 1), (1, 0.3, 0.8))]
    grey = base.mean(1, keepdims=True) ** 0.7 + 0.03
    tables.append([CLEAR] + sum((packed(grey * h) for h in hues), []) + [0] * 7)
    books["Crypt"] = tables


def split(shots, lit, group):
    """Numbers 1 to 199 are plain colours. Four groups of 12 above them are windows that can go dark by themselves."""
    solid = [(c, s, s & lit(c)) for c, s in shots.values()]
    day = shades([c[s & ~w] for c, s, w in solid], 199)
    night = shades([c[w] for c, _, w in solid], 12)
    out = {}
    for key, (c, s, w) in zip(shots, solid):
        n = np.where(s & ~w, 1 + dither(c, s & ~w, day, 0.7), 0)
        out[key] = np.where(w, 200 + group(key, w) * 12 + dither(c, w, night, 0.3), n)
    return out, linear(day), linear(night)


warm_glass = lambda c: (c[..., 0] > 0.8) & (c[..., 0] > c[..., 2] + 0.16) & (c[..., 1] > 0.55)


def tower():
    shots = {(k, s): load(f"tower-{k}-{s:02d}") for k in range(4) for s in range(16)}
    shots = {k: (lift(c, 1.25), s) for k, (c, s) in shots.items()}
    grid = lambda key, w: np.broadcast_to((np.arange(w.shape[1]) // 34 + key[0]) % 4, w.shape)
    out, day, night = split(shots, warm_glass, grid)
    for (k, s), n in out.items():
        numbered(f"Tower_{k}_{s:02d}", n)
    tables = []
    for hour in range(8):
        dark = 0.5 - 0.5 * math.cos(hour / 8 * math.tau)
        sun = (1 - dark) * np.array((1.05, 1.0, 0.95)) + dark * np.array((0.1, 0.15, 0.36)) + dark * (1 - dark) * np.array((0.9, 0.2, -0.1))
        glass = [night * ((1 - dark) * 0.45 + dark * (1.25 if (g + hour) % 4 else 0.25)) for g in range(4)]
        tables.append([CLEAR] + packed(day * sun) + sum((packed(g) for g in glass), []) + [0] * 8)
    books["Tower"] = tables
    for s in range(13):
        c, solid = load(f"step-{s:02d}")
        plain(f"Step_{s:02d}", lift(c, 1.3), solid)


def blocks():
    shots = {(k, s): load(f"block-{k}-{s:02d}") for k in range(7) for s in range(16)}
    shots = {k: (lift(c, 1.6), s) for k, (c, s) in shots.items()}

    def group(key, w):
        y, x = np.mgrid[0:w.shape[0], 0:w.shape[1]]
        return ((x // 9) * 7 + (y // 9) * 5 + key[0]) % 4

    out, day, night = split(shots, lambda c: warm_glass(c), group)
    tilt = math.radians(35)
    for s in range(16):
        n = out[6, s]
        y, x = np.mgrid[0:112, 0:72]
        right, up = (x - 35.5) / 72 * 1.5, (55.5 - y) / 72 * 1.5
        deep = (up + 0.62 * math.cos(tilt)) / math.sin(tilt)
        a = s / 16 * math.pi / 2
        gx, gy = right * math.cos(a) + deep * math.sin(a), -right * math.sin(a) + deep * math.cos(a)
        for along, across in ((gx, gy), (gy, -gx)):
            for lane, first in ((0.1, 248), (-0.1, 252)):
                on = (np.abs(across - lane) < 0.035) & (np.abs(along) < 0.5) & (n > 0)
                phase = np.floor((along * (1 if lane > 0 else -1) + 0.5) * 8).astype(int) % 4
                n = np.where(on, first + phase, n)
        out[6, s] = n
    for (k, s), n in out.items():
        numbered(f"Block_{k}_{s:02d}", n[empty_top([out[k, t] > 0 for t in range(16)]):])
    tables = []
    for dark in (0, 1):
        for t in range(8):
            sun = np.array((1, 1, 1)) if not dark else np.array((0.16, 0.2, 0.44))
            glass = [night * ((0.55 if not dark else 1.5) if (g + t // 2) % 4 or not dark else 0.12) for g in range(4)]
            cars = [np.array([c if p == t % 4 else (0.02, 0.02, 0.03)]) for c in ((1, 0.12, 0.05), (1, 0.95, 0.75)) for p in range(4)]
            tables.append([CLEAR] + packed(day * sun) + sum((packed(g) for g in glass), []) + sum((packed(c) for c in cars), []))
    books["Block"] = tables


def houses():
    for k in range(4):
        skip = empty_top([load(f"house-{k}-{s:02d}")[1] for s in range(16)])
        for s in range(16):
            c, solid = (a[skip:] for a in load(f"house-{k}-{s:02d}"))
            glass = warm_glass(lift(c, 1.6))[..., None]
            plain(f"House_{k}_{s:02d}", np.where(glass, lift(c, 1.6), lift(c, 1.0) * np.array((0.62, 0.68, 1.0))), solid)
    y, x = np.mgrid[0:96, 0:32]
    streak = np.exp(-((x - 15.5) / (5 + 3 * np.sin(y * 0.55))) ** 2) * np.clip(1 - y / 96, 0, 1) ** 1.2 * (0.75 + 0.25 * np.sin(y * 0.9))
    plain("Streak", np.ones((96, 32, 3)), streak * 0.75, 'automaticPalette="false" packingFormat="png"')
    y, x = np.mgrid[0:64, 0:64]
    r = np.hypot(x - 31.5, y - 31.5) / 32
    plain("Glow", np.ones((64, 64, 3)), np.clip(np.exp(-(r / 0.12) ** 2) + 0.45 * np.clip(1 - r, 0, 1) ** 2.2, 0, 1), 'automaticPalette="false" packingFormat="png"')


def paths():
    """Overlays whose pixels hold how far along its path a drop or a spark is. Turning the palette moves them all."""
    side, steps = 233, 16
    rain, ember = np.zeros((side, side), int), np.zeros((side, side), int)
    for _ in range(420):
        x, y, start = rng.random() * side, rng.random() * side, rng.integers(steps)
        for k in range(30):
            px, py = int(x - k * 0.18) % side, int(y + k)
            if py < side:
                rain[py, px] = 1 + (start + k // 2) % steps
    for _ in range(60):
        x, y, start, lean = rng.random() * side, rng.random() * side, rng.integers(steps), rng.random() * 9
        for k in range(48):
            px, py = int(x + 5 * math.sin(k * 0.14 + lean)) % side, int(y - k)
            if py >= 0:
                ember[py, px] = 1 + (start + k // 3) % steps
    numbered("Rain", rain)
    numbered("Ember", ember)
    show = lambda t, colours: [[CLEAR] + [colours[(t - p) % steps] if (t - p) % steps < len(colours) else CLEAR for p in range(steps)] + [0] * 239 for t in range(t, t + steps)]
    books["Rain"] = show(0, (0xB8D4FF, 0x7088B8, 0x40506E))
    books["Ember"] = show(0, (0xFFE08A, 0xFF8A20, 0x902808))


def village():
    whole = np.concatenate([lift(load(f"village-{p}")[0], 1.5) for p in (3, 2, 1, 0)])
    high = len(whole)
    for i in range(high // 64):
        plain(f"Village_{i:02d}", whole[(np.arange(96) + i * 64) % high])
    for s in range(4):
        c, solid = load(f"fox-{s}")
        plain(f"Fox_{s}", lift(c, 1.6), solid)
    field = np.fft.ifft2(np.fft.fft2(rng.random((233, 233))) * np.exp(-(np.hypot(*np.meshgrid(np.fft.fftfreq(233), np.fft.fftfreq(233))) * 233 / 3.2) ** 2)).real
    field = (field - field.min()) / np.ptp(field)
    cloud = np.clip((field - 0.42) * 5, 0, 1)[..., None]
    plain("Clouds", 1 - cloud * np.array((0.5, 0.45, 0.32)))
    plain("Night", np.array((0.32, 0.4, 0.78)) * (1 - cloud * 0.3))


def ridges():
    """A real height field cut into slabs. Each card is what one slab looks like from the front."""
    deep, wide, cards = 32, 512, 8
    n = np.zeros((deep * cards, wide))
    ky, kx = np.meshgrid(np.fft.fftfreq(deep * cards), np.fft.fftfreq(wide), indexing="ij")
    f = np.hypot(ky, kx)
    f[0, 0] = 1
    amp = np.where(f > 1 / 220, f ** -2.3, 0)
    n = np.fft.ifft2(np.fft.fft2(rng.normal(size=n.shape)) * amp).real
    n = 1 - np.abs(n / n.std()) * 0.62
    valley = np.clip(np.abs(np.arange(wide) - wide / 2) / (wide / 2) * 1.5, 0.12, 1)
    height = np.clip(n, 0, 1) * valley * 84
    gy, gx = np.gradient(height)
    light = np.clip(0.62 - gx * 0.16 + gy * 0.05, 0.25, 1.15)[..., None]
    snow = np.clip((height - 44 - 8 * np.clip(gx, -1, 1)) / 10, 0, 1)[..., None]
    rock, grass, white = np.array((0.62, 0.55, 0.58)), np.array((0.42, 0.56, 0.36)), np.array((0.98, 0.95, 1.0))
    low = np.clip((22 - height) / 10, 0, 1)[..., None]
    colour = (rock * (1 - low) + grass * low) * (1 - snow) + white * snow
    colour = np.clip(colour * light * (1 + 0.1 * rng.normal(size=height.shape))[..., None], 0, 1)
    for k in range(cards):
        out, solid = np.zeros((128, wide, 3)), np.zeros((128, wide), bool)
        for row in range(deep - 1, -deep, -1):
            y = (deep * k + row) % len(height)
            top = 103 - height[y] - row * 0.8
            below = np.arange(128)[:, None] >= top
            out = np.where(below[..., None], colour[y], out)
            solid |= below
        plain(f"Ridge_{k}", out, solid)
    for s in range(9):
        c, solid = load(f"plane-{s}")
        plain(f"Plane_{s}", lift(c, 1.4), solid)
    t = np.linspace(0, 1, 128)[:, None, None]
    sky = (1 - t) * np.array((0.16, 0.18, 0.42)) + t * np.array((1.0, 0.62, 0.48))
    plain("Dusk", np.broadcast_to(np.clip(sky + rng.normal(size=(128, 32, 1)) * 0.012, 0, 1), (128, 32, 3)), None, 'automaticPalette="false"')


def planet():
    for name, raw, side in (("Planet", "planet", 400), ("Hills", "planet-far", 256)):
        c, solid = load(raw, (side, side))
        plain(name, lift(c, 1.5 if name == "Planet" else 1.2), solid, 'automaticPalette="false"')
    for s in range(4):
        c, solid = load(f"runner-{s}")
        plain(f"Runner_{s}", lift(c, 1.8), solid)
    stars = np.zeros((233, 233, 3)) + np.linspace(0.05, 0.2, 233)[:, None, None] * np.array((0.7, 0.8, 2.0))
    for _ in range(260):
        stars[rng.integers(233), rng.integers(233)] = rng.random() * 0.8 + 0.2
    plain("Stars", stars)


def vistas():
    """Each layer is trimmed to what its halls fill. The trims go to the app as shares of the whole picture."""
    boxes = []
    for k, side in enumerate(HALL_SIDES):
        layers = [load(f"hall-{h}-{k}") for h in range(3)]
        full = np.any([solid for _, solid in layers], axis=0)
        (top, *_, bottom), (left, *_, right) = np.nonzero(full.any(1))[0], np.nonzero(full.any(0))[0]
        boxes.append([left / side, top / side, (right + 1 - left) / side, (bottom + 1 - top) / side])
        for h, (c, solid) in enumerate(layers):
            cut = np.s_[top:bottom + 1, left:right + 1]
            plain(f"Hall_{h}_{k}", lift(c[cut], 2.0), solid[cut])
    return boxes


def arena():
    c, _ = load("arena")
    plain("Arena", lift(c, 1.9), None, 'automaticPalette="false"')
    slab = Image.fromarray(np.rint(lift(c, 3.2)[2:80, 90:250] * 255).astype(np.uint8)).resize((128, 64), Image.Resampling.LANCZOS)
    plain("Slab", np.asarray(slab, np.float32) / 255)
    for t in range(4):
        out = np.zeros((64, 64))
        y, x = np.mgrid[0:64, 0:64]
        for i in range(30):
            a, r = i * 2.4 + 0.4 * math.sin(i * 5), (7 + 23 * math.sin(i * 12.9) ** 2) * (0.35 + 0.22 * t)
            size = 1.9 - 0.35 * t
            for tail in range(4):
                q = r * (1 - tail * 0.09)
                out = np.maximum(out, np.exp(-((x - 31.5 - q * math.cos(a)) ** 2 + (y - 31.5 - q * math.sin(a)) ** 2) / size) * (1 - tail * 0.2))
        plain(f"Burst_{t}", np.ones((64, 64, 3)), out, 'automaticPalette="false" packingFormat="png"')
    y, x = np.mgrid[0:96, 0:96]
    r, a = np.hypot(x - 47.5, y - 47.5) / 48, np.arctan2(y - 47.5, x - 47.5)
    ragged = 0.62 + 0.1 * np.sin(a * 7) + 0.08 * np.sin(a * 13 + 1)
    plain("Scorch", np.zeros((96, 96, 3)) + 0.03, np.clip((ragged - r) * 2.2, 0, 0.8), 'automaticPalette="false" packingFormat="png"')


def focus():
    for layer, dim in (("far", 1.0), ("mid", 1.0), ("near", 1.3)):
        im = np.asarray(Image.open(RAW / f"focus-{layer}.png").convert("RGBA"), np.float32) / 255
        c, a = lift(im[..., :3], 1.5 * dim), im[..., 3:]
        if layer == "far":
            c, a = c * a + np.linspace(0.05, 0.3, 480)[:, None, None] * np.array((0.45, 0.4, 0.95)) * (1 - a), np.ones_like(a)
        for blur, side in ((0, 466), (1, 156), (2, 78)):
            r = (0, 5, 12)[blur]
            y, x = np.mgrid[-r:r + 1, -r:r + 1]
            disc = (np.hypot(x, y) <= r + 0.3).astype(np.float32)
            pre = linear(c) * a * (1 + 6 * (c.max(-1, keepdims=True) > 0.92) * (blur > 0) * (layer == "far"))
            from scipy.signal import fftconvolve
            if blur:
                pre = np.dstack([fftconvolve(pre[..., i], disc / disc.sum(), "same") for i in range(3)])
                soft = fftconvolve(a[..., 0], disc / disc.sum(), "same")[..., None]
            else:
                soft = a
            whole = np.dstack([np.clip(pre / np.maximum(soft, 1e-3), 0, 1) ** (1 / 2.2), np.clip(soft, 0, 1)])
            if layer == "mid":
                floor = np.nonzero(a[:, 240, 0] > 0.5)[0].max() - 6
                whole[floor:] = whole[floor] * np.linspace(1, 0.3, len(whole) - floor)[:, None, None] ** np.array((1, 1, 1, 0))
            small = np.asarray(Image.fromarray(np.rint(whole * 255).astype(np.uint8)).resize((side, side), Image.Resampling.BOX), np.float32) / 255
            if layer != "far":
                top = {"mid": 0.26, "near": 0.44}[layer]
                small = small[int(top * side):]
            plain(f"Focus_{layer}_{blur}", small[..., :3], None if layer == "far" else small[..., 3], 'automaticPalette="false" packingFormat="png"' if layer != "far" else 'automaticPalette="true"')


if __name__ == "__main__":
    shutil.rmtree(RES, ignore_errors=True)
    RES.mkdir(parents=True)
    hall_boxes = []
    for make in (tunnel, stalker, crypt, tower, blocks, houses, paths, village, ridges, planet, vistas, arena, focus):
        made = make()
        if make is vistas:
            hall_boxes = made
        print(make.__name__, sum(f.stat().st_size for f in RES.iterdir()) // 1024, "KB of PNG so far")
    icon = load("planet", (60, 60))
    plain("Icon", lift(icon[0], 1.5), icon[1], "")
    data = []
    for name, tables in books.items():
        assert all(len(t) == 256 for t in tables), name
        (RES / f"{name}.json").write_text(json.dumps(tables, separators=(",", ":")))
        data.append(f'<jsonData id="{name}Tables" filename="{name}.json"/>')
    (RES / "art.xml").write_text("<resources>\n<drawables>\n" + "\n".join(drawables) + "\n</drawables>\n<jsonDataResources>\n" + "\n".join(data) + "\n</jsonDataResources>\n</resources>\n")
    sets = {}
    for line in drawables:
        name = line.split('"')[1]
        stem, _, step = name.rpartition("_")
        sets.setdefault(stem if step.isdigit() else name, []).append(name)
    code = ["import Toybox.Lang;", "", "// Written by art/bake.py.", "module Baked {"]
    for stem, names in sorted(sets.items()):
        if len(names) > 1:
            code += [f"    function {stem.replace('_', '').lower()}() as Array<ResourceId> {{", "        return [" + ", ".join(f"Rez.Drawables.{n}" for n in names) + "] as Array<ResourceId>;", "    }"]
    listed = lambda values: "[" + ", ".join(str(float(v)) for v in values) + "] as Array<Float>;"
    code += [f"    const {name} = {value};" for name, value in (("LIGHT_NEAR", LIGHT_NEAR), ("LIGHT_NEAR_STEPS", LIGHT_NEAR_STEPS), ("LIGHT_FAR_STEPS", LIGHT_FAR_STEPS), ("LIGHTS", len(books["Tunnel"]) - 25))]
    code += [f"    const {kind.upper()}_AWAY = {listed(distances)}" for kind, distances in RINGS.items()]
    code += [f"    const {kind.upper()}_MIDDLE = {middle};" for kind, (middle, _) in THIN.items()]
    code += [f"    const STRIDES_PER_CELL = {STRIDES_PER_CELL};", f"    const HALL_FROM = {HALL_FROM};", f"    const HALL_MIDDLES = {listed(HALL_MIDDLES)}",
             "    const HALL_BOXES = [" + ", ".join("[" + ", ".join(f"{v:.4f}" for v in box) + "]" for box in hall_boxes) + "] as Array<Array<Float>>;"]
    (APP / "source/Baked.mc").write_text("\n".join(code + ["}", ""]))
    print({k: len(v) for k, v in books.items()})
