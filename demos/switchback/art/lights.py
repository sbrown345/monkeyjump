"""The lights laid over the finished view: pictures that are added to it, so black does nothing, and the streak a lamp leaves on the wet road."""
import numpy as np
from PIL import Image

import shots as S

# As in Scene.mc and App.mc: pixels at a metre away, and where the camera rides behind and above the car.
FOCAL, BACK, HIGH = 270.0, 5.6, 2.5
# The beam's picture: pixels to each side, and rows below the horizon where it starts and ends.
BEAM_HALF, BEAM_TOP, BEAM_FOOT = 176, 20, 92
RED = np.array([1.0, 0.10, 0.07])


def solid(a):
    return np.dstack([np.clip(a, 0, 1), np.ones(a.shape[:2])])


def spread(wide, high):
    y, x = np.mgrid[0:high, 0:wide] + 0.5
    return x / wide * 2 - 1, y / high * 2 - 1


def beam():
    """Two headlamps on a level road, seen from the camera."""
    y, x = np.mgrid[BEAM_TOP:BEAM_FOOT, -BEAM_HALF:BEAM_HALF] + 0.5
    z = FOCAL * HIGH / y
    across, ahead = x * z / FOCAL, np.maximum(z - BACK - 2.0, 0)
    light = sum(np.exp(-((across - s) / (0.75 + 0.17 * ahead)) ** 2) for s in (-0.75, 0.75))
    light *= np.clip(ahead / 2.5, 0, 1) * np.exp(-((ahead - 5) / 13) ** 2)
    edge = np.clip((BEAM_HALF - abs(x)) / 40, 0, 1) * np.clip((y - BEAM_TOP) / 8, 0, 1)
    return solid((light * edge)[..., None] * np.array([0.36, 0.31, 0.225]))


def pool(wide, high, colour, strength, sharp=1.0):
    x, y = spread(wide, high)
    return solid(np.clip(1 - np.hypot(x, y), 0, 1)[..., None] ** (1.6 * sharp) * np.array(colour) * strength)


def brake():
    """One lamp's two bars at full power, with their halo."""
    wide, high = 88, 56
    y, x = np.mgrid[0:high, 0:wide] + 0.5
    halo = np.clip(1 - np.hypot((x - wide / 2) / (wide / 2), (y - high / 2) / (high / 2)), 0, 1) ** 1.5 * 0.85
    bars = np.zeros((high, wide))
    for at in (-4.2, 4.2):
        bars = np.maximum(bars, np.exp(-((y - high / 2 - at) / 1.7) ** 2) / (1 + np.exp((abs(x - wide / 2) - 14) * 1.2)))
    return solid(halo[..., None] * RED + bars[..., None] * np.array([1.0, 0.62, 0.50]))


def sheen():
    """A lamp's reflection: a streak that breaks up towards its ends."""
    wide, high = 32, 64
    x, y = spread(wide, high)
    ripple = 0.75 + 0.25 * np.sin(np.arange(high) * 1.15 + 0.7 * np.sin(np.arange(high) * 0.37))[:, None]
    a = np.exp(-(x / 0.42) ** 2) * np.clip(1 - y ** 2, 0, 1) * ripple * np.clip((1 - abs(x)) * 4, 0, 1)
    return np.dstack([np.ones((high, wide)) * c for c in (1.0, 0.68, 0.36)] + [a * 0.62])


def treeline():
    """The wood along the skyline of a slope, which repeats."""
    wide, high = 512, 30
    out = np.zeros((high, wide, 4))
    rng = np.random.default_rng(4)
    models = []
    for name in ("pine", "larch"):
        a = Image.open(S.file(name, 0, 0)).convert("RGBa")
        models.append(a.crop(a.getbbox()))
    x = 0.0
    while x < wide:
        tall = int(rng.uniform(11, 28))
        a = models[int(rng.random() < 0.3)]
        w = max(5, round(a.width * tall / a.height * 1.15))
        small = np.asarray(a.resize((w, tall), Image.BOX)).astype(float) / 255
        for i in range(w):
            on = small[:, i, 3] > 0.35
            column = out[high - tall:, (int(x) + i) % wide]
            column[on, :3] = small[on, i, :3] / small[on, i, 3:] * 0.8 + np.array([0.012, 0.016, 0.022])
            column[on, 3] = 1
        x += rng.uniform(2.5, 8)
    out[-5:, :, 3] = 1
    out[-5:, :, :3] = np.where(out[-5:, :, :3] == 0, np.array([0.05, 0.06, 0.062]), out[-5:, :, :3])
    return out


def every():
    return dict(treeline=treeline(), beam=beam(), tail=pool(236, 60, RED, 0.24, 0.7), tail_brake=pool(300, 92, RED, 0.95, 0.6), brake=brake(),
                sweep=pool(120, 44, (1.0, 0.72, 0.42), 0.55), sheen=sheen())
