"""The 256 materials a picture's colour layer names, and what each looks like at any time of day."""
import math

import numpy as np

HOURS = 64
INK_DAY = np.array([20, 36, 64], float)

ALBEDO = dict(
    grassA=0x86D640, grassB=0x55B335, leaf=0x3FA043, leaf2=0x9CCB3C, pine=0x2F8060, rock=0xB59775, plaster=0xFFF0CE, roof=0xEC5B34,
    roof2=0x5577CC, wood=0xBE8449, stone=0xB9B3A6, path=0xE6C98C, sand=0xF2DFA4, sail=0xFFFAEE, stripe=0xE83E44, cloud=0xFFFFFF,
    bark=0x85583A, iron=0x4A5060, flowerA=0xFF6F96, flowerB=0xFFE043, foam=0xFFFFFF, cave=0x8E7CA6,
)
CAVE_LIGHT = dict(A=(0.20, 0.95, 1.10), B=(0.80, 0.38, 1.25), C=(1.30, 0.72, 0.22))
CRYSTAL = dict(A=0x5CEBFF, B=0xD07CFF, C=0xFFBE4A)
WATER_PHASES, FALL_PHASES, PAD_PHASES = 12, 8, 6
SKY_BINS = 11
SUN_SPOTS = 6
STAR_BIN = 7


