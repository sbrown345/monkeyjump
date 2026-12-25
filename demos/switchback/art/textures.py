"""The surfaces that lie flat, made of noise in the colours of dusk. Colours are 0 to 1."""
import numpy as np
from scipy.ndimage import gaussian_filter

import track as T

VERGE = 3.0
GRASS = np.array([0.150, 0.150, 0.098])
GRAVEL = np.array([0.225, 0.195, 0.185])
VALLEY = np.array([0.085, 0.105, 0.120])
TARMAC = np.array([0.165, 0.160, 0.195])
PALE = np.array([0.80, 0.745, 0.72])
KERB_RED = np.array([0.50, 0.10, 0.085])
KERB = 0.5


def lifted(a):
    """A render's shadows raised: a watch is read in daylight."""
    return np.clip(a, 0, 1) ** 0.80 * 1.04


def noise(shape, grain, seed=0):
    a = gaussian_filter(np.random.default_rng(seed).standard_normal(shape), grain, mode="wrap")
    return a / a.std()


def grid(high, wide):
    v, u = np.mgrid[0:high, 0:wide]
    return (u + 0.5) / wide, 1 - (v + 0.5) / high


def road():
    """Half of the road, from its middle to the end of the verge, 8 m each way. It looks the same from either end."""
    n = 288
    u, v = grid(n, n)
    x, y = u * (T.HALF + VERGE), abs(v - 0.5) * 8
    grain = 0.10 * noise((n, n), 0.8, 1) + 0.06 * noise((n, n), 4, 2) + 0.05 * noise((n, n), 18, 3)
    a = TARMAC * (1 + grain)[..., None]
    # Worn lanes shine with the sky.
    a += (0.050 * np.exp(-((x - 1.7) / 0.5) ** 2) + 0.035 * np.exp(-((x - 3.5) / 0.45) ** 2))[..., None] * np.array([1.0, 0.72, 0.85])
    # Pale stones in the tar, longer than wide, which run past as streaks.
    fleck = noise((n, n), (7, 0.9), 21)
    a[fleck > 2.3] *= 1.55
    a[fleck < -2.5] *= 0.6
    crack = np.abs(noise((n, n), (14, 5), 9)) < 0.022
    a[crack & (noise((n, n), 20, 12) > 0.3)] *= 0.55
    worn = noise((n, n), 1.6, 5) < 1.25
    # Marks 8 m apart: a car at full speed goes less than half of that in a frame, so that they are never seen to stand still or run backwards.
    a[(x < 0.09) & (y < 2) & worn] = PALE * 0.8
    edge = T.HALF - 0.35
    a[(x > edge - 0.2) & (x < edge) & worn] = PALE
    ground = GRAVEL * (1 + 0.22 * noise((n, n), 1.3, 3))[..., None]
    turf = GRASS * (1 + 0.34 * noise((n, n), (2.2, 1.0), 6) + 0.12 * noise((n, n), 9, 7))[..., None]
    mix = np.clip((x - T.HALF - 0.6 + 0.4 * noise((n, n), 6, 4)) / 0.4, 0, 1)[..., None]
    a = np.where((x > T.HALF + 0.10 * noise((n, n), 3, 7))[..., None], ground * (1 - mix) + turf * mix, a)
    kerb = (x > T.HALF - 0.1) & (x < T.HALF - 0.1 + KERB)
    a[kerb] = (np.where((y < 2)[..., None], KERB_RED, PALE * 0.85) * (1 + 0.5 * grain)[..., None])[kerb]
    solid = x < T.HALF + VERGE - 0.5 + 0.35 * noise((n, n), 4, 8)
    return np.dstack([np.clip(a, 0, 1), solid])


def whole(half):
    """The whole road, 16 m of it."""
    both = np.concatenate([half[:, ::-1], half], 1)
    return np.concatenate([both, both])


def ceiling():
    n = 192
    u, v = grid(n, 2 * n)
    a = np.array([0.20, 0.155, 0.115]) * (1 + 0.16 * noise((n, 2 * n), 3, 1) + 0.12 * noise((n, 2 * n), 14, 2))[..., None]
    a += np.exp(-(((abs(u - 0.5) - 0.42) / 0.13) ** 2 + ((abs(v - 0.5) - 0.25) / 0.2) ** 2))[..., None] * np.array([0.40, 0.26, 0.12])
    a[abs(abs(v - 0.5) - 0.5) < 0.025] *= 0.55
    return np.dstack([np.clip(a, 0, 1), np.ones((n, 2 * n))])
