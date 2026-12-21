from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur

root = Path(__file__).parent
rng = np.random.default_rng(1729)
rand = rng.uniform
n = 466
y, x = np.mgrid[:n, :n].astype(float)
r = np.hypot(x - 211, y - 208)
a = np.arctan2(y - 208, x - 211)


def rgb(value):
    return np.array(list(bytes.fromhex(value)), float)


def mix(a, b, k):
    return a + (b - a) * np.clip(k, 0, 1)[..., None]


def norm(k):
    return np.clip(k, 0, 1)


def field(w):
    z = blur(rng.normal(size=(n, n)), w)
    return z / z.std()


grain = field(0.55)
swirl = r + 5 * np.sin(4 * a + r * 0.06) + 3 * np.cos(3 * a - r * 0.04) + field(7) * 1.4
strands = np.cos(swirl * 1.3) + 0.4 * np.cos(swirl * 2.7)
t = (
    field(15) * 0.085
    + field(3) * 0.038
    + strands * 0.034
    + 0.22 * np.sin(0.21 * swirl + 3 * a)
)
canvas = mix(
    rgb("07102e"),
    rgb("237eae"),
    t + 0.36 + 0.34 * (x - y) / 466 + 0.15 * np.sin(7 * a + 0.08 * r),
)
height = 0.10 * strands + 0.25 * t + 0.035 * grain


def stroke(cx, cy, theta, length, width, bend, base, highlight, thick, petal=False):
    sa, ca = np.sin(theta), np.cos(theta)
    h = abs(bend) + width + 4
    x0, x1 = (
        max(0, int(min(cx, cx + ca * length) - h)),
        min(n, int(max(cx, cx + ca * length) + h)),
    )
    y0, y1 = (
        max(0, int(min(cy, cy + sa * length) - h)),
        min(n, int(max(cy, cy + sa * length) + h)),
    )
    if x0 >= x1 or y0 >= y1:
        return
    box = np.s_[y0:y1, x0:x1]
    dx, dy = x[box] - cx, y[box] - cy
    u = (dx * ca + dy * sa) / length
    v = (
        dy * ca - dx * sa - bend * np.sin(np.pi * u) - 0.09 * width * np.sin(u * 7.5)
    ) / width
    wave = rand(0, 6.28)
    rib = v * width * (1.0 + 0.12 * np.cos(u * 6)) + 1.2 * np.sin(4 * u + wave)
    bristle = (
        0.6 * np.sin(1.6 * rib + wave)
        + 0.4 * np.sin(0.72 * rib - 0.8)
        + 0.24 * np.cos(2.7 * rib + u * 6)
    )
    span = np.sin(np.pi * norm(u)) ** (0.69 if petal else 0.45)
    span *= 1 + 0.13 * np.sin(8 * u + wave) + 0.09 * np.cos(14 * u + wave)
    edge = (span - abs(v)) * width + 0.45 * bristle + 0.16 * grain[box]
    alpha = norm(edge + 0.42) * norm((1 - u) * length) * norm(u * length)
    k = norm(edge / max(1, width)) ** 0.55
    fold = (
        0.46
        + 0.29 * np.cos(5.4 * v + wave + 2 * u)
        + 0.13 * np.cos(11 * v + wave)
        + 0.07 * bristle
    )
    ridge = thick * (
        k * (0.45 + fold) + 0.13 * bristle + 0.13 * norm(1 - abs(edge - 1.5) * 0.8)
    )
    if petal:
        ridge += thick * 0.42 * norm(1 - abs(v - 0.17 * np.sin(6 * u)) * 7) * span
    col = mix(
        rgb(base),
        rgb(highlight),
        0.10 + 0.65 * u + 0.15 * fold + 0.105 * bristle + 0.13 * v + 0.08 * k,
    )
    canvas[box] = mix(canvas[box], col, alpha)
    height[box] += alpha * (ridge - 0.58 * height[box] + 0.33 * thick)