def linear(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def rgb(h):
    return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255


def direction(azimuth, tilt):
    a, t = math.radians(azimuth), math.radians(tilt)
    return np.array([math.sin(a) * math.sin(t), math.cos(a) * math.sin(t), math.cos(t)])


def bins(kind):
    out = [direction(0, 0)]
    if kind >= 5:
        out += [direction(a, 82) for a in (0, 90, 180, 270)]
    if kind == 9:
        out += [direction(a, 45) for a in (45, 135, 225, 315)]
    if kind == 13:
        out += [direction(a, 38) for a in range(0, 360, 45)]
    if kind == 3:
        out += [direction(90, 50), direction(270, 50)]
    return np.array(out)


NORMALS = dict(grassA=13, grassB=13, leaf=9, leaf2=9, pine=9, rock=13, plaster=5, roof=9, roof2=9, wood=5, stone=5, path=3, sand=3,
               sail=5, stripe=5, cloud=9, bark=3, iron=1, flowerA=1, flowerB=1, foam=1, cave=1)
LAMPLIT = ("path", "grassA", "grassB", "plaster", "wood", "leaf", "stone", "rock")
FAR = ("grassA", "leaf", "rock", "cloud")

ENTRIES = []
INDEX = {}


def entry(*key):
    INDEX[key] = len(ENTRIES)
    ENTRIES.append(key)


for name, kind in NORMALS.items():
    for b in range(len(bins(kind))):
        entry("lit", name, b)
for name in LAMPLIT:
    for level in range(2):
        entry("lamp", name, level)
for name in FAR:
    for b in range(3):
        entry("far", name, b)
for depth in range(2):
    for p in range(WATER_PHASES):
        entry("water", depth, p)
for k in range(3):
    entry("sea", k)
for p in range(FALL_PHASES):
    entry("fall", p)
for p in range(PAD_PHASES):
    entry("pad", p)
for k in range(SKY_BINS):
    for side in range(2):
        entry("sky", k, side)
for k in range(SUN_SPOTS):
    entry("sun", k)
entry("star", 0)
for hue in CAVE_LIGHT:
    for level in range(4):
        entry("cavelight", hue, level)
for hue in CRYSTAL:
    entry("crystal", hue, 0)
    entry("crystal", hue, 1)
for name in ("window", "lamp", "beacon"):
    entry("glow", name)
assert len(ENTRIES) <= 256, len(ENTRIES)

# time, sun strength, sun colour, ambient, zenith, horizon away from the sun, horizon at the sun, ink, lamps
SKY = [
    (0.00, 0.55, 0xFFB27A, 0x7C7FA8, 0x4C74B8, 0xD9B8C8, 0xFFB98A, 0x2A2A52, 0.55),
    (0.07, 0.95, 0xFFE2B8, 0x8FA6C8, 0x4A93DC, 0xBFE0F2, 0xFFE3B4, 0x1C2C50, 0.05),
    (0.20, 1.12, 0xFFF6E2, 0x93AFCF, 0x3D8FE4, 0xBDE8FB, 0xCFF0FF, 0x142440, 0.0),
    (0.36, 1.05, 0xFFEBC4, 0x93A8C4, 0x4590DA, 0xCDE6EE, 0xFFEAC0, 0x1A2646, 0.0),
    (0.46, 0.85, 0xFFB866, 0x8C86A8, 0x4E6FBE, 0xE0B0B4, 0xFFC070, 0x2C2450, 0.35),
    (0.53, 0.50, 0xFF7A4A, 0x6C608E, 0x3E4690, 0xA878A8, 0xFF8A58, 0x261C46, 0.9),
    (0.60, 0.22, 0x8C94E0, 0x3E4478, 0x1C2460, 0x4A4888, 0x9A5A88, 0x10102E, 1.0),
    (0.70, 0.30, 0x9AB4FF, 0x2C3A6C, 0x0C1440, 0x28387C, 0x2C3C80, 0x080A20, 1.0),
    (0.88, 0.30, 0x9AB4FF, 0x2C3A6C, 0x0C1440, 0x28387C, 0x30407E, 0x080A20, 1.0),
    (0.95, 0.26, 0xC098C8, 0x4C4E84, 0x24306E, 0x74689E, 0xC07C90, 0x161636, 0.95),
    (1.00, 0.55, 0xFFB27A, 0x7C7FA8, 0x4C74B8, 0xD9B8C8, 0xFFB98A, 0x2A2A52, 0.55),
]


def sky_state(t):
    for a, b in zip(SKY[:-1], SKY[1:]):
        if a[0] <= t <= b[0]:
            u = (t - a[0]) / (b[0] - a[0])
            mix = [a[1] * (1 - u) + b[1] * u]
            mix += [rgb(p) * (1 - u) + rgb(q) * u for p, q in zip(a[2:8], b[2:8])]
            return (*mix, a[8] * (1 - u) + b[8] * u)
    raise ValueError(t)


def sun_direction(t):
    if t < 0.58:
        u = t / 0.56
        a = math.pi * min(max(u, 0.02), 0.99)
        d = np.array([math.cos(a), -0.52, 0.16 + math.sin(a) * 0.95])
    else:
        d = np.array([0.45, -0.5, 0.8])
    return d / np.linalg.norm(d)


def shade(albedo, normals, t):
    strength, sun, ambient, *_ = sky_state(t)
    n = np.asarray(normals, float)
    facing = np.clip(n @ sun_direction(t), 0, None)[..., None]
    fill = 0.66 + 0.34 * n[..., 2:3]
    return srgb(linear(albedo) * (linear(sun) * facing * strength + linear(ambient) * fill * 0.95 + linear(sun) * strength * 0.24 * (1 - 0.6 * n[..., 2:3]))) * 255


def sky_colour(k, side, t):
    _, _, _, zenith, away, near, _, _ = sky_state(t)
    u = (k / (SKY_BINS - 1)) ** 0.75
    toward = 0.72 if side else 0.28
    low = linear(near) * toward + linear(away) * (1 - toward)
    return low * (1 - u) + linear(zenith) * u


def sun_spot(k):
    """Where the sun stands at SUN_SPOTS moments. The picture has a disc at each, and the palette lights one at a time."""
    return sun_direction(0.045 + 0.47 * k / (SUN_SPOTS - 1))


def sky_bin(elevation):
    return np.clip(np.floor(np.sqrt(np.clip(elevation, 0, 60) / 60) * SKY_BINS), 0, SKY_BINS - 1).astype(int)


def table(t, phase=0.0):
    """All 256 colours at time t (0 is sunrise, about 0.55 sunset)."""
    strength, sun, ambient, zenith, away, near, ink, lamps = sky_state(t)
    horizon = linear(away)
    out = np.zeros((256, 3))
    for i, key in enumerate(ENTRIES):
        kind = key[0]
        if kind == "lit":
            c = shade(rgb(ALBEDO[key[1]]), bins(NORMALS[key[1]])[key[2]], t)
            if key[1] in ("cloud",):
                c = c * 0.86 + srgb(horizon) * 255 * 0.14 + 6
        elif kind == "lamp":
            base = linear(rgb(ALBEDO[key[1]]))
            day = linear(shade(rgb(ALBEDO[key[1]]), direction(0, 25), t) / 255)
            c = srgb(day + base * linear(rgb(0xFFC46A)) * lamps * (0.95, 0.42)[key[2]]) * 255
        elif kind == "far":
            n = bins(3)[key[2]]
            c = srgb(linear(shade(rgb(ALBEDO[key[1]]), n, t) / 255) * 0.62 + horizon * 0.38) * 255
        elif kind == "water":
            depth, p = key[1], key[2]
            crest = (0.5 + 0.5 * math.cos(2 * math.pi * (p / WATER_PHASES - phase))) ** 3
            body = linear(rgb(0x2BA3D8 if depth == 0 else 0x1F78CC)) * (0.30 + 0.75 * strength + 0.25 * linear(ambient))
            c = srgb(body * 0.8 + horizon * 0.10 + crest * (0.16 + 0.10 * (depth == 0)) * (linear(sun) * strength + 0.15)) * 255
        elif kind == "sea":
            body = linear(rgb(0x1F78CC)) * (0.30 + 0.75 * strength + 0.25 * linear(ambient))
            u = (0.10, 0.30, 0.55)[key[1]]
            c = srgb(body * (1 - u) + horizon * u) * 255
        elif kind == "fall":
            crest = 0.5 + 0.5 * math.cos(2 * math.pi * (key[1] / FALL_PHASES - phase))
            c = srgb((linear(rgb(0x8CD4F8)) * (1 - crest) + crest) * (linear(ambient) * 0.9 + linear(sun) * strength * 0.55)) * 255
        elif kind == "pad":
            crest = (0.5 + 0.5 * math.cos(2 * math.pi * (key[1] / PAD_PHASES - phase))) ** 2
            c = srgb(linear(rgb(0xE58A2C)) * (1 - crest) + linear(rgb(0xFFF3B0)) * crest) * 255
        elif kind == "sky":
            c = srgb(sky_colour(key[1], key[2], t)) * 255
        elif kind == "sun":
            at = 0.045 + 0.47 * key[1] / (SUN_SPOTS - 1)
            on = max(0.0, 1 - abs(t - at) / (0.6 * 0.47 / (SUN_SPOTS - 1)))
            on = min(1.0, on * 2.2)
            d = sun_spot(key[1])
            k = int(sky_bin(math.degrees(math.asin(d[2]))))
            c = srgb(sky_colour(k, 1, t) * (1 - on) + linear(rgb(0xFFF6CE)) * on) * 255
        elif kind == "star":
            c = srgb(sky_colour(STAR_BIN, 0, t) + 0.75 * max(0.0, lamps - 0.55) / 0.45) * 255
        elif kind == "cavelight":
            level = (0.10, 0.24, 0.50, 0.95)[key[2]]
            c = srgb(linear(rgb(ALBEDO["cave"])) * np.array(CAVE_LIGHT[key[1]]) * level) * 255
        elif kind == "crystal":
            pulse = 0.88 + 0.12 * math.sin(2 * math.pi * (phase + "ABC".index(key[1]) / 3))
            c = rgb(CRYSTAL[key[1]]) * 255 * (0.72 if key[2] else 1.0) * pulse
        else:
            glow = dict(window=(0x7FB4CE, 0xFFD56A), lamp=(0xF2E6C4, 0xFFE9A8), beacon=(0xE8F2F4, 0xFFF9D8))[key[1]]
            day = shade(rgb(glow[0]), direction(180, 70), t)
            c = day * (1 - lamps) + rgb(glow[1]) * 255 * lamps
        out[i] = c
    return np.clip(out, 0, 255)


def ink_colour(t):
    return sky_state(t)[6] * 255
