# /// script
# dependencies = ["numpy", "scipy", "pillow"]
# ///
"""Paints the evening sky all round, and the veil of haze.

uv run demos/skylark/art/sky.py
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

KIT = Path(__file__).resolve().parents[1] / "resources" / "kit"
WIDE, HIGH = 1024, 118
# Pixels a radian, twice as coarse as the watch shows it. The bottom rows are under the horizon.
FOCAL, UNDER = WIDE / (2 * math.pi), 3
SUN = math.radians(238), math.radians(17)
ZENITH, HAZE = np.array([74, 116, 172.0]), np.array([176, 184, 196.0])


def noise(seed, across, down, octaves, keep=0.55):
    """Noise that joins at the left and right edges."""
    rng, out, size = np.random.default_rng(seed), np.zeros((HIGH, WIDE)), 1.0
    for _ in range(octaves):
        grid = rng.normal(size=(int(HIGH / down) + 4, max(2, round(WIDE / across))))
        y, x = np.mgrid[0:HIGH, 0:WIDE]
        at = [y / down + 1, (x + 0.5) / WIDE * grid.shape[1]]
        out += size * nd.map_coordinates(np.pad(grid, ((0, 0), (3, 3)), mode="wrap"), [at[0], at[1] + 2.5], order=3)
        across, down, size = across / 2, down / 2, size * keep
    return out / out.std()


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


y, x = np.mgrid[0:HIGH, 0:WIDE]
up = np.maximum((HIGH - UNDER - y - 0.5) / FOCAL, 0)
way = (x + 0.5) / FOCAL
off = (way - SUN[0] + math.pi) % (2 * math.pi) - math.pi
near = np.exp(-(off / 0.95) ** 2)
low = mix(np.array([186, 190, 208.0]), np.array([255, 205, 140.0]), near)
middle = mix(np.array([138, 168, 208.0]), np.array([196, 186, 186.0]), near)
sky = mix(low, middle, smooth(0.0, 0.20, up))
sky = mix(sky, ZENITH, smooth(0.14, 0.60, up))
from_sun = np.hypot(off * np.cos(up), up - SUN[1])
glow = 0.75 * np.exp(-from_sun / 0.16) + 0.5 * np.exp(-(from_sun / 0.5) ** 2)
sky += glow[..., None] * np.array([120, 80, 30.0])

# Long flat clouds, bright on the side of the sun, and thin streaks above them.
bank = noise(5, 150, 13, 5) + 0.7 * noise(6, 420, 40, 2)
cloud = smooth(0.75, 1.9, bank) * smooth(0.17, 0.24, up) * smooth(0.54, 0.38, up)
shaded = nd.shift(bank, (-3, 0), order=1, mode="nearest") - bank
lit = mix(np.array([214, 200, 206.0]), np.array([255, 224, 178.0]), near * 0.9 + 0.1) + np.clip(shaded, -1, 1)[..., None] * -26
sky = mix(sky, lit, cloud * 0.82)
streak = smooth(0.6, 2.2, noise(9, 260, 5, 4) + 0.5 * noise(10, 300, 30, 2)) * smooth(0.16, 0.3, up) * smooth(0.58, 0.44, up)
sky = mix(sky, np.array([236, 222, 220.0]), streak * 0.4)

# Two ranges beyond the valley, in haze.
for seed, high, tone, part in ((21, 0.075, [150, 160, 186.0], 0.75), (22, 0.045, [122, 136, 164.0], 0.85)):
    line = noise(seed, 170, 9999, 6, 0.5)[0]
    ridge = high * (1 + 0.45 * line)
    edge = np.clip((ridge[None, :] - up) * FOCAL + 0.5, 0, 1)
    warm = np.array(tone) + near[..., None] * np.array([55, 22, -12.0])
    sky = mix(sky, mix(warm, HAZE + near[..., None] * np.array([40, 14, -14.0]), smooth(high, 0, up) * 0.75), edge * part)
disc = np.clip((0.028 - from_sun) * FOCAL + 0.5, 0, 1)
sky = mix(sky, np.array([255, 250, 226.0]), disc)
noisy = sky + np.random.default_rng(1).uniform(-0.5, 0.5, sky.shape) * np.array([8.0, 4.0, 8.0])
Image.fromarray(np.clip(noisy, 0, 255).round().astype(np.uint8)).save(KIT / "sky.png")

rows = np.arange(64) / 63
thick = smooth(0, 0.42, rows) * 0.20
veil = np.concatenate([np.tile(np.array([172, 184, 204.0]), (64, 1)), thick[:, None] * 255], 1)
Image.fromarray(np.tile(veil[:, None], (1, 16, 1)).round().astype(np.uint8), "RGBA").save(KIT / "veil.png")
print("zenith", "%02X%02X%02X" % tuple(int(v) for v in ZENITH), "haze", "%02X%02X%02X" % tuple(int(v) for v in HAZE))