for i in range(415):
    phi = rand(0, 2 * np.pi)
    dist = rand(120, 306)
    stroke(
        211 + dist * np.cos(phi),
        208 + dist * np.sin(phi),
        phi + 1.35 + rand(-0.42, 0.23),
        rand(18, 90),
        rand(2, 10),
        rand(-5, 4),
        *(
            [
                ("10214b", "3368a2"),
                ("07496e", "369da9"),
                ("0e1943", "162b6a"),
                ("162357", "372c82"),
            ][i % 4]
        ),
        rand(0.18, 0.64),
    )
stroke(201, 236, 1.32, 330, 16, -12, "143039", "7ca24b", 2.3)
for i in range(15):
    stroke(
        267,
        416,
        rand(-0.65, -0.08),
        rand(100, 208),
        rand(10, 32),
        rand(-30, 18),
        "0b3236",
        "528567" if i % 2 else "167773",
        2.0,
    )
for j, (count, reach, w) in enumerate([(28, 172, 20), (23, 159, 24), (17, 138, 23)]):
    for i in rng.permutation(count):
        theta = (i + rand(-0.14, 0.14)) * 2 * np.pi / count + 0.17 * j
        ca, sa = np.cos(theta), np.sin(theta)
        start = rand(33, 53)
        startx, starty = 211 + ca * start, 208 + sa * start
        color = [("882410", "f79515"), ("c44209", "ffbb22"), ("e45405", "ffed63")][j]
        if rand() < 0.42:
            color = [("ad3411", "f98a09"), ("c3520b", "ffd62a"), ("d23a09", "ffd627")][
                j
            ]
        length = reach - start + rand(-18, 19)
        tilt = theta + rand(-0.12, 0.12)
        bend = rand(-14, 14)
        stroke(
            startx,
            starty,
            tilt,
            length,
            w * rand(0.68, 1.16),
            bend,
            *color,
            rand(1.75, 3.3),
            True,
        )
        if rand() < 0.8:
            stroke(
                startx,
                starty,
                tilt + rand(-0.12, 0.12),
                length * rand(0.71, 0.99),
                rand(1.6, 4.4),
                bend + rand(-3, 3),
                *color,
                rand(0.4, 1.1),
            )
alpha = norm(68 - r + field(2) * 1.1)
canvas = mix(
    canvas, mix(rgb("241127"), rgb("9f390b"), (r / 66) ** 3 + 0.05 * grain), alpha
)
height[:] = height * (1 - alpha) + alpha * (
    np.sqrt(norm(1 - (r / 73) ** 2)) * 5 + grain * 0.14
)
for i in range(660):
    t = i * 2.39996323
    d = 2.57 * np.sqrt(i)
    c, s = np.cos(t), np.sin(t)
    palette = [
        ("241129", "7b3020"),
        ("351327", "a23b16"),
        ("61241a", "d46012"),
        ("883012", "ffb11d"),
    ][min(3, int((d / 68) ** 2 * 4))]
    stroke(
        211 + d * c,
        208 + d * s,
        t + rand(0.4, 1.3),
        rand(4.5, 10),
        rand(1.9, 3.7),
        0.5,
        *palette,
        rand(0.8, 1.75),
    )
for i in range(90):
    t = rand(0, 2 * np.pi)
    d = rand(51, 77)
    stroke(
        211 + d * np.cos(t),
        208 + d * np.sin(t),
        t + 0.4,
        rand(2, 9),
        rand(0.9, 2.5),
        0.2,
        "ce5513",
        "ffef79",
        1.1,
    )
canvas = np.clip(canvas * (1 + grain[:, :, None] * 0.022), 0, 255)
dy, dx = np.gradient(blur(height, 0.68))
dx, dy = -dx, -dy
mag = np.sqrt(dx * dx + dy * dy + 1)
nx, ny = dx / mag, dy / mag


def quant(v):
    return np.rint(7.5 + 7.5 * np.sign(v) * np.sqrt(abs(v))).astype(int)


