from pathlib import Path
from PIL import Image
import numpy as np
import sys
from scipy.ndimage import gaussian_filter, distance_transform_edt

sys.path.insert(0, "demos/atelier-astra")
from grade import sky

R = Path("out/astra/free")
app = Path("demos/astra-camera")
art = app / "resources/drawables"
images = {}


def view(key):
    return np.load(R / (key + ".npz"))["rgba"].astype(np.float32)


def tone(c):
    return np.clip(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0, 1) ** 0.48


def color(v, k=1):
    a = v[:, :, 3:4]
    c = v[:, :, :3] / np.maximum(0.03, a)
    light = c * [1.14, 1.11, 1.22] * k
    bright = np.clip(v[:, :, :3] - 0.72, 0, 5)
    for sigma, strength in [(4, 0.14), (16, 0.065)]:
        light += gaussian_filter(bright, (sigma, sigma, 0)) * strength
    rgb = tone(light)
    rgb = rgb * 1.15 - rgb.mean(2, keepdims=True) * 0.15
    return np.clip(np.dstack([rgb, a]), 0, 1)


def picture(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype("uint8"))


def layer(name):
    if name in ["rose", "front", "rear", "gate", "back"]:
        return color(view("clean-" + name))
    return color(view("part-" + name))


def save(name, a):
    images[name] = picture(a)


def blend(base, c):
    return base * (1 - c[:, :, 3:4]) + c[:, :, :3] * c[:, :, 3:4]


def skybox(n, f, x, d, h):
    side = 1200
    bg = sky({"eye": [0.0, -11.5, 2.35], "aim": 2.35, "f": f * 466 / side, "yaw": 0}, side, 0)
    left = round((side - n) / 2 - x * f / d)
    top = round((side - n) / 2 + (h - 2.35) * f / d)
    return bg[top : top + n, left : left + n]


save("Flat", blend(skybox(466, 410, 0, 11.5, 4.1), color(view("center"))))
lake = layer("lake")
clean = color(view("clean-lake"))
light = lake[:, :, :3].mean(axis=2)
weight = np.clip((light - 0.03) * 6, 0, 1)[:, :, None]
lake = lake * weight + clean * (1 - weight)
far = layer("far")
bg = skybox(768, 480, 0, 11.5, 4.1)
wet = lake[:, :, 3] > 0.5
idx = distance_transform_edt(~wet, return_distances=False, return_indices=True)
water = lake[tuple(idx)][:, :, :3]
water[:448] = water[:448] * 0.74 + [0.02, 0.07, 0.18]
bg[381:] = water[381:]
bg = blend(bg, far)
save("Backdrop", np.pad(bg, ((32, 32), (64, 64), (0, 0)), mode="edge")[40:792, 32:864])
ground = color(view("wide"))
bands = [
    64,
    116,
    146,
    160,
    174,
    188,
    202,
    216,
    230,
    244,
    258,
    272,
    286,
    300,
    316,
    333,
    352,
    374,
    399,
    429,
    464,
    506,
    558,
    620,
    700,
    790,
    888,
]
widths = [
    84,
    232,
    414,
    414,
    414,
    414,
    414,
    240,
    230,
    230,
    230,
    230,
    230,
    230,
    225,
    210,
    190,
    155,
    170,
    184,
    188,
    210,
    218,
    245,
    275,
    310,
]
for i, (a, b, w) in enumerate(zip(bands, bands[1:], widths)):
    save("Band" + str(i), ground[128 + a - 2 : 128 + b + 2, 512 - w : 512 + w])
for key, crop in dict(
    rose=(255, 161, 513, 498),
    front=(267, 242, 501, 524),
    rear=(278, 244, 490, 472),
    flame=(275, 427, 490, 516),
    post=(274, 540, 494, 655),
    back=(338, 366, 430, 446),
).items():
    images[key.title()] = picture(layer(key)).crop(crop)
gate = layer("gate")
for x, key in [(0, "West"), (464, "East")]:
    save(key, gate[340:526, x : x + 304])
for i in range(64):
    v = np.load("out/astra/hero%d.npz" % i)["beauty"]
    picture(color(v, 1.16)).resize((88, 88), Image.Resampling.LANCZOS).save(art / ("Scout%d.png" % i))
names = (
    [
        "Backdrop",
        "Band0",
        "West",
        "East",
        "Back",
        "Rear",
        "Rose",
        "Flame",
        "Front",
        "Post",
        "Shade",
        "Ember",
        "Flat",
    ]
    + ["Band%d" % i for i in range(1, len(widths))]
    + ["Scout%d" % i for i in range(64)]
)
xml = ["<drawables>"]
pieces = []
dims = []


def resource(key, opt):
    xml.append('    <bitmap id="%s" filename="%s.png" %s/>' % (key, key, opt))


palette = 'automaticPalette="true" dithering="none"'
resource("LauncherIcon", palette)
preview = images["Flat"].resize((144, 144), Image.Resampling.LANCZOS)
preview.save(art / "Preview.png")
resource("Preview", palette)
for key in names:
    if key.startswith("Scout"):
        resource(key, palette)
        pieces.append(key)
        continue
    if key in ("Shade", "Ember"):
        img = Image.open(art / (key + "At0.png"))
        img.load()
    else:
        img = images[key]
    w, h = img.size
    opaque = img.mode == "RGB"
    rows = max(1, (21400 if opaque else 11700) // w)
    dims.extend([w, h, rows])
    for j in range(0, h, rows):
        tile = key + "At" + str(j)
        if key not in ("Shade", "Ember"):
            img.crop((0, j, w, min(h, j + rows))).save(art / (tile + ".png"))
        resource(
            tile, 'automaticPalette="false"' if opaque else 'packingFormat="png" automaticPalette="false"'
        )
        pieces.append(tile)
xml.append("</drawables>")
(art / "drawables.xml").write_text("\n".join(xml))
mounts = np.load("out/astra/mounts.npy")
mount = []
for i, (x, y, z) in enumerate(mounts[:64]):
    a = np.radians(9 if i < 32 else 39)
    mount.append(round(32 + x * 64 / 2.1) | (round(32 - (y * np.sin(a) + z * np.cos(a)) * 64 / 2.1) << 8))
with (app / "source/Assets.mc").open("w") as f:
    f.write(
        "import Toybox.Lang;\nfunction assets() as Array<ResourceId> { return [\n    "
        + ",\n    ".join("Rez.Drawables." + k for k in pieces)
        + "\n]; }\n"
    )
    f.write("const EDGES=" + str(bands) + ";\nconst WIDTHS=" + str(widths) + ";\n")
    f.write("const DIM=" + str(dims) + ";\nconst MOUNTS=" + str(mount) + ";\n")
    f.write("const SCOUT=" + str(len(dims) // 3) + ";\nconst BANDS=" + str(len(widths)) + ";\n")
print("Layers", len(dims) // 3, "chunks", len(pieces) - 64)