codes = quant(nx) * 16 + quant(ny)
vx = np.arange(256) // 16 / 7.5 - 1
vy = np.arange(256) % 16 / 7.5 - 1
vx *= abs(vx)
vy *= abs(vy)
z = np.sqrt(norm(1 - vx * vx - vy * vy))
dot = (np.cos(-0.8) * vx + np.sin(-0.8) * vy)[codes]
lit = 0.74 + 0.54 * dot + 0.16 * z[codes]
glint = norm(dot * 0.51 + z[codes] * 0.86) ** 21 * 130
icon = canvas * norm(lit)[:, :, None] + glint[:, :, None] * np.array([1, 0.93, 0.74])
dst = root / "resources"
v = np.arange(256)
index_colours = np.stack(
    [v // 32 * 255 // 7, v // 4 % 8 * 255 // 7, v % 4 * 85], axis=1
).astype(np.uint8)
nx, ny = vx, vy
direction = np.rint(np.arctan2(ny, nx) * (8 / np.pi)).astype(int) % 16
slope = np.rint(np.arcsin(np.minimum(1, np.hypot(nx, ny))) * 30 / np.pi).astype(int)
codes = (direction + 16 * slope)[codes]
colour = np.uint8(canvas)
palette = (
    '<palette disableTransparency="true">'
    + "".join("<color>" + bytes(c).hex() + "</color>" for c in index_colours)
    + "</palette>"
)
xml = [
    '<resources><string id="AppName">Sunflower</string><string id="AppNameDebug">Sunflower Debug</string><drawables>'
]
Image.fromarray(np.uint8(np.clip(icon, 0, 255))).resize(
    (65, 65), Image.Resampling.LANCZOS
).save(dst / "Icon.png")
xml.append('<bitmap id="LauncherIcon" filename="Icon.png" automaticPalette="true"/>')
mc = ["import Toybox.Lang;"]


def make(name, values):
    mc.append("const " + name + " = [" + ", ".join(map(str, values)) + "];")


make("KEYS", ["0x" + bytes(c).hex() for c in index_colours])
for key, img, opts in [
    ("Paint", colour, 'automaticPalette="false"/>'),
    ("Relief", index_colours[codes], 'dithering="none">' + palette + "</bitmap>"),
]:
    ids = []
    for j in range(0, 466, 39):
        name = key + str(j)
        ids.append("Rez.Drawables." + name)
        Image.fromarray(img[j : j + 39]).save(dst / (name + ".png"))
        xml.append('<bitmap id="' + name + '" filename="' + name + '.png" ' + opts)
    make(key.upper(), ids)


def stamp(k):
    return ((k >> 5) << 16) | (((k >> 3) & 3) << 8) | (k & 7)


yy, xx = np.mgrid[:194, :194] - 96.5
radial = np.sqrt(xx**2 + yy**2) / 97
lamp = np.clip((radial - 0.17) * 1.19, 0, 1)
lamp = lamp * lamp * (3 - 2 * lamp)
spot = 1 - lamp[..., None] * np.array([0.65, 0.62, 0.42])
Image.fromarray(np.uint8(spot * 255)).save(dst / "Falloff.png")
xml.append('<bitmap id="Falloff" filename="Falloff.png" automaticPalette="false"/>')

for i in range(16):
    tilt = i * np.pi / 30
    dot = np.cos(np.arange(128) * np.pi / 64) * np.sin(tilt)
    z = np.cos(tilt)
    d = np.clip(0.74 + 0.59 * dot + 0.16 * z, 0, 1) * 255
    spec = np.clip(0.51 * dot + 0.86 * z, 0, 1) ** 22 * 167
    make(
        "A" + str(i),
        [
            ((round(level) * 0x10101) & 0xF8FCF8) | stamp(i * 16 + j // 8)
            for j, level in enumerate(d)
        ],
    )
    make(
        "B" + str(i),
        [
            (
                (round(level) * 65536 + round(level * 0.93) * 256 + round(level * 0.74))
                & 0xF8FCF8
            )
            | stamp(i * 16 + j // 8)
            for j, level in enumerate(spec)
        ],
    )
xml.append("</drawables></resources>")
(dst / "art.xml").write_text("\n".join(xml))
(root / "source/Art.mc").write_text("\n".join(mc))
